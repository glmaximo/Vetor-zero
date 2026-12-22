import { sound } from '../audio/SpatialAudio.js';
import {
  V,
  angle,
  clamp,
  dist,
  eye,
  lerp,
  point,
  polar,
  rnd,
  sites,
  solids,
  spawns,
  state,
} from '../core/Context.js';
import { launchCanister, spot } from '../core/ObjectPool.js';
import { clear, floorAt, gravity, move, trace } from '../core/Physics.js';
import { steps } from './Player.js';
import { canAct, interact, permitted, tryCase } from '../missions/MissionManager.js';
import { durationFor, guns, sideAllowed } from '../weapons/WeaponCatalog.js';
import { cooldown, equip, gun, reload, shot } from '../weapons/WeaponSystem.js';
// Grafo de navegação em grade. Campo de distâncias por destino, com cache limitado.
const N = 99,
  cell = 0.65,
  nodes = new Array(N * N),
  fields = new Map(),
  dirs = [1, -1, N, -N, 1 + N, -1 + N, 1 - N, -1 - N];
function initNav() {
  nodes.fill(null);
  fields.clear();
  const walls = solids.filter((b) => !b.broken && b.base < 1.78);
  for (let j = 1; j < N - 1; j++)
    for (let i = 1; i < N - 1; i++) {
      const x = (i - 49) * cell,
        z = (j - 49) * cell;
      if (
        Math.abs(x) > 31 ||
        Math.abs(z) > 29 ||
        walls.some((b) => x > b.x0 - 0.48 && x < b.x1 + 0.48 && z > b.z0 - 0.48 && z < b.z1 + 0.48)
      )
        continue;
      const id = j * N + i;
      nodes[id] = { id, x, z, y: floorAt(x, z), links: [] };
    }
  for (let n of nodes)
    if (n)
      for (let d of dirs) {
        const q = nodes[n.id + d];
        if (!q || Math.abs(n.y - q.y) > 0.33) continue;
        if (
          Math.abs(d) !== 1 &&
          Math.abs(d) !== N &&
          (!nodes[n.id + Math.sign(d) * N] || !nodes[n.id + d - Math.sign(d) * N])
        )
          continue;
        n.links.push(q.id);
      }
}
function nearest(p) {
  const center = (Math.round(p.z / cell) + 49) * N + Math.round(p.x / cell) + 49;
  if (nodes[center]) return nodes[center];
  let best = Infinity,
    r;
  for (let i of nodes)
    if (i) {
      let t = (p.x - i.x) ** 2 + (p.z - i.z) ** 2;
      if (t < best) {
        best = t;
        r = i;
      }
    }
  return r;
}
function route(p, goal) {
  const target = nearest(goal),
    start = nearest(p);
  let cost = fields.get(target.id);
  if (!cost) {
    cost = new Int16Array(nodes.length).fill(32000);
    cost[target.id] = 0;
    const q = [target.id];
    for (let j = 0; j < q.length; j++) {
      let u = q[j];
      for (let v of nodes[u].links)
        if (cost[v] > cost[u] + 1) {
          cost[v] = cost[u] + 1;
          q.push(v);
        }
    }
    if (fields.size >= 80) fields.delete(fields.keys().next().value);
    fields.set(target.id, cost);
  }
  let a = start,
    path = [];
  for (let i = 0; i < 155 && a !== target; i++) {
    let best = Infinity,
      next = null;
    for (let j of a.links) {
      let b = nodes[j],
        score = cost[j] + 0.012 * dist(b, target) + 0.05 * dist(b, a);
      if (cost[j] < cost[a.id] && score < best) {
        next = b;
        best = score;
      }
    }
    if (!next) break;
    path.push(next);
    a = next;
  }
  return path;
}
function coverPoint(p, u) {
  const e = eye(u),
    near = nearest(p).id;
  let best = Infinity,
    q;
  for (let i = -4; i <= 4; i++)
    for (let j = -4; j <= 4; j++) {
      if (!i && !j) continue;
      const k = nodes[near + 2 * (i + N * j)];
      if (!k) continue;
      let score = dist(k, p) - dist(k, u) * 0.11;
      if (score < best && !clear(e, point(k, 1.05), false)) {
        best = score;
        q = k;
      }
    }
  return q;
}
function botGoal(p) {
  const i = p.i % state.squad,
    extra = missionGoal(p, i);
  if (extra) return extra;
  const center = sites[p.choice],
    s = p.choice ? 1 : -1;
  if (state.bomb.planted) {
    if (!p.side) {
      p.mode = 'desarmar';
      return state.bomb.pos;
    }
    p.mode = 'proteger';
    return V(state.bomb.pos.x + [-2, 1, 3, -3, 1][i], 0, state.bomb.pos.z + [-2, -3, 0, 1, 3][i]);
  }
  if (p.side && !state.bomb.owner && state.bomb.pos) {
    p.mode = 'recuperar';
    return state.bomb.pos;
  }
  if (p.attention > state.now && p.heard && p !== state.bomb.owner) {
    p.mode = 'buscar';
    return p.heard;
  }
  if (!p.side) {
    if (i === 0 && state.elapsed < 14) {
      p.mode = 'patrulhar';
      return V(-2.8, 0, -3.6);
    }
    const a = i === 0 ? state.plan : i % 2,
      d = a ? 1 : -1;
    p.mode = 'patrulhar';
    if (state.elapsed < 9 || i === 1 || i === 2) return V(d * (i < 3 ? 19 : 25.7), 0, i < 3 ? -6.8 : -3.5);
    const run = Math.floor((state.elapsed + i * 1.6) / 8) % 3;
    return V(d * (run === 0 ? 15 : run === 1 ? 20 : 23), 0, run === 0 ? -2 : run === 1 ? 6 : -9);
  }
  p.mode = 'avançar';
  if (i === 2 && !p.way && p !== state.bomb.owner) {
    if (p.z < 0.22 || state.elapsed > 15) p.way = true;
    else return V(-3.83, 0, -0.9);
  }
  if (i !== 2 && !p.way) {
    if (p.z < 12.1 || state.elapsed > 21) p.way = true;
    else return V(s * 20.2, 0, 10.45);
  }
  if (p === state.bomb.owner) return center;
  return V(center.x + s * [-1, 1, 4, -1, 2][i], 0, center.z + [-4, -5, -3, 1, 4][i]);
}
function updateBot(p, dt) {
  cooldown(p, dt);
  p.think -= dt;
  const enemy = p.side !== state.side,
    skill = state.missionId === 10 ? 3 : enemy ? state.level : 1,
    from = eye(p);
  if (p.think <= 0) {
    p.think = rnd(0.081, 0.155);
    let v = null,
      min = 55;
    if (p.blind < 0.38)
      for (let u of state.players) {
        if (u.side === p.side || !u.hp) continue;
        const r = dist(u, p);
        if (r > min) continue;
        const diff = angle(p.yaw, Math.atan2(p.x - u.x, p.z - u.z));
        if (Math.abs(diff) > 1.62 && r > 5 && p.attention < state.now) continue;
        if (clear(from, eye(u))) {
          min = r;
          v = u;
        }
      }
    if (v !== p.target) {
      p.target = v;
      p.burst = 0;
      p.react =
        state.now +
        [0.72, 0.46, 0.29, 0.19][skill] +
        rnd(0.055, 0.235) +
        (v === state.me ? 0.14 : 0) -
        (state.now - p.lastTrade < 1.8 ? 0.09 : 0);
    }
    if (v) {
      p.seen = state.now;
      p.look = eye(v);
      p.heard = point(v);
      p.attention = state.now + 1.58;
      if (!enemy) spot(v);
    }
  }
  const v = p.target?.hp ? p.target : null;
  let run = 0,
    dx = 0,
    dz = 0;
  if (p.slot < 3 && !p.bag[p.slot].ammo && !p.reload) {
    if (p.bag[p.slot].reserve) reload(p);
    else equip(p, p.slot === 1 && p.bag[2]?.ammo ? 2 : 3);
  }
  // Iscas afastam a atenção da rota de avanço. Fogo e fumaça dependem da linha de visão.
  entryGrenade(p, from);
  const throwable = p.bag[4][0];
  if (throwable && !p.action && !p.swap && !p.reload && !p.blind && !state.bomb.planted) {
    const bait = throwable === 'decoy',
      veil = throwable === 'smoke';
    if (
      (bait && !v && state.elapsed > 4.3) ||
      (!bait && v && state.now >= p.react && dist(p, v) > 6 && dist(p, v) < 16 && (!veil || p.hp < 62))
    ) {
      const angleY = bait ? p.yaw - 0.66 : Math.atan2(p.x - v.x, p.z - v.z);
      const dir = polar(angleY, bait ? 0.07 : veil ? -0.46 : clamp((dist(p, v) - 11) * 0.052, 0.005, 0.3));
      if (trace(from, dir, 5).t > 3.3 && launchCanister(p, throwable, dir)) {
        p.bag[4].shift();
        p.swap = 0.47;
      }
    }
  }
  if (
    !p.side &&
    canAct(p) &&
    !p.fakeTried &&
    p.action > 0.46 &&
    state.bomb.left > durationFor(p) + 5 &&
    p.i % 2 === 0
  ) {
    p.fakeUntil = state.now + 0.86;
    p.fakeTried = true;
    sound('equip', from);
    interact(p, false, dt);
  }
  const act =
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
  const cover = p.cover && state.now < p.coverTime;
  p.duck = lerp(p.duck, cover && dist(p, p.cover) < 0.85 ? 1 : 0, dt * 10);
  if (p.blind > 0.38) {
    p.mode = 'cego';
    p.target = null;
  } else if (cover || !v || p.reload) {
    let goal;
    if (cover) {
      goal = p.cover;
      p.mode = 'cobertura';
    } else goal = botGoal(p);
    if (state.now >= p.routeTime || !p.goal || dist(goal, p.goal) > 0.75) {
      p.routeTime = state.now + rnd(0.84, 1.31);
      p.route = route(p, goal);
      p.goal = goal;
    }
    while (p.route.length && dist(p, p.route[0]) < 0.255) p.route.shift();
    if (p.route.length) {
      const next = p.route[0];
      dx = next.x - p.x;
      dz = next.z - p.z;
      run = cover ? 4.65 : 3.65 + (p.i % 4) * 0.17;
    } else if (!p.side && p.patrol % 2) {
      p.yaw += dt * 0.52;
    }
  } else {
    p.mode = 'mirar';
    if (
      p.react < state.now &&
      p.wait <= 0 &&
      Math.abs(angle(p.yaw, Math.atan2(p.x - v.x, p.z - v.z))) < 0.25
    ) {
      const head = Math.random() < [0.019, 0.068, 0.135, 0.19][skill],
        d = dist(p, v),
        target = eye(v);
      target.y -= head ? 0 : 0.35;
      let err =
        ([0.78, 0.47, 0.285, 0.19][skill] + d * 0.011 + v.speed * 0.047) *
        (v === state.me ? 1.12 : 1) *
        clamp(1.1 - (state.now - p.react) * 0.22, 0.71, 1.15);
      target.add(V(rnd(-err, err), rnd(-err * 0.79, err * 0.79), rnd(-err, err)));
      if (clear(from, eye(v))) {
        shot(p, target.sub(from).normalize());
        p.burst++;
      } else p.think = 0;
      if (p.burst >= [2, 3, 4, 5][skill]) {
        p.burst = 0;
        p.react = state.now + rnd(0.37, 0.67);
      }
    }
  }
  p.pitch = lerp(p.pitch, v ? Math.atan2(eye(v).y - from.y - 0.18, dist(p, v)) : 0, dt * 7);
  const at = v || (state.now - p.seen < 0.79 ? p.look : null);
  if (at || run) {
    const yaw = at ? Math.atan2(p.x - at.x, p.z - at.z) : Math.atan2(-dx, -dz);
    p.yaw += clamp(angle(p.yaw, yaw), -dt * (4 + skill), dt * (4 + skill));
  }
  let m = Math.hypot(dx, dz) || 1;
  dx = (dx / m) * run;
  dz = (dz / m) * run;
  for (let u of state.players) {
    if (u === p || !u.hp) continue;
    const t = dist(p, u);
    if (t < 0.83 && t > 0.001) {
      dx += ((p.x - u.x) / t) * (0.83 - t) * 3.1;
      dz += ((p.z - u.z) / t) * (0.83 - t) * 3.1;
    }
  }
  if (p.avoidUntil > state.now) {
    let k = dx;
    dx = dz * p.avoidSign;
    dz = -k * p.avoidSign;
  }
  if (state.missionId === 5 && !p.side) {
    tryCase(p);
    if (!v && p.y > 2.2 && state.objectiveState.cases[1].carrier === p && p.x > 20.33) {
      dx = -3;
      dz = (11.17 - p.z) * 3;
    } else if (
      !v &&
      p.y > 2.2 &&
      !state.objectiveState.cases[1].carrier &&
      !state.objectiveState.cases[1].done &&
      Math.abs(p.z - 11.17) < 0.58
    ) {
      dx = 2.6;
      dz = (11.17 - p.z) * 3;
    }
  }
  const x = p.x,
    z = p.z;
  move(p, dx * dt, dz * dt);
  gravity(p, dt);
  p.speed = Math.hypot(p.x - x, p.z - z) / dt;
  steps(p, dt, false);
  p.vx = (p.x - x) / dt;
  p.vz = (p.z - z) / dt;
  dislodge(p, dt, run);
}

// O orçamento limita o equipamento. Os bots conservam o que sobreviveu à rodada.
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
function missionGoal(p, i) {
  const R = state.objectiveState;
  if (state.now - p.lastTrade < 1.85 && p.heard && p !== state.bomb.owner && !p.vip) return p.heard;
  switch (state.missionId) {
    case 3:
    case 10: {
      const lane = [-20, 20, -2.3, 1.9, -14, 14][i];
      const progress = (state.elapsed + i * 0.82) % 29;
      return V(lane, 0, (p.side ? -1 : 1) * (progress < 10 ? 2 : progress < 19 ? 18 : 25));
    }
    case 4:
      return V([0, 2.43, -2.37, 1.5, -1.5][i], 0, (p.side ? 1 : -1) * (i < 2 ? 10 : 4));
    case 5: {
      if (p.side) return V([22, 19, 22.6, 17.9, 14][i], 0, [6, 7, 13, 14, 9][i]);
      if (R.cases.some((a) => a.carrier === p)) return spawns[0];
      const open = R.cases.filter((a) => !a.done && !a.carrier);
      if (!open.length) return spawns[0];
      const c = open[i % open.length];
      if (c.pos.y > 2 && p.y < 2.21) return V(19.32, 0, 13);
      if (c.pos.y > 2 && p.x < 20.83) return V(19.42, 0, 11.16);
      return c.pos;
    }
    case 6:
      return p.side
        ? V(20 + (i % 3), 0, -6 - i * 0.43)
        : V([18, 19, 24, 22, 20][i], 0, [-8, -7, -6, -7, -11][i]);
    case 8:
      return V(20.55 + (i - 2) * 0.5, 0, (p.side ? -1 : 1) * (Math.floor(state.elapsed / 9) % 2 ? -9 : 7));
    case 9: {
      if (p.vip) return R.exit;
      if (p.side) return V(R.vip.x + [-1.7, 1.5, 0, -2, 2][i], 0, R.vip.z + [-2, -3, 0, 2, 2][i]);
      return state.elapsed < 9 ? V([-20, -12, 1, 8, -17][i], 0, -12) : point(R.vip);
    }
  }
  return null;
}
function entryGrenade(p, from) {
  if (!p.bag[4].length || p.swap || p.action || p.reload || p.target || !p.ground) return false;
  const id = p.bag[4][0],
    site = sites[p.choice],
    d = dist(p, site);
  if (!['flash', 'smoke'].includes(id) || d < 7 || d > 15 || state.elapsed < 2.3) return false;
  const aim = polar(Math.atan2(p.x - site.x, p.z - site.z), id === 'flash' ? 0.07 : -0.32);
  if (trace(from, aim, 5).t < 4.95) return false;
  if (launchCanister(p, id, aim)) {
    p.bag[4].shift();
    p.swap = 0.45;
    return true;
  }
  return false;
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

export { botBuy, coverPoint, initNav, updateBot };
