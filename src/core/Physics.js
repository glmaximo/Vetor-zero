import { V, clamp, clouds, inSite, lerp, ramps, solids, state } from './Context.js';
import { plumeGap } from './ObjectPool.js';
function addBox(x, z, w, d, h, material = 'stone', base = 0) {
  const b = {
    x,
    z,
    w,
    d,
    h,
    material,
    base,
    x0: x - w / 2,
    x1: x + w / 2,
    z0: z - d / 2,
    z1: z + d / 2,
    top: h + base,
  };
  solids.push(b);
  return b;
}
function floorAt(x, z) {
  let y = 0;
  for (const a of ramps)
    if (Math.abs(x - a.x) < a.w / 2 && Math.abs(z - a.z) < a.d / 2)
      y = Math.max(y, a.h * clamp((a.d / 2 - Math.abs(z - a.z)) / a.slope, 0, 1));
  return y;
}
function surface(p) {
  if (p.y > 1.91 && Math.abs(p.x) > 16) return 'wood';
  for (const r of ramps)
    if (p.y > 0.01 && Math.abs(p.x - r.x) < r.w * 0.5 && Math.abs(p.z - r.z) < r.d * 0.5)
      return r.material || 'metal';
  return Math.abs(p.x) < 5 || Math.abs(p.z) > 20 || inSite(p) >= 0 ? 'stone' : 'sand';
}
// Interseção de raio com caixas, com limite de distância. O normal é opcional.
function slab(o, d, b, limit, normal) {
  if (b.broken) return Infinity;
  let t = -1e6,
    u = limit,
    n = 0,
    s = 0;
  for (let i = 0; i < 3; i++) {
    const a = i === 0 ? o.x : i === 1 ? o.y : o.z,
      v = i === 0 ? d.x : i === 1 ? d.y : d.z,
      lo = i === 0 ? b.x0 : i === 1 ? b.base : b.z0,
      hi = i === 0 ? b.x1 : i === 1 ? b.top : b.z1;
    if (Math.abs(v) < 1e-8) {
      if (a < lo || a > hi) return Infinity;
      continue;
    }
    let l = (lo - a) / v,
      r = (hi - a) / v;
    if (l > r) {
      let k = l;
      l = r;
      r = k;
    }
    if (l > t) {
      t = l;
      n = i;
      s = v > 0 ? -1 : 1;
    }
    u = Math.min(u, r);
    if (t > u) return Infinity;
  }
  if (t < 0 || t >= limit) return Infinity;
  if (normal) normal.set(n === 0 ? s : 0, n === 1 ? s : 0, n === 2 ? s : 0);
  return t;
}
function trace(o, d, limit = 110) {
  let b = null,
    n = V(0, 1, 0);
  if (d.y < 0) limit = Math.min(limit, -o.y / d.y);
  for (let k of rayCandidates(o, d, limit)) {
    const t = slab(o, d, k, limit, n);
    if (t < limit) {
      limit = t;
      b = k;
    }
  }
  // Duas faces inclinadas e passarela de cada rampa.
  for (let a of ramps)
    for (let i = -1; i <= 1; i++) {
      let m = (-i * a.h) / a.slope,
        c = i ? m * (-a.z - (i * a.d) / 2) : a.h;
      let t = (m * o.z + c - o.y) / (d.y - m * d.z),
        z = o.z + t * d.z - a.z;
      if (
        t >= 0 &&
        t < limit &&
        Math.abs(o.x + t * d.x - a.x) <= a.w / 2 &&
        Math.abs(z) <= a.d / 2 &&
        (i ? i * z >= a.d / 2 - a.slope : Math.abs(z) <= a.d / 2 - a.slope)
      ) {
        limit = t;
        b = { material: 'metal' };
        n.set(0, 1, -m).normalize();
      }
    }
  return { t: limit, b, n, pos: o.clone().addScaledVector(d, limit) };
}
function clear(a, b, smoke = true) {
  const d = V().subVectors(b, a),
    len = d.length();
  if (len < 0.01) return true;
  d.divideScalar(len);
  if (smoke)
    for (const f of clouds) {
      const v = V().subVectors(f.pos, a),
        t = clamp(v.dot(d), 0, len);
      if (v.addScaledVector(d, -t).lengthSq() < f.radius * f.radius * 0.88 && !plumeGap(f, a, d, t))
        return false;
    }
  for (const k of rayCandidates(a, d, len))
    if (k.material !== 'glass' && slab(a, d, k, len - 0.025) < len) return false;
  return true;
}

// Grade uniforme de 4 m. Os raios só percorrem células tocadas pelo segmento.
const obstacleGrid = Array.from({ length: 24 * 24 }, () => []),
  queryResult = [];

const tile = (n) => clamp(Math.floor((n + 48) / 4), 0, 23);
function initCollisionGrid() {
  for (const a of obstacleGrid) a.length = 0;
  for (let b of solids) {
    for (let z = tile(b.z0 - 0.48); z <= tile(b.z1 + 0.48); z++)
      for (let x = tile(b.x0 - 0.48); x <= tile(b.x1 + 0.48); x++) obstacleGrid[z * 24 + x].push(b);
  }
  state.gridReady = true;
}
const localBoxes = (x, z) => (state.gridReady ? obstacleGrid[tile(x) + tile(z) * 24] : solids);
function rayCandidates(o, d, len) {
  if (!state.gridReady) return solids;
  let x = tile(o.x),
    z = tile(o.z),
    ex = tile(o.x + d.x * len),
    ez = tile(o.z + d.z * len);
  if (x === ex && z === ez) return obstacleGrid[x + z * 24];
  const sx = Math.sign(d.x),
    sz = Math.sign(d.z),
    stepX = Math.abs(4 / d.x),
    stepZ = Math.abs(4 / d.z);
  let tx = sx ? ((x + (sx > 0 ? 1 : 0)) * 4 - 48 - o.x) / d.x : Infinity,
    tz = sz ? ((z + (sz > 0 ? 1 : 0)) * 4 - 48 - o.z) / d.z : Infinity;
  queryResult.length = 0;
  state.rayStamp++;
  for (let j = 0; j < 48; j++) {
    for (let b of obstacleGrid[z * 24 + x])
      if (b.stamp !== state.rayStamp) {
        queryResult.push(b);
        b.stamp = state.rayStamp;
      }
    if (x === ex && z === ez) break;
    if ((tx < tz && x !== ex) || z === ez) {
      tx += stepX;
      x += sx;
    } else {
      tz += stepZ;
      z += sz;
    }
  }
  return queryResult;
}
function move(p, dx, dz) {
  const r = 0.319,
    oldX = p.x,
    oldZ = p.z;
  let x = p.x + dx,
    z = p.z + dz;
  for (let pass = 0; pass < 3; pass++) {
    let contact = false;
    for (const b of localBoxes(x, z)) {
      if (
        b.broken ||
        b.top <= p.y + 0.044 ||
        b.base >= p.y + 1.79 - p.duck * 0.48 ||
        x < b.x0 - r ||
        x > b.x1 + r ||
        z < b.z0 - r ||
        z > b.z1 + r
      )
        continue;
      const nx = x - clamp(x, b.x0, b.x1),
        nz = z - clamp(z, b.z0, b.z1),
        sq = nx * nx + nz * nz;
      if (sq >= r * r - 1e-7) continue;
      if (sq < 1e-9) {
        x = oldX;
        z = oldZ;
        continue;
      }
      const factor = r / Math.sqrt(sq) - 1;
      x += nx * factor;
      z += nz * factor;
      contact = true;
    }
    if (!contact) break;
  }
  if (floorAt(x, z) > p.y + 0.245) {
    if (floorAt(oldX, z) <= p.y + 0.245) x = oldX;
    else if (floorAt(x, oldZ) <= p.y + 0.245) z = oldZ;
    else return;
  }
  p.x = x;
  p.z = z;
}
function gravity(p, dt) {
  let y = floorAt(p.x, p.z),
    roof = Infinity;
  const height = 1.8 - 0.48 * p.duck;
  for (let b of localBoxes(p.x, p.z)) {
    if (b.broken || Math.abs(p.x - b.x) > b.w / 2 + 0.262 || Math.abs(p.z - b.z) > b.d / 2 + 0.262) continue;
    if (p.y >= b.top - 0.06) y = Math.max(y, b.top);
    if (b.base > p.y + 0.09) roof = Math.min(roof, b.base);
  }
  if (roof - p.y < 1.8) p.duck = clamp(Math.max(p.duck, (1.8 - roof + p.y) / 0.48), 0, 1);
  p.vy -= 18 * dt;
  p.y += p.vy * dt;
  if (p.y + height > roof && p.vy > 0) {
    p.y = Math.max(y, roof - height);
    p.vy = 0;
  }
  if (p.y <= y + 0.002 || (p.ground && p.vy <= 0 && p.y - y < 0.105)) {
    p.y = y;
    p.vy = 0;
    p.ground = true;
  } else p.ground = false;
}
function accelerate(p, targetX, targetZ, dt) {
  const reverse = p.vx * targetX + p.vz * targetZ < -0.02;
  const response = p.ground ? (reverse ? 27 : targetX || targetZ ? 15 : 20) : 3.1;
  const k = 1 - Math.exp(-dt * response);
  p.vx = lerp(p.vx, targetX, k);
  p.vz = lerp(p.vz, targetZ, k);
  if (p.ground && Math.hypot(p.vx, p.vz) < 0.13 && !targetX && !targetZ) p.vx = p.vz = 0;
}

export {
  accelerate,
  addBox,
  clear,
  floorAt,
  gravity,
  initCollisionGrid,
  localBoxes,
  move,
  slab,
  surface,
  trace,
};
