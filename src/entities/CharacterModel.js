import { PI, V, botModels, clamp, eye, lerp, point, polar, state } from '../core/Context.js';
import { clear } from '../core/Physics.js';
import { T } from '../core/Three.js';
import { ball, box, colouredGeometry, cyl, group, mesh, rod } from '../maps/MapBuilder.js';
import { getWeapon, joinColour } from '../weapons/Viewmodel.js';
import { guns } from '../weapons/WeaponCatalog.js';
// Uma única malha articulada por combatente, com iluminação nas bordas.
const rigs = [],
  distantRigs = [],
  agentMats = [];
function agentMat(hidden) {
  if (agentMats[+hidden]) return agentMats[+hidden];
  let m = new T.MeshLambertMaterial({ vertexColors: true });
  if (hidden) Object.assign(m, { transparent: true, depthWrite: false, depthFunc: T.GreaterDepth });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
   float rim=pow(1.0-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),2.4);
   ${hidden ? 'if(rim<0.08)discard;outgoingLight=vec3(.10,.62,1.65);diffuseColor.a=.19+rim*.61;' : 'outgoingLight+=vec3(.26,.27,.26)*rim+diffuseColor.rgb*.31;'}
   #include <opaque_fragment>`,
    );
  };
  m.customProgramCacheKey = () => 'agent' + hidden;
  return (agentMats[+hidden] = m);
}
function model(team, index) {
  let M = state.mat,
    d = M.dark,
    b = M.black,
    f = team ? M.enemy : M.ally,
    r = group(state.scene),
    bones = [];
  function joint(parent, x, y, z) {
    const a = new T.Bone();
    bones.push(a);
    a.position.set(x, y, z);
    parent.add(a);
    return a;
  }
  const hip = joint(r, 0, 0.9, 0),
    chest = joint(hip, 0, 0.04, 0),
    head = joint(chest, 0, 0.665, -0.024),
    legs = [],
    arms = [];
  for (let i of [-1, 1]) {
    const leg = joint(hip, i * 0.127, -0.01, 0),
      knee = joint(leg, 0, -0.418, 0);
    legs.push({ leg, knee, i });
    arms.push(joint(chest, i * 0.237, 0.388, 0));
  }
  const elbows = arms.map((a, j) => joint(a, j ? 0.08 : -0.08, -0.225, -0.161));
  if (!rigs[team]) {
    for (let i = -2; i <= 2; i++)
      for (let j = 0; j < 3; j++)
        box(chest, team ? M.olive : M.iron, 0.072 * i, 0.334 + 0.036 * j, -0.181, 0.067, 0.017, 0.027);
    box(chest, team ? M.olive : M.gunblue, 0, 0.29, 0.274, 0.36, 0.395, 0.21, 0, 0, 0, 0.039);
    for (let i of [-1, 1]) box(chest, M.boot, 0.124 * i, 0.28, 0.383, 0.035, 0.337, 0.028);
    const pant = team ? M.tan : M.fabricSuit,
      vest = team ? M.boot : M.dark;
    box(chest, team ? M.tan : M.ally, 0, 0.342, team ? 0.318 : 0.263, 0.17, 0.058, 0.017);
    for (let j = -2; j <= 2; j++)
      box(chest, team ? M.boot : M.sky, j * 0.029, 0.342, team ? 0.332 : 0.277, 0.012, 0.037, 0.013);
    cyl(hip, pant, 0, 0.013, 0, 0.201, 0.183, 0, 0, 9, 0.214).scale.z = 0.71;
    cyl(chest, f, 0, 0.223, 0, 0.272, 0.457, 0, 0, 10, 0.193).scale.z = 0.637;
    box(chest, vest, 0, 0.26, 0, 0.433, 0.353, 0.343, 0, 0, 0, 0.046);
    box(chest, b, 0, 0.039, 0, 0.448, 0.085, 0.33);
    box(chest, M.iron, 0, 0.042, -0.17, 0.081, 0.058, 0.018);
    box(chest, team ? M.tan : M.gunblue, 0, 0.271, 0.2, 0.344, 0.403, team ? 0.199 : 0.093, 0, 0, 0, 0.027);
    for (let i of [-1, 1]) {
      box(chest, pant, i * 0.122, 0.304, 0.216, 0.055, 0.312, team ? 0.204 : 0.113);
      box(chest, vest, i * 0.123, 0.157, team ? 0.304 : 0.255, 0.069, 0.09, 0.041);
      box(chest, M.iron, i * 0.123, 0.151, team ? 0.326 : 0.277, 0.048, 0.022, 0.015);
      box(chest, pant, i * 0.184, 0.276, 0.132, 0.092, 0.303, 0.057, -0.05);
      for (let j = 0; j < 3; j++)
        box(chest, vest, i * 0.055, 0.116 + j * 0.047, team ? 0.31 : 0.256, 0.093, 0.017, 0.017);
      box(chest, b, i * 0.094, 0.343, team ? 0.304 : 0.252, 0.152, 0.082, 0.015);

      box(chest, vest, i * 0.142, 0.445, -0.016, 0.071, 0.062, 0.305);
      box(chest, M.iron, i * 0.143, 0.35, -0.177, 0.051, 0.053, 0.023);
      box(chest, M.boot, i * 0.217, 0.014, 0.048, 0.107, 0.146, 0.11);
    }
    for (let i = -1; i <= 1; i++) {
      box(chest, team ? M.tan : M.gunblue, i * 0.117, 0.194, -0.187, 0.107, 0.163, 0.064);
      box(chest, vest, i * 0.117, 0.239, -0.222, 0.1, 0.041, 0.011);
    }
    cyl(chest, team ? M.tan : M.fabricSuit, 0, 0.5, 0, 0.172, 0.139, 0.11, 0, 9, 0.21);
    ball(head, team ? M.boot : M.black, 0, 0, 0, 0.144, 0.181, 0.153, 10);
    box(head, team ? M.skin : M.glass, 0, 0.013, -0.121, 0.255, 0.074, 0.081, 0, 0, 0, 0.023);
    if (!team) {
      rod(head, M.iron, V(-0.165, 0.014, -0.038), V(-0.123, -0.086, -0.18), 0.008);
      ball(head, M.black, -0.12, -0.08, -0.182, 0.022, 0.018, 0.027);
      for (let i of [-1, 1]) {
        box(head, M.olive, i * 0.174, 0, 0.008, 0.039, 0.106, 0.083, 0, 0, 0, 0.015);
        box(head, M.iron, i * 0.19, 0.022, 0, 0.009, 0.066, 0.055);
      }
      box(head, M.blue, 0, 0.01, -0.165, 0.237, 0.047, 0.014);
      box(head, M.sky, 0, 0.027, -0.174, 0.211, 0.007, 0.005);
      for (let i of [-1, 1]) box(head, M.black, i * 0.154, -0.009, 0.012, 0.061, 0.137, 0.095);
    } else {
      for (let i of [-1, 1]) box(head, b, i * 0.053, 0.018, -0.164, 0.037, 0.017, 0.01);
      cyl(head, M.tan, 0, -0.091, -0.018, 0.162, 0.102, -0.09, 0.12, 10, 0.182);
      for (let j = 0; j < 3; j++)
        cyl(head, M.boot, 0, -0.061 - j * 0.032, -0.018, 0.165 + j * 0.006, 0.008, -0.09, 0.12, 10);
      cyl(head, M.red, 0, 0.092, 0, 0.132, 0.044, 0.065, 0, 14, 0.15).scale.z = 1.06;
      for (const i of [-1, 1]) {
        box(head, M.boot, i * 0.067, 0.037, -0.166, 0.075, 0.012, 0.008, 0, 0, i * 0.16);
        box(head, M.tan, i * 0.106, -0.036, -0.129, 0.02, 0.149, 0.01, 0.174, i * 0.57, 0.07);
        box(head, M.boot, i * 0.124, -0.067, -0.117, 0.014, 0.09, 0.018, 0.124, i * 0.47, 0.1);
        box(head, d, i * 0.143, 0.001, 0.013, 0.035, 0.091, 0.076, 0, 0, 0, 0.011);
      }
      box(head, M.red, 0.061, 0.059, 0.14, 0.044, 0.104, 0.023, 0.43, 0, -0.36);
      box(head, M.red, 0.099, 0.013, 0.142, 0.035, 0.083, 0.019, 0.27, 0, -0.643);
    }
    for (const { leg, knee, i } of legs) {
      cyl(leg, pant, 0, -0.194, 0, 0.126, 0.426, 0, 0, 9, 0.101);
      for (let t of [0.138, 0.243, 0.286]) {
        const rr = 0.133 - 0.067 * t;
        cyl(leg, pant, 0, -t, 0, rr, 0.05, -0.142, i * 0.133, 9, rr - 0.011);
      }
      ball(knee, pant, 0, 0.004, 0, 0.104, 0.132, 0.101, 8);
      box(leg, vest, i * 0.088, -0.195, 0.017, 0.088, 0.174, 0.19, 0, 0, 0, 0.016);
      box(leg, d, i * 0.136, -0.146, 0.017, 0.021, 0.055, 0.165);
      box(leg, b, i * 0.142, -0.171, 0.017, 0.023, 0.045, 0.028);
      cyl(knee, pant, 0, -0.18, 0, 0.102, 0.359, 0, 0, 8, 0.081);
      box(knee, d, 0, -0.009, -0.069, 0.165, 0.179, 0.103, 0, 0, 0, 0.027);
      cyl(knee, vest, 0, -0.126, 0, 0.101, 0.028, 0, 0, 8);
      cyl(leg, d, 0, -0.328, 0, 0.107, 0.033, 0, 0, 8);
      box(knee, d, 0, -0.294, 0.069, 0.123, 0.077, 0.054);
      cyl(knee, b, 0, -0.315, 0, 0.093, 0.197, 0, 0, 8, 0.098);
      box(knee, M.boot, 0, -0.397, -0.052, 0.175, 0.135, 0.305, 0, 0, 0, 0.026);
      box(knee, b, 0, -0.454, -0.052, 0.179, 0.034, 0.312);
    }
    arms.forEach((a, j) => {
      let i = j * 2 - 1,
        end = V(j ? -0.106 : 0.278, -0.013, j ? -0.29 : -0.526),
        el = V(i * 0.08, -0.225, -0.161);
      rod(a, f, V(), el, 0.092, 9, 0.108);
      let fore = elbows[j],
        tip = end.clone().sub(el);
      rod(fore, f, V(), tip, 0.067, 8, 0.096);
      ball(a, f, 0, -0.028, 0, 0.116, 0.117, 0.115, 8);
      rod(a, d, V(i * 0.033, -0.101, -0.07), V(i * 0.05, -0.135, -0.097), 0.106, 9, 0.107);
      rod(fore, b, V(), tip.clone().multiplyScalar(0.215), 0.098, 8, 0.103);
      rod(fore, M.boot, tip.clone().multiplyScalar(0.76), tip, 0.081, 8, 0.079);
      box(a, team ? M.brass : M.strip, i * 0.112, -0.05, -0.032, 0.022, 0.061, 0.114);
      ball(fore, b, tip.x, tip.y, tip.z, 0.073, 0.084, 0.08, 8);
      for (let k = 0; k < 3; k++)
        box(fore, d, tip.x + i * 0.043, tip.y + 0.019 - k * 0.027, tip.z - 0.045, 0.043, 0.021, 0.057);
      box(a, vest, i * 0.08, -0.018, 0.023, 0.053, 0.175, 0.176, -0.19, 0, -i * 0.49, 0.019);
    });
    if (team) box(chest, M.tan, 0, 0.26, -0.233, 0.064, 0.55, 0.023, 0, 0, -0.59);
    else for (let side of [-1, 1]) box(head, M.iron, 0.16 * side, 0.062, -0.02, 0.023, 0.034, 0.179);
    r.updateMatrixWorld(true);
    let parts = [],
      distant = [];
    bones.forEach((a, j) => {
      for (let o of [...a.children])
        if (o.isMesh) {
          let geo = colouredGeometry(o, new T.Matrix4()),
            n = geo.attributes.position.count,
            idx = new Uint16Array(n * 4),
            w = new Float32Array(n * 4);
          for (let i = 0; i < n; i++) {
            idx[i * 4] = j;
            w[i * 4] = 1;
          }
          geo.setAttribute('skinIndex', new T.BufferAttribute(idx, 4));
          geo.setAttribute('skinWeight', new T.BufferAttribute(w, 4));
          parts.push(geo);
          // Laçadeiras e presilhas deixam de afetar a silhueta a longa distância.
          o.geometry.computeBoundingBox();
          if (o.geometry.boundingBox.getSize(V()).multiply(o.scale).length() > 0.136) distant.push(geo);
          a.remove(o);
        }
    });
    rigs[team] = T.mergeVertices(T.mergeGeometries(parts));
    distantRigs[team] = T.mergeVertices(T.mergeGeometries(distant));
  }
  const skeleton = new T.Skeleton(bones),
    skin = new T.SkinnedMesh(rigs[team], agentMat(false));
  r.add(skin);
  skin.add(hip);
  skin.updateMatrixWorld(true);
  skin.bind(skeleton);
  skin.frustumCulled = false;
  const ghost = new T.SkinnedMesh(rigs[team], agentMat(true));
  ghost.bind(skeleton, new T.Matrix4());
  ghost.frustumCulled = false;
  ghost.renderOrder = 4;
  r.add(ghost);
  const shade = mesh(r, new T.PlaneGeometry(1.48, 1.21), M.shadow, 0, 0.013, 0, -PI / 2);
  shade.castShadow = shade.receiveShadow = false;
  const weapon = mesh(chest, getWeapon(team ? 'ak' : 'm4').drop, state.gunSimple, 0.096, 0.41, -0.299);
  weapon.castShadow = weapon.receiveShadow = false;
  weapon.userData.fixed = true;
  const badge = box(chest, M.brass, 0, 0.36, -0.224, 0.164, 0.11, 0.037);
  badge.castShadow = false;
  const cover = box(chest, M.iron, 0, 0.012, -0.512, 0.79, 1.11, 0.059);
  cover.castShadow = false;
  const helmet = helmetPart(head, team);
  return { helmet, elbows, weapon, badge, cover, r, skin, ghost, hip, chest, head, legs, arms, shade };
}
// O perfil distante reutiliza a cor e as dimensões características de cada família.
const longRangeGeometry = new Map();
function distantGun(id) {
  if (longRangeGeometry.has(id)) return longRangeGeometry.get(id);
  const g = guns[id],
    M = state.mat,
    pistol = g.slot === 2 || id === 'zeus';
  if (g.slot === 3 || g.slot === 4) return getWeapon(id).drop;
  const root = new T.Group(),
    len = pistol ? 0.14 : g.optic === 6 ? 0.72 : g.cat === 1 && !g.heavy && g.pellets === 1 ? 0.32 : 0.52;
  const finish =
    id === 'ak' ? M.woodAK : id === 'aug' ? M.olive : id === 'scar' || id === 'sg' ? M.sand : M.graphite;
  box(root, M.dark, 0, 0, -len * 0.32, 0.075, 0.09, len + 0.08);
  box(root, M.black, 0, -0.07, 0.022, 0.055, 0.145, 0.072, -0.11);
  if (!pistol) {
    box(root, finish, 0, 0, 0.178, 0.064, 0.116, 0.244);
    box(root, finish, 0, 0.01, -len * 0.66, 0.09, 0.098, len * 0.34);
    box(root, M.black, 0, -0.109, -0.107, g.heavy ? 0.14 : 0.064, 0.158, 0.094, id === 'ak' ? 0.28 : 0);
    box(root, M.black, 0, 0.007, -len * 0.94, 0.044, 0.044, 0.24);
    if (g.optic) box(root, M.iron, 0, 0.091, -0.108, 0.065, 0.068, 0.22);
  }
  if (g.silent || id === 'usp') box(root, M.black, 0, 0.015, -len - 0.089, 0.059, 0.059, 0.22);
  const geo = joinColour(root, state.gunSimple).geometry;
  longRangeGeometry.set(id, geo);
  return geo;
}
function animateAgents(p, dt) {
  const e = state.camera.position,
    forward = polar(p.yaw, p.pitch),
    cone = Math.cos(Math.atan(Math.tan((state.camera.fov * PI) / 360) * Math.hypot(state.camera.aspect, 1)));
  for (const u of state.players) {
    let { helmet, elbows, weapon, badge, cover, r, skin, ghost, hip, chest, head, arms, legs, shade } =
        botModels[u.side * 6 + (u.i % state.squad)],
      t = state.now - u.deadAt,
      dead = !u.hp;
    const q = point(u, 0.96),
      dir = q.clone().sub(e),
      d = dir.length(),
      ally = !dead && p.side === u.side && d < 14;
    if (u.dormant || p === u || t > 6 || dir.dot(forward) < d * cone - 2) {
      r.visible = false;
      continue;
    }
    const behind =
      d > 2 && !clear(e, q, false) && !clear(e, eye(u), false) && !clear(e, point(u, 0.22), false);
    if (
      behind &&
      !ally &&
      d > 15 &&
      !clear(e, q.clone().add(V(0.37, 0, 0.34)), false) &&
      !clear(e, q.clone().add(V(-0.37, 0, -0.34)), false)
    ) {
      r.visible = false;
      continue;
    }
    weapon.visible = !dead && !u.action && !u.shieldUp;
    badge.visible = !!u.vip;
    cover.visible = !!u.shieldUp && !dead;
    const far = d > (state.zoom ? 29 : state.lightMode ? 7 : 14);
    skin.geometry = ghost.geometry = (far ? distantRigs : rigs)[u.side];
    if (weapon.visible) weapon.geometry = far ? distantGun(u.id) : getWeapon(u.id).drop;
    r.visible = true;
    r.position.set(u.x, u.y, u.z);
    r.rotation.y = u.yaw;
    ghost.visible = ally && behind;
    shade.visible = !behind;
    skin.visible = true;
    const fall = dead ? clamp(t * t * 3.7, 0, 1) : 0,
      walk = clamp(u.speed / 4, 0, 1) * (1 - fall),
      phase = u.step,
      duck = u.duck;
    hip.position.y = 0.898 - 0.448 * duck - Math.abs(Math.sin(phase)) * 0.056 * walk;
    hip.position.z = duck * 0.147;
    hip.rotation.x = -fall * 1.55 * Math.cos(u.fallDir || 0);
    hip.rotation.z = fall * 1.55 * Math.sin(u.fallDir || 0);
    if (dead)
      hip.position.y =
        lerp(hip.position.y, 0.219, fall) + Math.sin(PI * clamp((t - 0.52) / 0.18, 0, 1)) * 0.05;
    chest.rotation.set(
      u.pitch * 0.79 - 0.125 * walk - 0.217 * duck + u.recoil * 0.069,
      Math.sin(phase) * 0.103 * walk,
      0,
    );
    head.rotation.x = u.pitch * 0.21 + 0.12 * walk;
    const strafe = clamp((Math.cos(u.yaw) * u.vx - Math.sin(u.yaw) * u.vz) / 5, -1, 1);
    if (u.action) {
      chest.rotation.x -= 0.48;
      hip.position.y -= 0.12;
    }
    let load = u.action
      ? 0.67 + Math.sin(state.now * 12) * 0.23
      : u.reload
        ? Math.sin(PI * (1 - u.reload / guns[u.id].reload))
        : 0;
    helmet.visible = u.helmet && !dead;
    elbows[0].rotation.x = load * 1.15;
    elbows[1].rotation.x = -0.26 * load;
    weapon.rotation.x = -load * 0.41;
    arms[0].rotation.set(-0.97 * load + fall * 1.43, 0.31 * load, fall * 0.83);
    arms[1].rotation.set(0.41 * load + fall * 1.1, 0, -fall * 0.96);
    for (const { leg, knee, i } of legs) {
      let wave = Math.sin(phase) * i * walk,
        bend = Math.max(0, i * Math.cos(phase)) * walk * 0.91;
      leg.rotation.set(
        wave * 0.68 + duck * 1.235 + bend * 0.54,
        0,
        i * (0.069 + fall * 0.24) + wave * strafe * 0.38,
      );
      knee.rotation.x = -bend - duck * 1.964;
    }
  }
}
function helmetPart(parent, team) {
  const a = group(parent),
    m = team ? state.mat.olive : state.mat.gunblue;
  ball(a, m, 0, 0.098, 0.008, 0.174, 0.133, 0.184);
  cyl(a, state.mat.dark, 0, 0.058, 0, 0.177, 0.049, 0, 0, 12, 0.172).scale.z = 1.08;
  box(a, state.mat.iron, 0, 0.11, -0.165, 0.083, 0.075, 0.036);
  for (let i of [-1, 1]) {
    box(a, state.mat.dark, i * 0.148, 0.127, 0.014, 0.029, 0.038, 0.144);
    for (let k = -2; k <= 2; k++) box(a, m, i * 0.163, 0.128, 0.01 + 0.028 * k, 0.015, 0.026, 0.014);
  }
  joinColour(a, state.gunSimple);
  return a;
}

function firstBody(p) {
  if (!state.ownLegs) {
    state.ownLegs = group(state.scene);
    for (const i of [-1, 1]) {
      let a = group(state.ownLegs, i * 0.126, 0.86, 0.042);
      cyl(a, state.mat.fabricSuit, 0, -0.219, 0, 0.098, 0.45, 0, 0, 10, 0.126);
      cyl(a, state.mat.olive, 0, -0.572, -0.03, 0.091, 0.388);
      box(a, state.mat.dark, 0, -0.401, -0.107, 0.158, 0.189, 0.068, 0, 0, 0, 0.027);
      box(a, state.mat.boot, 0, -0.777, -0.088, 0.19, 0.167, 0.356, 0, 0, 0, 0.037);
      joinColour(a, state.gunSimple);
    }
  }
  state.ownLegs.visible = p.hp > 0 && p.pitch < -0.62 && !state.zoom;
  if (state.ownLegs.visible) {
    state.ownLegs.position.set(p.x, p.y, p.z);
    state.ownLegs.rotation.y = p.yaw;
    state.ownLegs.children.forEach((a, j) => {
      a.rotation.x = (j ? 1 : -1) * Math.sin(p.step) * p.speed * 0.09 + p.duck * 0.46;
      a.position.y = 0.86 - p.duck * 0.27;
      a.scale.y = 1 - p.duck * 0.29;
    });
  }
}

export { animateAgents, firstBody, helmetPart, model };
