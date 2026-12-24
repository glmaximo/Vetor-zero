import { $, inZone, keys, state } from './Context.js';
import { pressKey, secondary, spectateNext, turn } from './InputManager.js';
import { nearDrop } from './ObjectPool.js';
import { nearDoor, radarCharge } from '../maps/TacticalMap.js';
import { canAct } from '../missions/MissionManager.js';
// Cada dedo conserva a sua função até pointerup ou pointercancel.
const touch = { x: 0, z: 0, dx: 0, dy: 0, sprint: false, silent: false },
  fingers = new Map();
const touchEnabled = () => $('mobile').checked;
function releaseTouch() {
  fingers.clear();
  Object.assign(touch, { x: 0, z: 0, dx: 0, dy: 0, sprint: false, silent: false });
  document.querySelectorAll('#pad .on').forEach((b) => b.classList.remove('on'));
  if ($('stick')) $('stick').style.transform = '';
}
function touchFrame(dt) {
  if (!touchEnabled()) return;
  const k = 1 - Math.exp(-dt * 52),
    gain = (+$('touchSense').value / 100) * 2.24;
  turn(touch.dx * k * gain, touch.dy * k * gain);
  touch.dx *= 1 - k;
  touch.dy *= 1 - k;
  const b = $('context');
  const title = !state.me.hp
    ? 'Trocar'
    : canAct(state.me)
      ? state.side
        ? 'Plantar'
        : 'Desarmar'
      : state.missionId === 3 && inZone(state.me, radarCharge, 3)
        ? 'Carga'
        : nearDoor(state.me)?.locked
          ? 'Trancada'
          : nearDoor(state.me)
            ? nearDoor(state.me).open
              ? 'Fechar'
              : 'Abrir'
            : nearDrop()
              ? 'Coletar'
              : state.missionId === 6
                ? 'Ação'
                : 'Inspec.';
  if (b.textContent !== title) b.textContent = title;
}
function installTouch() {
  const pad = $('pad');
  const actions = [
    ['fire', '◎', 'fire'],
    ['fireL', '◎', 'fire'],
    ['scope', 'ADS', 'ads'],
    ['jump', '↑', 'Space'],
    ['crouch', '↓', 'ControlLeft'],
    ['change', 'R', 'KeyR'],
    ['leanL', 'Q', 'KeyQ'],
    ['leanR', 'E', 'KeyE'],
    ['context', 'Ação', 'KeyF'],
    ['buy', 'Loja', 'KeyB'],
    ['board', 'Placar', 'Tab'],
    ['pauseTouch', 'Ⅱ', 'KeyP'],
    ['primary', '1', 'Digit1'],
    ['secondary', '2', 'Digit2'],
    ['knife', '3', 'Digit3'],
    ['grenade', '4 ↻', 'Digit4'],
    ['electric', '5', 'Digit5'],
    ['block', '6', 'Digit6'],
    ['law', '7', 'Digit7'],
    ['med', '+', 'KeyM'],
    ['drop', 'G', 'KeyG'],
    ['steady', 'Fôlego', 'ShiftLeft'],
  ];
  for (let [id, title, k] of actions) {
    const b = document.createElement('button');
    b.id = id;
    b.textContent = title;
    b.dataset.key = k;
    b.setAttribute('aria-label', title + ' ' + k);
    pad.append(b);
  }
  function moveFinger(e) {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    if (f.k === 'stick') {
      const u = (e.clientX - f.cx) / f.r,
        v = (e.clientY - f.cy) / f.r,
        m = Math.max(1, Math.hypot(u, v));
      touch.x = u / m;
      touch.z = v / m;
      touch.sprint = v < -1.15;
      touch.silent = Math.hypot(u, v) < 0.55;
      $('stick').style.transform = 'translate(' + touch.x * f.r + 'px,' + touch.z * f.r + 'px)';
      $('joy').classList.toggle('on', touch.sprint);
    } else if (f.k === 'aim' || f.k === 'fire') {
      touch.dx += e.clientX - f.x;
      touch.dy += e.clientY - f.y;
    }
    f.x = e.clientX;
    f.y = e.clientY;
  }
  pad.onpointerdown = (e) => {
    if (state.screenMode !== 'play') return;
    e.preventDefault();
    const el = e.target.closest('[data-key]') || pad;
    const k = el.dataset.key || 'aim',
      f = { k, el, x: e.clientX, y: e.clientY };
    el.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, f);
    if (!state.me.hp && k !== 'Tab' && k !== 'KeyP') {
      spectateNext();
      return;
    }
    if (k === 'stick') {
      const r = el.getBoundingClientRect();
      Object.assign(f, { cx: r.left + r.width / 2, cy: r.top + r.height / 2, r: r.width * 0.4 });
      moveFinger(e);
      return;
    }
    if (k === 'aim') return;
    if (['ControlLeft', 'KeyQ', 'KeyE', 'Tab', 'ShiftLeft'].includes(k)) {
      if (k === 'KeyQ' || k === 'KeyE') {
        keys.delete(k === 'KeyQ' ? 'KeyE' : 'KeyQ');
        $(k === 'KeyQ' ? 'leanR' : 'leanL').classList.remove('on');
      }
      keys.has(k) ? keys.delete(k) : keys.add(k);
      el.classList.toggle('on', keys.has(k));
      return;
    }
    el.classList.add('on');
    if (k === 'fire') {
      state.mouseDown = state.tap = true;
      if (touch.sprint && !Array.from(fingers.values()).some((a) => a.k === 'stick')) {
        touch.z = 0;
        $('joy').classList.remove('on');
      }
      touch.sprint = false;
    } else if (k === 'ads') secondary();
    else {
      keys.add(k);
      pressKey(k);
    }
  };
  pad.onpointermove = moveFinger;
  pad.onlostpointercapture =
    pad.onpointerup =
    pad.onpointercancel =
      (e) => {
        const f = fingers.get(e.pointerId);
        if (!f) return;
        fingers.delete(e.pointerId);
        const k = f.k;
        if (k === 'stick') {
          touch.x = 0;
          touch.z = touch.sprint ? -1 : 0;
          touch.silent = false;
          $('stick').style.transform = '';
          if (!touch.sprint) $('joy').classList.remove('on');
        } else if (!['ControlLeft', 'KeyQ', 'KeyE', 'Tab', 'ShiftLeft'].includes(k)) {
          f.el.classList.remove('on');
          keys.delete(k);
          if (k === 'fire') state.mouseDown = Array.from(fingers.values()).some((a) => a.k === 'fire');
        }
      };
  $('fullTouch').onclick = () => $('screen').click();
}

export { installTouch, releaseTouch, touch, touchEnabled, touchFrame };
