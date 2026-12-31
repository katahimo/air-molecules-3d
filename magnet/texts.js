// Labels and short texts of the page: `detail` and `easy` versions with the same keys.
import { app } from './state.js';
import { ATOM } from './steps.js';

const infoIcon = (key) => `<button type="button" class="info" data-info="${key}" aria-label="解説"></button>`;
const li = (items) => items.map((s) => `<li>${s}</li>`).join('');
const r = (kanji, kana) => `<ruby>${kanji}<rt>${kana}</rt></ruby>`;
const JISHAKU = r('磁石', 'じしゃく');
const GENSHI = r('原子', 'げんし');
const DENSHI = r('電子', 'でんし');
const TETSU = r('鉄', 'てつ');
const LINES = r('磁力線', 'じりょくせん');

const TEXTS = {
  detail: {
    title: '磁石を割っていくと：棒磁石から電子のスピンまで',
    lead: `長さ 4 cm の棒磁石を、半分に割り、さらに縦に 4 本に割って、1 本を拡大することをくり返す。何回割っても N 極と S 極が現れ、26 回で鉄の原子 1 個になる。その先にある最小の磁石が、電子のスピン。${infoIcon('spin')}`,
    topicsTitle: 'くわしい説明',
    close: '閉じる',
    hint: 'ドラッグで回転・ホイールまたはピンチで拡大',
    cut: (n) => (n < ATOM ? '割って拡大' : n === ATOM ? '電子 1 個に近づく' : 'これ以上は割れない'),
    auto: (on) => (on ? '止める' : '続けて割る'),
    back: '1 つ戻る',
    pause: (p) => (p ? '再開' : '一時停止'),
    stages: { magnet: '棒磁石', domains: '磁区', atoms: '原子の並び', atom: '原子 1 個', electron: '電子のスピン' },
    ironLbl: '鉄の状態',
    iron: { magnet: '磁石', plain: 'ふつうの鉄' },
    linesLbl: '磁力線',
    compassLbl: '方位磁針を並べる',
    glassLbl: '磁石の中を透かす',
    sizeLbl: (n) => (n < ATOM ? '磁石の長さ' : n === ATOM ? '鉄の原子の直径' : '電子の大きさ'),
    noSize: '測れない',
    noSizeNote: '10<sup>−18</sup> m より小さい',
    cuts: (n) => `割った回数 ${n} 回`,
    leftOver: (n) => (n < ATOM ? `あと ${ATOM - n} 回で原子 1 個` : n === ATOM ? '原子 1 個に到達' : '最小の磁石に到達'),
    count: (n, atoms) => (n < ATOM ? `鉄の原子 約 ${atoms} 個` : n === ATOM ? '電子 26 個<br />打ち消し合う 22 個・残る 4 個' : '電子 1 個'),
    phase: { half: '① 半分に割る：切り口に新しい N 極と S 極', quarter: '② 縦に 4 本に割る：どれも N 極と S 極を持つ', zoom: '③ 1 本を 2 倍に拡大' },
    compareLbl: '身近なものと大きさを比べる',
    own: (n, size) => `${n < ATOM ? '磁石' : '鉄の原子'} ${size}`,
    things: { eraser: '消しゴム 約 4.3 cm', yen1: '1 円玉 2 cm', ladybug: 'テントウムシ 約 7 mm', ant: 'アリ 約 5 mm', flea: 'ノミ 約 2.5 mm', daphnia: 'ミジンコ 約 1.5 mm', sand_grain: '砂粒 約 0.5 mm', paramecium: 'ゾウリムシ 約 0.2 mm', hair: '髪の毛の太さ 約 80 µm', pollen: '花粉 約 30 µm', red_blood_cell: '赤血球 約 8 µm', e_coli: '大腸菌 約 2 µm', coronavirus: 'コロナウイルス 約 0.1 µm', dna: 'DNA の太さ 約 2 nm', water_molecule: '水の分子 約 0.4 nm' },
    text: {
      magnet: li([
        `磁力線は N 極から出て S 極に入り、磁石の中を通って一周する。矢印の動きは向きを示す演出で、何かが流れているわけではない。${infoIcon('lines')}`,
        `割ると、切り口に新しい N 極と S 極が現れる。N 極だけの磁石は作れない。${infoIcon('cut')}`,
        '1 回の操作で、①長さを半分に割り、②断面を縦横 2 つずつの 4 本に割り、③そのうち 1 本を 2 倍に拡大する。元の 8 分の 1 で、形は元と同じ。',
      ]),
      domains: li([
        `矢印は、その場所の原子の磁石がそろっている向き。向きのそろった区画を磁区という。${infoIcon('domain')}`,
        '磁石では全体の向きがそろう。ふつうの鉄では磁区の向きがばらばらで、打ち消し合うため、外に磁力線がほとんど出ない。',
        '9 回割った場面で「ふつうの鉄」と「磁石」を切り替えて比べられる。',
      ]),
      atoms: li([
        `球は鉄の原子、矢印は原子 1 個の磁石の向き。1 個 1 個が小さな磁石になっている。${infoIcon('align')}`,
        '隣どうしの原子は、向きをそろえる強い力（交換相互作用）を及ぼし合う。',
        '矢印の揺れは熱による。室温の鉄では、そろい方は最大の約 98 %。',
      ]),
      atom: li([
        `鉄の原子には電子が 26 個ある。上向きと下向きの対になった 22 個は、磁石の働きを打ち消し合う。${infoIcon('atom')}`,
        '光っている 4 個は相手がいない。同じ向きにそろい、原子 1 個を磁石にする。',
        '電子の輪は数を示す模式図。実際の電子は雲のように広がり、軌道を回ってはいない。',
      ]),
      electron: li([
        `電子は 1 個だけで磁石の働きを持つ。その源がスピン。${infoIcon('spin')}`,
        '電子はこれ以上分けられない粒子で、N と S にも分けられない。',
        'スピンという名前でも、球が自転しているわけではない。電子が生まれつき持つ、質量や電荷と同じ種類の性質。',
      ]),
    },
    note: {
      magnet: '磁力線は、一様に磁化した棒磁石の式で計算。割れ目が開く間も計算し直す。',
      domains: '磁区の形と大きさは簡略化。実際の鉄では、磁区の境目が動いて向きがそろう。',
      atoms: 'およそ 10 nm より小さい鉄の粒は、実際には熱で全体の向きが変わり続け、磁石の向きを保てない。画面では向きを固定。',
      atom: '4 個は、ばらばらに離れた鉄の原子での数。鉄の固体では電子の一部が原子の間を動き回り、原子 1 個あたり電子約 2.2 個分の磁石になる。',
      electron: '球の大きさと光は絵。磁力線は、大きさのない磁石の式で計算。',
    },
  },
  easy: {
    title: `${JISHAKU}を どんどん わると どうなる？`,
    lead: `4 cm の ${JISHAKU}を、半分に わって、たてに 4本に わる。その 1本を 大きく 見る。これを くり返すよ。26回 わると、${TETSU}の つぶ（${GENSHI}）が 1こに なる。いちばん 小さい ${JISHAKU}は 何かな？${infoIcon('spin')}`,
    topicsTitle: 'もっと 知りたい',
    close: 'とじる',
    hint: 'ゆびや マウスで 回せるよ',
    cut: (n) => (n < ATOM ? 'わって 大きく 見る' : n === ATOM ? `${DENSHI} 1こに 近づく` : 'もう われない'),
    auto: (on) => (on ? 'とめる' : 'どんどん わる'),
    back: '1つ もどる',
    pause: (p) => (p ? 'うごかす' : 'とめて 見る'),
    stages: { magnet: `ぼう${JISHAKU}`, domains: '向きの グループ', atoms: `${GENSHI}の ならび`, atom: `${GENSHI} 1こ`, electron: `${DENSHI}の スピン` },
    ironLbl: `${TETSU}の ようす`,
    iron: { magnet: JISHAKU, plain: `ふつうの ${TETSU}` },
    linesLbl: LINES,
    compassLbl: `${r('方位磁針', 'ほういじしん')}を ならべる`,
    glassLbl: `${JISHAKU}の 中を 見る`,
    sizeLbl: (n) => (n < ATOM ? `${JISHAKU}の 長さ` : n === ATOM ? `${TETSU}の ${GENSHI}の 大きさ` : `${DENSHI}の 大きさ`),
    noSize: 'はかれない',
    noSizeNote: '小さすぎて はかれない',
    cuts: (n) => `わった 回数 ${n}回`,
    leftOver: (n) => (n < ATOM ? `あと ${ATOM - n}回で ${GENSHI} 1こ` : n === ATOM ? `${GENSHI} 1こに なった！` : `いちばん 小さい ${JISHAKU}！`),
    count: (n, atoms) => (n < ATOM ? `${TETSU}の ${GENSHI} やく ${atoms}こ` : n === ATOM ? `${DENSHI} 26こ<br />光って いるのは 4こ` : `${DENSHI} 1こ`),
    phase: { half: '① 半分に わる：新しい Nと Sが できた！', quarter: `② たてに 4本に わる：どれも ${JISHAKU}だよ`, zoom: '③ 1本を 2ばいに 大きく 見る' },
    compareLbl: 'みぢかな ものと 大きさを くらべる',
    own: (n, size) => `${n < ATOM ? JISHAKU : `${TETSU}の ${GENSHI}`} ${size}`,
    things: { eraser: '消しゴム やく4.3 cm', yen1: '1円玉 2 cm', ladybug: 'テントウムシ やく7 mm', ant: 'アリ やく5 mm', flea: 'ノミ やく2.5 mm', daphnia: 'ミジンコ やく1.5 mm', sand_grain: 'すなつぶ やく0.5 mm', paramecium: 'ゾウリムシ やく0.2 mm', hair: 'かみの毛の 太さ', pollen: `${r('花粉', 'かふん')}の つぶ`, red_blood_cell: `${r('赤血球', 'せっけっきゅう')}`, e_coli: 'ばいきん（大ちょうきん）', coronavirus: 'コロナウイルス', dna: 'DNAの 太さ', water_molecule: `水の つぶ（${r('分子', 'ぶんし')}）` },
    text: {
      magnet: li([
        `線は ${LINES}。${JISHAKU}の 力の 向きを あらわす 線だよ。Nから 出て Sに 入る。${infoIcon('lines')}`,
        `わると、切れた ところに 新しい Nと Sが できる。Nだけの ${JISHAKU}は 作れないんだ。${infoIcon('cut')}`,
        '黄色い 矢じるしは 向きの しるし。本当に 何かが ながれて いるのでは ないよ。',
      ]),
      domains: li([
        `矢じるしは、中の 小さな ${JISHAKU}の 向き。${infoIcon('domain')}`,
        `${JISHAKU}では、みんな 同じ 向き。ふつうの ${TETSU}では、向きが ばらばら。だから ${JISHAKU}に ならない。`,
        `9回 わった ところで、${JISHAKU}と ふつうの ${TETSU}を くらべられるよ。`,
      ]),
      atoms: li([
        `玉は ${TETSU}の ${GENSHI}。1こ 1こが 小さな ${JISHAKU}だよ。${infoIcon('align')}`,
        'となりの つぶと 向きを そろえ合って いる。',
        'ゆれて いるのは、あたたかさの せい。',
      ]),
      atom: li([
        `${TETSU}の ${GENSHI}の 中には、${DENSHI}が 26こ ある。${infoIcon('atom')}`,
        `2こで 組に なった ${DENSHI}は、向きが 反対で 力を 消し合う。`,
        `光って いる 4こは、組に なる 相手が いない。この 4こが ${GENSHI}を ${JISHAKU}に する。`,
      ]),
      electron: li([
        `${DENSHI}は、1こだけでも ${JISHAKU}。この せいしつを「スピン」と いうよ。${infoIcon('spin')}`,
        `${DENSHI}は もう われない。Nと Sにも 分けられない。`,
        'スピンは「回る」と いう 意味。でも、本当に コマのように 回って いるのでは ないんだ。',
      ]),
    },
    note: {
      magnet: `線の 形は、${JISHAKU}の 計算で 決めて いるよ。`,
      domains: 'グループの 形は、わかりやすく かんたんに して いるよ。',
      atoms: `本物の ${TETSU}は、ここまで 小さく すると、あたたかさで 向きが くるくる かわって しまう。画面では 向きを とめて いるよ。`,
      atom: `${DENSHI}の わは、数を 見せる ための 絵。本物は 雲のように 広がって いるよ。`,
      electron: '玉の 大きさと 光は 絵だよ。',
    },
  },
};
export const tx = () => TEXTS[app.textMode];
