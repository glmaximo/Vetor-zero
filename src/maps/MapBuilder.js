import { PI, TAU, V, canvas, pr, solids, state } from '../core/Context.js';
import { pbr, tex } from '../core/Engine.js';
import { addBox, clear, localBoxes, terrain } from '../core/Physics.js';
import { T } from '../core/Three.js';
// Geometrias repetidas compartilham um material e são agrupadas por lote.
function mesh(g, geo, m, x, y, z, rx = 0, ry = 0, rz = 0) {
  const o = new T.Mesh(geo, m);
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  o.castShadow = o.receiveShadow = true;
  g.add(o);
  return o;
}
function box(g, m, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0, r = 0) {
  const geo = r ? new T.RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d);
  return mesh(g, geo, m, x, y, z, rx, ry, rz);
}
function cyl(g, m, x, y, z, r, h, rx = 0, rz = 0, n = 12, r2 = r) {
  return mesh(g, new T.CylinderGeometry(r, r2, h, n), m, x, y, z, rx, 0, rz);
}
function ball(g, m, x, y, z, w, h, d, n = 12) {
  const a = mesh(g, new T.SphereGeometry(1, n, 8), m, x, y, z);
  a.scale.set(w, h, d);
  return a;
}
function rod(g, m, a, b, r, n = 7, r2 = r) {
  let v = b.clone().sub(a),
    p = a.clone().lerp(b, 0.5),
    o = cyl(g, m, p.x, p.y, p.z, r, v.length(), 0, 0, n, r2);
  o.quaternion.setFromUnitVectors(V(0, 1, 0), v.normalize());
  return o;
}
function group(parent, x = 0, y = 0, z = 0, rot = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  g.rotation.y = rot;
  parent.add(g);
  return g;
}

// Malhas estáticas. As peças de cor diferente compartilham o mesmo material
// quando usam o mesmo mapa de textura. O atributo de cor preserva a pintura.
const placards = [],
  mapBatches = [],
  projectionFrustum = new T.Frustum(),
  vpMatrix = new T.Matrix4();
const lastCull = { x: 1e4, y: 0, z: 0, yaw: 0, pitch: 0, fov: 0 };
function colouredGeometry(o, inv, indexed = false) {
  const a = !indexed && o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
  a.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld));
  let c = o.material.color,
    arr = new Float32Array(a.attributes.position.count * 3);
  for (let i = 0; i < arr.length; i += 3) {
    arr[i] = c.r;
    arr[i + 1] = c.g;
    arr[i + 2] = c.b;
  }
  a.setAttribute('color', new T.BufferAttribute(arr, 3));
  return a;
}
function packMap(g) {
  g.updateWorldMatrix(true, true);
  const inv = g.matrixWorld.clone().invert(),
    byMaterial = new Map(),
    decals = [];
  g.traverse((o) => {
    if (!o.isMesh) return;
    if (o.material.transparent) {
      decals.push(o);
      return;
    }
    const m = o.material,
      key = m.map?.id || 0;
    let batch = byMaterial.get(key);
    if (!batch) {
      let mat = m.clone();
      mat.color.set(0xffffff);
      mat.vertexColors = true;
      if (!key) {
        mat.roughness = 0.71;
        mat.metalness = 0.18;
        mat.roughnessMap = mat.bumpMap = null;
      }
      batch = { mat, parts: new Map() };
      byMaterial.set(key, batch);
    }
    let a = colouredGeometry(o, inv, true);
    if (!a.index) {
      const n = a.attributes.position.count,
        idx = n > 65535 ? new Uint32Array(n) : new Uint16Array(n);
      for (let v = 0; v < n; v++) idx[v] = v;
      a.setIndex(new T.BufferAttribute(idx, 1));
    }
    a.computeBoundingBox();
    const box = a.boundingBox,
      cen = box.getCenter(V()),
      size = box.getSize(V());
    // Agrupar por escala permite descartar peças subpixel à distância.
    const thin = Math.max(Math.min(size.x, size.y), Math.min(size.x, size.z), Math.min(size.y, size.z));
    let lod = o.userData.wire || size.y > 1.95 ? 0 : thin < 0.07 ? 1 : thin < 0.18 ? 2 : 0;
    let cell = [
      lod,
      Math.floor(cen.x / 4),
      Math.floor(cen.z / 4),
      Math.floor(cen.y / 3),
      size.length() > 5 ? o.id : 0,
    ].join('_');
    if (!batch.parts.has(cell)) batch.parts.set(cell, []);
    batch.parts.get(cell).push(a);
  });
  for (let o of decals) {
    state.scene.attach(o);
    placards.push({ o, pos: o.position.clone(), normal: V(0, 0, 1).applyQuaternion(o.quaternion) });
  }
  g.clear();
  for (let [key, b] of byMaterial) {
    let parts = [],
      cells = [],
      offset = 0;
    for (let [cell, list] of b.parts) {
      let bounds = new T.Box3(),
        base = offset;
      for (let a of list) {
        bounds.union(a.boundingBox);
        parts.push(a);
        offset += a.index.count;
      }
      cells.push({
        lod: +cell[0],
        bounds,
        mid: bounds.getCenter(V()),
        start: base,
        end: offset,
        rad: bounds.getSize(V()).length() * 0.5,
      });
    }
    // Guarde os índices originais para reusar vértices e enviar só as células visíveis.
    const geo = T.mergeGeometries(parts),
      full = geo.index.array;
    geo.setIndex(new T.BufferAttribute(full.slice(), 1).setUsage(T.DynamicDrawUsage));
    geo.computeBoundingSphere();
    let o = mesh(g, geo, b.mat, 0, 0, 0);
    o.frustumCulled = false;
    o.matrixAutoUpdate = false;
    o.updateMatrix();
    mapBatches.push({ obj: o, geo, cells, full });
  }
}

function hiddenCell(cell, eyePos) {
  const { mid, rad, bounds: b } = cell;
  if (rad > 6.5 || mid.distanceToSquared(eyePos) < 49) return false;
  // Oclusão conservadora: a mesma construção precisa ocultar os oito cantos.
  for (let w of state.blockers) {
    if (b.min.y > w.top) continue;
    const dx = mid.x - eyePos.x,
      dz = mid.z - eyePos.z;
    let p = Math.abs(dx) > Math.abs(dz) ? 0 : 1;
    let dir = p ? dz : dx;
    if (Math.abs(dir) < 0.01) continue;
    let start = p ? eyePos.z : eyePos.x;
    let edge = dir > 0 ? (p ? w.z0 : w.x0) : p ? w.z1 : w.x1;
    let lo = p ? b.min.z : b.min.x,
      hi = p ? b.max.z : b.max.x;
    if (dir > 0 ? start >= edge || lo <= edge + 0.06 : start <= edge || hi >= edge - 0.06) continue;
    let q0 = (edge - start) / (lo - start),
      q1 = (edge - start) / (hi - start);
    const near = Math.min(q0, q1),
      far = Math.max(q0, q1);
    let from = p ? eyePos.x : eyePos.z,
      l = (p ? b.min.x : b.min.z) - from,
      h = (p ? b.max.x : b.max.z) - from;
    if (
      from + Math.min(l * near, l * far) < (p ? w.x0 : w.z0) + 0.02 ||
      from + Math.max(h * near, h * far) > (p ? w.x1 : w.z1) - 0.02
    )
      continue;
    if (eyePos.y + Math.max(0, b.max.y - eyePos.y) * far < w.top - 0.06) return true;
  }
  return false;
}
function visibility(forceAll) {
  state.camera.updateMatrixWorld();
  projectionFrustum.setFromProjectionMatrix(
    vpMatrix.multiplyMatrices(state.camera.projectionMatrix, state.camera.matrixWorldInverse),
  );
  const e = state.camera.position,
    q = state.camera.rotation,
    l = lastCull;
  if (
    !forceAll &&
    l.fov === state.camera.fov &&
    Math.abs(l.yaw - q.y) + Math.abs(l.pitch - q.x) < 0.02 &&
    Math.abs(l.x - e.x) + Math.abs(l.z - e.z) + Math.abs(l.y - e.y) < 0.16
  )
    return;
  l.x = e.x;
  l.y = e.y;
  l.z = e.z;
  l.yaw = q.y;
  l.pitch = q.x;
  l.fov = forceAll ? -1 : state.camera.fov;
  for (const { o, pos, normal } of placards) {
    o.visible =
      forceAll ||
      (e.distanceToSquared(pos) < (state.zoom ? 80 : state.lightMode ? 27 : 48) ** 2 &&
        (o.material.side === T.DoubleSide || e.dot(normal) > pos.dot(normal)) &&
        clear(e, pos, false));
  }
  for (let b of mapBatches) {
    let a = b.geo.index,
      k = 0;
    const out = a.array;
    if (forceAll) {
      out.set(b.full);
      k = out.length;
    } else
      for (let c of b.cells) {
        const center = c.mid;
        if (c.lod && !state.zoom && state.quality < 2) {
          const limit =
            (c.lod === 1 ? 15 : 27) * (state.quality === 1 ? 1.7 : state.lightMode ? 0.77 : 1) + c.rad;
          if (center.distanceToSquared(e) > limit * limit) continue;
        }
        let outside = false;
        for (let j = 0; j < 6; j++)
          if (projectionFrustum.planes[j].distanceToPoint(center) < -c.rad - 0.85) {
            outside = true;
            break;
          }
        if (outside || hiddenCell(c, e)) continue;
        if (!c.slice) c.slice = b.full.subarray(c.start, c.end);
        out.set(c.slice, k);
        k += c.slice.length;
      }
    a.clearUpdateRanges();
    if (k) a.addUpdateRange(0, k);
    a.needsUpdate = true;
    b.geo.setDrawRange(0, k);
    b.obj.visible = k > 0;
  }
}
function terrainTint(m) {
  m.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 surfacePoint;\n' +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nsurfacePoint=(modelMatrix*vec4(transformed,1.)).xyz;',
      );
    shader.fragmentShader =
      'varying vec3 surfacePoint;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
  #include <map_fragment>
  vec2 l=surfacePoint.xz;
  float grime=sin(l.x*.61+sin(l.y*.7))*cos(l.y*.83)+sin(l.x*1.7+l.y*2.15)*.45;
  float grit=texture2D(map,mat2(.19,-.13,.13,.19)*l).r;
  diffuseColor.rgb*=vec3(.88,.844,.78)+.12*grime+.23*grit;`,
      );
  };
  m.customProgramCacheKey = () => 'piso-v2';
}
function tuneMaps() {
  const samples = state.quality === 2 ? 4 : state.quality === 1 ? 2 : 1,
    filter = state.lightMode ? T.LinearMipmapNearestFilter : T.LinearMipmapLinearFilter;
  for (let o of Object.values(state.mat)) {
    const t = o.map;
    if (!t) continue;
    if (t.anisotropy !== samples || t.minFilter !== filter) {
      t.anisotropy = samples;
      t.minFilter = filter;
      t.needsUpdate = true;
    }
  }
}

// Batches independentes dos lotes de paredes para não duplicar as copas.
function plantGrove() {
  const pine = [],
    trunk = [],
    grass = [];
  for (let k = 0; k < 360; k++) {
    let x = pr() * 194 - 97,
      z = pr() * 223 - 110,
      h = 5 + pr() * 11;
    if (Math.abs(x) < 12 || (Math.abs(x) < 65 && (z < 25 || z > 89 || pr() < 0.54))) continue;
    let y = terrain(x, z);
    if (localBoxes(x, z).some((b) => Math.abs(b.x - x) < b.w * 0.5 + 1 && Math.abs(b.z - z) < b.d * 0.5 + 1))
      continue;
    trunk.push([x, y + h * 0.34, z, 0.27, h * 0.71, 0.27]);
    if (Math.abs(x) < 80 && Math.abs(z) < 110) addBox(x, z, 0.45, 0.45, h * 0.7, 'wood', y);
    for (let t = 0; t < 4; t++) {
      let r = h * (0.195 - 0.028 * t);
      pine.push([x, y + h * (0.46 + t * 0.123), z, r, h * 0.394, r]);
    }
  }
  for (let k = 0; k < 3900; k++) {
    const x = pr() * 151 - 75,
      z = 25 + pr() * 78;
    if (Math.abs(x - 5 * Math.sin(z * 0.09)) < 4) continue;
    grass.push([x, terrain(x, z) + 0.11, z, 0.083, 0.15 + pr() * 0.45, 0.08]);
  }
  for (const [list, geo, m] of [
    [trunk, new T.CylinderGeometry(0.72, 1, 1, 6), state.mat.rope],
    [pine, new T.ConeGeometry(1, 1, 8), state.mat.leaf],
    [grass, new T.ConeGeometry(1, 1, 3), state.mat.leaf2],
  ]) {
    const o = new T.InstancedMesh(geo, m, list.length),
      q = new T.Object3D();
    list.forEach(([x, y, z, w, h, d], i) => {
      q.position.set(x, y, z);
      q.scale.set(w, h, d);
      q.rotation.y = pr() * 6;
      q.updateMatrix();
      o.setMatrixAt(i, q.matrix);
      o.setColorAt(i, new T.Color().setScalar(0.47 + pr() * 0.83));
    });
    o.receiveShadow = true;
    o.castShadow = list === pine;
    state.scene.add(o);
  }
}
function landscape() {
  const c = canvas(1680, 2280),
    ctx = c.getContext('2d');
  ctx.scale(10, 10);
  ctx.translate(84, 114);
  const gr = ctx.createLinearGradient(0, 15, 0, 30);
  gr.addColorStop(0, '#958c7f');
  gr.addColorStop(1, '#82834c');
  ctx.fillStyle = gr;
  ctx.fillRect(-84, -114, 168, 228);
  ctx.lineWidth = 0.066;
  ctx.strokeStyle = '#605e563b';
  for (let i = -84; i < 84; i += 6) for (let j = -114; j < 17; j += 6) ctx.strokeRect(i, j, 6, 6);
  for (let k = 0; k < 3900; k++) {
    ctx.fillStyle = k % 2 ? '#5b502511' : '#d9c39313';
    ctx.beginPath();
    ctx.arc(pr() * 168 - 84, pr() * 228 - 114, pr() * 4 + 0.02, 0, 7);
    ctx.fill();
  }
  for (let i = 0; i < 3500; i++) {
    const z = 16 + pr() * 98,
      x = 5 * Math.sin(z * 0.09) + (pr() - 0.5) * 7;
    ctx.fillStyle = '#d5ad7760';
    ctx.fillRect(x, z, pr(), pr() * 1.4);
  }
  for (let b of solids) {
    if (b.base > 2 || b.d > 80 || b.w > 80) continue;
    for (let i = 1; i <= 5; i++) {
      ctx.fillStyle = '#211c181a';
      ctx.fillRect(b.x0 - 0.17 * i, b.z0 - 0.17 * i, b.w + 0.34 * i, b.d + 0.34 * i);
    }
  }
  ctx.fillStyle = '#ffcd74';
  for (let k = -90; k < 19; k += 4) for (let x of [-4, 4]) ctx.fillRect(x, k, 0.16, 2);
  let img = ctx.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < img.data.length; i += 4) {
    let d = (pr() - 0.5) * 29;
    for (let k = 0; k < 3; k++) img.data[i + k] += d;
  }
  ctx.putImageData(img, 0, 0);
  const geo = new T.PlaneGeometry(168, 228, 128, 174).rotateX(-PI / 2),
    attr = geo.attributes.position;
  for (let i = 0; i < attr.count; i++) attr.setY(i, terrain(attr.getX(i), attr.getZ(i)) - 0.013);
  geo.computeVertexNormals();
  const noise = state.mat.stone.map.clone();
  noise.repeat.set(37, 49);
  noise.needsUpdate = true;
  mesh(
    state.scene,
    geo,
    pbr(0xffffff, 0, 0.93, { map: tex(c), bumpMap: noise, bumpScale: 0.04 }),
    0,
    0,
    0,
  ).castShadow = false;
}
// Duas cristas irregulares, com iluminação por face e silhuetas independentes.
function mountainRange() {
  for (let j = 0; j < 2; j++) {
    const geo = new T.PlaneGeometry(1, 1, 180, 5),
      attr = geo.attributes.position;
    let line = [];
    for (let i = 0; i <= 180; i++) {
      const a = (i * TAU) / 180;
      let h =
        26 +
        16 * j +
        Math.sin(5 * a + j) * 9 +
        9 * Math.cos(11 * a - j) +
        6 * Math.sin(23 * a + j) +
        4 * Math.cos(42 * a);
      line.push(h);
    }
    for (let i = 0; i < attr.count; i++) {
      let k = i % 181,
        v = Math.floor(i / 181) / 5,
        a = (TAU * k) / 180;
      let r = 154 + 57 * j + pr() * 6 - 30 * v;
      attr.setXYZ(i, Math.cos(a) * r, line[k] * (1 - v) - 5 * v + pr() * 2, Math.sin(a) * r);
    }
    geo.computeVertexNormals();
    let m = pbr(j ? 0x617782 : 0x4a5f60, 0, 0.97, { side: T.DoubleSide, flatShading: true });
    const o = mesh(state.scene, geo, m, 0, 0, 0);
    o.castShadow = o.receiveShadow = false;
  }
}

export {
  ball,
  box,
  colouredGeometry,
  cyl,
  group,
  landscape,
  lastCull,
  mesh,
  mountainRange,
  packMap,
  plantGrove,
  rod,
  tuneMaps,
  visibility,
};
