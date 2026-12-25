import {readFile, mkdir, writeFile} from 'node:fs/promises';
import {transformWithEsbuild} from 'vite';

const read=name=>readFile(new URL('../native-css/'+name,import.meta.url),'utf8');
const version='0.1.0';
const output=new URL('../dist/retrofin-css/v'+version+'/',import.meta.url);
await mkdir(output,{recursive:true});
const base=await Promise.all(['tokens.css','interface.css','shelves.css'].map(read));
const themes=[['retrofin',''],['video-store',''],['home-cinema-light','themes/light.css'],['home-cinema-dark','themes/dark.css']];
const inputs=[...themes.map(([name,theme])=>[name,async()=>[...base,theme?await read(theme):''].join('\n')]),
  ...['eco','balanced','ultra'].map(name=>[name,()=>read(name+'.css')])];
for(const [name,source] of inputs){
  const css=await source();
  if(/@import\b|https?:|url\s*\(/i.test(css))throw new Error('Native bundles must be self-contained.');
  const result=await transformWithEsbuild(css,name+'.css',{loader:'css',minify:true,target:'safari16.4'});
  if(result.warnings.length)throw new Error(result.warnings.map(warning=>warning.text).join('\n'));
  await Promise.all([
    writeFile(new URL(name+'.css',output),css),
    writeFile(new URL(name+'.min.css',output),`/*! RetroFin CSS v${version} */\n`+result.code)
  ]);
  console.log(`${name}.min.css ${Buffer.byteLength(result.code)} bytes`);
}
