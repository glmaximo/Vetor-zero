import { radio, sound } from '../audio/SpatialAudio.js';
import {
  PI,
  TAU,
  V,
  arcs,
  canvas,
  clamp,
  clouds,
  decoys,
  dist,
  eye,
  fires,
  fluidPool,
  fx,
  inZone,
  loot,
  markers,
  missiles,
  note,
  point,
  polar,
  pr,
  puffs,
  rnd,
  stains,
  state,
  weapons,
} from './Context.js';
import { gradientTex } from './Engine.js';
import { clear, floorAt, supportAt, trace } from './Physics.js';
import { T } from './Three.js';
import { helmetPart } from '../entities/CharacterModel.js';
import { damage } from '../entities/Player.js';
import { box, cyl, group, mesh } from '../maps/MapBuilder.js';
import { getWeapon } from '../weapons/Viewmodel.js';
import { available, guns, hasRounds } from '../weapons/WeaponCatalog.js';
import { alertBots, equip } from '../weapons/WeaponSystem.js';
// Objetos transitórios reutilizados. Os disparos usam raycasting instantâneo.

const temp = new T.Object3D(),
  up = V(0, 1, 0);
function prepareFx() {
  prepTools();
  prepDebris();
  const flashTex = gradientTex([
    [0, '#ffffffff'],
    [0.12, '#fffabcff'],
    [0.32, '#ff981fb3'],
    [1, '#f5460600'],
  ]);
  state.muzzleSprite = new T.Sprite(
    new T.SpriteMaterial({
      map: flashTex,
      blending: T.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    }),
  );
  state.vm.add(state.muzzleSprite);
  for (let i = 0; i < 3; i++) {
    let sp = new T.Sprite(
      new T.SpriteMaterial({ map: flashTex, depthWrite: false, blending: T.AdditiveBlending }),
    );
    state.lights[i].add(sp);
    sp.visible = false;
  }
  const marks = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    map: gradientTex([
      [0, '#100c08'],
      [0.45, '#211b14'],
      [0.56, '#977a59'],
      [0.68, '#ffddaa88'],
      [1, '#4e403100'],
    ]),
  });
  let geo = new T.PlaneGeometry(0.134, 0.134);
  state.markBatch = decalPool(geo, marks, 96, markers);
  for (let i = 0; i < 12; i++) {
    const g = group(state.scene);
    cyl(g, state.mat.olive, 0, 0, 0, 0.066, 0.168);
    box(g, state.mat.iron, 0, 0.098, 0, 0.085, 0.04, 0.067);
    g.visible = false;
    missiles.push({ g, v: V(), alive: false });
  }
  for (let i = 0; i < 440; i++) fx.push({ p: V(), v: V(), color: new T.Color(), ttl: 0 });
  function inst(geo, m) {
    let a = new T.InstancedMesh(geo, m, fx.length);
    a.frustumCulled = false;
    a.count = 0;
    a.instanceMatrix.setUsage(T.DynamicDrawUsage);
    state.scene.add(a);
    return a;
  }
  state.cases = inst(new T.CylinderGeometry(0.012, 0.012, 0.048, 8), state.mat.brass);
  state.tracers = inst(
    new T.BoxGeometry(1, 1, 1),
    new T.MeshBasicMaterial({ color: 0xffcb75, transparent: true, opacity: 0.57, depthWrite: false }),
  );
  state.particles = inst(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshBasicMaterial({ transparent: true, opacity: 0.77, depthWrite: false }),
  );
  const dg = new T.BufferGeometry(),
    pos = [];
  for (let i = 0; i < 1850; i++) pos.push(rnd(-33, 33), rnd(0.14, 7), rnd(-31, 31));
  dg.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  state.dust = new T.Points(
    dg,
    new T.PointsMaterial({
      color: 0xffe8bd,
      size: 0.032,
      depthWrite: false,
      transparent: true,
      opacity: 0.43,
    }),
  );
  state.scene.add(state.dust);
}
function particle(kind, p, v, t, color = 0xffbd61, r = 0.03) {
  const a = fx[state.fxIndex++ % fx.length];
  a.kind = kind;
  a.p.copy(p);
  a.v.copy(v);
  a.ttl = a.life = t;
  a.color.set(color);
  a.r = r;
}
function flare(pos, intensity, blast = false) {
  let l = state.lights.slice(0, 3).sort((a, b) => a.intensity - b.intensity)[0];
  l.position.copy(pos);
  l.intensity = intensity;
  l.children[0].scale.setScalar(blast ? 5 : 0.86);
  l.children[0].visible = true;
}
function impact(hit) {
  let { n, pos, b } = hit;
  if (!b && pos.y > 0.06) return;
  const m = markers[state.markIndex++ % markers.length];
  m.visible = true;
  m.position.copy(pos).addScaledVector(n, 0.011);
  m.quaternion.setFromUnitVectors(V(0, 0, 1), n);
  stamp(markers, state.markBatch, m);
  const spark = b?.material === 'metal';
  for (let i = 0; i < (spark ? 12 : 5); i++)
    particle(
      'speck',
      pos,
      V(rnd(-1, 1), rnd(0.21, 2), rnd(-1, 1))
        .addScaledVector(n, 0.78)
        .multiplyScalar(spark ? 2 : 1),
      rnd(0.19, 0.47),
      spark ? 0xffac22 : b?.material === 'wood' ? 0x975634 : 0xd6c5b2,
      spark ? 0.019 : b?.material === 'wood' ? 0.032 : 0.047,
    );
}
function decalPool(geometry, material, size, pool) {
  const o = new T.InstancedMesh(geometry, material, size);
  o.count = 0;
  o.frustumCulled = false;
  state.scene.add(o);
  o.visible = false;
  for (let i = 0; i < size; i++) {
    const a = new T.Object3D();
    a.visible = false;
    pool.push(a);
  }
  return o;
}
function stamp(pool, batch, obj) {
  const i = pool.indexOf(obj);
  obj.updateMatrix();
  batch.setMatrixAt(i, obj.matrix);
  batch.instanceMatrix.needsUpdate = true;
  batch.visible = true;
  batch.count = Math.max(batch.count, i + 1);
}
function drawFx(dt) {
  drawTools();
  stepDebris(dt);
  state.dust.position.set(Math.sin(state.now * 0.37), 0.13 * Math.sin(state.now), Math.cos(state.now * 0.37));
  for (let l of state.lights) {
    l.intensity *= Math.exp(-dt * 42);
    if (l.intensity < 0.09) {
      l.intensity = 0;
      if (l.children.length) l.children[0].visible = false;
    }
  }
  for (let inst of [state.cases, state.tracers, state.particles]) inst.count = 0;
  for (let a of fx) {
    if (a.ttl <= 0) continue;
    a.ttl -= dt;
    const trace = a.kind === 'trace',
      shell = a.kind === 'shell',
      inst = trace ? state.tracers : shell ? state.cases : state.particles;
    if (!trace) {
      a.v.y -= dt * (shell ? 11 : 5);
      a.p.addScaledVector(a.v, dt);
      let y = supportAt(a.p.x, a.p.z, a.p.y + 0.09) + 0.032;
      if (a.p.y < y) {
        a.p.y = y;
        a.v.y = Math.abs(a.v.y) * 0.45;
        a.v.x *= 0.67;
        a.v.z *= 0.67;
      }
    }
    temp.position.copy(a.p);
    if (trace) {
      temp.scale.set(0.009, 0.009, a.r);
      temp.quaternion.setFromUnitVectors(V(0, 0, 1), a.v);
    } else {
      temp.rotation.set(a.ttl * 17, a.ttl * 21, 1.57);
      temp.scale.setScalar(shell ? 1 : a.r * Math.max(0, a.ttl / a.life) ** 0.6);
      if (!shell) inst.setColorAt(inst.count, a.color);
    }
    temp.updateMatrix();
    inst.setMatrixAt(inst.count++, temp.matrix);
  }
  for (let i of [state.cases, state.tracers, state.particles]) {
    i.instanceMatrix.needsUpdate = true;
    if (i.instanceColor) i.instanceColor.needsUpdate = true;
  }
}
function launchCanister(p, id, dir) {
  let a = missiles.find((m) => !m.alive);
  if (!a) return;
  if (p === state.me) radio('frag');
  a.id = id;
  a.p = p;
  a.alive = a.g.visible = true;
  a.g.position.copy(eye(p));
  a.v.copy(dir).multiplyScalar(13.9);
  a.v.y += 2.68;
  if (id === 'law') {
    a.v.copy(dir).multiplyScalar(77);
    a.until = state.now + 3;
    a.g.children[0].material = state.mat.iron;
    return true;
  }
  a.g.children[0].material =
    state.mat[
      { he: 'olive', flash: 'iron', molotov: 'olive', inc: 'red', smoke: 'tan', decoy: 'blue' }[a.id]
    ];
  a.until = state.now + (a.id === 'flash' ? 1.42 : 1.85);
  return true;
}
function grenade(p) {
  if (!launchCanister(p, p.id, polar(p.yaw, p.pitch))) return;
  p.bag[4].shift();
  equip(p, available(p));
}
function blast(pos, p, id) {
  if (id === 'he' || id === 'law')
    for (const a of clouds)
      if (a.pos.distanceTo(pos) < a.radius + 3.3) {
        a.hole.copy(a.pos).lerp(pos, 0.24);
        a.hole.y = Math.max(a.hole.y, 1.51);
        a.power = 2.64;
        a.until = state.now + 1.86;
      }
  if (id === 'inc' || id === 'molotov' || id === 'decoy') {
    placeTool(pos, p, id);
    return;
  }
  if (id === 'law' || id === 'he' || id === 'c4')
    state.screenShake = Math.max(
      state.screenShake,
      0.062 * clamp(1 - state.camera.position.distanceTo(pos) / (id === 'c4' ? 28 : 12), 0, 1),
    );
  sound(id === 'law' || id === 'he' || id === 'c4' ? 'boom' : id === 'smoke' ? 'hiss' : 'flash', pos);
  if (id === 'smoke') {
    if (clouds.length >= 6) clouds.shift();
    const c = fluidPool.find((a) => !clouds.includes(a));
    c.until = 0;
    c.power = 0;
    c.pos.copy(pos);
    c.pos.y += 0.96;
    c.born = state.now;
    c.radius = 0.1;
    clouds.push(c);
    douse();
    return;
  }
  flare(pos, 220, true);
  for (let i = 0; i < 43; i++)
    particle(
      'speck',
      pos,
      V(rnd(-6, 6), rnd(0, 8), rnd(-6, 6)),
      rnd(0.3, 0.95),
      i % 3 ? 0xff8929 : 0xffe4a1,
      0.135,
    );
  for (let u of state.players) {
    let a = eye(u),
      d = a.distanceTo(pos);
    if (u.hp <= 0 || d > (id === 'c4' ? 26 : id === 'flash' ? 23 : 9)) continue;
    if (id !== 'c4' && !clear(pos, a, false)) continue;
    if (id === 'flash') {
      const v = polar(u.yaw, u.pitch).dot(pos.clone().sub(a).normalize());
      u.blind = Math.max(u.blind, (0.47 + 3.85 * ((v + 1) * 0.5) ** 1.5) * (1 - d / 27));
      if (u === state.me) state.flashWhite = u.blind;
    } else if (id === 'c4' || p === u || p.side !== u.side)
      damage(u, p, id === 'c4' ? 345 * (1 - d / 26) : (id === 'law' ? 185 : 122) * (1 - d / 9), id, false);
  }
}
function projectiles(dt) {
  for (let j = clouds.length - 1; j >= 0; j--) {
    const c = clouds[j],
      t = state.now - c.born;
    c.radius = (state.missionId === 10 ? 4.53 : 3.95) * clamp(Math.min(t * 1.7, 16 - t), 0, 1);
    if (t > 16) clouds.splice(j, 1);
  }
  updateTools(dt);
  for (let a of missiles) {
    if (!a.alive) continue;
    if (a.id === 'law') {
      particle('speck', a.g.position, V(0, 0.4, 0), 0.21, 0xffb150, 0.153);
    } else a.v.y -= 12 * dt;
    let p = a.g.position,
      speed = a.v.length(),
      d = a.v.clone().normalize(),
      t = speed * dt;
    const h = trace(p, d, t + 0.073);
    if (a.id === 'law') {
      for (let q of state.players)
        if (q.hp && q.side !== a.p.side) {
          const rel = point(q, 0.94 - q.duck * 0.24).sub(p),
            u = clamp(rel.dot(d), 0, Math.min(t, h.t));
          rel.addScaledVector(d, -u);
          if (Math.abs(rel.y) < 0.93 - q.duck * 0.25 && Math.hypot(rel.x, rel.z) < 0.36) {
            h.t = u;
            h.pos.copy(p).addScaledVector(d, u);
            h.n.copy(d).negate();
          }
        }
    }
    if (h.t < t + 0.072) {
      p.copy(h.pos).addScaledVector(h.n, 0.076);
      a.v.reflect(h.n).multiplyScalar(0.53);
      if ((a.id === 'inc' || a.id === 'molotov') && h.n.y > 0.65) a.until = state.now;
      if (a.id === 'law') a.until = state.now;
      else if (speed > 2.4) sound('bounce', p);
    } else p.addScaledVector(a.v, dt);
    p.y = Math.max(p.y, 0.074);
    a.g.rotation.x += dt * speed;
    if (state.now >= a.until) {
      a.alive = a.g.visible = false;
      blast(p, a.p, a.id);
    }
  }
}

function spot(a) {
  a.spotted = state.now;
  a.lastX = a.x;
  a.lastZ = a.z;
}
// Reservas fixas para armas, utilitários, marcas e efeitos de curta duração.

function prepTools() {
  for (let i = 0; i < 6; i++) {
    fluidPool.push({ pos: V(), hole: V(), power: 0, until: 0, born: 0, radius: 0 });
    fires.push({
      pos: V(),
      until: -1,
      plumes: Array.from({ length: 31 }, (_, i) => ({ a: i * 2.39996, r: Math.sqrt(i / 30), visible: true })),
    });
    decoys.push({ pos: V(), until: -1 });
  }
  lowFog();
  const fog = gradientTex([
    [0, '#b5babbda'],
    [0.4, '#88888b73'],
    [1, '#abb0b200'],
  ]);
  for (let i = 0; i < 12; i++) {
    const o = new T.Sprite(new T.SpriteMaterial({ map: fog, transparent: true, depthWrite: false }));
    o.visible = false;
    state.vm.add(o);
    puffs.push({ o, ttl: 0 });
  }
  const scorch = canvas(96),
    c = scorch.getContext('2d');
  c.fillStyle = '#641d16b0';
  for (let j = 0; j < 37; j++) {
    const q = j === 0 ? 0 : rnd(8, 40),
      a = rnd(0, TAU);
    c.beginPath();
    c.ellipse(
      48 + Math.cos(a) * q,
      48 + Math.sin(a) * q,
      j === 0 ? 15 : rnd(0.5, 3),
      j === 0 ? 11 : rnd(0.6, 4),
      a,
      0,
      TAU,
    );
    c.fill();
  }
  const plane = new T.PlaneGeometry(0.53, 0.53),
    sm = new T.MeshBasicMaterial({
      map: new T.CanvasTexture(scorch),
      transparent: true,
      opacity: 0.73,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
  state.stainBatch = decalPool(plane, sm, 28, stains);
  const dm = new T.MeshLambertMaterial({ vertexColors: true, emissive: 0x13161c });
  for (let i = 0; i < 30; i++) {
    let o = mesh(state.scene, weapons.ak.drop, dm, 0, 0, 0);
    o.visible = o.castShadow = false;
    loot.push({ o, v: V(), active: false });
  }
  for (let i = 0; i < 8; i++) {
    let g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(42), 3));
    const o = new T.Line(
      g,
      new T.LineBasicMaterial({
        color: i % 2 ? 0x44b9ff : 0xf9feff,
        transparent: true,
        blending: T.AdditiveBlending,
      }),
    );
    state.scene.add(o);
    o.visible = false;
    o.frustumCulled = false;
    arcs.push({ o, until: 0 });
  }
  let fireCanvas = canvas(96, 160),
    brush = fireCanvas.getContext('2d');
  brush.scale(1, 1.66);
  let gr = brush.createRadialGradient(48, 63, 4, 48, 51, 45);
  for (let [f, s] of [
    [0, '#fff790ff'],
    [0.38, '#ffab10e6'],
    [0.74, '#fd410069'],
    [1, '#d6330000'],
  ])
    gr.addColorStop(f, s);
  brush.fillStyle = gr;
  brush.fillRect(0, 0, 96, 96);
  state.flames = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(fireCanvas),
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
    }),
    186,
  );
  state.flames.frustumCulled = false;
  state.flames.count = 0;
  state.flames.visible = false;
  state.scene.add(state.flames);
}
function resetTools() {
  state.inspecting = state.screenShake = state.nextPuff = state.markIndex = state.stainIndex = 0;
  state.markBatch.count = state.stainBatch.count = 0;
  state.markBatch.visible = state.stainBatch.visible = false;
  state.lastShot = -10;
  for (const d of helmets) d.o.visible = false;
  for (const m of burns) m.visible = false;
  for (const e of loot) e.o.visible = e.active = false;
  for (const a of arcs) a.until = 0;
  for (const o of stains) o.visible = false;
  for (const f of [...fires, ...decoys]) f.until = -1;
  for (const a of puffs) a.ttl = 0;
  for (const l of state.lights) l.intensity = 0;
}
function blood(h) {
  const a = stains[state.stainIndex++ % stains.length];
  a.visible = true;
  a.position.copy(h.pos).addScaledVector(h.n, 0.013);
  a.quaternion.setFromUnitVectors(V(0, 0, 1), h.n);
  a.rotateZ(rnd(0, 6));
  a.scale.setScalar(rnd(0.74, 1.26));
  stamp(stains, state.stainBatch, a);
}
function discharge(a, b) {
  for (let j = 0; j < 6; j++) {
    const arc = arcs[state.arcIndex++ % arcs.length],
      pos = arc.o.geometry.attributes.position;
    arc.until = state.now + 0.155;
    for (let i = 0; i < 14; i++) {
      const p = a.clone().lerp(b, i / 13),
        n = i === 0 || i === 13 ? 0 : j === 1 ? 0.025 : 0.09;
      pos.setXYZ(i, p.x + rnd(-n, n), p.y + rnd(-n, n), p.z + rnd(-n, n));
    }
    pos.needsUpdate = true;
  }
  flare(b, 16);
}
function toss(p, w, dead = false) {
  const a = loot[state.dropIndex++ % loot.length];
  a.active = a.o.visible = true;
  a.w = w;
  a.o.geometry = getWeapon(w.id).drop;
  a.o.position.copy(eye(p));
  a.o.position.y -= 0.56;
  const front = polar(p.yaw),
    space = trace(a.o.position, front, 0.54);
  a.o.position.addScaledVector(front, Math.max(0, space.t - 0.12));
  a.o.rotation.set(0.03, p.yaw, 1.57);
  a.v.copy(polar(p.yaw, clamp(p.pitch, -0.84, 0.7))).multiplyScalar(dead ? 1.3 : 4.7);
  a.v.y += dead ? 0.12 : 0.63;
  a.sleep = false;
  return a;
}
function dropActive() {
  const s = state.me.slot,
    w = state.me.bag[s];
  if (!hasRounds(guns[state.me.id])) {
    note('Selecione uma arma para largar');
    return;
  }
  const aim = polar(state.me.yaw, state.me.pitch),
    e = eye(state.me);
  let ally = state.players
    .filter(
      (u) =>
        u !== state.me &&
        u.side === state.side &&
        u.hp &&
        dist(state.me, u) < 6.5 &&
        aim.dot(point(u, 1.35).sub(e).normalize()) > 0.945 &&
        clear(e, eye(u)),
    )
    .sort((a, b) => dist(a, state.me) - dist(b, state.me))[0];
  if (ally && s <= 2) {
    if (ally.bag[s]) toss(ally, ally.bag[s]);
    ally.bag[s] = w;
    equip(ally, s);
    note(guns[w.id].name + ' entregue a ' + ally.name);
  } else toss(state.me, w);
  state.me.bag[s] = null;
  equip(state.me, available(state.me));
}
function nearDrop() {
  let min = 2.06,
    found = null;
  for (let a of loot)
    if (a.active) {
      let t = dist(a.o.position, state.me);
      if (
        t < min &&
        Math.abs(a.o.position.y - state.me.y) < 1.94 &&
        clear(eye(state.me), a.o.position, false)
      ) {
        min = t;
        found = a;
      }
    }
  return found;
}
function pickUp() {
  let a = nearDrop();
  if (!a || state.me.action) return;
  const w = a.w,
    s = guns[w.id].slot;
  a.o.visible = a.active = false;
  if (state.me.bag[s]) toss(state.me, state.me.bag[s]);
  state.me.bag[s] = w;
  equip(state.me, s);
  note(guns[w.id].name + ' recolhida', 1);
}
function placeTool(pos, p, id) {
  const fake = id === 'decoy',
    pool = fake ? decoys : fires,
    a = pool.reduce((x, y) => (x.until < y.until ? x : y));
  a.pos.copy(pos);
  a.owner = p;
  a.id = id;
  a.born = state.now;
  a.next = state.now;
  a.until = state.now + (fake ? 13 : 7.35);
  a.radius = 0.7;
  if (fake) {
    a.sound = p.bag[1]?.id || p.bag[2]?.id || 'glock';
    a.burst = 0;
    a.ping = -1;
    return;
  }
  if (id === 'm9') a.until = state.now + 2.1;
  const burn = burns[state.burnIndex++ % burns.length];
  burn.visible = true;
  burn.position.copy(pos);
  burn.position.y += 0.015;
  for (let entry of a.plumes) {
    let q = pos.clone();
    q.x += Math.cos(entry.a) * entry.r * 3.4;
    q.z += Math.sin(entry.a) * entry.r * 3.4;
    entry.visible = clear(pos, q, false);
  }
  douse();
  if (a.until > state.now) sound('fire', pos);
}
function douse() {
  for (let f of fires)
    if (f.until > state.now && clouds.some((c) => inZone(c.pos, f.pos, Math.max(1.7, c.radius) + f.radius))) {
      f.until = -1;
      sound('hiss', f.pos);
    }
}
function settleLoot(dt) {
  for (let a of loot) {
    if (!a.active || a.sleep) continue;
    let o = a.o,
      v = a.v;
    v.y -= dt * 15;
    let len = v.length(),
      dir = v.clone().divideScalar(len || 1),
      hit = trace(o.position, dir, len * dt + 0.075);
    if (hit.t < len * dt + 0.074) {
      o.position.copy(hit.pos).addScaledVector(hit.n, 0.078);
      v.reflect(hit.n).multiplyScalar(0.35);
      if (hit.n.y > 0.6 && len < 2.5) {
        a.sleep = true;
        o.rotation.x = 0;
        v.set(0, 0, 0);
      }
    } else o.position.addScaledVector(v, dt);
    o.rotation.y += dt * len * 0.6;
  }
}
function updateTools(dt) {
  settleLoot(dt);
  if (clouds.length) douse();
  for (let f of fires) {
    if (f.until <= state.now) continue;
    f.radius = f.id === 'm9' ? 1.3 : 0.76 + 2.64 * clamp((state.now - f.born) * 0.86, 0, 1);
    if (f.next > state.now) continue;
    f.next = state.now + 0.24;
    for (let u of state.players)
      if (
        u.hp &&
        (u === f.owner || u.side !== f.owner.side) &&
        inZone(u, f.pos, f.radius) &&
        clear(f.pos, point(u, 0.43), false)
      )
        damage(u, f.owner, 9, f.id, false);
  }
  for (let a of decoys)
    if (state.now < a.until && state.now >= a.next) {
      sound(a.sound, a.pos);
      alertBots(a.owner.side, a.pos);
      a.ping = state.now;
      a.next = state.now + (++a.burst % 4 ? guns[a.sound].gap : rnd(1, 1.8));
    }
}
function drawTools() {
  for (let a of arcs) a.o.visible = a.until > state.now;
  state.flames.count = 0;
  let glow = 0;
  for (let f of fires) {
    if (f.until <= state.now) continue;
    if (glow < 2) {
      const lamp = state.lights[glow++];
      lamp.position.copy(f.pos);
      lamp.position.y += 0.63;
      lamp.intensity = 15 + 3 * Math.sin(state.now * 13);
    }
    for (let { r, a, visible } of f.plumes) {
      if (!visible) continue;
      let x = f.pos.x + Math.cos(a) * r * f.radius,
        z = f.pos.z + Math.sin(a) * r * f.radius,
        h = (1.05 + 0.43 * Math.sin(a * 12 + state.now * 12)) * clamp((f.until - state.now) * 2, 0, 1);
      temp.position.set(x, Math.max(f.pos.y - 0.07, floorAt(x, z)) + h * 0.37, z);
      temp.rotation.set(0, state.camera.rotation.y, 0.21 * Math.sin(a + state.now * 3));
      temp.scale.set(0.94, h * 1.41, 1);
      temp.updateMatrix();
      state.flames.setMatrixAt(state.flames.count++, temp.matrix);
    }
  }
  state.flames.visible = !!state.flames.count;
  if (state.flames.visible) state.flames.instanceMatrix.needsUpdate = true;
}

// Volume analítico no perfil Leve. O comprimento do raio dentro da
// esfera controla a opacidade, sem exigir a leitura de cor da tela inteira.
function lowFog() {
  const c = canvas(128),
    p = c.getContext('2d'),
    data = p.createImageData(128, 128);
  for (let i = 0; i < data.data.length; i += 4) {
    const n = pr() * 255;
    data.data.set([n, n, n, 255], i);
  }
  p.putImageData(data, 0, 0);
  const noise = new T.CanvasTexture(c);
  noise.wrapS = noise.wrapT = T.RepeatWrapping;
  const tex = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.FrontSide,
    uniforms: { gap: { value: new T.Vector4() }, grain: { value: noise }, life: { value: 0 } },
    vertexShader: `varying vec3 local,center; varying float radius;
    void main(){
     vec4 x=modelMatrix*vec4(position,1.);
     center=modelMatrix[3].xyz;
     radius=length(modelMatrix[0].xyz);
     local=x.xyz-center;
     gl_Position=projectionMatrix*viewMatrix*x;
    }`,
    fragmentShader: `varying vec3 local,center; varying float radius;
   uniform vec4 gap;uniform sampler2D grain;uniform float life;
   void main(){
    vec3 delta=center-cameraPosition;

    vec3 d=normalize(delta+local);
    #ifdef FLIP_SIDED
     gl_FragDepth=0.0;
    #endif
    float h=dot(delta,d);
    float reach=sqrt(max(.0,radius*radius-dot(delta,delta)+h*h));
    float path=max(0.,h+reach)-max(0.,h-reach);
    vec3 pos=(local+d*path*.24)*.029;
    vec2 uv=pos.xy+pos.z*vec2(.45,.72)-vec2(life*.002,life*.006);
    float v=.5*texture2D(grain,uv*.47).x+.3*texture2D(grain,uv*1.6).x+.2*texture2D(grain,uv*3.1).x;
    float alpha=1.-exp(-max(0.,path+.55*(v-.74))*(.93+.88*v));
    if(gap.w>0.)alpha*=smoothstep(gap.w*.7,gap.w,distance(cameraPosition+d*h,gap.xyz));
    gl_FragColor=vec4(vec3(.50,.485,.46)+.235*v+.031*local.y,alpha);
   }`,
  });
  tex.forceSinglePass = true;
  const sphere = new T.SphereGeometry(1, 20, 13);
  for (const a of fluidPool) {
    let layer = tex.clone();
    layer.uniforms.grain.value = noise;
    a.volume = new T.Mesh(sphere, layer);
    a.volume.visible = false;
    a.volume.renderOrder = 10;
    state.scene.add(a.volume);
  }
}
function fogVisibility(peripheral = false) {
  for (let c of fluidPool) {
    const o = c.volume;
    o.visible = (state.lightMode || peripheral) && clouds.includes(c) && c.radius > 0.02;
    if (!o.visible) continue;
    const face =
      c.pos.distanceToSquared(state.camera.position) < (c.radius + 0.1) ** 2 ? T.BackSide : T.FrontSide;
    if (o.material.side !== face) {
      o.material.side = face;
      o.material.needsUpdate = true;
    }
    o.material.uniforms.gap.value.set(c.hole.x, c.hole.y, c.hole.z, holeRadius(c));
    o.position.copy(c.pos);
    o.material.uniforms.life.value = state.now;
    o.scale.setScalar(c.radius);
  }
}
function holeRadius(c) {
  return c.power * clamp((c.until - state.now) / (c.power > 1 ? 1.86 : 0.51), 0, 1);
}
function plumeGap(c, from, dir, distance) {
  const r = holeRadius(c);
  return r > 0 && from.clone().addScaledVector(dir, distance).distanceToSquared(c.hole) < r * r * 0.56;
}
function openSmoke(from, dir, t) {
  for (let c of clouds) {
    const f = c.pos.clone().sub(from),
      d = f.dot(dir);
    if (d < 0 || d > t || holeRadius(c) > 0.68 || f.addScaledVector(dir, -d).length() > c.radius) continue;
    c.hole.copy(from).addScaledVector(dir, d);
    c.power = 0.49;
    c.until = state.now + 0.51;
  }
}
const helmets = [],
  burns = [];

function prepDebris() {
  const m = new T.MeshBasicMaterial({
    map: gradientTex([
      [0, '#171211df'],
      [0.5, '#25160c98'],
      [1, '#20110800'],
    ]),
    transparent: true,
    depthWrite: false,
  });
  for (let i = 0; i < 12; i++) {
    const o = helmetPart(state.scene, i % 2);
    o.visible = false;
    helmets.push({ o, v: V(), ttl: 0 });
    const q = mesh(state.scene, new T.PlaneGeometry(4, 4), m, 0, 0, 0, -PI / 2);
    q.visible = q.castShadow = false;
    burns.push(q);
  }
}
function ejectHelmet(v, u) {
  const h = helmets.filter((d, i) => i % 2 === v.side).reduce((a, b) => (a.ttl < b.ttl ? a : b));
  h.o.position.copy(eye(v));
  h.o.visible = true;
  h.ttl = state.now + 3;
  h.v.copy(point(v).sub(point(u)).normalize().multiplyScalar(3));
  h.v.y = 3.5;
  sound('helmet', h.o.position);
  for (let i = 0; i < 9; i++)
    particle('speck', h.o.position, V(rnd(-2, 2), rnd(0.2, 3), rnd(-2, 2)), 0.45, 0xffd584, 0.055);
}
function stepDebris(dt) {
  for (let h of helmets)
    if (h.o.visible) {
      h.o.visible = state.now < h.ttl;
      h.v.y -= 14 * dt;
      h.o.position.addScaledVector(h.v, dt);
      const p = h.o.position,
        y = supportAt(p.x, p.z, p.y + 0.22) + 0.126;
      if (p.y <= y) {
        p.y = y;
        h.v.multiplyScalar(0.43);
        h.v.y *= -0.84;
      }
      h.o.rotation.z += dt * h.v.length() * 2;
    }
}
function flameJet(p, o, dir) {
  const hit = trace(o, dir, 13);
  for (let q of state.players)
    if (q.hp && q.side !== p.side) {
      const v = point(q, 1.13).sub(o),
        d = v.dot(dir);
      if (d > 0 && d < hit.t + 0.1 && v.addScaledVector(dir, -d).length() < 0.67 + d * 0.044)
        damage(q, p, 14, 'm9', false);
    }
  for (let i = 0; i < 28; i++)
    particle(
      'speck',
      o.clone().addScaledVector(dir, 0.67 + (hit.t * i) / 30),
      V(rnd(-0.56, 0.56), rnd(0.02, 1.14), rnd(-0.6, 0.6)),
      0.21,
      i % 3 ? 0xff6323 : 0xffd56e,
      0.11 + i * 0.009,
    );
  flare(hit.pos, 17);
  if (!(p.bag[1].ammo % 5)) {
    sound('fire', o);
    let ground = trace(hit.pos.clone().addScaledVector(dir, -0.13), V(0, -1, 0), 3);
    if (ground.b) placeTool(ground.pos.addScaledVector(ground.n, 0.07), p, 'm9');
  }
}

export {
  blast,
  blood,
  discharge,
  drawFx,
  dropActive,
  ejectHelmet,
  flameJet,
  flare,
  fogVisibility,
  grenade,
  holeRadius,
  impact,
  launchCanister,
  nearDrop,
  openSmoke,
  particle,
  pickUp,
  plumeGap,
  prepareFx,
  projectiles,
  resetTools,
  settleLoot,
  spot,
  toss,
};
