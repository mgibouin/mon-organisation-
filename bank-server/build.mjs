import {mkdir,copyFile,rm} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {join,dirname} from "node:path";
const dir=dirname(fileURLToPath(import.meta.url)),dist=join(dir,"dist");
await rm(dist,{recursive:true,force:true});await mkdir(dist,{recursive:true});
for(const f of ["index.html","joy.js","bank-sync.js","vault.js","cloud-sync.js"])await copyFile(join(dir,"src-public",f),join(dist,f));
for(const f of ["manifest.webmanifest","joy-icon.svg","joy-app-192-v3.png","joy-app-512-v3.png","joy-favicon-v3.png","apple-touch-icon-joy-v3.png"])await copyFile(join(dir,"..",f),join(dist,f));
