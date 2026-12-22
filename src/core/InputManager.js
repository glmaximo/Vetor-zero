import { sound } from '../audio/SpatialAudio.js';
import { consumeMed, useShield } from '../config/economy.js';
import { $, clamp, inBuy, keys, note, state, view } from './Context.js';
import { resize } from './Engine.js';
import { dropActive, pickUp } from './ObjectPool.js';
import { closePanel, modal } from '../main.js';
import { canAct, tryCase } from '../missions/MissionManager.js';
import { guns, zoomRatio } from '../weapons/WeaponCatalog.js';
import { equip, reload } from '../weapons/WeaponSystem.js';
function release() {
  keys.clear();
  state.tap = state.mouseDown = false;
  if (document.pointerLockElement) document.exitPointerLock();
}

function lock() {
  try {
    view.requestPointerLock()?.catch(() => {});
  } catch {}
}

function turn(x, y) {
  if (!state.me.hp || state.phase !== 'live') return;
  let r = (((0.002 * +$('sense').value) / 100) * 1) / zoomRatio();
  state.me.yaw -= x * r;
  state.me.pitch = clamp(state.me.pitch - y * r, -1.48, 1.48);
  state.swX = clamp(state.swX + x * 0.00028, -0.03, 0.03);
  state.swY = clamp(state.swY - y * 0.0002, -0.024, 0.024);
}

function installInput() {
  const buttons = [
    ['Mover', 'W A S D'],
    ['Atirar / lançar', 'Mouse 1'],
    ['Andar em silêncio', 'Shift'],
    ['Mira / modo de tiro', 'Mouse 2'],
    ['Agachar', 'Ctrl'],
    ['Recarregar', 'R'],
    ['Pular', 'Espaço'],
    ['Rifle / pistola', '1 / 2'],
    ['Plantar / desarmar', 'Segure E'],
    ['Faca', '3'],
    ['Comprar na base', 'B'],
    ['Alternar granadas', '4'],
    ['Placar', 'Tab'],
    ['Pausa', 'Esc ou P'],
    ['Girar sem mouse', '← ↑ ↓ →'],
    ['Atirar sem mouse', 'H'],
    ['Inspecionar', 'F'],
    ['Largar / entregar', 'G'],
    ['Recolher arma', 'E'],
    ['Zeus x27', '5'],
    ['Escudo', '6'],
    ['Medi-Shot', 'M'],
    ['Flash / HE', 'Q / Z'],
    ['Smoke / fogo / isca', 'X / C / V'],
  ];
  $('keyGrid').innerHTML = buttons.map(([v, k]) => '<div>' + v + '<kbd>' + k + '</kbd></div>').join('');

  document.addEventListener('pointerlockchange', () => {
    const old = state.pointer;
    state.pointer = document.pointerLockElement === view;
    if (old && !state.pointer && state.screenMode === 'play') modal('pause');
    if (state.pointer && state.screenMode !== 'play' && state.screenMode !== 'loading')
      document.exitPointerLock();
  });
  window.addEventListener('blur', () => {
    if (state.screenMode === 'play') modal('pause');
  });
  window.addEventListener('resize', resize);
  resize();
  document.addEventListener('contextmenu', (e) => {
    if (state.screenMode === 'play') e.preventDefault();
  });
  document.addEventListener('keydown', (e) => {
    const k = e.code;
    if (e.repeat && ['Escape', 'KeyP', 'KeyB', 'KeyE'].includes(k)) return;
    if (state.screenMode !== 'play') {
      if (
        (k === 'Escape' && state.screenMode !== 'home' && state.screenMode !== 'loading') ||
        (k === 'KeyB' && state.screenMode === 'shop') ||
        (k === 'KeyP' && state.screenMode === 'pause')
      ) {
        e.preventDefault();
        closePanel();
      }
      return;
    }
    if (!['F11', 'F12'].includes(k)) e.preventDefault();
    keys.add(k);
    if (e.repeat) return;
    if (k === 'Escape' || k === 'KeyP') {
      modal('pause');
      return;
    }
    if (k === 'KeyB') {
      if (inBuy()) modal('shop');
      else note('Compre na base nos primeiros 22 segundos');
      return;
    }
    if (!state.me.hp || state.phase !== 'live') return;
    if (k.startsWith('Digit') && +k[5] >= 1 && +k[5] <= 5) {
      let slot = +k[5];
      if (!state.me.bag[slot] || (slot === 4 && !state.me.bag[4].length))
        note('Compartimento vazio. Use B na base.');
      else if (!state.me.action) equip(state.me, slot);
    }
    if (k === 'Digit6') useShield(state.me);
    if (k === 'KeyM') consumeMed(state.me);
    if (k === 'KeyR') reload(state.me);
    if (k === 'KeyH') state.tap = true;
    if (k === 'KeyF' && !state.me.action && !state.me.reload && !state.zoom)
      state.inspecting = state.inspecting ? 0 : 2.5;
    if (k === 'KeyG' && !state.me.action) dropActive();
    if (k === 'KeyE' && !canAct(state.me) && !tryCase(state.me)) pickUp();
    const grenadeKey = {
      KeyQ: 'flash',
      KeyZ: 'he',
      KeyX: 'smoke',
      KeyC: state.side ? 'molotov' : 'inc',
      KeyV: 'decoy',
    }[k];
    if (grenadeKey && !state.me.action) {
      const a = state.me.bag[4],
        i = a.indexOf(grenadeKey);
      if (i < 0) note('Sem ' + guns[grenadeKey].name, 1);
      else {
        a.unshift(a.splice(i, 1)[0]);
        state.me.slot = 3;
        equip(state.me, 4);
      }
    }
  });
  document.addEventListener('keyup', (e) => keys.delete(e.code));

  document.addEventListener('mousemove', (e) => {
    if (
      state.screenMode === 'play' &&
      performance.now() > state.ignoreMouse &&
      (state.pointer || state.drag || e.buttons === 0) &&
      Math.abs(e.movementX) + Math.abs(e.movementY) < 520
    )
      turn(e.movementX, e.movementY);
  });
  view.addEventListener('mousedown', (e) => {
    if (state.screenMode !== 'play') return;
    e.preventDefault();
    state.drag = true;
    if (!state.pointer) lock();
    if (!state.me.hp) {
      for (let i = 1; i <= state.squad; i++) {
        let u = state.players[state.side * state.squad + ((state.watch + i) % state.squad)];
        if (u.hp) {
          state.watch = u.i;
          break;
        }
      }
      return;
    }
    if (e.button === 0) state.mouseDown = state.tap = true;
    if (e.button === 2 && !state.me.shieldUp && !state.me.reload && !state.me.swap) {
      state.inspecting = 0;
      const w = state.me.bag[state.me.slot],
        g = guns[state.me.id];
      if (g.optic) state.zoom = g.optic === 6 ? (state.zoom + 1) % 3 : state.zoom ? 0 : 3;
      if (g.silencer) {
        w.sil = !w.sil;
        state.me.swap = 0.31;
        sound('equip');
        note(w.sil ? 'Silenciador instalado' : 'Silenciador removido', 1);
      }
      if (g.burst && !state.me.pending) {
        w.burst = !w.burst;
        note(w.burst ? 'Rajada de 3 disparos' : 'Semiautomático', 1);
        sound('equip');
      }
    }
  });
  document.addEventListener('mouseup', (e) => {
    state.drag = false;
    if (e.button === 0) state.mouseDown = false;
  });
}
export { installInput, lock, release, turn };
