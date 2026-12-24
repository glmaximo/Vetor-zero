import { sound, soundOn, volume } from './audio/SpatialAudio.js';
import { configureLight, installSettings } from './config/settings.js';
import { $, botModels, clamp, clouds, ctx, fx, keys, markers, missiles, state } from './core/Context.js';
import { initGraphics } from './core/Engine.js';
import { installInput, lock, release, turn } from './core/InputManager.js';
import { installTouch, releaseTouch, touchEnabled, touchFrame } from './core/MobileControls.js';
import { drawFx, projectiles, resetTools, settleLoot } from './core/ObjectPool.js';
import { updateBot } from './entities/BotAI.js';
import { playerStep, render } from './entities/Player.js';
import { objectiveProps, restorePanels, updateDoors } from './maps/TacticalMap.js';
import {
  advanceIntel,
  dossier,
  installMissions,
  newRound,
  objective,
  startMatch,
} from './missions/MissionManager.js';
import { showShop } from './ui/BuyMenu.js';
import { showGrade } from './ui/HUDManager.js';
import { cooldown } from './weapons/WeaponSystem.js';
installSettings();
installInput();
installTouch();

function modal(id) {
  document.body.classList.remove('playing');
  state.screenMode = id;
  release();
  $('overlay').hidden = false;
  for (let name of ['pause', 'settings', 'shop', 'controls', 'finished']) $(name).hidden = id !== name;
  $('panel').classList.toggle('wide', id === 'shop' || id === 'controls');
  $('panel').scrollTop = 0;
  $('close').hidden = id === 'finished';
  if (id === 'shop') {
    showShop();
    if (state.missionId === 7 && state.round > 1) waveBuy(performance.now());
  }
  if (id === 'pause')
    $('status').textContent =
      'Rodada ' +
      state.round +
      ' de ' +
      state.maxRounds +
      '   •   CT ' +
      state.score[0] +
      ' × ' +
      state.score[1] +
      ' TR' +
      (state.fps > 0 && state.fps < 25 && !state.lightMode
        ? '  •  Para melhorar o desempenho, experimente a qualidade Leve.'
        : '');
  if (state.ac) state.ac.suspend().catch(() => {});
}
function waveBuy(before) {
  if (state.screenMode !== 'shop' || state.missionId !== 7 || state.round < 2) return;
  const ms = performance.now();
  state.frozen = Math.max(0, state.frozen - (ms - before) / 1000);
  $('shopInfo').textContent = 'Próxima onda em ' + Math.ceil(state.frozen) + ' s';
  if (state.frozen <= 0) resume();
  else requestAnimationFrame(() => waveBuy(ms));
}
function goHome() {
  document.body.classList.remove('playing');
  state.screenMode = 'home';
  release();
  if (state.ownLegs) state.ownLegs.visible = false;
  state.phase = 'idle';
  $('overlay').hidden = true;
  $('home').hidden = false;
  $('start').disabled = false;
  $('bootNote').textContent = '';
  ctx.clearRect(0, 0, state.W, state.H);
  showLobby();
  if (state.ac) state.ac.suspend().catch(() => {});
}
function closePanel() {
  if (state.screenMode === 'shop' || state.screenMode === 'pause') resume();
  else if (state.screenMode === 'finished' || state.phase === 'idle') goHome();
  else modal('pause');
}
function finishMatch() {
  state.phase = 'finished';
  showGrade();
  $('verdict').textContent =
    state.missionId === 7
      ? state.score[1]
        ? 'Derrota'
        : 'Vitória'
      : state.score[state.side] === state.score[1 - state.side]
        ? 'Empate'
        : (state.missionId === 7 ? !state.score[1] : state.score[state.side] > state.score[1 - state.side])
          ? 'Vitória'
          : 'Derrota';
  $('summary').textContent =
    state.round +
    (state.round === 1 ? ' rodada' : ' rodadas') +
    '   •   K ' +
    state.me.kills +
    '   /   A ' +
    state.me.assists +
    '   /   D ' +
    state.me.deaths +
    '. ' +
    ((state.missionId === 7 ? !state.score[1] : state.score[state.side] > state.score[1 - state.side])
      ? 'Recompensa de ' + dossier().reward + ' XP.'
      : '');
  if (state.missionId === 7 ? !state.score[1] : state.score[state.side] > state.score[1 - state.side])
    awardXP();
  $('finalScore').textContent = 'CT  ' + state.score[0] + '  ×  ' + state.score[1] + '  TR';
  modal('finished');
}

function resume() {
  document.body.classList.add('playing');
  state.screenMode = 'play';
  releaseTouch();
  $('overlay').hidden = true;
  $('home').hidden = true;
  keys.clear();
  state.mouseDown = state.tap = false;
  soundOn();
  if (!state.pointer) lock();
  state.last = state.mark = performance.now();
  state.ignoreMouse = state.last + 130;
  state.count = 0;
  cancelAnimationFrame(state.frameId);
  state.frameId = requestAnimationFrame(loop);
}
function stopError(e) {
  console.error(e);
  goHome();
  $('bootNote').textContent = 'Não foi possível iniciar. ' + e.message;
}
async function launch() {
  if (state.screenMode === 'loading') return;
  state.screenMode = 'loading';
  $('start').disabled = true;
  $('bootNote').textContent = 'Preparando o mapa 3D…';
  soundOn();
  lock();
  try {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    if (!state.loaded) initGraphics();
    cancelAnimationFrame(state.orbitFrame);
    state.renderer.shadowMap.needsUpdate = !state.lightMode;
    startMatch();
    render(0);
    $('bootNote').textContent = '';
    resume();
  } catch (e) {
    stopError(e);
  }
}
$('start').onclick = launch;
$('again').onclick = launch;
$('resume').onclick = resume;
$('leave').onclick = goHome;
$('exit').onclick = goHome;
$('playTab').onclick = () => $('start').focus();
$('keyTab').onclick = $('pauseKeys').onclick = () => modal('controls');
$('gearTab').onclick = $('pauseSettings').onclick = () => modal('settings');
$('close').onclick = closePanel;
document.querySelectorAll('.back').forEach((b) => (b.onclick = closePanel));
$('audioToggle').onclick = () => {
  state.muted = !state.muted;
  volume();
  if (!state.muted) {
    soundOn();
    sound('ping');
  }
};
$('screen').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    $('bootNote').textContent = 'Use F11 para entrar em tela cheia.';
  }
};

function simulate(dt) {
  state.now += dt;
  updateDoors(dt);
  state.inspecting = Math.max(0, state.inspecting - dt);
  state.screenShake *= Math.exp(-dt * 7);
  if (state.phase === 'ended') {
    settleLoot(dt);
    if (state.now > state.endTime) {
      if (
        state.round >= state.maxRounds ||
        (state.missionId === 1 && Math.max(...state.score) > state.maxRounds / 2)
      )
        finishMatch();
      else newRound();
    }
    return;
  }
  if (state.frozen > 0) {
    settleLoot(dt);
    state.frozen = Math.max(0, state.frozen - dt);
    for (let p of state.players) cooldown(p, dt);
    state.tap = false;
    return;
  }
  state.elapsed += dt;
  advanceIntel(dt);
  if (state.me.hp) playerStep(dt);
  for (let p of state.players) if (p !== state.me && p.hp) updateBot(p, dt);
  projectiles(dt);
  objective(dt);
}

function loop(ms) {
  if (state.screenMode !== 'play') return;
  try {
    if (touchEnabled() && innerHeight > innerWidth) {
      state.last = ms;
      releaseTouch();
      keys.clear();
      state.mouseDown = state.tap = false;
      state.frameId = requestAnimationFrame(loop);
      return;
    }
    const dt = clamp((ms - state.last) / 1000, 0, 0.05);
    state.last = ms;
    state.count++;
    if (ms - state.mark >= 500) {
      state.fps = Math.round((state.count * 1000) / (ms - state.mark));
      state.mark = ms;
      state.count = 0;
    }
    touchFrame(dt);
    turn(
      (keys.has('ArrowRight') - keys.has('ArrowLeft')) * dt * 1040,
      (keys.has('ArrowDown') - keys.has('ArrowUp')) * dt * 680,
    );
    const n = Math.ceil(dt * 90);
    for (let i = 0; i < n && state.screenMode === 'play'; i++) simulate(dt / n);
    render(dt);
    if (state.screenMode === 'play') state.frameId = requestAnimationFrame(loop);
  } catch (e) {
    stopError(e);
  }
}

// O menu usa a própria cena de jogo. O voo é limitado a 24 quadros por segundo.

function showLobby() {
  cancelAnimationFrame(state.orbitFrame);
  if (!state.loaded) return;
  for (let a of botModels) a.r.visible = false;
  for (let m of [...markers, ...objectiveProps, state.bombMesh]) m.visible = false;
  for (let a of missiles) a.g.visible = false;
  for (let a of fx) a.ttl = 0;
  clouds.length = 0;
  resetTools();
  drawFx(0.02);
  restorePanels();
  state.camera.fov = 53;
  state.camera.updateProjectionMatrix();
  state.zoom = 0;
  configureLight(state.selectedOp);
  state.previousPaint = 0;
  state.orbitFrame = requestAnimationFrame(fly);
}
function fly(ms) {
  if (state.phase !== 'idle') return;
  if (state.screenMode === 'home' && ms - state.previousPaint > 41) {
    state.lobbyTime += clamp((ms - state.previousPaint) / 1000, 0, 0.1);
    const t = state.lobbyTime * 0.036 + state.selectedOp * 0.085;
    state.camera.position.set(-18 + 42 * Math.sin(t), 16 + Math.sin(t * 1.52) * 3, -23 + 42 * Math.cos(t));
    state.camera.lookAt(-18 - 11 * Math.cos(t), 12, -23 + 11 * Math.sin(t));
    state.post.draw(false);
    state.previousPaint = ms;
  }
  state.orbitFrame = requestAnimationFrame(fly);
}
function xpTotal() {
  try {
    return Number(localStorage.getItem('vz3_xp')) || 0;
  } catch {
    return state.earned;
  }
}
function awardXP() {
  const total = xpTotal() + dossier().reward;
  state.earned = total;
  try {
    localStorage.setItem('vz3_xp', String(total));
  } catch {}
  $('xp').textContent = total.toLocaleString('pt-BR') + ' XP';
}
function bootstrap() {
  $('xp').textContent = xpTotal().toLocaleString('pt-BR') + ' XP';
  installMissions();
  try {
    initGraphics();
    showLobby();
    $('start').disabled = false;
    $('bootNote').textContent = '';
  } catch (e) {
    stopError(e);
    $('start').disabled = true;
  }
}
requestAnimationFrame(() => requestAnimationFrame(bootstrap));

export { closePanel, launch, modal, simulate, render, goHome };
