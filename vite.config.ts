import {execFileSync} from 'node:child_process';
import {defineConfig} from 'vite';

let revision='unknown';
try{revision=execFileSync('git',['rev-parse','--short=12','HEAD'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}
catch{ /* Exported source archives can omit Git metadata. */ }
export default defineConfig({
  define:{'import.meta.env.VITE_RETROFIN_REVISION':JSON.stringify(revision)}
});
