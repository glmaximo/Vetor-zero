import { $, polar, rnd, state } from '../core/Context.js';
import { guns } from '../weapons/WeaponCatalog.js';
// Áudio sintetizado. Cada fonte espacial é posicionada em relação à câmera.

function soundOn() {
  try {
    if (!state.ac) {
      state.ac = new AudioContext();
      state.bus = state.ac.createGain();
      state.limiter = state.ac.createDynamicsCompressor();
      state.bus.connect(state.limiter).connect(state.ac.destination);
      state.noiseBuffer = state.ac.createBuffer(1, state.ac.sampleRate * 2, state.ac.sampleRate);
      const a = state.noiseBuffer.getChannelData(0);
      for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
    }
    state.ac.resume().catch(() => {});
    volume();
  } catch {}
}
function volume() {
  if (state.bus) state.bus.gain.value = state.muted ? 0 : +$('volume').value * 0.0075;
  $('volumeIcon').setAttribute('href', state.muted || +$('volume').value === 0 ? '#mute' : '#sound');
}
function sound(id, pos = null, quiet = false) {
  if (!state.ac || state.muted || state.ac.state !== 'running') return;
  let out = state.bus;
  if (pos) {
    const radius = quiet ? 35 : guns[id]?.optic === 6 || id === 'boom' ? 235 : guns[id] ? 115 : 65;
    if (!state.camera || state.camera.position.distanceToSquared(pos) > radius * radius) return;
    let p = state.ac.createPanner();
    p.panningModel = state.quality > 0 ? 'HRTF' : 'equalpower';
    p.distanceModel = 'inverse';
    p.refDistance = id === 'ping' ? 4.2 : 3;
    p.maxDistance = radius;
    p.rolloffFactor = quiet ? 1.75 : 1.03;
    p.positionX.value = pos.x;
    p.positionZ.value = pos.z;
    p.positionY.value = pos.y;
    p.connect(state.bus);
    out = p;
  }
  const at = state.ac.currentTime;
  function pulse(freq, end, len, gain, delay = 0, type = 'noise', filter = 'lowpass') {
    const t = at + delay,
      g = state.ac.createGain();
    let a, f;
    if (type === 'noise') {
      a = state.ac.createBufferSource();
      a.buffer = state.noiseBuffer;
      f = state.ac.createBiquadFilter();
      f.type = filter;
      f.Q.value = 0.73;
      a.connect(f).connect(g);
    } else {
      a = state.ac.createOscillator();
      a.type = type;
      f = a;
      a.connect(g);
    }
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(end, t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    g.connect(out);
    a.start(t);
    a.stop(t + len + 0.01);
  }
  const voices = {
    ak: [126, 4050, 1.3, 0.54],
    m4: [166, 6200, 1, 0.35],
    awp: [94, 2850, 1.75, 0.96],
    glock: [229, 6100, 0.76, 0.29],
    usp: [185, quiet ? 1590 : 4950, quiet ? 0.45 : 0.82, 0.24],
    de: [111, 4600, 1.48, 0.63],
  };
  Object.assign(voices, {
    p2k: [198, 5100, 0.76, 0.3],
    ump: [156, 5040, 1, 0.34],
    mp7: [202, 4100, 0.86, 0.29],
    mp5: [205, 1740, 0.48, 0.24],
    mag: [99, 3010, 1.3, 0.65],
    sawed: [72, 3200, 1.62, 0.77],
    negev: [136, 4970, 1.1, 0.4],
    m249: [103, 3540, 1.19, 0.46],
    scar: [117, 4150, 1.3, 0.56],
    g3: [120, 3820, 1.4, 0.57],
    m4s: [178, 1500, 0.58, 0.29],
    p250: [197, 4830, 0.82, 0.31],
    five: [244, 5900, 0.86, 0.34],
    tec: [208, 6510, 0.95, 0.26],
    dual: [256, 4560, 0.84, 0.32],
    mp9: [224, 5830, 0.92, 0.24],
    mac: [171, 4890, 0.91, 0.32],
    p90: [210, 3650, 0.74, 0.22],
    nova: [77, 3490, 1.72, 0.8],
    xm: [95, 4480, 1.4, 0.66],
    famas: [141, 4460, 1.04, 0.38],
    galil: [133, 5290, 1.15, 0.46],
    aug: [171, 3510, 0.95, 0.34],
    sg: [154, 5050, 1.08, 0.43],
    scout: [117, 4350, 1.43, 0.71],
  });
  if (voices[id]) {
    let [bass, freq, g, d] = voices[id];
    pulse(freq * 2, 950, 0.091, g);
    pulse(freq, 110, d, g * 1.4);
    pulse(bass, 42, d * 0.62, g * 0.83, 0, 'triangle');
    pulse(2040, 210, d * 0.85, g * 0.29, 0.061);
    pulse(7300, 1310, 0.095, 0.17, 0.104, 'noise', 'bandpass');
  } else
    switch (id) {
      case 'zeus':
        pulse(7500, 200, 0.27, 1.1);
        for (let j = 0; j < 5; j++) pulse(1720, 128, 0.061, 0.18, 0.039 * j, 'sawtooth');
        break;
      case 'fire':
        pulse(8380, 88, 0.5, 1.13);
        pulse(1150, 360, 1.91, 0.55);
        break;
      case 'glass':
        pulse(9700, 1700, 0.53, 1.06);
        for (let j = 0; j < 7; j++) pulse(rnd(1100, 5800), 1600, 0.25, 0.083, 0.04 * j, 'sine');
        break;
      case 'helmet':
        pulse(3800, 290, 0.22, 0.74);
        pulse(1350, 810, 0.25, 0.19, 0.004, 'triangle');
        break;
      case 'door':
        pulse(185, 74, 0.32, 0.42);
        pulse(734, 150, 0.23, 0.32, 0.18);
        break;
      case 'crack':
        pulse(1900, 120, 0.28, 0.76);
        break;
      case 'wood':
        pulse(570, 106, 0.25, 0.39);
        pulse(196, 80, 0.139, 0.16, 0, 'triangle');
        break;
      case 'bounce':
        pulse(3100, 110, 0.17, 0.23);
        pulse(630, 389, 0.18, 0.116, 0.002, 'triangle');
        break;
      case 'boom':
        pulse(6800, 54, 1.9, 2.3);
        pulse(123, 29, 1.4, 1.2, 0, 'sine');
        pulse(710, 95, 1.3, 1.16, 0.18);
        break;
      case 'flash':
        pulse(8400, 1370, 0.37, 0.89);
        pulse(3230, 3120, 3.6, 0.092, 0.01, 'sine');
        break;
      case 'sand':
      case 'stone':
      case 'metal': {
        const f = id === 'sand' ? 2500 : id === 'metal' ? 5100 : 1250;
        pulse(f * rnd(0.87, 1.12), 260, 0.19, 0.22);
        pulse(131, 57, 0.148, 0.14, 0, 'sine');
        if (id === 'metal') pulse(854, 810, 0.14, 0.05, 0.005, 'triangle');
        break;
      }
      case 'reload':
      case 'bolt':
      case 'equip':
      case 'dry':
        for (let t of id === 'reload' ? [0, 0.21, 0.87, 1.31, 1.46] : id === 'dry' ? [0] : [0, 0.12]) {
          pulse(7140, 800, 0.1, 0.38, t);
          pulse(1250, 411, 0.065, 0.11, t, 'triangle');
        }
        break;
      case 'hiss':
        pulse(4200, 1320, 1.97, 0.79);
        break;
      case 'knife':
        pulse(3100, 271, 0.27, 0.4);
        break;
      case 'dink':
        pulse(2850, 2310, 0.24, 0.24, 0, 'sine');
        pulse(6310, 3410, 0.12, 0.22);
        break;
      case 'hit':
        pulse(1960, 93, 0.146, 0.45);
        break;
      case 'win':
      case 'loss':
        (id === 'win' ? [390, 490, 587] : [370, 277, 185]).forEach((v, i) =>
          pulse(v, v, 0.7, 0.19, i * 0.16, 'triangle'),
        );
        break;
      case 'ping':
        pulse(1110, 1040, 0.19, 0.36, 0, 'sine');
        break;
    }
}
// As falas sintetizadas vêm do pacote e são decodificadas uma vez por sessão.
const decoded = {};
async function radio(id) {
  if (!state.ac || state.muted || !$('radio').checked) return;
  try {
    if (!decoded[id]) {
      const reply = await fetch(clips[id]);
      if (!reply.ok) return;
      decoded[id] = await state.ac.decodeAudioData(await reply.arrayBuffer());
    }
    if (state.muted || !$('radio').checked || state.ac.state === 'closed') return;
    if (state.voice) state.voice.stop();
    state.voice = state.ac.createBufferSource();
    state.voice.buffer = decoded[id];
    const amp = state.ac.createGain();
    amp.gain.value = 1.73;
    state.voice.connect(amp).connect(state.bus);
    let noise = state.ac.createBufferSource(),
      gain = state.ac.createGain();
    noise.buffer = state.noiseBuffer;
    noise.connect(gain).connect(state.bus);
    let at = state.ac.currentTime;
    gain.gain.setValueAtTime(0.046, at);
    gain.gain.exponentialRampToValueAtTime(0.005, at + 0.13);
    noise.start(at);
    noise.stop(at + state.voice.buffer.duration);
    state.voice.start(at + 0.061);
  } catch {}
}
function followView() {
  if (!state.ac || state.ac.state !== 'running') return;
  const l = state.ac.listener,
    p = state.camera.position,
    f = polar(state.camera.rotation.y, state.camera.rotation.x);
  if (!l.positionX) return;
  l.positionX.value = p.x;
  l.positionY.value = p.y;
  l.positionZ.value = p.z;
  l.forwardX.value = f.x;
  l.forwardY.value = f.y;
  l.forwardZ.value = f.z;
}

const clips = {
  frag: './assets/audio/frag.mp3',
  ct: './assets/audio/ct.mp3',
  tr: './assets/audio/tr.mp3',
  plant: './assets/audio/plant.mp3',
  go: './assets/audio/go.mp3',
  attack: './assets/audio/attack.mp3',
};

export { followView, radio, sound, soundOn, volume };
