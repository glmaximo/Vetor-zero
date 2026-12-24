import { sound } from '../audio/SpatialAudio.js';
import { PI, V, clamp, dist, eye, keys, point, polar, rnd, state } from '../core/Context.js';
import {
  blood,
  discharge,
  flameJet,
  flare,
  grenade,
  impact,
  launchCanister,
  openSmoke,
  particle,
} from '../core/ObjectPool.js';
import { slab, trace } from '../core/Physics.js';
import { heardEvent } from '../entities/BotAI.js';
import { damage } from '../entities/Player.js';
import { breakPanel } from '../maps/TacticalMap.js';
import { alarm, carrying } from '../missions/MissionManager.js';
import { available, guns, hasRounds } from './WeaponCatalog.js';
function gun(id) {
  return { id, sil: id === 'usp', burst: false, ammo: guns[id].mag, reserve: guns[id].stock };
}
function equip(p, slot) {
  if (!p.bag[slot] || (slot === 4 && !p.bag[4].length)) return;
  if (p.slot === slot && slot === 4 && p.bag[4].length > 1) p.bag[4].push(p.bag[4].shift());
  p.slot = slot;
  p.id = slot === 4 ? p.bag[4][0] : p.bag[slot].id;
  p.pending = p.reload = p.chain = p.recoil = 0;
  p.swap =
    carrying(p) && !(slot === 2 || (guns[p.id].cat === 1 && !guns[p.id].heavy && guns[p.id].pellets === 1))
      ? 0.82
      : 0.32;
  if (p === state.me) {
    state.inspecting = state.zoom = 0;
    state.tap = state.mouseDown = false;
    sound('equip');
  }
}

function reload(p) {
  const a = p.bag[p.slot],
    g = guns[p.id];
  if (
    p.pending ||
    p.slot > 2 ||
    a.ammo >= g.mag ||
    a.reserve <= 0 ||
    p.reload ||
    p.swap ||
    p.action ||
    p.wait > 0.36
  )
    return;
  p.reload = g.reload;
  heardEvent(p, 11);
  if (p === state.me) state.inspecting = state.zoom = 0;
  sound('reload', p === state.me ? null : eye(p));
}
function cooldown(p, dt) {
  let before = p.wait;
  for (let k of ['swap', 'wait', 'blind']) p[k] = Math.max(0, p[k] - dt);
  if (!p.wait && p.pending > 0) shot(p, null, true);
  const bolt = guns[p.id].gap - 0.23;
  if ((guns[p.id].bolt || p.id === 'nova') && before > bolt && p.wait <= bolt)
    sound('bolt', p === state.me ? null : eye(p));
  if (p.reload > 0) {
    p.reload = Math.max(0, p.reload - dt);
    if (!p.reload) {
      const a = p.bag[p.slot],
        n = Math.min(a.reserve, guns[p.id].mag - a.ammo);
      a.ammo += n;
      a.reserve -= n;
    }
  }
  p.reach = Math.max(0, p.reach - dt);
  p.recoil *= Math.exp(-dt * 14);
  if (!p.wait && state.now > (p.relax || 0)) {
    p.chain = Math.max(0, p.chain - dt * 12);
    p.recoilX *= Math.exp(-dt * 7);
    p.recoilY *= Math.exp(-dt * 7);
  }
}

// Tiros instantâneos. Só atravessam madeira ou uma borda fina, uma vez.
const hitBox = {};
function exitDepth(o, d, b) {
  const exit = (x, v, a, c) => (Math.abs(v) < 1e-7 ? Infinity : ((v > 0 ? c : a) - x) / v);
  return Math.min(exit(o.x, d.x, b.x0, b.x1), exit(o.y, d.y, b.base, b.top), exit(o.z, d.z, b.z0, b.z1));
}
function castBullet(p, g, o, dir, start, show) {
  const knife = g.id === 'knife',
    zeus = g.id === 'zeus',
    limit = knife ? 2.14 : zeus ? 4.5 : 280;
  let hit = trace(o, dir, limit),
    t = limit,
    victim = null,
    region = 0,
    mult = 1,
    wall = false;
  for (const u of state.players) {
    if (!u.hp || u.side === p.side) continue;
    const h = 1.48 - u.duck * 0.51,
      l = 0.864 - u.duck * 0.35,
      b = hitBox;
    for (let i = 0; i < 5; i++) {
      const arm = i >= 3,
        k = i === 3 ? -1 : 1;
      const q = arm ? 0.079 : i === 0 ? 0.16 : i === 1 ? 0.222 : 0.19;
      let x = u.x + (arm ? 0.284 * k * Math.cos(u.yaw) : 0),
        z = u.z - (arm ? 0.284 * k * Math.sin(u.yaw) : 0);
      const lean = (u.lean || 0) * (i === 0 ? 1 : i === 2 ? 0 : 0.55);
      x += Math.cos(u.yaw) * lean;
      z -= Math.sin(u.yaw) * lean;
      b.x0 = x - q;
      b.x1 = x + q;
      b.z0 = z - q;
      b.z1 = z + q;
      b.base = u.y + (arm ? h - 0.46 : i === 0 ? h : i === 1 ? l : 0);
      b.top = u.y + (arm ? h - 0.03 : i === 0 ? h + 0.354 : i === 1 ? h : l);
      let r = slab(o, dir, b, t);
      if (r < t) {
        t = r;
        victim = u;
        region = i;
      }
    }
  }
  if (hit.t < t && hit.b?.breakable) breakPanel(hit.b, g.dmg, hit);
  if (hit.t < t && hit.b?.x0 != null && g.penetration) {
    let exit = exitDepth(o, dir, hit.b),
      thick = exit - hit.t,
      wood = hit.b.material === 'wood';
    if (
      hit.b.material !== 'metal' &&
      exit < t &&
      (hit.b.broken || thick < g.penetration * (wood ? 1 : 0.083))
    ) {
      impact(hit);
      wall = true;
      mult = hit.b.material === 'glass' ? 0.92 : wood ? 0.73 - (0.23 * thick) / g.penetration : 0.41;
      exit += 0.002;
      hit = trace(o.clone().addScaledVector(dir, exit), dir, limit - exit);
      hit.t += exit;
    }
  }
  if (show && state.missionId === 3 && p.side && state.me.hp && state.me.speed > 3.4) {
    const w = eye(state.me).sub(o),
      k = clamp(w.dot(dir), 0, Math.min(t, hit.t));
    if (w.addScaledVector(dir, -k).length() < 2.8)
      state.me.suppression = Math.min(1, state.me.suppression + 0.48);
  }
  if (victim && t < hit.t) {
    if (p === state.me && g.slot <= 2 && g.id !== 'm9') {
      state.assessment.hits++;
      if (region === 0 && victim.hp > 0) state.assessment.heads++;
    }
    let head = region === 0 && !knife && !zeus;
    const falloff = g.pellets > 1 ? Math.max(0.25, 1 - t * 0.027) : 1;
    damage(
      victim,
      p,
      g.dmg * mult * falloff * (knife || zeus ? 1 : head ? 4 : region === 1 ? 1 : region >= 3 ? 0.85 : 0.75),
      g.id,
      head,
      wall,
    );
    if (!zeus && hit.b && hit.t - t < 3.7 && show) blood(hit);
  } else {
    t = hit.t;
    if (
      p === state.me &&
      state.missionId === 4 &&
      !knife &&
      state.players.some((u) => u.hp && u.side && dist(u, hit.pos) < 5)
    )
      alarm(true);
    if (hit.b || hit.pos.y < 0.05) impact(hit);
  }
  if (!show || knife) return;
  openSmoke(o, dir, t);
  const end = o.clone().addScaledVector(dir, t);
  if (zeus) {
    discharge(start, end);
    return;
  }
  if (t > 0.96) {
    const v = end.clone().sub(start);
    particle('trace', start.clone().lerp(end, 0.5), v.clone().normalize(), 0.07, 0xffcd74, v.length());
  }
}
function shot(p, botDir = null, burstRound = false) {
  let id = p.id,
    g = guns[id],
    a = p.bag[p.slot],
    bot = p !== state.me;
  if (p.shieldUp || p.reload || p.wait || p.swap || p.action || !p.hp) return;
  if (!bot) {
    state.inspecting = 0;
    state.lastShot = state.now;
  }
  if (p.slot === 4) {
    grenade(p);
    return;
  }
  if (hasRounds(g) && a.ammo <= 0) {
    p.pending = 0;
    sound('dry', bot ? eye(p) : null);
    p.wait = 0.21;
    reload(p);
    return;
  }
  if (hasRounds(g)) a.ammo--;
  if (!bot && g.slot <= 2 && id !== 'm9') state.assessment.shots += g.pellets;
  if (a.burst && g.burst) p.pending = burstRound ? Math.max(0, p.pending - 1) : Math.min(2, a.ammo);
  const knife = id === 'knife',
    quiet = g.silent || a.sil,
    o = eye(p),
    aim = botDir || polar(p.yaw + p.recoilX + breath(p, 0), p.pitch + p.recoilY + breath(p, 1));
  if (!knife && !quiet) heardEvent(p, id === 'awp' ? 175 : 84);
  if (!bot && state.missionId === 4 && !quiet && !knife) alarm(true);
  if (id === 'law') {
    launchCanister(p, id, aim);
    p.wait = 0.72;
    p.bag[7] = null;
    equip(p, available(p));
    sound('boom', o);
    return;
  }
  if (id === 'm9') {
    flameJet(p, o, aim);
    p.wait = g.gap;
    return;
  }
  let jitter =
    g.spread *
      (p.chain < 1 && p.speed < 0.6 && g.pellets === 1 ? 0.47 : 1 + p.chain * 0.049) *
      (1 - p.duck * 0.48) +
    g.move * (Math.max(0, p.speed - 0.48) / 4.52) ** 2 +
    (p.ground ? 0 : 0.072);
  if (state.missionId === 5) jitter += 0.038 * Math.max(0, p.speed - 0.41);
  if (!bot) jitter += p.suppression * 0.009;
  if (g.optic === 6 && !state.zoom && !bot) jitter += 0.055;
  if (g.optic === 1.5 && state.zoom && !bot) jitter *= 0.66;
  if (id === 'dual') p.leftShot = !p.leftShot;
  const right = V(Math.cos(p.yaw), 0, -Math.sin(p.yaw)).multiplyScalar(p.leftShot ? -1 : 1),
    start = o
      .clone()
      .addScaledVector(aim, bot ? 0.76 : 0.63)
      .addScaledVector(right, 0.13);
  start.y -= 0.167;
  for (let i = 0; i < g.pellets; i++) {
    let d = aim
      .clone()
      .add(V(rnd(-jitter, jitter), rnd(-jitter, jitter), rnd(-jitter, jitter)))
      .normalize();
    castBullet(p, g, o, d, start, !i);
  }
  sound(id, bot ? o : null, quiet);
  p.wait = p.pending ? 0.062 : a.burst ? 0.31 : g.gap;
  p.recoil = knife ? 0.18 : g.bolt ? 1.12 : clamp(g.kick * 41, 0.35, 1.1);
  if (knife) return;
  if (id === 'zeus') {
    p.bag[5] = null;
    equip(p, available(p));
    return;
  }
  if (!quiet) {
    flare(start, 4.9);
    if (!bot) state.lights[3].intensity = 1.8;
  }
  let shell = o.clone().addScaledVector(right, 0.18).addScaledVector(aim, 0.57);
  shell.y -= 0.13;
  let sv = right.multiplyScalar(rnd(1.15, 2.4));
  sv.y = rnd(1.2, 2.13);
  particle('shell', shell, sv, 2.4);
  if (!bot) {
    p.relax = state.now + g.gap + 0.055;
    const i = Math.min(29, Math.floor(p.chain)),
      pattern = sprayPattern(id);
    let gain = g.kick * (1 - p.duck * 0.29);
    p.recoilX = gain * pattern[i][0];
    p.recoilY = gain * pattern[i][1];
    p.chain = Math.min(30, i + 1);
  }
}
function breath(p, axis) {
  if (
    !state.zoom ||
    p !== state.me ||
    guns[p.id].optic !== 6 ||
    keys.has('ShiftLeft') ||
    keys.has('ShiftRight')
  )
    return 0;
  return Math.sin(state.now * (axis ? 2.03 : 1.42)) * (axis ? 0.0016 : 0.0011);
}
function alertBots(team, where) {
  heardEvent({ side: team }, 47, point(where));
}
const sprayTable = new Map();
function sprayPattern(id) {
  if (!sprayTable.has(id)) {
    const bias = ([...id].reduce((a, b) => a + b.charCodeAt(0), 0) % 7) * 0.03;
    sprayTable.set(
      id,
      Array.from({ length: 30 }, (_, j) => [
        j < 7 ? 0.12 * Math.sin(j * 1.58 + bias) : -(2.42 + bias) * Math.sin(((j - 6) * PI) / 8),
        j < 7 ? (j + 1) * (0.86 + bias) : 6.15 + bias * 5 + 0.18 * Math.sin(j * 0.67),
      ]),
    );
  }
  return sprayTable.get(id);
}
export { alertBots, breath, cooldown, equip, gun, reload, shot };
