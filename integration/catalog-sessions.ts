import {createHash,randomUUID} from 'node:crypto';
import {lstatSync,mkdirSync,readFileSync,readdirSync,renameSync,unlinkSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

export type CatalogCredential={base:string;token:string;deviceId:string;serverId:string;userId:string};
export type SavedCatalogSession=CatalogCredential&{expires:number};

/** Owner-private loopback preview sessions. Passwords and raw browser cookies are never stored. */
export class CatalogSessions {
  private readonly directory:string;
  constructor(directory:string){
    mkdirSync(directory,{recursive:true,mode:0o700});
    const info=lstatSync(directory);
    if(!info.isDirectory()||(info.mode&0o077)!==0)throw new Error('The catalog sessions directory must be private.');
    this.directory=directory;
  }
  private file(id:string):string{return join(this.directory,createHash('sha256').update(id).digest('hex')+'.json');}
  private record(path:string):SavedCatalogSession|undefined{
    try{
      const info=lstatSync(path);
      if(!info.isFile()||(info.mode&0o077)!==0||info.size>4096)return;
      const row=JSON.parse(readFileSync(path,'utf8')) as SavedCatalogSession;
      if(!Number.isFinite(row.expires)||!['base','token','deviceId','serverId','userId'].every(key=>
        typeof row[key as keyof CatalogCredential]==='string'&&Boolean(row[key as keyof CatalogCredential])))return;
      return row;
    }catch{return undefined;}
  }
  load(id:string,now:number):SavedCatalogSession|undefined{
    const value=this.record(this.file(id));
    if(value&&value.expires>now)return value;
    if(value)this.delete(id);
  }
  save(id:string,value:SavedCatalogSession):void{
    const file=this.file(id), next=file+'.'+randomUUID();
    try{
      writeFileSync(next,JSON.stringify(value),{mode:0o600,flag:'wx'});
      renameSync(next,file);
    }catch{try{unlinkSync(next);}catch{}}
  }
  delete(id:string):void{try{unlinkSync(this.file(id));}catch{}}
  prune(now:number):void{
    const active:{file:string;expires:number}[]=[];
    let files:string[];
    try{files=readdirSync(this.directory);}catch{return;}
    for(const file of files){
      if(!/^[a-f0-9]{64}\.json$/.test(file))continue;
      const path=join(this.directory,file), session=this.record(path);
      if(session)active.push({file:path,expires:session.expires});
    }
    active.sort((a,b)=>b.expires-a.expires);
    active.forEach((entry,index)=>{
      if(index>=8||entry.expires<=now)try{unlinkSync(entry.file);}catch{}
    });
  }
}
