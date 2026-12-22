import {mkdir,copyFile,rm,readFile,writeFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {join,dirname} from "node:path";
const dir=dirname(fileURLToPath(import.meta.url)),dist=join(dir,"dist");
await rm(dist,{recursive:true,force:true});await mkdir(dist,{recursive:true});
for(const f of ["index.html","joy.js","bank-sync.js","vault.js","cloud-sync.js"])await copyFile(join(dir,"src-public",f),join(dist,f));
for(const f of ["manifest.webmanifest","joy-icon.svg","joy-app-192-v3.png","joy-app-512-v3.png","joy-favicon-v3.png","apple-touch-icon-joy-v3.png"])await copyFile(join(dir,"..",f),join(dist,f));

// The iOS installer may fetch the touch icon without Cloudflare cookies. Pin only the existing public artwork.
const iconData=async file=>"data:image/png;base64,"+(await readFile(join(dist,file))).toString("base64");
const htmlPath=join(dist,"index.html"), manifestPath=join(dist,"manifest.webmanifest");
const apple="https://raw.githubusercontent.com/mgibouin/mon-organisation-/e4e5562c5c79177ddf5657102d2396929834b40a/apple-touch-icon-joy-v3.png";
const html=(await readFile(htmlPath,"utf8"))
  .replace('rel="manifest" href="./manifest.webmanifest?v=3"', 'rel="manifest" crossorigin="use-credentials" href="./manifest.webmanifest?v=6"')
  .replace('./apple-touch-icon-joy-v3.png',apple)
  .replace('./joy-favicon-v3.png',await iconData("joy-favicon-v3.png"));
if(!html.includes(apple)||!html.includes("manifest.webmanifest?v=6"))throw Error("Missing Joy touch icon");
await writeFile(htmlPath,html);
const manifest=JSON.parse(await readFile(manifestPath,"utf8"));
const embedded=await Promise.all(manifest.icons.map(async icon=>({...icon,src:await iconData(icon.src)})));
manifest.icons=[{src:apple,sizes:"180x180",type:"image/png",purpose:"any"},...manifest.icons.map(icon=>({...icon,src:icon.src+"?v=5"})),...embedded];
await writeFile(manifestPath,JSON.stringify(manifest));
