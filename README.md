# pcsd_auto_mail

PCSDのメールを自動で送信するGoogle Apps Script（GAS）のプロジェクトである．コードはTypeScriptで書き，ビルドした結果をclaspでGASへ送る．

## 準備

Node.js 22以上とpnpmが必要である．clone後に次を一度だけ実行する．`pnpm install`は，依存を入れたあとにprepareスクリプトでlefthookのフック（pre-commit・commit-msg・pre-push）を`.git/hooks`に入れる．

```sh
pnpm install
pnpm clasp login
```

claspがGASのプロジェクトを読み書きするには，GoogleアカウントのApps Script APIを有効にしておく必要がある．開発者は，<https://script.google.com/home/usersettings>で「Google Apps Script API」をオンにする．

送り先のGASプロジェクトは，リポジトリ直下の`.clasp.json`で指定する．`.clasp.json`は人ごとに手元で作り，コミットしない（`.gitignore`に入れてある）．ひな形の`.clasp.example.json`をコピーし，`scriptId`の値を，GASエディタの「プロジェクトの設定」にある「スクリプトID」に書き換える．`rootDir`はビルドの出力先の`dist`に固定しているので，書き換えない．

```sh
cp .clasp.example.json .clasp.json
```

## スプレッドシートの設定

宛先などの実データはコードに書かず，GASを紐付けたスプレッドシートに置く．コードを読めない人も，スプレッドシートを書き換えるだけで設定を変更できるようにするためである．

送信の処理は，`setting`シートだけを設定として読む．`setting`シートはA列が項目名，B列が値の表で，1行目は見出しである．コードは項目名で値を探すので，行の順番は問わない．

| 項目名 | 値 |
|---|---|
| 宛先 | シフト提出依頼メールの宛先 |
| シフト依頼自動送信 | チェックボックス．チェックが外れていればシフト提出依頼メールを送らない |
| シフト自動送信 | チェックボックス．チェックがあれば，`closeShiftRequest`が作ったシフトをそのまま送る |

「宛先」か「シフト依頼自動送信」がないか値が空だと，送信の処理は例外を投げ，メールを送らずに止まる．「シフト自動送信」は，ないか値が空でも例外を投げず，シフトを送らないだけにする．この項目を足す前に反映しても，シフト提出依頼メールの送信が止まらないようにするためである．`timeLine`シートの送信者には，設定ではなく，スクリプトを実行しているアカウント（トリガーの持ち主）のアドレスを記録する．

スプレッドシートの操作方法は`src/ui/usage.html`に書いてある．スプレッドシートを開くと「PCSD」メニューが追加され，メニューの「使い方」から`src/ui/usage.html`をサイドバーに表示できる．`src/ui/usage.html`はスプレッドシートを使う人に向けた説明なので，シートの使い方を変えたら`src/ui/usage.html`も更新する．

見た目のCSSは`src/ui/usage.css`に分けて書く．GASにはプロジェクトのファイルをURLで配る仕組みがなく，HTMLから別のCSSファイルを読み込めない．そのため，ビルドが`src/ui/usage.html`の`<link rel="stylesheet" href="usage.css" />`を，CSSの中身を入れた`<style>`に置き換える．手元で`src/ui/usage.html`をブラウザで開くと，同じ見た目を`link`で確かめられる．

## トリガー

GASのトリガーは，GASエディタの「トリガー」の画面で手で設定する．コードはトリガーを作らない．

| 関数 | 種類 | 内容 |
|---|---|---|
| `sendShiftRequestEmail` | 時間主導型（毎週） | シフト提出依頼メールを送る．送るのは2週間に1回の送信する週だけで，出勤日が1日もない2週間も送らない |
| `closeShiftRequest` | 時間主導型（毎週月曜日の9時台） | 受付の終わりまでに届いた返信を書き終えてから，シフトを作って日付名のシートの右端の列に書く．作るのは最新の募集の受付が今日の9:00に終わった週だけで，シフトの列がすでにあれば何もしない．「シフト自動送信」にチェックがあり，まだ送っていなければ，作った直後にシフトを送る．最後に，シート名の日付が4か月より前の日付名のシートを削除する |
| `collectShiftReplies` | 時間主導型（1時間おき） | 返信を日付名のシートに書き込む．送信の日時から，その直後の月曜日の9:00までだけ処理し，それ以外の時間は何もせずに終わる |

`collectShiftReplies`は，毎時の実行で同じ返信を書き直さないよう，最後に書き込んだ返信の受信日時を`timeLine`シートのG列に記録し，それより後に届いた返信だけを書き込む．同じ人が出し直した場合は，その人の列を新しい返信で書き直す．シフト作成者がシートを手で直しても，その人が出し直さない限り，手で直した内容は残る．

シフトは，募集のスレッドの1通目への返信として送る．To は送ったアカウント自身で，「宛先」のアドレスは Cc に入れる．GASの資料には，自分が送ったメールに`replyAll`で返信したときの宛先が書かれていないためである．送った日時は`timeLine`シートのH列に記録し，自動の送信はH列に記録があれば送らない．「PCSD」メニューの「シフトを送る」（`sendShiftScheduleFromMenu`）は，H列に記録があれば送り直してよいかを確かめてから送る．

毎時のトリガーはGASが選ぶ分に動くので，最後の`collectShiftReplies`の実行から受付の終わりまでに届いた返信は，`collectShiftReplies`では書かれない．`closeShiftRequest`がシフトを作る前にこの返信を書くので，シフトには受付の終わりまでのすべての返信が入る．

`collectShiftReplies`は，シートやスレッドが見つからないなど集計を続けられないときに例外を投げる．GASはトリガーの失敗をトリガーの持ち主にメールで知らせるので，集計が止まったことに気付ける．

## コマンド

| コマンド | 内容 |
|---|---|
| `pnpm build` | `src/`を`dist/main.js`にまとめ，`appsscript.json`を`dist/`に複製する．`src/ui/usage.css`を埋め込んだ`src/ui/usage.html`を`dist/usage.html`に出力する |
| `pnpm typecheck` | `tsc --noEmit`で型を検査する |
| `pnpm check` | Biomeで整形・Lint・importの並びを検査する |
| `pnpm check:fix` | Biomeで整形とimportの並べ替えを行い，直せるLintの指摘を直す |
| `pnpm push` | ビルドしてから`clasp push`で`dist/`をGASへ送る |

## ビルドの仕組み

clasp 3.xはTypeScriptを変換しない．そのため，このリポジトリではRollupが`src/main.ts`を入口にしてファイルを1つにまとめ，esbuildが型注釈を除いてGASのV8ランタイムが解釈できる構文（ES2019）に変換する．型検査はTypeScript 7の`tsc`が別に行う．TypeScript 7は従来のJavaScript APIを持たないので，Rollupの公式TypeScriptプラグインは使えない．

GASから呼び出す関数（トリガー・メニュー・エディタからの実行に使う関数）は，`src/main.ts`でexportする．Rollupは入口でexportされた関数を元の名前のままトップレベルの`function`宣言として残すが，GASは`export`文を解釈できないので，ビルドの設定が出力の末尾の`export`文を取り除く．`src/main.ts`でexportしていない関数は，ほかから使われていなければRollupが出力から除くので，GASからは呼び出せない．

## 注意点

`clasp push`は，GASプロジェクトのファイルを`dist/`の内容で置き換える．GASエディタで直接書き加えたコードは，次の`pnpm push`で失われる．コードの変更は，このリポジトリの`src/`で行う．

`pnpm push`は本番のGASプロジェクトを書き換えるので，Claude Codeの設定（`.claude/settings.json`）では，`clasp push`・`clasp deploy`・`pnpm push`を実行のたびに確認を求める操作にしている．

## 開発の進め方

ブランチ名・コミットメッセージの規約と作業上のルールは[AGENTS.md](AGENTS.md)に，検査スクリプトとGitHubの設定は[scripts/README.md](scripts/README.md)に書いてある．
