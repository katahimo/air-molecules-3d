// Labels and short texts of the page: `detail` and `easy` versions with the same keys.
import { CLEAR_TEXT } from '../common/atoms.js';
import { BACK_TEXT } from '../common/backdrop.js';
import { clock, degrees, duration, fmt } from '../common/format.js';
import { COMPARE_TEXT } from '../common/things.js';
import { app } from './state.js';

const infoIcon = (key) => `<button type="button" class="info" data-info="${key}" aria-label="解説"></button>`;
const li = (items) => items.map((s) => `<li>${s}</li>`).join('');
const COLORS = { oxygen: '#d42020', hydrogen: '#f4f4f4', steel: '#8d9299 #6f8db5 #b59a5a' };
// names: { key of COLORS: name }
const keys = (names, steel) => {
  const shown = ['oxygen', 'hydrogen', ...(steel ? ['steel'] : [])];
  return `<span class="keys">${shown.map((k) => `<span>${COLORS[k].split(' ').map((c) => `<i class="key" style="background:${c}"></i>`).join('')}${names[k]}</span>`).join('')}</span>`;
};

const TEXTS = {
  detail: {
    title: '水が凍るしくみ：分子から目に見える氷まで',
    lead: {
      zoom:
        `冷たいステンレスに触れた水が、分子 1 個ずつ氷の並びに加わっていく。${infoIcon('growth')} 「引いて見る」を押すと、同じ場所を中心に約 300 万倍まで引き、` +
        `ステンレスの製氷皿 1 マスが凍る様子につながる。「近づいて見る」で、その時の氷と水の境目の分子まで拡大する。計算方法${infoIcon('model')}`,
      tray:
        `ステンレスの製氷皿 1 マスを、中心で縦に切った断面。底と側面から凍り、増えた体積が中央を盛り上げる。${infoIcon('swell')} ` +
        `凍る順番と時間は、熱の流れを立体で計算して求める。計算方法${infoIcon('model')}`,
    },
    viewZoom: '分子から引いて見る',
    viewTray: '製氷皿だけ見る',
    topicsTitle: 'くわしい説明',
    close: '閉じる',
    hint: 'ドラッグで回転・ホイールまたはピンチで拡大',
    speedLbl: '再生速度',
    nearSpeedLbl: '画面の 1 秒で進む時間',
    nearSpeed: (_, s) => duration(s),
    farButton: (x) => (x === 1 ? '早回しなし' : `${x} 倍速`),
    times: (n) => (n < 1e4 ? `${n}` : `約 ${Number((n / 1e4).toPrecision(2)).toLocaleString('ja-JP')} 万`),
    farSpeed: (x) => (x === 1 ? '早回しなし' : `${x} 倍速`),
    sizeLbl: '分子の数',
    size: (n) => `約 ${n}`,
    smallLbl: '原子を縮小表示',
    clearLbl: CLEAR_TEXT.detail,
    backLbl: BACK_TEXT.detail,
    compareLbl: COMPARE_TEXT.detail,
    markLbl: '氷の分子の目印',
    mark: (on) => (on ? '光らせる' : 'なし'),
    pause: (p) => (p ? '再開' : '一時停止'),
    reset: 'はじめから',
    out: '引いて見る',
    back: '近づいて見る',
    rewind: '凍りかけの時点まで時間を戻す',
    steelLbl: 'ステンレスの温度',
    seekLbl: '経過時間',
    thickLbl: '氷の厚さ',
    preparing: '準備中…',
    calculating: (p) => `熱の流れを計算中 ${p} %`,
    time: (t, long) => `経過時間 ${long && t >= 60 ? clock(t) : duration(t)}`,
    perSecond: (s) => `画面の 1 秒 = ${duration(s)}`,
    like: { lead: 'シャープペンの芯くらい', hair: '髪の毛の太さくらい', cell: '赤血球くらい', germ: '細菌くらい', virus: 'ウイルスくらい' },
    nearCount: (s, steel) =>
      `氷になった分子 ${s.frozen.toLocaleString()} / ${s.total.toLocaleString()}<br />くっついた ${s.joined.toLocaleString()} 回・離れた ${s.left.toLocaleString()} 回<br />` +
      keys({ oxygen: '酸素', hydrogen: '水素', steel: 'ステンレス（鉄・クロム・ニッケル）' }, steel),
    wayCount: (s) => `ステンレス ${degrees(s.steelC)}<br />氷の表面 ${degrees(s.frontC)}`,
    trayCount: (s) =>
      `凍った量 ${s.done ? 100 : Math.floor(100 * s.frozen)} %<br />中央の盛り上がり ${fmt(s.rise, 1)} mm<br />${s.done ? '全部凍った' : `全部凍るまで ${clock(s.total)}`}`,
    text: {
      near: li([
        `分子は氷にくっついたり離れたりをくり返す。くっつく回数がわずかに多いため、差し引きで氷が育つ。${infoIcon('growth')}`,
        `左の灰色はステンレスの原子。鉄にクロム（青灰）とニッケル（茶）が混ざる。${infoIcon('steel')}`,
        `氷の成長は、分子の動きに対して <span data-fast></span> 倍に早回し。分子と同じ遅さで見せると、壁の完成まで約 14 時間かかる。${infoIcon('time')}`,
      ]),
      tip: li([
        `いま育っている氷と、水との境目。左はステンレスまでずっと氷、右は水。${infoIcon('tip')}`,
        `氷が厚くなり、熱が逃げにくい。境目の温度はほぼ 0 ℃ で、くっつく回数と離れる回数はほとんど同じ。${infoIcon('growth')}`,
        `本物の成長はステンレスの近くよりずっと遅い。同じくらいの速さに見せるため、氷の成長を分子の動きの <span data-fast></span> 倍に早回し。${infoIcon('time')}`,
      ]),
      way: li([
        `左がステンレスの側、右が水の側。離れると分子は小さすぎて見えなくなり、氷はなめらかな壁に見える。${infoIcon('scale')}`,
        '数十 µm の場面でステンレスに見える模様は、金属の結晶の粒。',
        `氷が約 1 µm より厚くなると、凍る速さを決めるのは「分子が並ぶ速さ」から「熱の逃げる速さ」に変わる。${infoIcon('heat')}`,
      ]),
      tray: li([
        `ステンレスに触れた底と側面から凍り、白い線（氷と水の境目）が内側へ進む。氷が厚いほど熱が逃げにくく、進み方は遅くなる。${infoIcon('tray')}`,
        `氷は水より体積が約 9 % 大きい。増えた分が、まだ凍っていない中央の水面を押し上げる。オレンジの点線がはじめの水面。${infoIcon('swell')}`,
        `中心が白いのは、氷に入れない空気が氷と水の境目に濃く集まり、泡になって閉じ込められるため。冷たいほど泡は細かく、多い。${infoIcon('cloud')}`,
      ]),
    },
    note: {
      near: '氷の並ぶ位置は事前に決めてあり、どこから埋まるかは偶然で決まる。離れる回数は、見やすさのため実際より少ない。',
      tip: '時間・温度・平均の速さは計算した値。氷の並ぶ位置は事前に決めてある。離れる回数は、見やすさのため実際より少ない。',
      way: '厚さ・時間・温度は計算した値。氷の白い模様、金属の結晶の粒、光は絵。',
      tray: '凍る順番・時間・盛り上がりの体積は計算した値。泡の量と太さは別に計算した目安、泡の並びと光は絵。水は 0 ℃ から始まり、ステンレスの温度は変わらず、上の面から熱は逃げないとした。家庭の冷凍庫では、冷たい空気で冷やすため数時間かかる。',
    },
  },
  easy: {
    title: '水は どうやって こおるの？',
    lead: {
      zoom:
        `つめたい <ruby>金属<rt>きんぞく</rt></ruby>（ステンレス）に さわった 水の つぶが、1こずつ 氷に なって いくよ。${infoIcon('growth')} ` +
        '「ひいて 見る」を おすと、カメラが どんどん はなれて、さいごは 氷を 作る お皿が 見える！ 「近づいて 見る」で、また つぶが 見えるよ。',
      tray: `ステンレスの お皿で 氷を 作る ようすを、たてに 切って 見て みよう。どこから こおるかな？ さいごに まん中は どうなるかな？${infoIcon('swell')}`,
    },
    viewZoom: 'つぶから 見る',
    viewTray: 'お皿だけ 見る',
    topicsTitle: 'もっと 知りたい',
    close: 'とじる',
    hint: 'ゆびや マウスで まわせるよ',
    speedLbl: '<ruby>速<rt>はや</rt></ruby>さ',
    nearSpeedLbl: '<ruby>速<rt>はや</rt></ruby>さ',
    nearSpeed: (i) => ['とても ゆっくり', 'ゆっくり', 'ふつう', 'はやい'][i],
    farButton: (x) => (x === 1 ? '早回し なし' : `${x}倍`),
    times: (n) => (n < 1e4 ? `${n}` : `やく ${Number((n / 1e4).toPrecision(2)).toLocaleString('ja-JP')}万`),
    farSpeed: (x) => (x === 1 ? '早回し なし' : `${x}倍の 早回し`),
    sizeLbl: 'つぶの 数',
    size: (n) => `やく ${n}`,
    smallLbl: 'つぶを 小さく',
    clearLbl: CLEAR_TEXT.easy,
    backLbl: BACK_TEXT.easy,
    compareLbl: COMPARE_TEXT.easy,
    markLbl: '氷の つぶの しるし',
    mark: (on) => (on ? '光らせる' : 'なし'),
    pause: (p) => (p ? 'うごかす' : 'とめる'),
    reset: 'はじめから',
    out: 'ひいて 見る',
    back: '近づいて 見る',
    rewind: '時間を 少し もどすよ',
    steelLbl: 'ステンレスの 温度',
    seekLbl: 'たった 時間',
    thickLbl: '氷の あつさ',
    preparing: 'じゅんび中…',
    calculating: (p) => `計算中 ${p} %`,
    time: (t, long) => `たった 時間 ${long && t >= 60 ? clock(t) : duration(t)}`,
    perSecond: (s) => `画面の 1秒 ＝ ${duration(s)}`,
    like: { lead: 'シャープペンの しんくらい', hair: 'かみの毛の 太さくらい', cell: '<ruby>赤血球<rt>せっけっきゅう</rt></ruby>くらい', germ: 'ばいきんくらい', virus: 'ウイルスくらい' },
    nearCount: (s, steel) => `氷に なった つぶ ${s.frozen.toLocaleString()}こ<br />${keys({ oxygen: '<ruby>酸素<rt>さんそ</rt></ruby>', hydrogen: '<ruby>水素<rt>すいそ</rt></ruby>', steel: 'ステンレス（<ruby>鉄<rt>てつ</rt></ruby>・クロム・ニッケル）' }, steel)}`,
    wayCount: () => '左が ステンレスの ほう、右が 水の ほう',
    trayCount: (s) =>
      `こおった <ruby>量<rt>りょう</rt></ruby> ${s.done ? 100 : Math.floor(100 * s.frozen)} %<br />まん中の もり上がり ${fmt(s.rise, 1)} mm<br />${s.done ? 'ぜんぶ こおった！' : `ぜんぶ こおるまで ${clock(s.total)}`}`,
    text: {
      near: li([
        '水の つぶは、氷に くっついたり、はなれたり して いる。くっつく ほうが 少し 多いから、氷が 大きく なる。',
        `左の はい色の つぶは、ステンレスの つぶ（<ruby>原子<rt>げんし</rt></ruby>）。きちんと ならんで いるね。${infoIcon('steel')}`,
        `本物は、つぶの 動きに くらべて 氷が 育つのは とても おそい。だから、氷が 育つ ところだけ <span data-fast></span>倍 はやくして いるよ。${infoIcon('time')}`,
      ]),
      tip: li([
        `ここは、いま 大きく なって いる 氷と、水の さかい目。左は ずっと 氷、右は 水だよ。${infoIcon('tip')}`,
        '氷が あつく なっても、水の つぶが 1こずつ くっつくのは はじめと 同じ。',
        `本物は、はじめより ずっと ゆっくり 育つ。だから <span data-fast></span>倍 はやくして 見せて いるよ。${infoIcon('time')}`,
      ]),
      way: li([
        `カメラが はなれると、つぶは 小さすぎて 見えなく なる。近づくと、また 見えて くるよ。${infoIcon('scale')}`,
        'とちゅうで ステンレスに 見える もようは、金属の 小さな かたまりの さかい目。',
        '左上の「氷の あつさ」が、どんどん ふえて いくのを 見て みよう。',
      ]),
      tray: li([
        `つめたい ステンレスに さわって いる 下と 横から こおって いく。まん中は さいごに こおる。${infoIcon('tray')}`,
        `水は 氷に なると、かさが ふえる。だから まん中が もり上がる！ オレンジの 点線が、はじめの 水の 高さ。${infoIcon('swell')}`,
        `まん中が 白いのは、水に とけて いた 空気が 小さな あわに なって とじこめられるから。つめたい 金属ほど、あわは 小さくて たくさん。${infoIcon('cloud')}`,
      ]),
    },
    note: {
      near: '1ナノ秒は、10億分の 1秒。つぶが ならぶ 場所は 先に 決めて あるけれど、どこから うまるかは 決めて いない。',
      tip: 'つぶが ならぶ 場所は 先に 決めて あるけれど、どこから うまるかは 決めて いない。',
      way: '氷の あつさと 時間は 計算した もの。もようと 光は 絵。',
      tray: 'こおる じゅん番と 時間は 計算した もの。あわの 数と 太さは だいたいの 計算、ならび方と 光は 絵。家の れいとうこでは、つめたい 空気で ひやすので、もっと 長く（何時間も）かかる。',
    },
  },
};
export const tx = () => TEXTS[app.textMode];
