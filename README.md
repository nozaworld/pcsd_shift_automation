# pcsd_auto_mail

PCSDのメールを自動で送信するGoogle Apps Script（GAS）のプロジェクトである．コードはTypeScriptで書き，ビルドした結果をclaspでGASへ送る．

## 準備

Node.js 22以上とpnpmが必要である．clone後に次を一度だけ実行する．`pnpm install`は，依存を入れたあとにprepareスクリプトでlefthookのフック（pre-commit・commit-msg・pre-push）を`.git/hooks`に入れる．

```sh
pnpm install
pnpm clasp login
```

claspがGASのプロジェクトを読み書きするには，GoogleアカウントのApps Script APIを有効にしておく必要がある．開発者は，<https://script.google.com/home/usersettings>で「Google Apps Script API」をオンにする．

送り先のGASプロジェクトは，リポジトリ直下の`.clasp.json`で指定する．`scriptId`はGASエディタの「プロジェクトの設定」にある「スクリプトID」であり，`rootDir`はビルドの出力先の`dist`に固定する．

```json
{
  "scriptId": "<スクリプトID>",
  "rootDir": "dist"
}
```

メールアドレスはコードに書かず，GASのスクリプトプロパティに置く．GASエディタの「プロジェクトの設定」にある「スクリプト プロパティ」で，次の2つを設定する．どちらかが未設定だと，メールを送る処理は例外を投げて止まる．

| プロパティ | 値 |
|---|---|
| `RECIPIENT_EMAIL` | シフト提出依頼メールの宛先 |
| `SENDER_EMAIL` | `timeLine`シートに送信者として記録するメールアドレス |

## コマンド

| コマンド | 内容 |
|---|---|
| `pnpm build` | `src/`を`dist/main.js`にまとめ，`appsscript.json`を`dist/`に複製する |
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
