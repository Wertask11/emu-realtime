# Emu for SchoolPark 2027 — 実装の引き継ぎ（最小限）

公開リポジトリ。内部資料（SMS・全12章の決定原稿・監査報告）の本文、価格、個人情報はここに書かない。
決定の根拠は、創業者が共有する内部資料（SMS v0.2 DRAFT ほか）を参照する。

## いまの状態（2026-12-08 時点）

| 項目 | 値 |
|---|---|
| 作業ブランチ | `claude/loving-hamilton-3xb95f`（main `f8f96ca` から） |
| PR | #486（main 向け Draft。マージは創業者の承認後） |
| Preview | Vercel `emu-realtime-qzrq` の Preview（ブランチを push するたびに作られる） |
| 本番への影響 | なし。新しい画面・3ギルド表示は、承認フラグが false のあいだ本番には出ない |
| Codex からの引き継ぎ | GitHub に Codex の 2027 作業（ブランチ・コミット・PR）は見つからなかった（2026-12-08 確認）。開いている PR は #272 のみ |
| 36節の実装指示書 | この作業環境には未着。全12章の決定、SMS v0.2、監査結果、依頼文の項目一覧を根拠に進めている |

## 承認フラグ（ここを true にするまで本番は変わらない）

| フラグ | 場所 | 承認後の動き |
|---|---|---|
| `THREE_GUILDS.approved` | `frontend/public/schoolpark/guild-store.js` | 2027-01-01 0:00 JST から新3ギルドだけを表示 |
| `RELEASE.approved` | `frontend/public/schoolpark/services-2027.js` | 「SchoolPark の事業とサービス」の入口を本番に表示 |

Preview（`…-git-…`／`…-school-park.vercel.app`）では、承認前でも両方とも有効。
本番で試すときは `?guilds=3`、`?sp2027=1` を付ける（`=5`、`=0` で戻す。そのタブのあいだ保持される）。

## 実装済み

1. **旧5ギルド→新3ギルド**（採用・Q8。切替は条件付き）
   - LEARN・WORK→SCHOOL／PLAY・CONNECT→PARK／WEB3→SOCIETY。記録（guildId・知恵カードの分類・参加）は書き換えず、読むときに寄せる
   - 参加・応援は新旧を合わせて1人1回で数える。新しく入るときは新ギルドに置く。外すときは本人の新旧の記録を外す
   - #001 LEARN の報酬枠と日程クエストの判定は、記録のままのギルドで行う（年末の完走判定・報酬を壊さない）
   - 知恵ライブラリの棚・カレンダー・管理画面・Knowledge Lab の掛け合わせ・証明書の色名が切替に追従する
   - 移行の試算（DRY RUN・VALIDATION・BACKUP の形）：`backend/guild-migration-2027.js`、`tools/guild-migration/dry-run.cjs`
   - City の「GUILD BADGES（5種類）」は販売中の商品の絵なので変えていない
2. **3事業・20サービスの共通カタログと画面**（採用。提供状況は今の実態で書く）
   - `frontend/public/schoolpark/services-2027.js`（SCHOOL 4・PARK 5・SOCIETY 11、Method・Festival・Research、Camellia・Heartoo）
   - `frontend/public/schoolpark/services.html`：Emu の小部屋で開く。入口は既存の画面だけ（新しい記録は作らない）
   - Emu のサイドバー・PCのタブ・スマホのメニューに「SchoolPark」の入口を追加（承認前は Preview のみ）
   - 暫定の価格は載せない。Finance は「研究」、Heartoo は「販売前（購入・予約を受け付けない）」、Camellia は独立（Emu の会員とは統合しない）
3. **ホームの3事業の入口**（Q7-3「3事業の入口」は採用、具体配置は保留 → Preview で可逆に）
   - 「知識を読む」の上に SCHOOL・PARK・SOCIETY と「20のサービスを見る」。残高・課金・順位は出さない

## テスト

```
node --test tools/guild-tests/three-guilds.test.cjs tools/guild-tests/guild-counts.test.cjs tools/sp2027-tests/services.test.cjs
cd backend && node --test guild-migration-2027.test.js quest-completion.test.js
```
- 上記はすべて成功。
- `tools/guild-tests/flow.test.cjs` の7件は、変更前の main でも同じく失敗する（テストが探す区切りの文字列が古い。以前からの不具合）。

## 未実装（次の作業の候補。上から順）

| 領域 | 区分 | メモ |
|---|---|---|
| ホームの現実の予定・参加中・お知らせ（Q7-3） | 採用（配置は保留） | 3事業の入口は済み。残りを Preview で可逆に |
| 現実・オンライン・ハイブリッドの活動の表示（Q7-7） | 採用 | クエスト・カレンダーにかたち・地域・場所・条件を出す。Emu 未登録でも現実の活動からは排除しない |
| ナビゲーション全体の再設計（Q7-2、21〜22） | 保留（監査後） | 今回は入口を足しただけ。タブの並べ替えは監査・承認後 |
| Passport 10分類・公開範囲（Q7-10） | 採用（方式は保留） | 単一スコア化しない |
| 冷蔵庫くんの専門AI 10種の入口（Q7-12） | 採用（段階提供） | 「聞く・頼む」を保護したうえで |
| Wallet・Pay・Partner・API・Space Pass | 条件付き・将来 | 接続の準備のみ。既存の EMUER 機能は消さない |
| CHES 共通基盤・DXR | 将来・研究 | 6/30 は実装と統合検証の目標（正式提供とは別） |
| 既存の不具合の修正 | — | 監査の不具合一覧（ISS）から、本番データに触れないものを順に |

## 承認が要るもの

- `THREE_GUILDS.approved` を true にする（年末の完走判定・報酬の確定後。移行前の控えを取ってから）
- `RELEASE.approved` を true にする（新しい入口を本番に出す）
- main へのマージ、本番の移行の控え（BACKUP）の書き込み
- ギルドを外したときに旧ギルドの参加記録も外す動き（本人の操作。移行前の控えで履歴は残す方針）の是非
