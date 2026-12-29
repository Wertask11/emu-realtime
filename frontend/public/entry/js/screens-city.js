/* 15〜30：City内パネル（Passport・Wallet・Pay）、移行・返却、チュートリアル、共通状態、既存契約 */
(function (SP) {
  const { chip, status, callout, reizo, btn, link, rows, steps, A, data, sample } = SP;

  /* ===== Passport（15〜18） ===== */
  const ppTabs = (n) => `<div class="subtabs" role="tablist" aria-label="パスポートの章">
    ${[['15', 1, '私は誰なのか'], ['16', 2, '私は何をしてきたのか'], ['17', 3, '私はどんな価値を渡してきたのか']].map(([go, i, l]) => `<button class="subtab" role="tab" aria-selected="${n === i}" data-go="${go}" aria-label="${i} ${l}"><b>${i}</b><span class="lbl">${l}</span></button>`).join('')}
    <button class="subtab" role="tab" aria-selected="${n === 4}" data-go="18" aria-label="設定"><b>⚙</b><span class="lbl">設定</span></button></div>`;
  const ppHead = SP.panelHead('SchoolPark パスポート', 'SCHOOLPARK PASSPORT', true);
  const ppCity = (n, body, foot) => SP.city({ panel: 'passport', head: ppHead, subtabs: ppTabs(n), body, foot });

  SP.def('15', 'Passport 第一章「私は誰なのか」', 'Passport', [
    { k: 'default', l: '通常' },
    { k: 'kyc', l: '本人確認済みの表示と4つの状態' }
  ], (st) => ppCity(1, `<div class="stack">
      <p class="kicker">PAGE 1 · IDENTITY</p><h2 class="h2">私は誰なのか</h2>
      <div class="card cream" style="display:grid;grid-template-columns:72px minmax(0,1fr);gap:14px;align-items:center">${sample()}
        <div style="width:72px;height:88px;border:2px solid var(--sp-ink);border-radius:6px;background:#fff url(${A}reizo-happy.webp) center 60%/130% no-repeat" aria-hidden="true"></div>
        <div><p class="tiny">SCHOOLPARK ID</p><p class="mono" style="font-size:.95rem">${data.user.id}</p><button class="btn xs" type="button">番号をコピー</button></div></div>
      ${rows([['名前', data.user.name], ['入った日', data.user.joined], ['入り方', chip('plain', 'Google')], ['公式パス', `${chip('ok', '保有を確認中の期間')} <span class="small">第三弾</span>`]])}
      <hr class="divider"><p class="kicker">VERIFICATION</p><h3 class="h3">本人であること</h3>
      ${rows([['連携ログイン方法', `${chip('plain', 'Google')} ${chip('plain', 'LINE')}`], ['連携ウォレット', `${chip('ok', '署名で確認済み')} <span class="addr">${data.addr.ext}</span>`],
        ['本人確認', `${chip('ok', '本人確認済み')}<span class="tiny">本名・住所は表示しません</span>`]])}
      ${st === 'kyc' ? `<div class="card dashed stack-sm"><p class="h3">本人確認の表示（4つの状態）</p>${rows([['まだ', chip('off', 'まだ') + ' ' + btn('はじめる', '31/intro', 'xs')], ['確認中', chip('wait', '確認中')], ['本人確認済み', chip('ok', '本人確認済み')], ['確認できず', chip('err', '確認できず') + ' ' + btn('再申請', '31/reapply', 'xs')]])}<p class="tiny">ほかの利用者に見えるのは「本人確認済み」の印だけです。本名・住所・生年月日・書類の内容は、本人にもこの画面では表示しません（本人確認サービスで管理）。本人確認は秘密鍵の復旧を保証しません。</p></div>` : ''}
      <div class="row">${btn('ログイン方法を追加', '18/links', 'sm')}${btn('ウォレットを連携', '21', 'sm')}</div>
      <p class="small">追加したログイン方法は、どれで入っても同じパスポートになります。</p>
      <hr class="divider"><p class="kicker">つながる場所</p>
      <div class="grid2">${btn('<img src="' + A + 'pop-money-wallet.webp" alt="" width="28"> Wallet で資産を見る', '19', 'block')}${btn('<img src="' + A + 'pop-money-coin.webp" alt="" width="28"> Pay の履歴を見る', '24/history', 'block')}</div>
      <p class="tiny">資産と決済の情報は Wallet・Pay で扱い、パスポートには持ちません。</p></div>`,
    `<span></span>${btn('私は何をしてきたのか →', '16', 'primary sm')}`));

  SP.def('16', 'Passport 第二章「私は何をしてきたのか」', 'Passport', [
    { k: 'default', l: '通常' }, { k: 'aggregating', l: '集計中' }, { k: 'empty', l: 'まだ記録がない' }, { k: 'error', l: '取得失敗' }
  ], (st) => {
    const rec = st === 'aggregating' ? status('wait', '記録を集計しています', '件数は集計が終わってから表示します（0件とは表示しません）。')
      : st === 'empty' ? `<div class="center stack-sm">${reizo('reizo-wave.webp', 'まだ星はないけど、最初のひとつはすぐそこだよ。')}${btn('中央広場の掲示板を見る', '14', 'sm')}</div>`
      : st === 'error' ? status('unk', '記録を読み込めませんでした', '記録が消えたわけではありません。', `<div class="row" style="margin-top:8px">${btn('再読み込み', '16', 'sm')}</div>`)
      : `${rows([['投票した議題', '<span class="num">3</span>件'], ['完走したクエスト', '<span class="num">17</span>件']])}
        <article class="card white" style="padding:14px">${sample()}<div class="row">${chip('info', 'WORK', 'plain')}<span class="tiny">2026年10月11日</span></div><p class="h3" style="margin:6px 0">#002-5 実践 教材1単元（授業3回分＋確認テスト）</p><p class="tiny" style="color:var(--sp-ok)">✓ 証明書NFTを受け取り済み</p></article>`;
    return ppCity(2, `<div class="stack"><p class="kicker">PAGE 2 · JOURNEY</p><h2 class="h2">私は何をしてきたのか</h2>
      <p class="lead">SchoolPark で歩いてきた記録は、星空に残っています。ひとつの行動が、ひとつの星になります。</p>
      <button class="card" style="width:100%;text-align:left;min-height:120px;background:var(--sp-navy) url(${A}header-guild-web3.webp) 100% 34%/auto 150% no-repeat;color:#fbf3df" type="button"><b class="h3" style="color:#fbf3df">星空を見る</b><br><span class="small" style="color:#e9dfc6">Quest・探究・制作・貢献・実績</span></button>
      ${rec}</div>`, `${btn('← 私は誰なのか', '15', 'sm')}${btn('私はどんな価値を →', '17', 'primary sm')}`);
  });

  SP.def('17', 'Passport 第三章「私はどんな価値を渡してきたのか」', 'Passport', [{ k: 'default', l: '通常' }, { k: 'error', l: '取得失敗' }], (st) => ppCity(3, `<div class="stack">
      <p class="kicker">PAGE 3 · VALUE PROFILE</p><h2 class="h2">私はどんな価値を渡してきたのか</h2>
      <p class="lead">星空が「何をしてきたか」なら、ここは「その行動が、誰にどう届いたか」です。投稿の数ではなく、誰かの役に立ち、改善され、学びになった分だけが残ります。</p>
      ${st === 'error' ? status('unk', '価値プロフィールを読み込めませんでした', '記録はそのままです。時間をおいて開き直してください。') : `<div class="card soft-shu" style="min-height:120px;position:relative"><b class="h3">価値プロフィールを見る</b><p class="small" style="max-width:70%">あなたが渡した価値を見る</p><img src="${A}reizo-happy.webp" alt="" style="position:absolute;right:8px;bottom:-6px;width:100px"></div>
      ${SP.timeline([['done', '知識を届けた', '投稿・募集への回答'], ['done', '誰かの役に立った', '役に立った人／回数'], ['done', '改善された', '改善に参加／採用された改善'], ['now', '学びにつながった', '受け取った学び／学びへ昇華']])}`}
      <p class="tiny">価値・信用・お金は別のものとして扱います。ここに残高は表示しません。</p></div>`, `${btn('← 私は何をしてきたのか', '16', 'sm')}${btn('設定', '18', 'sm')}`));

  SP.def('18', 'Passport 設定', 'Passport', [
    { k: 'default', l: '公開範囲・本人情報' }, { k: 'links', l: 'ログイン方法の連携' }, { k: 'logout', l: 'ログアウトの確認' }
  ], (st) => {
    let body;
    if (st === 'links') body = `<h2 class="h2">ログイン方法</h2>${rows([['Google', chip('ok', '連携済み')], ['LINE', chip('ok', '連携済み')], ['メール', btn('追加', '08', 'xs')], ['ウォレット', `<span class="addr">${data.addr.ext}</span> ${btn('管理', '21', 'xs')}`]])}
      <p class="small">追加するときは、追加する方法でもう一度ご本人であることを確かめます。ほかの人の ID とはつながりません。</p>${btn('アカウントの復旧について', '10', 'sm ghost')}`;
    else if (st === 'logout') body = `<div class="stack">${status('info', 'ログアウトしますか？', 'City から退場し、この端末から本人の情報を消します。記録と資産はそのままです。')}<div class="row">${btn('やめる', '18', 'ghost')}${btn('ログアウトする', '02', 'primary')}</div></div>`;
    else body = `<h2 class="h2">公開範囲</h2>
      <div class="stack-sm" role="radiogroup" aria-label="プロフィールの公開範囲">
        <label class="radio-card"><input type="radio" name="v18" checked><div><b class="h3">City の住人に公開</b><p class="small">名前・アバター・完走したクエストの数</p></div></label>
        <label class="radio-card"><input type="radio" name="v18"><div><b class="h3">自分だけ</b><p class="small">ほかの人には名前だけが見えます</p></div></label></div>
      <p class="tiny">残高・ウォレットアドレス・本人情報は、設定にかかわらず共有空間に表示しません。</p>
      <hr class="divider"><h2 class="h3">本人情報</h2>${rows([['表示名', `${data.user.name} ${btn('変更', '', 'xs')}`], ['プロフィール画像', btn('変更', '', 'xs')], ['本人確認', `${chip('ok', '本人確認済み')} ${btn('詳しく', '31/verified', 'xs')}`]])}<p class="tiny">本人確認で提出した本名・住所などは公開範囲の設定にかかわらず、ほかの利用者に表示しません。</p>
      <hr class="divider"><div class="stack-sm">${btn('ログイン方法の連携', '18/links', 'block')}${btn('既存契約の確認', '30', 'block')}${btn('表示の設定（文字・動き）', '29/a11y', 'block')}${btn('ログアウト', '18/logout', 'block ghost')}</div>`;
    return ppCity(4, `<div class="stack">${body}</div>`);
  });

  /* ===== Wallet（19〜21） ===== */
  const wHead = SP.panelHead('SchoolPark Wallet', 'あなたが管理するウォレットの資産');
  const wCity = (body, foot) => SP.city({ panel: 'wallet', head: wHead, body, foot });
  const walletBar = (sel = 'ext') => `<div class="walletbar"><label class="sr-only" for="wsel">表示するウォレット</label>
    <select id="wsel"><option ${sel === 'ext' ? 'selected' : ''}>MetaMask ${data.addr.ext}</option><option>WalletConnect ${data.addr.ext2}</option></select>
    ${chip('ok', '本人の署名で確認済み')}<span class="tiny">Polygon</span></div>`;
  SP.def('19', 'Wallet 概要', 'Wallet', [
    { k: 'default', l: '資産あり（見本）' }, { k: 'partial', l: '一部取得できない（不明）' }, { k: 'nowallet', l: 'ウォレット未連携' }, { k: 'unsupported', l: '非対応のチェーン' }, { k: 'outside', l: 'City外の本人資産管理（入場資格なしでも利用可）' }
  ], (st) => {
    if (st === 'outside') return SP.page(`<div class="stack-lg">
      <div class="stack-sm"><p class="kicker">My assets</p><h1 class="h1">資産の確認と管理</h1></div>
      ${status('info', 'City に入れなくても、ご本人の資産はここで確認・管理できます', '公式パスの返却・資格の喪失・本人確認がまだの場合も使えます。City への入場資格と、資産へのアクセスは別々に扱います。')}
      <section class="card stack-sm">${sample()}<div class="row between"><h2 class="h3">つながっているウォレット</h2>${chip('info', '複数つなげます')}</div>
        ${rows([['MetaMask', `<span class="addr">${data.addr.ext}</span> ${chip('ok', '本人の署名で確認済み')}`], ['WalletConnect', `<span class="addr">${data.addr.ext2}</span> ${chip('ok', '本人の署名で確認済み')}`]])}
        <div class="row">${btn('ウォレットを追加（本人の署名）', '', 'sm')}${btn('連携を解除', '', 'sm ghost')}</div>
        <p class="tiny">連携の追加・解除は City 内の Wallet（21）と同じ処理です。解除しても資産はウォレットに残ります。</p></section>
      <section class="card stack-sm">${sample()}<h2 class="h3">資産（Polygon・チェーンから取得）</h2>
        <div><div class="asset"><span class="ic"><img src="${A}pop-money-coin.webp" alt=""></span><span><span class="nm">EMUER</span><br><span class="meta">EMUERv2</span></span><span class="amt">1,240<small>EMUER</small></span></div>
        <div class="asset"><span class="ic">JPYC</span><span><span class="nm">JPYC</span><br><span class="meta">対応トークンのみ</span></span><span class="amt">3,500<small>JPYC</small></span></div>
        <div class="asset"><span class="ic"><img src="${A}pop-blue-map.webp" alt=""></span><span><span class="nm">公式パス</span><br><span class="meta">NFT（返却・移転後は表示されません）</span></span><span class="amt">1<small>枚</small></span></div>
        <div class="asset is-claim"><span class="ic"><img src="${A}pop-money-gift.webp" alt=""></span><span><span class="nm">受け取れる報酬</span><br><span class="meta">受取資格（残高とは別）</span></span><span class="amt">120<small>受取資格</small></span></div></div>
        <p class="tiny">取得できない資産は「取得できません」と表示し、0 にしません。</p></section>
      <section class="card stack-sm"><h2 class="h3">復旧・書き出し（エクスポート）</h2>
        <ul class="rule-list"><li class="yes">外部ウォレット：書き出し・復旧は、そのウォレットの機能でご本人が行います</li>
        <li class="yes">組み込みウォレット：ご本人が書き出し・復旧できる方式だけを採用します（方式は選定中）</li>
        <li class="no">運営は秘密鍵を管理せず、資産を動かしたり、強制的に復旧したりしません</li>
        <li>本人確認（KYC）は秘密鍵の復旧を保証しません</li></ul>
        <div class="row"><button class="btn sm" disabled>組み込みウォレットを書き出す（準備中）</button>${btn('記録の照合を問い合わせる', '30/contact', 'sm ghost')}</div></section>
      <div class="row">${btn('EMUER 移行の申請', '25', '')}${btn('既存契約の確認', '30', 'ghost')}</div>
      ${SP.keyNote()}</div>`, { w: 'mid', back: '13/limited', backLabel: '戻る' });
    if (st === 'nowallet') return wCity(`<div class="stack center">${reizo('reizo-think.webp', 'まだウォレットがつながっていないよ。<br>入場や Passport はこのままでも使えるよ。')}
      ${btn('ウォレットをつなぐ', '21', 'primary')}${callout('key', 'ログイン方法から計算された「CHES アドレス」は表示用です。入金先として使わないでください。')}</div>`);
    if (st === 'unsupported') return wCity(`<div class="stack">${walletBar()}${status('warn', 'ウォレットが対応していないネットワークにつながっています', '現在のネットワーク：Ethereum（見本）。SchoolPark Wallet は Polygon の資産だけを表示します。ほかのネットワークの残高を合計しません。')}${btn('ネットワークの切り替え方', '21', 'sm')}</div>`);
    const unk = st === 'partial';
    return wCity(`<div class="stack">${walletBar()}
      ${unk ? status('unk', 'EMUER の残高を取得できませんでした', '「0」ではありません。通信が戻ったら更新してください。') : ''}
      <div>${sample()}
        <button class="asset ${unk ? 'is-unk' : ''}" data-go="20/emuer"><span class="ic"><img src="${A}pop-money-coin.webp" alt=""></span><span><span class="nm">EMUER</span><br><span class="meta">Polygon・EMUERv2</span></span><span class="amt">${unk ? '取得できません' : '1,240<small>EMUER</small>'}</span></button>
        <button class="asset" data-go="20/jpyc"><span class="ic">JPYC</span><span><span class="nm">JPYC</span><br><span class="meta">Polygon・対応トークンのみ</span></span><span class="amt">3,500<small>JPYC</small></span></button>
        <button class="asset" data-go="20/nft"><span class="ic"><img src="${A}pop-blue-map.webp" alt=""></span><span><span class="nm">公式パス</span><br><span class="meta">NFT・第三弾</span></span><span class="amt">1<small>枚</small></span></button>
        <button class="asset is-claim" data-go="20/claim"><span class="ic"><img src="${A}pop-money-gift.webp" alt=""></span><span><span class="nm">受け取れる報酬</span><br><span class="meta">まだウォレットに入っていません</span></span><span class="amt">120<small>受取資格</small></span></button>
      </div>
      <div class="row between"><span class="tiny">最終更新 14:12（見本）・チェーンから取得</span>${btn('更新', '19', 'xs')}</div>
      <hr class="divider"><h3 class="h3">最近の動き</h3>
      <ul class="hist"><li><span class="t">Pay：City商店（見本）</span><span class="a">−300 EMUER</span><span class="d">2027/01/01・確定</span></li><li><span class="t">報酬の受け取り</span><span class="a">+120 EMUER</span><span class="d">2026/12/20・確定</span></li></ul>
      <p class="tiny">送金・交換の機能はありません（EMUER の現行の仕組みに合わせています）。</p></div>`,
      `${btn('ウォレットの管理', '21', 'sm')}${btn('支払い履歴', '24/history', 'sm ghost')}`);
  });

  SP.def('20', 'Wallet 資産詳細', 'Wallet', [
    { k: 'emuer', l: 'EMUER' }, { k: 'jpyc', l: 'JPYC' }, { k: 'nft', l: '公式パスNFT' }, { k: 'claim', l: '受け取れる報酬（受取資格）' }, { k: 'error', l: '取得エラー' }, { k: 'rejected', l: '署名を拒否した' }
  ], (st) => {
    const back = `${btn('← 概要', '19', 'sm')}`;
    const m = {
      emuer: `<p class="kicker">EMUER</p><p class="big-amount">1,240<small>EMUER</small></p>${sample()}${rows([['ネットワーク', 'Polygon'], ['トークン', 'EMUERv2（現行コントラクト）'], ['ウォレット', `<span class="addr">${data.addr.ext}</span>`], ['できること', 'Pay での支払い・既存の交換'], ['できないこと', '自由な送金・取引所での交換']])}${callout('info', '受け取れる報酬（受取資格）は、この残高に含めていません。')}`,
      jpyc: `<p class="kicker">JPYC</p><p class="big-amount">3,500<small>JPYC</small></p>${sample()}${rows([['ネットワーク', 'Polygon'], ['トークン', '対応している JPYC のみ（旧トークンは対象外）'], ['ウォレット', `<span class="addr">${data.addr.ext}</span>`]])}<p class="small">JPYC での支払いは、ご自身のウォレットで署名して行います。</p>`,
      nft: `<p class="kicker">公式パス</p><h2 class="h2">SchoolPark 公式パス 第三弾</h2>${sample()}${rows([['保有の確認', chip('ok', '確認済み')], ['ネットワーク', 'Polygon'], ['コントラクト', '<span class="mono" style="font-size:.8rem">第一弾・第三弾：HEXA NFT MATIC 0xC333…2Dab／第二弾：0x20a3…c2db</span>'], ['Token ID', '<span class="mono">保有確認時にチェーンから取得（見本では表示しない）</span>'], ['入場資格', chip('ok', '有効')]])}${btn('返却について', '27', 'sm ghost')}`,
      claim: `<p class="kicker">受け取れる報酬</p><p class="big-amount">120<small>受取資格</small></p>${status('info', 'まだウォレットに入っていない報酬です', '受け取り手続きをするとウォレットの EMUER になります。受け取るまでは残高として数えません。')}${rows([['受け取り期限', '表示は現行の仕組みに従う（見本）'], ['受け取り手数料', 'ガス代の扱いを確認中']])}<button class="btn" disabled>受け取る（第三工程で接続）</button>`,
      error: status('unk', '資産を取得できませんでした', 'ネットワークの応答がありません。残高が 0 になったわけではありません。', `<div class="row" style="margin-top:8px">${btn('もう一度取得', '20/emuer', 'sm')}</div>`),
      rejected: status('info', '署名がキャンセルされました', 'ウォレットで「拒否」が選ばれたため、何も変更していません。', `<div class="row" style="margin-top:8px">${btn('もう一度署名する', '21/sign', 'sm')}${btn('やめる', '19', 'sm ghost')}</div>`)
    }[st];
    return wCity(`<div class="stack">${m}</div>`, `${back}${btn('更新', '20/' + st, 'sm ghost')}`);
  });

  SP.def('21', 'Wallet 連携・管理', 'Wallet', [
    { k: 'default', l: 'ウォレットの選択' }, { k: 'sign', l: '所有確認の署名' }, { k: 'linked', l: '連携できた' }, { k: 'unlink', l: '連携の解除' }, { k: 'ches', l: '表示用アドレスの注意' }
  ], (st) => {
    const m = {
      default: `<h2 class="h2">ウォレットをつなぐ</h2>${SP.keyNote()}
        <div class="stack-sm">
          <button class="asset" data-go="21/sign"><span class="ic" style="background:#f6851b;color:#fff">M</span><span><span class="nm">MetaMask</span><br><span class="meta">ブラウザ拡張・アプリ</span></span><span class="amt">${chip('ok', '対応')}</span></button>
          <button class="asset" data-go="21/sign"><span class="ic" style="background:#3b99fc;color:#fff">W</span><span><span class="nm">WalletConnect</span><br><span class="meta">スマホのウォレットアプリ</span></span><span class="amt">${chip('ok', '対応')}</span></button>
          <div class="asset is-unk" aria-disabled="true"><span class="ic">内</span><span><span class="nm">組み込みウォレット</span><br><span class="meta">本人だけが署名・復旧できる方式を技術選定中</span></span><span class="amt">${chip('off', '準備中')}</span></div></div>
        <p class="tiny">複数のウォレットをつなげます。つながっているウォレット：${data.addr.ext}・${data.addr.ext2}（見本）</p>
        <div class="row">${btn('連携を解除する', '21/unlink', 'sm ghost')}${btn('表示用アドレスについて', '21/ches', 'sm ghost')}</div>`,
      sign: `<h2 class="h2">所有を確かめる署名</h2>
        <div class="quote"><dl>${[['署名の目的', 'SchoolPark ID とこのウォレットをつなぐ'], ['サイト', 'schoolpark（正規ドメイン・TBD）'], ['ネットワーク', 'Polygon'], ['有効期限', '5分（見本）'], ['手数料', 'かかりません']].map(([a, b]) => `<div class="qrow"><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl></div>
        ${status('wait', 'ウォレットの画面で署名してください', '送金や承認（approve）ではありません。表示された文と上の内容が同じか確かめてください。')}
        <div class="row">${btn('署名した（見本）', '21/linked', 'primary')}${btn('拒否した（見本）', '20/rejected', 'ghost')}</div>`,
      linked: `${status('ok', 'ウォレットをつなぎました', `${data.addr.ext} を本人のウォレットとして確認しました。`)}${btn('公式パスを確認する', '11/checking', 'primary')}${btn('Wallet を見る', '19')}`,
      unlink: `${status('warn', `${data.addr.ext2} の連携を解除しますか？`, 'このウォレットの資産は Wallet に表示されなくなります。資産そのものはウォレットに残ります。このウォレットの公式パスで入場していた場合、ほかに有効なパスがなければ City から退場します。')}<div class="row">${btn('やめる', '21', 'ghost')}${btn('解除する', '21', 'primary')}</div>`,
      ches: `${status('warn', '表示用アドレスは入金先ではありません', 'ログイン方法から計算された「CHES アドレス」には、署名できる鍵がありません。ここに資産を送ると取り出せない可能性があります。')}${rows([['表示用（CHES）', `<span class="addr">${data.addr.ches}</span> ${chip('err', '入金不可')}`], ['本人のウォレット', `<span class="addr">${data.addr.ext}</span> ${chip('ok', '署名可')}`]])}`
    }[st];
    return wCity(`<div class="stack">${m}</div>`, `${btn('← 概要', '19', 'sm')}<span class="panel-esc">Esc／もう一度タブで閉じる</span>`);
  });

  /* ===== Pay（22〜24） ===== */
  const pHead = SP.panelHead('SchoolPark Pay', '支払い');
  const pCity = (body, foot) => SP.city({ panel: 'pay', head: pHead, body, foot });
  const product = `<div class="card white" style="padding:14px">${sample()}<div class="row"><img src="${A}pop-money-gift.webp" alt="" width="48"><div><p class="h3">City 商店：ノート（見本の商品）</p><p class="tiny">支払先：SchoolPark 運営（見本）</p></div></div></div>`;
  SP.def('22', 'Pay 支払い方法の選択', 'Pay', [
    { k: 'default', l: '方法を選ぶ' }, { k: 'insufficient', l: '残高不足' }, { k: 'limited', l: 'この商品で使える方法が限られる' }, { k: 'none', l: 'Pay の入口（商品未選択）' }
  ], (st) => {
    if (st === 'none') return pCity(`<div class="stack center">${reizo('reizo-wave.webp', 'お店や施設で「Pay で払う」を押すと、ここに支払いが出てくるよ。')}${btn('支払い履歴を見る', '24/history')}${btn('返金の状況', '24/refund', 'ghost')}</div>`);
    const ins = st === 'insufficient';
    const lim = st === 'limited';
    return pCity(`<div class="stack">${product}
      <h2 class="h3">支払い方法</h2>
      <div class="stack-sm" role="radiogroup" aria-label="支払い方法">
        <label class="radio-card ${ins ? 'is-off' : ''}"><input type="radio" name="p22" ${ins ? 'disabled' : 'checked'}><div><b class="h3">EMUER　<span class="num">300</span> EMUER</b><p class="small">${ins ? '残高が足りません（あと 60 EMUER）' : 'ウォレット残高 1,240 EMUER・Polygon'}</p></div></label>
        ${lim ? '' : `<label class="radio-card"><input type="radio" name="p22" ${ins ? 'checked' : ''}><div><b class="h3">JPYC　<span class="num">330</span> JPYC</b><p class="small">ご自身のウォレットで署名・Polygon</p></div></label>
        <label class="radio-card"><input type="radio" name="p22"><div><b class="h3">日本円　<span class="num">330</span> 円</b><p class="small">決済事業者の画面でカード払い（カード情報は保存しません）</p></div></label>`}
      </div>
      ${lim ? callout('info', 'この商品は EMUER でのみ支払えます。使えない方法は表示していません。') : ''}
      ${ins ? status('warn', 'EMUER の残高が足りません', 'ほかの方法を選ぶか、あとで支払ってください。EMUER を買う・交換する機能はありません。') : ''}
      <p class="tiny">金額はそれぞれの方法で別に決まっています。運営が勝手に換算レートを決めることはありません。</p></div>`,
      `${btn('やめる', '14', 'sm ghost')}${btn('確認へ', '23', 'primary sm')}`);
  });

  SP.def('23', 'Pay 決済確認', 'Pay', [
    { k: 'default', l: '内容の確認・本人承認' }, { k: 'sign', l: '署名を待っている' }, { k: 'expired', l: '見積もりの期限切れ' }
  ], (st) => {
    const q = `<div class="quote"><dl>${[['商品', 'City 商店：ノート ×1'], ['支払う資産', 'EMUER'], ['ネットワーク', 'Polygon'], ['支払先', 'SchoolPark 運営（コントラクトの交換機能）'], ['手数料', '0 EMUER'], ['ガス代', '約 0.01 POL（ウォレットで表示・見本）'], ['注文番号', 'ORD-SAMPLE-0002']].map(([a, b]) => `<div class="qrow"><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl><div class="qtotal">お支払い<b>300 EMUER</b></div></div>`;
    if (st === 'expired') return pCity(`<div class="stack">${status('warn', '見積もりの期限が切れました', 'まだ支払いは行われていません。新しい見積もりを作り直します。')}${btn('見積もりを作り直す', '23', 'primary')}</div>`);
    if (st === 'sign') return pCity(`<div class="stack">${q}${status('wait', 'ウォレットで署名してください', '署名すると支払いが始まります。この画面を閉じても、同じ注文の状況をあとで確認できます。')}
      <div class="row">${btn('署名した（見本）', '24/processing', 'primary')}${btn('拒否した（見本）', '24/canceled', 'ghost')}</div></div>`, `${btn('状況を確認', '24/processing', 'sm ghost')}`);
    return pCity(`<div class="stack">${steps(['方法', '確認', '署名', '完了'], 1)}${q}
      <div class="row between"><span class="timer">あと 4:32 有効</span><span class="tiny">見本</span></div>
      <label class="check"><input type="checkbox" data-enables="pay-go">金額・資産・ネットワーク・支払先・手数料を確認しました</label></div>`,
      `${btn('← 戻る', '22', 'sm ghost')}<button class="btn primary sm" id="pay-go" data-go="23/sign" disabled>署名して支払う</button>`);
  });

  SP.def('24', 'Pay 結果・履歴', 'Pay', [
    { k: 'processing', l: '処理中' }, { k: 'success', l: '支払い完了' }, { k: 'failed', l: '失敗' }, { k: 'canceled', l: '取消' }, { k: 'reconcile', l: '照合中（要確認）' },
    { k: 'history', l: '注文・決済の履歴' }, { k: 'refund', l: '返金の状況' }, { k: 'receipt', l: '領収情報' }
  ], (st) => {
    const ord = rows([['注文番号', '<span class="mono">ORD-SAMPLE-0002</span>'], ['金額', '300 EMUER'], ['ネットワーク', 'Polygon']]);
    const m = {
      processing: `${status('wait', '支払いを処理しています', 'ネットワークでの確定を待っています。もう一度支払わないでください。')}${ord}${btn('同じ注文の状況を確認', '24/success', 'primary block')}<p class="tiny">通信が切れても、新しい注文は作りません。この注文番号のまま確認できます。</p>`,
      success: `<div class="center">${reizo('reizo-happy.webp', 'お支払いが確定したよ。ありがとう！')}</div>${status('ok', '支払いが確定しました', 'ネットワークで確定したことをサーバーで確認しました。')}${ord}<div class="row">${btn('領収情報', '24/receipt', 'sm')}${btn('City に戻る', '14', 'primary sm')}</div>`,
      failed: `${status('err', '支払いが完了しませんでした', '資産は動いていません（確定前に止まりました）。')}${ord}<div class="row">${btn('同じ注文でやり直す', '23', 'primary sm')}${btn('問い合わせる', '30/contact', 'sm ghost')}</div>`,
      canceled: `${status('info', '支払いを取り消しました', '署名が拒否されたため、何も支払われていません。')}${btn('方法を選び直す', '22', 'sm')}`,
      reconcile: `${status('unk', '支払いの結果を照合しています', 'ネットワークの結果とお店の記録が一致するか確認中です。成功・失敗はまだ決まっていません。二重に支払わないでください。')}${ord}${btn('同じ注文の状況を確認', '24/processing', 'primary block')}`,
      history: `<h2 class="h3">注文・決済の履歴</h2>${sample()}<ul class="hist">
        <li><span class="t">City 商店：ノート</span><span class="a">300 EMUER</span><span class="d">2027/01/01 ${chip('ok', '確定')}</span></li>
        <li><span class="t">イベントチケット（見本）</span><span class="a">1,000 円</span><span class="d">2026/12/24 ${chip('wait', '処理中')}</span></li>
        <li><span class="t">ワークショップ（見本）</span><span class="a">500 JPYC</span><span class="d">2026/12/10 ${chip('info', '返金済み')}</span></li>
        <li><span class="t">ステッカー（見本）</span><span class="a">50 EMUER</span><span class="d">2026/12/01 ${chip('unk', '照合中')}</span></li></ul>`,
      refund: `<h2 class="h3">返金の状況</h2>${SP.timeline([['done', '返金の受付', '2026/12/11'], ['done', '確認', '引き渡し前の注文'], ['now', '返金の処理中', '元の支払い方法へ'], ['', '完了']])}<p class="tiny">返金できる条件は、支払い方法と商品の既存の決まりに従います。</p>`,
      receipt: `<h2 class="h3">領収情報</h2>${sample()}${rows([['注文番号', '<span class="mono">ORD-SAMPLE-0002</span>'], ['日時', '2027/01/01 14:30'], ['商品', 'City 商店：ノート ×1'], ['金額', '300 EMUER'], ['支払先', 'SchoolPark 運営'], ['取引の記録', '<span class="mono">0xabc…（見本）</span>']])}`
    }[st];
    return pCity(`<div class="stack">${m}</div>`, `${btn('履歴', '24/history', 'sm ghost')}${btn('返金', '24/refund', 'sm ghost')}`);
  });

  /* ===== 25 EMUER移行告知 ===== */
  SP.def('25', 'EMUER移行のお知らせ', '移行・返却', [{ k: 'default', l: '告知・おわび' }, { k: 'faq', l: 'よくある質問' }], (st) => SP.page(`<div class="stack-lg">
      <div class="stack-sm"><p class="kicker">お知らせ（案・未公表）</p><h1 class="h1">EMUER の表示と受け取り方が変わります</h1></div>
      <div class="card stack">${reizo('reizo-trouble.webp', 'ご不便をおかけして、ほんとうにごめんなさい。')}
        <p class="lead">これまで Emu forS の中で表示していた EMUER（オフチェーンの記録）は、新しい SchoolPark では使えなくなります。お持ちの記録は消しません。運営の記録と照合し、ご本人が管理するウォレットへ移す手続きをご案内します。</p></div>
      ${st === 'faq' ? `<section class="card stack-sm"><h2 class="h3">よくある質問</h2>${rows([['公式パスがなくても申請できますか', 'はい、できます'], ['証拠の画像は必要ですか', '運営の記録で確認できれば不要です'], ['申請期間はいつまで？', '30日間です（開始日はお知らせします）。配布はその後も続きます'], ['期限を過ぎたら？', '事情がある遅れは個別に確認します'], ['手数料はかかりますか', '移行・配布の手数料（ガス代）は原則運営が負担します'], ['秘密鍵を送る必要は？', 'ありません。絶対に送らないでください']])}</section>` : ''}
      <div class="grid2">
        <section class="card stack-sm"><h2 class="h3">対象になる方</h2><ul class="rule-list"><li>Emu forS でオフチェーンの EMUER の記録がある方</li><li class="yes">公式パスをお持ちでない方も申請できます</li><li>すでにウォレットにある EMUER（オンチェーン）はそのままです</li></ul></section>
        <section class="card stack-sm"><h2 class="h3">移行の決まり</h2>${rows([['申請期間', `30日間 ${chip('info', '決定')}<span class="tiny">開始日は未確定</span>`], ['配布が終わる時期', `申請期間とは別 ${chip('unk', '未確定')}`], ['移行の比率', `原則 1:1 ${chip('info', '原資の確認が条件')}`], ['手数料（ガス代）', `原則 運営が負担 ${chip('info', '決定')}`]])}<p class="tiny">申請期間（30日間）が終わってからも、配布は順番に続きます。配布できる量に月ごとの上限があるため、時期が分かれる場合があります。勝手に減らすことはしません。</p></section>
      </div>
      ${SP.keyNote()}
      <div class="row">${btn('自分の記録を確認して申請する', '26/target', 'primary')}${btn('よくある質問', '25/faq')}${btn('問い合わせ', '30/contact', 'ghost')}</div></div>`, { w: 'mid', back: '02' }));

  /* ===== 26 EMUER移行申請 ===== */
  const mSteps = ['対象', '照合', '本人', '受取先', '申請'];
  SP.def('26', 'EMUER移行申請', '移行・返却', [
    { k: 'target', l: '1 対象の確認' }, { k: 'balance', l: '2 旧残高の照合' }, { k: 'balance-unk', l: '2 旧残高を取得できない' }, { k: 'balance-zero', l: '2 旧残高が 0' },
    { k: 'identity', l: '3 本人確認' }, { k: 'receiver', l: '4 受取先の確認' }, { k: 'submit', l: '5 申請内容の確認' },
    { k: 's-accepted', l: '状況：受付' }, { k: 's-review', l: '状況：審査中' }, { k: 's-info', l: '状況：追加情報の依頼' }, { k: 's-returned', l: '状況：差戻し' },
    { k: 's-appeal', l: '状況：異議申立て' }, { k: 's-waiting', l: '状況：配布待ち' }, { k: 's-done', l: '状況：移行完了' }
  ], (st) => {
    const statusTL = (now) => {
      const L = [['受付', ''], ['照合・審査', ''], ['配布待ち', '申請期間（30日間）とは別。月ごとの上限により順番に配布（手数料は原則運営負担）'], ['チェーンで確定', ''], ['完了', '']];
      return SP.timeline(L.map(([t, d], i) => [i < now ? 'done' : i === now ? 'now' : '', t, d]));
    };
    const S = {
      target: `${SP.steps(mSteps, 0)}${status('info', '申請の前に、対象を確かめます', 'ログイン中の SchoolPark ID の記録を確認します。')}${rows([['SchoolPark ID', `<span class="mono">${data.user.id}</span>`], ['公式パス', '申請には不要です']])}<div class="row end">${btn('記録を照合する', '26/balance', 'primary')}</div>`,
      balance: `${SP.steps(mSteps, 1)}<div class="card white stack-sm">${sample()}<p class="kicker">運営の記録</p><p class="big-amount">2,480<small>EMUER（旧・オフチェーン）</small></p>
        ${rows([['まだ変換していない分', '2,480'], ['すでに変換した分', '600（対象外・ウォレットに反映済み）'], ['旧トークン（チェーン上）', '別扱い・自動では含めません'], ['移行の見込み', `2,480 EMUER ${chip('info', '原則1:1・原資の確認後に確定')}`]])}</div>
        <div class="row end">${btn('記録が違う', '26/s-appeal', 'ghost')}${btn('この内容で進む', '26/identity', 'primary')}</div>`,
      'balance-unk': `${SP.steps(mSteps, 1)}${status('unk', '旧残高をいまは取得できません', '「0」ではありません。記録の照合ができ次第お知らせします。この状態でも申請の受付はできます。')}<div class="row">${btn('もう一度照合する', '26/balance', 'sm')}${btn('照合待ちで申請する', '26/identity', 'primary sm')}</div>`,
      'balance-zero': `${SP.steps(mSteps, 1)}${status('info', '運営の記録では、移行の対象になる残高は 0 です', '記録を確認できたうえでの 0 です。お持ちの記録と違う場合は、異議を申し立てられます。')}<div class="row">${btn('記録と違う（異議・証拠の提出）', '26/s-appeal', 'primary sm')}${btn('終わる', '02', 'sm ghost')}</div>`,
      identity: `${SP.steps(mSteps, 2)}${status('ok', 'ログインでご本人を確認しました', 'Google（見本）でログイン中の ID と、記録の ID が一致しています。')}<p class="small">本人確認書類の提出はありません。秘密鍵・シードフレーズは求めません。</p><div class="row end">${btn('戻る', '26/balance', 'ghost')}${btn('次へ', '26/receiver', 'primary')}</div>`,
      receiver: `${SP.steps(mSteps, 3)}<h2 class="h3">受け取るウォレット</h2><label class="radio-card"><input type="radio" checked><div><b class="h3">MetaMask <span class="addr">${data.addr.ext}</span></b><p class="small">${chip('ok', '署名で所有を確認済み')}</p></div></label>
        ${callout('key', '表示用の CHES アドレスは選べません。受け取りには、ご自身が署名できるウォレットが必要です。')}<div class="row end">${btn('別のウォレットをつなぐ', '21', 'ghost')}${btn('次へ', '26/submit', 'primary')}</div>`,
      submit: `${SP.steps(mSteps, 4)}<div class="quote"><dl>${[['ID', data.user.id], ['対象の記録', '2,480 EMUER（旧）'], ['移行の見込み', '2,480 EMUER（原則1:1・原資確認後に確定）'], ['受け取り先', data.addr.ext], ['手数料（ガス代）', '原則 運営負担'], ['配布', '申請期間後も順番に配布・上限により分けて配布する場合あり']].map(([a, b]) => `<div class="qrow"><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl></div>
        <label class="check"><input type="checkbox" data-enables="mig-go">比率は原資の確認後に確定すること、配布は申請期間と別に順番に行われ、分けて配布される場合があることを確認しました</label>
        <div class="row end">${btn('戻る', '26/receiver', 'ghost')}<button class="btn primary" id="mig-go" data-go="26/s-accepted" disabled>申請する</button></div>`,
      's-accepted': `${status('ok', '申請を受け付けました', '申請番号 MIG-SAMPLE-0001。同じ記録で二重に申請はできません。')}${statusTL(0)}`,
      's-review': `${status('wait', '運営の記録と照合しています', '通常、追加の提出は不要です。')}${statusTL(1)}`,
      's-info': `${status('warn', '追加の情報をお願いします', '記録の一部（2026年5月分）が運営の記録と一致しませんでした。お手元の画面の画像など、わかるものがあれば添付してください。')}<label class="field"><span>補足の画像（任意）</span><input type="text" value="ファイルを選ぶ（見本）" readonly></label>${btn('送る', '26/s-review', 'primary')}`,
      's-returned': `${status('err', '申請を差し戻しました', '受け取り先のウォレットの署名が確認できませんでした。受け取り先をつなぎ直して、もう一度送ってください。')}${btn('受け取り先をつなぎ直す', '26/receiver', 'primary')}`,
      's-appeal': `<h2 class="h3">異議申立て</h2><p class="small">運営の記録とお手元の記録が違う場合にお送りください。期限を過ぎていても、事情があれば個別に確認します。</p><label class="field"><span>違うと思う内容</span><textarea rows="3"></textarea></label><label class="field"><span>証拠（任意・運営の記録で確認できない場合のみ）</span><input type="text" value="ファイルを選ぶ（見本）" readonly></label>${SP.keyNote()}${btn('送る', '26/s-review', 'primary')}`,
      's-waiting': `${status('wait', '配布を待っています', '今月の配布上限に達したため、来月に残りを配布します（見本）。減らすことはしません。')}${rows([['配布済み', '1,200 EMUER'], ['配布待ち', '1,280 EMUER']])}${statusTL(2)}`,
      's-done': `<div class="center">${reizo('reizo-happy.webp', '移行が終わったよ。待たせてごめんね。')}</div>${status('ok', '移行が完了しました', '2,480 EMUER をウォレットで確認できます。')}${statusTL(5)}${btn('Wallet で見る', '19', 'primary')}`
    }[st];
    return SP.page(`<div class="stack-lg"><div class="stack-sm"><p class="kicker">EMUER Migration</p><h1 class="h1">EMUER 移行の申請</h1></div><div class="stack">${S}</div></div>`, { w: 'narrow', back: '25', backLabel: 'お知らせ' });
  });

  /* ===== 27 公式パス返却 ===== */
  SP.def('27', '公式パス返却', '移行・返却', [
    { k: 'off', l: '本番：準備中（実行不可）' }, { k: 'select', l: '設計案：パスを選ぶ' }, { k: 'terms', l: '設計案：条件・資格喪失の説明' }, { k: 'confirm', l: '設計案：本人承認・署名' },
    { k: 'processing', l: '設計案：処理中（取消可能まで）' }, { k: 'done', l: '設計案：返却完了' }
  ], (st) => {
    const rs = ['選ぶ', '条件', '確認・署名', '処理', '完了'];
    const S = {
      off: `${status('off', '公式パスの返却は準備中です', '返却の条件・法的な確認が終わるまで、手続きはできません。決まり次第お知らせします。')}<p class="small">返却しても、SchoolPark ID・Passport の記録・EMUER・JPYC はなくなりません。</p><div class="row">${btn('問い合わせる', '30/contact')}${btn('設計案を見る', '27/select', 'ghost')}</div>`,
      select: `${SP.steps(rs, 0)}<div class="design-only stack-sm" style="padding-top:14px"><label class="radio-card"><input type="radio" name="r27" checked><div><b class="h3">公式パス 第一弾</b><p class="small">Polygon・保有確認済み</p></div></label><label class="radio-card"><input type="radio" name="r27"><div><b class="h3">公式パス 第三弾 限定</b><p class="small">Polygon・保有確認済み</p></div></label>${btn('次へ', '27/terms', 'primary')}</div>`,
      terms: `${SP.steps(rs, 1)}<div class="design-only stack" style="padding-top:14px"><div class="card white stack-sm"><h2 class="h3">返却するとどうなるか</h2><ul class="rule-list">
        <li class="no">このパスでの入場資格がなくなります（ほかに有効なパスがあれば入場できます）</li>
        <li class="yes">SchoolPark ID・Passport の記録・EMUER・JPYC は残ります</li>
        <li>買い取り・返金はありません（法律で認められる権利・以前のお約束は除く）${chip('unk', '法務確認中')}</li>
        <li>返却先・費用（ガス代）：${chip('unk', '確定後に表示')}</li>
        <li>返却後も、ご本人の資産は City 外の「資産の確認と管理」（19/outside）で確認・書き出しできます</li>
        <li>第一弾の HEXA 販売ページには「転売禁止」の記載があります（2026-12-13 確認）。運営への返却との関係は法務確認中です</li></ul></div>${btn('理解して次へ', '27/confirm', 'primary')}</div>`,
      confirm: `${SP.steps(rs, 2)}<div class="design-only stack" style="padding-top:14px"><div class="quote"><dl>${[['返却するパス', '公式パス 第一弾'], ['返却先', 'SchoolPark 運営のウォレット（TBD）'], ['ネットワーク', 'Polygon'], ['ガス代', '確定後に表示']].map(([a, b]) => `<div class="qrow"><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl></div>
        <label class="check"><input type="checkbox" data-enables="ret-go">入場資格がなくなること、返金がないことを確認しました</label><button class="btn primary" id="ret-go" data-go="27/processing" disabled>署名して返却する</button></div>`,
      processing: `${SP.steps(rs, 3)}${status('wait', '返却を処理しています', '署名前なら取り消せます。ネットワークに送ったあとは取り消せません。')}${SP.timeline([['done', '申請'], ['done', '署名'], ['now', 'ネットワークで確定待ち'], ['', '資格の更新']])}`,
      done: `${SP.steps(rs, 4)}${status('ok', '返却が完了しました', '入場資格を更新しました。ほかに有効なパスがないため、City には入れません。記録と資産はそのままです。')}<div class="row">${btn('資産の確認と管理', '19/outside', 'primary')}${btn('Passport を見る（限定表示）', '13/revoked')}${btn('EMUER 移行の申請', '25', 'ghost')}</div>`
    }[st];
    return SP.page(`<div class="stack-lg"><div class="stack-sm"><p class="kicker">Return</p><h1 class="h1">公式パスの返却</h1></div>${st !== 'off' ? callout('tbd', '<b>設計のみ・未承認</b>：本番では「準備中（実行不可）」の表示だけになります。') : ''}<div class="stack">${S}</div></div>`, { w: 'narrow', back: '02' });
  });

  /* ===== 28 初回チュートリアル ===== */
  const T = [
    ['SchoolParkCity へようこそ', 'ぼくは冷蔵庫くん。この街の案内係だよ。いつでも「スキップ」で終われるよ。', null, 'reizo-wave.webp'],
    ['中央広場', 'ここが街のまんなか。迷ったらここに戻ってこよう。', { l: 30, t: 30, w: 40, h: 40 }, 'reizo-happy.webp'],
    ['移動する', 'スマホは右下のスティック、PCは WASD か矢印キーで歩いてみよう。', { r: 3, b: 6, w: 22, h: 20, sp: 1 }, 'reizo-wave.webp'],
    ['視点を変える', '画面をドラッグすると、まわりを見わたせるよ。', { l: 20, t: 20, w: 60, h: 40 }, 'reizo-think.webp'],
    ['看板を操作する', '看板の前で押すと、施設の説明が開くよ。', { l: 32, t: 36, w: 34, h: 18 }, 'reizo-happy.webp'],
    ['City 立体マップを見る', 'メニューから、街ぜんたいを立体で見られるよ。', { r: 1, t: 1, w: 9, h: 9 }, 'reizo-think.webp'],
    ['地図を開く', '地図で行きたい場所を探そう。', { r: 1, t: 1, w: 9, h: 9 }, 'reizo-think.webp'],
    ['テレポートする', '地図の場所を選ぶと、すぐに移動できるよ。', { r: 1, t: 1, w: 9, h: 9 }, 'reizo-happy.webp'],
    ['歩行案内を使う', '行き先を選ぶと、足あとが道を教えてくれるよ。', { l: 30, t: 55, w: 40, h: 25 }, 'reizo-wave.webp'],
    ['Passport を開く', '光っている「Passport」を押してみよう。あなたの記録帳だよ。もう一度押すと閉じるよ。', 'passport', 'reizo-happy.webp'],
    ['Wallet を開く', '「Wallet」を押してみよう。あなたのウォレットの資産を見られるよ。練習では本物の資産は使わないよ。', 'wallet', 'reizo-think.webp'],
    ['Pay を開く', '「Pay」を押してみよう。お店での支払いの画面だよ。練習なので支払いはしないよ。', 'pay', 'reizo-wave.webp'],
    ['プロフィール（必要なら）', '名前や画像はあとで Passport から変えられるよ。いまはしなくても大丈夫。', null, 'reizo-think.webp'],
    ['自由に探検しよう', 'これで案内はおしまい。メニューの「チュートリアル」からいつでも見直せるよ。', null, 'reizo-happy.webp']
  ];
  SP.def('28', '初回チュートリアル', 'City', [...T.map((t, i) => ({ k: String(i + 1), l: `${i + 1} ${t[0]}` })), { k: 'paused', l: '中断・再開' }, { k: 'replay', l: 'もう一度見る（メニュー）' }], (st) => {
    if (st === 'paused') return SP.city({ overlay: `<div class="coach" style="left:50%;top:50%;transform:translate(-50%,-50%)">${reizo('reizo-think.webp', '案内をお休みしているよ。続きは「8 テレポート」からだよ。', 'sm')}<div class="row" style="margin-top:12px">${btn('続きから', '28/8', 'primary sm')}${btn('最初から', '28/1', 'sm')}${btn('終わる', '14', 'sm ghost')}</div></div>` });
    if (st === 'replay') return SP.city({ overlay: `<div class="modal-wrap" style="background:rgba(58,42,32,.25)"><div class="modal stack-sm"><p class="kicker">City メニュー ＞ チュートリアル</p><h2 class="h3">もう一度見たい項目を選ぶ</h2><div class="grid2">${T.map((t, i) => btn(`${i + 1} ${t[0]}`, '28/' + (i + 1), 'xs block')).join('')}</div><div class="modal-foot">${btn('閉じる', '14', 'primary')}</div></div></div>` });
    const i = Math.max(1, Math.min(T.length, +st || 1)) - 1;
    const [title, text, hole, img] = T[i];
    const panel = typeof hole === 'string' ? hole : '';
    let holeHtml = '';
    if (hole && typeof hole === 'object') holeHtml = `<div class="coach-hole ${hole.sp ? 'sp-only' : ''}" style="${hole.l != null ? 'left:' + hole.l + '%;' : ''}${hole.r != null ? 'right:' + hole.r + '%;' : ''}${hole.t != null ? 'top:' + hole.t + '%;' : ''}${hole.b != null ? 'bottom:' + hole.b + '%;' : ''}width:${hole.w}%;height:${hole.h}%"></div>`;
    const coach = `${holeHtml}<div class="coach" role="dialog" aria-label="チュートリアル ${i + 1}/${T.length}" style="left:50%;${panel ? 'top:16%' : 'bottom:12%'};transform:translateX(-50%)">
        <div class="row between"><span class="try-tag">${i + 1} / ${T.length}　触って覚える</span>${btn('スキップ', '14', 'xs ghost')}</div>
        <div class="coach-prog" aria-hidden="true">${T.map((_, j) => `<i class="${j <= i ? 'on' : ''}"></i>`).join('')}</div>
        ${reizo(img, `<b>${title}</b><br>${text}`, 'sm')}
        <div class="row between" style="margin-top:12px">${i > 0 ? btn('← もどる', '28/' + i, 'xs') : '<span></span>'}<span class="row">${btn('中断', '28/paused', 'xs ghost')}${i < T.length - 1 ? btn('つぎへ →', '28/' + (i + 2), 'primary xs') : btn('探検をはじめる', '14', 'primary xs')}</span></div></div>`;
    if (panel) {
      // 触って覚える：該当タブを光らせ、押すと次の手順へ（パネルは練習用の見本を開いたことにする）
      const html = SP.city({ overlay: coach.replace('top:16%', 'bottom:10%;top:auto') });
      return html.replace(`data-dock="${panel}" data-go="`, `data-dock="${panel}" class="dock-btn coach-target" data-go-tut="28/${i + 2}" data-go="`).replace(/class="dock-btn" data-dock="(\w+)" class="dock-btn coach-target"/, 'class="dock-btn coach-target" data-dock="$1"');
    }
    return SP.city({ overlay: coach });
  });

  /* ===== 29 共通エラー・状態 ===== */
  const stateCard = (img, body) => `<div class="scr" data-screen-root><div class="state-scene"><div class="state-card card stack">${img ? `<img class="reizo-big" src="${A}${img}" alt="">` : ''}${body}</div></div>${SP.ribbon()}</div>`;
  SP.def('29', '共通エラー・状態画面', '共通', [
    { k: 'maintenance', l: 'メンテナンス' }, { k: 'offline', l: '通信できない' }, { k: 'empty', l: '空の状態' }, { k: 'forbidden', l: '権限がない' },
    { k: 'processing', l: '処理中（二重操作の防止）' }, { k: 'expired', l: '期限切れ' }, { k: 'reauth', l: '再認証が必要' }, { k: 'preparing', l: '準備中（第三工程の機能）' }, { k: 'a11y', l: '表示の設定（アクセシビリティ）' }
  ], (st) => {
    const M = {
      maintenance: ['reizo-wave.webp', `<p class="kicker">ただいま おやすみ中</p><h1 class="h2">メンテナンス中です</h1><p class="lead">再開予定：2027年1月1日 14:12（見本）</p><p class="small">記録と資産はそのままです。処理中だった支払いは、再開後に同じ注文で確認できます。</p>${btn('お知らせを見る', '02', 'sm')}`],
      offline: ['reizo-trouble.webp', `${status('err', '通信できません', '電波の良い場所で、もう一度お試しください。ボタンを何度も押さなくても大丈夫です。')}${btn('もう一度つなぐ', '29/offline', 'primary')}`],
      empty: ['reizo-think.webp', `<h1 class="h3">まだ何もありません</h1><p class="small">「取得できない」ときは別の表示（?）になります。空っぽのときだけ、この表示です。</p>`],
      forbidden: ['reizo-think.webp', `${status('err', 'この画面を開く権限がありません', 'ほかの人の Passport や、運営専用の画面は開けません。')}${btn('自分の Passport へ', '15', 'sm')}`],
      processing: ['reizo-think.webp', `${status('wait', '処理しています', 'この操作は1回だけ受け付けます。画面を閉じても処理は続き、同じ番号で状況を確認できます。')}<button class="btn" disabled>送信済み</button>`],
      expired: ['reizo-think.webp', `${status('warn', '有効期限が切れました', '見積もり・署名・リンクの期限が過ぎました。何も実行されていません。')}${btn('作り直す', '23', 'primary')}`],
      reauth: ['reizo-wave.webp', `${status('warn', 'ご本人の確認をもう一度お願いします', '大切な操作の前に、ログインし直してください。')}${btn('ログインし直す', '08/expired', 'primary')}`],
      preparing: ['reizo-think.webp', `${status('off', 'この機能は準備中です', 'Knowledge Text・Knowledge Lab・ギルド・クエスト・City 商店は、第三工程で新しい SchoolPark につながります。')}${btn('City に戻る', '14', 'sm')}`],
      a11y: [null, `<p class="kicker">表示の設定</p><h1 class="h2">見やすさ・動き</h1>
        <label class="check"><input type="checkbox" data-toggle-class="big-text">文字を大きくする</label>
        <label class="check"><input type="checkbox" data-toggle-class="reduce-motion">動きを減らす（演出をとばす）</label>
        <p class="small">端末の「視差効果を減らす」設定にも従います。画面読み上げでは、状態は文で読み上げます（色だけで伝えません）。</p>${btn('閉じる', '01/night', 'primary')}`]
    }[st];
    return stateCard(M[0], M[1]);
  });

  /* ===== 30 既存契約管理・法務 ===== */
  SP.def('30', '既存契約管理・法務', '共通', [{ k: 'default', l: '既存契約の確認' }, { k: 'legal', l: '法務・規約' }, { k: 'contact', l: 'お問い合わせ' }], (st) => {
    const S = {
      default: `<div class="stack-sm"><p class="kicker">Existing contract</p><h1 class="h1">ご契約の確認</h1></div>
        ${callout('info', '新しい料金プランや追加課金は、いまは設けていません。これまでのご契約は、これまでどおりの内容で確認・管理・解約できます。')}
        <div class="card stack">${sample()}${rows([['ご契約', 'Emu forS（現行の契約記録を表示）'], ['状態', chip('ok', '有効')], ['次回の更新', '現行の記録に従う'], ['お支払い方法', '決済事業者で管理（カード情報は保存しません）']])}
          <div class="row">${btn('契約内容を管理する', '', 'sm')}${btn('解約の手続き', '', 'sm ghost')}</div><p class="tiny">管理・解約は現行の処理（既存の画面・決済事業者）につなぎます。公式パスの有無にかかわらず、ご本人が使えます。</p></div>`,
      legal: `<div class="stack-sm"><p class="kicker">Legal</p><h1 class="h1">規約・法務</h1></div><div class="card stack-sm">${['利用規約', 'プライバシーポリシー', '特定商取引法に基づく表記', '公式パスに関する条件（照合中）', 'EMUER に関するお知らせ'].map(t => `<div class="row between" style="min-height:48px;border-bottom:1.5px dashed var(--sp-line)"><span class="h3">${t}</span>${btn('開く', '', 'xs')}</div>`).join('')}</div><p class="tiny">文書の本文は現行の公開版を使います（この設計では作成しません）。</p>`,
      contact: `<div class="stack-sm"><p class="kicker">Contact</p><h1 class="h1">お問い合わせ</h1></div>${SP.keyNote()}<label class="field"><span>内容の種類</span><select><option>公式パス・購入</option><option>ログイン・アカウント復旧</option><option>EMUER 移行</option><option>支払い・返金</option><option>既存契約</option><option>そのほか</option></select></label><label class="field"><span>内容</span><textarea rows="4"></textarea></label><label class="field"><span>関係する番号（任意）</span><input type="text" placeholder="注文番号・申請番号など"></label>${btn('送る', '10/sent', 'primary')}`
    }[st];
    return SP.page(`<div class="stack-lg">${S}</div>`, { w: 'mid', back: '02' });
  });
})(window.SP);
