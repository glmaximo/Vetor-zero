import { $, PI, V, botModels, clamp, puffs, rnd, state, weapons } from '../core/Context.js';
import { pbr } from '../core/Engine.js';
import { T } from '../core/Three.js';
import { animateAgents, firstBody, model } from '../entities/CharacterModel.js';
import { ball, box, colouredGeometry, cyl, group, mesh, rod } from '../maps/MapBuilder.js';
import { guns } from './WeaponCatalog.js';
// Armas e personagens procedurais em escala de jogo.
function buildGun(id) {
  const root = group(state.vm),
    g = group(root),
    M = state.mat,
    f = guns[id],
    rifle = f.slot === 1,
    sniper = f.optic === 6,
    ak = id === 'ak',
    pistol = f.slot === 2 || id === 'zeus';
  const optic = f.optic === 1.5,
    shotgun = f.pellets > 1,
    compact = ['mp9', 'mac', 'p90', 'ump', 'mp7', 'mp5'].includes(id),
    bull = ['p90', 'famas', 'aug'].includes(id);
  const handL = group(root),
    handR = group(root),
    detail = group(root);
  const profile = {
    mp7: M.iron,
    mp5: M.black,
    ump: M.graphite,
    p2k: M.gunblue,
    mag: M.olive,
    sawed: M.woodAK,
    scar: M.sand,
    g3: M.olive,
    m249: M.olive,
    negev: M.sand,
    m4s: M.black,
    aug: M.olive,
    sg: M.sand,
    scout: M.gunblue,
    galil: M.sand,
    famas: M.graphite,
    p90: M.olive,
    mp9: M.gunblue,
    nova: M.woodAK,
    xm: M.iron,
    tec: M.tan,
    five: M.gunblue,
    p250: M.iron,
  };

  const steel = M.dark,
    edge = M.iron,
    black = M.black,
    grip = ak ? M.woodAK : profile[id] || (sniper ? M.olive : steel);
  const b = (m, x, y, z, w, h, d, a = 0, r = 0.004) => box(g, m, x, y, z, w, h, d, a, 0, 0, r);
  const barrel = (m, y, z, r, h, r2 = r) => cyl(g, m, 0, y, z, r, h, PI / 2, 0, 16, r2);

  function glove(x, y, z, handed) {
    let g = handed ? handR : handL;
    const b = (m, x, y, z, w, h, d, a = 0, r = 0.004) => box(g, m, x, y, z, w, h, d, a, 0, 0, 0);
    const arm = (a, b, r, m) => rod(g, m, a, b, r, 10, r * 1.28);

    const a = V(x, y, z),
      wrist = V(x + (handed ? 0.026 : -0.038), y - 0.05, z + 0.07),
      elbow = V(handed ? 0.14 : -0.36, -0.24, 0.32);
    arm(elbow, wrist, 0.058, M.fabricSuit);
    for (let t of [0.33, 0.41, 0.5, 0.64]) {
      const a = wrist.clone().lerp(elbow, t);
      rod(g, M.fabricSuit, a, wrist.clone().lerp(elbow, t + 0.053), 0.069 + t * 0.01, 8, 0.065);
    }
    arm(wrist.clone().lerp(elbow, 0.24), wrist, 0.062, M.boot);
    for (let t of [0.03, 0.094, 0.18])
      rod(
        g,
        M.black,
        wrist.clone().lerp(elbow, t),
        wrist.clone().lerp(elbow, t + 0.033),
        0.069 + t * 0.03,
        12,
      );
    if (!handed) {
      let v = wrist.clone().lerp(elbow, 0.16);
      cyl(g, M.iron, v.x, v.y + 0.077, v.z, 0.036, 0.018, 0, 0, 24);
      cyl(g, M.black, v.x, v.y + 0.087, v.z, 0.032, 0.006, 0, 0, 24);
      box(g, M.strip, v.x, v.y + 0.092, v.z - 0.009, 0.0023, 0.001, 0.019, 0, 0.16, 0);
      box(g, M.trim, v.x - 0.005, v.y + 0.092, v.z + 0.003, 0.014, 0.001, 0.002, 0, 0.42, 0);
      for (let j = 0; j < 12; j++)
        box(
          g,
          M.trim,
          v.x + 0.026 * Math.cos(j * 0.524),
          v.y + 0.091,
          v.z + 0.026 * Math.sin(j * 0.524),
          0.003,
          0.001,
          0.004,
        );
    }
    ball(g, M.black, wrist.x, wrist.y, wrist.z, 0.058, 0.064, 0.069);
    ball(g, M.boot, x, y, z, 0.055, 0.067, 0.068);
    for (let j = 0; j < 4; j++) {
      const i = j - 1.5,
        px = x + (handed ? -0.024 : 0.002),
        py = y - 0.013 + (handed ? i * 0.022 : 0),
        pz = z + (handed ? 0 : i * 0.027);
      b(steel, px, py, pz, 0.087, 0.026, 0.032, 0, 0.012);
      b(black, px - 0.04, py + 0.016, pz, 0.026, 0.048, 0.027, 0.1, 0.01);
    }
    rod(g, steel, V(x - 0.05, y - 0.03, z + 0.036), V(x - 0.048, y + 0.053, z - 0.012), 0.017, 9, 0.022);
  }
  let magazine = group(root),
    bolt = group(root),
    can = group(root),
    muzzle = -0.27;
  if (id === 'law' || id === 'm9') {
    const tube = id === 'law';
    muzzle = tube ? -0.68 : -0.82;
    barrel(tube ? M.olive : steel, 0, -0.238, tube ? 0.081 : 0.049, 0.92);
    for (let k = 0; k < 6; k++)
      barrel(k === 3 ? M.orange : black, 0, 0.132 - 0.148 * k, tube ? 0.087 : 0.054, 0.028);
    barrel(edge, 0, muzzle + 0.06, tube ? 0.09 : 0.064, 0.135);
    if (!tube) {
      barrel(M.brass, -0.044, -0.45, 0.018, 0.69);
      cyl(g, M.red, 0.058, -0.061, -0.166, 0.052, 0.25);
      b(M.brass, 0, 0.058, -0.162, 0.072, 0.035, 0.118);
    }
    b(black, 0, -0.125, 0.031, 0.051, 0.143, 0.07);
    b(edge, 0, 0.12, -0.33, 0.035, 0.095, 0.035);
    glove(0.005, -0.127, 0.036, true);
    glove(-0.049, -0.088, -0.38, false);
  } else if (rifle || pistol) {
    b(black, 0, -0.089, 0.017, 0.049, 0.142, 0.073, -0.24, 0.008);
    b(edge, 0, -0.15, 0.036, 0.058, 0.018, 0.086);
    b(black, 0, -0.067, -0.056, 0.023, 0.012, 0.077);
    b(black, 0, -0.05, -0.087, 0.024, 0.039, 0.012);
    if (rifle) {
      const len = {
        mp7: 0.471,
        mp5: 0.645,
        ump: 0.553,
        mag: 0.528,
        sawed: 0.598,
        scar: 0.842,
        g3: 0.819,
        m249: 0.87,
        negev: 0.84,
        ak: 0.722,
        awp: 0.87,
        scout: 0.785,
        sg: 0.699,
        aug: 0.616,
        famas: 0.572,
        m4: 0.68,
        m4s: 0.78,
        galil: 0.737,
        p90: 0.482,
        mp9: 0.46,
        mac: 0.429,
        nova: 0.88,
        xm: 0.747,
      }[id];
      muzzle = -len;
      if (ak) {
        b(grip, 0, -0.029, 0.229, 0.064, 0.113, 0.226, -0.167, 0.017);
        b(M.boot, 0, -0.046, 0.349, 0.067, 0.12, 0.018, -0.16);
        b(grip, 0, -0.005, 0.158, 0.068, 0.071, 0.11, 0.045, 0.016);
      } else if (compact && !bull) {
        for (let sign of [-1, 1]) b(edge, 0.022 * sign, -0.005, 0.191, 0.007, 0.012, 0.181);
        b(black, 0, -0.03, 0.28, 0.052, 0.092, 0.013);
      } else {
        barrel(black, 0.002, 0.187, 0.026, 0.211);
        b(grip, 0, -0.019, 0.231, 0.07, bull ? 0.124 : 0.093, bull ? 0.289 : 0.166, -0.034, 0.014);
        b(black, 0, -0.032, 0.328, 0.07, 0.121, 0.022, -0.05);
      }
      b(steel, 0, 0, -0.02, 0.071, 0.093, 0.305, 0, 0.009);
      b(edge, 0, -0.039, -0.05, 0.073, 0.033, 0.224);
      b(black, 0, 0.021, -0.031, 0.072, 0.006, 0.246);
      barrel(steel, 0.027, -0.007, 0.034, 0.271);
      b(grip, 0, -0.004, -0.293, 0.071, shotgun ? 0.051 : 0.081, 0.252, 0, 0.013);
      if (ak) {
        barrel(black, 0.046, -0.33, 0.014, 0.315);
        b(grip, 0, 0.043, -0.292, 0.059, 0.045, 0.203, 0, 0.013);
        for (let i = 0; i < 4; i++) b(black, 0, -0.012, -0.199 - i * 0.053, 0.074, 0.081, 0.007, 0, 0);
      } else for (let i = 0; i < 11; i++) b(black, 0, -0.012, -0.187 - i * 0.02, 0.076, 0.063, 0.008, 0, 0);
      barrel(black, 0, -(len + 0.41) / 2, 0.015, len - 0.41);
      if (f.silent) {
        barrel(black, 0, -len + 0.094, 0.029, 0.19);
        for (let j = 0; j < 3; j++) barrel(edge, 0, -len + 0.121 + j * 0.018, 0.03, 0.006);
      } else barrel(edge, 0, -len + 0.04, 0.022, 0.084);
      if (shotgun) {
        barrel(black, -0.047, -len * 0.49, 0.018, len * 0.72);
        box(bolt, grip, 0, -0.045, -0.35, 0.078, 0.064, 0.229, 0, 0, 0, 0.018);
        for (let j = 0; j < 9; j++) box(bolt, black, 0, -0.049, -0.26 - j * 0.021, 0.079, 0.047, 0.006);
      }
      if (id === 'mp9') b(black, 0, -0.09, -0.313, 0.045, 0.13, 0.056, 0.12);
      if (id === 'p90') {
        box(magazine, M.tan, 0, 0.056, -0.138, 0.079, 0.037, 0.405, 0, 0, 0, 0.01);
        for (let k = 0; k < 19; k++) box(magazine, M.brass, 0, 0.061, 0.04 - k * 0.019, 0.081, 0.014, 0.009);
      }
      if (id === 'famas' || id === 'p90') {
        b(black, 0, 0.112, -0.15, 0.054, 0.026, 0.329);
        for (let z of [0.003, -0.3]) b(black, 0, 0.079, z, 0.042, 0.076, 0.028);
      }
      if (id === 'galil') b(M.sand, 0, 0.01, -0.05, 0.076, 0.045, 0.226);
      if (id === 'sg') b(M.sand, 0, -0.019, 0.004, 0.075, 0.067, 0.164);

      for (let i = 0; i < 4; i++) barrel(black, 0, -len + 0.015 + i * 0.014, 0.023, 0.008);
      for (let j of [-1, 1]) {
        for (let i = 0; i < 4; i++)
          cyl(g, edge, 0.036 * j, 0.004, 0.067 - i * 0.062, 0.006, 0.007, 0, PI / 2, 8);
        b(black, 0.037 * j, 0.007, -0.03, 0.005, 0.035, 0.112);
        b(edge, 0.039 * j, -0.019, 0.044, 0.008, 0.008, 0.054, -0.23);
        for (let i = 0; i < 5; i++) b(black, 0.036 * j, 0.015, -0.21 - i * 0.036, 0.003, 0.015, 0.021);
      }
      box(bolt, edge, -0.044, 0.011, -0.026, 0.019, 0.017, 0.109);
      cyl(bolt, black, 0.059, 0.014, 0.04, 0.011, 0.068, 0, PI / 2);
      ball(bolt, edge, 0.092, 0.014, 0.04, 0.015, 0.015, 0.015);
      if (f.heavy) {
        box(magazine, grip, 0, -0.129, -0.136, 0.152, 0.154, 0.162, 0, 0, 0, 0.017);
        b(steel, 0, 0.011, -0.037, 0.113, 0.091, 0.275);
        for (let k = 0; k < 9; k++)
          cyl(g, M.brass, -0.074 - k * 0.006, 0.016 - k * 0.013, -0.122, 0.009, 0.088, PI / 2);
        for (let i of [-1, 1]) b(edge, i * 0.032, -0.043, -0.528, 0.013, 0.022, 0.276);
      }
      if (!shotgun && !f.heavy && id !== 'p90') {
        let mz = bull ? 0.151 : id === 'mac' ? 0 : -0.118,
          steps = sniper ? 3 : compact ? 7 : ak ? 8 : 5;
        for (let i = 0; i < steps; i++) {
          let z = mz - (ak ? i * i * 0.00194 : i * 0.0015),
            y = -0.059 - i * 0.026,
            wide = compact ? 0.046 : 0.083;
          box(
            magazine,
            ak ? M.graphite : steel,
            0,
            y,
            z,
            compact ? 0.036 : 0.052,
            0.034,
            wide,
            ak ? i * 0.137 : 0.085,
          );
          for (let q of [-1, 1])
            for (let j = -1; j <= 1; j++)
              box(
                magazine,
                black,
                q * (compact ? 0.018 : 0.027),
                y,
                z + j * wide * 0.26,
                0.003,
                0.027,
                0.006,
                ak ? i * 0.137 : 0.065,
              );
        }
      }
      if (!ak && !shotgun && !bull)
        for (let i = 0; i < 20; i++) b(black, 0, 0.06, 0.091 - i * 0.021, 0.046, 0.01, 0.013, 0, 0);
      if (optic) {
        barrel(black, 0.094, -0.132, 0.035, 0.202);
        barrel(edge, 0.094, -0.028, 0.039, 0.023);
        barrel(M.glass, 0.094, -0.015, 0.033, 0.005);
        b(black, 0, 0.061, -0.135, 0.044, 0.065, 0.086);
        b(M.strip, 0, 0.095, -0.008, 0.004, 0.004, 0.006, 0, 0);
      } else if (sniper) {
        for (let z of [-0.04, -0.23]) {
          b(black, 0, 0.087, z, 0.052, 0.048, 0.048);
          barrel(edge, 0.117, z, 0.05, 0.03);
        }
        barrel(grip, 0.117, -0.108, 0.04, id === 'scout' ? 0.35 : 0.411);
        barrel(black, 0.117, -0.301, 0.056, 0.127, 0.068);
        barrel(black, 0.117, 0.075, 0.054, 0.117);
        for (let z of [0.133, 0.108, 0.036, -0.35, -0.31, -0.25]) barrel(edge, 0.117, z, 0.056, 0.008);
        barrel(M.glass, 0.117, 0.139, 0.046, 0.005);
        cyl(g, black, 0, 0.172, -0.117, 0.029, 0.045);
        cyl(g, black, -0.052, 0.12, -0.118, 0.026, 0.048, 0, PI / 2);
        for (let i = 0; i < 13; i++)
          b(
            M.trim,
            Math.cos(i * 0.48) * 0.049,
            0.117 + Math.sin(i * 0.48) * 0.049,
            0.142,
            0.002,
            0.004,
            0.002,
            0,
            0,
          );
      } else {
        b(black, 0, 0.045, -Math.min(0.48, len - 0.04), 0.018, 0.094, 0.025);
        mesh(g, new T.TorusGeometry(0.017, 0.004, 6, 16), black, 0, 0.095, -Math.min(0.48, len - 0.04));
        b(edge, 0, 0.084, -Math.min(0.48, len - 0.04), 0.004, 0.021, 0.007);
        b(black, 0, 0.074, 0.052, 0.059, 0.024, 0.035);
        for (let j of [-1, 1]) b(steel, j * 0.023, 0.092, 0.05, 0.014, 0.037, 0.051);
        b(M.trim, 0, 0.073, 0.071, 0.018, 0.004, 0.002);
      }
      for (let j of [-1, 1]) {
        for (let n = 0; n < 5; n++)
          box(g, M.iron, j * 0.0365, 0.032, 0.038 - n * 0.024, 0.002, 0.005, 0.013, 0.02);
        box(g, M.graphite, j * 0.0367, -0.019, -0.072, 0.002, 0.022, 0.09);
        for (let n = 0; n < 10; n++)
          box(g, n % 3 === 1 ? M.trim : M.iron, j * 0.038, -0.017, -0.05 - n * 0.004, 0.001, 0.007, 0.0015);
        for (let n of [-0.141, 0.089]) {
          cyl(g, M.graphite, j * 0.038, 0.012, n, 0.008, 0.013, 0, PI / 2, 10);
          box(g, M.iron, j * 0.045, 0.012, n, 0.001, 0.002, 0.011, 0.48);
        }
      }
      b(M.orange, -0.037, -0.002, 0.085, 0.002, 0.009, 0.022, 0, 0);
      glove(-0.023, -0.057, -0.314, false);
      glove(0.014, -0.094, 0.031, true);
    } else {
      const length = {
          p2k: 0.237,
          de: 0.278,
          tec: 0.323,
          five: 0.246,
          dual: 0.231,
          usp: 0.224,
          zeus: 0.16,
          p250: 0.202,
          glock: 0.211,
        }[id],
        pm = id === 'de' || id === 'dual' ? edge : grip;
      muzzle = 0.046 - length;
      b(black, 0, -0.019, -0.053, 0.053, 0.044, length - 0.034, 0, 0.008);
      box(bolt, pm, 0, 0.014, 0.046 - length / 2, 0.052, 0.056, length, 0, 0, 0, 0.009);
      for (let j = -1; j <= 1; j += 2) {
        for (let i = 0; i < 8; i++)
          box(bolt, black, j * 0.026, 0.016, 0.033 - i * 0.006, 0.002, 0.035, 0.003, -0.16);
        box(bolt, black, 0.017 * j, 0.049, 0.021, 0.014, 0.018, 0.023);
        box(bolt, M.trim, 0.017 * j, 0.05, 0.033, 0.004, 0.005, 0.002);
      }
      box(bolt, black, 0, 0.043, muzzle + 0.029, 0.008, 0.021, 0.023);
      barrel(black, 0.013, muzzle, 0.016, 0.037);
      cyl(can, black, 0, 0.013, muzzle - 0.097, 0.023, 0.188, PI / 2, 0, 20);
      for (let j = 0; j < 9; j++) cyl(can, edge, 0, 0.013, muzzle - 0.048 - j * 0.014, 0.024, 0.003, PI / 2);
      box(magazine, steel, 0, -0.137, 0.038, 0.05, 0.057, 0.064);
      if (id === 'tec') {
        barrel(steel, 0.015, -0.218, 0.029, 0.133);
        for (let i = 0; i < 7; i++) barrel(black, 0.015, -0.172 - i * 0.016, 0.03, 0.005);
        box(magazine, edge, 0, -0.134, -0.086, 0.043, 0.166, 0.061);
      }
      if (id === 'p250') b(M.graphite, 0, -0.015, -0.074, 0.058, 0.037, 0.146, 0.04);
      if (id === 'five') b(M.gunblue, 0, -0.011, -0.07, 0.057, 0.037, 0.195);
      if (id === 'dual') {
        b(M.woodAK, 0, -0.091, 0.024, 0.056, 0.108, 0.06, -0.28);
        barrel(black, 0.032, -0.087, 0.012, 0.181);
      }
      if (id === 'glock') b(M.iron, -0.027, -0.011, 0.018, 0.005, 0.014, 0.043);
      if (id === 'zeus') {
        b(state.yellowMat, 0, 0.006, -0.081, 0.066, 0.083, 0.116, 0, 0.008);
        for (let j of [-1, 1]) b(edge, j * 0.018, 0.022, -0.15, 0.008, 0.012, 0.031);
        for (let j = 0; j < 3; j++) b(black, 0, 0.012, -0.072 + j * 0.018, 0.068, 0.068, 0.007, -0.2, 0);
      }
      glove(0.014, -0.097, 0.04, true);
      if (id !== 'dual') glove(-0.035, -0.126, -0.021, false);
    }
  } else if (id === 'knife') {
    glove(0.007, -0.091, 0.055, true);
    glove(-0.36, -0.107, -0.14, false);
    b(black, 0, -0.048, 0.034, 0.044, 0.054, 0.192, -0.43);
    b(M.iron, 0, -0.007, -0.056, 0.051, 0.115, 0.017, -0.43);
    const pts = [
      [-0.05, 0.016],
      [-0.302, 0.153],
      [-0.232, 0.052],
      [-0.086, -0.026],
    ];
    const shape = new T.Shape(pts.map((a) => new T.Vector2(-a[0], a[1])));
    mesh(
      g,
      new T.ExtrudeGeometry(shape, {
        depth: 0.008,
        bevelThickness: 0.001,
        bevelSize: 0.002,
        bevelSegments: 1,
      }),
      edge,
      -0.004,
      0,
      0,
      0,
      PI / 2,
    );
    for (let i = 0; i < 9; i++)
      b(black, 0, i * 0.006 + 0.019, -0.07 - i * 0.011, 0.015, 0.01, 0.004, -0.47, 0);
  } else {
    glove(0.009, -0.092, 0.038, true);
    let gm = { he: M.olive, flash: M.iron, inc: M.red, decoy: M.blue, smoke: M.tan, molotov: M.olive }[id];
    cyl(g, gm, 0, -0.014, 0, 0.047, 0.138, 0, 0, 20);
    cyl(g, black, 0, 0.061, 0, 0.031, 0.035);
    for (let i = -2; i <= 2; i++)
      cyl(g, i === 1 ? M.orange : black, 0, i * 0.026, 0, 0.048, i === 1 ? 0.013 : 0.003);
    if (id === 'molotov') {
      cyl(g, M.olive, 0, 0.112, 0, 0.024, 0.117);
      b(M.trim, 0.02, 0.171, 0, 0.032, 0.094, 0.02, 0.63);
      b(M.red, 0, 0, 0, 0.092, 0.055, 0.092);
    }
    if (id === 'he') for (let i = 0; i < 6; i++) cyl(g, black, 0, 0, 0, 0.049, 0.005, i * 0.39, 0, 12);
    if (id === 'flash' || id === 'decoy')
      for (let i = 0; i < 3; i++) b(black, 0, -0.038 + i * 0.031, 0, 0.102, 0.013, 0.011);
    b(edge, 0.041, 0.004, 0.008, 0.015, 0.142, 0.025, 0, 0.005);
    mesh(g, new T.TorusGeometry(0.028, 0.004, 6, 18), edge, -0.034, 0.064, 0.025);
  }
  for (let part of [g, magazine, bolt, can]) joinColour(part, state.gunMaterial);
  for (let part of [handL, handR]) joinColour(part, state.clothMaterial);
  let twin = null;
  if (id === 'dual') {
    twin = root.clone();
    state.vm.add(twin);
    twin.visible = false;
  }
  root.visible = false;
  const pickup = group(new T.Group());
  for (let part of [g, magazine, bolt, can]) if (part !== can || id === 'usp') pickup.add(part.clone());
  joinColour(pickup, state.gunMaterial, true);
  // Indexação depois da cópia preserva a cor original do modelo de coleta.
  for (const part of [g, magazine, bolt, can, handL, handR, pickup]) {
    const mesh = part.children[0];
    if (mesh) mesh.geometry = T.mergeVertices(mesh.geometry);
  }
  return { root, g, magazine, bolt, can, muzzle, handL, handR, twin, drop: pickup.children[0].geometry };
}
function makeModels() {
  state.yellowMat = pbr(0xf7c625, 0.3, 0.43);
  state.gunMaterial = pbr(0xffffff, 0.57, 0.46, {
    vertexColors: true,
    roughnessMap: state.mat.metal.map,
    bumpMap: state.mat.metal.map,
    bumpScale: 0.0014,
  });
  state.clothMaterial = pbr(0xffffff, 0.06, 0.87, {
    vertexColors: true,
    bumpMap: state.mat.fabric.map,
    bumpScale: 0.001,
  });

  for (let [k, v] of Object.entries({ ally: 0x405e79, enemy: 0xad5b37, fabricSuit: 0x425061 })) {
    state.mat[k] = state.mat.fabric.clone();
    state.mat[k].color.set(v);
    state.mat[k].bumpScale = 0.002;
  }
  state.mat.woodAK = pbr(0x99502b, 0.12, 0.44);
  state.mat.sand = pbr(0xaf8855, 0.3, 0.51);
  state.mat.gunblue = pbr(0x405267, 0.53, 0.4);
  state.mat.graphite = pbr(0x343c42, 0.71, 0.5);
  state.mat.strip = pbr(0x65dec4, 0.2, 0.28);
  for (let id of ['ak', 'm4', 'glock', 'usp', 'knife']) getWeapon(id);
  for (let i = 0; i < 12; i++) {
    let agent = model(i < 6 ? 0 : 1, i);
    agent.r.visible = false;
    botModels.push(agent);
  }
  state.shieldView = group(state.vm);
  for (let i of [-1, 1])
    box(state.shieldView, state.mat.dark, i * 0.31, -0.017, 0, 0.285, 0.56, 0.058, 0, -i * 0.24);
  box(state.shieldView, state.mat.graphite, 0, -0.29, 0, 0.92, 0.39, 0.055);
  box(state.shieldView, state.mat.iron, 0, 0.132, 0, 0.436, 0.048, 0.042);
  state.shieldView.position.set(0, -0.04, -0.51);
  state.shieldView.visible = false;
  state.bombMesh = group(state.scene);
  box(state.bombMesh, state.mat.olive, 0, 0.061, 0, 0.42, 0.12, 0.268, 0, 0, 0, 0.023);
  box(state.bombMesh, state.mat.dark, 0, 0.14, 0, 0.2, 0.07, 0.158);
  for (let j of [-1, 1]) box(state.bombMesh, state.mat.boot, j * 0.129, 0.074, 0, 0.045, 0.149, 0.28);
  let led = mesh(
    state.bombMesh,
    new T.SphereGeometry(0.032, 8, 6),
    new T.MeshBasicMaterial({ color: 0xff3211 }),
    0,
    0.184,
    0,
  );
  state.bombMesh.userData.led = led;
}
function viewModels(p, dt) {
  firstBody(p);
  animateAgents(p, dt);
  state.bombMesh.visible = !!state.bomb.pos;
  state.bombMesh.userData.led.visible = state.bomb.planted && state.now - state.bomb.lastBeep < 0.128;
  if (state.bomb.pos) state.bombMesh.position.copy(state.bomb.pos);
  animateWeapon(p, dt);
  state.shieldView.visible = !!p.shieldUp;
  if (state.shieldView.visible) state.hand.root.visible = false;
}

function joinColour(group, material, preserve = false) {
  group.updateWorldMatrix(true, true);
  const inv = group.matrixWorld.clone().invert(),
    list = [];
  group.traverse((o) => {
    if (!o.isMesh) return;
    const geo = colouredGeometry(o, inv);
    if (preserve && o.geometry.attributes.color)
      geo.setAttribute('color', o.geometry.attributes.color.clone());
    list.push(geo);
  });
  if (!list.length) return;
  group.clear();
  const o = mesh(group, T.mergeGeometries(list), material, 0, 0, 0);
  o.castShadow = o.receiveShadow = false;
  o.userData.fixed = true;
  return o;
}
function getWeapon(id) {
  if (weapons[id]) return weapons[id];
  if (!state.gunSimple) {
    state.gunSimple = new T.MeshLambertMaterial({ vertexColors: true });
    state.clothSimple = state.gunSimple;
  }
  return (weapons[id] = buildGun(id));
}
function poseMag(model, id, r, bolt, kick) {
  const mag = model.magazine,
    left = model.handL;
  let release = Math.sin(Math.PI * clamp((r - 0.12) / 0.57, 0, 1)),
    reach = Math.sin(Math.PI * clamp((r - 0.015) / 0.745, 0, 1));
  const slide = Math.sin(Math.PI * clamp((r - 0.716) / 0.265, 0, 1));
  const upper = id === 'p90',
    tube = guns[id].pellets > 1,
    compact = guns[id].slot === 2;
  mag.position.set(-0.075 * release, (upper ? 0.192 : -0.277) * release, release * 0.096);
  mag.rotation.x = -0.43 * release;
  left.position.set(
    -0.053 * release + 0.034 * reach,
    mag.position.y * 0.92 - 0.039 * reach + slide * 0.125,
    (compact ? 0.037 : 0.176) * reach + 0.083 * release + slide * 0.234,
  );
  left.rotation.x = -0.23 * reach;
  left.rotation.z = 0.22 * slide;
  if (tube) left.position.set(0, -0.095 * release, 0.119 * bolt + 0.093 * Math.abs(Math.sin(r * PI * 4)));
  model.bolt.position.z = slide * 0.083 + bolt * 0.116 + kick * (compact ? 0.048 : 0.012);
}

function animateWeapon(p, dt) {
  if (state.hand) {
    state.hand.root.visible = false;
    if (state.hand.twin) state.hand.twin.visible = false;
  }
  state.hand = getWeapon(p.id);
  applyFinish(state.hand);
  let g = guns[p.id],
    ob = state.hand.root,
    small = g.slot === 2 || g.slot === 5,
    r = p.reload ? 1 - p.reload / g.reload : 0,
    load = Math.sin(PI * r),
    kick = p.recoil,
    swap = clamp(p.swap / 0.32, 0, 1),
    swing = p.id === 'knife' ? Math.sin((PI * p.wait) / 0.43) : 0;
  const pump =
    g.bolt || p.id === 'nova' ? Math.sin(PI * clamp((g.gap - p.wait - 0.17) / (g.gap * 0.65), 0, 1)) : 0;
  const inspect =
      state.me === p && state.inspecting > 0 ? Math.sin(Math.PI * (1 - state.inspecting / 2.5)) ** 1.3 : 0,
    travel = inspect * (1 - state.inspecting / 2.5);
  let speed = p.speed / 5,
    sideKick = p.id === 'dual' && p.leftShot ? 0 : kick;
  ob.visible = true;
  ob.position.set(
    0.173 + Math.sin(p.step) * speed * 0.012 + state.swX - 0.067 * load - 0.14 * swing + 0.018 * inspect,
    (g.bolt ? -0.218 : small ? -0.134 : -0.161) -
      0.014 * Math.cos(2 * p.step) * speed +
      0.0031 * Math.sin(state.now * 2.9) +
      0.039 * sideKick +
      state.swY -
      0.181 * swap -
      0.043 * load +
      0.1 * swing +
      0.105 * inspect,
    (small ? -0.47 : -0.422) + 0.092 * sideKick + 0.046 * swap - 0.17 * swing - 0.344 * inspect,
  );
  ob.rotation.set(
    0.023 + sideKick * 0.155 - 0.63 * swap + 0.34 * load + 0.18 * inspect,
    0.136 + 0.45 * load + 0.61 * swing + state.swX * 0.48 + inspect * 1.37,
    -0.026 - 0.68 * load - 0.6 * swing + 0.95 * inspect - 1.6 * travel,
  );
  if (state.zoom) {
    ob.position.set(0, -0.41, -0.51 + 0.031 * kick);
    ob.rotation.set(0.016, 0, 0);
  }
  state.hand.can.visible = p.id === 'usp' && p.bag[p.slot].sil;
  for (let part of [
    state.hand.g,
    state.hand.bolt,
    state.hand.can,
    state.hand.magazine,
    state.hand.handL,
    state.hand.handR,
  ]) {
    const m = part.children[0];
    if (m)
      m.material = state.lightMode
        ? state.gunSimple
        : part === state.hand.handL || part === state.hand.handR
          ? state.clothMaterial
          : state.gunMaterial;
  }
  poseMag(state.hand, p.id, r, pump, sideKick);
  const reachDoor = Math.sin((PI * (p.reach || 0)) / 0.47);
  state.hand.handL.position.z -= 0.24 * reachDoor;
  state.hand.handL.position.y += 0.134 * reachDoor;
  state.hand.handL.position.x -= inspect * 0.027;
  state.hand.handL.position.z -= inspect * 0.066;
  state.hand.handL.rotation.z += inspect * 0.28;
  if (state.hand.twin) {
    let twin = state.hand.twin;
    twin.visible = ob.visible;
    ob.position.x += 0.044;
    twin.position.copy(ob.position);
    twin.position.x = -ob.position.x;
    twin.position.z -= 0.034 + sideKick * 0.08;
    twin.rotation.set(
      0.05 + (p.leftShot ? kick * 0.155 : 0) - swap * 0.59 + 0.35 * load,
      -ob.rotation.y,
      -ob.rotation.z,
    );
    twin.scale.x = -1;
    twin.children[4].position.copy(state.hand.magazine.position);
    twin.children[5].position.z = p.leftShot ? kick * 0.05 : 0;
    twin.children[6].visible = false;
  }
  const decay = Math.exp(-dt * 13);
  state.swX *= decay;
  state.swY *= decay;
  let muzzle = state.hand.twin && p.leftShot ? state.hand.twin : ob,
    fl = state.lights[3];
  fl.position
    .set(0, 0.017, state.hand.muzzle - (state.hand.can.visible ? 0.185 : 0.026))
    .applyQuaternion(muzzle.quaternion)
    .add(muzzle.position);
  state.muzzleSprite.position.copy(fl.position);
  state.muzzleSprite.visible = fl.intensity > 0.09 && ob.visible;
  if (state.muzzleSprite.visible) {
    state.muzzleSprite.material.rotation = rnd(0, 6);
    state.muzzleSprite.scale.setScalar(0.19 + fl.intensity * 0.028);
  }
  for (let a of puffs) {
    a.ttl -= dt;
    a.o.visible = a.ttl > 0 && ob.visible;
    if (a.o.visible) {
      a.o.position.y += dt * 0.101;
      a.o.position.x += dt * a.drift;
      a.o.scale.setScalar(0.049 + (0.76 - a.ttl) * 0.115);
      a.o.material.opacity = a.ttl * 0.26;
    }
  }
  if (p.chain >= 6 && state.now - state.lastShot < 0.36 && state.now > state.nextPuff) {
    const a = puffs.find((a) => a.ttl <= 0);
    if (a) {
      a.ttl = 0.76;
      a.drift = rnd(-0.039, 0.023);
      a.o.position.copy(fl.position);
      state.nextPuff = state.now + 0.078;
    }
  }
}

// O acabamento é calculado no espaço local, uma vez por seleção.
function applyFinish(model) {
  const which = Number($('skin').value);
  if (model.finish === which) return;
  model.finish = which;
  const co = new T.Color();
  for (let group of [model.g, model.magazine, model.bolt, model.can]) {
    const mesh = group.children[0];
    if (!mesh) continue;
    let { position: p, color: c } = mesh.geometry.attributes;
    if (!mesh.geometry.userData.original) mesh.geometry.userData.original = c.array.slice();
    const base = mesh.geometry.userData.original;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        j = 3 * i;
      const light = Math.max(base[j], base[j + 1], base[j + 2]),
        a = Math.sin(65 * z + 24 * y) + Math.cos(96 * x + 29 * z - 93 * y);
      if (!which || light > 0.73) {
        c.setXYZ(i, base[j], base[j + 1], base[j + 2]);
        continue;
      }
      if (which === 1) co.set(a > 0 ? 0x4e585f : 0x18232d);
      if (which === 2) co.set(light < 0.009 ? 0x352414 : 0xffb520);
      if (which === 3) co.set(a > 0.52 ? 0xd5b880 : a < -0.61 ? 0x574d3d : 0x97804c);
      if (which === 4)
        co.set(Math.sin(z * 96 + Math.cos(74 * y + 32 * x) * 1.1) > -0.24 ? 0xff6709 : 0x121519);
      co.multiplyScalar(0.78 + light * 0.9);
      c.setXYZ(i, co.r, co.g, co.b);
    }
    c.needsUpdate = true;
  }
}

export { getWeapon, joinColour, makeModels, viewModels };
