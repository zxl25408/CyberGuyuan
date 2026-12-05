import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {MeshBuilder,NullEngine,Scene} from '@babylonjs/core';
import {CityLandscape} from '../src/city-landscape.ts';
import {CityCollision} from '../src/driving.ts';
import {loadLandmarkDetails} from '../src/landmark-details.ts';
import type {CityData} from '../src/city-types.ts';

type Plant=[number,number,number,number,number];
function fixture(occupied=()=>true){
 const engine=new NullEngine(),scene=new Scene(engine),landscape=new CityLandscape(scene,()=>0,occupied);
 const internals=landscape as any;
 for(const id of ['banyan','banyan-lod'])internals.prototypes.set(id,{model:{id,triangles:12},meshes:[MeshBuilder.CreateBox(id,{size:1},scene)]});
 landscape.ready=true;
 return {engine,scene,landscape,internals,dispose:()=>{landscape.dispose();scene.dispose();engine.dispose();}};
}

test('registered trees bypass random exclusion, reject invalid roots, clone input and clear old instances',()=>{
 const f=fixture();
 try{
  const tree:Plant=[10,10,0,.85,0];
  f.landscape.configureFrontage([tree,[20,10,1,.8,0],[30,10,0,NaN,0],[40,10,0,2,0],[50,10,0,.8,0]],x=>x===50);
  tree[0]=999;
  f.landscape.update(0,0,false,true);
  assert.deepEqual(f.landscape.stats.frontage,{generated:1,visible:{near:1,far:0}});
  assert.equal(f.internals.prototypes.get('banyan').meshes[0].thinInstanceGetWorldMatrices()[0].m[12],10);
  // A failing checker must not leave the spatial index and registered set inconsistent.
  assert.throws(()=>f.landscape.configureFrontage([[60,10,0,.8,0]],()=>{throw Error('checker failed');}));
  f.landscape.update(0,0,false,true);
  assert.equal(f.landscape.stats.frontage.visible.near,1);
  f.landscape.configureFrontage([]);f.landscape.update(0,0);
  assert.deepEqual(f.landscape.stats.frontage,{generated:0,visible:{near:0,far:0}});
  assert.equal(f.internals.prototypes.get('banyan').meshes[0].isEnabled(),false);
 }finally{f.dispose();}
});

test('fixed planting survives roadside rebuilds without duplication or extra prototype meshes',()=>{
 const f=fixture();
 try{
  const trees=Array.from({length:45},(_,i)=>[i*2,10,0,.8,0] as Plant);
  const original:Plant[]=[[1,5,0,.8,0]];f.internals.planting.trees=original;
  const meshCount=f.scene.meshes.length;
  f.landscape.configureFrontage(trees);
  const city={roads:[],buildings:[],green:[],water:[],land:[],coast:[],landmarks:[],meta:{}} as unknown as CityData;
  f.landscape.configureRoadside(city);f.landscape.configureRoadside(city);
  f.landscape.update(0,0,false,true);
  assert.equal(f.landscape.stats.frontage.generated,40);
  assert.equal(f.landscape.stats.frontage.visible.near,40);
  assert.equal(f.landscape.stats.nearTrees,40,'unregistered original tree stays excluded');
  assert.equal(f.scene.meshes.length,meshCount);
  assert.equal(f.internals.planting.trees,original);
  f.landscape.update(0,0,true,true);
  assert.deepEqual(f.landscape.stats.frontage.visible,{near:0,far:40});
  assert.ok(f.landscape.stats.farTrees<=1200);
 }finally{f.dispose();}
});

test('school planting leaves the existing entrance and road surfaces clear',async t=>{
 const json=async(path:string)=>JSON.parse(await fs.readFile(new URL('../'+path,import.meta.url),'utf8'));
 const city=await json('public/city/city.json');
 t.mock.method(globalThis,'fetch',async(path:string)=>new Response(JSON.stringify(await json('public'+path)),{headers:{'content-type':'application/json'}}));
 const details=await loadLandmarkDetails(city);assert.ok(details);
 const frontage=details.manifest.schoolFrontage!;assert.ok(frontage.planting);
 const trees=frontage.planting.trees,c=new CityCollision(city),g=frontage.gate;
 assert.equal(trees.length,27);
 for(const [x,z,kind,scale] of trees){
  assert.equal(kind,0);assert.ok(scale>=.78&&scale<=.94);
  const along=(x-g.center[0])*g.tangent[0]+(z-g.center[1])*g.tangent[1];
  assert.ok(Math.abs(along)>g.opening/2+10,'keep a wide sightline at the gate');
  assert.equal(c.blocked(x,z),false,'tree root may not occupy a building or fence');
  const road=c.nearest(x,z);assert.ok(!road||road.d>=road.road.width/2+6,'tree crown may not cover the driving surface');
 }
});
