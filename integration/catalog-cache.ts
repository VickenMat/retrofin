import {lstatSync,mkdirSync,chmodSync} from 'node:fs';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';

type CacheKind='page'|'poster'|'index';
type Stored={body:Uint8Array;mime:string;etag:string};
const policy={
  page:{ttl:60*60_000,limit:128,bytes:12*1024*1024,entry:256*1024},
  index:{ttl:24*60*60_000,limit:140,bytes:32*1024*1024,entry:512*1024},
  poster:{ttl:7*24*60*60_000,limit:1024,bytes:48*1024*1024,entry:512*1024}
} satisfies Record<CacheKind,{ttl:number;limit:number;bytes:number;entry:number}>;

/** Session credentials and raw upstream response bodies never enter this store. */
export class CatalogCache {
  private readonly db:DatabaseSync;
  private readonly writes={page:0,poster:0,index:0};
  constructor(directory:string){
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
    `);
  }
  get(scope:string,kind:CacheKind,key:string):Stored|undefined{
    try{
      const entry=this.db.prepare('SELECT body,mime,etag FROM catalog_cache WHERE scope=? AND kind=? AND key=? AND expires>?')
        .get(scope,kind,key,Date.now()) as Stored|undefined;
      if(entry)this.db.prepare('UPDATE catalog_cache SET used=? WHERE scope=? AND kind=? AND key=?').run(Date.now(),scope,kind,key);
      return entry;
    }catch{return undefined;}
  }
  put(scope:string,kind:CacheKind,key:string,value:Stored):void{
    const limits=policy[kind];
    if(value.body.byteLength>limits.entry)return;
    try{
      const now=Date.now();
      this.db.prepare(`INSERT OR REPLACE INTO catalog_cache
        (scope,kind,key,body,mime,etag,expires,used) VALUES (?,?,?,?,?,?,?,?)`)
        .run(scope,kind,key,value.body,value.mime,value.etag,now+limits.ttl,now);
      if(++this.writes[kind]%8!==1)return;
      this.db.prepare('DELETE FROM catalog_cache WHERE expires<=?').run(now);
      this.db.prepare(`DELETE FROM catalog_cache WHERE rowid IN (
        SELECT rowid FROM (
          SELECT rowid,ROW_NUMBER() OVER (ORDER BY used DESC) AS n,
            SUM(length(body)) OVER (ORDER BY used DESC ROWS UNBOUNDED PRECEDING) AS bytes
          FROM catalog_cache WHERE kind=?
        ) WHERE n>? OR bytes>?
      )`).run(kind,limits.limit,limits.bytes);
    }catch{ /* A cache write never changes authoritative delivery. */ }
  }
  delete(scope:string,kind:CacheKind,key:string):void{
    try{this.db.prepare('DELETE FROM catalog_cache WHERE scope=? AND kind=? AND key=?').run(scope,kind,key);}
    catch{ /* The next use still requires a fresh authorization check. */ }
  }
  close():void{this.db.close();}
}
