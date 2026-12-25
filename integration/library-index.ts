import {CatalogError,itemId,number,object,records,strings,text,type Json} from './jellyfin-wire.ts';

export type LibraryRow = Json & {Id:string;Name:string;Type:'Movie'|'Series';Genres:string[]};
export type LibraryChunk = {items:LibraryRow[];total:number;consumed:number};

const nameOrder=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
export const primaryGenre=(row:LibraryRow)=>row.Genres.find(genre=>genre.trim())?.trim()||'Uncategorized';

/** Retain only the viewer-scoped fields needed to place and represent a case. */
export function libraryChunk(payload:Json):LibraryChunk {
  const rows=records(payload.Items);
  const items=rows.map((row):LibraryRow=>{
    const id=itemId(row.Id), name=text(row.Name);
    if(!id||!name||(row.Type!=='Movie'&&row.Type!=='Series')){
      throw new CatalogError(502,'Jellyfin returned an invalid library record. Retry the index.');
    }
    const tags=object(row.ImageTags);
    const user=object(row.UserData);
    return {Id:id,Name:name,Type:row.Type,Genres:strings(row.Genres,20),OriginalTitle:text(row.OriginalTitle),
      SortName:text(row.SortName),Tags:strings(row.Tags,24),ProductionYear:number(row.ProductionYear),RunTimeTicks:number(row.RunTimeTicks),
      OfficialRating:text(row.OfficialRating),PrimaryImageAspectRatio:number(row.PrimaryImageAspectRatio),
      CommunityRating:number(row.CommunityRating),CriticRating:number(row.CriticRating),Height:number(row.Height),
      ImageTags:{Primary:text(tags.Primary,80),Thumb:text(tags.Thumb,80)},BackdropImageTags:strings(row.BackdropImageTags,1),
      UserData:{Played:user.Played===true,IsFavorite:user.IsFavorite===true,PlaybackPositionTicks:number(user.PlaybackPositionTicks)}};
  });
  return {items,total:number(payload.TotalRecordCount)??rows.length,consumed:rows.length};
}

export class LibraryIndex {
  private groups?:Map<string,{label:string;rows:LibraryRow[]}>;
  private grouping?:LibraryRow[];
  readonly ordered:LibraryRow[];
  readonly total:number;
  readonly refreshedAt:number;
  constructor(ordered:LibraryRow[],total:number,refreshedAt:number){
    this.ordered=ordered;this.total=total;this.refreshedAt=refreshedAt;
    if(ordered.length!==total||new Set(ordered.map(row=>row.Id)).size!==total){
      throw new CatalogError(409,'The Jellyfin library changed while it was being indexed. Retry to show every title.');
    }
  }
  private genreGroups(){
    if(this.groups)return this.groups;
    const groups=new Map<string,{label:string;rows:LibraryRow[]}>();
    for(const row of this.ordered){
      const label=primaryGenre(row);
      const key=label.toLocaleLowerCase();
      let group=groups.get(key);
      if(!group){group={label,rows:[]};groups.set(key,group);}
      group.rows.push(row);
    }
    this.groups=new Map([...groups].sort(([,a],[,b])=>nameOrder.compare(a.label,b.label)));
    for(const {rows} of this.groups.values()){
      rows.sort((a,b)=>nameOrder.compare(a.SortName as string||a.Name,b.SortName as string||b.Name)||a.Id.localeCompare(b.Id));
    }
    return this.groups;
  }
  preview(limit:number){
    const groups=this.genreGroups();
    return {rows:[...groups.values()].flatMap(group=>group.rows.slice(0,limit)),start:0,continued:undefined,
      genres:[...groups].map(([id,{label,rows}])=>({id,label,total:rows.length}))};
  }
  page(start:number,size:number,grouped:boolean,primary=''){
    const rows=primary?this.genreGroups().get(primary)?.rows??[]:
      grouped?(this.grouping??=[...this.genreGroups().values()].flatMap(group=>group.rows)):this.ordered;
    const first=Math.min(start,Math.max(0,Math.ceil(rows.length/size)-1)*size);
    const prior=rows[first-1], current=rows[first];
    const continued=grouped&&prior&&current&&primaryGenre(prior).toLocaleLowerCase()===primaryGenre(current).toLocaleLowerCase();
    return {rows:rows.slice(first,first+size),start:first,total:rows.length,continued:continued?primaryGenre(current):undefined};
  }
}

/** Follow actual rows inside each bounded partition, including server-side page caps. */
export async function collectLibrary(seed:LibraryChunk,read:(offset:number,limit:number,signal:AbortSignal)=>Promise<LibraryChunk>,signal:AbortSignal):Promise<LibraryIndex>{
  const stride=128;
  const count=Math.ceil((seed.total-seed.consumed)/stride);
  const parts:LibraryRow[][]=Array.from({length:count});
  const cancel=new AbortController();
  const active=AbortSignal.any([signal,cancel.signal]);
  let next=0;
  async function worker(){
    while(next<count){
      active.throwIfAborted();
      const index=next++;
      const start=seed.consumed+index*stride;
      const end=Math.min(start+stride,seed.total);
      const rows:LibraryRow[]=[];
      for(let offset=start;offset<end;){
        active.throwIfAborted();
        let limit=end-offset;
        let chunk:LibraryChunk;
        try{chunk=await read(offset,limit,active);}
        catch(error){
          active.throwIfAborted();
          if(!(error instanceof CatalogError)||error.status!==502)throw error;
          limit=Math.max(1,Math.ceil(limit/2));
          chunk=await read(offset,limit,active);
        }
        if(chunk.total!==seed.total||!chunk.consumed||chunk.consumed>limit){
          throw new CatalogError(409,'The Jellyfin library changed or stopped paging. Retry to show every title.');
        }
        rows.push(...chunk.items);
        offset+=chunk.consumed;
      }
      parts[index]=rows;
    }
  }
  try{
    await Promise.all(Array.from({length:Math.min(3,count)},()=>worker()));
    active.throwIfAborted();
    return new LibraryIndex([...seed.items,...parts.flat()],seed.total,Date.now());
  }catch(error){cancel.abort(error);throw error;}
}
