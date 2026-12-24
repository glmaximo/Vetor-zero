import {
  $,
  PI,
  TAU,
  clamp,
  colors,
  ctx,
  dist,
  eye,
  inBuy,
  keys,
  point,
  sides,
  state,
} from '../core/Context.js';
import { touchEnabled } from '../core/MobileControls.js';
import { nearDrop, spot } from '../core/ObjectPool.js';
import { clear } from '../core/Physics.js';
import { callout, nearDoor } from '../maps/TacticalMap.js';
import { canAct, dossier, objectiveLabel, operationMarkers } from '../missions/MissionManager.js';
import { weaponArt } from './BuyMenu.js';
import { drawRadar } from './Radar.js';
import { durationFor, guns, hasRounds } from '../weapons/WeaponCatalog.js';
function paintHud(p, dt) {
  const c = ctx,
    w = state.W / state.scale,
    h = state.H / state.scale,
    x = w * 0.5,
    y = h * 0.5,
    white = '#fffdfa',
    orange = '#ff843a',
    mint = '#9dffbf',
    base = '#0a1019d9',
    tone = colors[state.me.side],
    calloutName = callout(p);
  c.setTransform(state.scale, 0, 0, state.scale, 0, 0);
  c.clearRect(0, 0, w, h);
  function rect(x, y, w, h, col = base) {
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
  }
  function label(t, x, y, n = 17, col = white, a = 'center', font = 'Cond') {
    c.font = (font === 'Cond' ? '700 ' : font === 'UI' ? '600 ' : '500 ') + n + 'px ' + font + ', sans-serif';
    c.textAlign = a;
    c.textBaseline = 'middle';
    c.fillStyle = col;
    if (state.lightMode) {
      if ((a === 'center' && n === 15) || t === calloutName) {
        c.fillStyle = '#10161cdd';
        c.fillText(t, x + 1, y + 1);
        c.fillStyle = col;
      }
      c.fillText(t, x, y);
    } else {
      c.shadowColor = '#000a';
      c.shadowBlur = 3;
      c.fillText(t, x, y);
      c.shadowBlur = 0;
    }
  }
  function circle(x, y, r, v) {
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fillStyle = v;
    c.fill();
  }
  function line(x, y, u, v, color, l = 1) {
    c.strokeStyle = color;
    c.lineWidth = l;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(u, v);
    c.stroke();
  }
  state.damageFade = Math.max(0, state.damageFade - dt);
  state.hitFade = Math.max(0, state.hitFade - dt);
  state.flashWhite = Math.max(0, state.flashWhite - dt);
  if (state.damageFade > 0) {
    let g = c.createRadialGradient(x, y, h * 0.25, x, y, w * 0.56);
    g.addColorStop(0, '#ab000000');
    g.addColorStop(1, 'rgba(210,15,0,' + state.damageFade * 1.65 + ')');
    rect(0, 0, w, h, g);
    c.save();
    c.translate(x, y);
    c.rotate(state.hurtDir + p.yaw - state.hurtYaw);
    c.globalAlpha = clamp(state.damageFade * 2.4, 0, 1);
    c.fillStyle = '#f33a2588';
    c.beginPath();
    c.arc(0, 0, 98, -1.98, -1.16);
    c.lineTo(0, -69);
    c.fill();
    c.strokeStyle = '#fc503d';
    c.lineWidth = 4;
    c.beginPath();
    c.arc(0, 0, 96, -1.98, -1.16);
    c.stroke();
    c.restore();
  }
  if (p.suppression > 0.01) {
    let q = c.createRadialGradient(x, y, h * 0.1, x, y, h * 0.72);
    q.addColorStop(0, '#0000');
    q.addColorStop(1, 'rgba(31,25,20,' + p.suppression * 0.87 + ')');
    rect(0, 0, w, h, q);
  }
  if (state.zoom) {
    let r = h * 0.331;
    const glass = c.createRadialGradient(x, y, r * 0.61, x, y, r);
    glass.addColorStop(0, '#00698d00');
    glass.addColorStop(0.92, '#1a444536');
    glass.addColorStop(1, '#071920b0');
    circle(x, y, r, glass);
    if (state.zoom !== 3) {
      line(x - r, y, x + r, y, '#121212', 1.1);
      line(x, y - r, x, y + r, '#121212', 1.1);
      for (let i = -8; i <= 8; i++) {
        let k = r * i * 0.098;
        line(x + k, y - 3, x + k, y + 3, '#111');
        line(x - 3, y + k, x + 3, y + k, '#111');
      }
    } else {
      circle(x, y, 8, '#ef473238');
      line(x - 36, y, x - 12, y, '#561e1999', 1.6);
      line(x + 12, y, x + 36, y, '#561e1999', 1.6);
    }
    circle(x, y, 2, '#ff3826');
    label(state.zoom === 3 ? '1,5×' : state.zoom === 1 ? '2,5×' : '6×', x, y + r - 22, 14);
  } else if (p.hp) {
    const n = +$('size').value,
      r = 4 + p.speed * 1.67 + p.chain * 0.69 + (p.ground ? 0 : 13),
      col = $('color').value;
    for (let j of [-1, 1])
      for (let i = 0; i < 2; i++) {
        const l = i ? 2 : 4,
          a = i ? col : '#081511ce';
        line(x + r * j, y, x + (r + n) * j, y, a, l);
        line(x, y + r * j, x, y + (r + n) * j, a, l);
      }
    circle(x, y, 1, col);
  }
  if (state.hitFade)
    for (let a of [-1, 1])
      for (let b of [-1, 1])
        line(x + a * 6, y + b * 6, x + a * 13, y + b * 13, state.hitHead ? orange : white, 2.4);
  // Marcação dos aliados e dos alvos visíveis.
  for (let a of state.players) {
    if (
      !a.hp ||
      a === p ||
      ((a.side !== state.me.side || state.camera.position.distanceToSquared(eye(a)) > 196) &&
        !clear(state.camera.position, eye(a)))
    )
      continue;
    let s = point(a, 2.12 - a.duck * 0.48).project(state.camera);
    if (s.z > 1 || s.z < 0 || Math.abs(s.x) > 0.99 || Math.abs(s.y) > 0.99) continue;
    if (a.side !== state.me.side) {
      if (!state.flashWhite) spot(a);
      if (a.glint > state.now && !a.blind && state.missionId === 5) {
        const pos = eye(a).project(state.camera),
          gx = x + pos.x * x,
          gy = y - pos.y * y;
        let q = c.createRadialGradient(gx, gy, 0, gx, gy, 11);
        q.addColorStop(0, 'white');
        q.addColorStop(0.23, '#ffedbd');
        q.addColorStop(1, '#ffc28400');
        circle(gx, gy, 11, q);
        line(gx - 12, gy, gx + 12, gy, '#fffadfa3');
      }
      continue;
    }
    if (state.zoom) continue;
    const u = x + s.x * x,
      v = y - s.y * y;
    if ((u < 224 && v < 275) || (Math.abs(u - x) < 57 && Math.abs(v - y) < 30)) continue;
    label(a.name + ' · ' + Math.ceil(a.hp), u, v - 14, 15, tone);
    label('◇', u, v, 12, tone);
  }

  drawRadar(p, calloutName, tone, white, c, rect, label, circle, line);
  const secs = Math.max(0, Math.ceil(state.bomb.planted ? state.bomb.left : state.clock)),
    time = Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0');
  rect(x - 140, 18, 280, 54);
  rect(x - 159, 72, 318, 24, '#111820b0');
  label(objectiveLabel(), x, 84, 12, '#dee6ee', 'center', 'Mono');
  label(time, x, 44, 32, state.bomb.planted || secs < 15 ? '#ff6141' : white);
  for (let s of [0, 1]) {
    const sign = s ? 1 : -1,
      u = x + sign * 83;
    rect(x + sign * 138 - 2, 18, 4, 54, colors[s]);
    label(sides[s], x + sign * 110, 39, 20, colors[s]);
    label(
      state.missionId === 10 ? Math.floor(state.objectiveState.points[s]) : state.score[s],
      x + sign * 65,
      39,
      31,
      colors[s],
    );
    const team = state.players.filter((a) => a.side === s && !a.dormant);
    team.forEach((a, i) => {
      const xx = x + sign * (155 + i * 25);
      rect(xx - 11, 23, 22, 31, '#111a26d8');
      if (a.hp) {
        circle(xx, 33, 4.9, colors[s]);
        rect(xx - 7, 39, 14, 7, colors[s]);
        rect(xx - 7, 48, 14 * Math.min(a.hp / 100, 1), 2, '#ecf4ff');
      } else label('×', xx, 38, 23, '#9fa3a9');
    });
  }
  const R = state.objectiveState;
  if (state.missionId === 4)
    for (let k = 0; k < 3; k++)
      rect(x - 77 + 52 * k, 96, 50, 4, k <= R.alerts ? ['#5bdead', '#ffc063', '#f45347'][R.alerts] : '#fff3');
  if ([7, 10, 3].includes(state.missionId) && Math.abs(R.hold) > 0.01) {
    rect(x - 90, 96, 180, 4);
    rect(
      x - 90,
      96,
      (180 * Math.abs(R.hold)) / (state.missionId === 3 ? 3 : state.missionId === 7 ? 8 : 5),
      4,
      R.hold < 0 ? colors[0] : orange,
    );
  }
  if (state.missionId === 6)
    label(
      R.cases
        .map(
          (a, i) =>
            'T' +
            (i + 1) +
            ' ' +
            (a.done ? '✓' : a.carrier ? 'EM MÃOS' : Math.ceil(dist(state.me, a.pos)) + ' m'),
        )
        .join('     '),
      x,
      110,
      14,
      '#ffca82',
      'center',
      'Mono',
    );
  if (state.me.hp && state.players.filter((a) => a.side === state.side && a.hp).length === 1)
    label(
      'CLUTCH   1 × ' + state.players.filter((a) => a.side !== state.side && a.hp).length,
      x,
      132,
      19,
      orange,
    );
  const bearing = Math.round(((((-p.yaw * 180) / PI) % 360) + 360) % 360);
  rect(x - 142, h - 48, 284, 32);
  label(
    ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(bearing / 45) % 8] +
      '  ' +
      bearing +
      '°    /    ' +
      calloutName,
    x,
    h - 31,
    16,
  );
  if (R.until > state.now && !state.zoom) {
    rect(x - 205, h - 166, 410, 25, '#0c1822db');
    label('RÁDIO    ' + R.comms, x, h - 153, 14, '#9fd6f9');
  }
  if (state.bomb.planted) {
    rect(x - 96, 100, 192, 27, '#9d281adc');
    label('C4 ATIVA   /   ' + (state.bomb.site ? 'B' : 'A'), x, 113, 17);
  }
  if ($('showfps').checked && state.fps > 0) {
    const fx = touchEnabled() ? w - 292 : w - 99;
    rect(fx, 11, 81, 23, '#0a1019b0');
    label(state.fps + ' FPS', fx + 71, 23, 13, '#d2ffda', 'right', 'Mono');
  }
  let j = 0;
  for (let a of state.feed)
    if (a.until > state.now) {
      const top = (touchEnabled() ? 83 : 41) + j++ * 33;
      rect(w - 303, top, 282, 28, '#10151de0');
      rect(w - 303, top, 3, 28, a.color);
      label(a.from, w - 289, top + 14, 17, a.color, 'left');
      label(a.to, w - 32, top + 14, 17, white, 'right');
      if (a.id !== 'c4') {
        weaponArt(a.id);
        c.drawImage(state.feedIcons[a.id], w - 217, top + 3, 70, 22);
      } else label('C4', w - 181, top + 14, 16, orange);
      if (a.noScope) {
        circle(w - 235, top + 14, 7, orange);
        circle(w - 235, top + 14, 5, base);
        line(w - 242, top + 21, w - 228, top + 7, orange, 2);
      }
      if (a.head) {
        const q = w - 117,
          v = top + 13;
        circle(q, v, 7, orange);
        circle(q, v, 5, base);
        circle(q, v, 2, orange);
        line(q, v - 10, q, v - 5, orange, 1.5);
        line(q - 10, v, q - 5, v, orange, 1.5);
        line(q + 5, v, q + 10, v, orange, 1.5);
        line(q, v + 5, q, v + 10, orange, 1.5);
      }
      if (a.wall) {
        let q = w - 141;
        rect(q, top + 6, 4, 16, '#ffd393');
        rect(q + 6, top + 6, 2, 16, '#ffd393');
        line(q - 6, top + 14, q + 14, top + 14, white, 2);
        line(q + 10, top + 10, q + 14, top + 14, white, 2);
        line(q + 10, top + 18, q + 14, top + 14, white, 2);
      }
    }
  // Recursos e arma
  rect(27, h - 92, 245, 64);
  rect(27, h - 92, 4, 64, tone);
  rect(27, h - 129, 122, 33);
  rect(28, h - 34, 243, 3, '#1e3037');
  rect(28, h - 34, (243 * p.stamina) / 100, 3, mint);
  const cy = h - 65 + (p.duck > 0.5 ? 6 : 0),
    cx = 140;
  circle(cx, cy - 11, 3.1, mint);
  line(cx, cy - 6, cx - 2, cy + 1, mint, 2);
  line(cx - 2, cy + 1, cx + 4, cy + (p.duck > 0.5 ? 1 : 8), mint, 2);
  line(cx + 4, cy + (p.duck > 0.5 ? 1 : 8), cx + 4, h - 54, mint, 2);
  line(cx - 2, cy + 1, cx - 6, h - 54, mint, 2);
  label('$ ' + state.me.money, 41, h - 112, 21, mint, 'left', 'Mono');
  for (let i = 0; i < 2; i++) {
    let a = i ? p.armor : p.hp,
      bx = 47 + i * 114,
      v = i ? tone : a < 30 ? '#ff6358' : white;
    if (!i) {
      rect(bx, h - 68, 20, 6, v);
      rect(bx + 7, h - 75, 6, 20, v);
    } else {
      c.beginPath();
      c.moveTo(bx, h - 74);
      c.lineTo(bx + 19, h - 74);
      c.lineTo(bx + 17, h - 60);
      c.lineTo(bx + 9, h - 54);
      c.lineTo(bx + 2, h - 60);
      c.closePath();
      c.fillStyle = v;
      c.fill();
    }
    label(Math.ceil(a), bx + 31, h - 66, 32, v, 'left');
    rect(bx, h - 43, 91, 4, '#ffffff26');
    rect(bx, h - 43, 0.91 * Math.min(a, 100), 4, v);
  }
  rect(w - 270, h - 92, 243, 64);
  rect(w - 31, h - 92, 4, 64, orange);
  const g = guns[p.id],
    ammo = p.bag[p.slot];
  label(
    p.id === 'usp' && !ammo.sil ? 'USP' : g.name.toUpperCase(),
    w - 250,
    h - 66,
    g.name.length > 9 ? 17 : 21,
    white,
    'left',
  );
  if (hasRounds(g)) {
    label(ammo.ammo, w - 117, h - 64, 36, ammo.ammo <= 4 ? '#ff9568' : white, 'right');
    for (let j = 0; j < Math.min(8, Math.ceil(ammo.reserve / g.mag)); j++)
      rect(w - 52 - j * 7, h - 46, 4, 10, j * g.mag + g.mag > ammo.reserve ? '#8294a6' : white);
    label('/ ' + ammo.reserve, w - 105, h - 60, 18, '#c5cbd3', 'left', 'Mono');
  }
  label(
    p.shieldUp
      ? 'ESCUDO ATIVO'
      : p.reload
        ? 'RECARREGANDO'
        : (p.id === 'awp' || p.id === 'scout') && p.wait > 0.2
          ? 'FERROLHO'
          : ammo.burst
            ? 'RAJADA  •  3'
            : g.silent || ammo.sil
              ? 'SILENCIADA'
              : g.auto
                ? 'AUTOMÁTICO'
                : p.slot === 2
                  ? 'SEMIAUTOMÁTICA'
                  : p.slot === 4
                    ? 'ARREMESSAR'
                    : '',
    w - 249,
    h - 42,
    11,
    '#c6d1d8',
    'left',
    'Mono',
  );
  for (let i = 1; i <= 5; i++) {
    let bx = w - 269 + (i - 1) * 49;
    rect(bx, h - 126, 45, 29, i === p.slot ? orange : base);
    label(
      String(i) + (i === 4 ? ' ×' + p.bag[4].length : ''),
      bx + 22,
      h - 111,
      15,
      i === p.slot ? '#15191c' : p.bag[i] ? '#fff' : '#858c94',
    );
  }
  if (p.bag[7]) label('7 • M72', w - 78, h - 146, 16, orange);
  if (p.helmet || p.kit) {
    rect(154, h - 129, 118, 33);
    label(
      [p.helmet ? 'CAPACETE' : '', p.kit ? 'KIT' : ''].filter(Boolean).join(' + '),
      213,
      h - 112,
      14,
      tone,
    );
  }
  if (p.med || p.shield) {
    rect(27, h - 163, 206, 28);
    label(
      [p.med ? 'M   MEDI-SHOT' : '', p.shield ? '6   ESCUDO' : ''].filter(Boolean).join('   /   '),
      40,
      h - 149,
      14,
      mint,
      'left',
    );
  }
  if (state.bomb.owner === p) {
    const bx = p.helmet || p.kit ? 282 : 155;
    rect(bx, h - 129, 56, 33, '#ed6824');
    label('C4', bx + 28, h - 112, 21);
  }
  function banner(msg, yy, color = white) {
    if (touchEnabled() && yy >= h - 78) yy = h - 127;
    c.font = '600 17px UI';
    let a = c.measureText(msg).width + 44;
    rect(x - a / 2, yy - 19, a, 38, '#10151de2');
    label(msg, x, yy, 17, color, 'center', 'UI');
  }
  if (!state.zoom && state.phase === 'live')
    for (let [pos, txt] of operationMarkers()) {
      if (pos === p) continue;
      const uv = point(pos, 1.34).project(state.camera);
      if (uv.z < 0 || uv.z > 1 || Math.abs(uv.x) > 0.9 || Math.abs(uv.y) > 0.84) continue;
      const px = x + uv.x * x,
        py = y - uv.y * y - (Math.abs(uv.x) < 0.17 && Math.abs(uv.y) < 0.15 ? 68 : 0);
      rect(px - 59, py - 13, 118, 26);
      label(txt + ' · ' + Math.ceil(dist(p, pos)) + ' m', px, py, 14, '#ffca82');
    }
  if (state.frozen > 0)
    banner(
      (state.missionId === 7 && state.round > 1 ? 'Próxima onda em ' : 'Início em ') +
        Math.ceil(state.frozen),
      h * 0.31,
    );
  if (state.noticeTime > state.now && state.phase === 'live') banner(state.notice, 148, tone);
  if (!state.me.hp)
    banner(
      state.missionId === 10 && state.phase === 'live'
        ? 'Retorno em ' + Math.ceil(state.me.respawn - state.now) + ' s'
        : p === state.me
          ? 'Eliminado'
          : 'Assistindo a ' + p.name + '   •   Clique para trocar',
      h - 74,
      tone,
    );
  else if (state.me.action > 0) {
    banner(state.side ? 'Plantando C4' : 'Desarmando C4', h * 0.65);
    rect(x - 120, h * 0.65 + 24, 240, 5);
    rect(x - 120, h * 0.65 + 24, (240 * p.action) / durationFor(p), 5, orange);
  } else if (canAct(state.me))
    banner(
      state.side
        ? 'Segure F para plantar a C4'
        : 'Segure F para desarmar a C4 em ' + durationFor(state.me) + ' s',
      h - 74,
    );
  else if (
    state.missionId === 6 &&
    !state.side &&
    state.objectiveState.cases.some(
      (a) => !a.done && !a.carrier && dist(state.me, a.pos) < 1.6 && Math.abs(state.me.y - a.pos.y) < 0.94,
    )
  )
    banner('[ F ]   Recolher alvo', h - 64, mint);
  else if (nearDoor(state.me))
    banner(
      nearDoor(state.me).locked
        ? 'Trancada  /  Rompa a madeira com disparos'
        : nearDoor(state.me).open
          ? '[ F ]  Fechar porta'
          : '[ F ]  Abrir porta',
      h - 65,
      mint,
    );
  else if (nearDrop()) banner('[ F ]    Recolher ' + guns[nearDrop().w.id].name, h - 61, mint);
  else if (!touchEnabled() && inBuy() && state.phase === 'live')
    banner(
      state.missionId === 7 && state.round > 1
        ? '[ B ]    Reabastecer entre ondas'
        : state.missionId === 10
          ? '[ B ]    Arsenal livre'
          : '[ B ]    Comprar equipamento    •    ' + Math.ceil(22 - state.elapsed) + ' s',
      h - 61,
      '#ffc490',
    );
  else if (p.slot < 3 && !ammo.ammo && !p.reload)
    banner(ammo.reserve ? '[ R ]    Recarregar' : 'Sem munição', h - 62);
  if (state.phase === 'ended') {
    rect(x - 226, 131, 452, 90);
    rect(x - 226, 131, 452, 3, colors[state.winner]);
    label(
      state.missionId === 10 && state.score[0] === state.score[1]
        ? 'EMPATE'
        : sides[state.winner] + ' VENCEU A RODADA',
      x,
      165,
      32,
      colors[state.winner],
    );
    label(state.reason, x, 199, 17);
    if (state.mvp) {
      rect(x - 226, 221, 452, 44, '#171e26f5');
      rect(x - 226, 221, 452, 1, '#ffffff24');
      label('MVP', x - 192, 243, 18, '#ffbb5a');
      label(state.mvp.name + '  ' + state.mvp.why, x - 151, 243, 17, white, 'left', 'UI');
    }
  }
  if (keys.has('Tab')) {
    c.save();
    if (touchEnabled()) {
      c.translate(x, y - 18);
      c.scale(0.76, 0.76);
      c.translate(-x, -y);
    }
    const l = x - 335,
      t = y - 246;
    rect(l, t, 670, 492, '#0c1119f7');
    label(dossier().mode.toUpperCase(), l + 26, t + 30, 24, white, 'left');
    for (let [i, str] of ['ESTADO', 'DINHEIRO', 'K', 'A', 'D'].entries())
      label(str, l + [290, 399, 497, 559, 618][i], t + 31, 14, '#c9d5e1');
    for (let s of [0, 1]) {
      let top = t + 64 + s * 217,
        team = state.players.filter((a) => a.side === s),
        all = team.reduce((acc, a) => acc + a.money, 0);
      rect(l + 15, top - 12, 640, 29, s ? '#ff963414' : '#3896ef21');
      label(
        sides[s] + '   /   ' + team.filter((a) => a.hp).length + ' VIVOS',
        l + 30,
        top + 2,
        16,
        colors[s],
        'left',
      );
      if (s === state.side) label('$ ' + all, l + 399, top + 2, 15, mint, 'center', 'Mono');
      label(
        (state.missionId === 10 ? Math.floor(state.objectiveState.points[s]) : state.score[s]) + ' PTS',
        l + 618,
        top + 2,
        16,
        colors[s],
      );
      for (let [i, a] of team.entries()) {
        const b = top + 36 + i * (state.squad === 6 ? 28 : 34);
        rect(l + 15, b - 13, 640, state.squad === 6 ? 26 : 31, a === state.me ? '#ffffff20' : '#ffffff07');
        circle(l + 34, b, 3.6, a.hp ? colors[s] : '#6b727b');
        label(a.name, l + 56, b, 18, a.hp ? white : '#81858a', 'left');
        let carrier = state.bomb.owner === a && s === state.side;
        label(
          a.hp ? (carrier ? 'C4' : a.kit && s === state.side ? 'KIT' : 'VIVO') : 'FORA',
          l + 290,
          b,
          14,
          carrier ? orange : a.hp ? colors[s] : '#85898f',
        );
        label(a.side === state.side ? '$ ' + a.money : '—', l + 399, b, 14, white, 'center', 'Mono');
        label(a.kills, l + 497, b, 17);
        label(a.assists, l + 559, b, 17);
        label(a.deaths, l + 618, b, 17);
      }
    }
    c.restore();
  }
  if (state.flashWhite > 0)
    rect(0, 0, w, h, 'rgba(255,255,255,' + clamp(state.flashWhite * 0.78, 0, 1) + ')');
}
function showGrade() {
  const r = state.assessment,
    acc = r.hits / Math.max(1, r.shots),
    hs = r.heads / Math.max(1, r.hits),
    time = r.saved / state.round;
  const won = state.missionId === 7 ? !state.score[1] : state.score[state.side] > state.score[1 - state.side];
  const total = Math.round(
    35 * Math.min(acc / 0.56, 1) +
      20 * Math.min(hs / 0.44, 1) +
      20 * time +
      25 * Math.max(0, 1 - r.hurt / (state.round * 145)),
  );
  const rank = won && total >= 83 ? 'S' : won && total >= 68 ? 'A' : total >= 47 ? 'B' : 'C';
  $('grade').innerHTML =
    '<strong>' +
    rank +
    '</strong><div>AVALIAÇÃO TÁTICA · ' +
    total +
    ' / 100<br>Precisão ' +
    Math.round(acc * 100) +
    '%　·　Cabeça ' +
    r.heads +
    '<br>' +
    (state.missionId === 10 ? 'Tempo ao dominar ' : 'Tempo restante ') +
    Math.round(time * 100) +
    '%　·　Dano sofrido ' +
    r.hurt +
    '</div>';
}

export { paintHud, showGrade };
