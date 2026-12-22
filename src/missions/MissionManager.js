import { radio, sound } from '../audio/SpatialAudio.js';
import { cash, payTeams, startCash } from '../config/economy.js';
import { configureLight } from '../config/settings.js';
import {
  $,
  PI,
  V,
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
  sides,
  sites,
  spawns,
  state,
} from '../core/Context.js';
import { blast, resetTools } from '../core/ObjectPool.js';
import { clear, floorAt, localBoxes } from '../core/Physics.js';
import { botBuy } from '../entities/BotAI.js';
import { launch } from '../main.js';
import { objectiveProps, restorePanels } from '../maps/TacticalMap.js';
import { available, durationFor, guns } from '../weapons/WeaponCatalog.js';
import { equip, gun } from '../weapons/WeaponSystem.js';
// Regras e objetivos. As missões com cronômetro próprio prevalecem sobre o seletor.
const missions = [
  [
    'Miragem Clássica',
    'Competitivo MR12',
    'Conquiste 13 rodadas. As equipes trocam de lado após a 12ª. A C4 detona em 45 segundos.',
    'TR planta a C4 em A ou B. CT defende os dois setores.',
    2,
    2400,
    24,
  ],
  [
    'Invasão ao Palácio',
    'Retomada',
    'O ataque já controla A. A defesa tem um kit e uma carga completa de utilitários.',
    'CT desarma a C4. TR protege a carga até a detonação.',
    3,
    1400,
    1,
    50,
  ],
  [
    'Protocolo Silêncio',
    'Infiltração',
    'Anoiteceu em Alcázar. Use a USP-S, a MP5-SD ou a M4A1-S. Disparos abertos denunciam sua posição.',
    'Elimine a patrulha adversária. Evite três alertas sonoros.',
    3,
    1700,
    1,
  ],
  [
    'Duelo de Snipers',
    'Precisão',
    'A Janela e a passarela dominam o corredor central. Só há rifles de precisão e facas.',
    'Elimine o esquadrão rival com AWP ou SSG 08.',
    3,
    1600,
    1,
  ],
  [
    'Resgate sob Fogo',
    'Extração',
    'Duas maletas ficaram nos Apartamentos. Recolha cada uma com E e volte à base CT.',
    'CT extrai as duas maletas. TR intercepta os portadores.',
    3,
    2100,
    1,
    240,
  ],
  [
    'Cerco ao Bombsite B',
    'Sobrevivência',
    'Cinco ataques progressivos. A equipe se reabastece a cada intervalo. A captura leva oito segundos.',
    'CT defende B. TR ocupa a zona sem oposição ou elimina a defesa.',
    4,
    2900,
    5,
  ],
  [
    'Economia de Guerra',
    'Desafio econômico',
    'Cada lado começa com $800. Vasculhe o chão e recupere as armas dos abatidos.',
    'Vença mais rodadas que o rival em uma série de dez.',
    2,
    2300,
    10,
    240,
  ],
  [
    'Breach & Clear',
    'Combate próximo',
    'Contorne os painéis de madeira e atravesse o mercado. Use flashes, escopetas e submetralhadoras.',
    'Elimine a equipe adversária nos corredores de Alcázar.',
    3,
    1750,
    1,
  ],
  [
    'Alvo de Alto Valor',
    'Escolta',
    'Um comandante blindado e quatro escoltas avançam até a zona de extração junto à base CT.',
    'CT neutraliza o VIP. TR escolta o comandante até a saída.',
    4,
    2600,
    1,
    270,
  ],
  [
    'Inferno Total',
    'Guerra 6 × 6',
    'Quinze minutos de combate contínuo, reforços, equipamento liberado, fumaça densa e IA Global.',
    'Some mais abates que o rival. Reapareça após quatro segundos.',
    4,
    4000,
    1,
    900,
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
  missionTime = (m) => m.fixed || Number($('duration').value);
const isDemolition = () => [1, 2, 7].includes(state.missionId);
function permitted(id) {
  const g = guns[id];
  if (id === 'med') return ![1, 4, 7].includes(state.missionId);
  if (id === 'shield') return ![3, 4].includes(state.missionId);
  if (id === 'kit') return isDemolition();
  if (g.slot === 6 || g.slot === 3) return true;
  if (state.missionId === 3) return ['usp', 'm4s', 'mp5'].includes(id);
  if (state.missionId === 4) return ['awp', 'scout'].includes(id);
  if (state.missionId === 8 && g.slot === 1) return g.cat === 1 && !g.heavy;
  return true;
}
function positionAgent(p, x, z, angle = p.side ? 0 : PI) {
  // Corrija o ponto inicial se um painel, uma caixa ou outro agente ocupar a posição.
  const free = (u, v) => {
    const h = floorAt(u, v);
    return (
      !localBoxes(u, v).some(
        (b) =>
          !b.broken &&
          b.base < h + 1.82 &&
          b.top > h + 0.035 &&
          u > b.x0 - 0.35 &&
          u < b.x1 + 0.35 &&
          v > b.z0 - 0.35 &&
          v < b.z1 + 0.35,
      ) && !state.players.some((a) => a !== p && a.hp && a.i < p.i && Math.hypot(a.x - u, a.z - v) < 0.76)
    );
  };
  if (!free(x, z))
    outer: for (let step = 1; step < 16; step++)
      for (let j = 0; j < 16; j++) {
        let u = x + Math.cos((j * PI) / 8) * step * 0.36,
          v = z + Math.sin((j * PI) / 8) * step * 0.36;
        if (free(u, v)) {
          x = u;
          z = v;
          break outer;
        }
      }
  p.x = x;
  p.z = z;
  p.y = floorAt(x, z);
  p.yaw = angle;
  p.vx = p.vy = p.vz = p.speed = 0;
  p.ground = true;
  p.route = [];
  p.routeTime = 0;
}
function primary(p, id) {
  p.bag[1] = gun(id);
  equip(p, 1);
}
function setOperation() {
  restorePanels();
  const id = state.missionId;
  state.objectiveState = {
    cases: [],
    delivered: 0,
    alerts: 0,
    nextNoise: 0,
    hold: 0,
    vip: null,
    exit: V(0, 0, -24),
    kills: [0, 0],
    pending: 0,
    reinforce: 0,
  };
  for (let o of objectiveProps) o.visible = false;
  const R = state.objectiveState;
  if (id === 5)
    R.cases = [
      { pos: V(22.46, 0.03, 5.78), carrier: null },
      { pos: V(21.75, 2.38, 10.57), carrier: null },
    ];
  for (const p of state.players) {
    let i = p.i % state.squad,
      t = p.side,
      offset = [0, -1.12, 1.12, -2.36, 2.36, 3.6][i];
    p.shieldUp = false;
    p.alertPing = -2;
    p.lastTrade = -9;
    p.lastX = p.x;
    p.lastZ = p.z;
    p.fakeTried = false;
    p.respawn = 0;
    p.vip = false;
    if (!isDemolition()) p.kit = false;
    if (id === 2) {
      positionAgent(
        p,
        t ? -20.8 + offset : -10 + offset,
        t ? -5.8 + i * 0.52 : -23 - i * 0.59,
        t ? 0.15 : 2.52,
      );
      p.kit = !t;
      p.bag[4] = ['smoke', 'flash', 'he', t ? 'molotov' : 'inc', 'decoy'];
      primary(p, t ? 'ak' : 'm4');
      p.helmet = true;
      p.armor = 100;
    }
    if (id === 3) {
      p.bag[4] = [];
      p.bag[2] = gun('usp');
      primary(p, i % 2 ? 'mp5' : 'm4s');
    }
    if (id === 4) {
      positionAgent(p, offset, t ? 14 + i * 0.8 : -17.66 - i * 0.66);
      p.bag[4] = [];
      p.bag[2] = null;
      primary(p, i % 2 ? 'scout' : 'awp');
    }
    if (id === 5) {
      if (t) positionAgent(p, 20.39 + offset, 13.44 + i * 0.72);
      if (!t && p === state.me) primary(p, 'm4');
    }
    if (id === 6) {
      positionAgent(p, t ? 20.26 + offset : 20.3 + offset, t ? 17.46 + i * 0.62 : -6.96 - i * 0.25);
      if (t && p !== state.me) {
        p.armor = state.round * 20;
        primary(p, ['mac', 'mp7', 'galil', 'ak', 'sg'][state.round - 1]);
        p.bag[4] = ['molotov', 'flash'];
      }
      if (p === state.me && !p.bag[1]) primary(p, t ? 'ak' : 'm4');
      p.money = Math.min(16000, p.money + 1000);
    }
    if (id === 8) {
      positionAgent(
        p,
        t ? 20.21 + offset : 8 + i * 1.11,
        t ? 13.26 + i * 0.6 : -13 + (i % 2) * 1.02,
        t ? 0 : PI * 1.47,
      );
      p.bag[4] = ['flash', 'flash'];
      primary(p, ['mp7', 'xm', 'nova', 'mag', 'mp9'][i]);
    }
    if (id === 9) {
      if (t) {
        positionAgent(p, -10 + offset, 24 + i * 0.47);
        if (i === 2) {
          p.vip = true;
          R.vip = p;
          p.name = 'Comandante';
          p.hp = 200;
          p.helmet = true;
          p.armor = 100;
        }
        primary(p, i % 2 ? 'galil' : 'sg');
      } else if (p === state.me) primary(p, 'm4');
    }
    if (id === 10) {
      p.money = 16000;
      primary(p, t ? 'ak' : 'm4');
      p.bag[4] = ['smoke', 'flash', 'he', t ? 'molotov' : 'inc', 'decoy'];
      p.armor = 100;
      p.helmet = p.med = true;
    }
  }
  if (id === 6) {
    R.pending = (state.round - 1) * 2;
    R.reinforce = state.now + 12;
    state.frozen = state.round === 1 ? 5 : 9;
  }
  if (id === 2) {
    state.bomb.planted = true;
    state.bomb.owner = null;
    state.bomb.pos = V(-20, 0.035, -7.64);
    state.bomb.site = 0;
    state.bomb.left = 50;
    radio('plant');
  }
  if (!isDemolition()) state.bomb.owner = null;
  state.roundBase = point(state.me);
  if (id === 10) state.level = 3;
  note(
    id === 1 || id === 7
      ? state.side
        ? 'Plante a C4 em A ou B com E'
        : 'Defenda os alvos A e B'
      : dossier().goal,
    5.35,
  );
}
function tryCase(p) {
  if (state.missionId !== 5 || p.side || !p.hp) return false;
  const R = state.objectiveState;
  if (R.cases.some((a) => a.carrier === p)) return false;
  let a = R.cases.find(
    (a) =>
      !a.done &&
      !a.carrier &&
      inZone(p, a.pos, 1.61) &&
      Math.abs(p.y - a.pos.y) < 0.94 &&
      clear(eye(p), a.pos.clone().add(V(0, 0.15, 0))),
  );
  if (!a) return false;
  a.carrier = p;
  note(p.name + ' recolheu uma maleta. Volte à Base CT.');
  sound('equip');
  return true;
}
function restoreFighter(p) {
  let i = p.i % state.squad;
  p.hp = 100;
  p.armor = 100;
  p.helmet = true;
  p.deadAt = Infinity;
  p.respawn = p.blind = p.wait = p.duck = p.action = p.recoilY = p.recoilX = 0;
  p.think = p.react = 0;
  p.target = p.cover = p.heard = null;
  p.assistMap.clear();
  p.spotted = -10;
  if (state.missionId === 6) positionAgent(p, 19.1 + i * 0.78, 18.4 + (i % 2) * 1.3);
  else positionAgent(p, [0, -2, 2, -4, 4, 6][i], spawns[p.side].z);
  if (!p.bag[1]) primary(p, p.side ? 'ak' : 'm4');
  for (let s of [1, 2]) if (p.bag[s]) p.bag[s] = gun(p.bag[s].id);
  p.bag[4] = ['smoke', 'flash', 'he', p.side ? 'molotov' : 'inc', 'decoy'];
  equip(p, 1);
  p.safeUntil = state.now + 1.1;
  if (p === state.me) state.watch = p.i;
}
function specialObjective(dt) {
  const id = state.missionId,
    R = state.objectiveState;
  state.clock -= dt;
  const live = (t) => state.players.some((p) => p.side === t && p.hp > 0);
  if (id === 10) {
    for (let p of state.players) if (!p.hp && p.respawn <= state.now) restoreFighter(p);
    if (state.clock <= 0) endRound(R.kills[1] > R.kills[0] ? 1 : 0, 'Fim do combate');
    return;
  }
  if (id === 5) {
    for (let [i, a] of R.cases.entries()) {
      if (a.done) continue;
      if (a.carrier && !a.carrier.hp) {
        a.pos = point(a.carrier, 0.03);
        a.carrier = null;
      }
      if (a.carrier && dist(a.carrier, spawns[0]) < 5) {
        a.done = true;
        a.carrier = null;
        R.delivered++;
        note('Maleta entregue • ' + R.delivered + '/2');
        sound('win');
      }
      let prop = objectiveProps[i];
      prop.visible = !a.done && !a.carrier;
      prop.position.copy(a.pos);
    }
    if (R.delivered === 2) return endRound(0, 'Duas maletas extraídas');
    if (!live(0) || state.clock <= 0) return endRound(1, 'Extração impedida');
    return;
  }
  if (id === 9) {
    if (!R.vip.hp) return endRound(0, 'Comandante neutralizado');
    if (dist(R.vip, R.exit) < 3.1) return endRound(1, 'Comandante extraído');
    if (state.clock <= 0) return endRound(1, 'O comandante sobreviveu');
    if (!live(0)) return endRound(1, 'Escolta assegurada');
    return;
  }
  if (id === 6) {
    const zone = (t) => state.players.some((p) => p.side === t && p.hp && inSite(p) === 1);
    R.hold = clamp(R.hold + dt * (zone(1) && !zone(0) ? 1 : -0.68), 0, 8);
    if (R.hold >= 8 || !live(0)) return endRound(1, 'Bombsite B ocupado');
    if (R.pending > 0 && (!live(1) || state.now >= R.reinforce)) {
      const u = state.players.find((p) => p.side && !p.hp);
      if (u) {
        restoreFighter(u);
        R.pending--;
        R.reinforce = state.now + 4;
      }
    }
    if ((!live(1) && !R.pending) || state.clock <= 0) return endRound(0, 'Bombsite B protegido');
    return;
  }
  if (id === 3 && R.alerts >= 3) return endRound(1 - state.side, 'Três alertas de ruído');
  if (!live(0) || !live(1)) return endRound(live(0) ? 0 : 1, 'Esquadrão neutralizado');
  if (state.clock <= 0) {
    const hp = (t) => state.players.reduce((v, u) => v + (u.side === t ? u.hp : 0), 0);
    endRound(hp(0) >= hp(1) ? 0 : 1, 'Vantagem de vida ao fim do tempo');
  }
}
function objectiveLabel() {
  const r = state.objectiveState;
  switch (state.missionId) {
    case 1:
    case 7:
      return 'RODADA  ' + state.round + ' / ' + state.maxRounds;
    case 2:
      return 'RETOMADA   •   A';
    case 3:
      return 'ALERTAS  ' + r.alerts + ' / 3';
    case 4:
      return 'DUELO NO MEIO';
    case 5:
      return 'MALETAS  ' + r.delivered + ' / 2';
    case 6:
      return 'ONDA ' + state.round + '/5  •  ' + Math.floor(r.hold) + ' / 8 s';
    case 8:
      return 'LIMPEZA';
    case 9:
      return 'VIP   ' + r.vip.hp + ' PV';
    case 10:
      return 'GUERRA   6 × 6';
  }
}
function operationMarkers() {
  const r = state.objectiveState;
  if (state.missionId === 5)
    return [
      ...r.cases
        .filter((a) => !a.done)
        .map((a) => [a.carrier || a.pos, a.carrier ? 'EM TRÂNSITO' : 'MALETA']),
      [spawns[0], 'ENTREGA'],
    ];
  if (state.missionId === 9)
    return [
      [r.vip, 'VIP'],
      [r.exit, 'SAÍDA'],
    ];
  if (state.missionId === 6) return [[sites[1], state.side ? 'OCUPAR B' : 'DEFENDER B']];
  return [];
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
    $('opType').textContent = m.mode;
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
    $('teamSize').textContent = state.selectedOp === 10 ? '6 × 6' : '5 × 5';
    const sec = m.fixed || Number(duration.disabled ? duration.dataset.before : duration.value) || 165,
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
      duration.value = duration.dataset.before || '165';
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
  state.shopCat = state.missionId === 8 ? 1 : [1, 7].includes(state.missionId) ? 0 : 2;
  state.side = Number($('faction').value);
  state.squad = state.missionId === 10 ? 6 : 5;
  state.level = state.missionId === 10 ? 3 : +$('difficulty').value;
  state.maxRounds = dossier().rounds;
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
  if (state.missionId === 1 && state.round === 13) {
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
  if (state.round === 13) note('Troca de lados • Você agora é ' + sides[state.side], 6);
}
function endRound(s, msg) {
  if (state.phase !== 'live') return;
  state.phase = 'ended';
  state.winner = s;
  state.reason = msg;
  state.score[s]++;
  state.endTime = state.now + 4.4;
  payTeams(s);
  if (state.missionId === 10) state.score = [...state.objectiveState.kills];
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
        dist(p, state.bomb.pos) < 2.1 &&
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
  canAct,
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
