import { state } from '../core/Context.js';
// Catálogo único para balística, modelos, áudio, inventário e loja.
const guns = {},
  categories = ['Pistolas', 'SMGs e pesadas', 'Rifles', 'Equipamentos', 'Granadas'];
function register(id, name, cat, cost, mag, stock, dmg, gap, reload, kick, spread, speed, desc, opts = {}) {
  guns[id] = {
    id,
    name,
    cat,
    cost,
    mag,
    stock,
    dmg,
    gap,
    reload,
    kick,
    spread,
    speed,
    desc,
    slot: cat === 0 ? 2 : 1,
    auto: cat === 1 || cat === 2,
    armor: 0.78,
    move: 0.023,
    penetration: cat === 2 ? 2.2 : 1,
    pellets: 1,
    ...opts,
  };
}
register('glock', 'Glock-18', 0, 200, 20, 100, 29, 0.147, 1.91, 0.009, 0.0032, 1, 'Rajada tripla', {
  burst: true,
  armor: 0.61,
});
register('usp', 'USP-S', 0, 250, 12, 36, 35, 0.17, 1.81, 0.011, 0.002, 1, 'Supressor removível', {
  silencer: true,
});
register('p250', 'P250', 0, 300, 13, 52, 37, 0.165, 1.94, 0.014, 0.0026, 0.99, 'Compacta de impacto', {
  armor: 0.83,
});
register('five', 'Five-SeveN', 0, 500, 20, 100, 32, 0.145, 2, 0.0125, 0.00245, 0.99, 'Perfuração elevada', {
  armor: 0.93,
  penetration: 1.65,
});
register('tec', 'Tec-9', 0, 500, 18, 90, 33, 0.127, 2.02, 0.014, 0.003, 0.99, 'Disparo em movimento', {
  move: 0.012,
  armor: 0.86,
});
register('dual', 'Dual Berettas', 0, 400, 30, 120, 31, 0.101, 3.13, 0.009, 0.004, 1, 'Disparos alternados', {
  move: 0.015,
});
register('de', 'Desert Eagle', 0, 700, 7, 35, 57, 0.31, 2.15, 0.032, 0.0025, 0.95, 'Alto impacto', {
  armor: 0.91,
  penetration: 2.23,
});
register('mp9', 'MP9', 1, 1250, 30, 120, 25, 0.069, 2.02, 0.008, 0.0034, 1, 'Cadência alta', { move: 0.011 });
register('mac', 'MAC-10', 1, 1050, 30, 100, 28, 0.075, 2.34, 0.0105, 0.004, 0.99, 'Curta distância', {
  move: 0.013,
});
register('p90', 'P90', 1, 2350, 50, 100, 26, 0.071, 2.67, 0.008, 0.0028, 0.97, 'Estável em corrida', {
  move: 0.006,
  armor: 0.83,
});
register('nova', 'Nova', 1, 1050, 8, 32, 22, 0.93, 2.75, 0.04, 0.059, 0.89, 'Ação por bomba', {
  auto: false,
  pellets: 9,
  penetration: 0.38,
  armor: 0.64,
});
register('xm', 'XM1014', 1, 2000, 7, 32, 20, 0.285, 2.87, 0.026, 0.066, 0.86, 'Escopeta automática', {
  pellets: 7,
  penetration: 0.44,
});
register('famas', 'FAMAS', 2, 2050, 25, 90, 30, 0.09, 2.54, 0.0099, 0.0024, 0.92, 'Bullpup leve');
register('galil', 'Galil AR', 2, 1800, 35, 90, 31, 0.092, 2.57, 0.011, 0.0029, 0.91, 'Carregador estendido');
register('m4', 'M4A4', 2, 3000, 30, 90, 31, 0.086, 2.21, 0.009, 0.0016, 0.92, 'Precisão e cadência');
register('m4s', 'M4A1-S', 2, 2900, 20, 80, 35, 0.1, 2.24, 0.007, 0.0011, 0.92, 'Supressor integrado', {
  silent: true,
  armor: 0.7,
});
register('ak', 'AK-47', 2, 2700, 30, 90, 38, 0.101, 2.35, 0.013, 0.0023, 0.9, 'Alto impacto', {
  armor: 0.84,
  penetration: 2.55,
});
register('aug', 'AUG', 2, 3300, 30, 90, 30, 0.094, 2.73, 0.008, 0.0017, 0.88, 'Óptica 1,5×', {
  optic: 1.5,
  armor: 0.83,
});
register('sg', 'SG 553', 2, 3000, 30, 90, 33, 0.115, 2.62, 0.011, 0.0019, 0.87, 'Óptica 1,5×', {
  optic: 1.5,
  armor: 0.95,
});
register('scout', 'SSG 08', 2, 1700, 10, 90, 87, 1.04, 2.56, 0.033, 0.0005, 1.03, 'Precisão leve', {
  optic: 6,
  bolt: true,
  auto: false,
  penetration: 2.95,
});
register('awp', 'AWP', 2, 4750, 10, 30, 121, 1.42, 3.2, 0.042, 0.0003, 0.79, 'Precisão de longo alcance', {
  optic: 6,
  bolt: true,
  auto: false,
  armor: 0.96,
  penetration: 3.3,
});
register('p2k', 'P2000', 0, 200, 13, 52, 34, 0.173, 1.99, 0.011, 0.0025, 1, 'Defesa compacta');
register('mp7', 'MP7', 1, 1500, 30, 120, 29, 0.079, 2.71, 0.009, 0.0031, 0.97, 'Controle de rajada', {
  move: 0.012,
});
register('mp5', 'MP5-SD', 1, 1500, 30, 120, 27, 0.076, 2.62, 0.008, 0.0027, 0.98, 'Supressor integral', {
  silent: true,
  move: 0.011,
});
register('ump', 'UMP-45', 1, 1200, 25, 100, 35, 0.094, 2.78, 0.014, 0.0037, 0.95, 'Impacto pesado', {
  move: 0.014,
});
register('mag', 'MAG-7', 1, 1300, 5, 32, 26, 0.84, 2.4, 0.039, 0.048, 0.96, 'Escopeta compacta', {
  auto: false,
  pellets: 8,
  armor: 0.72,
  penetration: 0.44,
});
register('sawed', 'Sawed-Off', 1, 1100, 7, 32, 28, 0.89, 2.9, 0.046, 0.084, 0.94, 'Dispersão ampla', {
  auto: false,
  pellets: 8,
  penetration: 0.44,
});
register('m249', 'M249', 1, 5200, 100, 200, 32, 0.084, 4.38, 0.015, 0.004, 0.76, 'Fogo de apoio', {
  heavy: true,
  penetration: 2.1,
});
register('negev', 'Negev', 1, 1700, 150, 300, 29, 0.075, 5.21, 0.017, 0.005, 0.73, 'Supressão prolongada', {
  heavy: true,
  penetration: 2.15,
});
register('scar', 'SCAR-20', 2, 5000, 20, 90, 80, 0.265, 3.03, 0.027, 0.0007, 0.83, 'Semiautomático CT', {
  optic: 6,
  armor: 0.89,
  team: 0,
});
register('g3', 'G3SG1', 2, 5000, 20, 90, 81, 0.272, 3.2, 0.028, 0.00072, 0.81, 'Semiautomático TR', {
  optic: 6,
  armor: 0.9,
  team: 1,
});
for (let [id, name, cost, desc, team] of [
  ['med', 'Medi-Shot', 450, '+50 PV  •  Tecla M'],
  ['shield', 'Escudo balístico', 1750, 'Proteção frontal  •  Tecla 6'],
  ['vest', 'Colete balístico', 650, 'Proteção do tronco'],
  ['armor', 'Colete + capacete', 1000, 'Proteção completa'],
  ['kit', 'Kit de desarme', 400, 'Desarme em 5 s', 0],
])
  guns[id] = { id, name, cost, desc, cat: 3, slot: 6, team };
register('zeus', 'Zeus x27', 3, 200, 1, 0, 200, 0.83, 0, 0, 0, 0.99, 'Descarga a até 4,5 m', {
  slot: 5,
  auto: false,
  penetration: 0,
});
for (let [id, name, cost, desc, team] of [
  ['he', 'Granada HE', 300, 'Dano em área'],
  ['flash', 'Flashbang', 200, 'Ofuscamento direcional'],
  ['smoke', 'Smoke', 300, 'Corta visão e apaga fogo'],
  ['molotov', 'Molotov', 400, 'Bloqueio de área', 1],
  ['inc', 'Incendiária', 600, 'Bloqueio de área', 0],
  ['decoy', 'Decoy', 50, 'Disparos simulados'],
])
  guns[id] = { id, name, cost, desc, team, cat: 4, slot: 4, speed: 1.03 };
register(
  'm9',
  'Lança-chamas M9',
  1,
  4600,
  65,
  65,
  14,
  0.08,
  3.55,
  0.003,
  0.009,
  0.74,
  'Jato térmico de 13 m',
  { heavy: true, penetration: 0 },
);
register('law', 'M72 LAW', 3, 3800, 1, 0, 160, 1.32, 0, 0.047, 0, 0.77, 'Carga única • tecla 7', {
  slot: 7,
  penetration: 0,
});
for (let g of Object.values(guns))
  if (!g.optic && (g.cat === 2 || (g.cat === 1 && !g.heavy && g.pellets === 1))) g.optic = 1.5;
guns.knife = {
  id: 'knife',
  name: 'Faca tática',
  slot: 3,
  gap: 0.43,
  dmg: 52,
  speed: 1.15,
  kick: 0,
  spread: 0,
  pellets: 1,
  move: 0,
  penetration: 0,
};
const sideAllowed = (p, id) => guns[id].team == null || p.side === guns[id].team;
const available = (p) => (p.bag[1] ? 1 : p.bag[2] ? 2 : 3);
const hasRounds = (g) => g.slot <= 2 || g.slot === 5 || g.slot === 7;
const zoomRatio = () => (state.zoom === 3 ? 1.5 : state.zoom === 2 ? 6 : state.zoom === 1 ? 2.5 : 1);
const durationFor = (p) => (p.side ? 3 : p.kit ? 5 : 10);

export { available, categories, durationFor, guns, hasRounds, sideAllowed, zoomRatio };
