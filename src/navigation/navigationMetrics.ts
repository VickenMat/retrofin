type Journey='library'|'details';
type Milestone='route'|'catalog'|'normalized'|'shelves'|'indexReady'|'imageRequest'|'firstImage'|'visibleImages'|'manifest'|'texture'|'detailShell'|'hydrated'|'serverRetrieval'|'serverNormalization'|'grouping'|'layout'|'completeTextures';

class NavigationMetrics {
  enabled=false;
  private active?:{kind:Journey;start:number;marks:Partial<Record<Milestone,number>>};
  private recent:NonNullable<NavigationMetrics['active']>[]=[];
  begin(kind:Journey):void{
    if(!this.enabled)return;
    const trace={kind,start:performance.now(),marks:{}};
    this.active=trace;
    this.recent.push(trace);
    if(this.recent.length>24)this.recent.shift();
  }
  mark(name:Milestone):void{
    const active=this.active;
    if(active)active.marks[name]??=Math.round((performance.now()-active.start)*10)/10;
  }
  duration(name:Milestone,ms:number):void{
    if(this.active)this.active.marks[name]??=Math.round(ms*10)/10;
  }
  server(timing:{retrievalMs:number;normalizationMs:number}):void{
    if(!this.active)return;
    this.active.marks.serverRetrieval??=timing.retrievalMs;
    this.active.marks.serverNormalization??=timing.normalizationMs;
  }
  generation(){return this.active;}
  get enabledNow(){return this.enabled&&Boolean(this.active);}
  snapshot(){
    return this.recent.map(({kind,marks})=>({kind,...marks}));
  }
  clear():void{this.active=undefined;this.recent=[];}
}
export const navigationMetrics=new NavigationMetrics();
