import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const out=process.env.SCHOOL_SMOKE_OUT||'artifacts/school-frontage';await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,channel:'msedge'});
const page=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[],consoleErrors=[];
page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text().slice(0,300));});
try{
 await page.goto(process.env.GAME_URL||'http://127.0.0.1:5218/',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.__SHENCHENGJI_CITY__?.ready,null,{timeout:180000});
 await page.getByRole('button',{name:/我的固原/}).click();
 await page.getByRole('button',{name:'查看一中北门细节',exact:true}).click();
 await page.waitForFunction(()=>window.__SHENCHENGJI_CITY__.world.landscape?.ready,null,{timeout:120000});
 const planting=await page.evaluate(()=>{const w=window.__SHENCHENGJI_CITY__.world;w.landscape.update(w.observer.focus.x,w.observer.focus.z,false,true);return w.landscape.stats.frontage;});
 assert.equal(planting.generated,27,'All registered school trees should clear roads and collision footprints');
 assert.ok(planting.visible.near+planting.visible.far>=20,'Registered trees must remain visible inside the random-vegetation exclusion');
 await page.waitForTimeout(2000);await page.screenshot({path:out+'/north-gate.png'});
 const viewSide=await page.evaluate(()=>{const w=window.__SHENCHENGJI_CITY__.world,g=w.detailManifest.schoolFrontage.gate,p=w.camera.position;return (p.x-g.center[0])*g.tangent[1]-(p.z-g.center[1])*g.tangent[0];});
 assert.ok(viewSide< -20,'North-gate preset must view the school from outside');
 const materials=await page.evaluate(()=>{const w=window.__SHENCHENGJI_CITY__.world;return w.scene.materials.filter(m=>m.name.startsWith('xueyuan-school-')).map(m=>({name:m.name,textures:m.getActiveTextures().map(t=>({url:t.url,ready:t.isReady()}))}));});
 assert.ok(materials.some(m=>m.name==='xueyuan-school-wall'&&m.textures.length>=3));
 assert.ok(materials.every(m=>m.textures.every(t=>t.ready)),'School texture failed to load');
 for(const [name,focus,distance,angle,elevation] of [
  ['west-facade',[-657,5.4,1972],57,-2.70,.075],
  ['east-facade',[-539,5.4,2028],80,-2.70,.10],
  ['frontage-aerial',[-625,0,2023],300,-2.70,.8]
 ]){
  await page.evaluate(({focus,distance,angle,elevation})=>{const w=window.__SHENCHENGJI_CITY__.world;w.observer.begin({x:focus[0],y:focus[1],z:focus[2]},distance,angle,elevation);w.cull();},{focus,distance,angle,elevation});
  await page.waitForTimeout(1200);await page.screenshot({path:out+'/'+name+'.png'});
 }
 // Exercise the normal frame-driven driving controller through the actual gate.
 await page.evaluate(()=>{const w=window.__SHENCHENGJI_CITY__.world,g=w.detailManifest.schoolFrontage.gate,[tx,tz]=g.tangent;
  w.exitPhoto();w.travel({...w.data.landmarks.find(m=>m.id==='no1_high'),arrival:[g.center[0]-tz*18,g.center[1]+tx*18],yaw:Math.atan2(tz,-tx)});
  w.paused=false;w.keys.add('KeyW');});
 await page.waitForFunction(()=>{const w=window.__SHENCHENGJI_CITY__.world,g=w.detailManifest.schoolFrontage.gate,[tx,tz]=g.tangent;return (w.state.x-g.center[0])*tz-(w.state.z-g.center[1])*tx>10;},null,{timeout:30000});
 const drive=await page.evaluate(()=>{const w=window.__SHENCHENGJI_CITY__.world;w.keys.clear();w.state.speed=0;return {x:w.state.x,z:w.state.z,distance:w.state.distance,blocked:w.collision.blocked(w.state.x,w.state.z)};});
 assert.equal(drive.blocked,false);assert.ok(drive.distance>25);
 await page.screenshot({path:out+'/through-gate.png'});
 await page.evaluate(()=>{const w=window.__SHENCHENGJI_CITY__.world,g=w.detailManifest.schoolFrontage.gate,[tx,tz]=g.tangent;
  w.travel({...w.data.landmarks.find(m=>m.id==='no1_high'),arrival:[g.center[0]+tx*30-tz*9,g.center[1]+tz*30+tx*9],yaw:Math.atan2(tz,-tx)});w.paused=false;w.keys.add('KeyW');});
 await page.waitForTimeout(4500);
 const fenceStop=await page.evaluate(()=>{const w=window.__SHENCHENGJI_CITY__.world,g=w.detailManifest.schoolFrontage.gate;w.keys.clear();w.state.speed=0;return {insideDistance:(w.state.x-g.center[0])*g.tangent[1]-(w.state.z-g.center[1])*g.tangent[0],position:[w.state.x,w.state.z]};});
 assert.ok(fenceStop.insideDistance< -1.2,'Vehicle must stop outside the visible fence');
 assert.ok(fenceStop.insideDistance> -8,'Vehicle should actually approach the fence');
 await page.screenshot({path:out+'/fence-stop.png'});
 assert.deepEqual(errors,[]);
 const report={materials,planting,viewSide,drive,fenceStop,errors,consoleErrors,scope:'north gate passage, physical fence stop, texture loading, fixed planting, four views; no full-route autopilot certification'};
 await fs.writeFile(out+'/browser-check.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}catch(e){await page.screenshot({path:out+'/failure.png'});console.error({errors,consoleErrors});throw e;}finally{await browser.close();}
