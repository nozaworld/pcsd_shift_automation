# Google Apps Script（GAS）

確認日: 2026-11-21．このリポジトリは，V8ランタイム（`appsscript.json`の`runtimeVersion`）で動かす．

## 何をするものか

Google Apps Scriptは，Googleのサーバーの上でJavaScriptを実行する仕組みである．GmailやGoogleスプレッドシートなどのGoogleのサービスを，JavaScriptから操作できる．サーバーを用意する必要はなく，決まった時刻に関数を動かす「トリガー」もGoogleが提供する．

## このリポジトリで使う理由

このリポジトリの処理は，Gmailでメールを送り，返信を読み，スプレッドシートに書く処理である．GASはGmailとスプレッドシートを認証の設定なしで操作でき，定期的な実行もトリガーで済む．そのため，サーバーを持たずに運用できる．

## 読むのに要る知識

### スプレッドシートに紐付いたスクリプト

このリポジトリのGASは，スプレッドシートに紐付いている（container-bound script）．`SpreadsheetApp.getActiveSpreadsheet()`は，紐付いたスプレッドシートを返す．スプレッドシートの「拡張機能 → Apps Script」から，GASエディタを開ける．

### サービス

GASは，Googleのサービスをグローバルな変数（サービス）として用意している．`import`せずに使える．このリポジトリで使うサービスは次のとおりである．

| サービス | 使う処理 |
|---|---|
| `GmailApp` | メールの送信，スレッドと返信の読み込み |
| `SpreadsheetApp` | シートの読み書き，メニューとサイドバー |
| `UrlFetchApp` | 生協の営業予定と学年暦のページの取得 |
| `HtmlService` | 使い方のHTMLをサイドバーに表示する |
| `Utilities`・`Session` | スクリプトのタイムゾーンでの日付の書式化，実行しているアカウントの取得 |

サービスの呼び出しは，Googleのサーバーとの通信になるので時間がかかる．シートを1セルずつ読むより，`getValues()`で範囲をまとめて読む方が速い．

### トリガー

トリガーは，関数を自動で呼ぶ仕組みである．GASには2種類のトリガーがある．

| 種類 | 設定の方法 | このリポジトリでの例 |
|---|---|---|
| シンプルトリガー | 決まった名前の関数を書くだけで動く | `onOpen`（スプレッドシートを開いたときに動く） |
| インストール型トリガー | GASエディタの「トリガー」の画面などで設定する | `sendShiftRequestEmail`などの時間主導型トリガー |

時間主導型トリガーは，指定した時刻の範囲（例: 9時台）の中で，GASが選ぶ分に動く．そのため，毎時のトリガーが何分に動くかは決まらない．

### 実行の上限

1回の実行は6分までである．シンプルトリガーは30秒までしか動けない．トリガーの合計の実行時間は，1日あたり，個人のアカウントで90分，Google Workspaceのアカウントで6時間までである．上限は予告なく変わることがあるので，公式の資料で確かめる．

### 権限と実行するアカウント

GASは，初めて実行するときに，使うサービスの権限（Gmailの送信など）をアカウントに求める．インストール型トリガーは，トリガーを作った人のアカウントの権限で動く．スプレッドシートを別の人が開いても，トリガーの処理は作った人として動く．そのため，トリガーを作った人のアカウントが使えなくなると，トリガーは動かなくなる．トリガーは実行の途中で権限を求められないので，権限が足りなければ失敗する．

### ログ

`console.log`・`console.warn`・`console.error`の出力は，GASエディタの「実行数」の画面で読める．トリガーの実行が例外で終わると，GASはトリガーを作った人にメールで知らせる．

## 資料

- [Apps Scriptの概要](https://developers.google.com/apps-script/overview)
- [トリガー（シンプルトリガー）](https://developers.google.com/apps-script/guides/triggers)
- [インストール型トリガー](https://developers.google.com/apps-script/guides/triggers/installable)
- [上限と割り当て](https://developers.google.com/apps-script/guides/services/quotas)
- [サービスのリファレンス](https://developers.google.com/apps-script/reference)
