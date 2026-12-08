/* ───── SchoolPark のギルド ─────

   ギルドは「同じ目的・活動領域に関心を持つ人が集まる場所」。
   その中で議題（Proposal）を立て、DAOで決め、必要ならQuestとして実行する。

     Quest #000  … SchoolPark の原点。どのギルドにも属さない
     5 Guild     … SchoolPark が活動する領域
     Proposal    … 何をするかを考え、DAOで決める
     Quest #001〜 … 実際に行動する

   最初はここに書いた5つだけを出す。
   ただし「5つで固定」にはしない。将来 sp_guilds に文書が増えたら、
   読むときにここへ足される（loadGuilds が両方をまとめる）。
   新しいギルドは「議題 → 投票 → 条件達成 → 誕生」で増える想定。

   一般ギルド／特殊ギルドは、ギルドの分類ではない。
   議題ごとの投票資格（kind: free / special）としてこれまでどおり残す。
   同じギルドの中に、誰でも投票できる議題と、関われる人だけの議題が並ぶ。 */
(function (root) {

  /* 色はすべて、いま SchoolPark が使っている色から採っている。
     新しい色は足さない（画面の印象を変えないため）。 */
  const OFFICIAL = [
    {
      id: 'learn', code: '01', short: 'LEARN', name: 'LEARN Guild',
      concept: '知識を、やってみるに変える。',
      body: '知識をためるだけで終わらせない。探究学習・Emuの講座・資格や学習証明を、'
          + '実際にやってみる場所につなぐ。学んだことが知恵に変わるところまでを、このギルドで扱う。',
      themes: ['探究学習', 'Emu', '知識→知恵', '学習', '企業の仕事シミュレーション',
               '資格/学習証明', '体験から学ぶ仕組み', '学びと実践の接続'],
      accent: '#0F5C3F'
    },
    {
      id: 'work', code: '02', short: 'WORK', name: 'WORK Guild',
      concept: '貢献を、仕事と次の機会へ。',
      body: '企業の実プロジェクトやコンテスト型の案件を、SchoolParkの中で引き受ける。'
          + 'つくったものが実績になり、実績が次の仕事につながる。未経験でも入口があることを大事にする。',
      themes: ['Work-Integrated Learning（WIL）', '企業の実プロジェクト', '仕事', '企業案件',
               '報酬', 'コンテスト型案件', '貢献→仕事', '制作物→実績', '未経験者の実践機会'],
      accent: '#141310'
    },
    {
      id: 'play', code: '03', short: 'PLAY', name: 'PLAY Guild',
      concept: '遊びから、挑戦と出会いを。',
      body: 'ゲーム・謎解き・宝探し・ライブ・イベント。現実の町や公園ともつながる。'
          + '遊びのつもりで始めたことが、学びや仕事につながっていく道をつくる。',
      themes: ['ゲーム', '謎解き', 'Geocaching型宝探し', 'ライブ', 'イベント', '企業イベント',
               '現実の町や公園との接続', 'ワールド探索', '遊びと学び/仕事の接続'],
      accent: '#C2703D'
    },
    {
      id: 'connect', code: '04', short: 'CONNECT', name: 'CONNECT Guild',
      concept: '孤立ではなく、つながりながら自立する。',
      body: '公園のような偶然の出会い、居場所、ファンとの交流、支え合い。'
          + '一人で立てるようになるために、まず人とつながっていられる場所をつくる。',
      themes: ['コミュニティ', '人とのつながり', '居場所', '公園のような偶然の出会い',
               '自己表現', 'ファン交流', '支え', '交流', '人と人をつなぐ活動'],
      accent: '#B0405A'
    },
    {
      id: 'web3', code: '05', short: 'WEB3', name: 'WEB3 Guild',
      concept: '信用・価値・実績を持ち運べる社会基盤をつくる。',
      body: 'SchoolPark Passport・EMUER・DAO・NFT・KYC・ZK。'
          + 'どこへ行っても持ち運べる信用と実績のしくみを、自分たちで組み立てる。',
      themes: ['SchoolPark Passport', 'EMUER', 'DAO', 'NFT/デジタル証明', '信用', '一人1ID',
               'KYC', 'ZK', 'オンチェーン', 'ウォレット', '外部サービスとのPassport連携',
               '独自経済圏', '将来的なAIエージェント決済'],
      accent: '#3B382F'
    }
  ];

  /* ───── 2027：新しい3ギルド ─────

     全12章の決定（第3章・Q8）：旧5ギルドを新3ギルドへ。
       LEARN・WORK → SCHOOL ／ PLAY・CONNECT → PARK ／ WEB3 → SOCIETY
     旧名称・所属・活動履歴は内部に残し、移行後は新3ギルドだけを表示する。
     複数のギルドに自由に参加できる。

     記録（議題・クエスト・参加・知恵カード）の guildId は書き換えない。
     読むときに旧IDを新ギルドへ寄せる（guildIdOf）。参加の数は、
     新ギルドと旧ギルドの記録を合わせて数える（memberIdsOf）。

     切り替えは承認後。1/1 目標・条件付き（年末の完走判定・報酬を壊さないため）。
     承認前は、Preview（ブランチのURL）か ?guilds=3 のときだけ3ギルドで出す。 */
  const NEXT = [
    {
      id: 'school', code: '01', short: 'SCHOOL', name: 'SCHOOL Guild',
      concept: '自分で考え、自分で生きる力を。',
      body: '探究・実践のギルド。知識をやってみるに変え、貢献を仕事と次の機会へつなぐ。'
          + 'SchoolPark の Bridge・Quest・WIL・Craft と、共通の探究手法 SchoolPark Method につながる。',
      themes: ['探究', '学び', '知識→知恵', 'WIL（仕事・社会実践）', '仕事のシミュレーション',
               '企業・地域のプロジェクト', '教材・教具', '学習・経験の証明'],
      accent: '#0F5C3F', legacy: ['learn', 'work']
    },
    {
      id: 'park', code: '02', short: 'PARK', name: 'PARK Guild',
      concept: '世界を、もっと遊べる場所に。',
      body: '遊び・交流のギルド。冒険、集まり、夢中になれる催し、創作、居場所。'
          + '学びや仕事を遊びの必須目的にしない。一人でも、家族でも、仲間とでも。',
      themes: ['冒険・探索', '交流・居場所', 'イベント', 'ゲーム・創作', '施設・場所',
               '現実の町や公園との接続', 'ファン交流', '支え合い'],
      accent: '#C2703D', legacy: ['play', 'connect']
    },
    {
      id: 'society', code: '03', short: 'SOCIETY', name: 'SOCIETY Guild',
      concept: '新しい社会を、ここから。',
      body: '次世代のデジタル信用・社会循環のギルド。Passport・EMUER・DAO・AI・権利など、'
          + '新しい社会の仕組みを研究し、一緒につくる。Web3 だけに限らない。',
      themes: ['Quest', 'Governance（DAO）', 'Economy（EMUER）', 'Technology', 'Research',
               'Collaboration', 'Passport・信用・証明', 'AI'],
      accent: '#3B382F', legacy: ['web3']
    }
  ];
  const LEGACY_TO_NEXT = { learn: 'school', work: 'school', play: 'park', connect: 'park', web3: 'society' };
  /* 知恵カードの棚（記録は LEARN などの文字のまま） */
  const TAG_TO_NEXT = { LEARN: 'SCHOOL', WORK: 'SCHOOL', PLAY: 'PARK', CONNECT: 'PARK', WEB3: 'SOCIETY', Emu: 'SCHOOL' };

  /* 承認されたら approved を true にする（創業者の承認後。1/1 目標・条件付き） */
  const THREE_GUILDS = { approved: false, from: Date.parse('2027-01-01T00:00:00+09:00') };

  function _loc() {
    try { return (typeof location !== 'undefined' && location) ? location : null; } catch (e) { return null; }
  }
  /* いまどちらで見せるか。'three'（新3ギルド）か 'five'（旧5ギルド）。
     opts.now / opts.search / opts.host はテスト用。 */
  function mode(opts) {
    const o = opts || {};
    const loc = _loc();
    const search = o.search != null ? String(o.search) : (loc ? String(loc.search || '') : '');
    const host = o.host != null ? String(o.host) : (loc ? String(loc.hostname || '') : '');
    const m = /[?&]guilds=(3|5)\b/.exec(search);
    if (m) {
      try { if (o.search == null) sessionStorage.setItem('sp_guild_mode', m[1]); } catch (e) {}
      return m[1] === '3' ? 'three' : 'five';
    }
    if (o.search == null) {
      try {
        const s = sessionStorage.getItem('sp_guild_mode');
        if (s === '3') return 'three';
        if (s === '5') return 'five';
      } catch (e) {}
    }
    const now = o.now != null ? Number(o.now) : Date.now();
    const approved = o.approved != null ? !!o.approved : THREE_GUILDS.approved;
    if (approved && now >= THREE_GUILDS.from) return 'three';
    /* Vercel の Preview（ブランチの …-git-… と、各デプロイの …-school-park.vercel.app）では、
       承認前でも3ギルドで確かめられるようにする。本番（emu-for-schoolpark / schoolpark-emu）は当たらない */
    if (/-git-/.test(host) || /-school-park\.vercel\.app$/.test(host)) return 'three';
    return 'five';
  }
  function isThree(opts) { return mode(opts) === 'three'; }
  function current(opts) {
    return (isThree(opts) ? NEXT : OFFICIAL).map(function (g) { return Object.assign({}, g); });
  }

  /* 古い議題・古いクエストには guildId が無い。
     どこかのギルドへ勝手に寄せず、「未分類」として別に出す。
     運営があとから割り当てられる（Rulesでも、空のときだけ入れられる）。 */
  const UNSORTED = {
    id: '', code: '—', short: '未分類', name: '未分類の議題',
    concept: 'ギルドが決まる前に出された議題',
    body: '5つのギルドができる前に出された議題です。投票はこれまでどおりできます。'
        + '運営があとからギルドを割り当てられます。',
    themes: [], accent: '#6E695C'
  };

  /* 文書のIDに使える形。将来ギルドが増えても、この形なら Rules を触らずに済む。 */
  const ID_SHAPE = /^[a-z0-9-]{1,40}$/;

  function isValidId(id) { return typeof id === 'string' && ID_SHAPE.test(id); }

  /* 記録から読んだ1件を、画面で使える形にそろえる。
     運営が sp_guilds に入れた新しいギルドも、ここを通す。 */
  function normalize(id, d) {
    d = d || {};
    return {
      id: id,
      code: String(d.code || '—'),
      short: String(d.short || id).toUpperCase(),
      name: String(d.name || id),
      concept: String(d.concept || ''),
      body: String(d.body || ''),
      themes: Array.isArray(d.themes) ? d.themes.map(String) : [],
      accent: /^#[0-9A-Fa-f]{6}$/.test(String(d.accent || '')) ? d.accent : '#0F5C3F'
    };
  }

  /* 公式の5つと、記録にある追加分を1つの並びにする。
     同じIDがあれば、記録の側で上書きする（言葉づかいを直せるように）。
     並びは code の順。 */
  function merge(extra, opts) {
    const three = isThree(opts);
    const out = current(opts);
    (extra || []).forEach(function (e) {
      if (!isValidId(e.id)) return;
      /* 3ギルドの表示では、旧5ギルドの言葉直し（sp_guilds/learn など）は出さない */
      if (three && LEGACY_TO_NEXT[e.id]) return;
      const at = out.findIndex(function (g) { return g.id === e.id; });
      if (at >= 0) out[at] = Object.assign({}, out[at], normalize(e.id, e));
      else out.push(normalize(e.id, e));
    });
    return out.sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); });
  }

  function byId(list, id) {
    if (!id) return null;
    return (list || []).find(function (g) { return g.id === id; }) || null;
  }

  /* 議題・クエストが、どのギルドのものか。
     知らないIDや空のときは「未分類」に落とす（画面が落ちないように）。 */
  function guildIdOf(doc, list) {
    const id = doc && typeof doc.guildId === 'string' ? doc.guildId : '';
    return displayIdOf(id, list);
  }
  /* guildId（旧でも新でも）を、いま出している並びのどれかへ。
     3ギルドの表示では旧IDを新ギルドへ寄せる。
     5ギルドの表示で新ID（school など）の記録が来たときは未分類（承認前に新IDの記録は作らない）。 */
  function displayIdOf(id, list) {
    id = typeof id === 'string' ? id : '';
    if (!id) return '';
    if (byId(list, id)) return id;
    const next = LEGACY_TO_NEXT[id];
    if (next && byId(list, next)) return next;
    return '';
  }
  /* このギルドの参加・応援を数えるときに読む記録の置き場。
     新ギルドは、自分のIDと旧ギルドのIDを合わせて数える（同じ人は1人）。 */
  function memberIdsOf(g) {
    if (!g || !g.id) return [];
    const out = [g.id];
    (Array.isArray(g.legacy) ? g.legacy : []).forEach(function (x) { if (out.indexOf(x) < 0) out.push(x); });
    return out;
  }
  /* 知恵カードの棚の文字。記録は書き換えず、3ギルドの表示では新しい棚へ寄せる。 */
  function wisdomTags(opts) {
    return isThree(opts) ? ['SCHOOL', 'PARK', 'SOCIETY'] : ['LEARN', 'WORK', 'PLAY', 'CONNECT', 'WEB3'];
  }
  function wisdomTagOf(tag, opts) {
    const t = String(tag || '').trim();
    const tags = wisdomTags(opts);
    if (isThree(opts)) {
      if (TAG_TO_NEXT[t]) return TAG_TO_NEXT[t];
      return tags.indexOf(t) >= 0 ? t : 'その他';
    }
    if (t === 'Emu') return 'LEARN';
    return tags.indexOf(t) >= 0 ? t : 'その他';
  }
  /* 旧ギルドの名前（「旧 LEARN」など、履歴を示すとき用） */
  function legacyShortOf(id) {
    const g = byId(OFFICIAL, id);
    return g ? g.short : '';
  }
  /* どのIDでも、いまの表示名。証明書・一覧の小さな札に使う */
  function shortOf(id, opts) {
    const list = current(opts);
    const shown = displayIdOf(id, list);
    const g = shown ? byId(list, shown) : null;
    if (g) return g.short;
    const any = byId(OFFICIAL, id) || byId(NEXT, id);
    return any ? any.short : '';
  }

  const api = { OFFICIAL, NEXT, UNSORTED, LEGACY_TO_NEXT, THREE_GUILDS, isValidId, normalize, merge, byId,
                guildIdOf, displayIdOf, memberIdsOf, mode, isThree, current,
                wisdomTags, wisdomTagOf, legacyShortOf, shortOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SpGuildStore = api;
})(typeof window !== 'undefined' ? window : this);
