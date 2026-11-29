# src

GASのコードを機能ごとのフォルダに分けて置く．入口は`main.ts`である．

| フォルダ | 役割 |
|---|---|
| [`request/`](request/README.md) | シフト提出依頼メールと未提出の人への催促の送信．営業予定と学年暦のページを読み，メールを組み立てて送る |
| [`reply/`](reply/README.md) | 返信の集計．返信の本文からシフトを読み，日付名のシートに書く |
| [`schedule/`](schedule/README.md) | シフトの作成と送信．日付名のシートの提出からシフトを割り当て，募集のスレッドへ返信する |
| [`sheets/`](sheets/README.md) | スプレッドシートの読み書き．各シートの形は，このフォルダのファイルだけが知る |
| [`mail/`](mail/README.md) | Gmailの送信と読み出し．GmailのAPIを呼ぶのは，このフォルダのファイルだけである |
| [`lib/`](lib/README.md) | 日付・時間帯・文字列・メールの本文の共通の処理 |
| [`trigger/`](trigger/README.md) | 毎時のトリガーの処理．setting シートの曜日と時刻から，その時に動かす処理を決める |
| [`ui/`](ui/README.md) | 「PCSD」メニューと，サイドバーに表示する使い方 |

## フォルダの間の依存

フォルダの間の依存は，次の図の矢印の向き（読み込む側から読み込まれる側）に限る．`ui/`は，ほかのフォルダから独立している．

```mermaid
flowchart TD
  trigger --> request
  trigger --> reply
  trigger --> schedule
  trigger --> sheets
  request --> sheets
  reply --> sheets
  schedule --> sheets
  schedule --> reply
  request --> mail
  reply --> mail
  schedule --> mail
  request --> lib
  reply --> lib
  schedule --> lib
  sheets --> lib
  mail --> lib
```

## GASから呼び出す関数

GASから呼び出す関数（トリガー・メニュー・エディタからの実行に使う関数）は，`main.ts`でexportする．ビルドの設定（`rollup.config.mjs`）は，Rollupの出力の末尾の`export`文を取り除き，関数をトップレベルの`function`宣言として残す．

## 手元のNode.jsで確かめられるファイル

ファイル名が`Text`・`Page`で終わるファイル，`request/shopHours.ts`，`schedule/plan/`のファイル，`lib/`のファイル（`lib/date.ts`の`formatDate`を除く）は，GASの機能を使わない．GASの機能を使わない関数は，esbuildでまとめれば手元のNode.jsで動作を確かめられる．

## 関連ADR

- [src/のフォルダの間の依存の向きを決める](../docs/adr/20261129-restrict-folder-dependencies.md)
- [GASの機能を使う処理と，文字列を読む・組み立てる処理をファイルで分ける](../docs/adr/20261129-separate-gas-calls-from-text-processing.md)
- [RollupとesbuildでGASに置く1つのJavaScriptファイルを作る](../docs/adr/20261129-bundle-with-rollup-and-esbuild.md)
