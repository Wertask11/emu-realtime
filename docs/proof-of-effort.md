# SchoolPark Proof of Effort v1 ｜ 接続・受入手順

2026-12-27 ｜ 対象 Wertask11/emu-realtime main 573b1e811473fb697c3586463b5725b46a383417
既存のPassportが本人と共有範囲を管理する。BridgeとInquiry OSは独立運用を続ける。アカウントの強制統合、全件同期、点数化、EMUER付与は行わない。

## 導入

1. ZIPをリポジトリの外に展開する。対象のクリーンな作業ツリーで下記を実行。競合時は強制適用しない。既存Firestoreルールの sp_quest_certificates 以下で直接クライアント読み書きが禁止されていることを実環境で確認する。
2. バックエンドと frontend/public を同じ版でプレビュー配備する。frontend/public/effort.js の接続先は Emu 本番URL。ステージング時はテスト用URLに変更し、そちらでCORSとブラウザの接続許可を確認。テスト用Firebaseを使う。
3. 下記の鍵を秘密管理画面で設定してから POE_ENABLED=1 で有効化する。未指定時は新ルートを登録しない。1/1公開と切り離せる。個別発行元のトークンを外すとその新規発行・取消は停止する。全体停止は共有確認も一時停止するが、データは消えず再有効化時に同じリンクが復帰する。
4. ステージング受入後に本番へ適用。別環境の秘密は流用しない。実在する個人の記録は権限、保存・削除、説明と同意の運用を決めてから。

```sh
git switch -c feature/effort-v1
git apply --check /path/to/effort.patch
git apply /path/to/effort.patch
cd backend
npm ci
node --test effort.test.js public-proof.test.js
```

追加の実行依存は不要。テストはNode 24で実施。既存Firebase認証はウォレットとSPIDのあるアカウントが前提。未接続の生徒もInquiry OS自体は従来どおり使えるようにする。

## 秘密と保存

- POE_PRIVATE_KEY はAPIだけに置く。Ed25519 秘密鍵の PKCS8 DER を標準base64化。安全なローカル端末で openssl genpkey -algorithm ED25519 -outform DER | openssl base64 -A を実行。記録の継続検証に必要。現版は単一鍵のため鍵交換前に旧公開鍵の保持機能を追加する。紛失・上書きで旧記録の検証ができなくなる。
- POE_BRIDGE_TOKEN と POE_INQUIRY_TOKEN は openssl rand -hex 32 を別々に実行。該当発行元サーバーとAPIにだけ設定。片方のみで開始可。画面、Git、チャット、ログに出さない。失効時は該当トークンのみ交換。
- 保存先は sp_quest_certificates/_effort_v1 配下の grants、records、heads、shares。受取コードはハッシュで照合し10分で期限切れ。運営側でgrantsのpurgeAtに対する期限切れ削除を設定する場合は同名コレクショングループへの影響を先に確認。原本・照合用乱数・証拠の削除手順は発行元で管理。公開停止や取消は物理削除ではない。本文、認証ヘッダー、共有URLはログから除外。
- 署名対象は受信時刻、発行元、種類、コード、ID、鍵ID、個別のコミットメントを含むreceiptのUTF-8。本人ID・証拠ダイジェスト・直前receiptのハッシュをランダム値とともに結び付ける。照会時は当該1件の署名と結び付きを検証。全件の欠落検出や外部時刻証明は未実装。既存完走は従来の証明を維持し、新署名を付与しない。実際の行動、本人性、独立した評価者の存在を署名だけでは保証しない。

## Claude・Bridge担当者への接続依頼

backend/effort-client.mjs をサーバー側に取り込んでください。本人が個別の記録で「Passportへ送る」を選び、Passportの「探究・活動の記録を開く」で発行元・種類を指定して取得した受取コードを入力する方式です。別アカウントにコードを渡すと転送できるため、厳格な同一人物確認が必要な場合はアカウント連携を別途実施してください。コード単独で本人確認済みとしないでください。

サーバーでログイン、記録所有者、所属、公開可能性、承認者と本人の分離、承認状態を確認する。対象レコードをDBから読み出し、種類・コード・eventIdをサーバー側で確定。ブラウザが指定した評価や本文をそのまま署名しない。Bridgeでは団体の成立・訪問予約・受入人数から個人実績を作らない。個人参加や協力者の応答が確認できない間は送信を無効にする。Inquiry OSの下書き、仮説の入力だけで完走や第三者評価を発行しない。

```js
import {effortClient} from './effort-client.mjs';
const issuer=effortClient({source:'inquiry',token:process.env.POE_INQUIRY_TOKEN});
// approved は本人・権限・承認を検査済みのサーバー側レコード
const {id,replay}=await issuer.issue({
  eventId: approved.persistentRandomUUID, grant: oneTimeCode,
  kind:'inquiry',code:'revised',evidenceBytes: approved.frozenBytes
});
// 発行元に id を保存。承認取消時は await issuer.revoke(id)
```

frozenBytesは同一の証拠版ごとに固定した乱数を含む原本バイト列(Uint8Array)。SDKがSHA-256のみ送信。Bridgeはsourceをbridge、秘密をPOE_BRIDGE_TOKENへ変更。タイムアウト時は同一内容を再送。eventIdを作り直さない。異なるコードで409になれば発行状況を照合。取り消した記録を再利用しない。

## HTTP契約

基点 https://emu-realtime.onrender.com/api/schoolpark/effort/v1 。POSTはJSON 4KB以内。時刻はUnixミリ秒。

| 呼出元 | メソッドとパス | 入出力 |
|---|---|---|
| 公開 | GET /sources、GET /key | 有効な発行元、公開鍵JWKとkid |
| Passport Firebase Bearer | POST /grants | source,kind → grant,expiresAt |
| 発行元 Bearer | POST /issuers/:source/events | grant,eventId(16〜100英数または _ -),kind,code,digest(64桁小文字hex) → id,replay |
| Passport | GET /mine | records と既存完走 certificates |
| Passport | POST /records/:id/share または /stop | {} → shareのみtokenを返す。再発行で旧URL失効 |
| 発行元 | POST /issuers/:source/:id/revoke | {} → 取消。再送可 |
| 公開 | POST /verify | token → receipt文字列,signature(base64url)。再シリアライズせず検証 |

- action は両者で participated / tested / retried。inquiry はInquiry OSのみ question / observed / revised / reflected。completion はInquiry OSのみ program_completed。assessment はBridgeがpartner_responded、Inquiry OSがteacher_checked。Emu forSの既存完走は従来の /api/schoolpark/proofs を使用。
- 400形式、401認証、403範囲、404無効・未所有、409衝突、410受取期限または消費済み、429制限、503設定または整合性・DB。共有URLは /effort.html#トークン。リンクを知る人が見られる。名寄せや閲覧者制限は提供しない。停止前の複製は回収できない。
- 本番判定には別人2アカウント、実際の権限、Firestoreルール、別ブラウザの共有停止・取消、旧完走共有、ログの秘匿、鍵復旧、実サービス両方での発行を確認する。個人ごとの履歴は全件取得のため大量利用前にページングを追加する。

## 2026-12-27 の追加（Emu Inquiry OS との接続）

- `INQUIRY_LINK_ENABLED=1` のとき、Inquiry OS は受取コードの代わりに `subject` で発行する。対応表は `sp_inquiry_links/{subject}`（サーバー専用）。`INQUIRY_LINK_TOKEN` と `INQUIRY_SUBJECT_KEY` は `openssl rand -hex 32` を別々に実行して作る。`INQUIRY_SUBJECT_KEY` はあとから変えない（変えると全員が別の人になる）。
- `subject` で送れるのは `action` と `inquiry` だけ。`inquiry` の受取コードは出さない。
- 本人の `POST /records/:id/erase` と、発行元の `POST /issuers/:source/:id/erase` は、中身と共有リンクを保存先から消し、消した印だけを残す。まだ届いていない番号にも印を残すので、あとから同じ `eventId` で発行すると 409。
- 鍵を替えるときは、前の公開鍵（`GET /key` の `jwk`）を JWK の配列にして `POE_PUBLIC_KEYS` に入れてから `POE_PRIVATE_KEY` を替える。
- `POST /api/schoolpark/inquiry/ticket`（本人）、`/exchange` と `/status`（Inquiry OS のサーバー）は `backend/inquiry-link.js`。
