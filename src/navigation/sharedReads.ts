type Flight<T>={controller:AbortController;readers:number;promise:Promise<T>};

/** A read is cancelled upstream only after every interested caller has left. */
export class SharedReads<T>{
  private pending=new Map<string,Flight<T>>();
  get size(){return this.pending.size;}
  read(key:string,signal:AbortSignal,request:(signal:AbortSignal)=>Promise<T>):Promise<T>{
    if(signal.aborted)return Promise.reject(signal.reason);
    let flight=this.pending.get(key);
    if(!flight||flight.controller.signal.aborted){
      const controller=new AbortController();
      const promise=Promise.resolve().then(()=>request(controller.signal));
      flight={controller,readers:0,promise};
      this.pending.set(key,flight);
      const active=flight;
      const clear=()=>{if(this.pending.get(key)===active)this.pending.delete(key);};
      void promise.then(clear,clear);
    }
    const active=flight;
    active.readers++;
    return new Promise<T>((resolve,reject)=>{
      const clear=()=>{
        signal.removeEventListener('abort',abort);
        active.readers--;
        if(!active.readers&&this.pending.get(key)===active)active.controller.abort();
      };
      const abort=()=>{clear();reject(signal.reason);};
      signal.addEventListener('abort',abort,{once:true});
      void active.promise.then(
        value=>{if(!signal.aborted){clear();resolve(value);}},
        error=>{if(!signal.aborted){clear();reject(error);}}
      );
    });
  }
  clear(){
    for(const flight of this.pending.values())flight.controller.abort();
    this.pending.clear();
  }
}
