import {readFileSync,writeFileSync} from 'node:fs';
const engine=readFileSync(new URL('../backend/src/module/tenant/ai/copilot.engine.js',import.meta.url),'utf8').replace(/^export /gm,'');
const html=readFileSync(new URL('./template.html',import.meta.url),'utf8').replace('/* ENGINE */',()=>engine);
writeFileSync(new URL('./ProjectHub_Interactive_Demo.html',import.meta.url),html);
