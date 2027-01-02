// Labels and short texts of the page: `detail` and `easy` versions with the same keys.
import { COMPARE_TEXT, THING_NAMES } from '../common/things.js';
import { app } from './state.js';
import { ATOM } from './steps.js';

const infoIcon = (key) => `<button type="button" class="info" data-info="${key}" aria-label="解説"></button>`;
const li = (items) => items.map((s) => `<li>${s}</li>`).join('');
const r = (kanji, kana) => `<ruby>${kanji}<rt>${kana}</rt></ruby>`;
const JISHAKU = r('磁石', 'じしゃく');
const GENSHI = r('原子', 'げんし');
const DENSHI = r('電子', 'でんし');
const TETSU = r('鉄', 'てつ');
const HAGANE = r('鋼', 'はがね');
const JIKU = r('磁区', 'じく');
const LINES = r('磁力線', 'じりょくせん');

const TEXTS = {
  detail: {
    title: '磁石を割っていくと：どこまで磁石のままか',
    lead: `長さ 4 cm の棒磁石を、半分に割り、さらに縦に 4 本に割って、1 本を拡大する。これをくり返すと、N 極と S 極はどうなるか。最後に残る、いちばん小さい磁石は何か。${infoIcon('cut')}`,
    topicsTitle: 'くわしい説明',
    close: '閉じる',
    hint: 'ドラッグで回転・ホイールまたはピンチで拡大',
    cut: (n) => (n < ATOM ? '割って拡大' : n === ATOM ? '電子 1 個に近づく' : 'これ以上は割れない'),
    auto: (on) => (on ? '止める' : '続けて割る'),
    back: '1 つ戻る',
    pause: (p) => (p ? '再開' : '一時停止'),
    stages: { magnet: '棒磁石', domains: '磁区', atoms: '原子の並び', atom: '原子 1 個', electron: '電子のスピン' },
    ironLead: `鉄は磁石につくのに、鉄どうしはくっつかない。中の小さな磁石の向きを見ると、理由が分かる。${infoIcon('domain')}`,
    views: { cut: '磁石を割る', iron: '鉄と磁石の違い（磁区）' },
    iron: { iron: 'ふつうの鉄', magnet: '磁石', border: '磁区の境目', near: '磁石を近づける', away: '磁石を離す' },
    next: '次へ',
    again: '最初から',
    ironLbl: (k) => `${{ magnet: '磁石', soft: '軟鉄', steel: '鋼' }[k]}の小片の長さ`,
    ironSize: '約 0.2 mm',
    borderLbl: '磁区の境目の厚さ',
    borderSize: '数十 nm',
    borderNote: '原子 100 個以上が並ぶ厚さ',
    aligned: (p) => `向きのそろい方 ${p} %`,
    metalLbl: '鉄の種類',
    metals: { steel: '鋼（はがね）', soft: '軟鉄' },
    colours: '矢印と色：その場所の磁石の向き',
    ironText: {
      iron: li([
        `ふつうの鉄の中も、小さな磁石で埋まっている。同じ色の範囲では、原子の磁石が同じ向きにそろっている。この範囲を<b>磁区</b>（じく）という。${infoIcon('domain')}`,
        '隣り合う磁区は、おもに反対向き。打ち消し合うので、外に磁力線がほとんど出ない。',
        '太い区切りは、鉄をつくる結晶の粒の境目。粒ごとに、そろいやすい向きが違う。',
        '鋼は炭素を含むかたい鉄で、針やカッターの刃に使う。軟鉄は不純物が少なく、やわらかい鉄。一度も磁石に近づけていなければ、どちらも磁石ではない。',
      ]),
      magnet: li([
        '磁石では、全体の向きがほぼそろっている。力が足し合わされ、端に N 極と S 極が現れる。',
        '鉄と磁石の違いは、小さな磁石があるかどうかではなく、向きがそろったままでいられるかどうか。',
        `永久磁石には、一度そろうと向きが戻りにくい材料を使う。${infoIcon('domain')}`,
      ]),
      border: li([
        '球は鉄の原子。左右は向きが反対の磁区で、間では原子の向きが少しずつ回っていく。この境目を磁壁という。',
        '境目が動いても、原子は動かない。原子の磁石が順に向きを変え、片方の磁区が広がる。',
        `隣どうしの原子が向きをそろえ合うため、急には逆向きにならず、なだらかに変わる。${infoIcon('align')}`,
      ]),
      near: li([
        '磁石を近づけると、磁石の向きに近い磁区が広がり、残りの向きも回ってそろう。鉄は磁石になり、引きつけられてくっつく。',
        '鋼でも軟鉄でも、くっつく。違いは離した後に出る。',
        '磁石の N 極に近い端が S 極になる。磁石の S 極を近づければ逆になり、どちらの極でもくっつく。',
      ]),
      // after the magnet has left
      soft: li([
        '軟鉄は磁区の境目が動きやすく、ほぼ元に戻る。磁石ではなくなる。',
        'この性質は、電気を切ると力が消える電磁石の芯に使う。',
      ]),
      steel: li([
        '鋼では、中の細かい粒やひずみに磁区の境目が引っかかり、向きの一部がそろったまま残る。鋼そのものが磁石になる。',
        '磁石でこすった針が方位磁針になるのは、そのため。',
        `永久磁石には、鋼よりさらに戻りにくい材料を使う。${infoIcon('domain')}`,
        '「軟鉄」に切り替えると、離した後の違いが見える。',
      ]),
    },
    ironNote: Object.fromEntries(['iron', 'magnet', 'border', 'near', 'away'].map((k) => [k, k === 'border' ? '境目の厚さは縮めて表示。実際には、この 10 倍以上の数の原子をかけて回る。' : `磁区の形は、鉄でよく見られる縞模様をもとにした模式図。実際の形と大きさ（多くは 0.01〜0.1 mm）は試料で変わる。${k === 'near' || k === 'away' ? '近づける磁石の大きさは縮めて表示。' : ''}${k === 'away' ? '鋼に残る割合は例で、鋼の種類・形・磁石の強さで変わる。' : ''}`])),
    looksLbl: '電子の表し方',
    looks: { rings: '輪（数を見る）', clouds: '雲（本当の広がり）', seats: '軌道の形（s・p・d）' },
    lookCount: {
      clouds: '<span class="key lone"></span>相手のいない 4 個（3d）<br /><span class="key pair"></span>打ち消し合う 22 個',
      seats: '内側から 3 番目の殻（M 殻）・電子 14 個<br /><span class="key lone"></span>相手のいない 4 個　<span class="key pair"></span>対になった 10 個',
    },
    linesLbl: '磁力線',
    compassLbl: '方位磁針を並べる',
    glassLbl: '磁石の中を透かす',
    sizeLbl: (n) => (n < ATOM ? '磁石の長さ' : n === ATOM ? '鉄の原子の直径' : '電子の大きさ'),
    noSize: '見つかっていない',
    noSizeNote: 'あるとしても 10<sup>−18</sup> m より小さい。<br />大きさがない可能性もある',
    cuts: (n) => `割った回数 ${n} 回`,
    leftOver: (n) => (n < ATOM ? `あと ${ATOM - n} 回で原子 1 個` : n === ATOM ? '原子 1 個に到達' : '最小の磁石に到達'),
    count: (n, atoms) => (n < ATOM ? `鉄の原子 約 ${atoms} 個` : n === ATOM ? '電子 26 個<br />打ち消し合う 22 個・残る 4 個' : '電子 1 個'),
    phase: { half: '① 半分に割る：切り口に新しい N 極と S 極', quarter: '② 縦に 4 本に割る：どれも N 極と S 極を持つ', zoom: '③ 1 本を 2 倍に拡大' },
    compareLbl: COMPARE_TEXT.detail,
    own: (n, size) => `${n < ATOM ? '磁石' : '鉄の原子'} ${size}`,
    things: THING_NAMES.detail,
    text: {
      whole: li([
        `磁力線は N 極から出て S 極に入り、磁石の中を通って一周する。矢印の動きは向きを示す演出で、何かが流れているわけではない。${infoIcon('lines')}`,
        '真ん中で割ると、N 極だけの磁石と S 極だけの磁石に分かれるか。割って確かめる。',
        '1 回の操作で、①長さを半分に割り、②断面を縦横 2 つずつの 4 本に割り、③そのうち 1 本を 2 倍に拡大する。元の 8 分の 1 で、形は元と同じ。',
      ]),
      magnet: li([
        `磁力線は N 極から出て S 極に入り、磁石の中を通って一周する。矢印の動きは向きを示す演出で、何かが流れているわけではない。${infoIcon('lines')}`,
        `割ると、切り口に新しい N 極と S 極が現れる。N 極だけの磁石は作れない。${infoIcon('cut')}`,
        '1 回の操作で、①長さを半分に割り、②断面を縦横 2 つずつの 4 本に割り、③そのうち 1 本を 2 倍に拡大する。元の 8 分の 1 で、形は元と同じ。',
      ]),
      domains: li([
        `矢印 1 本は、その場所にある非常に多くの原子の磁石をまとめた向き。同じ向きにそろった範囲を<b>磁区</b>（じく）という。${infoIcon('domain')}`,
        'この磁石では、どこも同じ向き。割って小さくしても、向きは変わらない。',
        '暗い線は、鉄をつくる結晶の粒の境目。割っていくと、1 つの粒の中だけになる。',
      ]),
      atoms: li([
        `球は鉄の原子、矢印は原子 1 個の磁石の向き。1 個 1 個が小さな磁石になっている。${infoIcon('align')}`,
        '隣どうしの原子は、向きをそろえる強い力（交換相互作用）を及ぼし合う。',
        '矢印の揺れは熱による。室温の鉄では、そろい方は最大の約 98 %。',
      ]),
      atom: li([
        `鉄の原子には電子が 26 個ある。上向きと下向きの対になった 22 個は、磁石の働きを打ち消し合う。${infoIcon('atom')}`,
        '光っている 4 個は相手がいない。同じ向きにそろい、原子 1 個を磁石にする。',
        '電子の輪は数を示す模式図。実際の電子は雲のように広がる。「雲」に切り替えると見える。',
      ]),
      clouds: li([
        `電子は決まった場所にいない。点が濃い所ほど、電子が見つかりやすい。${infoIcon('orbital')}`,
        '相手のいない 4 個は、片側に集まらず、どれも原子核を囲んで広がる。4 個の雲は重なり合う。',
        '色は 4 個を見分けるため。薄い雲は、対になって打ち消し合う 22 個。',
      ]),
      seats: li([
        `電子の軌道には、球形の s、8 の字形の p、四つ葉形などの d がある。軌道の数は 1・3・5。${infoIcon('orbital')}`,
        '1 つの軌道には、逆向きの 2 個まで入る。s と p の軌道は、すべて対で埋まる。',
        'd の 5 つの軌道には 6 個が入る。1 組だけが対になり、残る 4 個は同じ向きで 1 つずつ軌道に入る。これが磁石のもと。',
      ]),
      electron: li([
        `電子は 1 個だけで磁石の働きを持つ。その源がスピン。${infoIcon('spin')}`,
        '電子はこれ以上分けられない粒子で、N と S にも分けられない。',
        'スピンという名前でも、球が自転しているわけではない。電子が生まれつき持つ、質量や電荷と同じ種類の性質。',
      ]),
    },
    note: {
      magnet: '磁力線は、一様に磁化した棒磁石の式で計算。割れ目が開く間も計算し直す。',
      domains: '全体が完全にそろった、理想的な磁石として表示。粒の形は模式図。',
      atoms: 'およそ 10 nm より小さい鉄の粒は、実際には熱で全体の向きが変わり続け、磁石の向きを保てない。画面では向きを固定。',
      atom: '4 個は、ばらばらに離れた鉄の原子での数。鉄の固体では電子の一部が原子の間を動き回り、原子 1 個あたり電子約 2.2 個分の磁石になる。',
      clouds: '離れた原子 1 個での雲。大きさは簡単な式による目安で、外側の雲は、固体の鉄での原子の大きさ 0.25 nm をはみ出す。5 つの d の軌道のうち、どれが対になるかは決まっておらず、図は一例。',
      seats: '形を見比べるため、軌道をばらして同じ大きさで表示。実際は、すべて同じ原子核のまわりに重なる。どの d の軌道が対になるかは一例。',
      electron: '球の大きさと光は絵。磁力線は、大きさのない磁石の式で計算。',
    },
  },
  easy: {
    title: `${JISHAKU}を どんどん わると どうなる？`,
    lead: `4 cm の ${JISHAKU}を、半分に わって、たてに 4本に わる。その 1本を 大きく 見る。これを くり返すと、Nと Sは どう なるかな？ いちばん 小さい ${JISHAKU}は 何かな？${infoIcon('cut')}`,
    topicsTitle: 'もっと 知りたい',
    close: 'とじる',
    hint: 'ゆびや マウスで 回せるよ',
    cut: (n) => (n < ATOM ? 'わって 大きく 見る' : n === ATOM ? `${DENSHI} 1こに 近づく` : 'もう われない'),
    auto: (on) => (on ? 'とめる' : 'どんどん わる'),
    back: '1つ もどる',
    pause: (p) => (p ? 'うごかす' : 'とめて 見る'),
    stages: { magnet: `ぼう${JISHAKU}`, domains: JIKU, atoms: `${GENSHI}の ならび`, atom: `${GENSHI} 1こ`, electron: `${DENSHI}の スピン` },
    ironLead: `${TETSU}は ${JISHAKU}に つくのに、${TETSU}と ${TETSU}は くっつかない。どうしてかな？ 中を 大きく して 見て みよう。${infoIcon('domain')}`,
    views: { cut: `${JISHAKU}を わる`, iron: `${TETSU}と ${JISHAKU}の ちがい` },
    iron: { iron: `ふつうの ${TETSU}`, magnet: JISHAKU, border: `${JIKU}の さかいめ`, near: `${JISHAKU}を 近づける`, away: `${JISHAKU}を はなす` },
    next: 'つぎへ',
    again: 'はじめから',
    ironLbl: (k) => `${{ magnet: JISHAKU, soft: `やわらかい ${TETSU}`, steel: HAGANE }[k]}の かけらの 長さ`,
    ironSize: 'やく0.2 mm',
    borderLbl: 'さかいめを 大きく 見た ところ',
    borderSize: 'とても うすい',
    borderNote: `${GENSHI}が 100こより 多く ならぶ くらい`,
    aligned: (p) => `向きの そろい方 ${p}%`,
    metalLbl: `${TETSU}の しゅるい`,
    metals: { soft: `やわらかい ${TETSU}`, steel: HAGANE },
    colours: `矢じるしと 色：小さな ${JISHAKU}の 向き`,
    ironText: {
      iron: li([
        `ふつうの ${TETSU}の 中にも、小さな ${JISHAKU}が いっぱい。向きが そろって いる ところを「${JIKU}」と いうよ。同じ 色が 1つの ${JIKU}。${infoIcon('domain')}`,
        `となりの ${JIKU}とは 向きが ちがう。力を 消し合うから、${TETSU}は ${JISHAKU}に ならない。`,
        `${HAGANE}は、はりや カッターに 使う かたい ${TETSU}。やわらかい ${TETSU}も えらべるよ。`,
      ]),
      magnet: li([
        `${JISHAKU}は、中の 小さな ${JISHAKU}の 向きが みんな 同じ。力が 合わさって 強く なる。`,
        `ふつうの ${TETSU}との ちがいは、向きが そろって いるか どうか。`,
      ]),
      border: li([
        `玉は ${TETSU}の ${GENSHI}。左と 右で 向きが 反対。あいだは 少しずつ 回って いるよ。`,
        `さかいめが 動いても、玉は 動かない。向きだけが 順番に かわるんだ。`,
      ]),
      near: li([
        `${JISHAKU}を 近づけると、中の 向きが そろって、${TETSU}も ${JISHAKU}に なる。だから くっつく！`,
        `やわらかい ${TETSU}でも、${HAGANE}でも くっつくよ。`,
      ]),
      soft: li([
        `やわらかい ${TETSU}は、${JISHAKU}を はなすと、向きが ばらばらに もどる。もう ${JISHAKU}では ない。`,
      ]),
      steel: li([
        `${HAGANE}は、${JISHAKU}を はなしても、向きが のこる。${JISHAKU}に なった！`,
        `やわらかい ${TETSU}だと どうなるかな？ 「やわらかい ${TETSU}」を おして みよう。`,
      ]),
    },
    ironNote: Object.fromEntries(['iron', 'magnet', 'border', 'near', 'away'].map((k) => [k, k === 'border' ? `本物の さかいめでは、もっと たくさんの ${GENSHI}が ならんで、ゆっくり 回って いるよ。` : `${JIKU}の 形は、本物を もとに した 絵。本物は、${TETSU}に よって 形も 大きさも ちがうよ。`])),
    looksLbl: `${DENSHI}の 見せ方`,
    looks: { rings: 'わ（数を 見る）', clouds: '雲（本当の 広がり）', seats: '雲の 形' },
    lookCount: {
      clouds: `<span class="key lone"></span>相手の いない 4こ<br /><span class="key pair"></span>組に なった 22こ`,
      seats: `<span class="key lone"></span>相手の いない 4こ<br /><span class="key pair"></span>組に なった 10こ`,
    },
    linesLbl: LINES,
    compassLbl: `${r('方位磁針', 'ほういじしん')}を ならべる`,
    glassLbl: `${JISHAKU}の 中を 見る`,
    sizeLbl: (n) => (n < ATOM ? `${JISHAKU}の 長さ` : n === ATOM ? `${TETSU}の ${GENSHI}の 大きさ` : `${DENSHI}の 大きさ`),
    noSize: '見つからない',
    noSizeNote: '大きさが ないかも しれない',
    cuts: (n) => `わった 回数 ${n}回`,
    leftOver: (n) => (n < ATOM ? `あと ${ATOM - n}回で ${GENSHI} 1こ` : n === ATOM ? `${GENSHI} 1こに なった！` : `いちばん 小さい ${JISHAKU}！`),
    count: (n, atoms) => (n < ATOM ? `${TETSU}の ${GENSHI} やく ${atoms}こ` : n === ATOM ? `${DENSHI} 26こ<br />光って いるのは 4こ` : `${DENSHI} 1こ`),
    phase: { half: '① 半分に わる：新しい Nと Sが できた！', quarter: `② たてに 4本に わる：どれも ${JISHAKU}だよ`, zoom: '③ 1本を 2ばいに 大きく 見る' },
    compareLbl: COMPARE_TEXT.easy,
    own: (n, size) => `${n < ATOM ? JISHAKU : `${TETSU}の ${GENSHI}`} ${size}`,
    things: THING_NAMES.easy,
    text: {
      whole: li([
        `線は ${LINES}。${JISHAKU}の 力の 向きを あらわす 線だよ。Nから 出て Sに 入る。${infoIcon('lines')}`,
        `まん中で わると、Nだけの ${JISHAKU}と、Sだけの ${JISHAKU}に なるかな？ わって たしかめよう。`,
        '黄色い 矢じるしは 向きの しるし。本当に 何かが ながれて いるのでは ないよ。',
      ]),
      magnet: li([
        `線は ${LINES}。${JISHAKU}の 力の 向きを あらわす 線だよ。Nから 出て Sに 入る。${infoIcon('lines')}`,
        `わると、切れた ところに 新しい Nと Sが できる。Nだけの ${JISHAKU}は 作れないんだ。${infoIcon('cut')}`,
        '黄色い 矢じるしは 向きの しるし。本当に 何かが ながれて いるのでは ないよ。',
      ]),
      domains: li([
        `矢じるしは、中の 小さな ${JISHAKU}の 向き。向きが そろって いる ところを「${JIKU}」と いうよ。${infoIcon('domain')}`,
        `${JISHAKU}は、どこも 同じ 向き。わっても 向きは かわらないね。`,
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
      clouds: li([
        `${DENSHI}は、1つの 場所に じっと して いない。点が たくさん ある ところほど、見つかりやすいよ。${infoIcon('orbital')}`,
        `色の ついた 雲が、相手の いない 4こ。かたよらずに、まん中を かこんで 広がって いるね。`,
        `うすい 雲は、組に なって 力を 消し合う ${DENSHI}。`,
      ]),
      seats: li([
        `${DENSHI}の 雲には、いろいろな 形が ある。丸い 形、8の字の 形、四つ葉の 形など。${infoIcon('orbital')}`,
        '1つの 雲には、反対向きの 2こまで 入れる。',
        `いちばん 下の だんは、雲が 5つで ${DENSHI}が 6こ。4こは 1こずつ べつの 雲に 入って、みんな 同じ 向き。だから ${JISHAKU}に なる！`,
      ]),
      electron: li([
        `${DENSHI}は、1こだけでも ${JISHAKU}。この せいしつを「スピン」と いうよ。${infoIcon('spin')}`,
        `${DENSHI}は もう われない。Nと Sにも 分けられない。`,
        'スピンは「回る」と いう 意味。でも、本当に コマのように 回って いるのでは ないんだ。',
      ]),
    },
    note: {
      magnet: `線の 形は、${JISHAKU}の 計算で 決めて いるよ。`,
      domains: `矢じるし 1本は、とても たくさんの ${GENSHI}の 向きを まとめた もの。`,
      atoms: `本物の ${TETSU}は、ここまで 小さく すると、あたたかさで 向きが くるくる かわって しまう。画面では 向きを とめて いるよ。`,
      atom: `${DENSHI}の わは、数を 見せる ための 絵。本物は 雲のように 広がって いるよ。`,
      clouds: '雲の 大きさは だいたい。色は、4こを 見分ける ために つけたよ。',
      seats: `くらべやすいように、ばらばらに ならべた 絵。本物は、ぜんぶ 同じ ところに 重なって いるよ。`,
      electron: '玉の 大きさと 光は 絵だよ。',
    },
  },
};
export const tx = () => TEXTS[app.textMode];
