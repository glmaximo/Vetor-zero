import { radio, sound } from '../audio/SpatialAudio.js';
import { cash, payTeams, startCash } from '../config/economy.js';
import { configureLight } from '../config/settings.js';
import {
  $,
  PI,
  V,
  angle,
  clamp,
  clouds,
  dist,
  eye,
  fx,
  inSite,
  inZone,
  keys,
  markers,
  missiles,
  note,
  point,
  rnd,
  sides,
  sites,
  spawns,
  state,
} from '../core/Context.js';
import { releaseTouch } from '../core/MobileControls.js';
import { blast, resetTools } from '../core/ObjectPool.js';
import { clear, floorAt, terrain } from '../core/Physics.js';
import { announce, botBuy, nearest } from '../entities/BotAI.js';
import { launch } from '../main.js';
import { callout, objectiveProps, radarCharge, restorePanels } from '../maps/TacticalMap.js';
import { available, durationFor, guns } from '../weapons/WeaponCatalog.js';
import { equip, gun } from '../weapons/WeaponSystem.js';
// A duração fixa de cada operação tem precedência sobre o seletor de rodadas.
const missions = [
  [
    'Fronteira Tática',
    'Demolição',
    'Duas alas, três acessos. Coordene a entrada com a equipe ou prepare o fogo cruzado nos acessos.',
    'Plante em A ou B ou defenda o setor. A C4 detona em 45 s.',
    3,
    3200,
    16,
  ],
  [
    'Invasão à Sala de Troféus',
    'Retomada • 2F',
    'Quatro guardas protegem a C4. Quebre a porta de madeira ou suba pela escada interna.',
    'Desarme B em 40 s. Seu kit leva 5 s.',
    4,
    1900,
    1,
    40,
  ],
  [
    'Cerco à Cúpula do Radar',
    'Supressão',
    'Os postos elevados dominam o pátio. Corte a linha de tiro com fumaça e avance entre as barricadas.',
    'Elimine os atiradores e segure F por 3 s na base do radar.',
    4,
    2100,
    1,
    360,
  ],
  [
    'Protocolo Silêncio',
    'Infiltração • Noite',
    'Tiros abertos, impactos perto da patrulha e corpos expostos podem provocar um alarme com reforços.',
    'Elimine a patrulha com supressores. Evite os holofotes.',
    4,
    2400,
    1,
    360,
  ],
  [
    'Duelo de Snipers nas Torres',
    'Precisão',
    'Observe o brilho da luneta. Cada atirador troca de posição após o disparo.',
    'Elimine o time rival. Mire parado e segure Shift para estabilizar.',
    3,
    1800,
    1,
    360,
  ],
  [
    'Resgate sob Fogo',
    'Extração',
    'Dois volumes de inteligência sob guarda. O peso reduz a velocidade e dificulta o saque de rifles.',
    'Recolha os dois alvos com F e volte à zona de extração ao sul.',
    3,
    2900,
    1,
    480,
  ],
  [
    'Defesa do Complexo B',
    'Sobrevivência',
    'Seis ondas. De pistolas a blindados pesados. Há 15 s para comprar e curar entre ataques.',
    'Elimine todos os invasores. Não deixe B desguarnecido por 8 s.',
    4,
    3800,
    6,
    240,
  ],
  [
    'Economia de Guerra',
    'Desafio econômico',
    'Pistola, poucos cartuchos e nenhum colete inicial. O rival começa com armas longas.',
    'Vença a série de 12 rodadas. Saqueie rifles com G ou passe por cima.',
    4,
    3400,
    12,
  ],
  [
    'Alvo de Alto Valor',
    'Interceptação',
    'Um comandante com 250 PV e quatro guarda-costas segue para a saída norte. Contorne os escudos.',
    'Neutralize o VIP antes da extração.',
    4,
    2700,
    1,
    420,
  ],
  [
    'Guerra Prolongada',
    'Conquista • 6 × 6',
    'Três setores se alternam entre o campo, a estação e os interiores. A oposição se adapta às suas rotas.',
    'Acumule pontos de controle. Retorne ao combate após 4 segundos.',
    4,
    5000,
    1,
    1200,
  ],
].map(([name, mode, brief, goal, rating, reward, rounds, fixed], i) => ({
  id: i + 1,
  name,
  mode,
  brief,
  goal,
  rating,
  reward,
  rounds,
  fixed,
}));

const dossier = () => missions[state.missionId - 1],
  missionTime = (m) => (m.id === 10 ? +$('warTime').value : m.fixed || +$('duration').value);
const isDemolition = () => [1, 2, 8].includes(state.missionId);
const waves = [
  'Incursão leve',
  'Cortina de fumaça',
  'Choque CQB',
  'Precisão',
  'Escudos e fogo',
  'Juggernauts',
];
function permitted(id) {
  const g = guns[id];
  if (id === 'med') return ![1, 5, 8].includes(state.missionId);
  if (id === 'shield') return ![4, 5, 8].includes(state.missionId);
  if (id === 'kit') return isDemolition();
  if (g.slot === 6 || g.slot === 3) return true;
  if (state.missionId === 4) return ['usp', 'm4s', 'mp5'].includes(id);
  if (state.missionId === 5) return ['awp', 'scout'].includes(id);
  if (state.missionId === 8) return g.slot === 2;
  return true;
}
function positionAgent(p, x, z, y = floorAt(x, z), yaw = p.side ? 0 : PI) {
  const node = nearest({ x, z, y });
  Object.assign(p, {
    x: node.x,
    y: node.y,
    z: node.z,
    vx: 0,
    vy: 0,
    vz: 0,
    speed: 0,
    yaw,
    ground: true,
    route: [],
    routeTime: 0,
    goal: null,
    anchor: point(node),
  });
}
function primary(p, id) {
  p.bag[1] = gun(id);
  equip(p, 1);
}
function setOperation() {
  restorePanels();
  const id = state.missionId;
  const R = (state.objectiveState = {
    cases: [],
    delivered: 0,
    alerts: 0,
    hold: 0,
    vip: null,
    exit: V(0, 0, -103),
    kills: [0, 0],
    points: [0, 0],
    next: 0,
    stage: -1,
    history: [0, 0, 0],
    ambush: [],
    exec: 0,
    scout: 0,
    scan: 0,
    comms: '',
    until: 0,
  });
  for (let o of objectiveProps) o.visible = false;
  if (!isDemolition()) state.bomb.owner = null;
  if (id === 6)
    R.cases = [V(-36, 0.08, -82), V(36, 4.1, -82)].map((pos) => ({ pos, done: false, carrier: null }));
  for (const p of state.players) {
    const i = p.i % state.squad,
      t = p.side,
      a = [0, -2, 2, -4, 4, 6][i];
    Object.assign(p, {
      stamina: 100,
      running: false,
      lean: 0,
      exhausted: false,
      reach: 0,
      suppression: 0,
      alertPing: -2,
      lastTrade: -9,
      shieldUp: false,
      fakeTried: false,
      respawn: 0,
      vip: false,
      glint: 0,
      anchor: point(p),
      goal: null,
      utility: 0,
      peek: null,
      peekUntil: 0,
      mark: null,
      execTool: false,
      heavy: false,
      trail: 0,
      scanDir: null,
      sniper: false,
      glowAt: 0,
      exposed: 0,
      dormant: false,
      lastNoise: 0,
      scopeReady: 0,
      shifting: 0,
    });
    if (!isDemolition()) p.kit = false;
    if (id === 1) {
      p.choice = i === 4 ? 1 - state.plan : state.plan;
    }
    if (id !== 1 && id !== 8 && !(id === 7 && state.round > 1 && p === state.me)) {
      p.helmet = true;
      p.armor = 100;
      p.bag[4] = ['smoke', 'flash', 'he', t ? 'molotov' : 'inc', 'decoy'];
      primary(p, t ? 'ak' : 'm4');
    }
    if (id === 2) {
      if (t) {
        if (i === 4) {
          p.hp = 0;
          p.dormant = true;
          continue;
        }
        let [x, z] = [
          [29, -89],
          [34, -84],
          [39, -85],
          [46, -89],
        ][i];
        positionAgent(p, x, z, 4, PI);
        p.scanDir = i === 3 ? V(46, 1, -80) : V(i === 0 ? 30 : 36, 4, -71);
      } else {
        positionAgent(p, 36 + a, -50 + i, 0, 0);
        p.kit = true;
      }
    }
    if (id === 3) {
      if (t) {
        let x = [-40, -37, 30, 34, 7][i];
        positionAgent(p, x, i === 4 ? -5 : -19, i === 4 ? 4 : 6, PI);
        primary(p, i === 1 ? 'scout' : 'aug');
        p.sniper = true;
        p.scanDir = V(0, 0, 60);
      } else {
        positionAgent(p, a, 101 - i, 0, 0);
        primary(p, p === state.me ? 'sg' : 'aug');
      }
    }
    if (id === 4) {
      positionAgent(
        p,
        t ? [-36, 36, -22, 20, 7][i] : a,
        t ? [-74, -64, -35, -48, -17][i] : 17 + i,
        0,
        t ? PI : 0,
      );
      p.bag[4] = [];
      p.bag[2] = gun('usp');
      primary(p, i % 2 ? 'mp5' : 'm4s');
    }
    if (id === 5) {
      positionAgent(p, [0, -2, 2, -3, 3][i], t ? -90 : 87, 7, t ? PI : 0);
      p.sniper = true;
      p.shifting = state.now + rnd(1.6, 3.7);
      p.bag[4] = [];
      p.bag[2] = null;
      primary(p, i % 2 ? 'scout' : 'awp');
    }
    if (id === 6) {
      if (t) {
        positionAgent(
          p,
          [-34, -42, 33, 39, 12][i],
          [-85, -80, -80, -85, -39][i],
          i === 2 || i === 3 ? 4 : 0,
          PI,
        );
        p.hp = 135;
      } else positionAgent(p, a, 101 - i, 0, 0);
    }
    if (id === 7) {
      if (!t) {
        positionAgent(p, 36 + a, -82 + i, 4, PI);
        p.kit = false;
        if (p === state.me) {
          p.money = Math.max(4600, p.money);
          if (state.round === 1) p.med = true;
        }
      } else {
        positionAgent(p, 36 + a, -43 + i * 2, 0, 0);
        if (state.round === 1 && i % 2) {
          p.bag[1] = null;
          equip(p, 2);
        } else
          primary(
            p,
            ['mac', 'ak', 'xm', i < 2 ? 'awp' : 'sg', 'galil', i < 2 ? 'negev' : 'ak'][state.round - 1],
          );
        p.bag[4] = [[], ['smoke'], ['flash'], ['he'], ['molotov'], ['smoke', 'he']][state.round - 1].slice();
        if (state.round === 4 && i < 2) {
          positionAgent(p, 31 + 3 * i, -19, 6, 0);
          p.sniper = true;
        }
        if (state.round === 5 && i < 3) p.shield = p.shieldUp = true;
        p.hp = state.round === 6 && i < 3 ? 225 : 80 + state.round * 5;
        p.heavy = p.hp > 150;
        p.helmet = state.round > 1;
        p.armor = state.round === 1 ? 0 : 100;
      }
    }
    if (id === 8) {
      if (p.side === state.side) {
        p.bag[1] = null;
        p.bag[2] = gun(t ? 'glock' : 'usp');
        p.bag[2].reserve = 8;
        p.helmet = false;
        p.armor = 0;
        p.bag[4] = [];
        equip(p, 2);
      } else {
        primary(p, i % 2 ? 'mp7' : t ? 'galil' : 'famas');
        p.armor = 100;
        p.helmet = i % 2 === 0;
      }
      positionAgent(p, (i % 2 ? -36 : 36) + a, t ? -33 + i : -100 + i);
    }
    if (id === 9) {
      if (t) {
        positionAgent(p, [-3, 3, 0, -3, 3][i], [91, 91, 96, 101, 101][i], 0, 0);
        if (i === 2) {
          R.vip = p;
          p.name = 'Comandante';
          p.vip = p.heavy = true;
          p.hp = 250;
          primary(p, 'sg');
        }
        if (i < 2) p.shield = p.shieldUp = true;
      } else positionAgent(p, a, -55 + i, 0, PI);
    }
    if (id === 10) p.money = 16000;
    if (id === 3 && !t) p.safeUntil = state.now + 6;
    p.lastX = p.x;
    p.lastZ = p.z;
  }
  if (id === 2) {
    Object.assign(state.bomb, {
      planted: true,
      owner: null,
      site: 1,
      pos: sites[1].clone().add(V(0, 0.08, 0)),
      left: 40,
    });
    radio('plant');
  }
  if (id === 7 && state.round > 1) {
    state.frozen = 15;
    announce('Rearme na loja. Próximo ataque • ' + waves[state.round - 1], 12);
  }
  state.roundBase = point(state.me);
  if (id === 10) rotatePoint();
  if (id === 1 && state.side)
    announce('Entrada combinada em ' + (state.plan ? 'B' : 'A') + '. Cubra o flanco.', 6);
}
function carrying(p) {
  return state.missionId === 6 && state.objectiveState.cases.some((a) => a.carrier === p);
}
function tryCase(p) {
  if (state.missionId !== 6 || p !== state.me || !p.hp) return false;
  const R = state.objectiveState;
  const a = R.cases.find(
    (a) => !a.done && !a.carrier && inZone(p, a.pos, 1.85) && clear(eye(p), a.pos.clone().add(V(0, 0.4, 0))),
  );
  if (!a) return false;
  a.carrier = p;
  R.ambush.push(state.now + 0.8);
  announce('Interceptadores a caminho. Recue pela trilha sul.', 4);
  sound('equip');
  return true;
}
function restoreFighter(p, x, z) {
  Object.assign(p, {
    hp: 100,
    armor: 100,
    helmet: true,
    deadAt: Infinity,
    respawn: 0,
    blind: 0,
    wait: 0,
    action: 0,
    duck: 0,
    recoilX: 0,
    recoilY: 0,
    think: 0,
    target: null,
    cover: null,
    heard: null,
    spotted: -12,
    glint: 0,
    stamina: 100,
    lean: 0,
    shieldUp: false,
  });
  p.assistMap.clear();
  positionAgent(p, x, z, 0, z > 0 ? 0 : PI);
  primary(p, p.bag[1]?.id || (p.side ? 'ak' : 'm4'));
  if (p.bag[2]) p.bag[2] = gun(p.bag[2].id);
  p.bag[4] = ['smoke', 'flash', 'he', p.side ? 'molotov' : 'inc', 'decoy'];
  p.safeUntil = state.now + 1;
  if (p === state.me) state.watch = p.i;
}
function reinforce(x, z, limit = 2) {
  let n = 0;
  for (let u of state.players)
    if (u.side && !u.hp && n < limit) {
      restoreFighter(u, x + n * 5, z);
      u.hp = 155;
      u.heavy = true;
      primary(u, 'aug');
      u.heard = point(state.me);
      u.attention = state.now + 6;
      n++;
    }
  return n;
}
function alarm(full = false) {
  if (state.missionId !== 4) return;
  const r = state.objectiveState;
  if (r.alerts === 2 || (!full && state.now - r.scout < 0.9)) return;
  r.scout = state.now;
  r.alerts = full ? 2 : r.alerts + 1;
  if (r.alerts === 2) {
    r.reserves = 2;
    announce('Alarme geral. Reforços na estrada e holofotes ativos!', 5);
    for (const u of state.players)
      if (u.side) {
        u.attention = state.now + 6;
        u.heard = point(state.me);
        u.routeTime = 0;
      }
  } else announce('Patrulha em alerta. Quebre a linha de visão.');
}
function rotatePoint() {
  const R = state.objectiveState;
  R.stage = (R.stage + 1) % 3;
  R.next = state.elapsed + 100;
  R.zone = [V(0, terrain(0, 51), 51), V(8, 0, -25), sites[1]][R.stage];
  R.hold = 0;
  R.owned = -1;
  announce('Controle transferido para ' + callout(R.zone), 4);
  for (let u of state.players) u.routeTime = 0;
}
function advanceIntel(dt) {
  const R = state.objectiveState;
  if (state.missionId === 4 && R.alerts !== 2 && R.scan <= state.now) {
    R.scan = state.now + 0.35;
    for (const p of state.players)
      if (p.hp && p.side) {
        if (p.target && state.now - p.seen < 0.4) {
          p.exposed += 0.35;
          if (p.exposed > 0.9) alarm(true);
          else alarm();
        } else p.exposed = 0;
        for (let u of state.players)
          if (
            u.side &&
            !u.hp &&
            state.now - u.deadAt < 5.8 &&
            dist(u, p) < 23 &&
            Math.abs(angle(p.yaw, Math.atan2(p.x - u.x, p.z - u.z))) < 1.28 &&
            clear(eye(p), point(u, 0.34))
          )
            alarm(true);
      }
  }
  if (state.missionId === 1 && !R.exec) {
    const ready = state.players.filter(
      (p) => p.side && p.hp && p.i % state.squad < 4 && dist(p, sites[state.plan]) < 30,
    );
    if (ready.length >= 3 || (ready.length && state.elapsed > 55)) {
      R.exec = state.now + 2.7;
      if (state.side) announce('Fumaça na passagem. Flash alta. Entrada em três!');
    }
  }
  if (state.missionId === 10) R.history[state.me.x < -13 ? 0 : state.me.x > 13 ? 2 : 1] += dt;
  state.me.suppression = Math.max(0, state.me.suppression - dt * 0.6);
}
function specialObjective(dt) {
  const id = state.missionId,
    R = state.objectiveState;
  state.clock -= dt;
  if (id === 10) {
    if (state.elapsed >= R.next) rotatePoint();
    for (let p of state.players)
      if (!p.hp && state.now >= p.respawn)
        restoreFighter(p, [-4, -2, 0, 2, 4, 6][p.i % state.squad], spawns[p.side].z);
    const n = [0, 0];
    for (const p of state.players) if (p.hp && inZone(p, R.zone, 5.25)) n[p.side]++;
    if (!!n[0] !== !!n[1]) {
      R.hold = clamp(R.hold + dt * (n[1] ? 1 : -1), -5, 5);
      if (Math.abs(R.hold) >= 5) R.owned = R.hold > 0 ? 1 : 0;
    }
    if (R.owned >= 0 && !(n[0] && n[1])) {
      R.points[R.owned] += dt;
      if (R.owned === state.side && R.firstControl == null) R.firstControl = state.clock;
    }
    if (state.clock <= 0) {
      R.points = R.points.map(Math.floor);
      endRound(+(R.points[1] > R.points[0]), 'Setores controlados');
    }
    return;
  }
  if (!state.players.some((u) => !u.side && u.hp) || ([3, 6].includes(id) && !state.me.hp))
    return endRound(1, 'Equipe de assalto neutralizada');
  if (id === 4 && R.reserves > 0) {
    const n = reinforce(-10, -48, R.reserves);
    if (n) {
      R.reserves -= n;
    }
  }
  if (id === 3) {
    const active = state.players.some((u) => u.side && u.hp);
    if (!active && inZone(state.me, radarCharge, 3) && keys.has('KeyF') && state.me.speed < 0.52)
      R.hold += dt;
    else R.hold = 0;
    if (R.hold >= 3) return endRound(0, 'Carga instalada na cúpula');
  }
  if (id === 6) {
    for (const [i, a] of R.cases.entries()) {
      const o = objectiveProps[i];
      o.visible = !a.done && !a.carrier;
      o.position.copy(a.pos);
      if (a.carrier && dist(a.carrier, spawns[1]) < 8) {
        a.carrier = null;
        a.done = true;
        R.delivered++;
        note('Extração ' + R.delivered + '/2');
      }
    }
    if (R.ambush.length && state.now > R.ambush[0]) {
      R.ambush.shift();
      let n = reinforce(-6, 27);
      if (!n)
        for (let u of state.players.filter((p) => p.side && p.hp).slice(0, 2)) {
          u.intercept = V(u.i % 2 ? -6 : 6, 0, 15);
          u.routeTime = 0;
        }
    }
    if (R.delivered === 2) return endRound(0, 'Dois alvos extraídos');
  }
  if (id === 7) {
    let n = state.players.filter((p) => p.hp && inSite(p) === 1);
    R.hold = n.length && n.every((p) => p.side) ? R.hold + dt : 0;
    if (R.hold >= 8) return endRound(1, 'Complexo tomado');
  }
  if (id === 9) {
    if (!R.vip.hp) return endRound(0, 'Comandante neutralizado');
    if (inZone(R.vip, R.exit, 4)) return endRound(1, 'VIP extraído');
  }
  if (![3, 6].includes(id) && !state.players.some((u) => u.side && u.hp))
    return endRound(0, id === 7 ? 'Onda repelida' : 'Setor limpo');
  if (state.clock <= 0) endRound(1, 'Tempo esgotado');
}
function objectiveLabel() {
  const R = state.objectiveState,
    n = state.players.filter((u) => u.side && u.hp).length;
  switch (state.missionId) {
    case 1:
    case 8:
      return 'RODADA  ' + state.round + ' / ' + state.maxRounds;
    case 2:
      return 'RETOMADA • 2F';
    case 3:
      return n ? 'SUPRESSÃO  •  ' + n + ' POSTOS' : 'F  •  CARGA  ' + R.hold.toFixed(1) + ' / 3 s';
    case 4:
      return ['OCULTO', 'SUSPEITO', 'ALARME GERAL'][R.alerts];
    case 5:
      return 'TORRES  •  ' + state.players.filter((u) => u.hp && u.side !== state.side).length + ' RIVAIS';
    case 6:
      return 'EXTRAÇÃO  ' + R.delivered + ' / 2';
    case 7:
      return 'ONDA ' + state.round + '/6  •  ' + n + ' HOSTIS  •  ' + waves[state.round - 1].toUpperCase();
    case 9:
      return (
        'VIP  •  ' +
        Math.ceil(dist(state.me, R.vip)) +
        ' m  /  ' +
        Math.ceil(dist(R.vip, R.exit)) +
        ' m ATÉ A SAÍDA'
      );
    case 10:
      return (
        (R.owned < 0 ? 'NEUTRO' : sides[R.owned]) +
        ' • SETOR ' +
        (R.stage + 1) +
        '  /  ' +
        Math.ceil(R.next - state.elapsed) +
        ' s'
      );
  }
}
function operationMarkers() {
  const R = state.objectiveState;
  switch (state.missionId) {
    case 1:
    case 8:
      return [
        [sites[0], 'A'],
        [sites[1], 'B'],
      ];
    case 2:
    case 7:
      return [[sites[1], 'B • 2F']];
    case 3:
      return [[radarCharge, 'RADAR']];
    case 6:
      return [
        ...R.cases.flatMap((a, i) => (a.done || a.carrier ? [] : [[a.pos, 'ALVO ' + (i + 1)]])),
        [spawns[1], 'SAÍDA'],
      ];
    case 9:
      return [
        [R.vip, 'VIP'],
        [R.exit, 'SAÍDA'],
      ];
    case 10:
      return [[R.zone, 'ZONA ' + (R.stage + 1)]];
    default:
      return [];
  }
}
function installMissions() {
  const track = $('track'),
    list = $('cards'),
    skill = $('difficulty'),
    duration = $('duration');
  let origin = 0,
    delta = 0,
    offset = 0,
    dragged = false,
    captured = false;
  for (const m of missions) {
    const card = document.createElement('button');
    card.className = 'card';
    card.dataset.op = m.id;
    card.style.backgroundImage = 'url("./assets/textures/op-' + m.id + '.webp")';
    card.innerHTML =
      '<span class="num">' +
      String(m.id).padStart(2, '0') +
      '</span><small>' +
      m.mode +
      '</small><strong>' +
      m.name +
      '</strong>';
    card.onclick = () => {
      if (!dragged) select(m.id);
    };
    card.onkeydown = () => {
      dragged = false;
    };
    list.append(card);
  }
  function width() {
    return list.children[1].offsetLeft - list.children[0].offsetLeft;
  }
  function position() {
    const visible = Math.round(track.clientWidth / width());
    offset = clamp(state.selectedOp - 1 - Math.floor(visible / 2), 0, missions.length - visible) * width();
    list.style.transform = 'translateX(' + -offset + 'px)';
  }
  function select(n) {
    const m = missions[(n + 9) % 10];
    state.selectedOp = m.id;
    const num = ('0' + m.id).slice(-2);
    $('opNo').textContent = 'OP. ' + num;
    $('opType').textContent = m.id === 1 ? 'Demolição • MR' + $('series').value : m.mode;
    $('opTitle').textContent = m.name;
    $('counter').textContent = num + ' / 10';
    $('rating').innerHTML =
      Array.from(
        { length: 4 },
        (_, i) => '<i class="' + (i < m.rating ? '' : 'off') + '" style="height:' + (6 + 3 * i) + 'px"></i>',
      ).join('') +
      ' &nbsp; ' +
      ['', 'Baixa', 'Moderada', 'Alta', 'Extrema'][m.rating];
    $('summaryText').textContent = m.brief;
    $('goal').textContent = m.goal;
    const faction = $('faction');
    faction.disabled = [2, 3, 4, 6, 7, 9].includes(state.selectedOp);
    if (faction.disabled) {
      if (!faction.dataset.prev) faction.dataset.prev = faction.value;
      faction.value = 0;
    } else if (faction.dataset.prev) {
      faction.value = faction.dataset.prev;
      delete faction.dataset.prev;
    }
    $('teamSize').textContent =
      state.selectedOp === 2 ? '5 × 4' : state.selectedOp === 10 ? '6 × 6' : '5 × 5';
    const sec =
        (m.id === 10 ? +$('warTime').value : m.fixed) ||
        Number(duration.disabled ? duration.dataset.before : duration.value) ||
        240,
      time = Math.floor(sec / 60) + ':' + ('0' + (sec % 60)).slice(-2);
    $('opTime').textContent = time;
    $('reward').textContent = '+' + m.reward.toLocaleString('pt-BR') + ' XP';
    if (duration.options.length > 3) duration.remove(3);
    if (m.fixed) {
      if (!duration.disabled) duration.dataset.before = duration.value;
      duration.add(new Option('Fixo · ' + time, String(sec) + 'f'));
      duration.selectedIndex = 3;
      duration.disabled = true;
    } else if (duration.disabled) {
      duration.disabled = false;
      duration.value = duration.dataset.before || '240';
    }
    if (state.selectedOp === 10) {
      if (!skill.disabled) state.manualSkill = Number(skill.value);
      skill.disabled = true;
      skill.value = 3;
    } else if (skill.disabled) {
      skill.disabled = false;
      skill.value = state.manualSkill;
    }
    if (state.loaded) configureLight(state.selectedOp);
    for (const el of list.children) {
      const cur = Number(el.dataset.op) === m.id;
      el.classList.toggle('chosen', cur);
      el.setAttribute('aria-pressed', String(cur));
      el.tabIndex = cur ? 0 : -1;
    }
    position();
  }
  $('previous').onclick = () => select(state.selectedOp - 1);
  $('next').onclick = () => select(state.selectedOp + 1);
  $('series').addEventListener('change', () => select(state.selectedOp));
  $('warTime').addEventListener('change', () => select(state.selectedOp));
  duration.addEventListener('change', () => select(state.selectedOp));
  window.addEventListener('resize', position);
  document.addEventListener('keydown', (ev) => {
    if (state.screenMode !== 'home' || ev.target.tagName === 'SELECT') return;
    if (ev.code === 'ArrowLeft' || ev.code === 'ArrowRight') {
      ev.preventDefault();
      select(state.selectedOp + (ev.code === 'ArrowLeft' ? -1 : 1));
    }
    if (ev.code === 'Enter' && ev.target === document.body && !$('start').disabled) launch();
  });
  track.addEventListener('pointerdown', (e) => {
    captured = true;
    origin = e.clientX;
    dragged = false;
    delta = 0;
  });
  track.addEventListener('pointermove', (e) => {
    if (!captured) return;
    delta = e.clientX - origin;
    if (Math.abs(delta) > 7 || dragged) {
      dragged = true;
      track.setPointerCapture(e.pointerId);
      list.classList.add('sliding');
      list.style.transform = 'translateX(' + (-offset + delta) + 'px)';
    }
  });
  function end() {
    if (!captured) return;
    captured = false;
    list.classList.remove('sliding');
    if (dragged)
      select(
        clamp(
          state.selectedOp - Math.sign(delta) * Math.max(1, Math.round(Math.abs(delta) / width())),
          1,
          10,
        ),
      );
  }
  window.addEventListener('pointerup', end);
  track.addEventListener('pointercancel', end);
  select(state.selectedOp);
}

// Regras da partida, inventário e balística.
function startMatch() {
  state.missionId = state.selectedOp;
  state.assessment = { shots: 0, hits: 0, heads: 0, hurt: 0, saved: 0 };
  state.shopCat = [1, 8].includes(state.missionId) ? 0 : 2;
  state.side = Number($('faction').value);
  state.squad = state.missionId === 10 ? 6 : 5;
  state.level = state.missionId === 10 ? 3 : +$('difficulty').value;
  state.maxRounds = state.missionId === 1 ? +$('series').value : dossier().rounds;
  state.score = [0, 0];
  state.round = 0;
  state.now = 0;
  state.earned = 0;
  const names = [
    'Orion',
    'Atlas',
    'Vega',
    'Lince',
    'Íris',
    'Lótus',
    'Chacal',
    'Rubi',
    'Duna',
    'Naja',
    'Eco',
    'Breu',
  ];
  state.players = Array.from({ length: state.squad * 2 }, (_, i) => ({
    name: names[(i % state.squad) + (i >= state.squad ? 6 : 0)],
    i,
    side: i < state.squad ? 0 : 1,
    kills: 0,
    assists: 0,
    deaths: 0,
    money: startCash(),
    hp: 0,
    streak: 0,
  }));
  configureLight(state.missionId);
  state.me = state.players[state.side * state.squad];
  state.me.name = 'Você';
  newRound();
}

function newRound() {
  resetTools();
  state.mvp = null;
  state.round++;
  if (state.missionId === 1 && state.round === state.maxRounds / 2 + 1) {
    state.players = state.players.slice(5).concat(state.players.slice(0, 5));
    state.side = 1 - state.side;
    state.score.reverse();
    for (let [i, p] of state.players.entries()) {
      p.i = i;
      p.side = 1 - p.side;
      p.hp = 0;
      p.money = 800;
      p.streak = 0;
    }
  }
  releaseTouch();
  state.reason = state.notice = '';
  state.noticeTime = state.screenShake = 0;
  state.phase = 'live';
  state.clock = missionTime(dossier());
  state.elapsed = 0;
  state.frozen = 3;
  state.feed = [];
  state.now += 0.01;
  state.plan = Math.random() < 0.5 ? 0 : 1;
  state.zoom = 0;
  state.damageFade = state.flashWhite = state.hitFade = 0;
  keys.clear();
  state.tap = state.mouseDown = false;
  clouds.length = 0;
  for (let f of fx) f.ttl = 0;
  for (let m of markers) m.visible = false;
  for (let m of missiles) m.g.visible = m.alive = false;
  for (let p of state.players) {
    const i = p.i % state.squad,
      s = p.side;
    if (p.hp <= 0) {
      p.bag = [null, null, gun(s ? 'glock' : 'usp'), gun('knife'), [], null];
      p.armor = 0;
      p.kit = p.helmet = p.med = p.shield = false;
    }
    if (p !== state.me) {
      botBuy(p, i);
    }
    if (state.missionId !== 7 || state.round === 1 || p !== state.me)
      for (let j of [1, 2])
        if (p.bag[j]) {
          let a = p.bag[j];
          a.ammo = guns[a.id].mag;
          a.reserve = guns[a.id].stock;
        }
    Object.assign(p, {
      x: [0, -2.28, 2.28, -5.54, 5.54, 6.9][i],
      y: 0,
      z: spawns[s].z + (s ? -1 : 1) * [0, 2.07, 2.07, 0.54, 0.54, 2.23][i],
      vx: 0,
      vy: 0,
      vz: 0,
      speed: 0,
      ground: true,
      safeUntil: 0,
      hp: 100,
      yaw: s ? 0 : PI,
      pitch: 0,
      duck: 0,
      step: 0,
      nextFoot: 2.6,
      wait: 0,
      swap: 0,
      blind: 0,
      action: 0,
      recoil: 0,
      recoilY: 0,
      recoilX: 0,
      chain: 0,
      deadAt: Infinity,
      alertUntil: 0,
      seen: -10,
      roundKills: 0,
      totalDmg: 0,
      assistMap: new Map(),
      leftShot: false,
      target: null,
      think: 0,
      burst: 0,
      route: [],
      routeTime: 0,
      cover: null,
      coverTime: 0,
      mode: 'patrulhar',
      choice: i < 3 ? state.plan : 1 - state.plan,
      patrol: i,
      spotted: -10,
      look: null,
      way: false,
      heard: null,
      attention: 0,
    });
    equip(p, available(p));
  }
  state.watch = state.me.i;
  state.bomb = {
    owner: state.players[state.squad],
    planted: false,
    pos: null,
    left: 45,
    lastBeep: -10,
    site: -1,
    defuser: null,
  };
  if (state.missionId !== 2) radio(state.side ? 'attack' : 'go');
  setOperation();
  if (state.missionId === 1 && state.round === state.maxRounds / 2 + 1)
    note('Troca de lados • Você agora é ' + sides[state.side], 6);
}
function endRound(s, msg) {
  if (state.phase !== 'live') return;
  state.assessment.saved += clamp(
    (state.missionId === 2
      ? state.bomb.left
      : state.missionId === 10
        ? state.objectiveState.firstControl || 0
        : state.clock) / missionTime(dossier()),
    0,
    1,
  );
  state.phase = 'ended';
  state.winner = s;
  state.reason = msg;
  state.score[s]++;
  state.endTime = state.now + 4.4;
  payTeams(s);
  if (state.missionId === 10) state.score = [...state.objectiveState.points];
  if (state.missionId === 7 && s === 1) state.maxRounds = state.round;
  const best = state.players
    .filter((a) => a.side === s)
    .sort((a, b) => b.roundKills - a.roundKills || b.totalDmg - a.totalDmg)[0];
  const hero =
    s === 0 && state.bomb.saved
      ? state.bomb.saved
      : s === 1 && state.bomb.planter && (!best.roundKills || msg === 'C4 detonada')
        ? state.bomb.planter
        : best;
  state.mvp = {
    name: hero.name,
    why:
      hero === state.bomb.saved
        ? 'por desarmar a C4'
        : hero === state.bomb.planter
          ? 'por plantar a C4'
          : hero.roundKills
            ? 'por ' + hero.roundKills + (hero.roundKills === 1 ? ' abate' : ' abates')
            : hero.totalDmg
              ? 'por causar ' + hero.totalDmg + ' de dano'
              : 'pela defesa dos alvos',
  };
  if (state.missionId !== 10 || state.score[0] !== state.score[1]) radio(s ? 'tr' : 'ct');
  sound(s === state.side ? 'win' : 'loss');
  state.zoom = 0;
  state.tap = state.mouseDown = false;
}

function canAct(p) {
  if (!isDemolition() || !p.hp || p.reload || !p.ground) return false;
  return p.side
    ? state.bomb.owner === p && !state.bomb.planted && inSite(p) >= 0
    : state.bomb.planted &&
        inZone(p, state.bomb.pos, 2.1) &&
        (!state.bomb.defuser || state.bomb.defuser === p) &&
        clear(eye(p), state.bomb.pos.clone().add(V(0, 0.15, 0)), false);
}
function interact(p, active, dt) {
  if (!active || !canAct(p) || p.speed > 0.42) {
    p.action = 0;
    if (state.bomb.defuser === p) state.bomb.defuser = null;
    return false;
  }
  if (!p.side) state.bomb.defuser = p;
  p.action += dt;
  if (p.action >= durationFor(p)) {
    p.action = 0;
    p.money = Math.min(16000, p.money + cash.c4);
    if (p.side) {
      state.bomb.planter = p;
      radio('plant');
      state.bomb.planted = true;
      state.bomb.owner = null;
      state.bomb.pos = point(p, 0.022);
      state.bomb.left = 45;
      state.bomb.site = inSite(p);
      note('C4 plantada em ' + (state.bomb.site ? 'B' : 'A'), 3);
      for (let u of state.players) {
        u.routeTime = 0;
        u.target = null;
        u.attention = 0;
      }
    } else {
      state.bomb.planted = false;
      state.bomb.pos = null;
      state.bomb.saved = p;
      endRound(0, 'C4 desarmada');
    }
  }
  return true;
}
function objective(dt) {
  if (!isDemolition()) return specialObjective(dt);
  if (!state.bomb.owner && !state.bomb.planted && state.bomb.pos) {
    let p = state.players.find(
      (u) =>
        u.side &&
        u.hp &&
        dist(u, state.bomb.pos) < 1.42 &&
        clear(eye(u), state.bomb.pos.clone().add(V(0, 0.2, 0)), false),
    );
    if (p) {
      state.bomb.owner = p;
      state.bomb.pos = null;
      note(p.name + ' recolheu a C4');
    }
  }
  if (state.bomb.planted) {
    state.bomb.left -= dt;
    if (state.now - state.bomb.lastBeep > 0.105 + (0.98 * state.bomb.left) / 45) {
      sound('ping', state.bomb.pos);
      state.bomb.lastBeep = state.now;
    }
    if (state.bomb.left <= 0) {
      blast(state.bomb.pos, state.bomb.planter || state.players[5], 'c4');
      state.bomb.pos = null;
      state.bomb.planted = false;
      endRound(1, 'C4 detonada');
      return;
    }
  } else state.clock -= dt;
  const alive = (s) => state.players.some((p) => p.side === s && p.hp > 0);
  if (!alive(0)) endRound(1, 'Defesa eliminada');
  else if (!state.bomb.planted && (!alive(1) || state.clock <= 0))
    endRound(0, state.clock <= 0 ? 'Tempo esgotado' : 'Ataque eliminado');
}

export {
  advanceIntel,
  alarm,
  canAct,
  carrying,
  dossier,
  installMissions,
  interact,
  newRound,
  objective,
  objectiveLabel,
  operationMarkers,
  permitted,
  startMatch,
  tryCase,
};
