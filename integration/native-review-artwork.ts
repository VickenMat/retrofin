import {randomBytes} from 'node:crypto';
import type {IncomingMessage, ServerResponse} from 'node:http';

const cookieName = 'RetroFinNativeReview';
const idPattern = /^[a-f0-9]{32}$/;
const revisionPattern = /^[a-f0-9]{24}$/;
const imageTypes = /^image\/(?:png|jpe?g|webp|avif)$/;
const surfaces = {front:'front', spine:'spine', back:'rear', disc:'disc', interior:'insert'} as const;
type Surface = keyof typeof surfaces;
type Texture = {revision:string};
type Textures = Partial<Record<Surface,Texture>>;
type Session = {token:string; expires:number};
type ReviewOptions = {
  viewerId:string;
  mirrorItemId:string;
  nativeViewer:(token:string)=>Promise<boolean>;
  mirrorItem:(token:string,id:string)=>Promise<boolean>;
  sourceAllowed:()=>Promise<boolean>;
  manifest:()=>Promise<Textures>;
  artwork:(surface:Surface,revision:string)=>Promise<{mime:string; data:Uint8Array}>;
  runtimeByItem?:ReadonlyMap<string,number>;
  runtimeItems?:(token:string)=>Promise<ReadonlySet<string>>;
  now?:()=>number;
  lifetimeMs?:number;
};

function surfaceName(value:string):value is Surface {
  return Object.hasOwn(surfaces,value);
}

function deny(response:ServerResponse,status:number) {
  response.writeHead(status,{'cache-control':'private, no-store', 'x-content-type-options':'nosniff'});
  response.end();
}

function write(response:ServerResponse,mime:string,value:string|Uint8Array) {
  response.writeHead(200,{
    'content-type':mime,
    'cache-control':'private, no-store',
    'cross-origin-resource-policy':'same-origin',
    'x-content-type-options':'nosniff',
    'vary':'Cookie',
  });
  response.end(value);
}

export function reviewCookie(value:string|undefined,seconds:number) {
  // This gateway only binds to HTTP loopback. A network deployment needs TLS
  // and Secure set on its own host-only cookie.
  return `${cookieName}=${value??''}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${seconds}`;
}

export function stripReviewCookie(cookie:string|undefined) {
  return cookie?.split(';').filter(part=>part.trim().split('=',1)[0]!==cookieName).join(';');
}

export class NativeReviewArtwork {
  readonly #options:ReviewOptions;
  readonly #sessions=new Map<string,Session>();
  readonly #now:()=>number;
  readonly #lifetime:number;

  constructor(options:ReviewOptions) {
    if(!idPattern.test(options.viewerId)||!idPattern.test(options.mirrorItemId))throw new Error('Invalid review identity.');
    this.#options=options;
    this.#now=options.now??Date.now;
    this.#lifetime=options.lifetimeMs??15*60*1000;
  }

  #key(cookie:string|undefined) {
    const value=cookie?.split(';').map(part=>part.trim()).find(part=>part.startsWith(cookieName+'='))?.slice(cookieName.length+1);
    return value&&/^[A-Za-z0-9_-]{43}$/.test(value)?value:undefined;
  }

  async signIn(value:unknown,existingCookie:string|undefined) {
    this.forget(existingCookie);
    if(!value||typeof value!=='object')return undefined;
    const {User:user,AccessToken:token}=value as {User?:{Id?:string; Policy?:{IsAdministrator?:boolean}};AccessToken?:unknown};
    if(user?.Id!==this.#options.viewerId||user.Policy?.IsAdministrator!==false||typeof token!=='string'||token.length>512||!await this.#options.nativeViewer(token))return undefined;
    for(const [key,session] of this.#sessions)if(session.expires<=this.#now())this.#sessions.delete(key);
    while(this.#sessions.size>=32)this.#sessions.delete(this.#sessions.keys().next().value!);
    const key=randomBytes(32).toString('base64url');
    this.#sessions.set(key,{token,expires:this.#now()+this.#lifetime});
    return reviewCookie(key,Math.ceil(this.#lifetime/1000));
  }

  forget(cookie:string|undefined) {
    const key=this.#key(cookie);
    if(key)this.#sessions.delete(key);
  }

  async #session(cookie:string|undefined) {
    const key=this.#key(cookie);
    const session=key&&this.#sessions.get(key);
    if(!session||!key)return undefined;
    if(session.expires<=this.#now()||!await this.#options.nativeViewer(session.token)){
      this.#sessions.delete(key);
      return undefined;
    }
    return session;
  }

  async handle(request:IncomingMessage,response:ServerResponse,url:URL) {
    if(request.method!=='GET'||request.headers['sec-fetch-site']==='cross-site')return deny(response,403);
    const session=await this.#session(request.headers.cookie);
    if(!session)return deny(response,401);
    const {mirrorItemId,mirrorItem,sourceAllowed,manifest,artwork}=this.#options;
    if(url.pathname==='/_retrofin/review.css'&&!url.search){
      const idSelector=(id:string)=>`#itemDetailPage:not(.hide,[hidden]):has(.mainDetailButtons [data-id="${id}"],.mainDetailButtons [data-itemid="${id}"])`;
      const permitted=await this.#options.runtimeItems?.(session.token)??new Set<string>();
      const runtimeRules=Array.from(this.#options.runtimeByItem??[]).flatMap(([id,min])=>{
        if(!permitted.has(id)||!idPattern.test(id)||!Number.isInteger(min)||min<1||min>720)return [];
        const hours=Math.floor(min/60);
        const duration=hours?`${hours} h ${min%60} min`:`${min} min`;
        return [`${idSelector(id)}{--rf-source-runtime:"Original runtime ${duration} • Sample clip playback";}`];
      }).join('\n');
      let artRule='';
      if(await mirrorItem(session.token,mirrorItemId)&&await sourceAllowed()){
        try {
          const current=await manifest();
          const vars=Object.entries(current).flatMap(([kind,value])=>{
            if(!surfaceName(kind)||!revisionPattern.test(value.revision))return [];
            return [`--rf-art-${surfaces[kind]}:url("/_retrofin/art/${mirrorItemId}/${kind}?v=${value.revision}");`];
          }).join('');
          if(vars)artRule=`${idSelector(mirrorItemId)} .detailImageContainer.hide-mobile .portraitCard{${vars}}`;
        }catch {
          // The local movie metadata and the native case remain available when CE is unavailable.
        }
      }
      const notice='html #itemDetailPage:not(.hide,[hidden]):has(.mainDetailButtons .btnPlay:not(.hide)) .itemMiscInfo::after{content:var(--rf-source-runtime,"Sample clip playback");display:block;flex-basis:100%;margin-block:.25rem .1rem;font-size:.81rem;font-weight:700;color:var(--rf-detail-label)}';
      const tracks='html #itemDetailPage:not(.hide,[hidden]) .trackSelections:not(.hide):not(:empty)::before{content:"Sample clip tracks and technical details";display:block;font-size:.77rem;color:var(--rf-detail-muted);margin-block:.25rem}';
      return write(response,'text/css; charset=utf-8',[notice,tracks,runtimeRules,artRule].join('\n'));
    }
    const match=/^\/_retrofin\/art\/([a-f0-9]{32})\/([a-z]+)$/.exec(url.pathname);
    const revision=url.searchParams.get('v')??'';
    if(!match||match[1]!==mirrorItemId||!surfaceName(match[2]!)||url.searchParams.size!==1||!revisionPattern.test(revision))return deny(response,404);
    if(!await mirrorItem(session.token,mirrorItemId)||!await sourceAllowed())return deny(response,403);
    const surface=match[2]!;
    try {
      // Re-resolve the approved manifest before accepting a version, even for a
      // conditional request. Browser caches and storage never own permission state.
      const current=(await manifest())[surface];
      if(current?.revision!==revision)return deny(response,404);
      const result=await artwork(surface,revision);
      if(!imageTypes.test(result.mime)||!result.data.byteLength||result.data.byteLength>4*1024*1024)return deny(response,404);
      return write(response,result.mime,result.data);
    }catch {return deny(response,404);}
  }
}
