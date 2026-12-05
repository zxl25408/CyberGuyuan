/** Photo-guided north frontage. All world dimensions remain explicit estimates. */
import {buildSchoolMaterials} from './school-materials.mjs';

export function buildSchoolFrontage({spec,corridor,out,glb,materials,append,face,roof,orient}){
 Object.assign(materials,buildSchoolMaterials(out,glb));
 const barriers=[],gate=spec.gate,tl=Math.hypot(...gate.tangent),t=gate.tangent.map(v=>v/tl),n=[t[1],-t[0]];
 const point=(u,v=0)=>[gate.center[0]+t[0]*u+n[0]*v,gate.center[1]+t[1]*u+n[1]*v];
 const add=(role,g)=>append(role,g,gate.center[0],gate.center[1]);
 const patch=(role,points)=>add(role,face(points));
 function cuboid(role,c,w,d,y,h,axis=t){
  const normal=[axis[1],-axis[0]];
  const ring=[[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]].map(([u,v])=>[c[0]+axis[0]*u+normal[0]*v,c[1]+axis[1]*u+normal[1]*v]);ring.push(ring[0]);
  add(role,roof([ring],y+h));
  const r=orient(ring,true);for(let i=0;i<4;i++){const a=r[i],b=r[i+1];patch(role,[[a[0],y,a[1]],[b[0],y,b[1]],[b[0],y+h,b[1]],[a[0],y+h,a[1]]]);}
 }
 function rail(a,b,y,height,width=.045,role='school-rail'){
  const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
  cuboid(role,[(a[0]+b[0])/2,(a[1]+b[1])/2],len,width,y,height,[dx/len,dz/len]);
 }
 function ground(u0,u1,v0,v1){const r=[point(u0,v0),point(u1,v0),point(u1,v1),point(u0,v1),point(u0,v0)];const g=roof([r],.135);g.uvs=g.uvs.map(v=>v*4);add('school-paving',g);}
 // Only the two identified source footprints receive bespoke facades. Others remain estimates.
 for(const override of spec.buildings){
  const building=corridor.buildings.find(b=>b.sourceId===override.sourceId);
  if(!building)throw Error('Missing school source '+override.sourceId);
  const rings=building.rings.map((r,i)=>orient(r,i===0)),h=override.height;
  const ring=rings[0],cx=ring.reduce((s,p)=>s+p[0],0)/ring.length,cz=ring.reduce((s,p)=>s+p[1],0)/ring.length;
  append('roof',roof(rings,h),cx,cz);
  const emit=(role,g)=>append(role,g,cx,cz);
  for(const r of rings)for(let edge=0;edge<r.length-1;edge++){
   const a=r[edge],b=r[edge+1],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),u=[dx/len,dz/len],normal=[u[1],-u[0]];
   const front=normal[0]*-n[0]+normal[1]*-n[1]>.8;
   const p=(s,y,depth=0)=>[a[0]+u[0]*s+normal[0]*depth,y,a[1]+u[1]*s+normal[1]*depth];
   const panel=(role,s0,s1,y0,y1,depth=0)=>{
    if(s1-s0<.002||y1-y0<.002)return;
    const g=face([p(s0,y0,depth),p(s1,y0,depth),p(s1,y1,depth),p(s0,y1,depth)]);
    // Ceramic module is 0.8 m wide/high; preserve world scale across each wall.
    if(role==='school-wall')g.uvs=[s0/.8,y0/.8,s1/.8,y0/.8,s1/.8,y1/.8,s0/.8,y1/.8];
    emit(role,g);
   };
   const reveal=(s0,s1,y0,y1)=>{
    const back=-.20;
    // Four returns make genuine depth, instead of a window pasted onto a full wall.
    for(const pts of [[p(s0,y0),p(s0,y1),p(s0,y1,back),p(s0,y0,back)],
     [p(s1,y1),p(s1,y0),p(s1,y0,back),p(s1,y1,back)],
     [p(s0,y0),p(s0,y0,back),p(s1,y0,back),p(s1,y0)],
     [p(s1,y1),p(s1,y1,back),p(s0,y1,back),p(s0,y1)]])emit('school-stone',face(pts));
    panel('school-glass',s0+.07,s1-.07,y0+.07,y1-.07,back);
    panel('school-frame',s0,s0+.07,y0,y1,back+.01);panel('school-frame',s1-.07,s1,y0,y1,back+.01);
    panel('school-frame',s0,s1,y0,y0+.07,back+.01);panel('school-frame',s0,s1,y1-.07,y1,back+.01);
    const mid=(s0+s1)/2;panel('school-frame',mid-.035,mid+.035,y0,y1,back+.02);
    panel('school-frame',s0,s1,y1-.48,y1-.44,back+.02);
    panel('school-stone',s0-.09,s1+.09,y0-.11,y0,.12);
    emit('school-stone',face([p(s0-.09,y0,.12),p(s1+.09,y0,.12),p(s1+.09,y0,-.20),p(s0-.09,y0,-.20)]));
   };
   const top=h-.85,fh=top/override.floors;
   if(front&&override.frontStyle==='curtain-end'){
    const margin=2.2,s0=margin,s1=len-margin;
    panel('school-wall',0,s0,0,h);panel('school-wall',s1,len,0,h);
    panel('school-stone',s0,s1,0,.65);panel('school-wall',s0,s1,top,h);
    const count=Math.max(1,Math.round((s1-s0)/1.5)),width=(s1-s0)/count;
    for(let i=0;i<count;i++)for(let f=0;f<override.floors;f++){
     const bottom=.65+(top-.65)*f/override.floors,upper=.65+(top-.65)*(f+1)/override.floors;
     panel(i%3===0?'school-glass-alt':'school-glass',s0+i*width,s0+(i+1)*width,bottom,upper,-.22);
    }
    for(let i=0;i<=count;i++)panel('school-frame',s0+i*width-.032,s0+i*width+.032,.65,top,-.10);
    for(let f=0;f<=override.floors;f++){const y=.65+(top-.65)*f/override.floors;panel('school-frame',s0,s1,y-.035,y+.035,-.10);}
   }else{
    const count=Math.max(1,Math.round(len/override.windowPitch)),bay=len/count,ww=Math.min(2.15,bay*.68);
    for(let f=0;f<override.floors;f++){
     const y0=f*fh,y1=(f+1)*fh,low=y0+1.0,high=y1-.48;
     panel('school-wall',0,len,y0,low);panel('school-wall',0,len,high,y1);
     for(let k=0;k<count;k++){
      const left=k*bay+(bay-ww)/2,right=left+ww;
      panel('school-wall',k*bay,left,low,high);panel('school-wall',right,(k+1)*bay,low,high);
      reveal(left,right,low,high);
     }
     panel('school-band',0,len,y1-.18,y1,.06);
    }
    panel('school-wall',0,len,top,h);
   }
   panel('school-stone',0,len,0,.45,.06);
   panel('school-band',0,len,h-.62,h-.35,.025);
   panel('school-stone',-.2,len+.2,h-.12,h+.08,.32);
   emit('school-stone',face([p(-.2,h+.08),p(len+.2,h+.08),p(len+.2,h+.08,.32),p(-.2,h+.08,.32)]));
  }
 }
 // Entry forecourt and a sidewalk strip. The road and gate centerlines remain clear.
 ground(-11.5,11.5,-36,29);
 ground(-185,193,-36,-33.5);
 function fence(u0,u1,v=0,{piers=true,collision=true}={}){
  const length=u1-u0,bays=Math.max(1,Math.round(length/4.6)),pitch=length/bays;
  if(collision)barriers.push({id:`no1-fence-${u0}-${u1}`,a:point(u0,v),b:point(u1,v),width:.45,kind:'fence'});
  for(let bay=0;bay<bays;bay++){
   const start=u0+bay*pitch,end=start+pitch;
   rail(point(start,v),point(end,v),.05,.26,.34,'school-stone');
   for(const y of [.45,1.48,1.72])rail(point(start,v),point(end,v),y,.045);
   const rods=Math.ceil(pitch/.17);
   for(let k=1;k<rods;k++)cuboid('school-rail',point(start+pitch*k/rods,v),.032,.032,.29,gate.fenceHeight-.29);
   if(piers){cuboid('school-wall',point(start,v),.48,.55,0,2.06);cuboid('school-stone',point(start,v),.60,.66,2.06,.13);}
  }
  if(piers){cuboid('school-wall',point(u1,v),.48,.55,0,2.06);cuboid('school-stone',point(u1,v),.6,.66,2.06,.13);}
 }
 for(const [u0,u1] of gate.fenceRuns)fence(u0,u1);
 for(const side of [-1,1]){
  const u=side*(gate.opening/2+.43),c=point(u);
  cuboid('school-wall',c,gate.pierWidth,.95,0,gate.pierHeight);
  cuboid('school-stone',c,1.03,1.13,gate.pierHeight,.15);
  barriers.push({id:`no1-gate-pier-${side}`,a:point(u-.3),b:point(u+.3),width:.95,kind:'gate-pier'});
 }
 // Parked leaves are visible and solid, with no invisible collider across the opening.
 fence(8.9,15.8,-.6,{piers:false});fence(-15.8,-8.9,-.6,{piers:false});
 for(const [u0,u1] of gate.fenceRuns){
  // Low clipped planting visible in references. Extent estimated; no invented tall trees.
  for(let u=u0+2;u<u1-2;u+=2.6)cuboid('school-hedge',point(u,-3),2.5,1.15,.05,.55+(Math.sin(u)*.04));
 }
 const modelBounds=[point(-190,-38),point(196,-38),point(196,48),point(-190,48),point(-190,-38)];
 // Fixed broadleaf placeholders follow the observed planted verge. Exact trees
 // are not surveyed; leave the gate sightline clear and reuse runtime LOD assets.
 const trees=[];
 if(spec.planting){
  const p=spec.planting;
  for(const band of p.bands){
   if(![band.from,band.to,band.offset,band.spacing].every(Number.isFinite)||band.spacing<6||band.to<band.from)throw Error('Invalid school planting band');
   for(let u=band.from;u<=band.to;u+=band.spacing){
    if(Math.abs(u)<Math.max(p.gateClearance,gate.opening/2+5))continue;
    const seed=Math.abs(Math.sin(u*1.137)),scale=p.scaleRange[0]+seed*(p.scaleRange[1]-p.scaleRange[0]);
    const [x,z]=point(u,band.offset+Math.sin(u*.37)*.6);
    trees.push([x,z,0,scale,seed*Math.PI*2]);
    if(trees.length>40)throw Error('School planting exceeds 40-tree budget');
   }
  }
 }
 return {barriers,schoolFrontage:{id:spec.id,gate:{...gate,tangent:t},buildingSourceIds:spec.buildings.map(b=>b.sourceId),
  view:{focus:[gate.center[0],4.5,gate.center[1]],distance:76,angle:Math.atan2(-n[0],n[1]),elevation:.07},
  ...(spec.planting?{planting:{trees,basis:spec.planting.basis,references:spec.planting.references}}:{}),
  vegetationExclusions:[modelBounds],limitations:spec.limitations}};
}
