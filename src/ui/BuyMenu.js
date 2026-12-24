import { buy, canBuy, owns } from '../config/economy.js';
import { $, V, canvas, state } from '../core/Context.js';
import { permitted } from '../missions/MissionManager.js';
import { getWeapon } from '../weapons/Viewmodel.js';
import { categories, guns, sideAllowed } from '../weapons/WeaponCatalog.js';
// Miniaturas em projeção lateral, extraídas das próprias malhas do arsenal.
function weaponArt(id) {
  if (state.weaponPics[id]) return state.weaponPics[id];
  const a = canvas(360, 112),
    c = a.getContext('2d'),
    g = guns[id];
  if (g.slot === 6) {
    c.translate(180, 56);
    c.fillStyle = '#b5c6ce';
    if (id === 'med') {
      c.fillRect(-10, -40, 20, 80);
      c.fillRect(-40, -10, 80, 20);
    } else if (id === 'shield') {
      c.fill(new Path2D('M-38 -43L38 -43L38 29L0 46L-38 29Z'));
      c.fillStyle = '#20354e';
      c.fillRect(-27, -31, 54, 14);
    } else if (id === 'kit') {
      c.fillRect(-34, -23, 68, 56);
      c.strokeStyle = '#b5c6ce';
      c.lineWidth = 7;
      c.strokeRect(-15, -35, 30, 18);
      c.fillStyle = '#344351';
      c.fillRect(-25, -13, 50, 20);
      c.fillRect(-4, 10, 8, 18);
    } else {
      c.fill(
        new Path2D(
          'M -38 -41 L -17 -41 Q -2 -10 16 -41 H 38 Q 25 -6 44 -3 L 39 41 H -39 L -44 -3 Q -25 -6 -38 -41Z',
        ),
      );
      c.fillStyle = '#40505e';
      c.fillRect(-24, -8, 48, 9);
      for (let j = -1; j <= 1; j++) c.fillRect(j * 23 - 9, 10, 18, 24);
      if (id === 'armor') {
        c.fillStyle = '#d5e9ed';
        c.fill(new Path2D('M 35 -4 Q 38 -56 73 -50 Q 101 -49 103 -14 L 114 -6 L 72 -3 L 61 15 L 36 9Z'));
      }
    }
  } else {
    const source = getWeapon(id).drop,
      geo = source.index ? source.toNonIndexed() : source;
    geo.computeBoundingBox();
    let { position: p, color: rgb } = geo.attributes,
      mid = geo.boundingBox.getCenter(V()),
      size = geo.boundingBox.getSize(V()),
      k = Math.min(344 / size.z, 101 / size.y),
      tri = [];
    for (let i = 0; i < p.count; i += 3) {
      const x = (j) => 180 + (p.getZ(i + j) - mid.z) * k,
        y = (j) => 56 - (p.getY(i + j) - mid.y) * k;
      const area = (x(1) - x(0)) * (y(2) - y(0)) - (y(1) - y(0)) * (x(2) - x(0));
      if (Math.abs(area) < 0.02) continue;
      const n = geo.attributes.normal.getY(i),
        l = 0.75 + 0.31 * n;
      const comp = (q) => Math.min(255, Math.round(l * (91 + Math.sqrt(q) * 218)));
      tri.push([
        (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3,
        x(0),
        y(0),
        x(1),
        y(1),
        x(2),
        y(2),
        'rgb(' + comp(rgb.getX(i)) + ',' + comp(rgb.getY(i)) + ',' + comp(rgb.getZ(i)) + ')',
      ]);
    }
    c.lineJoin = 'round';
    c.lineWidth = 1.65;
    for (let [z, x, y, b, d, e, f, s] of tri.sort((a, b) => a[0] - b[0])) {
      c.fillStyle = c.strokeStyle = s;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(b, d);
      c.lineTo(e, f);
      c.closePath();
      c.fill();
      c.stroke();
    }
    if (id === 'dual') c.drawImage(a, 88, 0);
  }
  const icon = canvas(360, 112),
    d = icon.getContext('2d');
  d.drawImage(a, 0, 0);
  d.globalCompositeOperation = 'source-in';
  d.fillStyle = '#deebf4';
  d.fillRect(0, 0, 360, 112);
  state.feedIcons[id] = icon;
  return (state.weaponPics[id] = a);
}
function showShop() {
  const valid = (cat) =>
    Object.values(guns).some((g) => g.cat === cat && permitted(g.id) && sideAllowed(state.me, g.id));
  if (!valid(state.shopCat)) state.shopCat = [2, 1, 0, 3, 4].find(valid);
  $('cash').textContent = '$ ' + state.me.money;
  $('shopInfo').textContent =
    state.missionId === 7 && state.round > 1
      ? 'Intervalo entre ondas • ' + Math.ceil(state.frozen) + ' s de simulação restantes'
      : state.missionId === 10
        ? 'Arsenal livre durante toda a operação'
        : 'Tempo de compra pausado  •  ' + Math.ceil(22 - state.elapsed) + ' s restantes';
  $('items').replaceChildren();
  $('categories').replaceChildren();
  if (state.missionId === 7 && state.round > 1) {
    const refill = document.createElement('button');
    refill.innerHTML = '<span>Repor munição</span><b>$ 200</b>';
    refill.disabled =
      state.me.money < 200 ||
      ![1, 2].some((k) => state.me.bag[k] && state.me.bag[k].reserve < guns[state.me.bag[k].id].stock);
    refill.onclick = () => {
      state.me.money -= 200;
      for (const k of [1, 2]) if (state.me.bag[k]) state.me.bag[k].reserve = guns[state.me.bag[k].id].stock;
      showShop();
    };
    $('items').append(refill);
  }
  categories.forEach((cat, i) => {
    let b = document.createElement('button');
    b.textContent = cat;
    b.disabled = !Object.values(guns).some(
      (g) => g.cat === i && permitted(g.id) && sideAllowed(state.me, g.id),
    );
    b.classList.toggle('active', i === state.shopCat);
    b.onclick = () => {
      state.shopCat = i;
      showShop();
    };
    $('categories').append(b);
  });
  for (let [id, g] of Object.entries(guns)) {
    if (g.cat !== state.shopCat || !sideAllowed(state.me, id) || !permitted(id)) continue;
    let b = document.createElement('button');
    b.disabled = !canBuy(id);
    b.dataset.gun = id;
    b.innerHTML = '<span>' + g.name + '</span><b>' + (owns(id) ? 'Equipado' : '$ ' + g.cost) + '</b>';
    b.append(weaponArt(id));
    let desc = document.createElement('small');
    desc.textContent = g.desc;
    b.append(desc);
    if (g.mag) {
      let cap = document.createElement('em');
      cap.textContent = g.mag + ' / ' + g.stock;
      cap.title = 'Carregador e reserva';
      b.append(cap);
    }
    b.onclick = () => buy(id);
    $('items').append(b);
  }
}

export { showShop, weaponArt };
