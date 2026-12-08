# Emu for SchoolPark 2027 — 実装の引き継ぎ（最小限）

公開リポジトリ。内部資料（SMS・全12章の決定原稿・監査報告）の本文、価格、個人情報はここに書かない。
決定の根拠は、創業者が共有する内部資料（SMS v0.2 DRAFT ほか）を参照する。

## いまの状態（2026-12-08 時点）

| 項目 | 値 |
|---|---|
| 作業ブランチ | `claude/loving-hamilton-3xb95f`（main `f8f96ca` から） |
| PR | #486（main 向け Draft。マージは創業者の承認後） |
| Preview | Vercel `emu-realtime-qzrq` の Preview（push ごとに作られる。`…-school-park.vercel.app`） |
| CI | `.github/workflows/tests.yml`（PR と main への push で実行。このブランチは成功） |
| 本番への影響 | なし。新しい画面・3ギルド表示は、承認フラグが false のあいだ本番には出ない |
| Codex からの引き継ぎ | GitHub に Codex の 2027 作業（ブランチ・コミット・PR）は無かった（2026-12-08 確認） |
| 36節の実装指示書 | この作業環境には未着。全12章の決定、SMS v0.2、監査結果、依頼文の項目一覧を根拠にしている |

## 承認フラグ（ここを true にするまで本番は変わらない）

| フラグ | 場所 | 承認後の動き |
|---|---|---|
| `THREE_GUILDS.approved` | `frontend/public/schoolpark/guild-store.js` | 2027-01-01 0:00 JST から新3ギルドだけを表示 |
| `RELEASE.approved` | `frontend/public/schoolpark/services-2027.js` | 事業とサービスの画面・ホームの3事業と予定・Passport の10の記録を本番に表示 |

Preview（`…-git-…`／`…-school-park.vercel.app`）では承認前でも両方有効。
本番で試すときは `?guilds=3`、`?sp2027=1`（`=5`、`=0` で戻す。そのタブのあいだ保持）。
活動のかたち（クエストの任意の欄）と `GET /api/schoolpark/catalog` は、マージすれば本番でも動く（読むだけ・既存のクエストには影響なし）。

## 項目ごとの状態

区分：**採用**＝決定済み／**暫定**＝価格など／**保留**＝Q7-23〜68 ほか／**将来**＝研究・条件付き。
状態：**済**＝このブランチで実装／**既存**＝今の Emu にあり、保護したまま／**準備**＝接続の準備まで／**未**＝承認・決定待ち。

| 項目 | 区分 | 状態 | 中身 |
|---|---|---|---|
| 旧5→新3ギルド（SCHOOL・PARK・SOCIETY） | 採用（1/1 条件付き） | 済 | 記録は書き換えず読むときに寄せる。参加は新旧合わせて1人1回。移行の試算 `backend/guild-migration-2027.js` |
| 20サービスとの接続・3事業 | 採用 | 済 | `schoolpark/services-2027.js`（正本）、`schoolpark/services.html`、`GET /api/schoolpark/catalog` |
| ホーム・ナビゲーション | 採用（配置は保留） | 済（入口）／未（全体の並べ替え） | 3事業の入口、これからの予定、各ナビに「SchoolPark」。タブ全体の再設計は監査・承認後（Q7-21〜22） |
| SchoolPark Method・WIL | 採用 | 済（提示） | 9段階・7段階を画面に。工程は強制しない。必要な金銭報酬を EMUER で代えない |
| Quest・現実／オンライン／ハイブリッド | 採用 | 済 | クエストに「活動のかたち」（かたち・地域・場所・参加費の種類・条件）。管理画面で入力 |
| Knowledge Lab・Knowledge Text | 採用 | 既存 | 新3ギルドのおすすめに追従。サービス画面から開ける |
| Journey・Lounge・Moments・Studio・Space・Festival | 採用 | 既存の入口＋準備 | City・カレンダー・ギルドへつなぐ。現実の提供は準備中と表示 |
| SchoolPark City・World | 採用（段階開発） | 既存 | 店舗・商品・注文は変えていない（GUILD BADGES の商品もそのまま） |
| Passport | 採用（方式は保留） | 済（10分類の見取り図） | 記録の無い分類は「準備中」。単一スコアにしない |
| EMUER・Wallet・Pay | 採用／将来 | 既存＋準備 | 既存の EMUER は変えていない。Wallet・Pay は独立サービスとして準備中と表示 |
| デジタル権利・Space Pass・Official Pass | 採用（条件付き） | 未 | 取得済み権利は保護。新シリーズは決定待ち |
| DAO | 採用 | 既存 | ギルドの議題・一人一票。廃止機能は戻していない |
| 冷蔵庫くん・専門AI・AI Market | 採用（段階提供） | 既存＋済（提示） | 聞く・頼むは保護。専門AI 10種を提示。Market は冷蔵庫くんの中（準備中） |
| 会員制度・認証・共通ID | 採用 | 既存 | 料金・契約・LINE/Google は変えていない |
| Partner・API | 採用（段階公開） | 準備 | API は INTERNAL のカタログだけ。Partner はパソコン専用の独立サービスとして準備中 |
| CHES 共通基盤・DXR | 将来 | 準備 | 共通の正本（カタログ）を API で配るところまで |
| PostHog | 採用 | 済 | 新しい画面は決まった語だけを送る（`sp2027_*`） |
| 運営管理 | 採用 | 済（一部） | 管理画面のギルド選択が切替に追従、活動のかたちの入力 |
| セキュリティ・パフォーマンス | — | 一部 | CI を追加（ISS-04）。CSP・index.html の分割は未（影響が大きいので別承認） |
| 既存の不具合 | — | 一部 | `flow.test.cjs` が常に失敗していた不具合を修正、CI 追加 |
| PC・スマホ | 採用 | 済（新しい画面） | 新しい画面は 390px 幅で横にはみ出さないことを確認 |

## テスト

```
cd backend && node --test                       # 798件
node --test tools/guild-tests/three-guilds.test.cjs tools/guild-tests/guild-counts.test.cjs \
  tools/guild-tests/flow.test.cjs tools/sp2027-tests/services.test.cjs tools/sp2027-tests/activity.test.cjs
```
すべて成功（flow.test は tools/guild-tests の playwright を使う）。

## 承認が要るもの

- `THREE_GUILDS.approved`（年末の完走判定・報酬の確定後。移行前の控えを取ってから）
- `RELEASE.approved`（新しい画面を本番に出す）
- PR #486 のマージ（マージで本番に入るのは、活動のかたちの欄とカタログの API。どちらも読むだけ・任意）
- ギルドを外すと旧ギルドの参加記録も外れる動きの是非（本人の操作。履歴は移行前の控えで残す方針）
- クエスト作成後に「活動のかたち」を直せるようにする場合は Firestore の決まりの変更（本番の承認）

## 次の担当が続けるとき

1. このファイルと PR #486 を読む。2. 上のテストを走らせる。3. 「状態：未」の項目を、決定が出たものから進める。
内部資料の本文はリポジトリに入れない。
