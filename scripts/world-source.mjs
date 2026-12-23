// 世界地図のもと。
// regions: id: { name: 名前, label: [地図に出す短い名前, 経度, 緯度], at: 中心点たち, dots: 小さすぎて消える島（点で描く）,
//   links: 船で行き来できるとなり（'home' は本国。片方に書けば両方向になる）,
//   native: 現地の国の強さ(1〜3), wealth: 豊かさ(1〜3), far: 遠さ(1〜3), goods: 産物,
//   people: 現地の国や人びと（空なら無人島）, known: ヨーロッパの船が初めて着いた年, note: 一言,
//   max: 中心点からこの度数まで（省略時は下の max）, clip: この範囲の中だけ [西, 東, 南, 北] }
// tradeOnly: 強大な国なので商館だけ。epidemic: ヨーロッパから来た病で人が大きく減った。shared: いくつもの国が並んで拠点を持てる。settler: 入植者が多く、のちに独立を求める
// 数値と年はおおまかな推定。境は中心点からの近さで引いたもので、史実の領域ではない
export const WORLD = {
  width: 236,
  max: 6.5,
  // 混み合う南の海とアジアを広げ、大西洋の真ん中を縮める。[端の度数, その区間の1度あたりの広さ]
  lon: { from: -128, spans: [[-100, 0.75], [-56, 1.05], [-30, 0.8], [-20, 0.5], [60, 0.8], [68, 1], [130, 1.35], [156, 0.95]] },
  lat: { from: 66, spans: [[30, 0.9], [26, 1.05], [-12, 1.3], [-40, 0.85], [-56, 0.6]] },
  homes: { spain: [-4, 40], portugal: [-8.4, 39.6], netherlands: [5.4, 52.4], england: [-1.4, 52.4], france: [2.4, 47.4] },
  regions: {
    maghreb: {
      name: '北アフリカ沿岸', label: ['北アフリカ', 1, 32.5], at: [[-7, 32.5], [-3, 34.5], [2, 35.5], [7, 35.5]], clip: [[-12, 0, 20, 35.95], [0, 11.4, 20, 37.6]], links: ['home', 'canary'],
      native: 3, wealth: 1, far: 1, goods: '金と小麦', people: 'モロッコの王たち', known: 1000,
      note: '海峡を渡ればすぐ着く。すぐ着けることは、向こうも知っている。',
    },
    azores: {
      name: 'アゾレスとマデイラ', label: ['アゾレス', -30, 35], dots: [[-28.5, 38.6], [-25.6, 37.8], [-17, 32.8]], links: ['home', 'canary', 'newfoundland'],
      native: 1, wealth: 1, far: 1, goods: 'ワインと小麦', people: '', known: 1419,
      note: '大西洋のただ中の無人島。反対する者がいない、最後の楽な土地。',
    },
    canary: {
      name: 'カナリア諸島', label: ['カナリア', -19, 25.6], dots: [[-17.5, 28.4], [-15.6, 28.1], [-14, 28.8]], links: ['home', 'senegal', 'hispaniola', 'antilles'],
      native: 1, wealth: 1, far: 1, goods: '砂糖', people: 'グアンチェの人びと', known: 1339, epidemic: true,
      note: 'ここから西へ向かう風が吹いている。どこへ着くのかは、誰も知らない。',
    },
    senegal: {
      name: 'セネガルとギニア', label: ['セネガル', -11, 13.5], at: [[-15, 14.5], [-13, 11], [-11, 7.5]], max: 3.8, links: ['goldcoast', 'brazil_ne'],
      native: 2, wealth: 1, far: 1, goods: '樹脂と金', people: 'ウォロフの国々', known: 1444,
      note: '砂漠を越えずに金の国へ着ける。隊商たちは、ひどく機嫌が悪い。',
    },
    goldcoast: {
      name: '黄金海岸', label: ['黄金海岸', 0, 9], at: [[-5.5, 6.5], [-1, 6.5], [3, 7.4], [6.5, 6]], max: 3.4, links: ['kongo', 'brazil_ne'],
      native: 3, wealth: 2, far: 2, goods: '金', people: 'アカンの国々', known: 1471,
      note: '砦がならぶ海岸。砦の地下から船に乗せられるのは、金ではなく人である。',
    },
    kongo: {
      name: 'コンゴとアンゴラ', label: ['アンゴラ', 17, -10], at: [[13.5, -5], [14.6, -10], [14.4, -14.5]], max: 3.8, links: ['cape', 'brazil_ne'],
      native: 2, wealth: 2, far: 2, goods: '象牙', people: 'コンゴ王国', known: 1482,
      note: '王は使節を喜んで迎えた。のちに、民を連れ去らないでほしいと何度も手紙を書いた。',
    },
    cape: {
      name: '喜望峰', label: ['喜望峰', 22, -31], at: [[19.5, -33], [24, -32.5]], links: ['mozambique', 'madagascar', 'brazil_s'],
      native: 1, wealth: 1, far: 2, goods: '水と野菜', people: 'コイコイの人びと', known: 1488, epidemic: true,
      note: '船乗りはここで水と野菜を積む。もとの名は「嵐の岬」。改名の効果は、天気には及ばない。',
    },
    mozambique: {
      name: 'モザンビーク', label: ['モザンビーク', 31, -14.5], at: [[37, -16.5], [34.6, -20.5], [39.5, -11.5], [38.6, -6.5], [40, -3]], max: 3.6, links: ['madagascar', 'malabar', 'hormuz'],
      native: 2, wealth: 1, far: 2, goods: '金と象牙', people: 'スワヒリの港町', known: 1498,
      note: 'インドへ渡る風を待つ港。風は半年に一度、向きを変える。',
    },
    madagascar: {
      name: 'マダガスカル', label: ['マダガスカル', 50, -26.5], at: [[46.8, -19]], links: ['mascarene', 'sumatra'],
      native: 2, wealth: 1, far: 2, goods: '米と牛', people: 'マダガスカルの王たち', known: 1500,
      note: '入植の計画は何度も立てられた。立てられた回数だけ、熱病に負けている。',
    },
    mascarene: {
      name: 'モーリシャス', label: ['モーリシャス', 67, -19.5], dots: [[57.6, -20.3], [55.6, -21.4]], links: ['malabar', 'ceylon'],
      native: 1, wealth: 1, far: 3, goods: '黒檀', people: '', known: 1507,
      note: '飛べない大きな鳥がいる。人を恐れないので、長くは続かないだろう。',
    },
    hormuz: {
      name: 'ホルムズ', label: ['ホルムズ', 57, 28.5], at: [[56.4, 27], [53, 28.6], [58, 23.4], [59.5, 26.5]], max: 3.6, links: ['malabar'],
      native: 3, wealth: 2, far: 3, goods: '絹と馬', people: 'ペルシアの王', known: 1507,
      note: '塩と砂しかない島に、世界中の商人が集まる。水は対岸から買っている。',
    },
    malabar: {
      name: 'インド西岸', label: ['インド西岸', 66.6, 14.5], at: [[74, 15.5], [72.8, 19], [72.4, 21.6], [75.4, 12.4], [76.6, 9.6]], max: 2.5, links: ['ceylon'],
      native: 3, wealth: 3, far: 3, goods: '胡椒', people: 'カリカットの王たち', known: 1498, shared: true,
      note: '胡椒が山と積まれている。贈り物に帽子と蜂蜜を持っていくと、笑われる。',
    },
    coromandel: {
      name: 'インド東岸', label: ['インド東岸', 87.4, 13.4], at: [[79.4, 12.5], [80.2, 15.4], [82.4, 17.2], [78.6, 9.8]], max: 2.5, links: ['ceylon', 'bengal', 'malacca'],
      native: 2, wealth: 2, far: 3, goods: '綿布', people: '南インドの諸侯', known: 1505, shared: true,
      note: '薄くて軽い綿布の産地。本国の毛織物職人は、この海岸の名を聞くだけで怒り出す。',
    },
    bengal: {
      name: 'ベンガル', label: ['ベンガル', 88, 24.5], at: [[88, 23.5], [86.4, 21], [91, 23.5]], max: 3.4, links: ['malacca'],
      native: 3, wealth: 3, far: 3, goods: '絹と綿布', people: 'ベンガルの太守', known: 1517, shared: true,
      note: '世界でも指折りの豊かな土地。商館の帳簿係は、そのことを本国に黙っている。',
    },
    ceylon: {
      name: 'セイロン', label: ['セイロン', 83.5, 5], at: [[80.7, 7.6]], links: ['sumatra'],
      native: 2, wealth: 2, far: 3, goods: '肉桂', people: 'シンハラの王たち', known: 1505,
      note: '肉桂の香りは、沖の船まで届くという。届くのは、たいてい売る側の話である。',
    },
    malacca: {
      name: 'マラッカ', label: ['マラッカ', 100, 7], at: [[101.6, 4.2], [103, 2.4], [100.8, 6.4]], links: ['sumatra', 'java', 'indochina', 'moluccas', 'macau'],
      native: 2, wealth: 2, far: 3, goods: '香辛料の中継ぎ', people: 'マレーの王たち', known: 1509,
      note: '「ここを押さえた者は、遠い海の都の喉に手をかけている」と商人は言う。',
    },
    sumatra: {
      name: 'スマトラ', label: ['スマトラ', 99, -3.4], at: [[96.5, 4.4], [99.5, 1.2], [102, -2], [104.5, -4.4]], max: 3.4, links: ['java'],
      native: 3, wealth: 2, far: 3, goods: '胡椒', people: 'アチェ王国', known: 1509,
      note: '胡椒の値段は王が決める。値切った商人の話は、続きが伝わっていない。',
    },
    java: {
      name: 'ジャワ', label: ['ジャワ', 110, -9.6], at: [[106.6, -6.6], [110, -7.2], [113.5, -7.8]], max: 3.4, links: ['moluccas', 'australia'],
      native: 2, wealth: 2, far: 3, goods: '胡椒と砂糖', people: 'ジャワの王たち', known: 1512,
      note: '港は良く、内陸は深い。港だけ欲しいと言って来た者が、いつも内陸まで行く。',
    },
    moluccas: {
      name: 'モルッカ諸島', label: ['モルッカ', 131, -1], at: [[127.8, 0.8], [129.3, -3.1], [126.6, -3.4]], dots: [[127.4, 0.8], [130, -4.6]], max: 3.2, links: ['philippines', 'australia'],
      native: 2, wealth: 3, far: 3, goods: '丁子とナツメグ', people: 'テルナテとティドレの王', known: 1512,
      note: '世界の丁子は、ほとんどこの小さな島々で採れる。島にとって、それは幸運ではなかった。',
    },
    philippines: {
      name: 'フィリピン', label: ['フィリピン', 122.5, 13], at: [[121, 16.2], [122.5, 11], [125, 7.8]], links: ['macau', 'taiwan', 'mexico'],
      native: 1, wealth: 2, far: 3, goods: '銀と絹の中継ぎ', people: '島々の首長たち', known: 1521,
      note: '年に一度、銀を積んだ船が大洋を渡ってくる。沈んだ年は、町じゅうが破産する。',
    },
    indochina: {
      name: 'インドシナ', label: ['インドシナ', 103, 15], at: [[100.5, 14.5], [105.5, 11.5], [107, 16.5], [105.3, 20.8]], max: 3.8, links: ['macau'],
      native: 3, wealth: 2, far: 3, goods: '沈香と米', people: 'アユタヤと安南の王', known: 1511,
      note: '王は外国の使節をまとめて迎え、互いに見張らせる。長く続いている国は、理由がある。',
    },
    macau: {
      name: '広東（マカオ）', label: ['広東', 113, 25.6], at: [[113.4, 23.2], [110.4, 22], [116.6, 24]], max: 3.4, links: ['taiwan', 'japan'],
      native: 3, wealth: 3, far: 3, goods: '絹と茶', people: '中国の朝廷', known: 1513, tradeOnly: true,
      note: '役人は、貿易を「遠い国からの貢ぎ物」と帳簿に書く。呼び方だけの問題である。',
    },
    taiwan: {
      name: '台湾', label: ['台湾', 124.5, 22.4], at: [[121, 23.7]], max: 2, clip: [[119.6, 123, 21, 26]], links: ['japan'],
      native: 1, wealth: 1, far: 3, goods: '鹿皮と砂糖', people: '島の先住の人びと', known: 1544,
      note: '大陸と日本のあいだの島。海賊の親分が、いちばん海図に詳しい。',
    },
    japan: {
      name: '日本', label: ['日本', 137, 38.5], at: [[131, 32.8], [134, 34.8], [137.5, 35.8], [140, 37.5], [141, 40], [143, 43.3]], links: [],
      native: 3, wealth: 3, far: 3, goods: '銀', people: '日本の大名たち', known: 1543, tradeOnly: true,
      closed: { from: 1639, to: 1853, except: ['netherlands'] },
      note: '銀がよく採れる。礼儀にうるさく、靴のまま座敷に上がった使節は二度と呼ばれない。',
    },
    australia: {
      name: 'オーストラリア', label: ['オーストラリア', 143, -29], at: [[150, -32.5], [146, -37], [151.5, -26.5], [140, -35.5], [147, -21]], links: [],
      native: 1, wealth: 1, far: 3, goods: '羊毛', people: 'アボリジナルの人びと', known: 1606, epidemic: true,
      note: 'あまりに遠いので、本国は囚人を送ることを思いついた。',
    },
    newfoundland: {
      name: 'ニューファンドランド', label: ['ニューファンドランド', -44, 55], at: [[-56, 48.7], [-59, 52.5]], links: ['home', 'canada', 'newengland'],
      native: 1, wealth: 1, far: 1, goods: '鱈', people: 'ベオスックの人びと', known: 1497, epidemic: true,
      note: '籠を下ろすだけで鱈が捕れるという。寒さについては、報告書の最後に小さく書いてある。',
    },
    canada: {
      name: 'カナダ', label: ['カナダ', -74, 49.5], at: [[-71, 47], [-76, 45.8], [-65, 46], [-72, 51], [-82, 47.5]], links: ['newengland', 'louisiana'],
      native: 2, wealth: 1, far: 2, goods: '毛皮', people: 'ヒューロンとイロコイの人びと', known: 1534, epidemic: true, settler: true,
      note: '冬は長く、川は凍る。それでも人が来るのは、本国でビーバーの帽子がはやっているからである。',
    },
    newengland: {
      name: 'ニューイングランド', label: ['ニューイングランド', -48.5, 47.4], at: [[-71.6, 43.4], [-69, 44.8]], links: ['hudson'],
      native: 1, wealth: 1, far: 2, goods: '木材と魚', people: 'ワンパノアグの人びと', known: 1524, epidemic: true, settler: true,
      note: '信仰の自由を求めて来た人びとは、着いた翌年から、よその信仰を追い出し始めた。',
    },
    hudson: {
      name: 'ハドソン川', label: ['ハドソン川', -60, 42.2], at: [[-74.6, 41.4]], links: ['virginia'],
      native: 1, wealth: 1, far: 2, goods: '毛皮', people: 'レナペの人びと', known: 1524, epidemic: true, settler: true,
      note: '河口の細長い島は、布と小間物と引きかえに「買った」ことになっている。',
    },
    virginia: {
      name: 'ヴァージニア', label: ['ヴァージニア', -63.5, 37], at: [[-78.3, 37.6], [-80, 34.6]], links: ['florida', 'antilles'],
      native: 2, wealth: 2, far: 2, goods: 'タバコ', people: 'ポウハタンの人びと', known: 1524, epidemic: true, settler: true,
      note: '最初の入植者は金を探して飢えた。救ったのは現地の人びとと、煙の出る草である。',
    },
    florida: {
      name: 'フロリダ', label: ['フロリダ', -71.5, 31], at: [[-81.6, 28], [-83, 30.8], [-86, 31]], links: ['cuba', 'louisiana', 'hispaniola'],
      native: 2, wealth: 1, far: 2, goods: '見張りの港', people: 'ティムクアの人びと', known: 1513, epidemic: true,
      note: '若返りの泉があるという噂がある。見つけた者がいないことは、墓の数で分かる。',
    },
    louisiana: {
      name: 'ルイジアナ', label: ['ルイジアナ', -92, 36], at: [[-91, 31], [-91, 35.5], [-90, 40.5], [-96, 31]], links: ['mexico', 'cuba'],
      native: 2, wealth: 1, far: 2, goods: '毛皮と綿花', people: 'ナチェズの人びと', known: 1541, epidemic: true,
      note: '大河がどこから来るのか、誰も知らない。知らないまま、すべて自分のものだと言い出す者が必ずいる。',
    },
    mexico: {
      name: 'メキシコ', label: ['メキシコ', -103, 22.5], at: [[-99, 19.4], [-103, 23], [-96, 17], [-107, 27.5], [-90, 19.5]], links: ['centralam', 'cuba'],
      native: 3, wealth: 3, far: 2, goods: '銀', people: 'アステカ帝国', known: 1517, epidemic: true, settler: true,
      note: '湖の上の都は、本国のどの町よりも大きかった。初めて見た者は、夢かと思ったと書いている。',
    },
    centralam: {
      name: '中央アメリカ', label: ['中央アメリカ', -96, 11.5], at: [[-90, 15], [-86, 13], [-83.6, 10], [-80, 8.6]], links: ['cuba', 'peru', 'granada'],
      native: 2, wealth: 1, far: 2, goods: '藍とカカオ', people: 'マヤの国々', known: 1502, epidemic: true, settler: true,
      note: '細い陸地の向こうに、もう一つ海がある。運河の話は、このころから出ている。',
    },
    cuba: {
      name: 'キューバ', label: ['キューバ', -81.5, 18.6], at: [[-79, 22], [-76.2, 20.6], [-82.6, 22.8]], links: ['hispaniola'],
      native: 1, wealth: 2, far: 2, goods: '砂糖とタバコ', people: 'タイノの人びと', known: 1492, epidemic: true,
      note: '新大陸の船が集まる港。海賊も、同じ理由で集まる。',
    },
    hispaniola: {
      name: 'イスパニョーラ島', label: ['イスパニョーラ', -60.5, 21.4], at: [[-71, 19]], links: ['antilles', 'granada'],
      native: 1, wealth: 3, far: 2, goods: '砂糖', people: '島のタイノの人びと', known: 1492, epidemic: true, settler: true,
      note: '島の人びとは、船が来るまで天然痘を知らなかった。',
    },
    antilles: {
      name: '小アンティル諸島', label: ['小アンティル', -53.5, 15.4], dots: [[-62, 17.4], [-61.5, 15.8], [-61, 14.4], [-60.2, 13], [-69, 12.2]], links: ['guiana', 'granada'],
      native: 1, wealth: 2, far: 2, goods: '砂糖', people: 'カリナゴの人びと', known: 1493, epidemic: true, shared: true,
      note: '島ごとに旗が違い、ときどき朝になると旗が変わっている。砂糖だけは、どの島でも同じ味がする。',
    },
    granada: {
      name: 'ヌエバ・グラナダ', label: ['ヌエバ・グラナダ', -73, 6], at: [[-74, 4.6], [-73.5, 9], [-67, 8.6], [-78.4, 0.5]], links: ['guiana', 'peru'],
      native: 2, wealth: 2, far: 2, goods: '金とエメラルド', people: 'ムイスカの国々', known: 1499, epidemic: true, settler: true,
      note: '全身に金の粉をぬる王がいるという。探しに行った者は、たいてい泥だらけで帰ってくる。',
    },
    guiana: {
      name: 'ギアナ', label: ['ギアナ', -47.5, 7.4], at: [[-58.6, 5.6], [-55.6, 4.6], [-52.8, 4]], max: 4, links: ['brazil_ne'],
      native: 1, wealth: 1, far: 2, goods: '砂糖', people: 'アラワクの人びと', known: 1498, epidemic: true, shared: true,
      note: '海岸は泥、奥は密林。地図の空白がいちばん長く残った場所の一つ。',
    },
    brazil_ne: {
      name: 'ブラジル北東部', label: ['ブラジル北東', -39, -8], at: [[-37, -8.5], [-40, -5], [-40, -13], [-44.5, -4.5]], links: ['brazil_s'],
      native: 1, wealth: 3, far: 2, goods: '砂糖', people: 'トゥピの人びと', known: 1500, epidemic: true, settler: true,
      note: '赤い染料の木から国の名が付いた。木を切り終えると、砂糖の畑が始まった。',
    },
    brazil_s: {
      name: 'ブラジル南部', label: ['ブラジル南部', -46, -21.5], at: [[-43, -21], [-47.5, -22.8], [-44, -18], [-51, -26.5]], links: ['laplata'],
      native: 2, wealth: 2, far: 2, goods: '金', people: 'グアラニーの人びと', known: 1502, epidemic: true, settler: true,
      note: '奥地で金が見つかるまで、誰もここを急いで欲しがらなかった。',
    },
    peru: {
      name: 'ペルー', label: ['ペルー', -76, -11], at: [[-76, -11], [-72.5, -14.5], [-79, -6.5], [-67, -18]], links: ['chile'],
      native: 3, wealth: 3, far: 3, goods: '銀', people: 'インカ帝国', known: 1526, epidemic: true, settler: true,
      note: '山一つが銀でできている。山に入った人の数は記録があり、出てきた人の数は記録がない。',
    },
    chile: {
      name: 'チリ', label: ['チリ', -78, -35], at: [[-71, -33], [-72.6, -38], [-70.4, -28.5], [-73, -43]], links: ['laplata'],
      native: 3, wealth: 1, far: 3, goods: '小麦', people: 'マプチェの人びと', known: 1536, epidemic: true, settler: true,
      note: '南の人びとは、どの帝国にも征服されたことがない。兵舎では、いちばん嫌がられる赴任先である。',
    },
    laplata: {
      name: 'ラプラタ', label: ['ラプラタ', -58, -36], at: [[-60, -33.5], [-60, -37.5], [-63, -29.5], [-57.5, -26.5], [-56, -32]], links: [],
      native: 2, wealth: 1, far: 3, goods: '牛の皮', people: 'ケランディの人びと', known: 1516, epidemic: true, settler: true,
      note: '「銀の川」と名付けたが、銀は出なかった。名前だけが残り、牛が増えた。',
    },
  },
};
