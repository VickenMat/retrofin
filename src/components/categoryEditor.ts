import {demoLibraries,type LibraryDestination} from '../data/home.ts';
import {escapeHtml} from './html.ts';

const storageKey='retrofin:category-preferences:v1';
type CategoryArtwork='default'|'jellyfin'|'local';
interface CategoryPreference {name:string;artwork:CategoryArtwork;image?:string;x:number;y:number;}
const coordinate=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)?Math.max(0,Math.min(100,Math.round(value))):50;
const jpeg=(value:unknown):value is string=>typeof value==='string'&&value.length<=180_000&&/^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(value);
const keyFor=(library:LibraryDestination)=>library.preferenceKey??'demo:'+library.id;

function load():Record<string,CategoryPreference>{
  try{return JSON.parse(localStorage.getItem(storageKey)??'{}')??{};}catch{return {};}
}
function preference(library:LibraryDestination):CategoryPreference {
  const value=load()[keyFor(library)];
  return {
    name:typeof value?.name==='string'?value.name.slice(0,64):'',
    artwork:value?.artwork==='jellyfin'&&library.customArtwork?'jellyfin':value?.artwork==='local'&&jpeg(value.image)?'local':'default',
    image:jpeg(value?.image)?value.image:undefined,x:coordinate(value?.x),y:coordinate(value?.y)
  };
}
function categoryImage(library:LibraryDestination,value:CategoryPreference):string|undefined{
  if(value.artwork==='local')return value.image;
  if(value.artwork==='jellyfin')return library.customArtwork;
  return library.artwork??demoLibraries.find(entry=>entry.kind===library.kind)?.artwork;
}
export function customizeLibraries(libraries:readonly LibraryDestination[]):LibraryDestination[]{
  return libraries.map(library=>{
    const value=preference(library);
    return {...library,name:value.name||library.name,categoryArt:value.artwork==='default'?undefined:categoryImage(library,value),categoryPosition:[value.x,value.y]};
  });
}

async function readLocalCover(file:File):Promise<string>{
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size===0||file.size>4_194_304){
    throw new Error('Choose a JPEG, PNG or WebP image up to 4 MB.');
  }
  const header=new Uint8Array(await file.slice(0,12).arrayBuffer());
  const magic=Array.from(header);
  const png=magic.slice(0,8).join()=== '137,80,78,71,13,10,26,10';
  const jpg=magic.slice(0,3).join()==='255,216,255';
  const webp=String.fromCharCode(...magic.slice(0,4))==='RIFF'&&String.fromCharCode(...magic.slice(8,12))==='WEBP';
  if(!(file.type==='image/png'&&png||file.type==='image/jpeg'&&jpg||file.type==='image/webp'&&webp)){
    throw new Error('The file does not match its image type.');
  }
  const objectUrl=URL.createObjectURL(file);
  try{
    const image=new Image();
    image.src=objectUrl;
    await image.decode();
    const {naturalWidth:width,naturalHeight:height}=image;
    if(width<96||height<96||width>4096||height>4096||width*height>12_000_000)throw new Error('Use an image between 96 and 4096 pixels on each side, up to 12 megapixels.');
    const scale=Math.min(1,480/Math.max(width,height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
    const context=canvas.getContext('2d')!;
    context.fillStyle='#16191e';context.fillRect(0,0,canvas.width,canvas.height);
    context.drawImage(image,0,0,canvas.width,canvas.height);
    const result=canvas.toDataURL('image/jpeg',.82);
    if(!jpeg(result))throw new Error('This image could not be resized for local storage.');
    return result;
  }finally{URL.revokeObjectURL(objectUrl);}
}

export function categoryEditor(library:LibraryDestination,onSave:()=>void):HTMLDialogElement {
  const draft=preference(library);
  const dialog=document.createElement('dialog');
  dialog.className='library-panel category-editor';
  dialog.setAttribute('aria-label','Edit category');
  dialog.innerHTML=`<header><h2>Edit category</h2><button type="button" data-category-cancel aria-label="Close">×</button></header>
    <div class="library-panel-content category-editor-body"><div class="category-preview" aria-hidden="true"><div class="library-sleeve"><img alt=""><strong></strong></div></div>
    <div class="category-fields">
      <label>Display name<input data-category-name maxlength="64" value="${escapeHtml(draft.name||library.name)}" autofocus></label>
      <button type="button" data-category-name-default>Restore default name</button>
      <label>Cover artwork<select data-category-source><option value="default">RetroFin default</option>
        ${library.customArtwork?'<option value="jellyfin">Jellyfin library artwork</option>':''}
        <option value="local">Local image</option></select></label>
      <label>Upload cover<input data-category-file type="file" accept="image/jpeg,image/png,image/webp"></label>
      <label>Horizontal position<input data-category-x type="range" min="0" max="100" value="${draft.x}"></label>
      <label>Vertical position<input data-category-y type="range" min="0" max="100" value="${draft.y}"></label>
      <button type="button" data-category-art-default>Restore default artwork</button>
      <p data-category-message role="status"></p>
    </div></div><div class="filter-actions"><button type="button" data-category-cancel>Cancel</button><button type="button" data-category-save>Save category</button></div>`;
  const name=dialog.querySelector<HTMLInputElement>('[data-category-name]')!;
  const source=dialog.querySelector<HTMLSelectElement>('[data-category-source]')!;
  const file=dialog.querySelector<HTMLInputElement>('[data-category-file]')!;
  const x=dialog.querySelector<HTMLInputElement>('[data-category-x]')!;
  const y=dialog.querySelector<HTMLInputElement>('[data-category-y]')!;
  const image=dialog.querySelector<HTMLImageElement>('.category-preview img')!;
  const title=dialog.querySelector<HTMLElement>('.category-preview strong')!;
  const status=dialog.querySelector<HTMLElement>('[data-category-message]')!;
  const save=dialog.querySelector<HTMLButtonElement>('[data-category-save]')!;
  let upload=0;
  let busy=false;
  const render=()=>{
    draft.name=name.value.trim();
    draft.artwork=source.value as CategoryArtwork;
    draft.x=coordinate(Number(x.value));draft.y=coordinate(Number(y.value));
    const url=categoryImage(library,draft);
    image.hidden=!url;
    if(url&&image.getAttribute('src')!==url)image.src=url;
    else if(!url)image.removeAttribute('src');
    image.style.objectPosition=draft.x+'% '+draft.y+'%';
    title.textContent=draft.name||library.name;
    save.disabled=busy||draft.artwork==='local'&&!draft.image;
  };
  source.value=draft.artwork;
  render();
  dialog.addEventListener('input',render);
  file.addEventListener('change',async()=>{
    const selected=file.files?.[0];
    if(!selected)return;
    const attempt=++upload;
    busy=true;status.textContent='Preparing image…';render();
    try{
      const data=await readLocalCover(selected);
      if(attempt!==upload||!dialog.open)return;
      draft.image=data;source.value='local';status.textContent='';
    }catch(error){
      if(attempt===upload)status.textContent=error instanceof Error?error.message:'Could not open this image.';
    }finally{if(attempt===upload){busy=false;render();}}
  });
  dialog.querySelector('[data-category-name-default]')!.addEventListener('click',()=>{name.value=library.name;render();});
  dialog.querySelector('[data-category-art-default]')!.addEventListener('click',()=>{
    upload++;busy=false;file.value='';draft.image=undefined;source.value='default';x.value=y.value='50';status.textContent='';render();
  });
  dialog.querySelectorAll('[data-category-cancel]').forEach(button=>button.addEventListener('click',()=>dialog.close()));
  save.addEventListener('click',()=>{
    render();
    if(save.disabled)return;
    try{
      const key=keyFor(library), previous=load();
      delete previous[key];
      const saved={...Object.fromEntries(Object.entries(previous).slice(-11)),[key]:{...draft,name:draft.name===library.name?'':draft.name,image:draft.artwork==='local'?draft.image:undefined}};
      localStorage.setItem(storageKey,JSON.stringify(saved));
    }catch{status.textContent='Browser storage is full or unavailable.';return;}
    dialog.close();
    onSave();
  });
  return dialog;
}
