# src

GASのコードを機能ごとのフォルダに分けて置く．入口は`main.ts`である．

| フォルダ | 役割 |
|---|---|
| [`request/`](request/README.md) | シフト提出依頼メールと未提出の人への催促の送信．営業予定と学年暦のページを読み，メールを組み立てて送る |
| [`reply/`](reply/README.md) | 返信の集計．返信の本文からシフトを読み，日付名のシートに書く |
| [`schedule/`](schedule/README.md) | シフトの作成と送信．日付名のシートの提出からシフトを割り当て，募集のスレッドへ返信して送る |
| [`sheets/`](sheets/README.md) | スプレッドシートの読み書き．各シートの形は，このフォルダのファイルだけが知る |
| [`mail/`](mail/README.md) | Gmailの送信と読み出し．GmailのAPIを呼ぶのは，このフォルダのファイルだけである |
| [`lib/`](lib/README.md) | 日付・時間帯・文字列・メールの本文の共通の処理 |
| [`trigger/`](trigger/README.md) | 毎時のトリガーの処理．setting シートの曜日と時刻から，その時に動かす処理を決める |
| [`ui/`](ui/README.md) | 「PCSD」メニューと，サイドバーに表示する使い方 |

## フォルダの間の依存

フォルダの間の依存は，次の図の矢印の向き（読み込む側から読み込まれる側）に限る．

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

`lib/`はほかのフォルダを読み込まず，`sheets/`は機能のフォルダを読み込まない．`mail/`は`lib/`だけを読み込む．機能のフォルダの間では，シフトの作成が受付の終わりまでの返信を書くために，`schedule/`だけが`reply/`を読み込む．`trigger/`は，毎時の実行で機能のフォルダの入口の関数を呼ぶので，機能のフォルダを読み込む．機能のフォルダは`trigger/`を読み込まない．この向きを守ると，シートの列や行の位置を変えるときに直すファイルが`sheets/`の中に限られ，Gmailの扱いを変えるときに直すファイルが`mail/`の中に限られる．`ui/`は，GASのメニューから関数名で呼び出すので，ほかのフォルダを読み込まない．

## GASから呼び出す関数

GASから呼び出す関数（トリガー・メニュー・エディタからの実行に使う関数）は，`main.ts`でexportする．Rollupは入口でexportされた関数を元の名前のままトップレベルの`function`宣言として残すが，GASは`export`文を解釈できないので，ビルドの設定（`rollup.config.mjs`）が出力の末尾の`export`文を取り除く．`main.ts`でexportしていない関数は，ほかから使われていなければRollupが出力から除くので，GASからは呼び出せない．

## 手元のNode.jsで確かめられるファイル

ファイル名が`Text`・`Page`で終わるファイル，`request/shopHours.ts`，`schedule/plan/`のファイル，`lib/`のファイルは，GASの機能を使わない．ただし，`lib/date.ts`の`formatDate`だけはGASの`Utilities`と`Session`を使う．GASの機能を使わない関数は，esbuildでまとめれば手元のNode.jsで動作を確かめられる．GASの機能を使う処理と，文字列を読む・組み立てる処理をファイルで分けているのは，この確かめ方をできるようにするためである．
