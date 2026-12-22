import { sound } from '../audio/SpatialAudio.js';
import { inBuy, note, state } from '../core/Context.js';
import { toss } from '../core/ObjectPool.js';
import { permitted } from '../missions/MissionManager.js';
import { showShop } from '../ui/BuyMenu.js';
import { guns, sideAllowed } from '../weapons/WeaponCatalog.js';
import { equip, gun } from '../weapons/WeaponSystem.js';
// Valores de equilíbrio do Vetor Zero. Catálogo e loja compartilham o preço de cada item.
const cash = { cap: 16000, c4: 400, win: 3300, loss: [1400, 1900, 2400, 2900, 3400] };
const startCash = () => ([1, 7].includes(state.missionId) ? 800 : state.missionId === 10 ? cash.cap : 5600);
function killReward(id) {
  const g = guns[id];
  let reward =
    id === 'knife'
      ? 1500
      : id === 'zeus'
        ? 0
        : g?.pellets > 1
          ? 900
          : g?.cat === 1 && !g.heavy && id !== 'p90'
            ? 600
            : id === 'awp'
              ? 100
              : 300;
  return reward * (state.missionId === 10 ? 2 : 1);
}
function payTeams(won) {
  for (let p of state.players) {
    const victory = p.side === won;
    p.streak = victory ? 0 : Math.min(5, p.streak + 1);
    const bonus = p.side === 1 && state.bomb.planter && !victory ? 800 : 0;
    p.money = Math.min(cash.cap, p.money + (victory ? cash.win : cash.loss[p.streak - 1] + bonus));
  }
}
function consumeMed(p) {
  if (!p.med || p.hp === 100 || p.hp <= 0 || p.action) return;
  p.med = false;
  p.hp = Math.min(p.hp + 50, 100);
  sound('equip');
  note('Medi-Shot aplicado', 1.6);
}
function useShield(p) {
  if (!p.shield || p.action || p.reload) return;
  p.shieldUp = !p.shieldUp;
  state.zoom = 0;
  state.inspecting = 0;
  sound('equip');
  note(p.shieldUp ? 'Escudo erguido • 6 para baixar' : 'Escudo recolhido', 1.6);
}

function buy(id) {
  const v = guns[id],
    k = v.slot;
  if (inBuy() && canBuy(id)) {
    state.me.money -= v.cost;
    if (id === 'kit') state.me.kit = true;
    else if (id === 'med') state.me.med = true;
    else if (id === 'shield') state.me.shield = true;
    else if (k === 6) {
      state.me.armor = 100;
      if (id === 'armor') state.me.helmet = true;
    } else if (k === 4) state.me.bag[k].push(id);
    else {
      if (state.me.bag[k]) toss(state.me, state.me.bag[k]);
      state.me.bag[k] = gun(id);
      equip(state.me, k);
    }
    sound('equip');
    showShop();
  }
}
function owns(id) {
  let s = guns[id].slot;
  return id === 'med'
    ? state.me.med
    : id === 'shield'
      ? state.me.shield
      : id === 'kit'
        ? state.me.kit
        : id === 'armor'
          ? state.me.armor === 100 && state.me.helmet
          : id === 'vest'
            ? state.me.armor === 100
            : s === 4
              ? state.me.bag[4].includes(id)
              : state.me.bag[s]?.id === id;
}
function canBuy(id) {
  return permitted(id) && sideAllowed(state.me, id) && state.me.money >= guns[id].cost && !owns(id);
}

export { buy, canBuy, cash, consumeMed, killReward, owns, payTeams, startCash, useShield };
