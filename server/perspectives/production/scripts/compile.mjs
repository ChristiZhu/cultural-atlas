import {build} from 'esbuild';
import {mkdir,copyFile} from 'node:fs/promises';
const config={external:["/cultural-atlas/*"],bundle:true,platform:'browser',format:'esm',target:'es2022',minify:true,legalComments:'inline'};
const login=await build({...config,entryPoints:['shared/login.js'],write:false});
await mkdir('dist/server',{recursive:true});await mkdir('dist/.openai',{recursive:true});
await copyFile('.openai/hosting.json','dist/.openai/hosting.json');
await build({...config,entryPoints:['src/index.js'],outfile:'dist/server/index.js',
  define:{LOGIN_JS:JSON.stringify(login.outputFiles[0].text)},external:['/cultural-atlas/*']});
