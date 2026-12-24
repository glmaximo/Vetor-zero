import { PI, TAU, canvas, clouds, decoys, dist, sites, solids, state } from '../core/Context.js';
import { touchEnabled } from '../core/MobileControls.js';
import { clear } from '../core/Physics.js';
import { operationMarkers } from '../missions/MissionManager.js';
// Interface desenhada em coordenadas lógicas, independente da resolução 3D.

function radarBackground(k) {
  const sheet = canvas(400),
    b = sheet.getContext('2d');
  b.scale(2, 2);
  b.translate(100, 100);
  b.fillStyle = '#0c141de6';
  b.fillRect(-100, -100, 200, 200);
  b.fillStyle = '#ffffff0d';
  for (let i = -112; i <= 112; i += 20) {
    b.fillRect(i * k, -99, 1, 198);
    b.fillRect(-99, i * k, 198, 1);
  }
  for (const q of solids)
    if (q.base < 1.8 && !q.broken && !q.open) {
      b.fillStyle = q.h > 2 ? '#53606a' : '#35424c';
      b.fillRect(k * q.x0, k * q.z0, q.w * k, q.d * k);
    }
  return sheet;
}

function drawRadar(p, calloutName, tone, white, c, rect, label, circle, line) {
  // Radar norte fixo
  const cx = 121,
    cy = 120,
    k = 0.75;
  c.save();
  if (touchEnabled()) {
    c.scale(0.81, 0.81);
  }
  c.save();
  c.beginPath();
  c.arc(cx, cy, 99, 0, TAU);
  c.clip();
  if (!state.radarMap) state.radarMap = radarBackground(k);
  c.drawImage(state.radarMap, cx - 100, cy - 100, 200, 200);
  if ([1, 2, 7, 8].includes(state.missionId))
    for (let [j, a] of sites.entries()) {
      rect(cx + (a.x - 4.5) * k, cy + (a.z - 4) * k, 9 * k, 8 * k, '#d9782c62');
    }
  for (let a of state.players) {
    if (!a.hp || a === p || (a.side !== state.me.side && state.now - a.spotted > 1.1)) continue;
    circle(
      cx + (a.side === state.me.side ? a.x : a.lastX) * k,
      cy + (a.side === state.me.side ? a.z : a.lastZ) * k,
      3.6,
      a.side === state.me.side ? tone : '#ff5244',
    );
  }
  for (let a of decoys)
    if (a.until > state.now && a.owner.side !== state.side && a.ping >= 0 && state.now - a.ping < 0.66)
      circle(cx + a.pos.x * k, cy + a.pos.z * k, 4, '#ff5244');
  for (let f of clouds) circle(cx + k * f.pos.x, cy + k * f.pos.z, k * f.radius, '#8b929dc7');
  for (let [q, txt] of operationMarkers()) {
    const xx = cx + k * q.x,
      yy = cy + k * q.z;
    rect(xx - 4, yy - 4, 8, 8, '#ffbd45');
    label(txt[0], xx + 9, yy, 15, '#ffd389');
  }
  if (
    state.bomb.pos &&
    (state.side ||
      state.bomb.planted ||
      (dist(p, state.bomb.pos) < 12 && clear(state.camera.position, state.bomb.pos, false)))
  ) {
    const sx = cx + state.bomb.pos.x * k,
      sy = cy + state.bomb.pos.z * k;
    rect(
      sx - 10,
      sy - 7,
      20,
      14,
      state.bomb.planted && Math.floor(state.now * 4) % 2 ? '#ff3e2c' : '#ffb140',
    );
    label('C4', sx, sy, 12, '#161a1f');
  }
  c.translate(cx + p.x * k, cy + p.z * k);
  c.rotate(-p.yaw);
  c.beginPath();
  c.moveTo(0, 0);
  let fov = Math.atan(Math.tan((state.camera.fov * PI) / 360) * state.camera.aspect);
  c.arc(0, 0, 53, -PI / 2 - fov, -PI / 2 + fov);
  c.fillStyle = '#ffffff26';
  c.fill();
  c.beginPath();
  c.moveTo(0, -8);
  c.lineTo(6, 6);
  c.lineTo(0, 3);
  c.lineTo(-6, 6);
  c.closePath();
  c.fillStyle = white;
  c.fill();
  c.restore();
  c.beginPath();
  c.arc(cx, cy, 99, 0, TAU);
  c.strokeStyle = '#dbe4ef99';
  c.lineWidth = 1.6;
  c.stroke();
  label(calloutName, cx, 236, 18);
  if ([1, 2, 7, 8].includes(state.missionId))
    label(
      'A ' + Math.ceil(dist(p, sites[0])) + ' m    B ' + Math.ceil(dist(p, sites[1])) + ' m',
      cx,
      258,
      14,
      '#ffca82',
      'center',
      'Mono',
    );
  c.restore();
}
export { drawRadar };
