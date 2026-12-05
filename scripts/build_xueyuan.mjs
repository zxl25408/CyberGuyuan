/** Offline corridor reconstruction: source footprints, estimated heights, authored surfaces.
 * No panorama textures or credentials are distributed. Geometry is merged by 640m cell/role.
 */
import fs from 'node:fs';
import path from 'node:path';
import earcut from 'earcut';
import {GLB,normalsOf,ribbon} from './lib/guyuan-geometry.mjs';
import {buildSchoolFrontage} from './lib/school-frontage.mjs';

const ROOT=path.resolve(import.meta.dirname,'..'),OUT=path.join(ROOT,'public/city');
const spec=JSON.parse(fs.readFileSync(path.join(ROOT,'data/landmarks/xueyuan-corridor.json'),'utf8'));
const city=JSON.parse(fs.readFileSync(path.join(OUT,'city.json'),'utf8'));
const schoolSpec=JSON.parse(fs.readFileSync(path.join(ROOT,'data/landmarks/no1-high-frontage.json'),'utf8'));
const bespokeSchoolIds=new Set(schoolSpec.buildings.map(b=>b.sourceId));
const glb=new GLB(OUT),buckets=new Map();
const materials={};
for(const [name,color,rough,metal] of [
 ['plaster',[.82,.78,.69],.86,0],['brick',[.58,.40,.31],.87,0],
 ['school',[.88,.88,.84],.80,0],['stone',[.72,.73,.70],.78,0],
 ['glass',[.14,.24,.30],.32,.04],['roof',[.28,.30,.31],.9,0],
 ['trim',[.78,.79,.76],.7,0],['canopy',[.24,.33,.36],.30,.05],
 ['road-white',[.88,.88,.82],.86,0],['road-yellow',[.84,.65,.15],.9,0],
 ['paving',[.53,.54,.52],.94,0],['green',[.21,.33,.16],1,0],
]) materials[name]=glb.material('xueyuan-'+name,color,rough,metal);

function append(role,geom,x,z){
 if(!geom.indices.length)return;
 const gx=Math.floor(x/640),gz=Math.floor(z/640),key=`${gx},${gz},${role}`;
 let b=buckets.get(key);
 if(!b){b={gx,gz,role,positions:[],normals:[],uvs:[],indices:[]};buckets.set(key,b);}
 const offset=b.positions.length/3;
 b.positions.push(...geom.positions);b.normals.push(...geom.normals);
 b.uvs.push(...(geom.uvs??Array(geom.positions.length/3*2).fill(0)));
 for(const i of geom.indices)b.indices.push(i+offset);
}
function face(points){
 const positions=points.flat(),indices=[0,2,1,0,3,2];
 return {positions,indices,normals:normalsOf(positions,indices),uvs:[0,0,1,0,1,1,0,1]};
}
function signedArea(r){let a=0;for(let i=0;i<r.length-1;i++)a+=r[i][0]*r[i+1][1]-r[i+1][0]*r[i][1];return a/2;}
function orient(r,positive){return (signedArea(r)>0)===positive?r:[...r].reverse();}
function roof(rings,y){
 const flat=[],holes=[],positions=[];
 for(const [i,r] of rings.entries()){
  if(i)holes.push(flat.length/2);
  for(const [x,z] of r.slice(0,-1)){flat.push(x,z);positions.push(x,y,z);}
 }
 const t=earcut(flat,holes,2),indices=[];
 for(let i=0;i<t.length;i+=3){
  const a=t[i],b=t[i+1],c=t[i+2];
  const cross=(flat[b*2]-flat[a*2])*(flat[c*2+1]-flat[a*2+1])-(flat[b*2+1]-flat[a*2+1])*(flat[c*2]-flat[a*2]);
  indices.push(a,cross>0?c:b,cross>0?b:c);
 }
 return {positions,indices,normals:normalsOf(positions,indices),uvs:flat.map(v=>v/8)};
}
function block(role,x,z,w,d,y,h){
 const rings=[[[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2],[x-w/2,z-d/2]]];
 append(role,roof(rings,y+h),x,z);
 for(let i=0;i<4;i++){
  const a=rings[0][i],b=rings[0][i+1];
  append(role,face([[a[0],y,a[1]],[b[0],y,b[1]],[b[0],y+h,b[1]],[a[0],y+h,a[1]]]),x,z);
 }
}

let triangles=0;
for(const building of spec.buildings){
 if(bespokeSchoolIds.has(building.sourceId))continue;
 const rings=building.rings.map((r,i)=>orient(r,i===0));
 const cx=rings[0].reduce((s,p)=>s+p[0],0)/rings[0].length,cz=rings[0].reduce((s,p)=>s+p[1],0)/rings[0].length;
 const {height:h,floors,profile}=building;
 const government=profile==='government',school=['school','campus'].includes(profile);
 const role=government?'glass':school?'school':profile==='commercial'?'stone':profile==='tower'?'plaster':'plaster';
 append('roof',roof(rings,h),cx,cz);
 for(const ring of rings)for(let i=0;i<ring.length-1;i++){
  const a=ring[i],b=ring[i+1],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
  if(len<.4)continue;
  const ux=dx/len,uz=dz/len,nx=uz,nz=-ux;
  append(role,face([[a[0],0,a[1]],[b[0],0,b[1]],[b[0],h,b[1]],[a[0],h,a[1]]]),cx,cz);
  function panel(role,start,end,bottom,top,offset=.065){
   const p=s=>[a[0]+ux*s+nx*offset,a[1]+uz*s+nz*offset];
   const p0=p(start),p1=p(end);
   append(role,face([[p0[0],bottom,p0[1]],[p1[0],bottom,p1[1]],[p1[0],top,p1[1]],[p0[0],top,p0[1]]]),cx,cz);
  }
  function ledge(y,depth=.22){
   const a0=[a[0],y,a[1]],b0=[b[0],y,b[1]],a1=[a[0]+nx*depth,y,a[1]+nz*depth],b1=[b[0]+nx*depth,y,b[1]+nz*depth];
   append('trim',face([a0,b0,b1,a1]),cx,cz);
   panel('trim',0,len,y-.15,y,depth);
  }
  const floorHeight=h/floors;
  if(government){
   // Tall stone piers and recessed glazing visible in the municipal front panorama.
   const bays=Math.max(1,Math.round(len/3.6)),bay=len/bays;
   for(let k=0;k<=bays;k++)panel('stone',Math.max(0,k*bay-.62),Math.min(len,k*bay+.62),0,h,.30);
   for(let f=1;f<floors;f++)panel('trim',0,len,f*floorHeight-.10,f*floorHeight+.10,.10);
   panel('stone',0,len,h-.8,h+.1,.22);
   ledge(h+.1,.50);
  }else{
   const bays=Math.max(1,Math.floor(len/(school?3.2:3.5))),bay=len/bays;
   for(let f=0;f<floors;f++){
    const shop=profile==='commercial'&&f===0;
    for(let k=0;k<bays;k++){
     const middle=(k+.5)*bay,width=bay*(shop?.82:school?.55:.49);
     panel('glass',middle-width/2,middle+width/2,f*floorHeight+(shop?.25:1.05),f*floorHeight+floorHeight-.55);
    }
    if(school||profile==='commercial'||profile==='tower')ledge((f+1)*floorHeight-.03);
   }
   panel('trim',0,len,h-.18,h+.12,.16);
   panel(profile==='residential'?'brick':'stone',0,len,0,.55,.12);
   ledge(h+.12,.35);
  }
 }
}

// A restrained municipal entry canopy / steps. Dimensions estimated from the reference,
// not a literal copy of historical banners or unverified signs.
const gov=spec.buildings.find(b=>b.profile==='government');
if(gov){
 const [x0,z0,x1,z1]=[Math.min(...gov.rings[0].map(p=>p[0])),Math.min(...gov.rings[0].map(p=>p[1])),Math.max(...gov.rings[0].map(p=>p[0])),Math.max(...gov.rings[0].map(p=>p[1]))];
 const x=(x0+x1)/2,z=z0;
 // The reference shows a paved forecourt, not grass right up to the entry.
 const plaza=[[[x-75,z-55],[x+75,z-55],[x+75,z],[x-75,z],[x-75,z-55]]];
 append('paving',roof(plaza,.055),x,z-27);
 for(let i=0;i<5;i++)block('paving',x,z-4+i*.6,28-i,8-i*.6,0,.15*(i+1));
 block('canopy',x,z-2,24,6,5.0,.22);
 for(const dx of [-10,10])block('stone',x+dx,z-3,.5,.5,0,5.0);
}

const roadById=new Map(city.roads.map(r=>[r.id,r]));
// Markings follow source polylines. Omit junction approaches rather than painting through junctions.
for(const change of spec.roadWidths){
 const r=roadById.get(change.id);if(!r)throw Error('Unknown source road '+change.id);
 for(let i=1;i<r.points.length;i++){
  const a=r.points[i-1],b=r.points[i],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
  if(length<12)continue;
  const nx=-dz/length,nz=dx/length,ux=dx/length,uz=dz/length;
  const x=(a[0]+b[0])/2,z=(a[1]+b[1])/2;
  // Boundary lines and modest pavement strips; no collision walls are added.
  for(const side of [-1,1]){
   const lineOffset=side*(change.width/2-.25);
   append('road-white',ribbon([[a[0]+nx*lineOffset,a[1]+nz*lineOffset],[b[0]+nx*lineOffset,b[1]+nz*lineOffset]],.12,.115),x,z);
  }
  for(let s=7;s<length-8;s+=10){
   const offsets=r.oneway?[-change.width/6,change.width/6]:[0];
   for(const off of offsets){
    const end=Math.min(s+4,length-7);
    append(r.oneway?'road-white':'road-yellow',ribbon([[a[0]+ux*s+nx*off,a[1]+uz*s+nz*off],[a[0]+ux*end+nx*off,a[1]+uz*end+nz*off]],.13,.12),x,z);
   }
  }
 }
}

const school=buildSchoolFrontage({spec:schoolSpec,corridor:spec,out:OUT,glb,materials,append,face,roof,orient});
for(const b of buckets.values()){
 triangles+=b.indices.length/3;
 glb.addMeshNode(`detail_block_${b.gx}_${b.gz}_${b.role}`,materials[b.role],b);
}
glb.build('landmark-detail.glb');
const landmarks=city.landmarks.filter(m=>['gym_gov','normal_univ','no1_high'].includes(m.id)).map(m=>({...m,
 detailCollision:true,sourceStatus:'footprints from Overture; estimated heights and unseen surfaces',
 photoDistance:m.id==='gym_gov'?170:260,photoTargetHeight:12}));
const nearestRoad=point=>{
 let best=null;
 for(const r of city.roads)for(let i=1;i<r.points.length;i++){
  const a=r.points[i-1],b=r.points[i],dx=b[0]-a[0],dz=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((point[0]-a[0])*dx+(point[1]-a[1])*dz)/(dx*dx+dz*dz||1)));
  const x=a[0]+dx*t,z=a[1]+dz*t,d=Math.hypot(x-point[0],z-point[1]);
  if(!best||d<best.d)best={x,z,d,yaw:Math.atan2(dx,dz)};
 }
 return best;
};
for(const m of landmarks){
 const point=m.id==='gym_gov'?[-3055.7,-526.06]:m.id==='no1_high'?[-629.74,2058.76]:m.arrival;
 const p=nearestRoad(point);m.arrival=[p.x,p.z];m.yaw=p.yaw;
 m.arrivalNote='Source-road projection near panorama survey point; not a surveyed gate.';
 if(m.id==='no1_high'){
  const a=nearestRoad(schoolSpec.gate.arrival);m.arrival=[a.x,a.z];
  m.yaw=Math.atan2(schoolSpec.gate.tangent[1],-schoolSpec.gate.tangent[0]);
  m.arrivalNote='On existing entrance road, facing the photo-guided north gate; dimensions and alignment estimated.';
 }
}
const start=nearestRoad([-3244.76,-222.33]);
const manifest={schemaVersion:1,asset:'landmark-detail.glb',district:spec.id,
 replacedMeshPrefixes:landmarks.map(m=>'landmark_'+m.id),baseBuildingIds:spec.baseBuildingIds,
 roadWidths:spec.roadWidths,landmarks,
 collisionFootprints:spec.buildings.map(b=>({id:b.id,rings:b.rings})),
 barriers:school.barriers,schoolFrontage:school.schoolFrontage,
 terrain:{url:'/city/terrain-xueyuan.json'},
 spawn:{x:start.x,z:start.z,yaw:start.yaw,road:'学院路 / 北京路'},
 reconstruction:{buildings:spec.buildings.length,triangles,drawMeshes:buckets.size,sourceRelease:spec.source.release,
  measuredHeights:0,limitations:spec.limitations,attribution:'© OpenStreetMap contributors; Overture Maps Foundation; East Asian Buildings (CC BY 4.0, doi:10.5281/zenodo.8174931)'}};
fs.writeFileSync(path.join(OUT,'landmark-detail.json'),JSON.stringify(manifest));
fs.writeFileSync(path.join(OUT,'terrain-xueyuan.json'),JSON.stringify({schemaVersion:1,id:'flat-xueyuan',grid:{x0:-5000,z0:-2000,dx:10000,dz:7000,columns:2,rows:2,heights:[0,0,0,0]}}));
console.log(JSON.stringify(manifest.reconstruction,null,2));
