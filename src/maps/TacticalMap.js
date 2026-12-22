import { sound } from '../audio/SpatialAudio.js';
import { PI, TAU, V, canvas, inSite, pr, ramps, rnd, solids, state } from '../core/Context.js';
import { pbr, tex } from '../core/Engine.js';
import { particle } from '../core/ObjectPool.js';
import { addBox, initCollisionGrid } from '../core/Physics.js';
import { T } from '../core/Three.js';
import { initNav } from '../entities/BotAI.js';
import { ball, box, cyl, group, mesh, packMap, rod, terrainTint } from './MapBuilder.js';
import { joinColour } from '../weapons/Viewmodel.js';
// Alcázar. Blocos estruturais, detalhes de fachada e oclusão de contato.
function makeMap() {
  const world = group(state.scene),
    M = state.mat,
    ao = canvas(1536),
    ink = ao.getContext('2d');
  ink.fillStyle = 'white';
  ink.fillRect(0, 0, 1536, 1536);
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
  function facade(x, z, w, d, h, k, outer = false) {
    const m = ['wall', 'ochre', 'ivory', 'rust', 'sky', 'wall'][k % 6],
      edge = k % 2 ? M.trim : M.ivory,
      sh = k % 3 ? M.blue : M.darkWood;
    block(x, z, w, d, h, m);
    tiled(world, edge, x, h - 0.04, z, w + 0.24, 0.19, d + 0.24);
    tiled(world, M.stone, x, 0.32, z, w + 0.13, 0.64, d + 0.13);
    tiled(world, edge, x, 0.68, z, w + 0.18, 0.09, d + 0.18);
    for (let j = 0; j < 4; j++) {
      if (
        outer &&
        ((z < -29 && j !== 0) || (z > 29 && j !== 2) || (x > 29 && j !== 3) || (x < -29 && j !== 1))
      )
        continue;
      const a = (PI / 2) * j,
        len = j % 2 ? d : w,
        dep = j % 2 ? w : d,
        f = group(world, x + (Math.sin(a) * dep) / 2, 0, z + (Math.cos(a) * dep) / 2, a);
      box(f, sh, 0, h - 0.36, 0.04, len, 0.1, 0.1);
      let nx = Math.floor(len / 3);
      for (let i = 0; i < nx; i++) {
        let u = ((i - (nx - 1) / 2) * len) / nx;
        for (let v = 3.96; v < h - 0.75; v += 2.82) {
          box(f, edge, u, v, 0.03, 1.32, 1.88, 0.12);
          box(f, M.black, u, v, 0.1, 1.11, 1.66, 0.085);
          box(f, edge, u, v - 0.93, 0.17, 1.45, 0.15, 0.4);
          if ((i + j + k) % 3 === 0) {
            for (let j = -2; j <= 2; j++) box(f, sh, u + j * 0.21, v, 0.17, 0.038, 1.69, 0.05);
            box(f, sh, u, v, 0.16, 1.2, 0.06, 0.06);
          } else
            for (let sign of [-1, 1]) {
              const q = u + sign * (k % 2 ? 0.78 : 0.28);
              box(f, sh, q, v, 0.16, 0.51, 1.61, 0.1);
              for (let r = -3; r <= 3; r++) box(f, M.dark, q, v + r * 0.2, 0.212, 0.48, 0.024, 0.025);
            }
        }
        if (i === 0 && len > 4.5) {
          box(f, edge, u, 1.31, 0.06, 2.23, 2.66, 0.18);
          tiled(f, M.darkWood, u, 1.26, 0.165, 1.95, 2.52, 0.09, 2.4);
          for (let r = -3; r <= 3; r++) box(f, M.rope, u + 0.27 * r, 1.26, 0.22, 0.017, 2.47, 0.024);
          for (let v of [0.4, 1.95]) box(f, M.iron, u, v, 0.228, 1.93, 0.09, 0.05);
          for (let a of [-1, 1]) ball(f, M.brass, u + a * 0.14, 1.07, 0.25, 0.035, 0.055, 0.04, 7);
          box(f, sh, u, 2.77, 0.26, 2.5, 0.13, 0.72);
          if (k % 3 === 0) {
            for (let a = -5; a <= 5; a++) {
              const am = a % 2 ? M.red : M.trim;
              box(f, am, u + a * 0.24, 2.67, 0.69, 0.241, 0.05, 1.42, 0.26);
              box(f, am, u + a * 0.24, 2.38, 1.37, 0.241, 0.25, 0.05);
            }
          }
        }
      }
      if (len > 5) {
        const u = len / 2 - 0.48;
        box(f, M.iron, u, h * 0.49, 0.12, 0.105, h * 0.98, 0.105);
        for (let r = 1; r < h; r += 2.3) box(f, M.dark, u, r, 0.12, 0.17, 0.08, 0.17);
      }
    }
    if (k % 2 === 0) {
      tiled(world, M[m], x + 0.2, h + 0.79, z, w * 0.59, 1.58, d * 0.66);
      box(world, M.trim, x + 0.2, h + 1.62, z, w * 0.59 + 0.28, 0.11, d * 0.66 + 0.28);
    }
    if (k % 3 === 1) {
      cyl(world, M.metal, x, h + 0.88, z, 0.93, 1.76, 0, 0, 16);
      for (let y of [0.22, 0.85, 1.62]) cyl(world, M.iron, x, h + y, z, 0.97, 0.074, 0, 0, 16);
    }
    rod(world, M.iron, V(x - 1, h, z), V(x - 1, h + 3.2, z), 0.037);
    for (let j = 0; j < 3; j++) box(world, M.iron, x - 1, h + 3 - j * 0.24, z, 1.3, 0.036, 0.035, 0, 0.6);
  }
  function arch(x, z, span, h, depth = 1.1) {
    const r = span / 2,
      base = h - r,
      wallWidth = 0.82;
    for (let i of [-1, 1]) {
      let u = x + i * (r + wallWidth / 2);
      block(u, z, wallWidth, depth, h + 0.45, 'wall');
      box(world, M.trim, u, 0.31, z, wallWidth + 0.13, 0.62, depth + 0.14);
      box(world, M.trim, u, base - 0.11, z, wallWidth + 0.19, 0.22, depth + 0.27);
    }
    for (let i = 0; i < 22; i++) {
      let a0 = (i * PI) / 22,
        a1 = ((i + 1) * PI) / 22,
        a = (a0 + a1) / 2;
      let l = Math.cos(a1) * r,
        q = Math.cos(a0) * r,
        y = base + r * Math.sin(a);
      block(x + (l + q) / 2, z, q - l + 0.008, depth, h + 0.45 - y, 'wall', y);
      let m = i % 2 ? M.stone : M.trim;
      box(
        world,
        m,
        x + (r + 0.11) * Math.cos(a),
        base + (r + 0.11) * Math.sin(a),
        z,
        0.41,
        ((r + 0.31) * PI) / 22,
        depth + 0.18,
        0,
        0,
        a,
      );
    }
    box(world, M.trim, x, h + 0.53, z, span + 2, 0.19, depth + 0.32);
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
    addBox(x, z, 2.08, 4.6, 1, 'metal');
    addBox(x, z, 1.92, 2.57, 0.6, 'metal', 1);
    let g = group(world, x, 0, z);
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
  function palm(x, z, y, h) {
    let center = V(x + 0.38, y + h, z);
    rod(world, M.darkWood, V(x, y, z), center, 0.14, 9, 0.31);
    for (let i = 0; i < 15; i++) {
      let a = (TAU * i) / 15,
        r = 2.5 + pr() * 1.55,
        t = pr() * 1.8 - 0.52;
      const loc = (u) =>
        V(
          center.x + r * Math.cos(a) * u,
          center.y + t * u + Math.sin(PI * u) * 0.91 - u * u,
          center.z + Math.sin(a) * r * u,
        );
      let p0 = center;
      for (let j = 1; j <= 8; j++) {
        let p = loc(j / 8);
        for (let s of [-1, 1]) {
          const d = V(-Math.sin(a) * s, -0.52, Math.cos(a) * s).multiplyScalar(
            0.5 * Math.sin((PI * (j - 0.15)) / 8),
          );
          const end = loc((j + 0.8) / 8).add(d),
            m = i % 3 ? M.leaf : M.leaf2;
          const wing = new T.BufferGeometry();
          let coords = [];
          for (let pt of [p0, p, end, end, p, p0]) coords.push(pt.x, pt.y, pt.z);
          wing.setAttribute('position', new T.Float32BufferAttribute(coords, 3));
          wing.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1, 0.5, 1, 1, 0, 0, 0], 2));
          wing.computeVertexNormals();
          mesh(world, wing, m, 0, 0, 0);
        }
        p0 = p;
      }
    }
  }
  function tower(x, z, h) {
    tiled(world, M.ochre, x, h / 2, z, 3.5, h, 3.5);
    for (let a = 0; a < 4; a++) {
      let g = group(world, x, 0, z, (PI / 2) * a);
      for (let i = -1; i <= 1; i++) box(g, M.darkWood, i * 0.79, h - 2, 1.76, 0.43, 1.85, 0.1);
      for (let i = -2; i <= 2; i++) box(g, M.trim, i * 0.77, h + 0.32, 1.54, 0.43, 0.68, 0.4);
    }
    for (let v of [h - 3.2, h - 0.68, h]) box(world, M.trim, x, v, z, 3.95, 0.25, 3.95);
    box(world, M.wall, x, h + 0.95, z, 2.08, 2.1, 2.08);
    ball(world, M.blue, x, h + 2, z, 1.15, 1.26, 1.15);
    cyl(world, M.brass, x, h + 3.38, z, 0.055, 1.31);
  }
  // Acessos laterais e praça central.
  let k = 0;
  for (let s of [-1, 1]) {
    for (let i = -2; i <= 2; i++) {
      facade(i * 12.8, s * 32, 12.8, 5, 6 + pr() * 5, k++, true);
      facade(s * 34, i * 11.8, 5, 11.8, 5 + pr() * 5, k++, true);
    }
    facade(9 * s, -16.9, 9, 5.2, 6 + pr() * 2, k++);
    facade(9 * s, -8.3, 9, 5.6, 6.3, k++);
    facade(10.8 * s, 4.8, 12.6, 5.6, 6.45, k++);
    facade(10.8 * s, 13.45, 12.6, 5.1, 6.4, k++);
    block(9 * s, -12.7, 9, 3.2, 0.41, 'wall', 3.35);
    block(10.8 * s, 9.25, 12.6, 3.3, 0.29, 'brick', 3.1);
    facade(27.5 * s, 9.3, 8, 14.6, 5.3, k++);
    facade(27.7 * s, -19, 7.6, 10, 7.5, k++);
    arch(s * 20.3, 2.8, 4.8, 5.4);
    arch(s * 20.3, 15.5, 4.8, 5.4);
    block(s * 20.3, 9.2, 6.5, 12.6, 0.25, 'darkWood', 5.5);
    for (let j = 0; j < 6; j++) {
      box(world, M.darkWood, 20.3 * s, 5.26, 4 + j * 2, 6.5, 0.31, 0.28);
      if (j % 2 === 0) box(world, M.trim, 20.3 * s, 5.04, 4 + j * 2, 1.15, 0.12, 0.25);
    }
    for (let u of [2.35, 16.5, -6.15]) {
      let z = u === 16.5 ? 16.05 : u > 0 ? 1.95 : -5.45,
        a = u > 0 && u < 5 ? PI : 0;
      paint(group(world, 10.6 * s, 0, z, a), s > 0 ? 'B' : 'A', 0, 2.1, 0, 3.9, 2.8, '#a33319');
    }
    paint(group(world, s * 9.7, 0, -19.57, PI), s === 1 ? '← B' : 'A →', 0, 2.03, 0, 4.2, 2.48, '#932e1d');
    block(s * 17, -8, 1.18, 5.8, 1.21, 'brick');
    block(24.8 * s, -4.2, 4.9, 1.2, 1.02, 'brick');
    crate(23.7 * s, -10.2, 1.94);
    crate(23.7 * s, -10.2, 1.94, 1.785);
    crate(21.65 * s, -10.2, 1.82);
    crate(15.25 * s, 0.03, 1.58);
    crate(15.25 * s, 1.77, 1.58);
    crate(15.25 * s, 1.77, 1.58, 1.454);
    crate(s * 21.88, 8.4, 1.48);
    crate(s * 6.33, 18.22, 1.65);
    crate(s * 8.09, 18.22, 1.65);
    crate(s * 14.45, -21.55, 1.9);
    crate(s * 14.45, -21.55, 1.9, 1.748);
    car(s * 22.7, 21.4);
    car(s * 28.54, -9.3);
    block(12.4 * s, 22.45, 5.55, 1.15, 1.11, 'brick');
    // Piso metálico com subida e descida nos flancos.
    const x = 2.75 * s,
      z = s === 1 ? 9 : -12;
    ramps.push({ x, z, w: 2.86, d: 13, h: 1.04, slope: 4 });
    box(world, M.metal, x, 0.52, z, 2.86, 1.04, 5);
    for (let j of [-1, 1]) {
      box(world, M.metal, x, 0.46, z + j * 4.5, 2.86, 0.112, 4.13, j * Math.atan(0.26));
      for (let e of [-1, 1])
        box(world, M.iron, x + e * 1.37, 0.434, z + 4.5 * j, 0.087, 0.16, 4.1, j * Math.atan(0.26));
    }
    for (let j of [-1, 1])
      for (let b = 0; b < 8; b++) box(world, M.orange, 21 * s + j * 4.5, 0.027, -11.5 + b, 0.1, 0.028, 0.66);
    for (let j of [-1, 1])
      for (let b = 0; b < 9; b++) box(world, M.orange, 21 * s - 4 + b, 0.027, -8 + j * 4, 0.66, 0.028, 0.1);
    palm(29 * s, -16, 0, 10.7);
    palm(s * 13, 10, 7.5, 4.3);
    palm(s * 27, 26, 0, 9.1);
    addBox(s * 27, 26, 0.51, 0.51, 8);
    palm(s * 31, -1.3, 0, 8.2);
    addBox(s * 31, -1.3, 0.51, 0.51, 7);
    tower(s * 15, 36 * s, 14.8);
    tower(-34 * s, 18 * s, 12.5);
    const d = group(world, s * 31.41, 0, -8, (-s * PI) / 2);
    paint(d, s < 0 ? 'A' : 'B', 0, 2.43, 0, 6.1, 4, '#a03615');
  }
  arch(0, -4.7, 6.8, 6);
  arch(0, 16, 6.8, 6);
  crate(-3.31, -15, 1.82);
  crate(-3.31, -15, 1.82, 1.674);
  crate(3.47, 15.13, 1.62);
  crate(3.47, 15.13, 1.62, 1.49);
  extendDistrict(world, { block, paint, plane, crate });
  for (let z of [-21, -3, 12, 19])
    for (let j = 0; j < 3; j++) {
      let a = V(-26, 8 + j * 0.27, z);
      for (let i = 1; i <= 28; i++) {
        let b = V(
          -26 + (52 * i) / 28,
          8 + j * 0.27 - 3.22 * Math.sin((PI * i) / 28),
          z + i * 0.15 + j * 0.51,
        );
        rod(world, M.black, a, b, 0.018, 4).userData.wire = true;
        a = b;
      }
    }
  for (let i = 0; i < 26; i++) {
    let x = pr() * 72 - 36,
      z = pr() * 2 > 1 ? -41 : 41;
    tiled(world, M.wall, x, 0, z, 7, 10 + pr() * 16, 7);
    if (i % 4 === 0) ball(world, M.blue, x, 8, z, 3.1, 3, 3.1);
  }
  // Oclusão ambiental no piso a partir das projeções dos obstáculos.
  for (let b of solids)
    if (b.base < 0.1) {
      ink.save();
      ink.shadowColor = 'rgba(0,0,0,.66)';
      ink.shadowBlur = b.h > 3 ? 33 : 18;
      ink.fillStyle = '#585450';
      ink.fillRect((b.x0 + 32) * 24, (b.z0 + 32) * 24, b.w * 24, b.d * 24);
      ink.restore();
    }
  // A máscara de sombra solar substitui o mapa de profundidade no perfil Leve.
  const sunny = canvas(1536),
    brush = sunny.getContext('2d');
  brush.drawImage(ao, 0, 0);
  brush.globalCompositeOperation = 'darken';
  brush.fillStyle = '#888fa1';
  brush.beginPath();
  for (let b of solids) {
    const u = 24 * (b.x0 + 32),
      v = 24 * (b.z0 + 32),
      w = b.w * 24,
      h = b.d * 24,
      dx = 16 * b.top,
      dz = -10.86 * b.top;
    brush.moveTo(u, v);
    brush.lineTo(u + dx, v + dz);
    brush.lineTo(u + w + dx, v + dz);
    brush.lineTo(u + w + dx, v + h + dz);
    brush.lineTo(u + w, v + h);
    brush.lineTo(u, v + h);
    brush.closePath();
  }
  brush.fill();
  let shadow = tex(sunny);
  shadow.colorSpace = T.NoColorSpace;
  shadow.channel = 1;
  let occ = tex(ao);
  occ.colorSpace = T.NoColorSpace;
  occ.channel = 1;
  function ground(x, z, w, d, m, y) {
    const obj = plane(state.scene, m.clone(), x, y, z, w, d, -PI / 2);
    obj.renderOrder = y === 0 ? 4 : 3;
    obj.castShadow = false;
    obj.material.userData.sunMask = shadow;
    terrainTint(obj.material);
    obj.material.aoMap = occ;
    obj.material.aoMapIntensity = 0.85;
    let uv = obj.geometry.attributes.uv,
      u = uv.clone();
    for (let i = 0; i < 4; i++) {
      u.setXY(i, (x + 32 + (uv.getX(i) - 0.5) * w) / 64, 1 - (z + 32 + (0.5 - uv.getY(i)) * d) / 64);
      uv.setXY(i, (uv.getX(i) * w) / 4, (uv.getY(i) * d) / 4);
    }
    obj.geometry.setAttribute('uv1', u);
  }
  ground(0, 0, 64, 64, M.sand, 0);
  ground(0, 0, 9, 40, M.stone, 0.008);
  for (let s of [-1, 1]) {
    ground(0, 25 * s, 64, 10, M.stone, 0.007);
    ground(s * 21, -8, 9, 8, M.stone, 0.009);
  }
  packMap(world);
  initCollisionGrid();
  state.blockers = solids.filter((b) => b.base === 0 && b.h > 3.9 && b.w > 3 && b.d > 3);
}

function callout(p) {
  let u = p.x,
    x = Math.abs(u),
    z = p.z;
  if (Math.abs(z) > 20 && x < 10) return z < 0 ? 'BASE CT' : 'BASE TR';
  if (x < 4.6) {
    if (u < -1.2 && z < -8 && z > -14) return u > -1.78 ? 'DUTO' : 'JANELA DO MEIO';
    return z > 6 && u > 1 ? 'PASSARELA' : 'MEIO';
  }
  if (x < 14 && z < -10 && z > -15) return u > 0 ? (x > 9 ? 'COZINHA' : 'MERCADO') : 'CONECTOR';
  if (x < 17 && z > 7 && z < 11) return u > 0 ? 'PASSARELA' : 'SUBTERRÂNEO';
  if (u < -24 && z < 1) return 'VARANDA';
  if (u > 26 && z < -5) return 'VAN';
  if (u < -13 && z < -13) return 'CABINE';
  if (inSite(p) >= 0) return u < 0 ? 'BOMB A' : 'BOMB B';
  if (x > 16 && z > 1.5 && z < 16.7)
    return u < 0 ? (p.y > 1.8 ? 'PALÁCIO' : 'RAMPA A') : z < 3.5 ? 'ARCOS' : 'APARTAMENTOS';
  return u > 0 ? 'PÁTIO LESTE' : 'PÁTIO OESTE';
}
// A rua central tem duas alas. Os corredores atravessam os quarteirões.
const panels = [],
  objectiveProps = [];

function extendDistrict(world, { block, paint, plane, crate }) {
  const M = state.mat;
  const sign = (text, x, y, z, w, angle = 0) =>
    paint(group(world, x, y, z, angle), text, 0, 0, 0, w, 0.83, '#ffedc6', '#175361');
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
  function ramp(x, z, w, d, h, slope, material = 'wood') {
    ramps.push({ x, z, w, d, h, slope, material });
    const mid = d - 2 * slope;
    box(world, M[material], x, h - 0.11, z, w, 0.22, mid);
    for (let i of [-1, 1]) {
      const a = Math.atan(h / slope);
      box(
        world,
        M[material],
        x,
        h / 2 - 0.09,
        z + i * (d - slope) * 0.5,
        w,
        0.18,
        Math.hypot(slope, h),
        i * a,
      );
      for (let j = 1; j <= 11; j++)
        box(
          world,
          M.darkWood,
          x,
          (h * j) / 12 - 0.018,
          z + i * (d * 0.5 - (slope * j) / 12),
          w,
          0.046,
          0.058,
          i * a,
        );
    }
  }
  // Duas portas e um duto segmentam os três caminhos sem fechar a rotação.
  for (let i of [-1, 1]) {
    panel(-8, 0.01, -12.7 + i * 0.797, 1.586, 2.44, 'wood', true);
    block(9.2 * i, 9.22, 1.52, 1.16, 1.27, 'wood');
    sign(i === 1 ? 'MERCADO' : 'CONECTOR', i * 4.3, 2.69, -12.71, 2.67, (-i * PI) / 2);
    sign(i === 1 ? 'PASSARELA' : 'GALERIA', i * 4.3, 2.47, 9.23, 2.59, (-i * PI) / 2);
    for (let j = -6; j <= 6; j++) box(world, M.brass, j * 1.17, 0.024, i * 20.6, 0.81, 0.025, 0.072);
    for (let j of [-1, 1]) box(world, M.brass, 7.57 * j, 0.024, i * 25, 0.081, 0.028, 8.83);
  }
  block(8.1, -12.67, 0.3, 1.31, 2.95, 'wall');
  sign('COZINHA', 12, 2.06, -14.21, 2.31);
  sign('TICKET', -16.5, 2.14, -14.84, 2.83, PI);
  block(-16.5, -15, 3.48, 0.23, 2.91, 'brick');
  block(-15.1, -16.13, 0.41, 2.28, 2.91, 'brick');
  block(-16.5, -16.1, 3.5, 2.5, 0.24, 'wood', 2.83);
  // Balcões com passagem de pedestres no piso térreo.
  for (let s of [-1, 1]) {
    const x = s * 18.84;
    ramp(x, 8.08, 2.84, 23.2, 2.36, 5.6);
    block(s * 21.76, 7.4, 3.04, 9.5, 0.21, 'darkWood', 2.15);
    for (let j of [3.12, 6.55, 10.11, 11.9]) block(20.24 * s, j, 0.22, 0.22, 5.42, 'darkWood');
    for (let j of [4.83, 8.34]) {
      block(20.24 * s, j, 0.14, 3.33, 0.65, 'wood', 2.36);
      if (s > 0) panel(20.24, 3.01, j, 3.28, 1.46, j < 6 ? 'glass' : 'wood', true);
    }
    sign(s > 0 ? 'APTOS' : 'PALÁCIO', s * 20.38, 3.94, 16.13, 3.45);
    sign(s > 0 ? 'ARCOS' : 'RAMPA A', s * 20.38, 4.08, 2.18, 3.02, PI);
    block(20.34 * s, 4.5, 6.39, 0.19, 0.8, 'darkWood', 4.68);
    for (let j of [4, 7, 11]) box(world, M.brass, 21.64 * s, 4.92, j, 0.64, 0.14, 0.37);
  }
  ramp(-26, -9.24, 3.11, 19.5, 2.34, 5.5);
  block(-26, -9.2, 0.51, 2.9, 1.05, 'brick', 2.34);
  sign('VARANDA', -27.49, 2.88, -9.1, 2.75, -PI / 2);
  // Janela sobre o Meio, duto, passarela para B e passagem inferior.
  block(-2.82, -8.82, 2.86, 0.24, 0.63, 'wall', 1.04);
  block(-2.82, -8.82, 2.86, 0.24, 1.23, 'wall', 3.08);
  panel(-2.82, 1.67, -8.82, 2.84, 1.41, 'glass');
  panel(-1.29, 1.04, -11.06, 1.74, 1.71, 'vent', true);
  block(-1.29, -11.06, 0.14, 1.74, 0.52, 'metal', 2.75);
  sign('JANELA', -2.81, 3.62, -8.63, 2.73);
  sign('DUTO', -1.17, 2.96, -11.06, 1.51, PI / 2);
  block(0, 1.5, 2.4, 1.4, 0.86, 'brick');
  const screen = group(state.scene, 0, 0, 1.5);
  state.midScreen = addBox(0, 1.5, 5.68, 1.47, 2.45, 'brick');
  state.midScreen.object = screen;
  box(screen, M.brick, 0, 1.22, 0, 5.68, 2.44, 1.47);
  box(screen, M.trim, 0, 2.48, 0, 5.76, 0.095, 1.56);
  for (let i of [-1, 1])
    paint(
      group(screen, 0, 1.62, 0.761 * i, i > 0 ? 0 : PI),
      'MEIO',
      0,
      0,
      0,
      2.25,
      0.86,
      '#f7e9bc',
      '#28565c',
    );
  screen.traverse((o) => (o.castShadow = false));
  block(10.29, 8.44, 11.78, 1.21, 0.17, 'wood', 1.02);
  for (let j = 0; j < 4; j++) block(4.2 + 0.43 * j, 8.44, 0.43, 1.2, 0.297 * (j + 1), 'wood');
  sign('SUBSOLO', -11.3, 2.22, 7.67, 2.5);
  // Sacos de areia em lotes com uma única chamada de desenho.
  const sitesBags = [
    [1.77, -6.9],
    [-1.93, 6.73],
    [26, -2.11],
    [-23.3, -13.4],
  ];
  const sackMat = M.tan.clone();
  sackMat.map = M.fabric.map;
  const bags = new T.InstancedMesh(new T.SphereGeometry(1, 9, 6), sackMat, sitesBags.length * 11);
  const tmp = new T.Object3D();
  let k = 0;
  for (let [x, z] of sitesBags) {
    addBox(x, z, 2.56, 0.76, 0.92, 'sand');
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < (j === 1 ? 3 : 4); i++) {
        tmp.position.set(x + 0.624 * (i - (j === 1 ? 1 : 1.5)), j * 0.303 + 0.172, z);
        tmp.rotation.y = 0.17 * Math.sin(i + j);
        tmp.scale.set(0.402, 0.205, 0.416);
        tmp.updateMatrix();
        bags.setMatrixAt(k++, tmp.matrix);
      }
  }
  bags.castShadow = bags.receiveShadow = true;
  state.scene.add(bags);
  const van = group(world, 28.54, 0, -9.3);
  box(van, M.olive, 0, 1.57, 0.09, 2.11, 1.69, 4.19, 0, 0, 0, 0.09);
  addBox(28.54, -9.21, 2.11, 4.19, 1.69, 'metal', 0.73);
  for (let s of [-1, 1]) {
    box(van, M.glass, s * 1.065, 1.92, 1.28, 0.03, 0.58, 1.03);
    for (let j = 0; j < 6; j++) box(van, M.dark, s * 1.067, 1.9, -1.64 + j * 0.2, 0.034, 0.38, 0.058);
  }
  sign('VAN', 28.54, 1.74, -7.09, 1.61);
  for (let i = 0; i < 2; i++) {
    const a = group(state.scene);
    box(a, M.dark, 0, 0.21, 0, 0.68, 0.39, 0.285, 0, 0, 0, 0.028);
    for (let s of [-1, 1]) box(a, M.brass, s * 0.226, 0.21, 0, 0.061, 0.41, 0.3);
    box(a, M.trim, 0, 0.442, 0, 0.194, 0.065, 0.072);
    a.visible = false;
    objectiveProps.push(a);
  }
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
  initNav();
}
function restorePanels() {
  let changed = state.midScreen.broken !== (state.missionId === 4);
  state.midScreen.broken = state.missionId === 4;
  state.midScreen.object.visible = !state.midScreen.broken;
  for (let b of panels) {
    changed ||= b.broken;
    b.integrity = b.maxHP;
    b.broken = false;
    b.object.visible = true;
  }
  if (changed) initNav();
  state.radarMap = null;
}

export { breakPanel, callout, makeMap, objectiveProps, restorePanels };
