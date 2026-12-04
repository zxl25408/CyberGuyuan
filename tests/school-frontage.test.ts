import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {CityCollision} from '../src/driving.ts';
import {loadLandmarkDetails} from '../src/landmark-details.ts';
const json=async(p:string)=>JSON.parse(await fs.readFile(new URL('../'+p,import.meta.url),'utf8'));

test('north gate is traversable across its full opening, with solid adjacent railings',async t=>{
 const city=await json('public/city/city.json');
 t.mock.method(globalThis,'fetch',async(p:string)=>new Response(JSON.stringify(await json('public'+p)),{headers:{'content-type':'application/json'}}));
 const {manifest}=await loadLandmarkDetails(city) as any;
 const g=manifest.schoolFrontage.gate,c=new CityCollision(city),[tx,tz]=g.tangent;
 const point=(u:number,v:number)=>[g.center[0]+tx*u+tz*v,g.center[1]+tz*u-tx*v] as [number,number];
 for(const u of [-5,0,5])for(let v=-22;v<=22;v+=.5)assert.equal(c.blocked(...point(u,v)),false,`Gate opening blocked at ${u},${v}`);
 for(const u of [-120,-50,-18,18,50,120])assert.equal(c.blocked(...point(u,0)),true,`Visible fence not solid: ${u}`);
 assert.equal(c.blocked(...city.landmarks.find((m:any)=>m.id==='no1_high').arrival),false);
});

test('explicit fence wins over road clearance, including the neighboring spatial cell',()=>{
 const city:any={roads:[{id:'road',width:20,points:[[0,89],[200,89]]}],buildings:[],landmarks:[],water:[],
  land:[[[[-100,-100],[300,-100],[300,300],[-100,300],[-100,-100]]]],
  barriers:[{id:'fence',a:[89.8,80],b:[89.8,100],width:.4,kind:'fence'}]};
 const c=new CityCollision(city);
 assert.equal(c.blocked(90.3,89),true,'Expanded barrier bounds must cross the 90 m grid boundary');
 assert.equal(c.blocked(94,89),false);
});

test('school materials are local textures, and facade mesh budget stays bounded',async()=>{
 const b=await fs.readFile(new URL('../public/city/landmark-detail.glb',import.meta.url));
 const gltf=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
 const materials=gltf.materials.map((m:any,i:number)=>m.name.startsWith('xueyuan-school-')?i:-1).filter((i:number)=>i>=0);
 let triangles=0,meshes=0;
 for(const mesh of gltf.meshes)for(const p of mesh.primitives)if(materials.includes(p.material)){triangles+=gltf.accessors[p.indices].count/3;meshes++;}
 assert.ok(triangles>5000&&triangles<40000,`School facade/fence budget: ${triangles}`);assert.ok(meshes<=16);
 assert.equal(gltf.images.length,6);
 for(const image of gltf.images){assert.match(image.uri,/^textures\/no1-high\/[a-z-]+\.png$/);const png=await fs.readFile(new URL('../public/city/'+image.uri,import.meta.url));assert.equal(png.readUInt32BE(16),512);assert.equal(png.readUInt32BE(20),512);}
 const wall=gltf.materials.find((m:any)=>m.name==='xueyuan-school-wall');assert.ok(wall.normalTexture);assert.ok(wall.pbrMetallicRoughness.baseColorTexture);
});
