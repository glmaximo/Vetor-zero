import { $, PI, canvas, clamp, clouds, hud, lerp, pr, state, view } from './Context.js';
import { touchEnabled } from './MobileControls.js';
import { fogVisibility, holeRadius, prepareFx } from './ObjectPool.js';
import { T } from './Three.js';
import { initNav } from '../entities/BotAI.js';
import { box, cyl, group, lastCull, mesh, tuneMaps, visibility } from '../maps/MapBuilder.js';
import { lamps, makeMap } from '../maps/TacticalMap.js';
import { makeModels } from '../weapons/Viewmodel.js';
function tex(c, wrap = false) {
  let t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 1;
  if (wrap) t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}
function pbr(color, metalness = 0, roughness = 0.85, more = {}) {
  return new T.MeshStandardMaterial({ color, metalness, roughness, ...more });
}
function gradientTex(color) {
  const c = canvas(128),
    t = c.getContext('2d'),
    g = t.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let [a, b] of color) g.addColorStop(a, b);
  t.fillStyle = g;
  t.fillRect(0, 0, 128, 128);
  return tex(c);
}
// Ruído periódico em várias escalas, juntas de alvenaria e relevo.
function texture(kind) {
  const N = 1024,
    c = canvas(N),
    t = c.getContext('2d');
  t.fillStyle = {
    brick: '#c5a487',
    metal: '#8a8880',
    wood: '#af8054',
    sand: '#e6cba1',
    stone: '#c9bba2',
    wall: '#efdfc6',
    fabric: '#a9a79d',
  }[kind];
  t.fillRect(0, 0, N, N);
  const rect = (x, y, w, h, f) => {
    t.fillStyle = f;
    t.fillRect(x, y, w, h);
  };
  const woods = kind === 'wood',
    brick = kind === 'brick',
    metal = kind === 'metal',
    stone = kind === 'stone';
  if (woods || stone || brick) {
    let h = woods ? 128 : stone ? 256 : 64,
      w = woods ? 1024 : stone ? 512 : 160;
    for (let y = 0; y < N; y += h)
      for (let x = ((y / h) % 2) * (-w / 2); x < N; x += w) {
        rect(x, y, w, h, '#21160755');
        rect(x + 2, y + 3, w - 3, h - 4, '#fff6dd88');
        rect(
          x + 3,
          y + 5,
          w - 5,
          h - 7,
          woods
            ? 'hsl(' + (27 + pr() * 8) + ' 41% ' + (42 + pr() * 14) + '%)'
            : stone
              ? 'hsl(37 24% ' + (65 + pr() * 11) + '%)'
              : 'hsl(23 41% ' + (43 + pr() * 20) + '%)',
        );
      }
  }
  if (woods)
    for (let i = 0; i < 4000; i++) {
      let y = pr() * N,
        x = pr() * N;
      t.strokeStyle = pr() < 0.65 ? '#32170344' : '#ffdfa72f';
      t.beginPath();
      t.moveTo(x, y);
      t.quadraticCurveTo(x + 85, y + pr() * 8 - 4, x + pr() * 310, y + 1);
      t.stroke();
    }
  if (metal)
    for (let i = 0; i < 110; i++) {
      const x = pr() * N,
        y = pr() * N;
      for (let j = 0; j < 80; j++)
        rect(x + (pr() - pr()) * 60, y + (pr() - pr()) * 80, pr() * 12, pr() * 12, '#8e42172c');
    }
  if (kind === 'wall' || stone)
    for (let j = 0; j < 14; j++) {
      let x = pr() * N,
        y = pr() * N;
      for (let k = 0; k < 35; k++) {
        t.beginPath();
        t.moveTo(x, y);
        x += pr() * 10 - 4;
        y += pr() * 7;
        t.lineTo(x, y);
        t.strokeStyle = '#46392a49';
        t.stroke();
      }
    }
  if (kind === 'sand' || kind === 'wall')
    for (let j = 0; j < 12000; j++) {
      let x = pr() * N,
        y = pr() * N,
        r = pr() ** 5 * 3 + 0.4;
      rect(x, y, r * 1.5, r, '#3e24143c');
      rect(x, y + r, r, 1, '#ffffee64');
    }
  const a = t.getImageData(0, 0, N, N),
    data = a.data;
  let grains = new Float32Array(N * N);
  for (let s of [4, 8, 16, 32, 64, 128, 256]) {
    let k = new Float32Array(s * s);
    for (let i = 0; i < k.length; i++) k[i] = pr() - 0.5;
    for (let y = 0; y < N; y++) {
      let v = (y * s) / N,
        j = v | 0,
        f = v - j,
        l = j * s,
        m = ((j + 1) % s) * s;
      for (let x = 0; x < N; x++) {
        let u = (x * s) / N,
          i = u | 0,
          b = (i + 1) % s;
        grains[y * N + x] += lerp(lerp(k[l + i], k[l + b], u - i), lerp(k[m + i], k[m + b], u - i), f);
      }
    }
  }
  for (let i = 0; i < N * N; i++) {
    const v = grains[i],
      a =
        (pr() - 0.5) * (metal ? 46 : 28) +
        v * 17 +
        (v < -1.15 ? -24 : 0) +
        (kind === 'fabric' ? (i % 2 ^ ((i / N) | 0) % 2) * 25 : 0);
    data[i * 4] += a;
    data[i * 4 + 1] += a;
    data[i * 4 + 2] += a;
  }
  t.putImageData(a, 0, 0);
  return tex(c, true);
}
function palettes() {
  for (let k of ['wall', 'brick', 'stone', 'wood', 'sand', 'metal', 'fabric']) {
    let t = texture(k);
    state.mat[k] = pbr(0xffffff, k === 'metal' ? 0.52 : 0, k === 'metal' ? 0.48 : 0.93, {
      map: t,
      bumpMap: t,
      bumpScale: k === 'sand' ? 0.032 : 0.046,
    });
  }
  for (let [name, color] of Object.entries({
    ochre: 0xd59162,
    ivory: 0xfff6e4,
    rust: 0xbb7054,
    indigo: 0x497b8b,
    sky: 0xa4c5ca,
    terra: 0xc16c46,
    darkWood: 0x72513a,
  })) {
    state.mat[name] = state.mat[name === 'darkWood' ? 'wood' : 'wall'].clone();
    state.mat[name].color.setHex(color);
  }
  for (let [k, v] of Object.entries({
    dark: 0x232930,
    black: 0x0e1319,
    glass: 0x263d49,
    iron: 0x53585a,
    trim: 0xf9ddad,
    blue: 0x296178,
    leaf: 0x507340,
    leaf2: 0x879451,
    orange: 0xee5a22,
    brass: 0xdd9d47,
    red: 0x963925,
    rope: 0x483528,
    tan: 0x96724c,
    olive: 0x676a43,
    skin: 0x9b6545,
    boot: 0x231f1a,
  })) {
    const metal = ['iron', 'dark', 'brass', 'black', 'glass'].includes(k);
    state.mat[k] = pbr(v, metal ? 0.62 : 0.03, metal ? 0.38 : 0.8);
  }
  const steelGrain = state.mat.metal.map.clone();
  steelGrain.repeat.set(0.56, 0.56);
  for (let k of ['iron', 'dark', 'boot', 'black', 'tan', 'olive']) {
    state.mat[k].bumpMap = steelGrain;
    state.mat[k].bumpScale = 0.002;
    state.mat[k].roughnessMap = steelGrain;
    state.mat[k].roughness = 0.86;
  }
  state.mat.glass.roughness = 0.13;
  state.mat.glass.metalness = 0.8;
  state.mat.shadow = new T.MeshBasicMaterial({
    map: gradientTex([
      [0, '#100a08bf'],
      [0.52, '#18141269'],
      [1, '#130b0900'],
    ]),
    transparent: true,
    depthWrite: false,
  });
}
function environment() {
  let c = canvas(512, 256),
    a = c.getContext('2d'),
    g = a.createLinearGradient(0, 0, 0, 256);
  for (let [v, b] of [
    [0, '#71b7eb'],
    [0.44, '#e7f4ff'],
    [0.5, '#ffebc9'],
    [0.54, '#8d785e'],
    [1, '#ceb48d'],
  ])
    g.addColorStop(v, b);
  a.fillStyle = g;
  a.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 44; i++) {
    a.fillStyle = i % 2 ? '#504336' : '#af8456';
    let h = pr() * 54;
    a.fillRect(i * 12, 136 - h, 14, h);
  }
  a.fillStyle = '#fff';
  a.fillRect(320, 34, 45, 57);
  const env = tex(c);
  env.mapping = T.EquirectangularReflectionMapping;
  state.scene.environment = state.vm.environment = env;
  state.scene.environmentIntensity = 0.34;
  state.vm.environmentIntensity = 0.85;
  state.sky = new T.Mesh(
    new T.SphereGeometry(340, 20, 12),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { evening: { value: 0 } },
      vertexShader:
        'varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 ray;uniform float evening;
 void main(){
  vec3 a=normalize(ray); float v=max(a.y,0.);
  vec3 col=mix(vec3(1.43,.85,.52),vec3(.155,.36,.63),pow(smoothstep(.0,.66,v),.42));
  float s=max(0.,dot(a,normalize(vec3(19.,11.,-60.))));
  col+=vec3(1.,.81,.56)*(.6*pow(s,12.)+6.*pow(s,540.)+10.*smoothstep(.9995,.9997,s));
  vec3 sunset=mix(vec3(.89,.39,.235),vec3(.065,.12,.29),smoothstep(.0,.35,v));
  gl_FragColor=vec4(mix(col,sunset,evening),1.);
 }`,
    }),
  );
  state.scene.add(state.sky);
  state.sky.renderOrder = 8;
  state.scene.fog = new T.FogExp2(0xffdcc0, 0.0108);
  state.scene.add(new T.HemisphereLight(0xd5e9ff, 0xf4c38d, 1.33));
  state.sun = new T.DirectionalLight(0xffebc7, 2.9);
  state.sun.position.set(52, 92, -118);
  state.sun.castShadow = true;
  Object.assign(state.sun.shadow.camera, { left: -98, right: 98, top: 97, bottom: -97, near: 1, far: 290 });
  state.sun.shadow.camera.updateProjectionMatrix();
  state.sun.shadow.normalBias = 0.026;
  state.sun.shadow.bias = -0.00022;
  state.scene.add(state.sun, state.sun.target);
  state.vm.add(new T.HemisphereLight(0xe1edff, 0xffd59c, 1.45));
  let key = new T.DirectionalLight(0xffedd1, 2.6);
  key.position.set(-3, 5, -1);
  state.vm.add(key);
  state.lights = Array.from({ length: 4 }, (_, i) => {
    let l = new T.PointLight(0xff9b41, 0, i === 3 ? 1.8 : 8);
    (i === 3 ? state.vm : state.scene).add(l);
    return l;
  });
}
// Volumes de fumaça. Interrompe a integral no primeiro fragmento sólido.
function pipeline() {
  let hdr = state.renderer.extensions.has('EXT_color_buffer_float'),
    opts = { type: hdr ? T.HalfFloatType : T.UnsignedByteType };
  const target = new T.WebGLRenderTarget(1, 1, opts),
    second = new T.WebGLRenderTarget(1, 1, opts);
  target.depthTexture = new T.DepthTexture(1, 1);
  const quad = new T.PlaneGeometry(2, 2),
    cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  const fs = T.FXAAShader,
    fx = { tDiffuse: { value: null }, resolution: { value: new T.Vector2() }, bloom: { value: 0 } };
  const out = new T.Mesh(
    quad,
    new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: fx,
      vertexShader: fs.vertexShader,
      fragmentShader:
        'uniform float bloom;\n' +
        fs.fragmentShader.replace(
          'gl_FragColor = ApplyFXAA( tDiffuse, resolution.xy, vUv );',
          `
   vec3 c=ApplyFXAA(tDiffuse,resolution,vUv).rgb;
   if(bloom>0.){
    vec3 halo=vec3(0.);
    for(int i=0;i<12;i++){float a=float(i)*2.4;vec2 uv=vUv+resolution*vec2(cos(a),sin(a))*(3.+float(i)*1.6);
     halo+=max(vec3(0.),texture2D(tDiffuse,uv).rgb-vec3(.91));}
    c+=halo*(bloom*.042);
   }
   c*=.91-.15*dot(vUv-.5,vUv-.5);
   gl_FragColor=vec4(c,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
   `,
        ),
    }),
  );
  const u = {
    holes: { value: Array.from({ length: 6 }, () => new T.Vector4()) },
    occlusion: { value: false },
    depth: { value: target.depthTexture },
    tex: { value: target.texture },
    inv: { value: state.camera.projectionMatrixInverse },
    world: { value: state.camera.matrixWorld },
    time: { value: 0 },
    fog: { value: Array.from({ length: 6 }, () => new T.Vector4()) },
  };
  const smokePass = new T.Mesh(
    quad,
    new T.ShaderMaterial({
      uniforms: u,
      depthTest: false,
      depthWrite: false,
      vertexShader: fs.vertexShader,
      fragmentShader: `
 varying vec2 vUv;uniform sampler2D depth,tex;uniform mat4 inv,world;uniform bool occlusion;uniform vec4 fog[6];uniform vec4 holes[6];uniform float time;
 float hash(vec3 v){v=fract(v*.1031);v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
 float noise(vec3 v){
  vec3 f=fract(v),p=floor(v);f=f*f*(3.-2.*f);vec3 s=vec3(1,0,0);
  return mix(mix(mix(hash(p),hash(p+s),f.x),mix(hash(p+s.yxz),hash(p+s.xxy),f.x),f.y),
  mix(mix(hash(p+s.yzx),hash(p+s.xyx),f.x),mix(hash(p+s.yxx),hash(p+1.),f.x),f.y),f.z);
 }
 // Oclusão ambiental em espaço de tela, com amostras em espiral.
 vec3 posView(vec2 uv){
  vec4 p=inv*vec4(uv*2.-1.,texture2D(depth,uv).r*2.-1.,1.);
  return p.xyz/p.w;
 }
 float ao(vec3 pos){
  vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
  float a=0.,r=clamp(.28/(-pos.z),.001,.055);
  for(int i=0;i<12;i++){
   float t=float(i)+.5,b=t*2.39996;
   vec2 p=vUv+vec2(cos(b)*inv[1][1]/inv[0][0],sin(b))*r*(t/12.);
   vec3 v=posView(clamp(p,.001,.999))-pos;
   float len=max(.003,length(v));
   a+=max(0.,dot(v,n)/len-.08)*(1.-smoothstep(.08,.84,len));
  }
  return clamp(1.-.177*a,.42,1.);
 }
 void main(){
 vec3 col=texture2D(tex,vUv).rgb;vec4 wp=inv*vec4(vUv*2.-1.,texture2D(depth,vUv).r*2.-1.,1.);
 vec3 v=mat3(world)*wp.xyz/wp.w,dir=normalize(v),o=world[3].xyz;
 if(occlusion)col*=ao(wp.xyz/wp.w);
 for(int i=0;i<6;i++){
  if(fog[i].w<.01)break;vec3 diff=fog[i].xyz-o;float s=dot(dir,diff),r=fog[i].w,rr=r*r-dot(diff,diff)+s*s;
  if(rr<0.)continue;
  if(holes[i].w>0.&&distance(o+s*dir,holes[i].xyz)<holes[i].w)continue;
  float lo=max(0.,s-sqrt(rr)),hi=min(length(v),s+sqrt(rr));if(hi<=lo)continue;
  float stepLen=(hi-lo)/12., trans=1.,light=0.;
  for(int j=0;j<12;j++){
   vec3 x=dir*(lo+(float(j)+.5)*stepLen)-diff;
   vec3 a=x*1.25-vec3(time*.13,time*.24,0.);
   float n=noise(a)*.65+noise(a*2.8)*.35,density=smoothstep(0.,.35,1.-length(x)/r+n*.54-.34);
   float op=1.-exp(-density*stepLen*2.4);light+=trans*op*(.37+n*.38+x.y*.041);trans*=1.-op;
  }col=col*trans+vec3(.89,.86,.81)*light;
 }gl_FragColor=vec4(col,1.);
 }`,
    }),
  );
  return {
    resize(w, h) {
      target.setSize(w, h);
      second.setSize(w, h);
      fx.resolution.value.set(1 / w, 1 / h);
    },
    draw(show) {
      localLight();
      aimOptics(show);
      state.sky.position.copy(state.camera.position);
      state.renderer.autoClear = false;
      visibility(!state.lightMode && state.renderer.shadowMap.needsUpdate);
      fogVisibility();
      if (show && state.zoom) peripheralView();
      if (state.lightMode) {
        state.renderer.setRenderTarget(null);
        state.renderer.clear();
        state.renderer.render(state.scene, state.camera);
        if (show) {
          state.renderer.clearDepth();
          state.renderer.render(state.vm, state.vcam);
        }
        return;
      }
      state.renderer.setRenderTarget(target);
      state.renderer.clear();
      state.renderer.render(state.scene, state.camera);
      let buf = target;
      u.occlusion.value = state.quality === 2;
      if (clouds.length || u.occlusion.value) {
        u.time.value = state.now;
        u.fog.value.forEach((q, i) => {
          const f = clouds[i];
          if (f) {
            q.set(f.pos.x, f.pos.y, f.pos.z, f.radius);
            u.holes.value[i].set(f.hole.x, f.hole.y, f.hole.z, holeRadius(f));
          } else q.w = 0;
        });
        state.renderer.setRenderTarget(second);
        state.renderer.clear();
        state.renderer.render(smokePass, cam);
        buf = second;
      }
      if (show) {
        state.renderer.clearDepth();
        state.renderer.render(state.vm, state.vcam);
      }
      state.renderer.setRenderTarget(null);
      fx.tDiffuse.value = buf.texture;
      fx.bloom.value = state.lights.some((l) => l.intensity > 0.03) ? 0.9 : 0;
      state.renderer.clear();
      state.renderer.render(out, cam);
    },
  };
}
// Perfil opcional para computadores sem aceleração suficiente.
// Conserva os mesmos volumes e regras. A iluminação dos objetos é calculada nos vértices.

const basicCache = new Map();
function lightProfile(enable) {
  if (state.cheapDraw === enable) return;
  state.cheapDraw = enable;
  for (const root of [state.scene, state.vm])
    root.traverse((o) => {
      if (!o.isMesh || o.isSkinnedMesh || o.userData.fixed) return;
      if (!enable) {
        if (o.userData.full) {
          o.material = o.userData.full;
          delete o.userData.full;
        }
        return;
      }
      let m = o.material;
      if (!m.isMeshStandardMaterial) return;
      o.userData.full = m;
      if (!basicCache.has(m)) {
        const q = staticShader(m);
        basicCache.set(m, q);
      }
      o.material = basicCache.get(m);
    });
  state.renderer.shadowMap.enabled = !enable;
  state.renderer.shadowMap.needsUpdate = !enable;
}

function resize() {
  state.W = innerWidth;
  state.H = innerHeight;
  state.scale = clamp(Math.min(state.W / 1366, state.H / 768), 0.72, 1.65);
  if (touchEnabled()) state.scale = clamp(Math.min(state.W / 1260, state.H / 675), 0.45, 1.3);
  hud.width = state.W;
  hud.height = state.H;
  if (!state.renderer) return;
  state.lightMode = +$('quality').value < 0;
  state.quality = Math.max(0, +$('quality').value);
  if (state.loaded) lightProfile(state.lightMode);
  tuneMaps();
  const ratio = Number($('resolution').value);
  state.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  state.renderer.setSize(Math.floor(state.W * ratio), Math.floor(state.H * ratio), false);
  state.post.resize(view.width, view.height);
  lastCull.fov = -1;
  state.renderer.shadowMap.autoUpdate = false;
  state.renderer.shadowMap.needsUpdate = !state.lightMode;
  const sz = touchEnabled() ? 1024 : [1024, 2048, 3072][state.quality];
  if (state.sun.shadow.mapSize.x !== sz) {
    state.sun.shadow.mapSize.set(sz, sz);
    if (state.sun.shadow.map) {
      state.sun.shadow.map.dispose();
      state.sun.shadow.map = null;
    }
  }
  for (let c of [state.camera, state.vcam]) {
    c.aspect = state.W / state.H;
    c.updateProjectionMatrix();
  }
}
function initGraphics() {
  const context = view.getContext('webgl2', {
    alpha: false,
    antialias: false,
    powerPreference: 'high-performance',
  });
  if (!context)
    throw new Error('WebGL2 indisponível. Ative a aceleração gráfica no navegador e reabra o arquivo.');
  state.renderer = new T.WebGLRenderer({ canvas: view, context });
  state.renderer.toneMapping = T.ACESFilmicToneMapping;
  state.renderer.toneMappingExposure = 1.04;
  state.renderer.shadowMap.enabled = true;
  state.renderer.shadowMap.type = T.PCFSoftShadowMap;
  state.scene = new T.Scene();
  state.vm = new T.Scene();
  state.camera = new T.PerspectiveCamera(73, 1, 0.045, 400);
  state.camera.rotation.order = 'YXZ';
  state.vcam = new T.PerspectiveCamera(62, 1, 0.012, 5);
  palettes();
  environment();
  state.post = pipeline();
  resize();
  makeMap();
  makeModels();
  initNav();
  prepareFx();
  state.loaded = true;
  lightProfile(state.lightMode);
  tuneMaps();
}

// As texturas em sRGB já estão prontas para exibir no perfil Leve.
// Pré-calculamos a luz no vértice. O perfil usa um volume analítico para fumaça.
const duskFactor = { value: 0 };
const copies = new WeakMap();
function cheapMap(t) {
  if (!t) return null;
  if (copies.has(t)) return copies.get(t);
  const a = t.clone();
  a.colorSpace = T.NoColorSpace;
  a.anisotropy = 1;
  a.minFilter = T.LinearMipmapNearestFilter;
  a.needsUpdate = true;
  copies.set(t, a);
  return a;
}
function staticShader(m) {
  const occ = m.userData.sunMask || m.aoMap;
  return new T.ShaderMaterial({
    vertexColors: m.vertexColors,
    transparent: m.transparent,
    depthWrite: m.depthWrite,
    side: m.side,
    uniforms: {
      evening: duskFactor,
      albedo: { value: cheapMap(m.map) },
      tint: { value: m.color },
      smap: { value: occ || null },
    },
    vertexShader: `
  varying vec3 vTint; varying vec2 vSt; varying float haze;
  uniform vec3 tint; uniform float evening;
  ${occ ? 'attribute vec2 uv1;varying vec2 aoUv;' : ''}
  void main(){
   vec4 localPos=vec4(position,1.);
   vec3 localN=normal;
   #ifdef USE_INSTANCING
    localPos=instanceMatrix*localPos;
    mat3 basis=mat3(instanceMatrix);
    localN=basis*(localN/vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2])));
   #endif
   vec4 pos=modelViewMatrix*localPos;
   vec3 n=normalize(mat3(modelMatrix)*localN);
   float lambert=max(0.,dot(n,vec3(-.516,.778,.351)));
   vec3 paint=tint;
   #ifdef USE_COLOR
    paint*=color;
   #endif
   vec3 light=vec3(.48,.52,.59)+vec3(.92,.79,.67)*lambert;
   vTint=pow(max(paint*light,vec3(0.)),vec3(.4545));
   vec3 wp=(modelMatrix*localPos).xyz;
   if(abs(abs(wp.x)-36.)<12.4 && wp.z<-69.9 && wp.z>-94.1 && wp.y<8.)vTint*=vec3(1.22,.96,.79);
   vTint*=mix(vec3(1.),vec3(.50,.59,.95),evening);vSt=uv;haze=clamp((-pos.z-11.)*.00345,0.,.56);
   ${occ ? 'aoUv=uv1;' : ''}
   gl_Position=projectionMatrix*pos;
  }`,
    fragmentShader: `
  uniform sampler2D albedo;uniform float evening;
  varying vec3 vTint; varying vec2 vSt; varying float haze;
  ${occ ? 'uniform sampler2D smap;varying vec2 aoUv;' : ''}
  void main(){
   vec4 lit=vec4(vTint,1.);
   ${m.map ? 'lit*=texture2D(albedo,vSt);' : ''}
   ${occ ? 'lit.rgb*=.31+.69*texture2D(smap,aoUv).rgb;' : ''}
   lit.rgb=mix(lit.rgb,mix(vec3(.99,.781,.596),vec3(.25,.28,.44),evening),haze);
   
   gl_FragColor=lit;
  }`,
  });
}

const searchBeams = [];
function localLight() {
  if (!state.warm) {
    state.warm = new T.PointLight(0xffb055, 0, 8);
    state.scene.add(state.warm);
    for (let i = 0; i < 2; i++) {
      let beam = new T.SpotLight(0xffecbc, 0, 62, 0.31, 0.65, 1.3);
      searchBeams.push(beam);
      state.scene.add(beam, beam.target);
    }
  }
  const e = state.camera.position;
  let best = 130,
    near;
  for (let light of lamps) {
    let d = light.distanceToSquared(e);
    if (d < best) {
      best = d;
      near = light;
    }
  }
  if (near) state.warm.position.copy(near);
  state.warm.intensity = near ? clamp((120 - best) / 3, 0, 27) : 0;
  searchBeams.forEach((s, i) => {
    s.intensity =
      state.phase === 'live' && state.missionId === 4 && state.objectiveState?.alerts === 2 ? 1900 : 0;
    if (s.intensity) {
      s.position.set(state.me.x + (i ? 13 : -13), 18, state.me.z - 10);
      s.target.position.set(
        state.me.x + Math.sin(state.now * 1.4 + i) * 5,
        0,
        state.me.z + Math.cos(state.now) * 3,
      );
    }
  });
}
// Renderização dupla na mira. O primeiro passe cobre apenas o campo periférico,
// o segundo usa a distância focal da óptica e a resolução selecionada pelo jogador.

function aimOptics(show) {
  if (!state.optics) {
    const g = group(state.vm),
      outer = new T.PerspectiveCamera(73, 1, 0.045, 400),
      target = new T.WebGLRenderTarget(416, 234);
    const rim = new T.MeshStandardMaterial({ color: 0x252f39, metalness: 0.68, roughness: 0.47 });
    const edge = new T.MeshBasicMaterial({ color: 0x14181c });
    mesh(g, new T.TorusGeometry(0.13, 0.012, 12, 96), rim, 0, 0, -0.3);
    mesh(g, new T.TorusGeometry(0.127, 0.003, 6, 96), edge, 0, 0, -0.288);
    for (let j = 0; j < 4; j++) {
      const a = (j * PI) / 2;
      box(g, rim, 0.152 * Math.cos(a), 0.152 * Math.sin(a), -0.312, 0.038, 0.052, 0.068, 0, 0, a, 0.005);
      cyl(g, edge, 0.152 * Math.cos(a), 0.152 * Math.sin(a), -0.273, 0.008, 0.01, PI / 2);
    }
    const m = new T.ShaderMaterial({
      uniforms: { image: { value: target.texture }, aspect: { value: 1 } },
      depthWrite: false,
      depthTest: false,
      vertexShader: 'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `varying vec2 st;uniform sampler2D image;uniform float aspect;
   void main(){
    float r=length((st-.5)*vec2(aspect,1.));if(r<.354)discard;
    vec2 stepV=vec2(.002/aspect,.002);
    vec3 c=(texture2D(image,st-stepV).rgb+texture2D(image,st+stepV).rgb+texture2D(image,st+vec2(stepV.x,-stepV.y)).rgb+texture2D(image,st-vec2(stepV.x,-stepV.y)).rgb)*.25;
    gl_FragColor=vec4(c*(.46-smoothstep(.34,.89,r)*.28),1.);
    #include <colorspace_fragment>
   }`,
    });
    let screen = mesh(g, new T.PlaneGeometry(2, 2), m, 0, 0, -1);
    screen.renderOrder = -9;
    screen.frustumCulled = false;
    state.optics = { g, outer, target, m };
  }
  state.optics.g.visible = !!(show && state.zoom);
}
function peripheralView() {
  const { outer, target, m } = state.optics;
  outer.position.copy(state.camera.position);
  outer.quaternion.copy(state.camera.quaternion);
  outer.aspect = state.camera.aspect;
  outer.updateProjectionMatrix();
  m.uniforms.aspect.value = outer.aspect;
  fogVisibility(true);
  target.setSize(Math.round(226 * outer.aspect), 226);

  const main = state.camera;
  state.camera = outer;
  visibility(false);
  state.camera = main;
  state.renderer.setRenderTarget(target);
  state.renderer.clear();
  state.renderer.render(state.scene, outer);
  fogVisibility();
  visibility(false);
}

export { duskFactor, gradientTex, initGraphics, pbr, resize, tex };
