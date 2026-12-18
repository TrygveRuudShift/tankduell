import {readFileSync} from 'node:fs';
const files={'/':['index.html','text/html'],'/style.css':['style.css','text/css'],'/game.js':['game.js','text/javascript']};
const assets=Object.fromEntries(Object.entries(files).map(([url,[file,type]])=>[url,{data:readFileSync(new URL('../worker/assets/'+file,import.meta.url),'utf8'),type}]));
process.stdout.write('const ASSETS = '+JSON.stringify(assets)+';\n'+readFileSync(new URL('../worker/index.js',import.meta.url),'utf8'));
