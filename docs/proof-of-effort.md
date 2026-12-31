# SchoolPark Proof of Effort v1.1 ｜ emu-realtime への組み込み

2026-12-28。受け取った「v1.1 接続前テスト版」を土台に、Emu Inquiry OS にパスポートで入る接続を足したもの。ZIP の effort.patch はもう当てない（中身は入っている）。

## 受け取ったv1.1と違うところ

- **書式の確かめを戻した。** 受け取った版は、発行の `eventId` と `digest` の形を確かめておらず、文を入れられた。`eventId` は英数字と `-` `_` の16〜100文字、`digest` は64桁の16進だけにした。
- **Inquiry OS は `subject` で発行する**（`INQUIRY_LINK_ENABLED=1` のとき）。形は `{subject, eventId, kind, code, digest}`。`retainUntil` は送らず、本人が消すまで残る。本人がボタンで送るので、「受け取る」の操作も要らない。送れるのは `action` と `inquiry` だけ。Inquiry OS 用の受取コードは出さない。対応表は `sp_inquiry_links/{subject}`（サーバー専用）。
- **消したものが戻らないようにした。** 記録を消すと、番号と時刻だけの印を `revocations/{発行元}.{番号}` に残す。「消す」が発行より先に着いても、あとから入らない（どの発行元でも）。受取コードで出した分の印は、記録の期限で消える。
- **発行だけを止めるときは `POE_ALLOWED_CODES={}` にする。** 新しい証明も、ブロックチェーンへの発行も止まる。消すことと、送りかけの分を**読んで確かめる**ことは続く。止めている間は、送りかけの分も送り直さない（すでにチェーンに届いている分は、止められない）。ブロックチェーンだけを止めるときは `POE_CHAIN_ENABLED` を外す。`POE_ENABLED` や発行元の合言葉を外すと、消すことも止まる。
- 画面は、ほかの機能と同じく Render の API を直接呼ぶ。`vercel.json` の転送は足していない。
- 期限の掃除に、使われなかった入場券（`sp_inquiry_tickets`）を足した。

## 1月1日の設定

    POE_ENABLED=1
    POE_ALLOWED_CODES={"inquiry":["question","observed","revised","reflected","tested","retried"]}
    INQUIRY_LINK_ENABLED=1

Bridgeとつなぐ検査が通ったら、`"bridge":["participated","program_completed","partner_responded"]` を足し、`POE_BRIDGE_TOKEN` を入れる。通らなければ足さない。ほかの機能には影響しない。

### 完走（12/28、浅加さんの決定）
| 発行元 | 種類 | 何を確かめたか |
|---|---|---|
| Emu forS | `quest_completed` | クエストを最後まで。運営が認めたもの（前からある証明）と、サーバーの記録で確かめたNPCクエストなど（`completeQuest`） |
| Inquiry OS（個人） | `program_completed` | 問い、予想、計画、記録、結論、まとめの6つがそろった。文のよしあしは見ない |
| Bridge | `program_completed` | 探究やWILを最後まで行ったことを、担当者が1人ずつ確かめた。ヒアリングだけの案件では出ない |

`"inquiry"` に `"program_completed"` を、`"emu":["quest_completed"]` を足すと動く。`completeQuest` はサーバーの中からだけ呼べる。`POE_EMU_TOKEN` は要らない。

### ブロックチェーンに残す（`backend/effort-chain.js`）
`POE_CHAIN_ENABLED=1` で動く。コントラクトと発行係は、クエストの証明書と同じもの（`SP_QUEST_STAR_CONTRACT`、`SP_QUEST_STAR_MINTER_PRIVATE_KEY`）。新しいコントラクトは作らない。本人が押したときだけ、連携したウォレットへ、譲渡できない証明を1つ出す。止めるときは旗を外す（出した証明の中身のページは、`POE_ENABLED=1` のあいだ見える）。

**送る順番**（第2回の監査で作り直した）
1. 発行係の列に並ぶ（`backend/mint-line.js`）。クエストの証明書、限定星と同じ列。サーバーが2台重なる間は、Firestoreの札（`chainuse/line`）で1件ずつにする。動いている間は札の期限をのばし、送る直前にも、まだ自分の番かを見る。
2. 署名だけして、取引番号、受取先、手数料の上限を決める。まだ送らない。
3. 1つの取引の中で、証明がまだあること、本人、ウォレット、発行の許可、上限、札をもう一度確かめ、「送る」と記録する。ここまでに消されていたら、送らない。
4. 送る。途中で落ちたときは、本人がもう一度押すと、**3の確かめを全部やり直してから**、同じ署名で続ける。**同じ番号の取引は1つしか通らない**ので、札がすれちがっても2つはできない。15分ごとの掃除は、チェーンを読むだけで、決して送らない。
5. チェーンを読んで、持ち主が受取先と同じときだけ成功にする。ちがえば `CHAIN_CHECK` で止め、ログに `OWNER_MISMATCH` を出す。「別の取引と入れかわって、もう通らない」と決めるのは、32ブロック前の番号が進んでいて、その取引がどこにもなく、5分以上あけて2回続けて同じ答えのときだけ。

3から5の間は、消す・取り消すを `409 CHAIN_SENDING` で断る（発行元は、あとで送り直す）。1日たっても分からなければ、消せる。消したあとは、こちらからは二度と送らない。**残る限界：** 前に送った分がどこかに1日以上残っていて、消したあとに通ることは、こちらからは止められない（まず起きないが、0ではない）。そのときも、中身は「消された証明」になる。

**上限**（予約ではなく、実際に送った数と手数料で数える）
| | 数 | 手数料 |
|---|---|---|
| 1件 | | いちばん高くついて 0.3 POL まで |
| 1人、30日 | 5件 | |
| 全員、1日 | 30件 | 1 POL |
| 全員、30日 | | 3 POL（`POE_CHAIN_POL_MONTH` で変えられる） |
| 発行係の残高 | | 1 POL はクエストの証明書のために残す |

手数料は、送る前はいちばん高い見込みで数え、終わったら実際の額に直す。終わっていない分は、何日たっても数に入れる。終わった分の時刻と手数料は、30日で消す（15分ごとの掃除）。クエストの証明書と限定星の手数料は、この上限に入らない。

`teacher_checked` は入れない。クラスの記録はパスポートに送らない、とプライバシーポリシーに書いてあるため。`INQUIRY_LINK_TOKEN` と `INQUIRY_SUBJECT_KEY` は `openssl rand -hex 32` を別々に実行して作る。`INQUIRY_SUBJECT_KEY` はあとから変えない（変えると全員が別の人になる）。

以下は、受け取ったv1.1の説明。

## 機能スイッチと鍵

API側だけに POE_PRIVATE_KEY（Ed25519 PKCS8 DERを標準base64にした秘密鍵）。信頼する端末で openssl genpkey -algorithm ED25519 -outform DER | openssl base64 -A で作成。POE_INQUIRY_TOKEN、POE_BRIDGE_TOKEN、POE_EMU_TOKEN はそれぞれ openssl rand -hex 32 で生成し、APIとその発行元サーバーだけに設定。使用しない発行元は未設定。環境ごとに分離。実値をGit、チャット、ブラウザ、ログに出さない。

まず POE_ENABLED=1 と POE_ALLOWED_CODES={"inquiry":["teacher_checked"]} をステージングに設定。両方揃うまでルートは登録されない。発行元ごとの実装完了後のみ下記へ拡張する。

    {"inquiry":["teacher_checked","question","observed"],"bridge":["participated","partner_responded"],"emu":["quest_completed"]}

新規発行だけを止めるなら POE_ALLOWED_CODES={} とし、取消・削除・期限処理は維持する。全停止では失効処理も止まり、再開時に期限前の共有が再び有効になる。移行時は送信側を先に停止。旧署名は /key の jwk を保存し、POE_PREVIOUS_KEYS に旧公開JWKだけのJSON配列を設定して新鍵と同時に配備。/keys と旧共有URLで確認。旧鍵を外すと対象記録の検証に失敗し、その本人の一覧もエラーになる。鍵漏えい時の復旧判断は別途必要。

## 発行元に渡すもの

backend/effort-client.mjs と backend/effort-sources.mjs を発行元のサーバーに置く。送信先 baseURL は明示指定。証拠内容、対象者、承認、期限の決定権をブラウザに渡さない。以下は接続例。ctxとproject等はサーバーで取得する。

    import {effortClient} from './effort-client.mjs';
    import {inquiryEvent} from './effort-sources.mjs';
    const api=effortClient({source:'inquiry',token:process.env.POE_INQUIRY_TOKEN,baseURL:process.env.POE_URL});
    const payload=await inquiryEvent(ctx,project,room,logIndex,90);
    const {id,replay}=await api.issue(payload);
    // 原本の識別子と返ったidをサーバーで関連付ける
    // 原本削除時 await api.erase(id)
    // 発行誤りの取消時 await api.revoke(id)

- ctx は本人が入力した grant、本人のセッションから得た seatId または subject または spid、連携に必要な同意確認済みの consent:true、元の1記録につき固定のランダムUUID eventId とランダム nonce（32文字以上）。同じ記録に別のeventIdを作らない。原本と版、nonce、期限を固定して再送する。12秒タイムアウト、通信失敗・一部5xx・429等で最大4回再試行。受取コードはログに出さず成功・期限切れ時に破棄する。
- Inquiry OS は server/app.js の先生確認後、本人が送る記録を選ぶ時に projects と classes を取得。先生の確認は提出済み・先生番号・クラス・本人・履歴を確認。期限はクラス終了日＋設定日数。問い、見たことも対応。先生確認は完走や合格に読み替えない。個人用オフラインノートは送信対象外。原本の削除・クラス削除・終了日変更をPoEにも伝える処理が接続時に必要。
- Bridge は bridgeEvent(ctx,attendance)。団体の案件に紐づく個別出席の確認データが必要。subject、individual:true、別人のconfirmedBy、status:'attended'、proofId、retainUntil、協力先の応答があればresponseId。参加者全員への自動付与は禁止。現行の団体案件だけでは発行しない。個人確認画面と権限処理はBridge側に未接続。
- Emu forS は emuCompletion(ctx,cert)。既存承認済み証明だけを読み込み、cert.id、spid、completedAt を確認。ctx.retainUntil は運営が決めた保存期限。旧証明の取消と新しい記録の取消を対応させる。追加発行は任意。
- 各サービスに連携の説明・個別同意・受取コード入力・送信結果・未完了時の再送と削除待ち管理を組み込む。削除通知は失敗時に発行元で永続的に再試行。発行中の削除は発行結果を確定してから同じidで削除する。元アプリの削除だけで共通APIが自動検知する仕組みはない。

## 共通API

基点 /api/schoolpark/effort/v1 。POSTはJSON 4KB以内。時刻はUnixミリ秒。本人ルートにFirebase Bearer、発行元ルートに発行元別Bearerを送る。

| 呼出元 | 操作 | 入出力 |
|---|---|---|
| 公開 | GET /sources、/key、/keys | 有効な発行元・種類、現公開鍵、旧鍵を含む一覧 |
| 本人 | POST /grants | source,kind → grant（10分、1回） |
| 発行元 | POST /issuers/:source/events | grant,eventId,kind,code,digest,retainUntil（文字列、未来730日以内）→ id,replay |
| 本人 | GET /mine | records、従来のcertificates |
| 本人 | POST /records/:id/accept、share、stop、delete | {}。共有時のみtokenとshareUntil |
| 発行元 | POST /issuers/:source/:id/revoke、erase | {}。取消は再発行拒否用の識別子を期限まで保持。消去は当該記録とリンクを削除 |
| 公開 | POST /verify | token → receipt（文字列）、signature（base64url） |

受取待ち最長24時間。本人の受取後も非公開。共有は1件ずつ最長30日、保存期限を優先。URLは /effort.html#トークン。転送先も見られる。再発行で旧URL失効。停止前に第三者が複製した内容は回収不能。公開されるのは出所・分類・定型ラベル・受信時刻および技術的識別子・署名等。問い本文、氏名、SPID、証拠原本は含まない。署名はUTF-8のreceipt文字列を再整形せず検証する。サーバーの記録と署名を検証し、本人同一性、現場での行為の真偽、学力、履歴全体の無欠落は保証しない。受取コードの譲渡は技術的に防ぎきれない。

保存先は sp_quest_certificates/_effort_v1 以下。期限到達後は即時非表示、物理削除は起動時および稼働中15分ごと各100件。停止時間と滞留件数により遅れる。削除したレコードのハッシュが後続の記録に残り得る。Passportでの削除は原本やバックアップを削除しない。削除再試行、保管期間、連携同意、受取コードの管理、旧公開鍵復旧、異なる実アカウント2名での権限検証を接続後に確認する。実在の生徒の利用開始判断は別途行う。

## Emu forS の「試した」（2026-12-31）

- 出すのは2つだけ。City の本を「やってみた」で、ひとことを10文字以上書いたとき（ほかの人の本・1日3つまで）。冷蔵庫くんと進める実践を、全部の項目を終え、やったことと結果を書いて完了したとき。
- 発行は `effort.recordTest`。画面からは呼べない。`POE_ALLOWED_CODES` の `emu` に `tested` があるときだけ動き、無いときは何もしない。
- 止めるときは、`emu` から `tested` だけを外す（`quest_completed` は続く）。
- ギルドのクエストは、運営が認めたときの証明書（`sp_quest_certificates`）が、同じ一覧に出る。二重にしないため、PoE の記録は作らない。
- ゲームとエレベーターの訓練は、結果がサーバーに残らないので、まだ証明にしない。
