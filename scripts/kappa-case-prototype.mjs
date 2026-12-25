import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const base=process.env.RETROFIN_TEST_URL??'http://127.0.0.1:5175';
const output=process.argv[2]??'test-artifacts/live-kappa/private/renderer';
await mkdir(output,{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
const results=[];

try {
  for(const [preset,segments,pixelRatio] of [['performance',4,1],['balanced',8,1.5],['showcase',12,2]]){
    const context=await browser.newContext({viewport:{width:1440,height:900}});
    await context.addInitScript(value=>localStorage.setItem('retrofin:settings',JSON.stringify({
      preset:value,autoRotate:false,overrides:{'glass-ocean':'DVD'}
    })),preset);
    const page=await context.newPage();
    await page.goto(base+'/#glass-ocean');
    await page.locator('.viewer-case').waitFor();
    const audit=await page.evaluate(async ({segments,pixelRatio})=>{
      const stage=document.querySelector('.viewer-stage');
      const css=document.querySelector('.viewer-rotator');
      const summarize=(samples)=>{
        const ordered=[...samples].sort((a,b)=>a-b);
        return {samples:ordered.length,median:ordered[Math.floor(ordered.length/2)],p95:ordered[Math.ceil(ordered.length*.95)-1],worst:ordered.at(-1)};
      };
      const sample=async paint=>{
        const durations=[],cpu=[];
        let previous;
        for(let step=0;step<=120;step++){
          await new Promise(resolve=>requestAnimationFrame(time=>{
            if(previous!==undefined)durations.push(time-previous);
            previous=time;
            const start=performance.now();
            paint(step*Math.PI/60);
            cpu.push(performance.now()-start);
            resolve();
          }));
        }
        return {frames:summarize(durations),updates:summarize(cpu)};
      };
      const cssFrames=await sample(angle=>{css.style.transform=`rotateX(18deg) rotateY(${angle}rad)`;});
      css.style.transform='rotateX(18deg) rotateY(0.68rad)';
      const canvas=document.createElement('canvas');
      const size=420;
      canvas.width=canvas.height=Math.round(size*pixelRatio);
      Object.assign(canvas.style,{width:size+'px',height:size+'px',maxWidth:'100%',display:'block',margin:'0 auto'});
      const gl=canvas.getContext('webgl',{alpha:true,antialias:true,preserveDrawingBuffer:true});
      if(!gl)return {css:cssFrames,webgl:'Unavailable'};
      const program=gl.createProgram();
      const shaders=[
        [gl.VERTEX_SHADER,`
          attribute vec3 point; attribute vec3 normal; uniform float angle;
          varying vec3 n; varying vec3 p;
          vec3 turn(vec3 v) {
            float c=cos(angle),s=sin(angle);
            vec3 y=vec3(c*v.x+s*v.z,v.y,-s*v.x+c*v.z);
            return vec3(y.x,.95*y.y-.31*y.z,.31*y.y+.95*y.z);
          }
          void main() {
            p=point; n=turn(normal);
            vec3 t=turn(point); float w=1.0-.30*t.z;
            gl_Position=vec4(t.x*.71,t.y*.71,-t.z*.6,w);
          }`],
        [gl.FRAGMENT_SHADER,`
          precision mediump float;
          varying vec3 n; varying vec3 p;
          void main() {
            bool printed=abs(p.z)>.067 && abs(p.x)<.635 && abs(p.y)<.905;
            vec3 color=printed?mix(vec3(.09,.25,.34),vec3(.65,.55,.27),smoothstep(-.8,.85,p.y)):vec3(.10,.12,.14);
            float light=max(0.0,dot(normalize(n),normalize(vec3(-.45,.75,.7))));
            gl_FragColor=vec4(color*(.46+light*.76)+vec3(.13)*pow(light,14.0),1.0);
          }`]
      ];
      for(const [type,source] of shaders){
        const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
        if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program,shader);
      }
      gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      const vertices=[];
      const extent=[.675,.95,.07],radius=.024;
      const vertex=(axis,side,u,v)=>{
        const point=[0,0,0];
        point[axis]=extent[axis]*side;
        point[(axis+1)%3]=u*extent[(axis+1)%3];
        point[(axis+2)%3]=v*extent[(axis+2)%3];
        const center=point.map((value,index)=>Math.max(-extent[index]+radius,Math.min(extent[index]-radius,value)));
        const offset=point.map((value,index)=>value-center[index]);
        const length=Math.hypot(...offset);
        const normal=offset.map(value=>value/length);
        vertices.push(...center.map((value,index)=>value+normal[index]*radius),...normal);
      };
      const stops=axis=>[-1,-1+radius/extent[axis],...Array.from({length:segments-1},(_,i)=>-1+2*(i+1)/segments),1-radius/extent[axis],1].sort((a,b)=>a-b);
      for(let axis=0;axis<3;axis++){
        const u=stops((axis+1)%3),v=stops((axis+2)%3);
        for(const side of [-1,1])for(let i=1;i<u.length;i++)for(let j=1;j<v.length;j++){
          const a=[u[i-1],v[j-1]],b=[u[i],v[j-1]],c=[u[i],v[j]],d=[u[i-1],v[j]];
          for(const [s,t] of [a,b,c,a,c,d])vertex(axis,side,s,t);
        }
      }
      const buffer=gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
      for(const [name,offset] of [['point',0],['normal',12]]){
        const attribute=gl.getAttribLocation(program,name);
        gl.enableVertexAttribArray(attribute);gl.vertexAttribPointer(attribute,3,gl.FLOAT,false,24,offset);
      }
      gl.enable(gl.DEPTH_TEST);
      const angle=gl.getUniformLocation(program,'angle');
      const draw=value=>{
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.uniform1f(angle,value);
        gl.drawArrays(gl.TRIANGLES,0,vertices.length/6);
      };
      stage.replaceChildren(canvas);
      const webgl=await sample(draw);
      draw(.68);
      return {css:cssFrames,webgl,meshBytes:vertices.length*4,triangles:vertices.length/18,
        bufferPixels:canvas.width*canvas.height,gpu:gl.getParameter(gl.RENDERER)};
    },{segments,pixelRatio});
    results.push({preset,...audit});
    await page.locator('.viewer-stage').screenshot({path:join(output,`${preset}-procedural.png`)});
    await context.close();
  }
  await writeFile(join(output,'renderer-profile.json'),JSON.stringify(results,null,2));
  console.log(JSON.stringify(results));
}finally{await browser.close();}
