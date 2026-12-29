/* 31：本人確認（KYC）— 2026-12-13 創業者決裁で追加
   - 2026-12-15 決裁: 2027-01-01 の公開時、City 入場に独自の本人確認は必須ではない。第一候補はマイナウォレットのまま、契約と接続は公開条件から外した
   - 本人確認の方式・事業者は未選定。SchoolPark は本人確認書類の画像を直接収集・保存しない（外部サービスで完結）
   - 本名・住所などは他の利用者に公開しない
   - 本人確認は秘密鍵の復旧を保証しない */
(function (SP) {
  const { chip, status, callout, reizo, btn, rows, A, data } = SP;
  const K = ['説明', '個人情報', '書類・年齢', '開始', '確認'];
  const provider = '本人確認サービス（事業者は選定中）';
  const keyNoKyc = () => callout('key', '<b>本人確認は、ウォレットの秘密鍵の復旧を保証するものではありません。</b>秘密鍵・シードフレーズは、本人確認の中でも求めません。', 'pop-net-key.webp');

  SP.def('31', '本人確認（KYC）', '認証・ID', [
    { k: 'intro', l: '本人確認の説明' },
    { k: 'privacy', l: '個人情報の取り扱い' },
    { k: 'requirements', l: '対応書類・年齢条件の確認' },
    { k: 'start', l: '本人確認の開始（同意）' },
    { k: 'external', l: '外部の本人確認サービスへ移動' },
    { k: 'checking', l: '確認中' },
    { k: 'verified', l: '本人確認済み' },
    { k: 'failed', l: '本人確認に失敗' },
    { k: 'reapply', l: '再申請' },
    { k: 'outage', l: '本人確認サービスの通信障害' },
    { k: 'hold', l: '未確認のため入場を保留' },
    { k: 'existing', l: '既存の公式パス保有者への案内' }
  ], (st) => {
    const S = {
      intro: `${SP.steps(K, 0)}
        <div class="card stack">${reizo('reizo-wave.webp', 'SchoolParkCity に入る前に、<br>ご本人であることを一度だけ確かめさせてね。')}
          <p class="lead">2027年1月1日の公開では、City に入る条件に独自の本人確認は含みません。公式パスの保有と、アカウントおよびウォレットの確認は必要です。本人確認は、将来マイナウォレットを第一候補として足します。未確認を確認済みとは表示しません。</p></div>
        <div class="grid2">
          <section class="card stack-sm"><h2 class="h3">本人確認でわかること</h2><ul class="rule-list"><li class="yes">ご本人であること（ひとりで複数の ID を使っていないこと）</li><li class="yes">参加できる年齢の条件を満たしていること</li></ul></section>
          <section class="card stack-sm"><h2 class="h3">公開されないこと</h2><ul class="rule-list"><li class="no">本名・住所・生年月日・書類の内容は、ほかの利用者に表示しません</li><li>City やパスポートでは「本人確認済み」の印だけが表示されます</li></ul></section>
        </div>
        ${keyNoKyc()}
        <div class="row end">${btn('あとで', '31/hold', 'ghost')}${btn('個人情報の取り扱いを読む', '31/privacy', 'primary')}</div>`,
      privacy: `${SP.steps(K, 1)}<h2 class="h2">個人情報の取り扱い</h2>
        <div class="card white stack-sm">${rows([
          ['本人確認を行う会社', `${provider} ${chip('unk', '未選定')}`],
          ['書類の画像', 'SchoolPark は受け取りません・保存しません（本人確認サービスの画面で提出）'],
          ['SchoolPark が受け取るもの', `確認の結果（済み・失敗）と、法令等で必要な最小限の情報 ${chip('unk', '範囲は事業者選定後に確定')}`],
          ['ほかの利用者への表示', '「本人確認済み」の印のみ。本名・住所は表示しない'],
          ['保存期間・削除', `${chip('unk', '事業者選定・法務確認後に表示')}`],
          ['利用目的', '本人であることと参加条件の確認、なりすまし・重複 ID の防止']])}</div>
        <p class="small">正式な文面はプライバシーポリシー（${SP.link('法務・規約', '30/legal')}）に載せます。ここに書いた内容は設計案です。</p>
        <div class="row end">${btn('戻る', '31/intro', 'ghost')}${btn('次へ：必要なもの', '31/requirements', 'primary')}</div>`,
      requirements: `${SP.steps(K, 2)}<h2 class="h2">必要なもの・参加の条件</h2>
        <div class="card white stack-sm">${rows([
          ['使える本人確認書類', `${chip('unk', '事業者の選定後に表示')}`],
          ['年齢の条件', `${chip('unk', '確認中（未成年の扱いを含む）')}`],
          ['必要な端末', '本人確認サービスの案内に従う（カメラ付きのスマホなど）'],
          ['かかる時間', `${chip('unk', '事業者により異なる')}`],
          ['費用', `${chip('unk', '未決定')}`]])}</div>
        ${callout('tbd', '書類の種類・年齢の条件は、本人確認の事業者と法務の確認が終わってから確定します。未確定の書類名は表示しません。')}
        <label class="check"><input type="checkbox" data-enables="kyc-next">年齢の条件を満たしており、必要なものを用意できます</label>
        <div class="row end">${btn('戻る', '31/privacy', 'ghost')}<button class="btn primary" id="kyc-next" data-go="31/start" disabled>次へ</button></div>`,
      start: `${SP.steps(K, 3)}<h2 class="h2">本人確認をはじめる</h2>
        <div class="card white stack-sm">${rows([['SchoolPark ID', `<span class="mono">${data.user.id}</span>`], ['本人確認を行う会社', provider], ['書類の提出先', '本人確認サービス（SchoolPark ではありません）']])}</div>
        <label class="check"><input type="checkbox" data-enables="kyc-go">個人情報の取り扱いを確認し、本人確認サービスへ情報を提出することに同意します</label>
        <div class="row end">${btn('あとで', '31/hold', 'ghost')}<button class="btn primary" id="kyc-go" data-go="31/external" disabled>本人確認サービスへ進む</button></div>`,
      external: `<div class="modal-wrap"><div class="modal stack" role="dialog" aria-modal="true" aria-labelledby="k5">
          <p class="kicker">外部サイトへ移動します</p><h2 class="h2" id="k5">本人確認サービスの画面を開きます</h2>
          <p class="small">ここから先は ${provider} の画面です。書類の撮影・顔の確認などはそちらで行います。SchoolPark には書類の画像は届きません。</p>
          ${rows([['開くページ', `<span class="mono" style="font-size:.8rem">TBD（事業者選定後に設定）</span>`], ['終わったら', 'SchoolPark に戻ると、確認の状況が表示されます']])}
          ${keyNoKyc()}
          <div class="modal-foot">${btn('やめる', '31/start', 'ghost')}${btn('本人確認サービスを開く ↗', '31/checking', 'primary')}</div>
          <p class="tiny">プロトタイプでは外部サービスを開かず「確認中」を表示します。戻ってきただけでは本人確認済みになりません（結果はサーバーが本人確認サービスから受け取る）。</p></div></div>`,
      checking: `${SP.steps(K, 4)}<div class="center stack"><div class="spinner" role="progressbar" aria-label="確認中"></div>${status('wait', '本人確認の結果を待っています', '本人確認サービスで確認しています。結果はこの画面とお知らせでお伝えします。結果が届くまで確認済みにはなりません。City の入場は、公式パスの保有で判断します。')}</div>
        ${rows([['申請番号', '<span class="mono">KYC-SAMPLE-0001</span>'], ['提出した日時', '2027/01/01 14:20（見本）']])}
        <div class="row">${btn('状況を確認する', '31/verified', 'primary')}${btn('入場できない間に使える画面', '13/limited', 'ghost')}</div>`,
      verified: `<div class="center">${reizo('reizo-happy.webp', 'ありがとう！本人確認ができたよ。')}</div>
        ${status('ok', '本人確認が完了しました', 'パスポートに「本人確認済み」が表示されます。本名・住所などは、ほかの利用者には表示されません。')}
        ${rows([['本人確認', chip('ok', '本人確認済み')], ['公式パス', chip('ok', '保有を確認済み')]])}
        <div class="row">${btn('City に入る', '12', 'primary')}${btn('パスポートで見る', '15/kyc', 'ghost')}</div>`,
      failed: `${status('err', '本人確認ができませんでした', '書類が読み取れなかった、入力した情報と一致しなかった、などの理由が考えられます。詳しい理由は本人確認サービスの画面でご確認ください。')}
        <p class="small">確認できないときは確認済みにしません。City の入場そのものは、公式パスの保有で判断します。Passport の記録・EMUER・JPYC・SchoolPark ID はそのままです。</p>
        <div class="row">${btn('もう一度申請する', '31/reapply', 'primary')}${btn('資産の確認と管理', '19/outside')}${btn('問い合わせる', '30/contact', 'ghost')}</div>`,
      reapply: `${SP.steps(K, 3)}<h2 class="h2">もう一度申請する</h2>
        ${rows([['前回の申請', '<span class="mono">KYC-SAMPLE-0001</span> ' + chip('err', '確認できず')], ['申請の回数', `${chip('unk', '上限は事業者選定後に確定')}`]])}
        <ul class="rule-list"><li>書類全体が写っているか、光が反射していないか確かめてください</li><li>入力する名前・生年月日は書類と同じにしてください</li></ul>
        <div class="row end">${btn('あとで', '31/hold', 'ghost')}${btn('本人確認サービスへ進む', '31/external', 'primary')}</div>`,
      outage: `${status('unk', '本人確認サービスにつながりません', '本人確認サービス側の通信障害です。あなたの本人確認の状態は変わっていません（失敗とは扱いません）。時間をおいてもう一度お試しください。')}
        <div class="row">${btn('もう一度つなぐ', '31/checking', 'primary')}${btn('入場できない間に使える画面', '13/limited', 'ghost')}</div>`,
      hold: `<div class="center">${reizo('reizo-think.webp', '公式パスは確認できたよ。<br>本人確認は、いまは必須ではないよ。')}</div>
        ${status('info', '本人確認はまだです', '公開時の City 入場には、独自の本人確認を求めていません。未確認のままです。確認済みとは表示しません。')}
        <div class="card white">${rows([['公式パス', chip('ok', '保有を確認済み')], ['本人確認', chip('off', 'まだ')]])}</div>
        <div class="stack-sm">${btn('本人確認をはじめる', '31/intro', 'primary block')}${btn('確認中の状況を見る', '31/checking', 'block')}${btn('資産の確認と管理（入場しなくても使えます）', '19/outside', 'block')}${btn('入場しなくても使える画面（移行申請・既存契約・問い合わせ）', '13/limited', 'block ghost')}</div>`,
      existing: `${status('info', 'これまで公式パスで参加していた方へ', '公開時は、公式パスの保有で City に入れます。独自の本人確認は必須にしていません。')}
        <div class="card white stack-sm">${rows([['対象', 'すべての利用者（既存の公式パス保有者を含む）'], ['いまのご契約', 'これまでどおり有効です（既存契約の権利は守ります）'], ['猶予・経過措置', chip('unk', '既存契約との整合を確認中')], ['記録と資産', 'Passport・EMUER・JPYC・ID はそのまま']])}</div>
        <div class="row">${btn('本人確認をはじめる', '31/intro', 'primary')}${btn('ご契約を確認する', '30', 'ghost')}</div>`
    }[st];
    return SP.page(`<div class="stack-lg"><div class="stack-sm"><p class="kicker">Identity verification</p><h1 class="h1">本人確認</h1></div><div class="stack">${S}</div></div>`, { w: 'narrow', back: '11/holder', backLabel: '戻る' });
  });
})(window.SP);
