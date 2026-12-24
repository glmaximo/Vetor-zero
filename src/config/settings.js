import { volume } from '../audio/SpatialAudio.js';
import { $, state } from '../core/Context.js';
import { duskFactor, resize } from '../core/Engine.js';
function installSettings() {
  $('mobile').checked = navigator.maxTouchPoints > 0;
  if ($('mobile').checked) $('resolution').value = '.75';
  const prefs = [
    'mobile',
    'touchSense',
    'series',
    'warTime',
    'sense',
    'volume',
    'size',
    'color',
    'showfps',
    'quality',
    'resolution',
    'radio',
    'difficulty',
    'duration',
    'skin',
    'faction',
  ];
  for (const id of prefs) {
    const el = $(id);
    try {
      let v = localStorage.getItem('vz41_' + id);
      if (v !== null) {
        if (el.type === 'checkbox') el.checked = v === 'true';
        else el.value = v;
      }
    } catch {}
    function save() {
      if (el.type === 'range')
        el.nextElementSibling.value =
          id === 'sense' ? (el.value / 100).toFixed(2) : el.value + (id === 'volume' ? '%' : '');
      if (id === 'volume') volume();
      if (id === 'mobile') document.body.classList.toggle('mobile', el.checked);
      if ((id === 'quality' || id === 'resolution' || id === 'mobile') && state.loaded) resize();
      try {
        localStorage.setItem('vz41_' + id, el.type === 'checkbox' ? el.checked : el.value);
      } catch {}
    }
    save();
    el.oninput = save;
  }
}
function configureLight(id) {
  const dusk = id === 4;
  state.sky.material.uniforms.evening.value = dusk ? 1 : 0;
  duskFactor.value = dusk ? 1 : 0;
  document.body.classList.toggle('twilight', dusk);
  state.sun.intensity = dusk ? 0.78 : 2.9;
  state.sun.color.setHex(dusk ? 0x899dff : 0xffd09f);
  state.scene.fog.color.setHex(dusk ? 0x36465c : 0xf4c294);
  state.scene.fog.density = dusk ? 0.011 : 0.0047;
  state.scene.environmentIntensity = dusk ? 0.17 : 0.34;
  state.renderer.toneMappingExposure = dusk ? 0.77 : 1.04;
  const dome = state.scene.children.find((q) => q.isHemisphereLight);
  if (dome) {
    dome.intensity = dusk ? 0.87 : 1.33;
    dome.color.setHex(dusk ? 0x9aafff : 0xd5e9ff);
  }
}
const skills = [
  { reaction: 0.55, error: 0.54, burst: 2, aim: 0.04 },
  { reaction: 0.32, error: 0.33, burst: 3, aim: 0.09 },
  { reaction: 0.22, error: 0.245, burst: 4, aim: 0.145 },
  { reaction: 0.15, error: 0.166, burst: 4, aim: 0.205 },
];

export { configureLight, installSettings, skills };
