import { sound } from '../audio/SpatialAudio.js';
import { PI, V, canvas, dist, lerp, note, point, pr, ramps, rnd, solids, state } from '../core/Context.js';
import { pbr, tex } from '../core/Engine.js';
import { particle } from '../core/ObjectPool.js';
import { addBox, initCollisionGrid, terrain } from '../core/Physics.js';
import { T } from '../core/Three.js';
import { heardEvent, initNav } from '../entities/BotAI.js';
import {
  ball,
  box,
  cyl,
  group,
  landscape,
  mesh,
  mountainRange,
  packMap,
  plantGrove,
  rod,
} from './MapBuilder.js';
import { joinColour } from '../weapons/Viewmodel.js';
// Estação Ártemis | planta em metros. Cada volume físico acompanha sua malha.
const panels = [],
  objectiveProps = [],
  doors = [],
  lamps = [],
  radarCharge = V(-18, 0, -12);
function makeMap() {
  const world = group(state.scene),
    M = state.mat;
  function tiled(g, m, x, y, z, w, h, d, t = 4) {
    let a = box(g, m, x, y, z, w, h, d),
      uv = a.geometry.attributes.uv;
    for (let i = 0; i < 24; i++) {
      uv.setXY(
        i,
        (uv.getX(i) * (i < 8 ? d : w)) / t + 0.14,
        (uv.getY(i) * (i >= 8 && i < 16 ? d : h)) / t + 0.03,
      );
    }
    return a;
  }
  function block(x, z, w, d, h, m = 'wall', y = 0, tag) {
    tiled(world, M[m], x, y + h / 2, z, w, h, d, m === 'metal' ? 2 : 4);
    return addBox(x, z, w, d, h, tag || m, y);
  }
  function plane(g, m, x, y, z, w, h, rx = 0, ry = 0) {
    let o = mesh(g, new T.PlaneGeometry(w, h), m, x, y, z, rx, ry);
    o.castShadow = false;
    return o;
  }
  function paint(g, s, x, y, z, w, h, color = '#fff6d6', bg = null) {
    const c = canvas(512, 256),
      t = c.getContext('2d');
    if (bg) {
      t.fillStyle = bg;
      t.fillRect(0, 0, 512, 256);
      t.strokeStyle = color;
      t.lineWidth = 6;
      t.strokeRect(10, 10, 492, 236);
    }
    t.font = '900 ' + (s.length < 4 ? 224 : 94) + 'px sans-serif';
    t.textAlign = 'center';
    t.textBaseline = 'middle';
    t.fillStyle = color;
    t.fillText(s, 256, 142, 484);
    t.globalCompositeOperation = 'destination-out';
    for (let j = 0; j < 5200; j++) {
      t.fillStyle = 'rgba(0,0,0,' + pr() * 0.85 + ')';
      t.fillRect(pr() * 512, pr() * 256, pr() * 6, pr() * 7);
    }
    return plane(
      g,
      pbr(0xffffff, 0, 1, { map: tex(c), transparent: true, depthWrite: false }),
      x,
      y,
      z,
      w,
      h,
    );
  }
  function crate(x, z, w = 1.6, y = 0) {
    const h = w * 0.92;
    block(x, z, w, w, h, 'wood', y);
    const f = group(world, x, y + h / 2, z);
    for (let k = 0; k < 4; k++) {
      const o = group(f, 0, 0, 0, (k * PI) / 2);
      for (let s of [-1, 1]) {
        box(o, M.darkWood, s * (w / 2 - 0.078), 0, w / 2 + 0.025, 0.153, h, 0.07);
        box(o, M.wood, 0, s * (h / 2 - 0.08), w / 2 + 0.035, w - 0.3, 0.16, 0.08);
        for (let v of [-1, 1])
          box(o, M.iron, s * (w / 2 - 0.08), v * (h / 2 - 0.13), w / 2 + 0.07, 0.155, 0.23, 0.038);
      }
      box(o, M.wood, 0, 0, w / 2 + 0.04, w * 1.03, 0.143, 0.08, 0, 0, (k % 2 ? 1 : -1) * 0.73);
      box(o, M.trim, w * 0.22, -0.08, w / 2 + 0.09, 0.23, 0.19, 0.012);
      for (let i = -3; i <= 3; i++)
        box(o, M.rope, w * 0.22 + i * 0.022, -0.08, w / 2 + 0.099, 0.01, 0.122, 0.009);
    }
  }
  function car(x, z) {
    let h = terrain(x, z);
    addBox(x, z, 1.74, 4.6, 2.1, 'metal', h);
    let g = group(world, x + 0.8, h + 1.08, z);
    g.rotation.z = PI / 2;
    box(g, M.metal, 0, 0.74, 0, 2.1, 0.6, 4.57, 0, 0, 0, 0.11);
    box(g, M.glass, 0, 1.25, 0, 1.9, 0.62, 2.55, 0, 0, 0, 0.15);
    box(g, M.sky, 0, 1.57, 0, 1.94, 0.13, 2.36, 0, 0, 0, 0.04);
    for (let i of [-1, 1]) {
      for (let j of [-1, 1]) {
        cyl(g, M.boot, i, 0.43, j * 1.45, 0.43, 0.27, 0, PI / 2, 20);
        cyl(g, M.iron, 1.15 * i, 0.43, j * 1.45, 0.25, 0.03, 0, PI / 2);
        box(g, j === 1 ? M.trim : M.red, 0.75 * i, 0.8, 2.28 * j, 0.42, 0.21, 0.09);
      }
      box(g, M.iron, i * 0.95, 1.26, 0, 0.06, 0.55, 0.12);
      box(g, M.iron, 0, 0.42, i * 2.29, 2.18, 0.18, 0.23);
      for (let a = 0; a < 4; a++) box(g, M.black, 0, 0.67 + 0.061 * a, 2.29 * i, 0.92, 0.032, 0.048);
    }
  }
  function panel(x, y, z, w, h, material, across = false) {
    const d = 0.11,
      b = addBox(x, z, across ? d : w, across ? w : d, h, material, y),
      root = group(state.scene, x, y, z, across ? PI / 2 : 0);
    b.object = root;
    b.breakable = true;
    b.integrity = b.maxHP = material === 'glass' ? 1 : material === 'vent' ? 30 : 62;
    panels.push(b);
    if (material === 'vent') {
      for (let j = 0; j < 10; j++) box(root, M.iron, 0, (h * (j + 0.5)) / 10, 0, w, h * 0.058, 0.09, 0.33);
      for (let j of [-1, 1]) box(root, M.dark, j * (w * 0.48), h * 0.5, 0, 0.08, h, 0.12);
    } else {
      let m =
        material === 'wood'
          ? M.wood
          : new T.MeshBasicMaterial({ color: 0xb5e3ff, transparent: true, opacity: 0.32, depthWrite: false });
      box(root, m, 0, h / 2, 0, w, h, d);
      if (material === 'wood')
        for (let j of [0.23, 0.78]) box(root, M.darkWood, 0, h * j, 0, w, 0.113, 0.147);
    }
    if (material === 'vent' || material === 'wood') {
      const m = (material === 'vent' ? M.iron : M.wood).clone();
      m.color.set(0xffffff);
      m.vertexColors = true;
      joinColour(root, m).userData.fixed = false;
    }
    root.traverse((o) => {
      o.castShadow = false;
    });
  }
  function deck(x, z, w, d, h = 4) {
    block(x, z, w, d, 0.23, 'metal', h - 0.23).deck = true;
  }
  function stairs(x, z, w, h = 4) {
    const d = h * 2;
    ramps.push({ x, z0: z, z1: z + d, d, w, h, material: 'metal' });
    for (let i = 0; i < h * 5; i++) box(world, M.iron, x, h - 0.1 - 0.2 * i, z + 0.2 + i * 0.4, w, 0.2, 0.42);
    for (const a of [-1, 1]) {
      const u = x + (a * w) / 2;
      rod(world, M.brass, V(u, h + 1, z), V(u, 1, z + d), 0.052);
      for (let j = 0; j <= 4; j++)
        box(world, M.dark, u, h * (1 - j / 4) + 0.44, z + (d * j) / 4, 0.08, 1.1, 0.08);
    }
  }
  function bags(x, z, y, n = 4) {
    addBox(x, z, n, 0.73, 1.07, 'sand', y);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 4; j++)
        box(
          world,
          j % 2 ? M.olive : M.tan,
          x + i - (n - 1) / 2 + ((j % 2) - 0.5) * 0.15,
          y + 0.14 + j * 0.257,
          z + pr() * 0.08,
          1,
          0.295,
          0.69,
          0,
          pr() * 0.1,
          0,
          0.12,
        );
  }
  function entry(x, y, z) {
    const door = addBox(x, z, 3.6, 0.21, 2.92, 'wood', y),
      g = group(state.scene, x, y, z);
    box(g, M.wood, 0, 1.45, 0, 3.6, 2.9, 0.2);
    for (let j of [-1, 1]) {
      box(g, M.iron, 0, 1.45 + j * 1.08, 0, 3.6, 0.15, 0.238);
      box(g, M.brass, -1.33, 1.25, j * 0.14, 0.45, 0.07, 0.09);
      box(world, M.dark, x + 1.85 * j, y + 1.46, z, 0.14, 3, 0.5);
    }
    Object.assign(door, { door: true, object: g, maxHP: 94, integrity: 94, breakable: true, open: false });
    panels.push(door);
    doors.push(door);
  }
  function bunker(x, b) {
    const label = b ? 'B' : 'A';
    for (let f = 0; f < 2; f++) {
      let y = f * 4;
      for (let s of [-1, 1]) {
        block(x + 12 * s, -82, 0.5, 24, 4, 'brick', y);
        // Fachadas, entrada principal, flanco e janelas de observação.
        let z = -82 + 12 * s;
        for (let [a, l] of [
          [-12, -9],
          [-5, -1.8],
          [1.8, 5],
          [9, 12],
        ])
          block(x + (a + l) * 0.5, z, l - a, 0.45, 4, 'wall', y);
        block(x, z, 3.6, 0.45, 1.08, 'metal', y + 2.92);
        if (s > 0 && (!f || b)) entry(x, y, z);
        if (f && s < 0) block(x, z, 3.6, 0.45, 3, 'brick', y);
        for (let d of [-7, 7]) {
          if (!f && d < 0) {
            block(x + d, z, 4, 0.45, 1, 'stone', 3);
            continue;
          }
          block(x + d, z, 4, 0.45, 1, 'brick', y);
          block(x + d, z, 4, 0.45, 1, 'brick', y + 3);
          if (f && s > 0) panel(x + d, y + 1, z, 4, 2, 'glass');
          for (const j of [1, 3]) box(world, M.iron, x + d, y + j, z, 4, 0.12, 0.56);
        }
      }
      block(x - 4, -87, 0.5, 8, 3.76, 'metal', y);
      block(x + 4, -78, 0.4, 6, 3.76, 'metal', y);
      block(x - 7, -78, 5, 0.45, 3.76, 'brick', y);
      panel(x - 3, y, -78, 3, 2.85, 'wood');
      block(x + 3, -87, 5, 0.3, 3.76, 'metal', y);
      panel(x - 1, y, -87, 3, 2.15, 'vent');
      tiled(world, M.wood, x - 2, y + 0.013, -82, 19.95, 0.025, 23.6, 4);
      box(world, M.red, x - 1, y + 0.04, -82, 5, 0.014, 7);
      for (let d of [-1, 1]) {
        box(world, M.brass, x - 1 + d * 2.34, y + 0.051, -82, 0.056, 0.01, 6.8);
        box(world, M.brass, x - 1, y + 0.051, -82 + 3.36 * d, 4.7, 0.01, 0.057);
        for (let k = 0; k < 3; k++)
          box(world, M.tan, x - 1 + d * (2.03 - 0.2 * k), y + 0.05, -82, 0.06, 0.01, 6.35);
      }
      for (let z of [-90, -81, -74]) {
        const u = x + (z === -81 ? -2 : 2);
        box(world, M.dark, u, y + 3.4, z, 2.4, 0.15, 0.52);
        for (let d of [-1, 1]) box(world, M.iron, u + d, y + 3.6, z, 0.026, 0.42, 0.026);
        box(state.scene, new T.MeshBasicMaterial({ color: 0xffdf93 }), u, y + 3.31, z, 2.32, 0.054, 0.43);
        lamps.push(V(u, y + 3, z));
      }
      crate(x - 8, -84, 1.5, y);
      if (f) {
        // vitrine de troféus
        block(x - 6, -93, 7, 0.75, 1.2, 'darkWood', y);
        for (let k = -8; k <= -4; k++) {
          cyl(world, M.brass, x + k, y + 1.6, -93, 0.27, 0.45, 0, 0, 12, 0.066);
          cyl(world, M.brass, x + k, y + 1.35, -93, 0.063, 0.31);
          cyl(world, M.boot, x + k, y + 1.26, -93, 0.2, 0.12);
        }
      }
      if (f === b) {
        block(x + 2.6, -82, 1.6, 2.5, 1.41, 'metal', y);
        for (let i = -1; i <= 1; i++)
          cyl(world, M.terra, x + 2.6, y + 1.48, -82 + i * 0.71, 0.31, 1.1, 0, PI / 2);
        box(world, M.orange, x + 2.6, y + 1.12, -80.72, 0.84, 0.18, 0.09);
        paint(world, label, x - 3.73, y + 2, -77.75, 2, 1.65, '#ffbb54', '#242b30');
      }
      paint(world, f + 1 + 'F / ' + label, x + 3.38, y + 1.95, -69.75, 2.57, 1.52, '#ffddaa', '#1e292d');
    }
    deck(x - 2, -82, 20, 24);
    deck(x + 10, -90, 4, 8);
    deck(x + 10, -72, 4, 4);
    stairs(x + 10, -86, 3.96);
    block(x, -82, 25, 25, 0.32, 'metal', 8);
    for (let i = -12; i <= 12; i += 4) box(world, M.iron, x + i, 4, -69.6, 0.25, 8.4, 0.36);
    box(world, M.rust, x, 4, -69.58, 24, 0.35, 0.44);
    for (let k of [-1, 1]) {
      box(world, M.iron, x + 12 * k, 8.6, -82, 0.08, 1, 0.08);
      box(world, M.dark, x, 8.61, -82, 24, 0.07, 0.07);
    }
    // Varanda externa com segunda rota para a sala.
    deck(x, -67.5, 12, 5);
    stairs(x, -65, 3.5);
    for (let s of [-5, 5]) block(x + s, -66, 0.25, 0.25, 4, 'metal');
    paint(world, 'SETOR  ' + label, x, 7.52, -69.41, 4, 0.83, '#1a232b', '#f6af47');
    bags(x - 6, -61, 0);
  }
  bunker(-36, 0);
  bunker(36, 1);
  function tower(x, z, h, dir) {
    deck(x, z, 9, 7, h);
    stairs(x + 2, z + 3.5, 3, h);
    for (let i of [-4, 4])
      for (let d of [-3, 3]) {
        block(x + i, z + d, 0.28, 0.28, h + 3, 'metal');
        if (d === 3) rod(world, M.iron, V(x + i, 0.2, z - 3), V(x + i, h, z + 3), 0.13);
      }
    for (let i of [-4, 4]) rod(world, M.iron, V(x + i, h, z - 3), V(x + i, 0.2, z + 3), 0.1);
    box(world, M.iron, x, h + 3.2, z, 10, 0.38, 8);
    bags(x - 0.84, z + dir * 2.82, h, 5);
    if (h === 7) for (let f of [-1, 1]) block(x + f * 1.9, z + dir * 2.42, 1.35, 0.52, 1.72, 'metal', h);
  }
  tower(0, -90, 7, 1);
  tower(0, 87, 7, -1);
  for (const x of [-38, 32]) tower(x, -19, 6, 1);
  deck(12, -5, 26, 5);
  stairs(13, -2.5, 4);
  for (let i = 1; i < 25; i += 4) {
    for (const z of [-7, -3]) {
      block(i, z, 0.35, 0.35, 5, 'metal');
      box(world, M.brass, i + 2, 5, z, 4.1, 0.075, 0.08);
    }
  }
  bags(6, -3, 4);
  bags(20, -3, 4);
  const rx = -18,
    rz = -23;
  addBox(rx, rz, 17.8, 17.8, 15, 'metal');
  block(rx, rz, 18, 18, 11, 'metal');
  for (let j = 0; j < 3; j++)
    cyl(world, j === 1 ? M.red : M.iron, rx, 11 + j * 1.43, rz, 10.7, 1.45, 0, 0, 32);
  const shell = new T.IcosahedronGeometry(11.8, 4);
  mesh(world, shell, M.ivory, rx, 22, rz);
  let wire = new T.LineSegments(
    new T.WireframeGeometry(shell),
    new T.LineBasicMaterial({ color: 0x596468, transparent: true, opacity: 0.64 }),
  );
  wire.position.set(rx, 22, rz);
  state.scene.add(wire);
  paint(world, 'AR-04', rx, 6, rz + 9.06, 10, 3, '#fcd489', '#203138');
  for (let j = 0; j < 10; j++) {
    cyl(world, j % 2 ? M.red : M.ivory, -5, 2 + j * 4, -28, 0.31, 4);
    if (j % 3 === 2) box(world, M.iron, -5, 2 + j * 4, -28, 3, 0.28, 0.24);
  }
  for (let i = 0; i < 16; i++) {
    let x = (i % 2 ? 1 : -1) * (10 + ((i * 17) % 45)),
      z = 10 - Math.floor(i / 2) * 8;
    if ((Math.abs(z + 21) < 12 && x < 0) || (Math.abs(z + 18) < 12 && x > 21) || z === -6) continue;
    block(x, z, 7, 3, 2.75, i % 3 ? 'indigo' : 'rust', 0, 'metal');
    for (let a = -3; a <= 3; a += 0.45) box(world, M.iron, x + a, 1.38, z + 1.54, 0.074, 2.61, 0.14);
    for (let j = 0; j < 2; j++) {
      let a = x + 4.3 + j * 0.85;
      addBox(a, z, 0.8, 0.8, 1.23, 'metal');
      cyl(world, M.terra, a, 0.62, z, 0.4, 1.23);
      for (let b of [0.16, 0.92]) cyl(world, M.iron, a, b, z, 0.42, 0.056);
    }
  }
  for (let i of [-1, 1]) {
    for (let z of [-40, 21]) {
      let x = i * 54;
      block(x, z, 0.29, 0.29, 10, 'metal');
      box(world, M.dark, x - i * 1.65, 10, z, 3.65, 0.16, 0.17);
      box(world, M.iron, x - i * 3.1, 9.8, z, 1.25, 0.33, 1.63);
      box(world, M.trim, x - i * 3.1, 9.61, z, 1.15, 0.08, 1.54);
    }
    // Condutos da fachada e caixas de serviço
    const x = i * 36;
    for (let k of [-10.7, 10.7]) {
      cyl(world, M.dark, x + k, 4, -69.55, 0.09, 8);
      for (let j = 0; j < 4; j++) cyl(world, M.iron, x + k, j * 2 + 0.24, -69.55, 0.13, 0.096);
    }
  }
  for (const z of [-53, -38, -10, 9, 18, 36, 53, 73])
    for (let i = -2; i <= 2; i++) {
      const x = i * 24 + Math.sin(z * 0.31 + i) * 7;
      if ((z === -10 && Math.abs(x) < 33) || (z === 9 && Math.abs(x) < 24)) continue;
      const y = terrain(x, z);
      if (i % 2 === 0) bags(x, z, y);
      else block(x, z, 6, 0.8, 1.23, 'stone', y - 0.14);
    }
  for (const [x, z] of [
    [6, -46],
    [-14, -54],
    [15, 14],
    [-22, 0],
    [29, -45],
    [-28, 24],
    [10, 62],
    [-34, 66],
  ])
    crate(x, z, 1.8, terrain(x, z));
  car(4, 37);
  car(-9, 77);
  car(45, -51);
  for (let sign of [-1, 1]) {
    block(sign * 80, 0, 1.2, 221, 4, 'stone');
    block(0, sign * 110, 160, 1, 4, 'stone');
  }
  mountainRange();
  for (let k = 0; k < 56; k++) {
    const x = (pr() - 0.5) * 152,
      z = 25 + pr() * 72;
    if (Math.abs(x) < 8) continue;
    const r = 0.49 + pr() * 1.3,
      y = terrain(x, z);
    ball(world, k % 2 ? M.iron : M.olive, x, y, z, r, r * 0.87, r * 0.89, 7);
    addBox(x, z, 1.68 * r, 1.56 * r, r * 0.84, 'stone', y);
  }
  plantGrove();
  landscape();
  packMap(world);
  initCollisionGrid();
  state.blockers = solids.filter((o) => o.base === 0 && o.h >= 6 && o.w + o.d > 10);
  for (let i = 0; i < 2; i++) {
    let item = group(state.scene);
    box(item, M.dark, 0, 0.34, 0, 0.85, 0.58, 0.4, 0, 0, 0, 0.04);
    for (let j of [-1, 1]) box(item, M.brass, j * 0.26, 0.34, 0, 0.065, 0.6, 0.425);
    box(item, M.orange, 0, 0.39, 0.22, 0.19, 0.1, 0.065);
    item.visible = false;
    objectiveProps.push(item);
  }
}
function insideBase(p) {
  return Math.abs(Math.abs(p.x) - 36) < 12 && p.z < -70 && p.z > -94;
}
function callout(p) {
  if (insideBase(p))
    return p.y >= 3.4
      ? p.x > 0
        ? '2F Sala de Troféus'
        : '2F Comando'
      : p.x > 0
        ? '1F Arsenal'
        : '1F Central A';
  if (p.z > 90) return 'Trilha Sul';
  if (p.z < -96) return 'Base Norte';
  if (p.y > 4.5) return 'Torre de vigia';
  if (p.z > 20) return p.x < -15 ? 'Bosque Oeste' : p.x > 15 ? 'Trilha Leste' : 'Campo aberto';
  if (dist(p, radarCharge) < 23) return 'Torre do Radar';
  if (p.z < -53) return p.x > 0 ? 'Varanda B' : 'Varanda A';
  return p.y > 3 ? 'Passarela' : 'Pátio militar';
}
function nearDoor(p) {
  return doors.find(
    (b) =>
      !b.broken && Math.abs(p.x - b.x) < 2.17 && Math.abs(p.y - b.base) < 0.7 && Math.abs(p.z - b.z) < 2.25,
  );
}
function toggleDoor(p, b) {
  if (b.locked) {
    if (p === state.me) note('Trancada • atire na madeira');
    return;
  }
  if (
    b.open &&
    state.players.some(
      (q) => q.hp && Math.abs(q.x - b.x) < 2.21 && Math.abs(q.z - b.z) < 0.6 && Math.abs(q.y - b.base) < 2,
    )
  )
    return;
  b.open = !b.open;
  p.reach = 0.47;
  sound('door', point(p));
  heardEvent(p, 19);
  state.radarMap = null;
}
function updateDoors(dt) {
  for (const b of doors)
    b.object.position.x = lerp(b.object.position.x, b.x + (b.open ? 3.78 : 0), 1 - Math.exp(-dt * 13));
}

function breakPanel(b, power, hit) {
  if (!b?.breakable || b.broken) return;
  b.integrity -= power;
  if (b.integrity > 0) return;
  b.broken = true;
  b.object.visible = false;
  state.radarMap = null;
  const color = b.material === 'glass' ? 0x96e1fa : b.material === 'wood' ? 0xb07b48 : 0x929da8;
  for (let i = 0; i < 17; i++)
    particle('speck', hit.pos, V(rnd(-2, 2), rnd(1, 3.3), rnd(-2, 2)), 0.65, color, 0.064);
  sound(b.material === 'glass' ? 'glass' : b.material === 'wood' ? 'crack' : 'metal', hit.pos);
  if (!b.door) initNav();
}
function restorePanels() {
  let changed = false;
  for (let b of panels) {
    changed ||= b.broken && !b.door;
    b.integrity = b.maxHP;
    b.open = b.broken = false;
    b.object.visible = true;
    if (b.door) {
      b.locked = state.missionId === 2 && b.x > 0;
      b.object.position.x = b.x;
    }
  }
  if (changed) initNav();
  state.radarMap = null;
}

export {
  breakPanel,
  callout,
  insideBase,
  lamps,
  makeMap,
  nearDoor,
  objectiveProps,
  radarCharge,
  restorePanels,
  toggleDoor,
  updateDoors,
};
