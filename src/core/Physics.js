import { V, clamp, clouds, eye, lerp, point, ramps, solids, state } from './Context.js';
import { plumeGap } from './ObjectPool.js';
import { insideBase } from '../maps/TacticalMap.js';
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
// As mesmas alturas definem colisão, trilha, chão e linha de visão.
function terrain(x, z) {
  if (z < 19 || z > 100) return 0;
  return (
    clamp((z - 19) / 17, 0, 1) *
    clamp((84 - z) / 16, 0, 1) *
    (0.99 + 0.55 * Math.sin(x * 0.148 + z * 0.108) + 0.38 * Math.cos(z * 0.193 - x * 0.067)) *
    (0.28 + 0.72 * clamp(Math.abs(x) / 15, 0, 1))
  );
}
function floorAt(x, z) {
  for (let a of ramps)
    if (Math.abs(x - a.x) <= a.w * 0.5 && z >= a.z0 && z <= a.z1) return (a.h * (a.z1 - z)) / a.d;
  return terrain(x, z);
}
function supportAt(x, z, y) {
  let s = floorAt(x, z);
  for (const b of localBoxes(x, z))
    if (!b.broken && b.top <= y + 0.15 && x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1)
      s = Math.max(s, b.top);
  return s;
}
function surface(p) {
  if (insideBase(p)) return 'wood';
  if (p.y > 2 && p.z < 24) return 'metal';
  return p.z > 20 ? 'sand' : 'stone';
}
// Interseção de raio com caixas, com limite de distância. O normal é opcional.
function slab(o, d, b, limit, normal) {
  if (b.broken || b.open) return Infinity;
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
function terrainHit(o, d, max) {
  let result = max;
  if (d.y < 0) result = Math.min(max, -o.y / d.y);
  if (o.y > 2.05 && o.y + d.y * result > 2.05) return result;
  if ((o.z < 19 && o.z + d.z * result < 19) || (o.z > 100 && o.z + d.z * result > 100)) return result;
  let start = 0;
  if (d.y < 0 && o.y > 2.05) start = (2.05 - o.y) / d.y;
  const step = Math.min(1.8, result);
  if (step <= 0) return result;
  for (let t = start; t < result; ) {
    let next = Math.min(result, t + step);
    if (o.y + next * d.y < terrain(o.x + next * d.x, o.z + next * d.z)) {
      for (let k = 0; k < 9; k++) {
        let m = (t + next) / 2;
        if (o.y + m * d.y < terrain(o.x + m * d.x, o.z + m * d.z)) next = m;
        else t = m;
      }
      return next;
    }
    t = next;
  }
  return result;
}
function trace(o, d, limit = 300) {
  let b = null,
    n = V(0, 1, 0);
  for (const k of rayCandidates(o, d, limit)) {
    const t = slab(o, d, k, limit, n);
    if (t < limit) {
      limit = t;
      b = k;
    }
  }
  const a = terrainHit(o, d, limit);
  if (a < limit) {
    limit = a;
    b = { material: o.z + a * d.z > 20 ? 'sand' : 'stone' };
    n.set(0, 1, 0);
  }
  for (const r of ramps) {
    const m = r.h / r.d,
      t = (m * (r.z1 - o.z) - o.y) / (d.y + m),
      z = o.z + t * d.z;
    if (t >= 0 && t < limit && Math.abs(o.x + t * d.x - r.x) < r.w / 2 && z >= r.z0 && z <= r.z1) {
      limit = t;
      b = { material: r.material };
      n.set(0, 1, m).normalize();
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
  if (terrainHit(a, d, len) < len - 0.04) return false;
  for (const k of rayCandidates(a, d, len))
    if (k.material !== 'glass' && slab(a, d, k, len - 0.025) < len) return false;
  return true;
}

// Grade uniforme de 4 m. Os raios só percorrem células tocadas pelo segmento.
const obstacleGrid = Array.from({ length: 60 * 60 }, () => []),
  queryResult = [];

const tile = (n) => clamp(Math.floor((n + 120) / 4), 0, 59);
function initCollisionGrid() {
  for (const a of obstacleGrid) a.length = 0;
  for (let b of solids) {
    for (let z = tile(b.z0 - 0.48); z <= tile(b.z1 + 0.48); z++)
      for (let x = tile(b.x0 - 0.48); x <= tile(b.x1 + 0.48); x++) obstacleGrid[z * 60 + x].push(b);
  }
  state.gridReady = true;
}
const localBoxes = (x, z) => (state.gridReady ? obstacleGrid[tile(x) + tile(z) * 60] : solids);
function rayCandidates(o, d, len) {
  if (!state.gridReady) return solids;
  let x = tile(o.x),
    z = tile(o.z),
    ex = tile(o.x + d.x * len),
    ez = tile(o.z + d.z * len);
  if (x === ex && z === ez) return obstacleGrid[x + z * 60];
  const sx = Math.sign(d.x),
    sz = Math.sign(d.z),
    stepX = Math.abs(4 / d.x),
    stepZ = Math.abs(4 / d.z);
  let tx = sx ? ((x + (sx > 0 ? 1 : 0)) * 4 - 120 - o.x) / d.x : Infinity,
    tz = sz ? ((z + (sz > 0 ? 1 : 0)) * 4 - 120 - o.z) / d.z : Infinity;
  queryResult.length = 0;
  state.rayStamp++;
  for (let j = 0; j < 123; j++) {
    for (let b of obstacleGrid[z * 60 + x])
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
        b.open ||
        b.top <= p.y + (b.deck ? 0.22 : 0.044) ||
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
    if (b.broken || b.open || Math.abs(p.x - b.x) > b.w / 2 + 0.262 || Math.abs(p.z - b.z) > b.d / 2 + 0.262)
      continue;
    if (p.y >= b.top - (b.deck ? 0.23 : 0.06)) y = Math.max(y, b.top);
    if (b.base > p.y + 0.09 && !(b.deck && y > b.base - 0.24)) roof = Math.min(roof, b.base);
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
  const response = p.ground ? (reverse ? 32 : targetX || targetZ ? 15 : 20) : 3.1;
  const k = 1 - Math.exp(-dt * response);
  p.vx = lerp(p.vx, targetX, k);
  p.vz = lerp(p.vz, targetZ, k);
  if (p.ground && Math.hypot(p.vx, p.vz) < 0.13 && !targetX && !targetZ) p.vx = p.vz = 0;
}

function posture(p, lean, sprint, dt) {
  const sign = Math.sign(lean),
    sideVector = V(sign * Math.cos(p.yaw), 0, -sign * Math.sin(p.yaw));
  let limit = 0;
  if (sign && !sprint) {
    const from = point(p, 1.59 - 0.5 * p.duck);
    limit = sign * clamp(trace(from, sideVector, 0.52).t - 0.13, 0, 0.39);
  }
  p.lean = lerp(p.lean, limit, 1 - Math.exp(-dt * 17));
  if (p.lean) {
    let old = p.lean;
    p.lean = 0;
    const from = eye(p);
    const n = trace(
      from,
      V(Math.cos(p.yaw) * Math.sign(old), 0, -Math.sin(p.yaw) * Math.sign(old)),
      Math.abs(old) + 0.09,
    );
    p.lean = Math.sign(old) * Math.max(0, n.t - 0.09);
  }
  if (p.exhausted && p.stamina >= 26) p.exhausted = false;
  p.running = !!(sprint && p.ground && p.stamina > 0 && !p.exhausted && !p.action && !p.shieldUp);
  p.stamina = clamp(p.stamina + (p.running ? -13 : 8.4) * dt, 0, 100);
  if (!p.stamina) p.exhausted = true;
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
  posture,
  slab,
  supportAt,
  surface,
  terrain,
  trace,
};
