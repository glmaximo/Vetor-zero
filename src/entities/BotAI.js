import { sound } from '../audio/SpatialAudio.js';
import { skills } from '../config/settings.js';
import { V, angle, clamp, dist, eye, lerp, point, polar, rnd, sites, state } from '../core/Context.js';
import { launchCanister, spot } from '../core/ObjectPool.js';
import { accelerate, clear, floorAt, gravity, localBoxes, move, trace } from '../core/Physics.js';
import { steps } from './Player.js';
import { callout, nearDoor, toggleDoor } from '../maps/TacticalMap.js';
import { canAct, carrying, interact, permitted } from '../missions/MissionManager.js';
import { durationFor, guns, sideAllowed } from '../weapons/WeaponCatalog.js';
import { cooldown, equip, gun, reload, shot } from '../weapons/WeaponSystem.js';
// Dois planos de navegação em grade. As escadas conectam as cotas dos pisos.
const N = 163,
  layer = N * 223,
  nodes = new Array(2 * layer),
  dirs = [1, N, N - 1, N + 1];
function nodeId(x, z) {
  return (Math.round(z) + 111) * N + Math.round(x) + 81;
}
function initNav() {
  nodes.fill(null);
  for (let z = -109; z <= 109; z++)
    for (let x = -79; x <= 79; x++) {
      const list = localBoxes(x, z);
      const put = (y, id) => {
        for (const b of list)
          if (
            !b.broken &&
            !b.door &&
            b.top > y + 0.15 &&
            b.base < y + 1.82 &&
            x > b.x0 - 0.43 &&
            x < b.x1 + 0.43 &&
            z > b.z0 - 0.43 &&
            z < b.z1 + 0.43
          )
            return;
        nodes[id] = { id, x, z, y, links: [] };
      };
      let i = nodeId(x, z);
      put(floorAt(x, z), i);
      for (let b of list)
        if (b.deck && x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 && b.top - floorAt(x, z) > 0.1)
          put(b.top, i + layer);
    }
  for (const n of nodes)
    if (n)
      for (let d of dirs)
        for (let l of [0, layer]) {
          const q = nodes[(n.id % layer) + d + l];
          if (!q || Math.abs(n.y - q.y) > 0.64) continue;
          if (d > N - 2 && d !== N) {
            const flat = (a) => [nodes[a], nodes[a + layer]].some((u) => u && Math.abs(u.y - n.y) < 0.65);
            if (!flat((n.id % layer) + N) || !flat((n.id % layer) + d - N)) continue;
          }
          n.links.push(q.id);
          q.links.push(n.id);
        }
}
function nearest(p) {
  let id = nodeId(p.x, p.z),
    best = Infinity,
    r;
  for (let d = 0; d <= 12 && best > (d - 0.6) ** 2; d++)
    for (let i = -d; i <= d; i++)
      for (let j = -d; j <= d; j++) {
        if (d && Math.abs(i) !== d && Math.abs(j) !== d) continue;
        for (let l of [0, layer]) {
          let k = nodes[id + l + i + j * N];
          if (!k) continue;
          let v = (p.x - k.x) ** 2 + (p.z - k.z) ** 2 + 2 * ((p.y || 0) - k.y) ** 2;
          if (v < best) {
            best = v;
            r = k;
          }
        }
      }
  return r || nodes[nodeId(0, 0)];
}
// A* com fila binária, custos e predecessores reusados. Sem busca global a cada quadro.
const searchCost = new Float32Array(nodes.length),
  parents = new Uint32Array(nodes.length),
  visited = new Uint32Array(nodes.length),
  heap = [];

function route(p, goal) {
  const start = nearest(p),
    target = nearest(goal),
    path = [];
  state.generation++;
  heap.length = 0;
  function push(n, cost, prev) {
    const rank = cost + 1.09 * dist(n, target) + 0.8 * Math.abs(n.y - target.y);
    searchCost[n.id] = cost;
    parents[n.id] = prev;
    visited[n.id] = state.generation;
    let k = heap.length;
    while (k && heap[(k - 1) >> 1].rank > rank) {
      heap[k] = heap[(k - 1) >> 1];
      k = (k - 1) >> 1;
    }
    heap[k] = { n, rank };
  }
  push(start, 0, start.id);
  while (heap.length) {
    let n = heap[0].n,
      last = heap.pop(),
      j = 0;
    if (n === target) {
      let i = n.id;
      while (i !== start.id) {
        path.push(nodes[i]);
        i = parents[i];
      }
      return path.reverse();
    }
    if (heap.length) {
      while (j * 2 + 1 < heap.length) {
        let a = j * 2 + 1;
        if (a + 1 < heap.length && heap[a + 1].rank < heap[a].rank) a++;
        if (heap[a].rank >= last.rank) break;
        heap[j] = heap[a];
        j = a;
      }
      heap[j] = last;
    }
    for (let id of n.links) {
      let q = nodes[id],
        cost = searchCost[n.id] + (q.x === n.x || q.z === n.z ? 1 : 1.414);
      if (visited[id] !== state.generation || searchCost[id] > cost + 0.001) push(q, cost, n.id);
    }
  }
  return [];
}
function coverPoint(p, u) {
  const e = eye(u),
    near = nearest(p).id;
  let best = Infinity,
    q;
  for (let i = -6; i <= 6; i++)
    for (let j = -6; j <= 6; j++) {
      let k = nodes[near + i + N * j];
      if (!k || Math.abs(k.y - p.y) > 1 || dist(k, p) < 1.3) continue;
      let score = dist(k, p) + Math.abs((k.x - p.x) * Math.sin(p.yaw) + (k.z - p.z) * Math.cos(p.yaw)) * 0.65;
      if (score < best && !clear(e, point(k, 1), false)) {
        best = score;
        q = k;
      }
    }
  return (
    q ||
    nearest(V(p.x + Math.cos(p.yaw) * (p.i % 2 ? 3 : -3), p.y, p.z - Math.sin(p.yaw) * (p.i % 2 ? 3 : -3)))
  );
}
function announce(text, ttl = 3) {
  const r = state.objectiveState;
  if (!r) return;
  r.comms = text;
  r.until = state.now + ttl;
}
function heardEvent(source, range, pos = point(source)) {
  for (const u of state.players) {
    if (
      u === state.me ||
      !u.hp ||
      u.side === source.side ||
      u.target ||
      dist(u, pos) > range ||
      u.blind > 0.5
    )
      continue;
    const d = dist(u, pos);
    if (d > range * 0.62 && !clear(eye(u), point(pos, 1), false)) continue;
    const drift = 0.035 * d;
    u.heard = point(pos).add(V(rnd(-drift, drift), 0, rnd(-drift, drift)));
    u.attention = state.now + 2.55;
    if (state.now > u.lastNoise) {
      u.lastNoise = state.now + 0.84;
      u.routeTime = 0;
    }
  }
}
function botGoal(p) {
  const R = state.objectiveState,
    i = p.i % state.squad,
    t = p.side,
    flank = i % 2 ? 1 : -1;
  p.mode = 'avanço';
  if (p.peek && p.peekUntil > state.now) return p.peek;
  if (p.vip) return R.exit;
  if (state.missionId === 9 && t) {
    const v = R.vip;
    p.scanDir = V(v.x + flank * 6, v.y, v.z + (i < 2 ? -16 : 12));
    return V(v.x + flank * (i < 2 ? 1.15 : 2.3), v.y, v.z + (i < 2 ? -3 : 3));
  }
  if (state.missionId === 5) {
    if (!p.target && state.now > p.shifting) {
      p.shifting = state.now + rnd(1.6, 3.7);
      p.anchor.x = [-3, 0, 3][Math.floor(Math.random() * 3)];
      p.routeTime = 0;
    }
    p.scanDir = V(0, 7, -p.anchor.z);
    return p.anchor;
  }
  if (state.missionId === 3 && t) return p.anchor;
  if (state.bomb.planted) {
    if (!t) {
      if (state.missionId === 2 && state.me.hp && state.bomb.left > 12) {
        p.scanDir = state.bomb.pos;
        return [V(36, 4, -71), V(30, 4, -76), V(40, 4, -73), V(46, 0, -76), V(38, 4, -68)][i];
      }
      if (!state.bomb.defuser || state.bomb.defuser === p) return state.bomb.pos;
      return V(state.bomb.pos.x + flank * 2, state.bomb.pos.y, state.bomb.pos.z + 2);
    }
    if (state.missionId === 2) return p.anchor;
    p.scanDir = V(state.bomb.pos.x, 0, -69);
    return V(state.bomb.pos.x + flank * (i + 1), state.bomb.pos.y, state.bomb.pos.z - 3 + i);
  }
  if (t && !state.bomb.owner && state.bomb.pos) return state.bomb.pos;
  if (
    !p.sniper &&
    p.attention > state.now &&
    p.heard &&
    p !== state.bomb.owner &&
    (state.level >= 2 || state.now - p.lastTrade < 2)
  ) {
    p.mode = 'interceptação';
    return V(p.heard.x + (i % 2 && dist(p, p.heard) > 7 ? flank * 5 : 0), p.heard.y, p.heard.z);
  }
  switch (state.missionId) {
    case 3:
      return V(-18 + flank * (i + 1), 0, -10);
    case 4:
      if (t)
        return V(
          p.anchor.x + flank * 6 * Math.sin(state.elapsed * 0.18 + i),
          0,
          p.anchor.z + 5 * Math.cos(state.elapsed * 0.18),
        );
      return dist(p, state.me) > 8 ? V(state.me.x + flank * 2, state.me.y, state.me.z + 2) : point(p);
    case 6:
      if (t) {
        if (p.intercept) return p.intercept;
        p.scanDir = V(p.anchor.x, 0, -68);
        return p.anchor;
      }
      return V(state.me.x + flank * (i + 1), state.me.y, state.me.z + (carrying(state.me) ? -2 : 3));
    case 7:
      if (t) return p.sniper && state.elapsed < 27 ? p.anchor : sites[1];
      p.scanDir = V(i % 2 ? 36 : 46, 4, i % 2 ? -70 : -86);
      return p.anchor;
    case 9:
      return V(flank * (i * 4 + 1), 0, state.elapsed < 12 ? -31 : state.elapsed < 45 ? -19 : 4);
    case 10: {
      if (t !== state.side && i >= 4 && state.elapsed > 15) {
        const fav = R.history.indexOf(Math.max(...R.history));
        p.scanDir = V((fav - 1) * 27, 0, state.side ? 100 : -100);
        return V((fav - 1) * 24 + flank * 4, 0, R.zone.z + (state.side ? 1 : -1) * 13);
      }
      return V(R.zone.x + flank * (i % 4), R.zone.y, R.zone.z + Math.floor(i / 2));
    }
  }
  if (!t) {
    const site = sites[i % 2],
      other = i > 1;
    p.scanDir = V(site.x + (other ? 10 : 0), site.y, other ? -86 : -68);
    if (state.elapsed > 70 && i === 4) return V(8, 0, -37);
    return V(site.x + (other ? 5 : -2.5), site.y, other ? -89 : -83);
  }
  const center = sites[p.choice];
  if (state.missionId === 1) {
    if (i === 4 && p !== state.bomb.owner && state.elapsed < 51) {
      p.scanDir = V(center.x, 0, 11);
      return V(center.x, 0, -36);
    }
    if (!R.exec || state.now < R.exec) return V(center.x + [-2, 0, 2, 4, 6][i], 0, -54);
    if (i === 3 && p !== state.bomb.owner && state.now < R.exec + 6) return V(center.x + 8, 0, -61);
  }
  return p === state.bomb.owner ? center : V(center.x + flank * (i + 1), center.y, center.z + 2);
}
function tacticalThrow(p, id, target, loft = 0) {
  const a = p.bag[4],
    j = a.indexOf(id);
  if (j < 0 || state.now < p.utility || p.action || p.swap || p.blind || p.reload) return false;
  const origin = eye(p),
    d = dist(p, target),
    pitch = clamp((d - 12) * 0.04 + (target.y - p.y) / Math.max(5, d) + loft, -0.84, 0.52);
  const aim = polar(Math.atan2(p.x - target.x, p.z - target.z), pitch);
  if (trace(origin, aim, 2).t < 1.48 || !launchCanister(p, id, aim)) return false;
  a.splice(j, 1);
  p.swap = 0.42;
  p.utility = state.now + 3.6;
  if (p.side === state.side && state.now > state.objectiveState.until)
    announce(p.name + '  /  ' + guns[id].name + ' em ' + callout(target));
  return true;
}
function utilityPlan(p) {
  if (!p.bag[4].length || p.utility > state.now || !p.ground || p.vip) return;
  const i = p.i % state.squad,
    site = state.bomb.pos || sites[p.choice],
    d = dist(p, site),
    r = state.objectiveState;
  if (
    state.missionId === 1 &&
    p.side &&
    i < 4 &&
    r.exec &&
    !p.execTool &&
    state.now < r.exec &&
    state.now >= r.exec - (i % 2 ? 2.7 : 1.9)
  ) {
    p.execTool = tacticalThrow(p, i % 2 ? 'smoke' : 'flash', site, i % 2 ? -0.3 : 0.1);
    return;
  }
  if (state.missionId === 9 && p.side && p.target && i === 3) {
    tacticalThrow(p, 'smoke', V(r.vip.x, r.vip.y, r.vip.z - 9), -0.48);
    return;
  }
  if (state.missionId === 7 && p.side && dist(p, sites[1]) < 27 && dist(p, sites[1]) > 6) {
    tacticalThrow(p, p.bag[4][0], sites[1], state.round === 5 ? 0.08 : -0.3);
    return;
  }
  if (state.level < 2) return;
  if (
    !p.target &&
    d > 3 &&
    d < 14 &&
    ((state.bomb.planted && !p.side) || p === state.bomb.owner) &&
    tacticalThrow(p, 'smoke', site, -0.29)
  )
    return;
  if (
    !p.target &&
    p.mark &&
    state.now - p.seen > 0.45 &&
    state.now - p.seen < 3 &&
    dist(p, p.mark) > 5 &&
    dist(p, p.mark) < 20
  ) {
    if (!tacticalThrow(p, p.side ? 'molotov' : 'inc', p.mark, -0.21)) tacticalThrow(p, 'he', p.mark, -0.16);
    return;
  }
  if (!p.target && p.heard && p.attention > state.now && dist(p, p.heard) > 7 && dist(p, p.heard) < 17)
    tacticalThrow(p, 'flash', p.heard, 0.09);
}
function perceive(p, from, profile) {
  p.think = rnd(0.065, 0.106);
  let v = null,
    min = p.sniper || guns[p.id].optic === 6 ? 235 : guns[p.id].cat === 2 ? 108 : 60;
  if (p.blind < 0.38)
    for (let u of state.players) {
      if (u.side === p.side || !u.hp || u.safeUntil > state.now) continue;
      const d = dist(u, p);
      if (state.missionId === 4 && state.objectiveState.alerts < 2 && d > (p.side ? 19 : 14)) continue;
      if (d > min || Math.abs(angle(p.yaw, Math.atan2(p.x - u.x, p.z - u.z))) > (d < 3 ? 2.3 : 1.35))
        continue;
      if (clear(from, eye(u)) || clear(from, point(u, 1.13 - u.duck * 0.42))) {
        min = d;
        v = u;
      }
    }
  if (v !== p.target) {
    p.target = v;
    p.burst = 0;
    p.glint = p.scopeReady = 0;
    p.react = state.now + profile.reaction * rnd(0.89, 1.13);
    if (v && p.side === state.side && state.now > state.objectiveState.until)
      announce(p.name + '  /  Contato em ' + callout(v) + '!');
  }
  if (v) {
    p.seen = state.now;
    p.mark = p.heard = point(v);
    p.look = eye(v);
    p.attention = state.now + 2.8;
    if (p.side === state.side) spot(v);
  }
  utilityPlan(p);
}
function updateBot(p, dt) {
  cooldown(p, dt);
  p.think -= dt;
  const skill =
      state.missionId === 10 ? 3 : p.side === state.side ? Math.max(1, state.level - 1) : state.level,
    profile = skills[skill],
    from = eye(p),
    i = p.i % state.squad;
  if (p.think <= 0) perceive(p, from, profile);
  const v = p.target?.hp ? p.target : null;
  if (p.slot < 3 && !p.reload && p.bag[p.slot].ammo < 1) {
    if (p.bag[p.slot].reserve) reload(p);
    else equip(p, p.bag[2]?.ammo ? 2 : 3);
  }
  const securing = state.missionId === 2 && p !== state.me && state.me.hp && state.bomb.left > 12 && !p.side;
  if (
    !securing &&
    !p.side &&
    canAct(p) &&
    skill === 3 &&
    !p.fakeTried &&
    p.action > 0.47 &&
    state.bomb.left > durationFor(p) + 5
  ) {
    p.fakeUntil = state.now + 0.91;
    p.fakeTried = true;
    sound('equip', from);
    heardEvent(p, 18);
    interact(p, false, dt);
  }
  const act =
    !securing &&
    !(p.fakeUntil > state.now) &&
    canAct(p) &&
    (!v || p.action > 0 || (!p.side && state.bomb.left < durationFor(p) + 2));
  if (act) {
    p.duck = lerp(p.duck, 1, dt * 10);
    p.speed = 0;
    p.mode = p.side ? 'plantar' : 'desarmar';
    interact(p, true, dt);
    return;
  }
  interact(p, false, dt);
  let run = 0,
    dx = 0,
    dz = 0;
  const cover = p.cover && state.now < p.coverTime && !p.vip;
  if (cover && dist(p, p.cover) < 1 && p.slot < 3 && p.bag[p.slot].ammo < guns[p.id].mag * 0.62) reload(p);
  const hiding = cover && dist(p, p.cover) < 0.8;
  p.duck = lerp(p.duck, hiding ? 1 : 0, dt * 10);
  if (p.shield && p.side && (state.missionId === 9 || state.missionId === 7))
    p.shieldUp = !v || (state.now + i) % 4 < 2.28;
  const travel =
    cover ||
    !v ||
    p.reload ||
    p.vip ||
    p.peekUntil > state.now ||
    p.shieldUp ||
    (state.missionId === 9 && p.side && dist(p, state.objectiveState.vip) > 9);
  if (p.blind > 0.38) {
    p.mode = 'cego';
    p.target = null;
  } else if (travel) {
    let goal = cover ? p.cover : botGoal(p);
    if (state.now >= p.routeTime || !p.goal || dist(goal, p.goal) > 1.65 || Math.abs(goal.y - p.goal.y) > 1) {
      p.routeTime = state.now + rnd(0.66, 1.08);
      p.route = route(p, goal);
      p.goal = goal;
    }
    while (p.route.length && dist(p, p.route[0]) < 0.26) p.route.shift();
    if (p.route.length) {
      const next = p.route[0];
      dx = next.x - p.x;
      dz = next.z - p.z;
      run = p.vip
        ? 1.56
        : cover
          ? 4.7
          : p.shieldUp
            ? 3.24
            : state.missionId === 4 && state.objectiveState.alerts < 2
              ? 2.01
              : 4.44 + i * 0.084;
      const b = nearDoor(p);
      if (b && !b.open && Math.abs(next.z - b.z) < 1.15 && Math.abs(next.x - b.x) < 1.86) {
        if (b.locked) {
          if (!p.wait)
            shot(
              p,
              V(b.x, b.base + 1.45, b.z)
                .sub(from)
                .normalize(),
            );
          run = 0;
        } else toggleDoor(p, b);
      }
    }
  } else if ((skill === 3 || state.missionId === 5) && state.now < p.react && dist(p, p.anchor) < 4) {
    const sign = Math.sin((state.now + p.i) * 15) > 0 ? 1 : -1;
    dx = Math.cos(p.yaw) * sign;
    dz = -Math.sin(p.yaw) * sign;
    run = 1.73;
  }
  const at =
    v || (state.now - p.seen < 0.9 ? p.look : p.attention > state.now ? p.heard : !run ? p.scanDir : null);
  if (at || run) {
    const yaw = at ? Math.atan2(p.x - at.x, p.z - at.z) : Math.atan2(-dx, -dz);
    p.yaw += clamp(angle(p.yaw, yaw), -dt * (4 + skill * 1.7), dt * (4 + skill * 1.7));
    const height = at ? (v ? eye(v).y - 0.17 : at.y + 1.42) : from.y;
    p.pitch = lerp(p.pitch, at ? Math.atan2(height - from.y, dist(p, at)) : 0, dt * 8);
  }
  if (
    v &&
    !cover &&
    !p.shieldUp &&
    p.blind < 0.38 &&
    !p.wait &&
    !p.reload &&
    !p.swap &&
    state.now >= p.react &&
    p.speed < (p.vip ? 2 : 1.17) &&
    Math.abs(angle(p.yaw, Math.atan2(p.x - v.x, p.z - v.z))) < 0.09
  ) {
    if (state.missionId === 5 && !p.scopeReady) {
      p.glint = state.now + 0.5;
      p.scopeReady = p.glint;
    }
    if (state.now >= p.scopeReady && (clear(from, eye(v)) || clear(from, point(v, 1.13 - v.duck * 0.42)))) {
      const d = dist(p, v),
        head = Math.random() < profile.aim,
        goal = eye(v);
      goal.y -= head ? 0 : 0.31;
      if (!clear(from, goal)) goal.copy(clear(from, eye(v)) ? eye(v) : point(v, 1.13 - v.duck * 0.42));
      const err =
        (profile.error +
          (state.missionId === 5 ? (v === state.me ? 0.0048 : 0.0068) : p.sniper ? 0.0021 : 0.0041) * d +
          v.speed * 0.034) *
        (p.burst ? 1.12 : 0.88);
      goal.add(V(rnd(-err, err), rnd(-err * 0.79, err * 0.79), rnd(-err, err)));
      shot(p, goal.sub(from).normalize());
      p.burst++;
      if (state.missionId === 5) {
        p.scopeReady = p.glint = 0;
        p.peekUntil = state.now + rnd(1.14, 2.16);
        p.shifting = state.now + 3;
        p.peek = V(Math.abs(p.x) > 1 ? 0 : p.x >= 0 ? -3 : 3, 7, p.anchor.z + rnd(-0.5, 0.65));
        p.anchor = p.peek;
        p.routeTime = 0;
      }
      if (p.burst >= profile.burst) {
        p.burst = 0;
        p.react = state.now + rnd(0.27, 0.49);
      }
    } else if (state.now >= p.scopeReady) p.think = 0;
  }
  const m = Math.hypot(dx, dz) || 1;
  dx = (dx / m) * run;
  dz = (dz / m) * run;
  for (let u of state.players) {
    if (u === p || !u.hp || Math.abs(u.y - p.y) > 1.6) continue;
    const t = dist(p, u);
    if (t < 0.79 && t > 0.001) {
      dx += ((p.x - u.x) / t) * (0.79 - t) * 3;
      dz += ((p.z - u.z) / t) * (0.79 - t) * 3;
    }
  }
  if (p.avoidUntil > state.now) {
    let k = dx;
    dx = dz * p.avoidSign;
    dz = -k * p.avoidSign;
  }
  const x = p.x,
    z = p.z;
  accelerate(p, dx, dz, dt);
  move(p, p.vx * dt, p.vz * dt);
  gravity(p, dt);
  p.speed = Math.hypot(p.x - x, p.z - z) / dt;
  steps(p, dt, state.missionId === 4 && p.side === 0);
  dislodge(p, dt, run);
}
function botBuy(p, i) {
  const s = p.side;
  p.buyPlan = p.money >= 4200 ? 'full' : p.money >= 1900 ? 'force' : 'eco';
  const take = (id) => {
    const g = guns[id];
    if (!permitted(id) || g.cost > p.money || !sideAllowed(p, id)) return false;
    p.money -= g.cost;
    return true;
  };
  if (!p.bag[1]) {
    const id =
      p.buyPlan === 'full'
        ? (s ? ['ak', 'galil', 'sg', 'mac', 'ak', 'awp'] : ['m4', 'm4s', 'aug', 'mp9', 'famas', 'scout'])[i]
        : p.buyPlan === 'force'
          ? s
            ? 'mac'
            : 'mp9'
          : null;
    if (id && take(id)) p.bag[1] = gun(id);
  }
  if (!p.bag[2]) p.bag[2] = gun(s ? 'glock' : 'usp');
  // Reserve o utilitário da entrada antes de gastar o saldo com proteção.
  if (state.missionId === 1 && s && i < 4) {
    let tool = i % 2 ? 'smoke' : 'flash';
    if (!p.bag[4].includes(tool) && take(tool)) p.bag[4].push(tool);
  }
  if (p.armor < 38) {
    if (p.buyPlan === 'full' && take('armor')) {
      p.armor = 100;
      p.helmet = true;
    } else if (take('vest')) p.armor = 100;
  }
  if (!s && !p.kit && i % 2 === 0 && take('kit')) p.kit = true;
  let tool = ['he', 'flash', 'smoke', 'decoy', s ? 'molotov' : 'inc', 'flash'][i];
  if (!p.bag[4].includes(tool) && take(tool)) p.bag[4].push(tool);
  p.stuck = 0;
  p.fakeUntil = p.avoidUntil = 0;
}
function dislodge(p, dt, run) {
  p.stuck = run && p.speed < 0.47 ? (p.stuck || 0) + dt : 0;
  if (p.stuck > 0.38) {
    p.stuck = 0;
    p.routeTime = 0;
    p.avoidUntil = state.now + 0.32;
    p.avoidSign = p.avoidSign === 1 ? -1 : 1;
    if (p.ground) {
      p.vy = 5.6;
      p.ground = false;
    }
  }
}

export { announce, botBuy, coverPoint, heardEvent, initNav, nearest, updateBot };
