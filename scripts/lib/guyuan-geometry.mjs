import fs from 'node:fs';
import path from 'node:path';
import earcut from 'earcut';

/* ---------- minimal GLB writer ---------- */
export class GLB {
  constructor(output) {
    this.output = output;
    this.json = {asset: {version: '2.0', generator: 'guyuan-city-build'}, scene: 0,
      scenes: [{nodes: [0]}], nodes: [{mesh: 0}], meshes: [], materials: [],
      accessors: [], bufferViews: [], buffers: []};
    this.bins = [];
    this.binLen = 0;
  }
  material(name, base = [1, 1, 1], rough = .8, metal = 0) {
    const i = this.json.materials.length;
    this.json.materials.push({name, pbrMetallicRoughness: {
      baseColorFactor: [...base.slice(0,3),base[3]??1], roughnessFactor: rough, metallicFactor: metal}});
    return i;
  }
  /** External, locally authored texture. Keep image bytes out of geometry buffers. */
  texture(uri) {
    this.json.images??=[];this.json.textures??=[];this.json.samplers??=[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}];
    const source=this.json.images.push({uri})-1;
    return this.json.textures.push({source,sampler:0})-1;
  }
  #view(data, target) {
    const pad = (4 - (this.binLen % 4)) % 4;
    if (pad) { this.bins.push(Buffer.alloc(pad)); this.binLen += pad; }
    const bv = {buffer: 0, byteOffset: this.binLen, byteLength: data.length};
    if (target) bv.target = target;
    this.json.bufferViews.push(bv); this.bins.push(data); this.binLen += data.length;
    return this.json.bufferViews.length - 1;
  }
  mesh(name, mat, {positions, normals, uvs, colors, indices}) {
    // City data is Babylon left-handed east/up/north. glTF is right-handed;
    // its loader adds a Z reflection after city-world removes the root rotation.
    // Bake -north here so the final rendered world agrees with collision data.
    positions=positions.map((v,i)=>i%3===2?-v:v);
    normals=normals.map((v,i)=>i%3===2?-v:v);
    indices=indices.map((_,i)=>indices[i%3===1?i+1:i%3===2?i-1:i]);
    const mi = this.json.meshes.length;
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < positions.length; i += 3) for (let k = 0; k < 3; k++) {
      if (positions[i + k] < min[k]) min[k] = positions[i + k];
      if (positions[i + k] > max[k]) max[k] = positions[i + k];
    }
    const pr = {attributes: {}, indices: 0, material: mat};
    pr.attributes.POSITION = this.#view(Buffer.from(new Float32Array(positions).buffer), 34962);
    this.json.accessors.push({bufferView: pr.attributes.POSITION, componentType: 5126,
      count: positions.length / 3, type: 'VEC3', min, max});
    pr.attributes.NORMAL = this.#view(Buffer.from(new Float32Array(normals).buffer), 34962);
    this.json.accessors.push({bufferView: pr.attributes.NORMAL, componentType: 5126,
      count: normals.length / 3, type: 'VEC3'});
    if (uvs) {
      pr.attributes.TEXCOORD_0 = this.#view(Buffer.from(new Float32Array(uvs).buffer), 34962);
      this.json.accessors.push({bufferView: pr.attributes.TEXCOORD_0, componentType: 5126,
        count: uvs.length / 2, type: 'VEC2'});
    }
    if (colors) {
      pr.attributes.COLOR_0 = this.#view(Buffer.from(new Float32Array(colors).buffer), 34962);
      this.json.accessors.push({bufferView: pr.attributes.COLOR_0, componentType: 5126,
        count: colors.length / 4, type: 'VEC4'});
    }
    pr.indices = this.#view(Buffer.from(new Uint32Array(indices).buffer), 34963);
    this.json.accessors.push({bufferView: pr.indices, componentType: 5125,
      count: indices.length, type: 'SCALAR'});
    this.json.meshes.push({name, primitives: [pr]});
    return mi;
  }
  addMeshNode(name, mat, geom) {
    const mi = this.mesh(name, mat, geom);
    this.json.nodes.push({mesh: mi, name});
    return this.json.nodes.length - 1;
  }
  build(name) {
    // root node children
    const children = this.json.nodes.slice(1).map((_, i) => i + 1);
    this.json.scenes[0].nodes = [0];
    this.json.nodes[0] = {children};
    this.json.buffers = [{byteLength: this.binLen}];
    const enc = new TextEncoder();
    let jsonBuf = enc.encode(JSON.stringify(this.json));
    const jsonPad = (4 - (jsonBuf.length % 4)) % 4;
    if (jsonPad) { const b = new Uint8Array(jsonBuf.length + jsonPad).fill(0x20); b.set(jsonBuf); jsonBuf = b; }
    const bin = Buffer.concat(this.bins);
    const head = Buffer.alloc(12);
    head.writeUInt32LE(0x46546C67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + bin.length, 8);
    const jh = Buffer.alloc(8); jh.writeUInt32LE(jsonBuf.length, 0); jh.writeUInt32LE(0x4E4F534A, 4);
    const bh = Buffer.alloc(8); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004E4942, 4);
    fs.writeFileSync(path.join(this.output, name), Buffer.concat([head, jh, jsonBuf, bh, bin]));
    console.log(name, (bin.length / 1024).toFixed(0) + 'KiB', this.json.meshes.length, 'meshes');
  }
}

/* ---------- geometry helpers ---------- */
export function normalsOf(positions, indices) {
  const n = new Float32Array(positions.length);
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
    const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const o of [a, b, c]) { n[o] += nx; n[o + 1] += ny; n[o + 2] += nz; }
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
  }
  return n;
}

/** Extruded prism from outer ring (city.json ring = [[x,z],...]). */
export function prism(ring, height, {wallUVPeriod = 3.3} = {}) {
  const flat = [];
  for (const [x, z] of ring) flat.push(x, z);
  const tri = earcut(flat, null, 2);
  const positions = [], uvs = [], indices = [];
  // roof at height, planar UV world/8
  const roofBase = 0;
  for (const [x, z] of ring) { positions.push(x, height, z); uvs.push(x / 8, z / 8); }
  for (let i = 0; i < tri.length; i += 3) indices.push(tri[i], tri[i + 2], tri[i + 1]);
  // walls: quads per edge, uv = (perimeter distance / period, height / period)
  let acc = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, z1] = ring[i], [x2, z2] = ring[i + 1];
    const len = Math.hypot(x2 - x1, z2 - z1); if (len < 1e-4) continue;
    const base = positions.length / 3;
    const u1 = acc / wallUVPeriod, u2 = (acc + len) / wallUVPeriod;
    positions.push(x1, 0, z1, x2, 0, z2, x2, height, z2, x1, height, z1);
    uvs.push(u1, 0, u2, 0, u2, height / wallUVPeriod, u1, height / wallUVPeriod);
    indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
    acc += len;
  }
  return {positions, normals: normalsOf(positions, indices), uvs, indices};
}

/** Flat ribbon for a road polyline; UV = world/14 per city-road-surface. */
export function ribbon(points, width, y = .10) {
  const half = width / 2, positions = [], uvs = [], indices = [];
  const offs = points.map((p, i) => {
    const prev = points[Math.max(0, i - 1)], next = points[Math.min(points.length - 1, i + 1)];
    const dx = next[0] - prev[0], dz = next[1] - prev[1], l = Math.hypot(dx, dz) || 1;
    return [-dz / l * half, dx / l * half];
  });
  points.forEach((p, i) => {
    positions.push(p[0] + offs[i][0], y, p[1] + offs[i][1], p[0] - offs[i][0], y, p[1] - offs[i][1]);
    uvs.push(p[0] / 14, p[1] / 14, p[0] / 14, p[1] / 14);
    if (i < points.length - 1) { const b = i * 2; indices.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
  });
  return {positions, normals: normalsOf(positions, indices), uvs, indices};
}

/** Flat triangulated polygon at y (green/water), UV world/8. */
export function flatPoly(ring, y) {
  const flat = []; for (const [x, z] of ring) flat.push(x, z);
  const tri = earcut(flat, null, 2);
  const positions = [], uvs = [], indices = [];
  for (const [x, z] of ring) { positions.push(x, y, z); uvs.push(x / 8, z / 8); }
  for (let i = 0; i < tri.length; i += 3) indices.push(tri[i], tri[i + 1], tri[i + 2]);
  return {positions, normals: positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), uvs, indices};
}

/** Big subdivided ground quad so fog/normal interpolation stays sane. */
export function groundQuad(x0, z0, x1, z1, step = 64, y = 0) {
  const cols = Math.max(1, Math.ceil((x1 - x0) / step)), rows = Math.max(1, Math.ceil((z1 - z0) / step));
  const positions = [], uvs = [], indices = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const x = x0 + (x1 - x0) * i / cols, z = z0 + (z1 - z0) * j / rows;
    positions.push(x, y, z); uvs.push(x / 8, z / 8);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + 1, d = a + cols + 1, c = d + 1;
    indices.push(a, c, b, a, d, c);
  }
  return {positions, normals: positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), uvs, indices};
}

export function box(cx, cz, size, height) {
  const h = size / 2, ring = [];
  for (const [x, z] of [[cx - h, cz - h], [cx + h, cz - h], [cx + h, cz + h], [cx - h, cz + h], [cx - h, cz - h]]) ring.push([x, z]);
  return prism(ring, height);
}

