// The row "how it looks" under the title, the same on every page of molecules: small atoms, clear molecules, white background.
// The choices hold for all these pages. The page gives <div id="look"> and the texts of LOOK_TEXT to fillTexts().
import { setClear } from './atoms.js';
import { setLight } from './backdrop.js';

let small = false;
export const isSmall = () => small;
export const atomScale = () => (small ? 0.45 : 1); // of the radius; places and bonds stay

// key: where the choice is kept; param: ?param=on or ?param=off in the address goes before the kept choice; first: until someone chooses
const SWITCHES = [
  { id: 'small', key: 'airModelSmall', param: 'atoms', on: 'small', off: 'full', first: 'full', set: (on) => (small = on) },
  { id: 'clear', key: 'airModelClear', param: 'look', on: 'clear', off: 'solid', first: 'clear', set: setClear },
  { id: 'whiteBack', key: 'airModelBack', param: 'back', on: 'white', off: 'navy', first: 'navy', set: setLight },
];
export const LOOK_TEXT = {
  detail: { lookLbl: '見え方', smallLbl: '原子を小さく', clearLbl: '分子を透明に', whiteBackLbl: '背景を白に' },
  easy: { lookLbl: '見え方', smallLbl: 'つぶを 小さく', clearLbl: 'すきとおらせる', whiteBackLbl: 'はいけいを 白く' },
};
export const LOOK_NOTE = {
  detail: `<h4>「見え方」の 3 つの切り替え</h4>
    <p>選んだ内容は、空気・水・氷の 3 ページで共通。</p>
    <p><b>原子を小さく：</b>球の半径だけを 0.45 倍にする。重なりが減り、分子の並び方が見える。分子の位置と結合距離は変わらない。</p>
    <p><b>分子を透明に：</b>球を色ガラスのように描き、手前の分子を通して、そのすぐ奥の分子と背景を見せる。さらに奥の分子は描かない。全部を透かすと、重なって白く濁るため。原子に色や、はっきりした表面はなく、不透明な球も透明な球も表し方の一つ。</p>
    <p><b>背景を白に：</b>プロジェクターや明るい部屋で見る時に向く。</p>`,
  easy: `<h4>「見え方」の 3つの ボタン</h4>
    <p>えらんだ ものは、空気・水・氷の 3つの ページで 同じに なるよ。</p>
    <p><b>つぶを 小さく：</b>つぶの ならび方が よく 見えるよ。小さく なるのは 絵だけ。つぶの 場所は 変わらないよ。</p>
    <p><b>すきとおらせる：</b>つぶが ガラスの 玉の ように なるよ。ほんとうの つぶには、色も かたい 表面も ない。どちらも、見やすく かいた 絵なんだ。</p>
    <p><b>はいけいを 白く：</b>明るい 部屋や、大きな スクリーンで 見る ときに 見やすいよ。</p>`,
};

// Fills the row, around the button for the explanation that the page has put into it, and applies the choices. changed(): called after every switch.
// Call it before fillTexts().
export function lookSwitches(changed = () => {}) {
  const row = document.getElementById('look');
  const boxes = SWITCHES.map(({ id }) => `<label><input id="${id}" type="checkbox" /><span data-t="${id}Lbl"></span></label>`);
  row.insertAdjacentHTML('afterbegin', '<span data-t="lookLbl"></span>');
  row.insertAdjacentHTML('beforeend', boxes.join(''));
  const asked = new URLSearchParams(location.search);
  for (const { id, key, param, on, off, first, set } of SWITCHES) {
    const input = document.getElementById(id);
    if ([on, off].includes(asked.get(param))) localStorage.setItem(key, asked.get(param));
    input.checked = (localStorage.getItem(key) ?? first) === on;
    set(input.checked);
    input.addEventListener('change', () => {
      localStorage.setItem(key, input.checked ? on : off);
      set(input.checked);
      changed();
    });
  }
}
// where the picture shows no single atoms, only the background can be switched
export function atomsShown(shown) {
  for (const id of ['small', 'clear']) document.getElementById(id).disabled = !shown;
}
