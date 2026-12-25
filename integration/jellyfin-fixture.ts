import {createServer} from 'node:http';
import sharp from 'sharp';
import {fileURLToPath} from 'node:url';

const id=(n:number)=>n.toString(16).padStart(32,'0');
const view=id(3),seriesView=id(4),collectionsView=id(5),film=id(10),series=id(20),season=id(21),episode=id(22),collection=id(24),channel=id(26),person=id(28);
const tiny=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jU6AAAAAASUVORK5CYII=','base64');
const personCard={Id:person,Name:'Rowan Example',Type:'Actor',Role:'Morgan',PrimaryImageTag:'fixture'};
const movie={Id:film,Name:'Orchard Signal',Type:'Movie',Genres:['Mystery','Science fiction'],ProductionYear:2024,OfficialRating:'PG',CommunityRating:7.4,CriticRating:91,
  Overview:'A shortwave signal reaches a small mountain town.',Taglines:['Listen after midnight.'],
  MediaSources:[
    {Id:id(70),Name:'Workshop cut',MediaStreams:[{Type:'Video',Height:2160},{Type:'Audio',Language:'eng'}]},
    {Id:id(71),Name:'Festival cut',Type:'Grouping',MediaStreams:[{Type:'Video',Height:1080},{Type:'Subtitle',Language:'fra'}]}
  ],RunTimeTicks:6_000_000_0000,ImageTags:{Primary:'fixture',Logo:'fixture'},
  BackdropImageTags:['fixture'],People:[personCard],Path:'/fixture/private/film.mkv',DateCreated:'2025-04-01T00:00:00Z',PremiereDate:'2024-11-01T00:00:00Z',
  UserData:{IsFavorite:true,Played:false,PlaybackPositionTicks:600_000_0000,PlayedPercentage:10}};
const show={Id:series,Name:'Harbor Studio',Type:'Series',Genres:['Drama'],ProductionYear:2022,ImageTags:{Primary:'fixture'},ChildCount:1};
const installment={Id:episode,Name:'A Room by the Water',Type:'Episode',SeriesId:series,SeriesName:show.Name,SeasonId:season,ParentIndexNumber:1,
  IndexNumber:1,Overview:'A late arrival changes the rehearsal.',RunTimeTicks:30_000_000_000,UserData:{PlaybackPositionTicks:7_500_000_000,PlayedPercentage:25},ImageTags:{Primary:'fixture'}};
const seasonCard={Id:season,Name:'Season 1',Type:'Season',IndexNumber:1,SeriesId:series,ImageTags:{Primary:'fixture'}};
const box={Id:collection,Name:'Harbor and Mountain',Type:'BoxSet'};
const program=(title:string,offset:number)=>({Id:id(80+offset),ChannelId:channel,Name:title,Type:'Program',
  StartDate:new Date(Date.now()+offset*60000).toISOString(),EndDate:new Date(Date.now()+(offset+60)*60000).toISOString(),ImageTags:{Primary:'fixture'}});
const live={Id:channel,Name:'Fixture Channel',Type:'TvChannel',ChannelNumber:'12',ImageTags:{Logo:'fixture'},CurrentProgram:program('Fictional bulletin',-10)};
const secondary={Id:id(11),Name:'Paper Astronomy',Type:'Movie',Genres:['Science fiction'],ProductionYear:2021,CommunityRating:8.2,CriticRating:72};
const access={Id:id(2),Name:'Fixture viewer',Policy:{IsAdministrator:false,IsDisabled:false,EnableMediaPlayback:true,EnableLiveTvAccess:true}};
const denied={Id:id(99),Name:'Private fixture title',Type:'Movie',Path:'/fixture/private/blocked.mkv'};
export interface FixtureRequest {method:string;path:string;query:URLSearchParams;}
export async function startJellyfinFixture(options:{count?:number;hideLive?:boolean;moviesOnly?:boolean;reviewTitles?:boolean;imageDelay?:number;nativeWeb?:boolean}={}){
  let revoked=false,blockedFilm=false,admin=false,logouts=0;
  const calls:FixtureRequest[]=[];
  const generated=Array.from({length:Math.max(0,(options.count??2)-2)},(_,index)=>({Id:id(1000+index),Name:`Fixture Film ${String(index+1).padStart(5,'0')}`,
    Type:'Movie',...(options.nativeWeb?{ImageTags:{Primary:'fixture'},PrimaryImageAspectRatio:.69}:{}),Genres:[['Drama','Mystery','Action','Comedy'][index%4]],ProductionYear:1980+index%45}));
  const reviewTitles=[
    {key:201,title:'Spectre',year:2015,packaging:'dvd',backdrops:['review']},
    {key:202,title:'Interstellar',year:2014,packaging:'blu-ray',backdrops:['bad','review']},
    {key:203,title:'The Godfather',year:1972,packaging:'dvd',backdrops:['review']},
    {key:204,title:'The Dark Knight Rises',year:2012,packaging:'blu-ray',backdrops:[]},
    {key:205,title:'Dune: Part Two',year:2024,packaging:'uhd',backdrops:['review']},
    {key:206,title:'The Assassination of Jesse James by the Coward Robert Ford',year:2007,packaging:'dvd',backdrops:[]}
  ].map(({key,title,year,packaging,backdrops})=>({
    Id:id(key),Name:key===205?'Dune.Part.Two.2024.2160p.WEBRip.x265-GALAXYRG.mkv':title,OriginalTitle:title,
    Type:'Movie',SortName:title.replace(/^The /,''),Genres:['Drama'],ProductionYear:year,OfficialRating:'PG-13',
    CommunityRating:key===206?undefined:8+(key%10)*.1,CriticRating:key===206?undefined:88+(key%6),
    PrimaryImageAspectRatio:key===206?undefined:.69,Tags:['RetroFin case: '+packaging],
    ImageTags:key===206?{Thumb:'review'}:{Primary:'review',...(key===203?{}:{Logo:'review'})},BackdropImageTags:backdrops,
    MediaSources:key===205?[{Id:id(850),Name:'Standard cut',MediaStreams:[{Type:'Video',Height:2160}]},{Id:id(851),Name:'Festival cut',MediaStreams:[{Type:'Video',Height:1080}]}]:undefined,
    Taglines:['An authorized detail fixture'],Overview:'A fixture synopsis supplied by this synthetic Jellyfin catalog.',RunTimeTicks:7_200_000_0000,
    People:[personCard,{Id:id(29),Name:'Riley Example',Type:'Director'},{Id:id(30),Name:'Morgan Example',Type:'Writer'}],
    Studios:[{Name:'Example Studio'}],Chapters:key===205?[{Name:'Arrival'},{Name:'Dune.Part.Two.2024.2160p.x265-GALAXYRG.mkv'}]:[]
  }));
  const known=[movie,secondary,show,seasonCard,installment,box,live,...(options.reviewTitles?reviewTitles:[])];
  const numberField=(value:object,field:string)=>Object.hasOwn(value,field)?Number(Reflect.get(value,field))||0:0;
  const nameField=(value:{Name:string})=>'SortName' in value?String(value.SortName):value.Name;
  const pictures=new Map<string,Promise<Buffer>>();
  function picture(key:string,width:number,height:number,alpha:boolean){
    let output=pictures.get(key);
    if(output)return output;
    const pixels=Buffer.alloc(width*height*(alpha?4:3));
    const channels=alpha?4:3;
    const shade=Number(key.split(':',1)[0])||0;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const index=(y*width+x)*channels;
      const stripe=Math.abs((x/width)*2-y/height-.52)<.23;
      const slope=x/width*.7+y/height*.3;
      pixels[index]=alpha?236:Math.floor(30+shade*11+71*slope+(stripe?56:0));
      pixels[index+1]=alpha?225:Math.floor(58-shade*7+72*slope+(stripe?30:0));
      pixels[index+2]=alpha?206:Math.floor(69+shade*12+51*slope);
      if(alpha)pixels[index+3]=x>width*.13&&x<width*.87&&y>height*.28&&y<height*.72?255:0;
    }
    output=sharp(pixels,{raw:{width,height,channels}}).png().toBuffer();
    pictures.set(key,output);
    return output;
  }
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url??'/','http://127.0.0.1');
    const path=url.pathname.replace(/^\/fixture/,'');
    const method=req.method??'GET', query=url.searchParams;
    calls.push({method,path,query});
    function nativeItem<T>(value:T):T{
      if(!options.nativeWeb||!value||typeof value!=='object'||!Object.hasOwn(value,'Id'))return value;
      const record=value as Record<string,unknown>;
      const artwork=!record.ImageTags&&['Movie','Series','BoxSet','CollectionFolder'].includes(String(record.Type))?{ImageTags:{Primary:'fixture'}}:{};
      return {...value,...artwork,ServerId:id(1),...(Object.hasOwn(value,'CollectionType')?{Type:'CollectionFolder'}:{})};
    }
    function json(value:unknown,status=200){
      res.writeHead(status,{'content-type':'application/json'}).end(JSON.stringify(value));
    }
    function items(values:unknown[],paged=true){
      const start=paged?Number(query.get('startIndex')??0):0;
      const limit=paged?Number(query.get('limit')??values.length):values.length;
      json({Items:values.slice(start,start+limit).map(nativeItem),TotalRecordCount:values.length,StartIndex:start});
    }
    if(path==='/System/Info/Public'&&method==='GET'){json({Id:id(1),Version:'12.1.0',LocalAddress:'http://local.fixture.invalid'});return;}
    if(path==='/Users/AuthenticateByName'&&method==='POST'){
      const chunks:Buffer[]=[];
      for await(const chunk of req)chunks.push(chunk);
      const data=JSON.parse(Buffer.concat(chunks).toString());
      if(data.Pw!=='fixture-password'){json({},401);return;}
      revoked=false;admin=data.Username==='fixture-admin';
      json({AccessToken:'fixture-token',User:options.nativeWeb?{...access,ServerId:id(1)}:{Id:access.Id},ServerId:id(1),SessionInfo:{Id:id(70)}});return;
    }
    if(path==='/Sessions/Logout'&&method==='POST'){logouts++;res.writeHead(204).end();return;}
    if(method!=='GET'||!req.headers.authorization?.includes('Token="fixture-token"')||revoked){json({},401);return;}
    if(path==='/Users/Me'){json({...access,Policy:{...access.Policy,IsAdministrator:admin,EnableLiveTvAccess:!options.hideLive&&!options.moviesOnly}});return;}
    if(query.has('userId')&&query.get('userId')!==access.Id){json({},403);return;}
    if(path==='/UserViews'){
      const movies={Id:view,Name:'Fixture Movies',CollectionType:'movies',ImageTags:{Primary:'fixture'}};
      items(options.moviesOnly?[movies]:[movies,{Id:seriesView,Name:'Fixture Series',CollectionType:'tvshows'},
        {Id:collectionsView,Name:'Fixture Collections',CollectionType:'boxsets'}]);return;
    }
    if(path==='/Items/Filters'||path==='/Items/Filters2'){
      json(path.endsWith('2')?{Genres:[{Id:id(40),Name:'Drama'},{Id:id(41),Name:'Mystery'}],AudioLanguages:['English']}
        :{Years:[2024,2022],OfficialRatings:['PG'],Tags:['Fixture']});return;
    }
    if(path==='/Items/'+film+'/Similar'){items(options.reviewTitles?[secondary,reviewTitles[0],reviewTitles[2]]:[secondary]);return;}
    if(path==='/Items/'+film+'/SpecialFeatures'){json([{Name:'Studio interview',Path:'/fixture/private/extra.mkv'}]);return;}
    if(path==='/Items'||options.nativeWeb&&path==='/Items/Latest'){
      const type=query.get('includeItemTypes'), parent=query.get('parentId'),search=query.get('searchTerm')?.toLowerCase()??'';
      const ids=query.get('ids');
      if(ids){
        const allowed=new Set(ids.split(','));
        const results=[...known,...generated].filter(value=>allowed.has(value.Id)&&(!blockedFilm||value.Id!==film));
        results.sort((a,b)=>nameField(a).localeCompare(nameField(b)));
        items(results);return;
      }
      let list=parent===collectionsView||type==='BoxSet'?[box]:type==='Series'||parent===seriesView?[show]:parent===collection?[movie,show]:
        type==='Movie'||parent===view?[movie,secondary,...generated]:[movie,secondary,show,...generated];
      if(options.reviewTitles&&!parent?.startsWith(collectionsView)&&type!=='Series'&&type!=='BoxSet'&&parent!==collection)list=[...reviewTitles,...list];
      if(query.get('genreIds'))list=list.filter(value=>'Genres' in value&&Array.isArray(value.Genres)&&value.Genres.includes(query.get('genreIds')===id(40)?'Drama':'Mystery'));
      if(options.moviesOnly){
        list=list.filter(value=>value.Type==='Movie');
        const sort=query.get('sortBy')?.split(',')[0];
        const order=query.get('sortOrder')==='Descending'?-1:1;
        if(sort==='PremiereDate')list.sort((a,b)=>order*(Number('ProductionYear' in a?a.ProductionYear:0)-Number('ProductionYear' in b?b.ProductionYear:0)));
        else if(sort==='DateCreated')list.sort((a,b)=>order*String('DateCreated' in a?a.DateCreated:'').localeCompare(String('DateCreated' in b?b.DateCreated:'')));
        else if(sort==='CommunityRating'||sort==='CriticRating')list.sort((a,b)=>order*(numberField(a,sort)-numberField(b,sort))||nameField(a).localeCompare(nameField(b)));
        else list.sort((a,b)=>order*nameField(a).localeCompare(nameField(b)));
      }
      if(query.get('filters')==='IsResumable')list=list.filter(value=>value.Id===film);
      if(path==='/Items/Latest'){json(list.slice(0,16).map(nativeItem));return;}
      items(list.filter(value=>(!blockedFilm||value.Id!==film)&&(value.Name.toLowerCase().includes(search)||('OriginalTitle' in value&&String(value.OriginalTitle).toLowerCase().includes(search)))));return;
    }
    if(path==='/UserItems/Resume'){items(options.moviesOnly?[movie]:[movie,installment]);return;}
    if(options.nativeWeb&&path==='/LiveTv/Info'){json({IsEnabled:true,EnabledUsers:[access.Id],Services:[]});return;}
    if(options.nativeWeb&&path==='/Genres'){items([{Id:id(40),Name:'Drama',Type:'Genre'},{Id:id(41),Name:'Mystery',Type:'Genre'}]);return;}
    if(path==='/LiveTv/Channels'){items(options.hideLive?[]:[live]);return;}
    if(path==='/LiveTv/Channels/'+channel){json(options.hideLive?{}:live,options.hideLive?403:200);return;}
    if(path==='/LiveTv/Programs/'+live.CurrentProgram.Id){json(options.hideLive?{}:live.CurrentProgram,options.hideLive?403:200);return;}
    if(path==='/LiveTv/Programs'&&query.get('channelIds')===channel){
      items(options.hideLive?[]:[program('Fictional bulletin',-10),program('Evening magazine',50),{...program('Private fixture guide',110),ChannelId:id(99)}]);return;
    }
    if(path===`/Shows/${series}/Seasons`){items([seasonCard]);return;}
    if(path===`/Shows/${series}/Episodes`&&query.get('seasonId')===season){items([installment]);return;}
    const detail=/^\/Items\/([0-9a-f]{32})$/.exec(path);
    if(detail){
      const match=known.find(item=>item.Id===detail[1])??generated.find(item=>item.Id===detail[1]);
      if(detail[1]===denied.Id||blockedFilm&&detail[1]===film||!match){json({},404);return;}
      json(nativeItem(match));return;
    }
    const asset=/^\/Items\/([a-f0-9]{32})\/Images\/(Primary|Thumb|Logo|Backdrop)(?:\/(\d+))?$/.exec(path);
    if(asset){
      if(options.imageDelay)await new Promise(resolve=>setTimeout(resolve,options.imageDelay));
      if(options.reviewTitles&&reviewTitles.some(value=>value.Id===asset[1])){
        const index=asset[3]??'0',type=asset[2];
        if(asset[1]===id(202)&&type==='Backdrop'&&index==='0'){json({},404);return;}
        let data:Buffer;
        if(type==='Logo'&&(asset[1]===id(204)||asset[1]===id(205))){
          data=await sharp({create:{width:192,height:72,channels:3,background:'#080808'}}).png().toBuffer();
        }else{
          const max=Number(query.get('maxWidth')??320);
          const width=Math.min(max||320,type==='Backdrop'?500:type==='Logo'?192:320);
          const height=Math.round(width*(type==='Primary'?1.45:type==='Logo'?.38:.56));
          data=await picture(String(Number.parseInt(asset[1].slice(-3),16)-200)+':'+type+':'+width,width,height,type==='Logo'&&query.get('format')==='Png');
        }
        res.writeHead(200,{'content-type':'image/png'}).end(data);return;
      }
      if(options.nativeWeb){
        const type=asset[2]!;
        const width=Math.min(400,Math.max(48,Number(query.get('maxWidth'))||260));
        const height=Math.round(width*(type==='Primary'?1.46:type==='Logo'?.35:.56));
        const swatch=Number.parseInt(asset[1]!.slice(-5),16)%17;
        const names=['night-drive','glass-ocean','sunward','northbound','moon-garden','red-earth','paper-stars','small-hours','silverline','evergreen','borrowed-time','last-broadcast','signal-83','after-hours','atlas-house'];
        const filename=fileURLToPath(new URL('../public/art/backdrops/'+names[swatch%names.length]+'.webp',import.meta.url));
        const key="native:"+swatch+':'+type+':'+width;
        let pending=pictures.get(key);
        if(!pending){
          pending=type==='Logo'?picture(swatch%10+':logo:'+width,width,height,true):
            sharp(filename).resize(width,height,{fit:'cover'}).png().toBuffer();
          pictures.set(key,pending);
        }
        const data=await pending;
        res.writeHead(200,{'content-type':'image/png','cache-control':'public,max-age=3600'}).end(data);return;
      }
      res.writeHead(200,{'content-type':'image/png'}).end(tiny);return;
    }
    json({},404);
  });
  await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const addr=server.address();
  if(!addr||typeof addr==='string')throw new Error('Fixture failed to start');
  return {url:`http://127.0.0.1:${addr.port}/fixture`, calls,blockFilm:()=>{blockedFilm=true;},revoke:()=>{revoked=true;},logouts:()=>logouts,
    close:()=>new Promise<void>((resolve,reject)=>{server.close(error=>error?reject(error):resolve());server.closeAllConnections();})};
}
