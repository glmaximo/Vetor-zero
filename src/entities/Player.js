import { followView, sound } from '../audio/SpatialAudio.js';
import { killReward } from '../config/economy.js';
import {
  PI,
  angle,
  clamp,
  colors,
  dist,
  eye,
  keys,
  lerp,
  note,
  point,
  polar,
  rnd,
  state,
} from '../core/Context.js';
import { drawFx, toss } from '../core/ObjectPool.js';
import { accelerate, gravity, move, surface } from '../core/Physics.js';
import { coverPoint } from './BotAI.js';
import { interact } from '../missions/MissionManager.js';
import { paintHud } from '../ui/HUDManager.js';
import { viewModels } from '../weapons/Viewmodel.js';
import { guns, zoomRatio } from '../weapons/WeaponCatalog.js';
import { cooldown, shot } from '../weapons/WeaponSystem.js';
function damage(v, u, n, id, head, wall = false) {
  if (!v.hp || v.safeUntil > state.now) return;
  if (v.vip) n *= 0.68;
  if (
    v.shieldUp &&
    v.shield &&
    u !== v &&
    guns[id]?.slot <= 2 &&
    polar(v.yaw).dot(point(u).sub(point(v)).normalize()) > 0.36
  ) {
    sound('metal', eye(v));
    return;
  }
  const protectedHit =
    v.armor && (!head || v.helmet) && !['knife', 'c4', 'inc', 'molotov', 'zeus'].includes(id);
  const hit = Math.ceil(n * (protectedHit ? guns[id]?.armor || 0.84 : 1));
  if (protectedHit) v.armor = Math.max(0, v.armor - Math.ceil(n * 0.26));
  if (u !== v && u.side !== v.side && id !== 'c4') {
    const effective = Math.min(v.hp, hit);
    u.totalDmg += effective;
    v.assistMap.set(u, (v.assistMap.get(u) || 0) + effective);
  }
  v.hp = Math.max(0, v.hp - hit);
  if (u === state.me && u !== v) {
    state.hitFade = 0.21;
    state.hitHead = head;
    sound(head ? 'dink' : 'hit');
  }
  if (v === state.me) {
    state.damageFade = 0.52;
    state.hurtYaw = v.yaw;
    state.hurtDir = Math.atan2(u.x - v.x, -(u.z - v.z)) + v.yaw;
    sound('hit');
  } else if (v.hp && u !== v) {
    v.heard = point(u);
    v.attention = state.now + 3;
    v.think = 0;
    if (state.now > v.coverTime + 1.1 && !v.action) {
      v.cover = coverPoint(v, u);
      v.coverTime = state.now + rnd(0.75, 1.56);
      v.routeTime = 0;
    }
  }
  if (v.hp > 0) return;
  v.deadAt = state.now;
  v.fallDir = angle(v.yaw, Math.atan2(v.x - u.x, v.z - u.z));
  v.respawn = state.now + 4;
  v.shieldUp = false;
  if (u !== v && u.side !== v.side) {
    state.objectiveState.kills[u.side]++;
    for (let buddy of state.players)
      if (buddy !== state.me && buddy.side === v.side && buddy.hp && dist(buddy, v) < 14) {
        buddy.heard = point(u);
        buddy.attention = state.now + 3;
        buddy.think = 0;
        buddy.lastTrade = state.now;
        buddy.routeTime = 0;
      }
  }
  v.deaths++;
  v.action = 0;
  if (v.bag[1] || v.bag[2]) toss(v, v.bag[1] || v.bag[2], true);
  if (u !== v && id !== 'c4') {
    for (let [helper, dmg] of v.assistMap) if (helper !== u && dmg >= 20) helper.assists++;
    u.kills++;
    u.roundKills++;
    u.money = Math.min(16000, u.money + killReward(id));
  }
  if (v === state.bomb.owner && !state.bomb.planted) {
    state.bomb.owner = null;
    state.bomb.pos = point(v, 0.03);
    note('C4 no chão', 2);
  }
  if (v === state.bomb.defuser) state.bomb.defuser = null;
  state.feed.unshift({
    from: id === 'c4' ? 'C4' : u.name,
    to: v.name,
    color: colors[u.side],
    id,
    wall,
    head,
    noScope: u === state.me && guns[id]?.bolt && !state.zoom,
    until: state.now + 5,
  });
  state.feed.length = Math.min(5, state.feed.length);
  if (v === state.me) {
    state.inspecting = state.zoom = 0;
    state.watch = state.me.i;
    state.noticeTime = 0;
    state.tap = state.mouseDown = false;
  }
}

function steps(p, dt, silent) {
  if (!p.ground) return;
  p.step += dt * p.speed * 2.16;
  if (p.step >= p.nextFoot) {
    p.nextFoot = p.step + PI;
    if (!silent && p.speed > 1.28) sound(surface(p), p === state.me ? null : point(p));
  }
}
function playerStep(dt) {
  const p = state.me;
  cooldown(p, dt);
  const key = (k) => Number(keys.has(k)),
    slow = key('ShiftLeft') || key('ShiftRight'),
    duck = key('ControlLeft') || key('ControlRight');
  p.duck = lerp(p.duck, duck, 1 - Math.exp(-dt * 16));
  const x = key('KeyD') - key('KeyA'),
    z = key('KeyS') - key('KeyW'),
    mag = Math.hypot(x, z) || 1,
    speed =
      5.46 *
      (p.shieldUp ? 0.58 : 1) *
      guns[p.id].speed *
      (duck ? 0.39 : slow ? 0.49 : 1) *
      (state.zoom ? 0.56 : 1);
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw);
  accelerate(p, ((x * c + z * s) * speed) / mag, ((z * c - x * s) * speed) / mag, dt);
  if (key('Space') && p.ground && !p.action) {
    p.vy = 6.51;
    p.ground = false;
    keys.delete('Space');
  }
  const a = p.x,
    b = p.z;
  move(p, p.vx * dt, p.vz * dt);
  gravity(p, dt);
  p.speed = Math.hypot(p.x - a, p.z - b) / dt;
  steps(p, dt, slow || duck);
  interact(p, key('KeyE'), dt);
  if (state.tap || ((state.mouseDown || keys.has('KeyH')) && guns[p.id].auto)) {
    shot(p);
    state.tap = false;
  }
}

function current() {
  if (state.me.hp > 0 || state.now - state.me.deadAt < 0.75) return state.me;
  return state.players[state.watch]?.hp
    ? state.players[state.watch]
    : state.players.find((p) => p.side === state.me.side && p.hp > 0) || state.me;
}
function render(dt) {
  const p = current();
  if (!state.me.hp) state.watch = p.i;
  const dead = !p.hp,
    lower = dead ? clamp((state.now - p.deadAt) * 1.6, 0, 1) : 0;
  const oldY = state.camera.position.y;
  state.camera.position.copy(eye(p));
  state.camera.position.y += Math.cos(p.step * 2) * p.speed * 0.0026 - lower * 0.94;
  if (dt > 0 && Math.abs(oldY - state.camera.position.y) < 0.23)
    state.camera.position.y = lerp(oldY, state.camera.position.y, 1 - Math.exp(-dt * 41));
  state.camera.rotation.set(clamp(p.pitch + p.recoilY, -1.53, 1.53), p.yaw + p.recoilX, lower * 0.64);
  if (state.screenShake > 0.0001) {
    state.camera.rotation.x += rnd(-state.screenShake, state.screenShake);
    state.camera.rotation.z += rnd(-state.screenShake, state.screenShake);
  }
  const fov = state.zoom ? (360 / PI) * Math.atan(Math.tan((73 * PI) / 360) / zoomRatio()) : 73;
  if (state.camera.fov !== fov) {
    state.camera.fov = fov;
    state.camera.updateProjectionMatrix();
  }
  followView();
  viewModels(p, dt);
  drawFx(dt);
  state.post.draw(!dead && !state.zoom);
  paintHud(p, dt);
}

export { damage, playerStep, render, steps };
