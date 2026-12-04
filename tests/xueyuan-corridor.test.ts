import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {CityCollision} from '../src/driving.ts';
import {loadLandmarkDetails} from '../src/landmark-details.ts';
import {RoadGraph} from '../src/navigation.ts';

const json=async(path:string)=>JSON.parse(await fs.readFile(new URL('../'+path,import.meta.url),'utf8'));

test('Xueyuan source, rendered replacements and navigable endpoints agree',async t=>{
 const city=await json('public/city/city.json');
 t.mock.method(globalThis,'fetch',async(path:string)=>new Response(JSON.stringify(await json('public'+path)),{headers:{'content-type':'application/json'}}));
 const detail=await loadLandmarkDetails(city);assert.ok(detail);
 const spec=await json('data/landmarks/xueyuan-corridor.json');
 assert.equal(spec.buildings.length,detail.manifest.collisionFootprints.length);
 assert.ok(spec.buildings.length>300);
 assert.ok(spec.buildings.every((b:any)=>b.sources.length&&b.heightBasis.startsWith('estimated')));
 assert.ok(spec.baseBuildingIds.every((id:string)=>!city.buildings.some((b:any)=>b.id===id)));
 const collision=new CityCollision(city);
 assert.equal(collision.blocked(city.spawn.x,city.spawn.z),false,'Spawn must be on a clear source road');
 for(const change of spec.roadWidths)assert.equal(city.roads.find((r:any)=>r.id===change.id)?.width,change.width);
 const graph=new RoadGraph(city.roads,await json('public/city/navigation.json'));
 for(const mark of detail.manifest.landmarks){
  assert.equal(collision.blocked(...mark.arrival),false,'Blocked arrival '+mark.id);
  assert.equal(mark.detailCollision,true,'Circular landmark collider still active');
  assert.ok(graph.route([city.spawn.x,city.spawn.z],mark.arrival).length>1,'Disconnected '+mark.id);
 }
});

test('courtyards remain open and surrounding walls remain solid',()=>{
 const square=(s:number)=>[[-s,-s],[s,-s],[s,s],[-s,s],[-s,-s]] as [number,number][];
 const data:any={roads:[],land:[[[[-100,-100],[100,-100],[100,100],[-100,100],[-100,-100]]]],
  water:[],landmarks:[],buildings:[{rings:[square(20),square(10)]}]};
 const c=new CityCollision(data);
 assert.equal(c.blocked(0,0),false);
 assert.equal(c.blocked(15,0),true);
 assert.equal(c.blocked(30,0),false);
 assert.equal(c.blocked(9.5,0),true);
});

test('exported GLBs contain matching finite geometry and valid vertex attributes',async()=>{
 for(const file of ['landmark-detail.glb','buildings.glb','roads.glb']){
  const b=await fs.readFile(new URL('../public/city/'+file,import.meta.url));
  assert.equal(b.readUInt32LE(0),0x46546c67);assert.equal(b.readUInt32LE(8),b.length);
  const gltf=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
  for(const material of gltf.materials)assert.equal(material.pbrMetallicRoughness.baseColorFactor.length,4);
  for(const mesh of gltf.meshes)for(const p of mesh.primitives){
   const vertices=gltf.accessors[p.attributes.POSITION].count;
   for(const accessor of Object.values(p.attributes))assert.equal(gltf.accessors[accessor as number].count,vertices,file+' attribute count mismatch');
   const pos=gltf.accessors[p.attributes.POSITION];assert.ok([...pos.min,...pos.max].every(Number.isFinite));
  }
 }
});
