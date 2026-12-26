import {randomUUID} from 'node:crypto';
import {link,mkdir,readFile,readdir,realpath,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import sharp from 'sharp';

const server=new URL('http://127.0.0.1:5186/');
const media=await realpath(process.argv[2]??'');
const count=Number(process.argv[3]??774);
if(!Number.isInteger(count)||count<12||count>774)throw new Error('Choose 12–774 titles.');
const accept='application/json; profile="PascalCase"';
const initial=await fetch(new URL('System/Info/Public',server),{headers:{accept}}).then(res=>res.json());
if(initial.StartupWizardCompleted!==false||!/^12\.1(?:\.0){0,2}$/.test(initial.Version)){
  throw new Error('Start an unconfigured isolated Jellyfin 12.1 at 127.0.0.1:5186.');
}
const clip=join(media,'review-source.mp4');
const entries=await readdir(media);
if(entries.length!==1||entries[0]!=='review-source.mp4')throw new Error('Use a fresh review media directory containing only review-source.mp4.');
const backdrops=['borrowed-time','glass-ocean','signal-83','red-earth','night-drive','atlas-house','after-hours',
  'moon-garden','sunward','last-broadcast','northbound','evergreen','silverline','small-hours','paper-stars'];
const genres=['Mystery','Drama','Science Fiction','Adventure','Thriller','Comedy','Fantasy','Crime','History','Family'];
const pairs=['Glass Ocean','Paper Astronomy','Orchard Signal','Lantern District','Midnight Atlas','Quiet Platform','Garden of Hours','Silver Meridian'];
const actorNames=['Rowan Vale','Avery Finch','Sasha Reed','Jamie Sol'];
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const artRoot=new URL('../public/art/',import.meta.url);
const back=(name)=>new URL(`backdrops/${name}.webp`,artRoot);
const films=join(media,'movies');
const series=join(media,'series');
await mkdir(films);
await mkdir(series);
const art=await Promise.all(backdrops.map(async name=>{
  const source=await readFile(back(name));
  const poster=await sharp(source).resize(448,640,{fit:'cover'}).jpeg({quality:87}).toBuffer();
  const backdrop=await sharp(source).resize(1280,720,{fit:'cover'}).jpeg({quality:86}).toBuffer();
  return {poster,backdrop};
}));
function logo(title){
  const words=title.split(' '), first=words.slice(0,-1).join(' '), last=words.at(-1);
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="740" height="240" viewBox="0 0 740 240"><path stroke="#d2a774" stroke-width="2" d="M68 69H672M68 196H672"/><text text-anchor="middle" fill="#fff6e5" font-family="sans-serif" x="370" y="55" font-size="30" font-weight="bold" letter-spacing="10">${escape(first.toUpperCase())}</text><text text-anchor="middle" fill="#f3d4a8" font-family="serif" x="370" y="169" font-size="99" letter-spacing="-2">${escape(last)}</text></svg>`)).png().toBuffer();
}
let cursor=0;
async function seedFilm(){
  while(cursor<count){
    const index=cursor++;
    const title=pairs[index]??`Archive Reel ${String(index+1).padStart(4,'0')}`;
    const feature=title==='Orchard Signal';
    const year=feature?2024:1980+index%45;
    const folder=join(films,`${title} (${year})`);
    await mkdir(folder);
    const pictures=art[feature?0:index%art.length];
    const creator=feature?'<director>Riley Vale</director><credits>Morgan Vale</credits>':'';
    const people=feature?actorNames.map((name,n)=>`<actor><name>${name}</name><role>${['Mara','Elias','June','Alex'][n]}</role><order>${n}</order></actor>`).join(''):'';
    const plot=feature?'An overnight radio operator follows a signal into an abandoned mountain observatory. Each recording changes the story she thought she knew.':'An original fictional catalog entry for the isolated RetroFin review.';
    const trailer=feature?'<trailer>plugin://plugin.video.youtube/?action=play_video&amp;videoid=MuFixture00</trailer>':'';
    const nfo=`<?xml version="1.0" encoding="utf-8"?><movie><title>${escape(title)}</title><originaltitle>${escape(title)}</originaltitle><sorttitle>${feature?'AAA Orchard Signal':escape(title)}</sorttitle><year>${year}</year><premiered>${year}-11-01</premiered><dateadded>2025-12-01 20:00:00</dateadded><runtime>${feature?106:95}</runtime><rating>${feature?7.8:6.5+(index%20)/10}</rating><criticrating>${feature?91:72}</criticrating><mpaa>PG-13</mpaa><tagline>${feature?'Listen after midnight.':'The fictional collection'}</tagline><plot>${plot}</plot><genre>${genres[index%genres.length]}</genre><genre>${genres[(index+3)%genres.length]}</genre><studio>RetroFin Fictional Films</studio><lockdata>true</lockdata>${creator}${people}${trailer}</movie>`;
    await Promise.all([link(clip,join(folder,`${title} (${year}).mp4`)),writeFile(join(folder,'movie.nfo'),nfo),
      writeFile(join(folder,'poster.jpg'),pictures.poster),writeFile(join(folder,'fanart.jpg'),pictures.backdrop),
      ...(feature?[logo(title).then(data=>writeFile(join(folder,'logo.png'),data)),
        writeFile(join(folder,`${title} (${year}).eng.srt`),'1\n00:00:02,000 --> 00:00:04,000\n[The radio is silent.]\n')]:[])]);
  }
}
await Promise.all(Array.from({length:8},seedFilm));
const show=join(series,'Harbor Studio');
const season=join(show,'Season 01');
await mkdir(season,{recursive:true});
await Promise.all([link(clip,join(season,'Harbor Studio S01E01.mp4')),
  writeFile(join(show,'tvshow.nfo'),'<tvshow><title>Harbor Studio</title><plot>A rehearsal room by the sea.</plot><genre>Drama</genre><lockdata>true</lockdata></tvshow>'),
  writeFile(join(season,'Harbor Studio S01E01.nfo'),'<episodedetails><title>A Room by the Water</title><season>1</season><episode>1</episode><lockdata>true</lockdata></episodedetails>'),
  writeFile(join(show,'poster.jpg'),art[7].poster)]);

const client='MediaBrowser Client="RetroFin Review", Device="Loopback Fixture", DeviceId="retrofin-review-seed", Version="1.0"';
async function api(path,{body,method=body===undefined?'GET':'POST',token,contentType='application/json'}={}){
  const response=await fetch(new URL(path,server),{method,redirect:'error',headers:{
    accept,authorization:token?`${client}, Token="${token}"`:client,...(body===undefined?{}:{'content-type':contentType})
  },body:body===undefined?undefined:contentType==='application/json'?JSON.stringify(body):body});
  if(!response.ok)throw new Error(`${method} ${path.split('?')[0]} returned ${response.status}.`);
  const text=await response.text();
  return text&&response.headers.get('content-type')?.includes('json')?JSON.parse(text):text;
}
await api('Startup/FirstUser');
const password=randomUUID();
await api('Startup/User',{body:{Name:'retrofin-review-admin',Password:password}});
await api('Startup/Complete',{method:'POST'});
const login=(Username,Pw)=>api('Users/AuthenticateByName',{body:{Username,Pw}});
const token=(await login('retrofin-review-admin',password)).AccessToken;
const viewer=await api('Users/New',{token,body:{Name:'fixture-viewer',Password:'fixture-password'}});
if(viewer.Policy.IsAdministrator!==false)throw new Error('The fixture viewer must be a non-administrator.');
for(const [name,kind,mount,type] of [['Movies','movies','movies','Movie'],['TV Shows','tvshows','series','Series']]){
  await api('Library/VirtualFolders?'+new URLSearchParams({name,collectionType:kind,refreshLibrary:'false'}),{token,body:{LibraryOptions:{
    PathInfos:[{Path:'/review-media/'+mount}],EnableRealtimeMonitor:false,EnableInternetProviders:false,EnableChapterImageExtraction:false,
    TypeOptions:[{Type:type,MetadataFetchers:[],ImageFetchers:[],MetadataFetcherOrder:[],ImageFetcherOrder:[]}]
  }}});
}
await api('Library/Refresh',{method:'POST',token});
for(let retry=0;retry<90;retry++){
  const catalog=await api('Items?'+new URLSearchParams({recursive:'true',includeItemTypes:'Movie',limit:'1'}),{token});
  if(catalog.TotalRecordCount===count){
    const view=await login('fixture-viewer','fixture-password');
    const data=await api('Items?'+new URLSearchParams({userId:view.User.Id,recursive:'true',searchTerm:'Orchard Signal',fields:'People,RemoteTrailers'}),{token:view.AccessToken});
    if(!data.Items.length)throw new Error('The complete featured movie did not appear.');
    const portraits=new Map([...actorNames,'Riley Vale','Morgan Vale'].map((name,index)=>[name,index+1]));
    for(const person of data.Items[0].People){
      const index=portraits.get(person.Name);
      if(index===undefined)continue;
      const bytes=await readFile(new URL(`fictional-cast-${index}.webp`,artRoot));
      await api(`Items/${person.Id}/Images/Primary`,{token,body:bytes.toString('base64'),contentType:'image/webp'});
    }
    await api('Sessions/Logout',{token:view.AccessToken,method:'POST'});
    await api('Sessions/Logout',{token,method:'POST'});
    console.log(`Isolated Jellyfin has ${count} Movies and a non-administrator viewer at ${server.origin}.`);
    process.exit(0);
  }
  await new Promise(resolve=>setTimeout(resolve,2000));
}
throw new Error('Jellyfin did not finish scanning the review catalog.');
