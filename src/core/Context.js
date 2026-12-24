import { T } from './Three.js';
// Estado compartilhado da sessão. Os módulos são responsáveis pelas transições.
const state = {
  last: 0,
  count: 0,
  mark: 0,
  frameId: null,
  drag: false,
  ignoreMouse: 0,
  orbitFrame: 0,
  lobbyTime: 0,
  previousPaint: 0,
  manualSkill: 2,
  ac: null,
  bus: null,
  noiseBuffer: null,
  limiter: null,
  voice: null,
  seed: 938,
  W: 0,
  H: 0,
  scale: 1,
  scene: null,
  camera: null,
  renderer: null,
  sun: null,
  vm: null,
  vcam: null,
  hand: null,
  lights: null,
  post: null,
  sky: null,
  mat: {},
  loaded: false,
  screenMode: 'home',
  side: 0,
  level: 1,
  maxRounds: 10,
  players: [],
  me: null,
  round: 0,
  score: [0, 0],
  clock: 0,
  elapsed: 0,
  phase: 'idle',
  endTime: 0,
  reason: '',
  winner: 0,
  frozen: 0,
  bomb: {},
  bombMesh: null,
  plan: 0,
  now: 0,
  muted: false,
  pointer: false,
  mouseDown: false,
  tap: false,
  zoom: 0,
  swX: 0,
  swY: 0,
  damageFade: 0,
  hurtDir: 0,
  hitFade: 0,
  hitHead: false,
  feed: [],
  notice: '',
  noticeTime: 0,
  watch: 0,
  fps: 0,
  quality: 2,
  flashWhite: 0,
  hurtYaw: 0,
  inspecting: 0,
  screenShake: 0,
  mvp: null,
  shopCat: 2,
  weaponPics: {},
  lastShot: -10,
  feedIcons: {},
  lightMode: false,
  cheapDraw: false,
  warm: null,
  optics: null,
  markBatch: null,
  stainBatch: null,
  muzzleSprite: null,
  particles: null,
  cases: null,
  tracers: null,
  dust: null,
  markIndex: 0,
  fxIndex: 0,
  nextPuff: 0,
  flames: null,
  dropIndex: 0,
  stainIndex: 0,
  arcIndex: 0,
  burnIndex: 0,
  rayStamp: 0,
  gridReady: false,
  generation: 0,
  ownLegs: null,
  blockers: [],
  missionId: 1,
  squad: 5,
  roundBase: null,
  objectiveState: null,
  earned: 0,
  selectedOp: 1,
  assessment: null,
  radarMap: null,
  shieldView: null,
  yellowMat: null,
  gunMaterial: null,
  clothMaterial: null,
  gunSimple: null,
  clothSimple: null,
};
('use strict');
// VETOR ZERO • um FPS tático local. O eixo Y aponta para cima, o norte é -Z.
const $ = (id) => document.getElementById(id),
  PI = Math.PI,
  TAU = PI * 2,
  clamp = (n, a, b) => Math.max(a, Math.min(b, n)),
  rnd = (lo, hi) => lo + (hi - lo) * Math.random(),
  V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z),
  dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
  polar = (yaw, pitch = 0) =>
    V(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)),
  lerp = (a, b, k) => a + (b - a) * k,
  angle = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

function pr() {
  state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0;
  return state.seed / 4294967296;
}
function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
const sides = ['CT', 'TR'],
  colors = ['#7dc8ff', '#ff706c'],
  sites = [V(-36, 0, -82), V(36, 4, -82)],
  spawns = [V(0, 0, -100), V(0, 0, 102)];
const view = $('view'),
  hud = $('hud'),
  ctx = hud.getContext('2d'),
  keys = new Set();

const solids = [],
  ramps = [],
  clouds = [],
  fx = [],
  missiles = [],
  markers = [],
  weapons = {},
  botModels = [];
const eye = (p) =>
    V(
      p.x + Math.cos(p.yaw) * (p.lean || 0),
      p.y + 1.59 - 0.5 * p.duck - 0.19 * Math.abs(p.lean || 0),
      p.z - Math.sin(p.yaw) * (p.lean || 0),
    ),
  point = (p, h = 0) => V(p.x, p.y + h, p.z),
  inSite = (p) =>
    sites.findIndex(
      (s) => Math.abs(s.x - p.x) <= 4.5 && Math.abs(s.z - p.z) <= 4 && Math.abs(s.y - p.y) < 0.8,
    ),
  inBuy = () =>
    state.me &&
    state.me.hp > 0 &&
    (dist(state.me, state.roundBase) < 8.1 || state.missionId === 10) &&
    (state.missionId === 7 && state.round > 1
      ? state.frozen > 0
      : state.elapsed < 22 || state.missionId === 10) &&
    state.phase === 'live';
function note(msg, duration = 2) {
  state.notice = msg;
  state.noticeTime = state.now + duration;
}

const fires = [],
  decoys = [],
  loot = [],
  arcs = [],
  puffs = [],
  fluidPool = [],
  stains = [];

function inZone(source, target, range) {
  return dist(source, target) < range && Math.abs(source.y - target.y) < 2.1;
}

export {
  $,
  PI,
  TAU,
  V,
  angle,
  arcs,
  botModels,
  canvas,
  clamp,
  clouds,
  colors,
  ctx,
  decoys,
  dist,
  eye,
  fires,
  fluidPool,
  fx,
  hud,
  inBuy,
  inSite,
  inZone,
  keys,
  lerp,
  loot,
  markers,
  missiles,
  note,
  point,
  polar,
  pr,
  puffs,
  ramps,
  rnd,
  sides,
  sites,
  solids,
  spawns,
  stains,
  state,
  view,
  weapons,
};
