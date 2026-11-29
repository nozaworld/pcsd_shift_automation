# Architecture Decision Records (ADR)

このリポジトリの設計と運用の決定を，決定のログとして残す．

ADRは，設計を変えるときと，設計に疑問をもったときに読む．プロジェクトの概要は，リポジトリ直下の[README.md](../../README.md)から各フォルダのREADME.mdへたどってつかむ．

## なぜADRを書くのか

- 設計の理由を，決めた人の頭の中だけに残さず，後から誰でも確かめられるようにする．
- 設計を変える人が，前の決定の前提と，受け入れたトレードオフを知ってから変えられるようにする．

## 運用ルール

- 設計の理由は，このディレクトリに1ファイル1決定で書く．README.mdは，関係するADRを「関連ADR」の節でリンクする．
- ファイル名は`YYYYMMDD-title.md`にする．`title`は内容が分かる英語のkebab-caseにする．
- 決定のログとして小さく分けて書く．
- 書式は[template.md](./template.md)に従う．
- 過去のADRで書き換えてよいのは`Status`の節だけである．本文は書き換えず，ファイルも削除しない．
- 決定が変わったら新しいADRを足し，古いADRの`Status`を`superseded`（後継のADRへのリンク付き）か`deprecated`にする．決定の一部だけが変わったときは，`accepted`の後に，変わった条項と後継のADRを括弧で書く．
- ADRを足したら，この索引と，関係するフォルダのREADME.mdの「関連ADR」を更新する．

## 節の構成

| 節 | 内容 |
|---|---|
| Status | `proposed`・`accepted`・`rejected`・`deprecated`・`superseded` |
| Situation | 決定したときの状況と制約 |
| Context | 決定が必要になった動機 |
| Material for decision | 決定のときに参照した材料 |
| Decision | 決定の内容と，その理由 |
| Consequences | 決定によって生じる結果（良い面とトレードオフ） |

## 索引

| 日付 | タイトル | Status |
|---|---|---|
| 2026-11-29 | [設計の理由はADRに書き，README.mdからリンクする](./20261129-record-design-reasons-in-adrs.md) | accepted |
| 2026-11-29 | [宛先などの実データと設定はスプレッドシートに置く](./20261129-keep-recipients-and-settings-in-spreadsheet.md) | accepted |
| 2026-11-29 | [RollupとesbuildでGASに置く1つのJavaScriptファイルを作る](./20261129-bundle-with-rollup-and-esbuild.md) | accepted |
| 2026-11-29 | [使い方のページのCSSは別のファイルに書き，ビルドでHTMLに入れる](./20261129-inline-usage-css-at-build.md) | accepted |
| 2026-11-29 | [src/のフォルダの間の依存の向きを決める](./20261129-restrict-folder-dependencies.md) | accepted |
| 2026-11-29 | [GASの機能を使う処理と，文字列を読む・組み立てる処理をファイルで分ける](./20261129-separate-gas-calls-from-text-processing.md) | accepted |
| 2026-11-29 | [シフトの割り当てのテストは規則の検査と表の目視で行う](./20261129-check-shift-plans-by-rules-and-reading.md) | accepted |
| 2026-11-29 | [生協と学年暦のページの読み取りのテストは手元で手で動かす](./20261129-run-live-page-tests-by-hand.md) | accepted |
| 2026-11-29 | [すべての処理を1時間おきの1つのトリガーから動かす](./20261129-run-all-jobs-from-one-hourly-trigger.md) | accepted |
| 2026-11-29 | [依頼メールは「依頼の時」の時台に1回だけ試し，同じ日の記録があれば送らない](./20261129-try-request-mail-once-per-hour-slot.md) | accepted |
| 2026-11-29 | [依頼メールは下書きを作ってから送る](./20261129-send-request-mail-via-draft.md) | accepted |
| 2026-11-29 | [読めない値で処理を止めず，人が気付ける形で残す](./20261129-keep-unreadable-values-for-people-to-notice.md) | accepted |
| 2026-11-29 | [実行者のアカウントから送ったメールを提出として読まないようにする](./20261129-skip-executor-mails-when-reading-replies.md) | accepted |
| 2026-11-29 | [Gmailの型とスレッドが見つからないときの例外をmail/の中に閉じ込める](./20261129-hide-gmail-types-in-mail-folder.md) | accepted |
| 2026-11-29 | [募集の締めを提出期限と確認依頼の時刻の2回にする](./20261129-close-requests-twice.md) | accepted |
| 2026-11-29 | [シフトのメールはToを送ったアカウント自身にし，宛先をCcに入れる](./20261129-send-shift-mail-to-self-with-cc.md) | accepted |
| 2026-11-29 | [カレンダーの予定はタグで見分け，日ごとに比べて作り直す](./20261129-sync-calendar-by-day-with-tag.md) | accepted |
| 2026-11-29 | [setting シートの項目がないときと値が読めないときの扱いを分ける](./20261129-default-missing-setting-items.md) | accepted |
| 2026-11-29 | [日付名のシートの「シフト」の列をC列に初めから置く](./20261129-reserve-shift-column-c.md) | accepted |
| 2026-11-29 | [経験者の選び方で，研修できる時間を偏りの値より優先する](./20261129-prioritize-training-time-over-balance.md) | accepted |
| 2026-11-29 | [勤務の偏りは「勤務時間の2乗 ÷ 出した時間」の和で測る](./20261129-balance-by-squared-hours-over-submitted.md) | accepted |
