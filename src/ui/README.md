# ui

スプレッドシートの「PCSD」メニューと，サイドバーに表示する使い方を置く．

## メニュー

スプレッドシートを開くと，GASがシンプルトリガーの`onOpen`を呼び，「PCSD」メニューを足す．メニューの項目は，GASの関数を名前で呼び出す．

| 項目 | 呼ぶ関数 |
|---|---|
| 使い方 | `showUsage`（使い方をサイドバーに表示する） |
| シフトを作り直す | `remakeShiftPlanFromMenu`（`schedule/`） |
| シフトを送る | `sendShiftScheduleFromMenu`（`schedule/`） |
| カレンダーを作る | `createShiftCalendarFromMenu`（`schedule/`） |
| トリガーを設定する | `installHourlyTrigger`（`trigger/`） |

メニューから呼ぶ関数も，`main.ts`でexportしておく必要がある．exportしていない関数は，ビルドの出力から除かれる．

## 使い方のページ

`usage.html`は，スプレッドシートを使う人に向けた説明である．シートの書き方や，シフトの作り方・送り方の規則を変えたら，`usage.html`も更新する．

見た目のCSSは`usage.css`に分けて書く．GASにはプロジェクトのファイルをURLで配る仕組みがなく，HTMLから別のCSSファイルを読み込めない．そのため，ビルド（`rollup.config.mjs`）が`usage.html`の`<link rel="stylesheet" href="usage.css" />`を，CSSの中身を入れた`<style>`に置き換えて`dist/usage.html`に出力する．手元で`usage.html`をブラウザで開くと，同じ見た目を`link`で確かめられる．
