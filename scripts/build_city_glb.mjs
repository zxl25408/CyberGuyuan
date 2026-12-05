/**
 * Guyuan minimal asset builder: replaces the Blender-authored Shenzhen GLBs
 * with geometry generated straight from public/city/city.json, plus flat/empty
 * stubs for the Shenzhen-specific terrain systems (mountains, ground relief,
 * coastal, facade tiles, signage, lamps). Run: node scripts/build_city_glb.mjs
 *
 * v1 conventions (must match runtime expectations):
 *  - buildings.glb: prism per footprint; materials named office/residential
 *    (city-architecture-materials ORDINARY map re-profiles them by name).
 *  - roads.glb: flat y=.10 ribbons, material 'asphalt', mesh names *_asphalt
 *    (city-mountains.drapePaths regex), UV world east/north / 14.
 *  - terrain.glb: mesh names terrain_land / terrain_park / terrain_water
 *    (applyLandscapeSurfaces + GroundCoverPlugin regex), grass UV world / 8.
 *  - landmarks.glb: placeholder boxes named landmark_<id>, material 'stone'.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {GLB,prism,ribbon,flatPoly,groundQuad,box} from './lib/guyuan-geometry.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public/city');
const city = JSON.parse(fs.readFileSync(path.join(OUT, 'city.json'), 'utf8'));
const detailPath = path.join(OUT, 'landmark-detail.json');
const detail = fs.existsSync(detailPath) ? JSON.parse(fs.readFileSync(detailPath, 'utf8')) : null;
const exclusions = new Set(detail?.baseBuildingIds ?? []);
const roadWidths = new Map((detail?.roadWidths ?? []).map(r => [r.id, r.width]));

/* ---------- buildings.glb (merged per 640m cell x style) ----------
 * Mesh names follow the engine's culling convention: block_<gx>_<gz>_<style>
 * matches /(?:block|roads)_(-?\d+)_(-?\d+)_/ in city-world.ts, so the 640m
 * block system registers them for distance culling / shadows / reflections.
 * Vertex colours are multiplicative in the runtime: per-building wall tint,
 * darkened roofs. */
{
  const g = new GLB(OUT);
  const mats = {office: g.material('office', [.8, .88, .94], .4, .05),
    residential: g.material('residential', [.95, .92, .86], .72, 0),
    concrete: g.material('concrete', [.72, .7, .64], .84, 0)};
  const CELL = 640;
  const buckets = new Map();
  // deterministic per-building tint
  const srand = (() => { let s = 42; return () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; })();
  for (const b of city.buildings) {
    if (exclusions.has(b.id)) continue;
    const style = (b.style === 'office') ? 'office' : 'residential';
    const ringLen = b.rings[0].length;
    const geom = prism(b.rings[0], b.height);
    // wall tint: warm/cool variation around white; roofs darker grey
    const t = .86 + srand() * .2, warm = (srand() - .5) * .12, cool = (srand() - .5) * .1;
    const wallR = Math.min(1.1, t + warm), wallG = Math.min(1.1, t), wallB = Math.min(1.1, t + cool);
    const colors = new Float32Array(geom.positions.length / 3 * 4);
    for (let v = 0; v < geom.positions.length / 3; v++) {
      const roof = v < ringLen, o = v * 4;
      if (roof) { colors[o] = .42; colors[o + 1] = .43; colors[o + 2] = .45; }
      else { colors[o] = wallR; colors[o + 1] = wallG; colors[o + 2] = wallB; }
      colors[o + 3] = 1;
    }
    const key = Math.floor(b.rings[0][0][0] / CELL) + ',' + Math.floor(b.rings[0][0][1] / CELL) + ':' + style;
    let bucket = buckets.get(key);
    if (!bucket) { bucket = {style, positions: [], normals: [], uvs: [], colors: [], indices: []}; buckets.set(key, bucket); }
    const base = bucket.positions.length / 3;
    for (const v of geom.positions) bucket.positions.push(v);
    for (const v of geom.normals) bucket.normals.push(v);
    for (const v of geom.uvs) bucket.uvs.push(v);
    for (const v of colors) bucket.colors.push(v);
    for (const i of geom.indices) bucket.indices.push(i + base);
  }
  for (const [key, bucket] of buckets) {
    const [gx, gz] = key.split(':').join(',').split(',');
    g.addMeshNode(`block_${gx}_${gz}_${bucket.style}`, mats[bucket.style], bucket);
  }
  console.log('  buildings merged into', buckets.size, 'draw meshes');
  g.build('buildings.glb');
}

/* ---------- roads.glb (merged per 640m cell, roads_<gx>_<gz>_ naming) ---------- */
{
  const g = new GLB(OUT);
  const asphalt = g.material('asphalt', [.35, .35, .36], .75, 0);
  const CELL = 640;
  const buckets = new Map();
  for (const r of city.roads) {
    const geom = ribbon(r.points, roadWidths.get(r.id) ?? r.width);
    const cx = r.points.reduce((s, p) => s + p[0], 0) / r.points.length;
    const cz = r.points.reduce((s, p) => s + p[1], 0) / r.points.length;
    const key = Math.floor(cx / CELL) + ',' + Math.floor(cz / CELL);
    let bucket = buckets.get(key);
    if (!bucket) { bucket = {positions: [], normals: [], uvs: [], indices: []}; buckets.set(key, bucket); }
    const base = bucket.positions.length / 3;
    for (const v of geom.positions) bucket.positions.push(v);
    for (const v of geom.normals) bucket.normals.push(v);
    for (const v of geom.uvs) bucket.uvs.push(v);
    for (const i of geom.indices) bucket.indices.push(i + base);
  }
  for (const [key, bucket] of buckets) {
    const [gx, gz] = key.split(',');
    g.addMeshNode(`roads_${gx}_${gz}_asphalt`, asphalt, bucket);
  }
  console.log('  roads merged into', buckets.size, 'draw meshes');
  g.build('roads.glb');
}

// Incremental corridor rebuild must preserve detail assets, navigation and personal sites.
if (process.argv.includes('--base-only')) process.exit(0);

/* ---------- terrain.glb ---------- */
{
  const [x0, z0, x1, z1] = city.meta.extent;
  const g = new GLB(OUT);
  g.addMeshNode('terrain_land', g.material('land', [.82, .82, .74], .95, 0), groundQuad(x0 - 200, z0 - 200, x1 + 200, z1 + 200));
  const park = g.material('park', [.55, .68, .42], .95, 0);
  city.green.forEach((p, i) => g.addMeshNode('terrain_park_' + i, park, flatPoly(p.rings[0], .02)));
  const water = g.material('water', [.16, .35, .42], .15, .1);
  city.water.forEach((p, i) => g.addMeshNode('terrain_water_' + i, water, flatPoly(p.rings[0], .04)));
  g.build('terrain.glb');
}

/* ---------- landmarks.glb ---------- */
{
  const g = new GLB(OUT);
  const stone = g.material('stone', [.88, .86, .82], .78, 0);
  for (const m of city.landmarks) {
    if (!(m.height > 0)) continue;
    const size = Math.min(Math.max(m.excludeRadius * .9, 12), 48);
    g.addMeshNode('landmark_' + m.id, stone, box(m.x, m.z, size, m.height));
  }
  g.build('landmarks.glb');
}

if (process.argv.includes('--geometry-only')) process.exit(0);

/* ---------- empty stubs for Shenzhen-specific coastal meshes ---------- */
const stubGeom = {positions: [0, -500, 0, 1, -500, 0, 0, -500, 1],
  normals: [0, 1, 0, 0, 1, 0, 0, 1, 0], uvs: [0, 0, 1, 0, 0, 1], indices: [0, 1, 2]};
for (const name of ['coastal-bridges.glb', 'coastal-shoreline.glb', 'opposite-shore.glb']) {
  const g = new GLB(OUT);
  g.addMeshNode(name.replace('.glb', '') + '_stub', g.material('concrete'), stubGeom);
  g.build(name);
}

/* ---------- manifest stubs ---------- */
const w = (rel, data) => {
  fs.mkdirSync(path.dirname(path.join(OUT, rel)), {recursive: true});
  fs.writeFileSync(path.join(OUT, rel), typeof data === 'string' ? data : JSON.stringify(data));
  console.log(rel);
};
const [ex0, ez0, ex1, ez1] = city.meta.extent;
// Mountain relief: zero-delta heightfields (flat plateau city).
const mgrid = {x0: ex0 - 2000, z0: ez0 - 2000, step: 300, columns: 64, rows: 64};
const mmanifest = f => ({schemaVersion: 1, file: f, grid: mgrid,
  tiles: [{id: 'flat', column: 0, row: 0, columns: 64, rows: 64, triangles: 2 * 63 * 63}],
  surfaceOffset: 0,
  budgets: {triangles: 2 * 63 * 63, tiles: 1, bytes: 64 * 64 * 4, maxHeight: 0},
  places: [], ridgeSamples: []});
w('mountain-relief/manifest.json', mmanifest('heights-main.bin'));
w('mountain-relief/near-manifest.json', mmanifest('heights-near.bin'));
fs.writeFileSync(path.join(OUT, 'mountain-relief/heights-main.bin'), Buffer.alloc(64 * 64 * 4));
fs.writeFileSync(path.join(OUT, 'mountain-relief/heights-near.bin'), Buffer.alloc(64 * 64 * 4));
// Ground relief: geometry disabled at init; empty tiles only. All ReliefManifest
// fields must exist (GroundCoverPlugin reads extent unconditionally at bind time).
fs.copyFileSync(path.join(OUT, 'textures/grass.jpg'), path.join(OUT, 'ground-relief/cover.jpg'));
w('ground-relief/manifest.json', {schemaVersion: 1, mesh: 'mesh.bin', macroTexture: 'cover.jpg',
  extent: [ex0, ez0, ex1, ez1], textureSize: [4, 4], tiles: [],
  preservedTerrainBounds: [ex0, ez0, ex1, ez1], preservedTerrainMargin: 0, surfaceOffset: 0,
  lookupCellSize: 64,
  budgets: {triangles: 0, vertices: 0, meshBytes: 0, tiles: 0, maxAddedHeight: 0, maxSlope: 0, textureBytesWithMipmaps: 0}});
w('coastal/infrastructure.json', {schemaVersion: 1, waterHeight: 0, crossings: [], parkLights: [],
  shoreDistance: {url: '', extent: [ex0, ez0, ex1, ez1], maxDistance: 0}});
w('facade-tiles.json', {tiles: []});
w('lamps.json', []);
w('life-sites.json', {sites: [
  // Career sites need id/name/x/z/heading/arrival/yaw; coordinates are near
  // downtown Guyuan: hub by the spawn road, office by 市政府, workshop by 中医院.
  {id: 'hub', name: '固原生活驿站', x: -1420, z: -940, heading: 0, arrival: [-1447, -965], yaw: 0},
  {id: 'office', name: '固原市政府写字楼', x: -3050, z: -360, heading: 2.56, arrival: [-3058, -356], yaw: 2.56},
  {id: 'workshop', name: '老城工坊', x: -2440, z: 1160, heading: 1.0, arrival: [-2516, 1273], yaw: 1.0},
]});
w('building-signs.json', {schemaVersion: 1, noNewLights: true, signs: []});
w('landmark-signage.json', {schemaVersion: 1, noNewLights: true, artwork: [], placements: []});
// Keep the authored detail manifest: base generation must not erase reconstruction.

/* ---------- navigation.json: node/edge graph snapped to a 3m grid ---------- */
{
  const lookup = new Map(), nodes = [], edges = [];
  const id = p => {
    const key = Math.round(p[0] / 3) + ',' + Math.round(p[1] / 3);
    let i = lookup.get(key);
    if (i === undefined) { i = nodes.length; lookup.set(key, i); nodes.push([p[0], p[1]]); }
    return i;
  };
  const seen = new Set();
  for (const r of city.roads) {
    let prev = id(r.points[0]);
    for (let i = 1; i < r.points.length; i++) {
      const cur = id(r.points[i]);
      if (cur !== prev) {
        const key = Math.min(prev, cur) + '-' + Math.max(prev, cur);
        if (!seen.has(key)) { seen.add(key); edges.push([Math.min(prev, cur), Math.max(prev, cur)]); }
        prev = cur;
      }
    }
  }
  w('navigation.json', {nodes, edges});
  console.log('navigation.json', nodes.length, 'nodes', edges.length, 'edges');
}
console.log('done');
