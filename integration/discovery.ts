import type {LibraryRow} from './library-index.ts';

function rank(seed:string,value:string):number{
  let result=2166136261;
  for(const char of seed+'\0'+value)result=Math.imul(result^char.charCodeAt(0),16777619);
  return result>>>0;
}

/** A daily selection from distinct genres under the caller's authorized index. */
export function staffPicks(rows:readonly LibraryRow[],day:string):LibraryRow[]{
  const genres=new Map<string,LibraryRow[]>();
  for(const row of rows){
    if(row.Type!=='Movie'||typeof row.CommunityRating!=='number'||row.CommunityRating<=6)continue;
    const names=new Set(row.Genres.map(value=>value.trim().toLowerCase()).filter(Boolean));
    names.delete('uncategorized');
    for(const name of names){
      const candidates=genres.get(name)??[];
      candidates.push(row);
      genres.set(name,candidates);
    }
  }
  const order=[...genres.keys()].sort((a,b)=>rank(day,a)-rank(day,b)||a.localeCompare(b));
  for(const name of order)genres.get(name)!.sort((a,b)=>rank(day+name,a.Id)-rank(day+name,b.Id)||a.Id.localeCompare(b.Id));
  const byTitle=new Map<string,string>();
  const byGenre=new Map<string,LibraryRow>();
  function assign(name:string,seen:Set<string>):boolean{
    for(const row of genres.get(name)??[]){
      if(seen.has(row.Id))continue;
      seen.add(row.Id);
      const used=byTitle.get(row.Id);
      if(used&&!assign(used,seen))continue;
      byTitle.set(row.Id,name);
      byGenre.set(name,row);
      return true;
    }
    return false;
  }
  for(const name of order){
    assign(name,new Set());
    if(byGenre.size===10)break;
  }
  return [...byGenre.values()];
}

export function decadeShelves(rows:readonly LibraryRow[]):{label:string;row:LibraryRow}[]{
  const shelves=new Map<number,LibraryRow[]>();
  for(const row of rows){
    const year=row.ProductionYear;
    if(row.Type!=='Movie'||typeof year!=='number'||year<1880||year>new Date().getUTCFullYear())continue;
    const decade=Math.floor(year/10)*10;
    const shelf=shelves.get(decade)??[];
    if(shelf.length<8)shelf.push(row);
    shelves.set(decade,shelf);
  }
  return [...shelves].sort(([a],[b])=>b-a).flatMap(([decade,shelf])=>shelf.map(row=>({label:decade+'s',row})));
}
