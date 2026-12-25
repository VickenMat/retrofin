import {lstatSync,mkdirSync,chmodSync} from 'node:fs';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';

type CacheKind='page'|'poster'|'index';
type Stored={body:Uint8Array;mime:string;etag:string};
const mib=1024*1024;
const enabledBudgets=[128,256,512];
const policy={
  page:{ttl:60*60_000,limit:128,bytes:12*1024*1024,entry:256*1024},
  index:{ttl:24*60*60_000,limit:140,bytes:32*1024*1024,entry:512*1024},
  poster:{ttl:7*24*60*60_000,limit:8192,bytes:512*1024*1024,entry:512*1024}
} satisfies Record<CacheKind,{ttl:number;limit:number;bytes:number;entry:number}>;

/** Session credentials and raw upstream response bodies never enter this store. */
export class CatalogCache {
  private readonly db:DatabaseSync;
  private readonly writes={page:0,poster:0,index:0};
  private readonly maxPosterMiB:number;
  constructor(directory:string,maxPosterMiB=512){
    this.maxPosterMiB=maxPosterMiB;
    mkdirSync(directory,{recursive:true,mode:0o700});
    const info=lstatSync(directory);
    if(!info.isDirectory()||(info.mode&0o077)!==0)throw new Error('The catalog cache directory must be private.');
    const file=join(directory,'catalog-v1.sqlite');
    this.db=new DatabaseSync(file);
    chmodSync(file,0o600);
    this.db.exec(`
      PRAGMA busy_timeout=75;
      CREATE TABLE IF NOT EXISTS catalog_cache (
        scope TEXT NOT NULL, kind TEXT NOT NULL, key TEXT NOT NULL,
        body BLOB NOT NULL, mime TEXT NOT NULL, etag TEXT NOT NULL,
        expires INTEGER NOT NULL, used INTEGER NOT NULL,
        PRIMARY KEY (scope, kind, key)
      );
      CREATE INDEX IF NOT EXISTS catalog_cache_lru ON catalog_cache(kind,used);
      CREATE TABLE IF NOT EXISTS catalog_poster_content (
        scope TEXT NOT NULL, etag TEXT NOT NULL, body BLOB NOT NULL,
        PRIMARY KEY (scope,etag)
      );
      CREATE TABLE IF NOT EXISTS catalog_poster_jobs (scope TEXT PRIMARY KEY, state TEXT NOT NULL, saved INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS catalog_poster_limits (scope TEXT PRIMARY KEY, mib INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS catalog_poster_ref ON catalog_cache(scope,kind,etag);
    `);
  }
  get(scope:string,kind:CacheKind,key:string):Stored|undefined{
    try{
      const entry=this.db.prepare(`SELECT CASE WHEN length(c.body)=0 THEN b.body ELSE c.body END AS body,c.mime,c.etag
        FROM catalog_cache c LEFT JOIN catalog_poster_content b ON c.kind='poster' AND b.scope=c.scope AND b.etag=c.etag
        WHERE c.scope=? AND c.kind=? AND c.key=? AND c.expires>?`).get(scope,kind,key,Date.now()) as Stored|undefined;
      if(entry&&kind==='poster'){
        const now=Date.now();
        this.db.prepare('UPDATE catalog_cache SET used=? WHERE scope=? AND kind=? AND key=? AND used<?').run(now,scope,kind,key,now-60_000);
      }
      return entry?.body?entry:undefined;
    }catch{return undefined;}
  }
  put(scope:string,kind:CacheKind,key:string,value:Stored):void{
    const limits=policy[kind];
    if(value.body.byteLength>limits.entry)return;
    try{
      const now=Date.now();
      if(kind==='poster')this.db.exec('BEGIN IMMEDIATE');
      if(kind==='poster')this.db.prepare('INSERT OR IGNORE INTO catalog_poster_content (scope,etag,body) VALUES (?,?,?)')
        .run(scope,value.etag,value.body);
      this.db.prepare(`INSERT OR REPLACE INTO catalog_cache
        (scope,kind,key,body,mime,etag,expires,used) VALUES (?,?,?,?,?,?,?,?)`)
        .run(scope,kind,key,kind==='poster'?Buffer.alloc(0):value.body,value.mime,value.etag,now+limits.ttl,now);
      if(kind==='poster')this.db.exec('COMMIT');
      if(++this.writes[kind]%8!==1)return;
      this.db.prepare('DELETE FROM catalog_cache WHERE expires<=?').run(now);
      if(kind==='poster'){
        this.trimPosters(this.posterBudget(scope),scope);
        this.trimPosters(this.maxPosterMiB*mib);
        this.removeOrphanPosters();
        return;
      }
      this.db.prepare(`DELETE FROM catalog_cache WHERE rowid IN (
        SELECT rowid FROM (
          SELECT c.rowid,ROW_NUMBER() OVER (ORDER BY c.used DESC) AS n,
            SUM(CASE WHEN length(c.body)=0 THEN length(b.body) ELSE length(c.body) END)
              OVER (ORDER BY c.used DESC ROWS UNBOUNDED PRECEDING) AS bytes
          FROM catalog_cache c LEFT JOIN catalog_poster_content b ON c.kind='poster' AND b.scope=c.scope AND b.etag=c.etag
          WHERE c.kind=?
        ) WHERE n>? OR bytes>?
      )`).run(kind,limits.limit,limits.bytes);
      this.removeOrphanPosters();
    }catch{
      if(kind==='poster')try{this.db.exec('ROLLBACK');}catch{}
    }
  }
  delete(scope:string,kind:CacheKind,key:string):void{
    try{this.db.prepare('DELETE FROM catalog_cache WHERE scope=? AND kind=? AND key=?').run(scope,kind,key);}
    catch{ /* The next use still requires a fresh authorization check. */ }
  }
  getPosterJob(scope:string):unknown{
    try{
      const row=this.db.prepare('SELECT state FROM catalog_poster_jobs WHERE scope=? AND saved>?').get(scope,Date.now()-7*24*60*60_000);
      return typeof row?.state==='string'?JSON.parse(row.state):undefined;
    }catch{return undefined;}
  }
  putPosterJob(scope:string,state:object):void{
    try{
      const value=JSON.stringify(state);
      if(value.length>4096)return;
      this.db.prepare('INSERT OR REPLACE INTO catalog_poster_jobs VALUES (?,?,?)').run(scope,value,Date.now());
      this.db.prepare('DELETE FROM catalog_poster_jobs WHERE saved<=?').run(Date.now()-7*24*60*60_000);
    }catch{ /* A failed checkpoint can be retried from the last persisted position. */ }
  }
  private posterBudget(scope:string){
    const row=this.db.prepare('SELECT mib FROM catalog_poster_limits WHERE scope=?').get(scope) as {mib:number}|undefined;
    return Math.min(row?.mib??256,this.maxPosterMiB)*mib;
  }
  setPosterBudget(scope:string,limit:number):void{
    if(!enabledBudgets.includes(limit)||limit>this.maxPosterMiB)throw new RangeError('Choose an enabled cache limit.');
    this.db.prepare('INSERT OR REPLACE INTO catalog_poster_limits VALUES (?,?)').run(scope,limit);
    this.trimPosters(this.posterBudget(scope),scope);
    this.removeOrphanPosters();
  }
  private trimPosters(bytes:number,scope?:string):void{
    // Deduplicated references share one physical byte charge and the most recent touch.
    this.db.prepare(`DELETE FROM catalog_cache WHERE kind='poster' AND rowid IN (
      WITH variants AS (
        SELECT c.rowid,c.scope,CASE WHEN length(c.body)>0 THEN 'legacy:'||c.key ELSE c.etag END AS identity,
          coalesce(length(b.body),length(c.body)) AS bytes,c.used
        FROM catalog_cache c LEFT JOIN catalog_poster_content b
          ON c.scope=b.scope AND c.etag=b.etag AND length(c.body)=0
        WHERE c.kind='poster' AND (? IS NULL OR c.scope=?)
      ), blobs AS (
        SELECT scope,identity,max(bytes) AS bytes,max(used) AS used FROM variants GROUP BY scope,identity
      ), ranked AS (
        SELECT scope,identity,
          SUM(bytes) OVER(ORDER BY used DESC,scope,identity ROWS UNBOUNDED PRECEDING) AS usedBytes,
          ROW_NUMBER() OVER(ORDER BY used DESC,scope,identity) AS position FROM blobs
      )
      SELECT v.rowid FROM variants v JOIN ranked r USING(scope,identity)
        WHERE r.usedBytes>? OR r.position>?
    )`).run(scope??null,scope??null,bytes,policy.poster.limit);
  }
  private removeOrphanPosters():void{
    this.db.exec(`DELETE FROM catalog_poster_content WHERE NOT EXISTS(
      SELECT 1 FROM catalog_cache c WHERE c.kind='poster' AND c.scope=catalog_poster_content.scope AND c.etag=catalog_poster_content.etag)`);
  }
  posterStats(scope:string){
    const row=this.db.prepare(`SELECT count(*) AS blobs,coalesce(sum(length(body)),0) AS storedBytes FROM (
      SELECT body FROM catalog_cache WHERE scope=? AND kind='poster' AND length(body)>0 AND expires>?
      UNION ALL SELECT b.body FROM catalog_poster_content b WHERE b.scope=? AND EXISTS(
        SELECT 1 FROM catalog_cache c WHERE c.kind='poster' AND c.scope=b.scope AND c.etag=b.etag AND c.expires>?)
    )`).get(scope,Date.now(),scope,Date.now()) as {blobs:number;storedBytes:number};
    const variants=Number(this.db.prepare("SELECT count(*) AS n FROM catalog_cache WHERE scope=? AND kind='poster' AND expires>?").get(scope,Date.now())?.n??0);
    return {...row,entries:row.blobs,variants,limitBytes:this.posterBudget(scope),allowedMiB:enabledBudgets.filter(limit=>limit<=this.maxPosterMiB)};
  }
  close():void{this.db.close();}
}
