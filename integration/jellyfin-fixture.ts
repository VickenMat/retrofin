import {createServer} from 'node:http';

const id=(n:number)=>n.toString(16).padStart(32,'0');
const view=id(3),seriesView=id(4),collectionsView=id(5),film=id(10),series=id(20),season=id(21),episode=id(22),collection=id(24),channel=id(26),person=id(28);
const tiny=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jU6AAAAAASUVORK5CYII=','base64');
const personCard={Id:person,Name:'Rowan Example',Type:'Actor',Role:'Morgan',PrimaryImageTag:'fixture'};
const movie={Id:film,Name:'Orchard Signal',Type:'Movie',Genres:['Mystery','Science fiction'],ProductionYear:2024,OfficialRating:'PG',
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
const secondary={Id:id(11),Name:'Paper Astronomy',Type:'Movie',Genres:['Science fiction'],ProductionYear:2021};
const access={Id:id(2),Name:'Fixture viewer',Policy:{IsAdministrator:false,IsDisabled:false,EnableMediaPlayback:true,EnableLiveTvAccess:true}};
const denied={Id:id(99),Name:'Private fixture title',Type:'Movie',Path:'/fixture/private/blocked.mkv'};
export interface FixtureRequest {method:string;path:string;query:URLSearchParams;}
export async function startJellyfinFixture(options:{count?:number;hideLive?:boolean;moviesOnly?:boolean}={}){
  let revoked=false,blockedFilm=false,admin=false,logouts=0;
  const calls:FixtureRequest[]=[];
  const generated=Array.from({length:Math.max(0,(options.count??2)-2)},(_,index)=>({Id:id(100+index),Name:`Fixture Film ${String(index+1).padStart(5,'0')}`,
    Type:'Movie',Genres:[['Drama','Mystery','Action','Comedy'][index%4]],ProductionYear:1980+index%45}));
  const known=[movie,secondary,show,seasonCard,installment,box,live];
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url??'/','http://127.0.0.1');
    const path=url.pathname.replace(/^\/fixture/,'');
    const method=req.method??'GET', query=url.searchParams;
    calls.push({method,path,query});
    function json(value:unknown,status=200){
      res.writeHead(status,{'content-type':'application/json'}).end(JSON.stringify(value));
    }
    function items(values:unknown[],paged=true){
      const start=paged?Number(query.get('startIndex')??0):0;
      const limit=paged?Number(query.get('limit')??values.length):values.length;
      json({Items:values.slice(start,start+limit),TotalRecordCount:values.length,StartIndex:start});
    }
    if(path==='/System/Info/Public'&&method==='GET'){json({Id:id(1),Version:'12.1.0',LocalAddress:'http://local.fixture.invalid'});return;}
    if(path==='/Users/AuthenticateByName'&&method==='POST'){
      const chunks:Buffer[]=[];
      for await(const chunk of req)chunks.push(chunk);
      const data=JSON.parse(Buffer.concat(chunks).toString());
      if(data.Pw!=='fixture-password'){json({},401);return;}
      revoked=false;admin=data.Username==='fixture-admin';
      json({AccessToken:'fixture-token',User:{Id:access.Id}});return;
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
    if(path==='/Items/'+film+'/Similar'){items([secondary]);return;}
    if(path==='/Items/'+film+'/SpecialFeatures'){json([{Name:'Studio interview',Path:'/fixture/private/extra.mkv'}]);return;}
    if(path==='/Items'){
      const type=query.get('includeItemTypes'), parent=query.get('parentId'),search=query.get('searchTerm')?.toLowerCase()??'';
      const ids=query.get('ids');
      if(ids){items([...known,...generated].filter(value=>value.Id===ids&&(!blockedFilm||value.Id!==film)));return;}
      let list=parent===collectionsView||type==='BoxSet'?[box]:type==='Series'||parent===seriesView?[show]:parent===collection?[movie,show]:
        type==='Movie'||parent===view?[movie,secondary,...generated]:[movie,secondary,show,...generated];
      if(query.get('genreIds'))list=list.filter(value=>'Genres' in value&&Array.isArray(value.Genres)&&value.Genres.includes(query.get('genreIds')===id(40)?'Drama':'Mystery'));
      if(options.moviesOnly){
        list=list.filter(value=>value.Type==='Movie');
        const sort=query.get('sortBy')?.split(',')[0];
        const order=query.get('sortOrder')==='Descending'?-1:1;
        if(sort==='PremiereDate')list.sort((a,b)=>order*(Number('ProductionYear' in a?a.ProductionYear:0)-Number('ProductionYear' in b?b.ProductionYear:0)));
        else if(sort==='DateCreated')list.sort((a,b)=>order*String('DateCreated' in a?a.DateCreated:'').localeCompare(String('DateCreated' in b?b.DateCreated:'')));
        else list.sort((a,b)=>order*a.Name.localeCompare(b.Name));
      }
      if(query.get('filters')==='IsResumable')list=list.filter(value=>value.Id===film);
      items(list.filter(value=>(!blockedFilm||value.Id!==film)&&value.Name.toLowerCase().includes(search)));return;
    }
    if(path==='/UserItems/Resume'){items(options.moviesOnly?[movie]:[movie,installment]);return;}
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
      json(match);return;
    }
    if(/^\/Items\/[a-f0-9]{32}\/Images\/(Primary|Logo|Backdrop)$/.test(path)){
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
