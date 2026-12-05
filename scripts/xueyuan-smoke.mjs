import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const out='artifacts/xueyuan';await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||'msedge'});
const page=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[],consoleErrors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text().slice(0,400));});
try{
 await page.goto(process.env.GAME_URL||'http://127.0.0.1:5218/',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.__SHENCHENGJI_CITY__?.ready,null,{timeout:180000});
 await page.waitForTimeout(2500);
 const startup=await page.evaluate(()=>{const w=window.__SHENCHENGJI_CITY__.world;return {buildings:w.detailManifest?.collisionFootprints.length,
  spawnBlocked:w.collision.blocked(w.state.x,w.state.z),light:w.lightMode,detailMeshes:w.blocks.filter(b=>b.mesh.name.startsWith('detail_block_')).length};});
 assert.equal(startup.buildings,394);assert.equal(startup.spawnBlocked,false);assert.equal(startup.light,'day');
 const roadAlignment=await page.evaluate(()=>{
  const w=window.__SHENCHENGJI_CITY__.world,ray=w.camera.getForwardRay(200);
  ray.origin.copyFromFloats(w.state.x,100,w.state.z);ray.direction.copyFromFloats(0,-1,0);
  const hit=w.scene.pickWithRay(ray,m=>m.name.startsWith('roads_'));
  return {hit:!!hit?.hit,mesh:hit?.pickedMesh?.name,point:hit?.pickedPoint?.asArray()};
 });
 assert.equal(roadAlignment.hit,true,'Rendered road must lie under the data-defined spawn, without north/south reflection');
 const source=JSON.parse(await fs.readFile('data/landmarks/xueyuan-corridor.json','utf8')),expected=new Map();
 for(const b of source.buildings){
  const ring=b.rings[0],x=ring.reduce((s,p)=>s+p[0],0)/ring.length,z=ring.reduce((s,p)=>s+p[1],0)/ring.length;
  const key=`detail_block_${Math.floor(x/640)}_${Math.floor(z/640)}_roof`;
  const bounds=expected.get(key)??[Infinity,Infinity,-Infinity,-Infinity];
  for(const [px,pz] of ring){bounds[0]=Math.min(bounds[0],px);bounds[1]=Math.min(bounds[1],pz);bounds[2]=Math.max(bounds[2],px);bounds[3]=Math.max(bounds[3],pz);}expected.set(key,bounds);
 }
 const rendered=await page.evaluate(()=>window.__SHENCHENGJI_CITY__.world.scene.meshes.filter(m=>/^detail_block_.*_roof$/.test(m.name)).map(m=>{const b=m.getBoundingInfo().boundingBox;return [m.name,[b.minimumWorld.x,b.minimumWorld.z,b.maximumWorld.x,b.maximumWorld.z]];}));
 for(const [name,bounds] of rendered){const target=expected.get(name);assert.ok(target,name);for(let i=0;i<4;i++)assert.ok(Math.abs(bounds[i]-target[i])<.01,`Rendered source footprint mismatch: ${name} coordinate ${i}`);}
 await page.screenshot({path:out+'/street-start.png'});
 await page.getByRole('button',{name:/我的固原/}).click();
 await page.getByRole('button',{name:'载入沿线导览',exact:true}).click();
 assert.equal(await page.locator('#personal-route li').count(),3);
 await page.getByRole('button',{name:'前往市政府更新区',exact:true}).click();
 await page.waitForTimeout(1000);
 await page.evaluate(()=>{const w=window.__SHENCHENGJI_CITY__.world,m=w.data.landmarks.find(m=>m.id==='gym_gov');
  w.enterPhoto(m);w.observer.begin({x:-3103,y:12,z:-385},170,0,-.045);w.cull();});
 await page.waitForTimeout(1800);await page.screenshot({path:out+'/government-front.png'});
 await page.evaluate(()=>{const w=window.__SHENCHENGJI_CITY__.world;w.observer.begin({x:-3000,y:0,z:400},1100,.5,.95);w.cull();});
 await page.waitForTimeout(1800);await page.screenshot({path:out+'/corridor-aerial.png'});
 await page.evaluate(()=>{const w=window.__SHENCHENGJI_CITY__.world,m=w.data.landmarks.find(m=>m.id==='no1_high');
  w.exitPhoto();w.travel(m);w.enterPhoto(m);w.observer.begin({x:-520,y:9,z:1900},210,Math.PI,.06);w.cull();});
 await page.waitForTimeout(1800);await page.screenshot({path:out+'/school-front.png'});
 await page.evaluate(()=>{const w=window.__SHENCHENGJI_CITY__.world;w.exitPhoto();w.paused=false;w.keys.add('KeyW');});
 await page.waitForTimeout(2000);
 const final=await page.evaluate(()=>{const w=window.__SHENCHENGJI_CITY__.world;w.keys.clear();return {distance:w.state.distance,collision:w.collision.blocked(w.state.x,w.state.z),diagnostics:w.diagnostics()};});
 assert.ok(final.distance>1,'Manual drive should move along the source road');assert.equal(final.collision,false);
 assert.deepEqual(errors,[]);
 const report={startup,roadAlignment,manualDistance:final.distance,errors,consoleErrors,diagnostics:final.diagnostics,
  acceptance:'boot, real detail meshes, clear spawn, district UI, three views, short manual drive; full autopilot route not certified'};
 await fs.writeFile(out+'/browser-check.json',JSON.stringify(report,null,2));
 console.log(JSON.stringify({startup,distance:final.distance,errors,consoleErrors},null,2));
}catch(e){await page.screenshot({path:out+'/failure.png'});console.error({errors,consoleErrors});throw e;}
finally{await browser.close();}
