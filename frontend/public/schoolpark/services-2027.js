/* ───── SchoolPark の事業とサービス（2027） ─────

   全12章の決定（第3〜8章）：SchoolPark の3事業（SCHOOL・PARK・SOCIETY）＋独立2ブランド
   （Camellia・Heartoo）＝全5事業。3事業のサービスは 4＋5＋11＝20。
   Emu for SchoolPark は第6事業ではなく、SchoolPark のオンライン版・現実活動への接続環境。

   ここに置くのは、採用された名前・役割・コピーと、Emu から今どこまで使えるか（提供状況）。
   価格・料金帯は暫定なので置かない（SchoolPark Pricing Master で一元管理）。
   提供状況は「コードにある」ではなく「いま実際に使える」で書く。

     available … Emu の中で、いま使える
     partial   … 一部を Emu の中で使える（現実の活動・本格提供は準備中）
     preparing … 準備中（条件が整ってから提供）
     research  … 研究（2027年は提供しない）

   entries は、Emu の既存の画面への入口（キーは schoolpark/services-page.js が解釈する）。
   新しい画面を作らずに、今ある画面へつなぐ。 */
(function (root) {

  const STATE = {
    available: { label: 'Emu で使える', tone: 'ok' },
    partial:   { label: '一部を Emu で', tone: 'part' },
    preparing: { label: '準備中', tone: 'prep' },
    research:  { label: '研究', tone: 'lab' },
    independent: { label: '独立ブランド', tone: 'own' }
  };

  /* 2027 の新しい画面（SchoolPark の事業とサービス・ホームの3事業の入口）を本番に出すかどうか。
     創業者の承認後に approved を true にする。承認前は Preview（…-git-…）と ?sp2027=1 だけで出す。 */
  const RELEASE = { approved: false };
  function enabled(opts) {
    const o = opts || {};
    let loc = null;
    try { loc = (typeof location !== 'undefined') ? location : null; } catch (e) {}
    const search = o.search != null ? String(o.search) : (loc ? String(loc.search || '') : '');
    const host = o.host != null ? String(o.host) : (loc ? String(loc.hostname || '') : '');
    const m = /[?&]sp2027=(0|1)\b/.exec(search);
    if (m) {
      try { if (o.search == null) sessionStorage.setItem('sp2027', m[1]); } catch (e) {}
      return m[1] === '1';
    }
    if (o.search == null) {
      try {
        const v = sessionStorage.getItem('sp2027');
        if (v === '1') return true;
        if (v === '0') return false;
      } catch (e) {}
    }
    if (o.approved != null ? o.approved : RELEASE.approved) return true;
    /* Vercel の Preview（ブランチの …-git-… と、各デプロイの …-school-park.vercel.app）。本番のドメインは当たらない */
    return /-git-/.test(host) || /-school-park\.vercel\.app$/.test(host);
  }

  /* SchoolPark Method（4サービス共通の探究手法。5番目のサービスとしては数えない）。順序は強制しない */
  const METHOD = [
    { id: 'wonder', en: 'WONDER', ja: '好奇心' },
    { id: 'question', en: 'QUESTION', ja: '問い' },
    { id: 'explore', en: 'EXPLORE', ja: '調査' },
    { id: 'imagine', en: 'IMAGINE', ja: '構想' },
    { id: 'try', en: 'TRY', ja: '実践' },
    { id: 'verify', en: 'VERIFY', ja: '検証' },
    { id: 'reflect', en: 'REFLECT', ja: '振り返り' },
    { id: 'share', en: 'SHARE', ja: '共有' },
    { id: 'evolve', en: 'EVOLVE', ja: '発展' }
  ];

  /* WIL の7段階（柔軟に使う。工程を強制しない） */
  const WIL_STAGES = ['DISCOVER', 'SIMULATE', 'EXPERIENCE', 'PRACTICE', 'REFLECT', 'PORTFOLIO', 'EVOLVE'];

  /* 活動のかたち（現実・オンライン・ハイブリッド）。Emu 未登録でも現実の活動からは排除しない */
  const ACTIVITY_MODES = [
    { id: 'online', label: 'オンライン' },
    { id: 'offline', label: '現実' },
    { id: 'hybrid', label: 'ハイブリッド' }
  ];

  /* Passport の10分類（第6章）。どこに記録があるか（page＝パスポートのページ番号）と、いまの提供状況。
     単一のスコアにしない。外部証明は条件付き。個人情報を無条件でチェーンに書かない。 */
  const PASSPORT_10 = [
    { id: 'identity', en: 'Identity', ja: '本人・ID', state: 'available', page: 1 },
    { id: 'experience', en: 'Experience', ja: '経験（完走したクエスト）', state: 'available', page: 2 },
    { id: 'knowledge', en: 'Knowledge & Wisdom', ja: '知識と知恵', state: 'available', page: 2 },
    { id: 'skills', en: 'Skills', ja: 'スキル', state: 'preparing', page: 0 },
    { id: 'achievements', en: 'Achievements', ja: '達成（完走の証明書）', state: 'available', page: 2 },
    { id: 'credentials', en: 'Credentials', ja: '資格・外部の証明', state: 'preparing', page: 0 },
    { id: 'contribution', en: 'Contribution', ja: '貢献（渡した価値）', state: 'available', page: 3 },
    { id: 'portfolio', en: 'Portfolio', ja: 'ポートフォリオ', state: 'preparing', page: 0 },
    { id: 'endorsements', en: 'Endorsements', ja: '推薦', state: 'preparing', page: 0 },
    { id: 'rights', en: 'Rights', ja: '権利（パス・チケットなど）', state: 'partial', page: 0 }
  ];

  /* 冷蔵庫くんの専門AI（10種。第6章・Q7-12）。段階提供。いまは「聞く・頼む」の中で応える。
     重要な操作は人が承認する。 */
  const AI_AGENTS = [
    { id: 'research', name: 'Research Agent', ja: '調べる' },
    { id: 'learning', name: 'Learning Agent', ja: '学ぶ' },
    { id: 'work', name: 'Work Agent', ja: '働く' },
    { id: 'creative', name: 'Creative Agent', ja: 'つくる' },
    { id: 'business', name: 'Business Agent', ja: '事業' },
    { id: 'developer', name: 'Developer Agent', ja: '開発' },
    { id: 'city', name: 'City Agent', ja: 'City' },
    { id: 'society', name: 'Society Agent', ja: '社会' },
    { id: 'personal', name: 'Personal Agent', ja: 'わたし' },
    { id: 'orchestrator', name: 'Orchestrator Agent', ja: 'まとめ役' }
  ];

  const BUSINESSES = [
    {
      id: 'school', name: 'SCHOOL', ja: '探究・実践事業', guild: 'school',
      copy: '自分で考え、自分で生きる力を。',
      about: '学校と社会をつなぐ探究・実践の事業。',
      services: [
        { id: 'bridge', name: 'SchoolPark Bridge', role: '学校・企業・専門家・地域の探究連携の窓口',
          state: 'preparing', entries: [],
          note: 'ヒアリングから継続連携まで。相談は公式サイトの窓口から。' },
        { id: 'quest', name: 'SchoolPark Quest', role: '独自の探究プログラム（8領域）',
          state: 'partial', entries: ['questBoard', 'guildHall'],
          note: 'オンラインのクエストは Emu で受けられる。学校・親子・フィールドのプログラムは準備中。' },
        { id: 'wil', name: 'SchoolPark WIL', role: '仕事・職業・社会実践（Work-Integrated Learning）',
          state: 'partial', entries: ['questBoard', 'knowledgeLab'],
          note: '無料の職業シミュレーションは Emu が中心。報酬付きの案件は、契約・安全・法務の条件が整ってから。必要な金銭報酬を EMUER で代わりにしない。' },
        { id: 'craft', name: 'SchoolPark Craft', role: '教材・教具・探究体験商品（11シリーズ）',
          state: 'preparing', entries: ['city'],
          note: '販売は City から段階的に。無料のデジタル教材とは区別する。' }
      ],
      extras: [
        { id: 'method', name: 'SchoolPark Method', role: '4サービス共通の探究手法（9段階）',
          state: 'available', entries: ['knowledgeLab', 'knowledgeText'],
          note: '順序は強制しない。好奇心・問い・失敗・改善・成長を大事にし、順位だけで評価しない。' }
      ]
    },
    {
      id: 'park', name: 'PARK', ja: '遊び・交流事業', guild: 'park',
      copy: '世界を、もっと遊べる場所に。',
      about: '人が生きることを自由に楽しめる社会環境。学び・仕事・収益・交流を遊びの必須目的にしない。',
      services: [
        { id: 'journey', name: 'Journey', copy: '世界は、まだ知らないことでいっぱいだ。', role: '冒険・探索',
          state: 'partial', entries: ['city', 'calendar', 'district'],
          note: 'City の中の冒険は Emu で。現実の宝探し・謎解きは準備中。' },
        { id: 'lounge', name: 'Lounge', copy: '気軽に集まれる、もう一つの居場所。', role: '交流・居場所',
          state: 'partial', entries: ['calendar', 'guildHall'],
          note: '集まりはカレンダーから参加できる。交流や連絡先の交換は強制しない。' },
        { id: 'moments', name: 'Moments', copy: '好きなものに、夢中になろう。', role: 'イベント・夢中',
          state: 'partial', entries: ['calendar', 'city'],
          note: 'お知らせ・City の催しはカレンダーに。チケットは City から段階的に。' },
        { id: 'studio', name: 'Studio', copy: '想像から、新しい遊びへ。', role: 'ゲーム・創作',
          state: 'partial', entries: ['city'],
          note: 'City の屋台ゲームなどを Emu で遊べる。Pay to Win・賭博性・過度な課金は避ける。' },
        { id: 'space', name: 'Space', copy: '自由に過ごせる、もう一つの場所。', role: '施設・居場所（5種類）',
          state: 'preparing', entries: [],
          note: 'Partner Base（既存の施設との連携）から。SchoolPark Base は条件付き。' }
      ],
      extras: [
        { id: 'festival', name: 'SchoolPark Festival', role: '全事業を横断するイベント',
          state: 'preparing', entries: [],
          note: '会場・安全・運営・資金の条件が整ってから開催。' }
      ]
    },
    {
      id: 'society', name: 'SOCIETY', ja: '次世代デジタル信用社会循環事業', guild: 'society',
      copy: '新しい社会を、ここから。',
      about: '信用・経済・権利・AI・共同事業など、新しい社会の仕組みを研究・開発・提供する。Web3 に限らない。',
      services: [
        { id: 'emuer', name: 'EMUER', copy: '挑戦と貢献が、新しい機会になる。', role: '独自経済圏',
          state: 'available', entries: ['wallet'],
          note: '換金・値上がり・利益の保証はない。人の価値を残高で評価しない。' },
        { id: 'passport', name: 'SchoolPark Passport', copy: '経験が、あなたの可能性を広げる。', role: '本人・経験・信用・証明',
          state: 'available', entries: ['passport'],
          note: '公開する範囲は自分で選ぶ。ひとつのスコアで人を評価しない。' },
        { id: 'wallet', name: 'SchoolPark Wallet', copy: 'あなたの価値を、あなたの手に。', role: '資産・権利・製品の管理',
          state: 'preparing', entries: ['wallet'],
          note: '独立したサービスとして準備中。それまでは Emu の EMUER 欄で管理する（今の機能は消さない）。' },
        { id: 'dao', name: 'SchoolPark DAO', copy: '社会を、一緒につくる。', role: '提案・投票・共同活動',
          state: 'available', entries: ['guildHall'],
          note: 'ギルドで議題を出し、一人一票で決める。最終の経営判断は創業者。' },
        { id: 'pay', name: 'SchoolPark Pay', copy: '価値が、もっと自然につながる。', role: '共通決済（Wallet の中の決済基盤）',
          state: 'preparing', entries: [],
          note: '技術・契約・法務・安全の条件が整ってから。' },
        { id: 'partner', name: 'SchoolPark Partner', copy: '事業から、新しい社会へ。', role: '事業者の基盤（パソコン専用）',
          state: 'preparing', entries: [],
          note: '招待・個別登録・審査で始める。Emu の中には管理機能を詰め込まない。' },
        { id: 'finance', name: 'SchoolPark Finance', copy: '経済の、その先を考える。', role: '次世代金融の研究',
          state: 'research', entries: [],
          note: '2027年は研究のみ。提供中とはしない。' },
        { id: 'reizo', name: '冷蔵庫くん', copy: '一緒に考え、一緒に進む。', role: 'CHES の中心 AI',
          state: 'available', entries: ['reizoAsk', 'reizoRequest'],
          note: '「聞く」と「頼む」。専門AIは段階的に。重要な操作は人が承認する。' },
        { id: 'ai-market', name: 'SchoolPark AI Market', copy: 'AIと人が、新しい価値をつくる。', role: 'AI 経済・専門AIの連携',
          state: 'preparing', entries: ['reizoRequest'],
          note: '入口は冷蔵庫くんの中。外部AI・開発者との連携は研究しながら段階的に。' },
        { id: 'api', name: 'SchoolPark API', copy: '新しい社会を、共につくる技術。', role: '内部・外部の接続（Partner の中で管理）',
          state: 'preparing', entries: [],
          note: 'INTERNAL から段階的に。外部への公開は条件が整ってから。' },
        { id: 'next', name: 'SchoolPark Next', copy: '未来を、体験する。', role: '次世代社会の体験・共同事業',
          state: 'preparing', entries: ['knowledgeLab'],
          note: '体験・実証・共同事業を同じ重さで扱う。' }
      ],
      extras: [
        { id: 'research', name: 'SchoolPark Research・Social Lab', role: '全事業を横断する研究',
          state: 'preparing', entries: [], note: '方法と結果を公開していく。' }
      ]
    }
  ];

  /* 独立ブランド。Emu の会員とは統合しない。 */
  const BRANDS = [
    { id: 'camellia', name: 'Camellia', role: '女性の人生全体のウェルビーイング（Digital・Place）',
      state: 'independent', entries: [],
      note: '独立したブランド。Emu の会員制度とは統合しない。2027年は EMUER の交換・利用から接続を検討（条件付き）。' },
    { id: 'heartoo', name: 'Heartoo', role: 'DXR DEVICE（現実とデジタルをつなぐ物理の接点）',
      state: 'preparing', entries: [],
      note: '正式販売の前は購入・予約を受け付けない。製品は Wallet で管理する（専用アプリは作らない）。' }
  ];

  function all() {
    const out = [];
    BUSINESSES.forEach(function (b) {
      b.services.forEach(function (s) { out.push(Object.assign({ business: b.id, counted: true }, s)); });
      (b.extras || []).forEach(function (s) { out.push(Object.assign({ business: b.id, counted: false }, s)); });
    });
    return out;
  }
  function counted() { return all().filter(function (s) { return s.counted; }); }
  function byId(id) { return all().concat(BRANDS).find(function (s) { return s.id === id; }) || null; }
  function stateOf(id) { return STATE[id] || STATE.preparing; }

  const api = { STATE, RELEASE, enabled, PASSPORT_10, AI_AGENTS, METHOD, WIL_STAGES, ACTIVITY_MODES, BUSINESSES, BRANDS, all, counted, byId, stateOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SpServices2027 = api;
})(typeof window !== 'undefined' ? window : this);
