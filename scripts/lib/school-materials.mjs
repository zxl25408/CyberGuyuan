/** Small deterministic ceramic/paving PBR textures, authored here from scratch.
 * No source-image pixels or AI-generated facades. Pixel size is not survey evidence.
 */
import fs from 'node:fs';
import path from 'node:path';
import {deflateSync} from 'node:zlib';
function crc32(b){let c=0xffffffff;for(const x of b){c^=x;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function png(size,pixel){
 const data=Buffer.alloc((size*3+1)*size);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const c=pixel(x,y);for(let k=0;k<3;k++)data[y*(size*3+1)+1+x*3+k]=Math.max(0,Math.min(255,Math.round(c[k])));}
 const chunk=(name,data)=>{const t=Buffer.from(name),b=Buffer.alloc(data.length+12);b.writeUInt32BE(data.length);t.copy(b,4);data.copy(b,8);b.writeUInt32BE(crc32(Buffer.concat([t,data])),b.length-4);return b;};
 const h=Buffer.alloc(13);h.writeUInt32BE(size);h.writeUInt32BE(size,4);h[8]=8;h[9]=2;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',h),chunk('IDAT',deflateSync(data,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}
export function buildSchoolMaterials(out,glb){
 const dir=path.join(out,'textures/no1-high');fs.mkdirSync(dir,{recursive:true});
 const noise=(x,y)=>((Math.imul(x+13,374761393)^Math.imul(y+7,668265263))>>>0)%13-6;
 const textures={};
 for(const type of ['tile','paving']){
  const sx=type==='tile'?128:256,sy=type==='tile'?64:256;
  const seam=(x,y)=>x%sx<2||y%sy<2;
  const albedo=png(512,(x,y)=>{const n=noise(x,y)*(type==='tile'?.22:.6),joint=seam(x,y)?-17:0,base=type==='tile'?[226,228,223]:[173,175,168];return base.map(v=>v+n+joint);});
  const orm=png(512,(x,y)=>[seam(x,y)?235:255,type==='tile'?192:238,0]);
  const normal=png(512,(x,y)=>[x%sx===2?144:x%sx===sx-1?112:128,y%sy===2?144:y%sy===sy-1?112:128,254]);
  textures[type]={};
  for(const [channel,bytes] of Object.entries({albedo,orm,normal})){
   const file=`${type}-${channel}.png`;fs.writeFileSync(path.join(dir,file),bytes);
   textures[type][channel]=glb.texture('textures/no1-high/'+file);
  }
 }
 const result={};
 for(const [name,base,rough,metal,texture] of [
  ['school-wall',[1,1,1],1,0,'tile'],['school-paving',[1,1,1],1,0,'paving'],
  ['school-stone',[.73,.75,.72],.84,0],['school-band',[.43,.47,.48],.87,0],
  ['school-frame',[.78,.81,.80],.38,.20],['school-glass',[.075,.13,.17],.28,.12],
  ['school-glass-alt',[.09,.16,.20],.33,.08],['school-dark',[.11,.14,.15],.95,0],
  ['school-rail',[.60,.64,.62],.40,.45],['school-hedge',[.16,.27,.07],.95,0]
 ]){
  const index=glb.material('xueyuan-'+name,base,rough,metal);result[name]=index;
  if(texture){const t=textures[texture],m=glb.json.materials[index];m.pbrMetallicRoughness.baseColorTexture={index:t.albedo};m.pbrMetallicRoughness.metallicRoughnessTexture={index:t.orm};m.normalTexture={index:t.normal,scale:.22};m.occlusionTexture={index:t.orm,strength:.25};}
 }
 return result;
}
