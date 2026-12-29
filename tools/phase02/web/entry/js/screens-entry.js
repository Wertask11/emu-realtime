/* 01〜13：入場前（スタート・紹介・公式パス・購入・ログイン・連携・復旧・保有確認・入場） */
(function (SP) {
  const { chip, status, callout, reizo, btn, link, rows, steps, page, A, data, yen, sample } = SP;

  /* ===== 01 スタート ===== */
  SP.def('01', 'スタート', '入場前', [
    { k: 'night', l: '夜空（現行の時間帯別起動画面）' },
    { k: 'morning', l: '朝焼け' },
    { k: 'day', l: '昼空' },
    { k: 'book', l: '本が開く演出（タップ後）' },
    { k: 'reduced', l: '動きを減らす設定' }
  ], (st) => {
    if (st === 'book') return `<div class="sky night" data-screen-root>${SP.stars()}
        <div class="book" role="img" aria-label="冒険の本が開く演出">
          <div class="pages"><span class="spine"></span><div class="stack-sm"><p class="h3">SchoolParkCity へ</p><p class="small">ここから先は、公式パスで入る街です。</p></div></div>
          <div class="cover">SchoolPark</div>
        </div>
        <div class="start-tools"><button class="btn sm" data-go="02">演出をとばす</button></div>
        <div class="start-foot"><button data-go="02">つづける</button></div>
        <p class="sr-only" aria-live="polite">本が開きます。とばすボタンで次へ進めます。</p>${SP.ribbon(true)}</div>`;
    const sky = st === 'reduced' ? 'night' : st;
    return `<div class="sky ${sky}" data-screen-root ${st === 'reduced' ? 'data-reduce="1"' : ''}>${SP.stars()}
      <img class="logo-img" src="assets/brand/schoolpark-logo.jpg" alt="School Park" width="1024" height="1024">
      <button type="button" class="tap" data-go="${st === 'reduced' ? '02' : '01/book'}">TAP TO START</button>
      <div class="start-tools">
        <button class="btn sm" data-go="29/a11y" aria-label="表示の設定（文字の大きさ・動きを減らす）">表示の設定</button>
      </div>
      ${st === 'reduced' ? `<div style="position:absolute;left:50%;top:18%;transform:translateX(-50%)">${chip('info', '動きを減らす：演出をとばして紹介へ進みます', 'lg')}</div>` : ''}
      <div class="start-foot">
        <button data-go="08">公式パスをお持ちの方（ログイン）</button>
        <button data-go="25">EMUERについてのお知らせ</button>
        <button data-go="30">利用規約・お問い合わせ</button>
      </div>${SP.ribbon(true)}</div>`;
  });

  /* ===== 02 紹介 ===== */
  SP.def('02', 'SchoolPark紹介', '入場前', [
    { k: 'default', l: '紹介（初めての方）' },
    { k: 'notice', l: 'お知らせ帯あり（EMUER移行）' }
  ], (st) => {
    return `<div class="scr" data-screen-root>${SP.topbar({ right: `<button class="btn sm" data-go="08">ログイン</button>` })}
      ${st === 'notice' ? `<div style="background:var(--sp-karashi-soft);border-bottom:2px solid var(--sp-ink);padding:10px 16px" class="center small"><b style="font-family:var(--sp-head);color:var(--sp-ink)">EMUERの表示と受け取り方が変わります。</b> ご不便をおかけします。${link('お知らせを読む', '25')}</div>` : ''}
      <section class="hero">${SP.stars()}<div class="inner stack">
        <p class="kicker" style="color:#f6c98a">SchoolParkCity</p>
        <h1 class="h1">あなたの経験が、<br>誰かの「やってみた」になって返ってくる街。</h1>
        <p class="lead">SchoolPark は、学び・仕事・遊び・つながりを3Dの街で続けていく場所です。公式パスを持つ人が住人になり、パスポートに自分の歩みを記録していきます。</p>
        <div class="row" style="margin-top:20px">${btn('公式パスを見る', '03', 'primary')}${btn('パスをお持ちの方はログイン', '08')}</div>
      </div><img class="reizo-peek" src="${A}reizo-wave.webp" alt=""></section>
      <main class="page stack-lg">
        <section class="detail-grid">
          <figure class="render" style="background-image:url(assets/ref/city-pc.jpg)" aria-label="SchoolParkCity の画面"><figcaption>${chip('unk', '参照画像：第一工程の承認済みレンダーに差し替え')}</figcaption></figure>
          <div class="stack">
            <p class="kicker">ここでできること</p><h2 class="h2">街を歩いて、学んで、残す</h2>
            <div class="pillar"><img src="${A}pop-blue-map.webp" alt=""><div><b class="h3">Passport</b><p class="small">私は誰なのか／何をしてきたのか／どんな価値を渡してきたのか。3つの章であなたを記録します。</p></div></div>
            <div class="pillar"><img src="${A}pop-money-wallet.webp" alt=""><div><b class="h3">Wallet</b><p class="small">あなた自身が管理するウォレットで、EMUER・JPYC・公式パスを確かめます。運営は鍵を預かりません。</p></div></div>
            <div class="pillar"><img src="${A}pop-money-coin.webp" alt=""><div><b class="h3">Pay</b><p class="small">街の中の支払いを、同じ画面でわかりやすく。使える方法だけが表示されます。</p></div></div>
          </div>
        </section>
        <section class="card stack">
          <p class="kicker">参加資格</p><h2 class="h2">SchoolParkCity は、公式パスを持つ人の街です</h2>
          <ul class="rule-list">
            <li class="yes">公式パスNFTの保有が確認できた方が入場できます</li>
            <li class="yes">すでに公式パスをお持ちの方は、買い直す必要はありません</li>
            <li class="no">無料の見学・ゲスト入場はありません</li>
            <li>公式パスがなくても、紹介・購入案内・お問い合わせ・既存契約の確認・EMUER移行の申請はできます</li>
          </ul>
          <div class="row">${btn('公式パスを見る', '03', 'primary')}${btn('すでに持っている（ログイン）', '08')}</div>
        </section>
        <nav class="footer-links" aria-label="法務・お問い合わせ">${link('利用規約', '30/legal')}${link('プライバシーポリシー', '30/legal')}${link('特定商取引法に基づく表記', '30/legal')}${link('既存契約の確認', '30')}${link('EMUER移行のお知らせ', '25')}${link('お問い合わせ', '30/contact')}</nav>
      </main>${SP.ribbon()}</div>`;
  });

  /* ===== 03 公式パス一覧 ===== */
  // 値の出どころを札で示す：verified＝確認日時つき／founder＝創業者申告・未確認／undecided＝未決定
  const srcChip = (src) => src === 'hexa' ? chip('info', '2026-12-24 HEXA で確認') : src === 'decision' ? chip('info', `創業者決裁 ${SP.PASS_SOURCES.decisionAt}`) : src === 'founder-checked' ? chip('info', `OpenSea 保有者一覧で確認（創業者・${SP.PASS_SOURCES.decisionAt}）`) : src === 'verified' ? chip('info', `${SP.checked()}・最新は販売元で`) : src === 'undecided' ? chip('unk', '確定後に表示') : chip('unk', '創業者申告・販売元で未確認');
  const priceHtml = (p) => p.price == null ? `<p class="price tbd">価格未決定 ${srcChip('undecided')}</p>`
    : `<p class="price">${yen(p.price)}<small>円${p.priceSrc === 'verified' ? '（税込）' : ''}</small></p><div>${srcChip(p.priceSrc)}</div>`;
  const stockHtml = (p) => p.stockSrc === 'verified' ? `<span><b class="num">${p.stockText}</b></span>`
    : p.k === 'p2' ? `<span>運営保有 <b class="num">${p.stock}</b> 枚</span>${srcChip('founder-checked')}<span class="tiny">販売方法は準備中（OpenSea の出品 0件・${SP.checked()}）</span>`
    : `<span>残り <b class="num">${p.stock}</b> 枚</span>`;
  const art = (p, sold) => {
    const img = p.img || (p.items && p.items[0] && p.items[0].img);
    return `<div class="art"><span class="ph">${img ? '公式画像を読み込めませんでした<br>（HEXA の画像を直接表示）' : '公式NFT画像<br>（販売元から取得できていません）'}</span>${img ? SP.nftImg(img, p.name) : ''}<span class="series">${chip('plain', p.series, 'lg')}</span>${sold ? '<span class="sold-band">SOLD OUT</span>' : ''}</div>`;
  };
  const passCard = (p, st) => {
    const sold = st === 'soldout' && p.k === 'p1';
    const stock = st === 'error' ? chip('unk', '販売状況を取得できません') : st === 'checking' ? chip('wait', '販売元で確認中') : sold ? chip('off', '売り切れ（販売元で確認）') : stockHtml(p);
    return `<article class="card pass-card ${sold ? 'is-sold' : ''}">${art(p, sold)}
      <div class="body">
        <h3 class="h3">公式パス ${p.series}</h3>
        <p class="tiny" style="margin-top:-6px">${p.name}${p.nameSrc === 'founder' ? '（シリーズ名。商品名は未取得）' : ''}</p>
        <span class="seller"><i>${p.sellerK}</i>${p.seller}（外部サイト）</span>
        ${st === 'error' ? '' : priceHtml(p)}
        <div class="stock">${stock}${p.stockSrc !== 'verified' && p.k !== 'p2' && !['error', 'checking'].includes(st) && !sold ? srcChip('founder') : ''}</div>
        <div style="margin-top:auto">${btn(sold ? '詳細を見る' : '詳細と購入方法', '04/' + p.k, sold ? 'block' : 'primary block')}</div>
      </div></article>`;
  };
  SP.def('03', '公式パス一覧', '公式パス', [
    { k: 'default', l: '一覧（確認日時つき・申告値の区別）' },
    { k: 'checking', l: '残数を確認中' },
    { k: 'soldout', l: '売り切れを含む' },
    { k: 'error', l: '取得失敗' }
  ], (st) => page(`<div class="stack-lg">
      <div class="stack-sm"><p class="kicker">Official Pass</p><h1 class="h1">公式パスを選ぶ</h1>
      <p class="lead">公式パスはすでに発行されたNFTです。新しく発行はしません。購入は各販売元のサイトで行い、受け取ったあとに SchoolPark で保有を確かめます。</p></div>
      ${st === 'error' ? status('unk', '販売状況を取得できませんでした', '残数・価格を「0」や「売り切れ」とは判断していません。時間をおいて再確認するか、販売元のページで直接ご確認ください。', `<div class="row" style="margin-top:10px">${btn('もう一度確認する', '03/checking', 'sm')}</div>`) : ''}
      ${callout('tbd', `<b>販売状況は変わります</b>：第一弾・第二弾は ${SP.PASS_SOURCES.checkedAt} に販売元の公開ページで確認した内容です。第二弾の価格（2,000円）は創業者決裁、運営保有19枚は創業者が OpenSea の保有者一覧で確認したものです。第三弾・第三弾限定の価格と残数は運営の申告で、販売元ではまだ確認できていません。購入できるかどうかは、販売元のページの表示が正しい情報です。`)}
      <div class="grid4">${data.passes.map(p => passCard(p, st)).join('')}</div>
      <section class="card cream stack-sm"><h2 class="h3">すでに公式パスをお持ちの方</h2><p class="small">買い直す必要はありません。ログインして、お持ちのパスを確認すれば入場できます。</p><div class="row">${btn('ログインして確認する', '08', 'sm')}</div></section>
      <p class="tiny">販売情報の確認日：${SP.PASS_SOURCES.checkedAt}。最新の価格・在庫は販売元で確認してください。</p>
    </div>`, { back: '02', backLabel: '紹介' }));

  /* ===== 04 公式パス詳細 ===== */
  const extLink = (url, label, cls = '') => `<a class="btn ${cls}" href="${url}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`;
  SP.def('04', '公式パス詳細', '公式パス', [
    { k: 'p1', l: '第一弾（HEXA・2,000円税込・個別5件）' },
    { k: 'p2', l: '第二弾（2,000円・販売方法は準備中）' },
    { k: 'p3', l: '第三弾（HEXA Duo Soles・申告3,000円）' },
    { k: 'p3x', l: '第三弾 限定（HEXA Duo Soles・申告10,000円）' },
    { k: 'soldout', l: '売り切れ' },
    { k: 'unverified', l: '販売ページ未確認（購入ボタン停止）' }
  ], (st) => {
    const k = ['soldout', 'unverified'].includes(st) ? 'p1' : st;
    const p = data.passes.find(x => x.k === k) || data.passes[0];
    const tabs = `<div class="tabs" role="tablist">${data.passes.map(x => `<button class="tab" role="tab" aria-selected="${x.k === p.k}" data-go="04/${x.k}">${x.series}</button>`).join('')}</div>`;
    let buy;
    if (st === 'soldout') buy = `${status('off', '販売元で売り切れと表示されています', '新しいパスの発行は行っていません。再販売の予定は決まり次第お知らせします。')}<div class="row">${btn('ほかの弾を見る', '03')}${btn('問い合わせる', '30/contact', 'ghost')}</div>`;
    else if (st === 'unverified') buy = `${status('warn', '販売ページを確認中のため、いまは購入へ進めません', '販売元の最新の状況が取得できるまで、ボタンは使えません。')}<button class="btn block" disabled>販売元で購入する（確認中）</button>`;
    else if (p.k === 'p1') buy = `${status('info', '下の5件から1つ選んで、HEXA で購入します', `${SP.PASS_SOURCES.checkedAt} の確認では、5件とも販売中でした。`)}`;
    else if (p.k === 'p2') buy = `${status('info', '価格は1枚 2,000円です。販売方法は準備中です', `いまは購入の受付をしていません。販売方法（OpenSea での出品・運営からの直接販売など）が決まり次第お知らせします。現在 OpenSea に固定価格の出品はありません（${SP.checked()}）。`)}<button class="btn block" disabled>購入する（販売方法を準備中）</button>${btn('OpenSea のコレクションを見る', '05/p2', 'block')}<span class="btn-note">外部サイトへ移動します。見るだけで、購入はできません</span>`;
    else if (p.nameSrc === 'hexa') buy = `${status('info', 'HEXA の販売ページで購入します', '名前・画像・価格は 2026-12-24 に HEXA の販売ページで確認しました。残りの枚数は運営の申告です。')}${btn('HEXA の販売ページへ', '05/' + p.k, 'primary block')}<span class="btn-note">外部サイトへ移動します（次の画面で注意事項を確認）</span>`;
    else buy = `${status('unk', '販売元の商品情報をまだ取得できていません', 'Duo Soles の商品一覧から、商品名・画像・価格・個別の販売ページ・販売状況を照合中です。価格と枚数は運営の申告です。')}${btn('HEXA の Duo Soles 一覧へ', '05/p3', 'primary block')}<span class="btn-note">外部サイトへ移動します（次の画面で注意事項を確認）</span>`;
    const facts = p.k === 'p1' ? [
        ['商品名', p.name], ['発行者', p.issuer], ['販売元', `<span class="seller"><i>H</i>HEXA</span>`],
        ['価格', `${yen(p.price)}円 ${p.priceNote} ${chip('info', SP.checked())}`], ['販売状況', `${st === 'soldout' ? chip('off', '売り切れ') : p.stockText} ${chip('info', SP.checked())}`],
        ['ネットワーク・規格', `${p.chain}・${p.standard}`], ['発行方式', p.mint], ['コントラクト', `<span class="mono" style="font-size:.8rem">${p.contractName} ${p.contract.slice(0, 6)}…${p.contract.slice(-4)}</span>`],
        ['支払い方法', `販売元の表示に従う ${chip('unk', '販売ページに記載なし')}`], ['ガス代', `運営負担の方針 ${chip('unk', '負担方法を確認中')}`]]
      : p.k === 'p2' ? [
        ['コレクション', p.name], ['販売元', `<span class="seller"><i>O</i>OpenSea（公式コレクション）</span>`], ['価格', `1枚 2,000円 ${srcChip('decision')}`], ['販売方法', chip('unk', '保留・準備中')],
        ['アイテム数・保有者数', `${p.total} 件・${p.holders} 人 ${chip('info', SP.checked())}`], ['出品', `${p.stockText} ${chip('info', SP.checked())}`],
        ['運営保有', `${p.stock} 枚 ${srcChip('founder-checked')}`], ['運営保有候補ウォレット', `<span class="mono" style="font-size:.78rem">${p.opsWallet.slice(0, 6)}…${p.opsWallet.slice(-4)}</span> ${chip('unk', '署名権限は別途確認')}`], ['手数料', `${p.fee} ${chip('info', SP.checked())}`],
        ['ネットワーク・規格', `${p.chain}・${p.standard}`], ['コントラクト', `<span class="mono" style="font-size:.8rem">${p.contract.slice(0, 6)}…${p.contract.slice(-4)}</span>`], ['ガス代', `運営負担の方針 ${chip('unk', '負担方法を確認中')}`]]
      : p.nameSrc === 'hexa' ? [['商品名', p.name], ['販売元', `<span class="seller"><i>H</i>HEXA</span>`], ['価格', `${yen(p.price)}円 ${chip('info', '2026-12-24 HEXA で確認')}`], ['残数', `${p.stock} 枚 ${chip('unk', '創業者申告・未確認')}`], ['ガス代', `運営負担の方針 ${chip('unk', '負担方法を確認中')}`]]
      : [['シリーズ', 'Duo Soles（HEXA の商品一覧）'], ['商品名・発行者・画像', chip('unk', '未取得')], ['販売元', `<span class="seller"><i>H</i>HEXA</span>`],
        ['価格', `${yen(p.price)}円 ${chip('unk', '創業者申告・未確認')}`], ['残数', `${p.stock} 枚 ${chip('unk', '創業者申告・未確認')}`], ['個別の販売ページ', chip('unk', '未取得')], ['ガス代', `運営負担の方針 ${chip('unk', '負担方法を確認中')}`]];
    const p1Items = p.k === 'p1' && st !== 'unverified' ? `<section class="stack"><div class="row between"><h2 class="h2">個別の販売ページ（${p.items.length}件）</h2>${chip('info', SP.checked() + '・最新は販売元で')}</div>
        <div class="grid-items">${p.items.map((it, i) => `<article class="card pass-card">
          <div class="art"><span class="ph">公式画像を読み込めませんでした</span>${SP.nftImg(it.img, p.name + ' ' + (i + 1))}</div>
          <div class="body"><p class="h3">${p.name}</p><p class="price" style="font-size:1.15rem">2,000<small>円（税込）</small></p>
          <div>${st === 'soldout' ? chip('off', '売り切れ') : chip('ok', '販売中（確認時）')}</div>
          <p class="tiny mono">${it.url.replace('https://', '')}</p>
          ${btn('このNFTを HEXA で購入', '05/p1', st === 'soldout' ? 'block' : 'primary block', `data-item="${i}"`)}</div></article>`).join('')}</div></section>` : '';
    const p2Items = p.k === 'p2' ? `<section class="card stack-sm"><div class="row between"><h2 class="h3">コレクションのアイテム（${p.items.length}件・すべて未出品）</h2>${chip('info', SP.checked())}</div>
        <p class="small">商品名と Token ID は OpenSea の公開ページの表示です。画像は取得できていません。どれを運営が保有しているかは未確認です。</p>
        <ul class="item-list">${p.items.map(it => `<li><span class="num">#${it.id}</span><a href="${p.itemUrl(it.id)}" target="_blank" rel="noopener noreferrer">${it.name} ↗</a>${chip('plain', '未出品')}</li>`).join('')}</ul></section>` : '';
    const rightsResale = p.resale ? `譲渡・売買：HEXA の販売ページに「転売禁止」の記載あり（${SP.checked()}）。返却などの扱いは規約と照合中` : '譲渡・売買の扱い：規約・販売条件を照合中（ここでは断定しません）';
    return page(`<div class="stack-lg">${tabs}
      <div class="detail-grid">
        <div class="card pass-card" style="padding:0">${art(p, st === 'soldout')}</div>
        <div class="stack">
          <p class="kicker">${p.series}</p><h1 class="h1">SchoolPark 公式パス ${p.series}</h1>
          ${priceHtml(p)}
          ${rows(facts)}
          ${buy}
        </div>
      </div>
      ${p1Items}${p2Items}
      <div class="grid2">
        <section class="card stack-sm"><h2 class="h3">このパスでできること</h2><ul class="rule-list">
          <li class="yes">保有が確認できる間、SchoolParkCity に入場できます</li>
          <li class="yes">Passport・Wallet・Pay と会員機能を使えます</li>
          <li>そのほかの特典・期間：現行の規約と販売条件を照合中 ${chip('unk', 'TBD')}</li>
          <li>${rightsResale}</li>${p.note2 ? `<li>${p.note2}</li>` : ''}</ul></section>
        <section class="card stack-sm"><h2 class="h3">購入したあとの流れ</h2>
          ${SP.timeline([['', '販売元で購入', `${p.seller} のアカウント・受け取り先が必要です`], ['', 'NFTを受け取る', p.k === 'p1' ? 'Lazy Minting のため、購入時に発行されます' : '販売元の手続きが終わるまで待ちます'], ['', 'SchoolPark にログイン', '受け取ったウォレット／販売元の記録とつなぎます'], ['', '保有を確認', '確認できたら City へ入場できます']])}</section>
      </div>
      <p class="tiny">確認日時つきの値は、その時点の販売元の公開ページの内容です。販売元の最新の表示を優先します。</p>
    </div>`, { back: '03', backLabel: 'パス一覧' });
  });

  /* ===== 05 外部販売遷移 ===== */
  SP.def('05', '外部販売サイトへの移動', '公式パス', [
    { k: 'p1', l: '移動前の確認（HEXA 第一弾・個別ページ）' },
    { k: 'p2', l: '移動前の確認（OpenSea 第二弾）' },
    { k: 'p3', l: '移動前の確認（HEXA 第三弾）' },
    { k: 'p3x', l: '移動前の確認（HEXA 第三弾 限定）' },
    { k: 'returned', l: '外部サイトから戻ってきた' },
    { k: 'cancel', l: '購入をやめた・あとで' }
  ], (st) => {
    if (st === 'returned') return page(`<div class="stack-lg center">
        ${reizo('reizo-think.webp', 'おかえりなさい。<br>販売元での手続きはどうでしたか？')}
        <p class="small" style="text-align:left">戻ってきただけでは、購入や入場は確定しません。受け取ったパスを SchoolPark で確認します。</p>
        <div class="stack-sm" style="text-align:left">
          ${btn('購入した／受け取った → ログインして保有を確認', '08/linkpurchase', 'primary block')}
          ${btn('手続き中・受け取り待ち', '07/external', 'block')}
          ${btn('購入をやめた・あとで', '05/cancel', 'block ghost')}
        </div></div>`, { w: 'narrow', back: '03', backLabel: 'パス一覧' });
    if (st === 'cancel') return page(`<div class="stack-lg">${status('info', '購入を中断しました', 'SchoolPark 側で記録や請求はありません。販売元で手続きを始めていた場合は、販売元の画面でご確認ください。')}
        <div class="row">${btn('パス一覧へ戻る', '03', 'primary')}${btn('紹介へ戻る', '02')}</div></div>`, { w: 'narrow', back: '03' });
    const p = data.passes.find(x => x.k === st) || data.passes[0];
    const it = p.k === 'p1' ? p.items[Math.min(SP.sel || 0, p.items.length - 1)] : null;
    const url = it ? it.url : p.sellerPage;
    const target = p.k === 'p1' ? `公式パス 第一弾（個別ページ ${(SP.sel || 0) + 1}/${p.items.length}）` : p.k === 'p2' ? '公式パス 第二弾（コレクション）' : p.nameSrc === 'hexa' ? `公式パス ${p.series}（${p.name}）` : '公式パス 第三弾・第三弾限定（Duo Soles 一覧）';
    const price = p.k === 'p1' ? `2,000円（税込）・${SP.checked()}` : p.k === 'p2' ? '1枚 2,000円（創業者決裁）。販売方法は準備中・現在は購入できません' : p.nameSrc === 'hexa' ? `${yen(p.price)}円（2026-12-24 HEXA で確認）` : '申告 3,000円／10,000円（販売元で未確認）';
    return `<div class="scr" data-screen-root>${SP.topbar({ back: '04/' + p.k })}<main class="page narrow"></main>
      <div class="modal-wrap"><div class="modal stack" role="dialog" aria-modal="true" aria-labelledby="m5">
        <p class="kicker">外部サイトへ移動します</p>
        <h2 class="h2" id="m5">${p.seller} の${p.k === 'p1' || p.nameSrc === 'hexa' ? '販売ページ' : p.k === 'p2' ? 'コレクション' : '商品一覧'}を開きます</h2>
        <p class="small">ここから先は ${p.seller} のサイトです。支払い・本人確認・受け取りは ${p.seller} の手続きになります。SchoolPark の決済ではありません。</p>
        ${rows([['開くページ', `<span class="mono" style="font-size:.78rem">${url.replace('https://', '')}</span>`], ['対象', target], ['価格', price], ['購入前の再確認', !SP.reviewMode ? '最新の在庫・価格は販売元でご確認ください。' : p.k === 'p1' ? `${chip('ok', '販売中')} <span class="tiny">${SP.checked()}（見本。実装では開く直前に再確認。確認できない時は「販売元でご確認ください」と表示）</span>` : `<span class="tiny">開く直前に販売状況を再確認（見本）</span>`]])}
        <div class="stack-sm"><p class="h3">準備しておくもの</p><ul class="rule-list">
          <li>${p.seller} のアカウント</li>
          <li>NFTを受け取る先（${p.seller === 'HEXA' ? 'HEXA の受け取り方法は販売元の案内に従う' : 'ご自身で管理するウォレット'}）</li>
          ${p.k === 'p2' ? '<li>現在 OpenSea に固定価格の出品はありません（コレクションを見るだけ）。クリエイター手数料 4%</li>' : ''}
          <li>受け取った先は、あとで SchoolPark とつなぎます</li></ul></div>
        ${callout('tbd', 'ガス代は運営負担の方針ですが、外部サイトでの負担方法は確認中です。販売元の画面に表示される金額をご確認ください。')}
        <div class="modal-foot">${btn('やめる', '04/' + p.k, 'ghost')}<a class="btn primary" href="${url}" target="_blank" rel="noopener noreferrer" data-go="05/returned">${p.seller} を開く ↗</a></div>
        <p class="tiny">販売元のページは新しいタブで開きます。手続き後、この画面へ戻って保有を確認してください。</p>
      </div></div>${SP.ribbon()}</div>`;
  });

  /* ===== 06 運営直接販売（条件付き） ===== */
  SP.def('06', '運営直接販売（条件付き・第二弾）', '公式パス', [
    { k: 'off', l: '本番：表示しない（機能OFF）' },
    { k: 'select', l: '設計案：方法を選ぶ' },
    { k: 'confirm', l: '設計案：内容の確認' },
    { k: 'expired', l: '設計案：予約期限切れ' }
  ], (st) => {
    if (st === 'off') return page(`<div class="stack-lg">${status('off', 'この画面は本番では表示されません', '第二弾の運営直接販売は、所有・規約・決済事業者・法務・価格の承認が揃うまで機能をOFFにします。利用者には入口も表示しません。04の第二弾は OpenSea への案内のみです。')}
      <div class="card dashed stack-sm"><p class="h3">有効化の条件（すべて必要）</p><ul class="rule-list"><li>運営が適法に保有する既発行NFTであること：<b>19枚を SchoolPark 公式アカウントが保有（創業者が OpenSea の保有者一覧で確認・2026-12-13）</b>。候補ウォレット 0x1c15…cfe4 の署名権限は別途確認</li><li>外部のオファー・出品と二重販売にならないこと</li><li>決済事業者がNFTの取扱いを認めること</li><li>価格は 1枚 2,000円で決裁済み（2026-12-13）。販売方法・手数料・返品条件・販売者表示は保留</li><li>法務確認と創業者承認</li></ul></div>
      <div class="row">${btn('設計案を見る（方法を選ぶ）', '06/select')}${btn('第二弾の詳細へ', '04/p2', 'ghost')}</div></div>`, { w: 'mid', back: '04/p2' });
    const methods = `<div class="stack-sm" role="radiogroup" aria-label="支払い方法">
      <label class="radio-card"><input type="radio" name="m6" checked><div><b class="h3">日本円（振込）</b><p class="small">振込確認後に運営からNFTを送ります。期限内にお振込みください。</p></div></label>
      <label class="radio-card"><input type="radio" name="m6"><div><b class="h3">クレジットカード</b><p class="small">決済事業者の画面で入力します。カード情報は SchoolPark に保存しません。</p></div></label>
      <label class="radio-card"><input type="radio" name="m6"><div><b class="h3">JPYC</b><p class="small">ご自身のウォレットから署名して支払います（対応チェーン：Polygon・確認中）。</p></div></label></div>`;
    const inner = st === 'select' ? `${steps(['方法', '確認', '支払い', '受け取り'], 0)}
        <div class="card stack design-only"><h1 class="h2">第二弾を運営から購入する</h1>
          ${rows([['対象', '公式パス 第二弾（運営保有の既発行NFT）'], ['価格', `<span class="price" style="font-size:1.2rem">2,000<small>円</small></span> ${chip('info', '創業者決裁')}`], ['受け取り先', `<span class="addr">${data.addr.ext}</span> ${chip('ok', '署名で所有を確認済み')}`]])}
          ${methods}
          <div class="row end">${btn('内容を確認する', '06/confirm', 'primary')}</div></div>`
      : st === 'confirm' ? `${steps(['方法', '確認', '支払い', '受け取り'], 1)}
        <div class="card stack design-only"><h1 class="h2">内容の確認</h1>
          <div class="quote"><dl>${[['商品', '公式パス 第二弾 ×1'], ['販売者', '合同会社型DAO SchoolPark（表記は法務確認後）'], ['送付元', '運営保有ウォレット 0x1c15…cfe4（署名権限は確認中）'], ['価格', '2,000円（創業者決裁）'], ['手数料', '確定後に表示'], ['受け取り先', data.addr.ext], ['在庫の確保', '15分間（見本）']].map(([a, b]) => `<div class="qrow"><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl><div class="qtotal">お支払い合計<b>—</b></div></div>
          <p class="small">支払いが確認できたあとにNFTを送ります。支払い済みで送付に失敗した場合は、再請求せず同じ注文で送り直します。返品・返金の条件：法務確認後に表示。</p>
          <label class="check"><input type="checkbox">価格・手数料・返品条件・受け取り先を確認しました</label>
          <div class="row end">${btn('戻る', '06/select', 'ghost')}<button class="btn primary" disabled>支払いへ進む（未承認）</button></div></div>`
      : `${status('warn', '在庫の確保期限が過ぎました', '支払いは行われていません。もう一度はじめから選ぶと、在庫を確保し直します。')}<div class="row">${btn('はじめから選ぶ', '06/select', 'primary')}${btn('パス一覧へ', '03')}</div>`;
    return page(`<div class="stack-lg">${callout('tbd', '<b>設計のみ・未承認</b>：本番では機能をOFFにし、この画面は表示しません。')}${inner}</div>`, { w: 'mid', back: '04/p2' });
  });

  /* ===== 07 購入状況 ===== */
  SP.def('07', '購入状況', '公式パス', [
    { k: 'external', l: '販売元で手続き中' },
    { k: 'paid', l: '支払い済み・受け取り待ち' },
    { k: 'received', l: '受け取り済み → 保有確認へ' },
    { k: 'failed', l: '購入に失敗' },
    { k: 'recover', l: '支払い済み・送付失敗（復旧中）' }
  ], (st) => {
    const tl = {
      external: [['done', '販売ページを開いた'], ['now', '販売元で手続き中', '支払いと受け取りは販売元の画面で行います'], ['', '受け取り'], ['', '保有確認']],
      paid: [['done', '販売ページを開いた'], ['done', '支払い済み（販売元の表示）'], ['now', 'NFTの受け取り待ち', '販売元の処理が終わるまでお待ちください'], ['', '保有確認']],
      received: [['done', '販売ページを開いた'], ['done', '支払い済み'], ['done', '受け取り済み'], ['now', '保有確認', 'SchoolPark で確かめると入場できます']],
      failed: [['done', '販売ページを開いた'], ['bad', '購入が完了しませんでした', '販売元の画面で理由をご確認ください'], ['', '受け取り'], ['', '保有確認']],
      recover: [['done', '注文を受け付けた'], ['done', '支払い確認済み'], ['bad', 'NFTの送付に失敗', '再請求はしません。同じ注文で送り直しています'], ['', '保有確認']]
    }[st];
    const head = {
      external: status('wait', '販売元で手続き中です', 'SchoolPark では販売元の手続きの結果を直接は受け取りません。受け取ったら保有を確認してください。'),
      paid: status('wait', '受け取りを待っています', '支払いが終わっていても、NFTが届くまでは入場できません。'),
      received: status('ok', '受け取ったら、保有を確認しましょう', '確認はログインしたあとに行います。'),
      failed: status('err', '購入が完了しませんでした', 'SchoolPark で請求は発生していません。販売元の画面で状況をご確認ください。'),
      recover: status('warn', '支払いは確認済みです。送付をやり直しています', '二重に請求することはありません。この注文番号のまま状況を確認できます。（運営直接販売が承認された場合のみ）')
    }[st];
    const acts = {
      external: btn('受け取った → 保有を確認', '08/linkpurchase', 'primary') + btn('販売元のページを開く ↗', '05/returned'),
      paid: btn('状況を再確認する', '07/received', 'primary') + btn('問い合わせる', '30/contact', 'ghost'),
      received: btn('ログインして保有を確認', '08/linkpurchase', 'primary'),
      failed: btn('パス一覧へ戻る', '03', 'primary') + btn('問い合わせる', '30/contact', 'ghost'),
      recover: btn('同じ注文の状況を確認', '07/received', 'primary') + btn('問い合わせる', '30/contact', 'ghost')
    }[st];
    return page(`<div class="stack-lg"><div class="stack-sm"><p class="kicker">Purchase status</p><h1 class="h1">購入の状況</h1></div>
      ${head}
      <div class="card stack">${rows([['対象', '公式パス 第一弾（見本）'], ['販売元', 'HEXA'], ['確認番号', `<span class="mono">${st === 'recover' ? 'ORD-SAMPLE-0001' : '外部手続き（SchoolPark の注文なし）'}</span>`]])}${SP.timeline(tl)}</div>
      <div class="row">${acts}</div></div>`, { w: 'mid', back: '03', backLabel: 'パス一覧' });
  });

  /* ===== 08 ログイン ===== */
  SP.def('08', 'ログイン', '認証・ID', [
    { k: 'default', l: 'ログイン方法を選ぶ' },
    { k: 'more', l: 'その他の方法（ウォレット）' },
    { k: 'linkpurchase', l: '購入後：パスとつなぐためのログイン' },
    { k: 'loading', l: '認証中' },
    { k: 'error', l: '認証エラー・通信障害' },
    { k: 'expired', l: '認証の期限切れ・再認証' }
  ], (st) => {
    const head = st === 'linkpurchase' ? `<p class="kicker">Step 1 / 2</p><h1 class="h2">購入したパスとつなぎます</h1><p class="small">まずログインします。以前 Emu forS を使っていた方は、そのときと同じ方法を選ぶと、これまでの記録がそのまま引き継がれます。</p>`
      : st === 'expired' ? `<p class="kicker">再認証</p><h1 class="h2">もう一度ログインしてください</h1><p class="small">安全のため、ログインの有効期限が切れました。入っていた City からはいったん退場しています。記録や資産は消えていません。</p>`
      : `<p class="kicker">Welcome to</p><h1 class="h2">SchoolPark にログイン</h1><p class="small">あなたの経験が、誰かの「やってみた」になって返ってくる。</p>`;
    let body;
    if (st === 'loading') body = `<div class="stack center" style="padding:24px 0"><div class="spinner" role="progressbar" aria-label="認証中"></div><p class="h3">Google で確認しています…</p><p class="small">別のウィンドウが開いた場合は、そちらで続けてください。</p>${btn('やめる', '08', 'ghost sm')}</div>`;
    else if (st === 'error') body = `${status('err', 'ログインできませんでした', '通信が不安定か、認証が取り消されました。ログイン状態は変わっていません。')}<div class="stack-sm" style="margin-top:14px">${btn('もう一度試す', '08', 'primary block')}${btn('別の方法で入る', '08/more', 'block')}${btn('アカウントを復旧する', '10', 'block ghost')}</div>`;
    else if (st === 'more') body = `<div class="stack-sm">
        <button class="auth-btn" data-go="21/sign"><span class="logo" style="background:#f6851b;color:#fff">M</span>MetaMask でログイン</button>
        <button class="auth-btn" data-go="21/sign"><span class="logo" style="background:#3b99fc;color:#fff">W</span>WalletConnect でログイン</button>
        <p class="small">ウォレットでは、所有を確かめるための署名をお願いします。署名に手数料はかかりません。送金や承認（approve）ではありません。</p>
        ${SP.keyNote()}
        ${link('← ほかの方法に戻る', '08')}</div>`;
    else body = `<div class="stack-sm">
        <button class="auth-btn line" data-go="${st === 'linkpurchase' ? '09/found' : '11/checking'}"><span class="logo">L</span>LINEで続ける</button>
        <button class="auth-btn google" data-go="08/loading"><span class="logo">G</span>Googleで続ける</button>
        <button class="auth-btn mail" data-go="09/new"><span class="logo" style="background:#fbf3df;color:var(--sp-navy)">✉</span>メールで続ける</button>
        <p class="small center">前に使ったことがある方は、<b>そのときと同じ方法</b>でログインしてください。<br>入ったあと、パスポートから別の方法を追加できます。</p>
        <div class="center">${link('その他の方法（ウォレット）で入る ▾', '08/more')}</div></div>`;
    return `<div class="auth-scene" data-screen-root>${SP.stars()}
      <div class="auth-card stack"><div class="face"><img src="${A}${st === 'error' ? 'reizo-trouble.webp' : 'reizo-wave.webp'}" alt=""></div>
        <div class="center stack-sm">${head}</div>${body}
        <hr class="divider"><p class="tiny center">ログインまたは登録することで、${link('利用規約', '30/legal')}・${link('プライバシーポリシー', '30/legal')}に同意したものとみなします。<br>ログインだけでは City に入れません。公式パスの保有確認が必要です。</p>
        <div class="center">${link('公式パスをまだお持ちでない方', '03')}</div>
      </div>${SP.ribbon(true)}</div>`;
  });

  /* ===== 09 登録・アカウント連携 ===== */
  SP.def('09', '登録・アカウント連携', '認証・ID', [
    { k: 'found', l: '既存のSchoolPark IDが見つかった' },
    { k: 'new', l: '新しく登録（重複確認つき）' },
    { k: 'duplicate', l: '重複の可能性あり' },
    { k: 'link', l: '受け取り先・ログイン方法の連携' },
    { k: 'optional', l: '任意項目（あとでもよい）' }
  ], (st) => {
    const prog = steps(['ログイン', 'IDの確認', '受け取り先', '保有確認'], st === 'link' ? 2 : st === 'optional' ? 3 : 1);
    let body;
    if (st === 'found') body = `${status('ok', 'これまでの SchoolPark ID が見つかりました', '新しいIDは作りません。この ID の Passport・活動の記録・契約をそのまま引き継ぎます。')}
      <div class="card white stack-sm">${sample()}${rows([['SchoolPark ID', `<span class="mono">${data.user.id}</span>`], ['名前', data.user.name], ['入った日', data.user.joined], ['ログイン方法', `${chip('plain', 'LINE')} ${chip('plain', 'Google')}`]])}</div>
      <div class="row">${btn('この ID で続ける', '09/link', 'primary')}${btn('自分の ID ではない', '10/mismatch', 'ghost')}</div>`;
    else if (st === 'new') body = `${status('info', '新しく登録する前に確認させてください', '以前、別のログイン方法（LINE・Google・メール・ウォレット）で Emu forS を使っていませんか？ 別に登録すると、記録や資産が別々になってしまいます。')}
      <div class="stack-sm">${btn('使っていた → その方法でログインし直す', '08', 'block')}${btn('使っていた・方法を忘れた → 復旧する', '10', 'block')}${btn('はじめて使う → 登録する', '09/optional', 'primary block')}</div>`;
    else if (st === 'duplicate') body = `${status('warn', '同じ方の ID がすでにある可能性があります', 'このメールアドレス／ウォレットは、別の SchoolPark ID の連携先として記録されています。自動ではつなぎません。')}
      <div class="card white">${rows([['見つかった ID', '<span class="mono">SP-****-****-****-0001</span>（一部のみ表示）'], ['つながっている方法', 'Google']])}</div>
      <div class="stack-sm">${btn('その方法でログインして引き継ぐ', '08', 'primary block')}${btn('心当たりがない → 復旧・照合を依頼', '10/request', 'block')}</div>`;
    else if (st === 'link') body = `<div class="stack"><p class="h3">公式パスを受け取った先をつなぎます</p>
      <div class="stack-sm" role="radiogroup" aria-label="受け取り先">
        <label class="radio-card"><input type="radio" name="l9" checked><div><b class="h3">外部ウォレット（MetaMask・WalletConnect）</b><p class="small">署名でご本人の所有を確かめます。手数料はかかりません。</p></div></label>
        <label class="radio-card"><input type="radio" name="l9"><div><b class="h3">HEXA で受け取った</b><p class="small">HEXA の保管形態に合わせた確認方法をご案内します ${chip('unk', '確認方法を調査中')}</p></div></label>
        <label class="radio-card is-off"><input type="radio" name="l9" disabled><div><b class="h3">組み込みウォレット</b><p class="small">本人が鍵を管理できる方式を選定中です ${chip('off', '準備中')}</p></div></label>
      </div>
      ${callout('key', '画面に表示される「CHES アドレス」は表示用の名義で、署名できるウォレットではありません。受け取り先には使えません。')}
      <div class="row end">${btn('あとで', '11/unknown', 'ghost')}${btn('署名してつなぐ', '21/sign', 'primary')}</div></div>`;
    else body = `<div class="stack"><p class="small">入場に必要なのは、ご本人のログインと公式パスの確認だけです。下の項目はあとで Passport から設定できます。</p>
      <label class="field"><span>表示名（任意）</span><input type="text" placeholder="例：はなこ"><span class="hint">City の中でほかの人に見える名前です</span></label>
      <label class="field"><span>ログイン方法を追加（任意）</span><select><option>あとで追加する</option><option>LINE を追加</option><option>Google を追加</option></select></label>
      <div class="row end">${btn('スキップ', '11/checking', 'ghost')}${btn('保存して保有確認へ', '11/checking', 'primary')}</div></div>`;
    return page(`<div class="stack-lg">${prog}<div class="stack-sm"><p class="kicker">SchoolPark ID</p><h1 class="h1">${st === 'link' ? '受け取り先をつなぐ' : st === 'optional' ? 'プロフィール（任意）' : 'ID の確認'}</h1></div>${body}</div>`, { w: 'narrow', back: '08' });
  });

  /* ===== 10 アカウント復旧 ===== */
  SP.def('10', 'アカウント復旧', '認証・ID', [
    { k: 'default', l: '復旧の方法を選ぶ' },
    { k: 'mismatch', l: 'ID とウォレットの名義が一致しない' },
    { k: 'request', l: '照合の依頼' },
    { k: 'sent', l: '依頼を受け付けた' }
  ], (st) => {
    let body;
    if (st === 'default') body = `<p class="lead">以前の SchoolPark ID に戻る方法を選んでください。新しい ID は作りません。</p>
      <div class="stack-sm">
        ${btn('以前のログイン方法を思い出した → ログイン', '08', 'block')}
        ${btn('ウォレットはある → 署名して照合', '21/sign', 'block')}
        ${btn('どちらも使えない → 運営に記録の照合を依頼', '10/request', 'primary block')}</div>
      ${callout('key', '<b>運営は、アカウントを強制的に復旧・付け替えたり、秘密鍵を管理したり、資産を動かしたりしません。</b>運営ができるのは、お問い合わせへの回答と記録の照合結果のお知らせです。復旧は、ご本人の認証手段とウォレットで行います。')}
      ${callout('info', 'ID に戻れることと、ウォレットの資産を動かせることは別です。ウォレットは、ご本人が用意した安全な復旧手段（ご自身で保管するシードフレーズ、本人が設定した復旧方法など）でのみ復旧できます。運営は秘密鍵を持たず、資産を強制的に取り戻すことはしません。本人確認（KYC）も秘密鍵の復旧を保証しません。')}`;
    else if (st === 'mismatch') body = `${status('warn', 'ログインした ID と、つなごうとしたウォレットが一致しません', 'このウォレットは別の SchoolPark ID につながっています。安全のため、自動では付け替えません。')}
      <div class="card white">${rows([['いまの ID', '<span class="mono">SP-****-0001</span>'], ['ウォレットのつながり先', '<span class="mono">SP-****-0042</span>'], ['ウォレット', `<span class="addr">${data.addr.ext2}</span>`]])}</div>
      <div class="stack-sm">${btn('ウォレット側の ID でログインし直す', '08', 'block')}${btn('別のウォレットを使う', '21', 'block')}${btn('運営に照合を依頼する', '10/request', 'primary block')}</div>`;
    else if (st === 'request') body = `<p class="small">わかる範囲で入力してください。運営が記録と照合し、結果（以前使っていたログイン方法など、ご本人が復旧に使える情報）をお知らせします。運営がアカウントを付け替えることはありません。秘密鍵・シードフレーズ・パスワードは入力しないでください。</p>
      ${SP.keyNote()}
      <label class="field"><span>連絡先メールアドレス</span><input type="email" placeholder="you@example.com"></label>
      <label class="field"><span>以前使っていたログイン方法</span><select><option>わからない</option><option>LINE</option><option>Google</option><option>メール</option><option>ウォレット</option></select></label>
      <label class="field"><span>覚えていること（任意）</span><textarea rows="3" placeholder="例：2026年夏ごろに参加、表示名は…"></textarea></label>
      <div class="row end">${btn('戻る', '10', 'ghost')}${btn('照合を依頼する', '10/sent', 'primary')}</div>`;
    else body = `${status('ok', '照合の依頼を受け付けました', '受付番号 REQ-SAMPLE-0001。照合の結果をメールでお知らせします。結果をもとに、ご本人の認証手段でログインしてください。運営がアカウントを強制的に復旧したり、資産を動かしたりすることはありません。')}
      <div class="row">${btn('紹介へ戻る', '02')}${btn('問い合わせ窓口', '30/contact', 'ghost')}</div>`;
    return page(`<div class="stack-lg"><div class="stack-sm"><p class="kicker">Recovery</p><h1 class="h1">アカウントの復旧</h1></div>${body}</div>`, { w: 'narrow', back: '08' });
  });

  /* ===== 11 NFT保有確認 ===== */
  SP.def('11', '公式パス保有確認', '入場', [
    { k: 'checking', l: '確認中' },
    { k: 'holder', l: '保有を確認できた' },
    { k: 'multi', l: '複数のパスを保有' },
    { k: 'nonholder', l: '保有していない（確実）' },
    { k: 'unknown', l: '確認できない（不明）' },
    { k: 'neterr', l: '通信エラー' },
    { k: 'mismatch', l: '別の ID とつながっている' }
  ], (st) => {
    const s = {
      checking: `<div class="stack center"><div class="spinner" role="progressbar" aria-label="確認中"></div>${status('wait', '公式パスを確認しています', 'つながっているウォレットと販売元の記録を照合しています。この間は入場できません。')}</div>`,
      holder: `${status('ok', '公式パスを確認できました', '第三弾（見本）。本人確認が済んでいれば City に入場できます。')}<div class="card white">${rows([['確認したパス', '公式パス 第三弾'], ['確認した先', `<span class="addr">${data.addr.ext}</span>`], ['確認した時刻', '2027/01/01 14:12（見本）']])}</div><div class="row">${btn('City に入る（本人確認済み）', '12', 'primary')}${btn('次へ：本人確認（まだの方）', '31/hold')}</div><p class="tiny">実装ではサーバーの本人確認の状態により、どちらか一方だけを表示します。</p>`,
      multi: `${status('ok', '公式パスを2枚確認できました', 'どちらか1枚で入場できます。1枚を返却しても、もう1枚が有効な間は入場できます。')}<div class="card white">${rows([['第一弾', chip('ok', '保有')], ['第三弾 限定', chip('ok', '保有')]])}</div><div class="row">${btn('City に入る（本人確認済み）', '12', 'primary')}${btn('次へ：本人確認（まだの方）', '31/hold')}</div><p class="tiny">実装ではサーバーの本人確認の状態により、どちらか一方だけを表示します。</p>`,
      nonholder: `${status('err', '公式パスが見つかりませんでした', 'つながっているウォレットと販売元の記録に、公式パスはありませんでした。')}<div class="stack-sm">${btn('公式パスを見る', '03', 'primary block')}${btn('別の受け取り先をつなぐ', '09/link', 'block')}${btn('お持ちのはずなのに見つからない', '10', 'block ghost')}</div>`,
      unknown: `${status('unk', 'いまは保有を確認できません', '「持っていない」とは判断していません。販売元の記録が取れない、または受け取り先がまだつながっていない可能性があります。確認できるまで入場はお待ちください。')}<div class="stack-sm">${btn('もう一度確認する', '11/checking', 'primary block')}${btn('受け取り先をつなぐ', '09/link', 'block')}${btn('問い合わせる', '30/contact', 'block ghost')}</div>`,
      neterr: `${status('unk', '通信エラーで確認できませんでした', '保有していないとは判断していません。通信が戻ったら、もう一度確認してください。')}<div class="row">${btn('再確認する', '11/checking', 'primary')}${btn('あとで', '13/limited', 'ghost')}</div>`,
      mismatch: `${status('warn', 'このパスは別の SchoolPark ID とつながっています', '同じ方の別 ID かもしれません。自動ではつなぎ替えません。')}<div class="stack-sm">${btn('その ID でログインし直す', '08', 'block')}${btn('照合を依頼する', '10/mismatch', 'primary block')}</div>`
    }[st];
    return page(`<div class="stack-lg">${steps(['ログイン', 'IDの確認', '受け取り先', '保有確認'], 3)}<div class="stack-sm"><p class="kicker">Official Pass</p><h1 class="h1">公式パスの確認</h1></div>${s}
      <p class="tiny">確認の結果はサーバーで判断します。画面やCity側だけで入場を許可することはありません。</p></div>`, { w: 'narrow', back: '08' });
  });

  /* ===== 12 City入場・ロード ===== */
  SP.def('12', 'City入場・ロード', '入場', [
    { k: 'loading', l: '読み込み中' },
    { k: 'failed', l: '読み込み失敗・再開' },
    { k: 'expired', l: '資格の再確認が必要' }
  ], (st) => {
    const inner = st === 'loading' ? `<img class="reizo-big" src="${A}reizo-happy.webp" alt=""><p class="h2">SchoolParkCity へ向かっています</p>
        <div class="loadbar" role="progressbar" aria-valuenow="64" aria-valuemin="0" aria-valuemax="100" aria-label="読み込み"><i style="width:64%"></i></div>
        <p class="small"><span class="num">64%</span>・街の建物を読み込んでいます（初回は時間がかかります）</p>
        <div class="row" style="justify-content:center">${btn('入場（見本：読み込み完了）', '28/1', 'primary sm')}</div>`
      : st === 'failed' ? `<img class="reizo-big" src="${A}reizo-trouble.webp" alt="">${status('err', '街の読み込みに失敗しました', '通信が途切れたか、端末のメモリが足りなかった可能性があります。入場資格はそのままです。')}
        <div class="row" style="justify-content:center">${btn('続きから読み込む', '12', 'primary')}${btn('軽い表示で入る', '12', '')}${btn('入場前の画面へ', '02', 'ghost')}</div>`
      : `<img class="reizo-big" src="${A}reizo-think.webp" alt="">${status('warn', '公式パスの確認がもう一度必要です', '確認の有効期限が切れました。確認できるまで入場はできません。')}<div class="row" style="justify-content:center">${btn('もう一度確認する', '11/checking', 'primary')}</div>`;
    return `<div class="scr" data-screen-root><div class="state-scene"><div class="state-card stack">${inner}</div></div>${SP.ribbon()}</div>`;
  });

  /* ===== 13 入場不可 ===== */
  SP.def('13', '入場不可', '入場', [
    { k: 'default', l: '公式パスなし' },
    { k: 'limited', l: 'パスなしで使える画面（限定）' },
    { k: 'revoked', l: '資格を失った（返却・移転後）' }
  ], (st) => {
    const head = st === 'revoked' ? status('warn', '公式パスが確認できなくなったため、City から退場しました', '返却・移転・連携解除などで、有効なパスがなくなりました。Passport の記録、EMUER・JPYC、SchoolPark ID はそのまま残っています。')
      : status('info', 'SchoolParkCity は公式パスをお持ちの方の街です', '無料の見学やゲスト入場はありません。公式パスを入手するか、お持ちのパスを確認してください。');
    return page(`<div class="stack-lg"><div class="center">${reizo('reizo-think.webp', st === 'revoked' ? 'またいつでも戻ってきてね。<br>記録はちゃんと残してあるよ。' : 'ここから先は、公式パスがいるんだ。<br>パスを持っていなくても、できることはあるよ。')}</div>
      ${head}
      <div class="grid2">
        <section class="card stack-sm"><h2 class="h3">入場するには</h2><div class="stack-sm">${btn('公式パスを見る', '03', 'primary block')}${btn('持っているパスを確認する', '11/checking', 'block')}${btn('受け取り先をつなぐ', '09/link', 'block')}</div></section>
        <section class="card stack-sm"><h2 class="h3">パスがなくても使えること</h2><div class="stack-sm">${btn('資産の確認と管理（Wallet）', '19/outside', 'block')}${btn('EMUER 移行の申請', '25', 'block')}${btn('既存契約の確認・解約', '30', 'block')}${btn('資産・アカウントの復旧', '10', 'block')}${btn('問い合わせ・法務', '30/contact', 'block ghost')}</div></section>
      </div>
      <p class="tiny">これらの画面では City と会員機能は表示しません。本人の情報はログインした本人だけが見られます。</p></div>`, { w: 'mid', back: '02', backLabel: '紹介' });
  });

  /* ===== 14 City共通HUD ===== */
  SP.def('14', 'City共通HUD', 'City', [
    { k: 'idle', l: '通常（パネルを閉じている）' },
    { k: 'menu', l: '既存Cityメニュー（第一工程）との関係' },
    { k: 'phase3', l: '第三工程の機能（準備中）' },
    { k: 'expired', l: 'セッション切れ（退場）' }
  ], (st) => {
    if (st === 'menu') return SP.city({ overlay: `<div class="modal-wrap" style="background:rgba(58,42,32,.25);z-index:50"><div class="modal stack-sm"><p class="kicker">City メニュー（第一工程の既存メニュー）</p><h2 class="h3">地図・立体マップ・テレポート・歩行案内・表示設定 …</h2><p class="small">メニューの中身は第一工程（Claude Code）の最新版を使います。Passport・Wallet・Pay はこのメニューの奥に入れず、右（スマホは左）の共通タブから直接開きます。</p><div class="modal-foot">${btn('閉じる', '14', 'primary')}</div></div></div>` });
    if (st === 'phase3') return SP.city({ overlay: `<div class="modal-wrap" style="background:rgba(58,42,32,.25);z-index:50"><div class="modal stack-sm">${status('off', 'Knowledge Lab は準備中です', '第三工程でこの街につながります。いまは使えません。')}<p class="small">（ギルド・クエスト・Knowledge Text・City 商店なども同様。入口の看板には「準備中」を表示し、正常に動いているように見せません）</p><div class="modal-foot">${btn('City に戻る', '14', 'primary')}</div></div></div>` });
    if (st === 'expired') return SP.city({ overlay: `<div class="modal-wrap" style="z-index:60"><div class="modal stack">${status('warn', 'ログインの有効期限が切れたため、City から退場します', '移動はできません。もう一度ログインすると、元の場所に戻れます。記録と資産はそのままです。')}<div class="modal-foot">${btn('ログインし直す', '08/expired', 'primary')}</div></div></div>` });
    return SP.city({});
  });
})(window.SP);
