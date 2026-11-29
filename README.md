# pcsd_auto_mail

PCSDのシフトの募集から，シフトの作成と送信までを自動で行うGoogle Apps Script（GAS）のプロジェクトである．コードはTypeScriptで書く．ビルドした結果をclaspでGoogleのサーバーにアップロードすると，GASのプロジェクトで実行できるようになる．

## 全体の流れ

スクリプトは，既定では2週間に1回，翌週からの平日10日分の営業時間をメンバーに送り，シフトの提出を依頼する．スクリプトはメンバーの返信を毎時集計し，スプレッドシートに書く．提出期限を過ぎると，スクリプトは集めた提出からシフトを作り，確認依頼の時刻に期限の後の訂正を入れて作り直してから，募集のメールのスレッドへ返信する．送る曜日・時刻と提出期限は，スプレッドシートのsetting シートで決める．募集の期間の長さと送信の周期は，[`src/lib/period.ts`](src/lib/period.ts)の定数で決める．

```mermaid
flowchart LR
  A["シフト提出依頼メールの送信<br>2週間に1回，依頼の曜日と時"] --> B["返信の集計<br>受付の間，毎時"]
  B --> C["シフトの作成<br>提出期限と確認依頼の時刻の2回"]
  C --> D["シフトの送信<br>自動，または「PCSD」メニューから"]
```

宛先などの実データは，GASを紐付けたスプレッドシートに置く．スプレッドシートを使う人に向けた説明は，スプレッドシートの「PCSD」メニューの「使い方」で表示する．

## 準備

Node.js 22以上とpnpmが必要である．Node.jsの22系は，2026-11-11のセキュリティリリースで16件の脆弱性を修正した22.23.5以上を使う（[Node.jsのお知らせ](https://nodejs.org/en/blog/vulnerability/november-2026-security-releases)）．

clone後に次を一度だけ実行する．`pnpm install`は，依存を入れたあとにprepareスクリプトでlefthookのフック（pre-commit・commit-msg・pre-push）を`.git/hooks`に入れる．

```sh
pnpm install
pnpm clasp login
```

claspがGASのプロジェクトを読み書きするには，GoogleアカウントのApps Script APIを有効にしておく必要がある．開発者は，<https://script.google.com/home/usersettings>で「Google Apps Script API」をオンにする．

アップロード先のGASのプロジェクトは，リポジトリ直下の`.clasp.json`で指定する．`.clasp.json`は人ごとに手元で作り，`.gitignore`に入れてある．ひな形の`.clasp.example.json`をコピーし，`scriptId`の値を，GASエディタの「プロジェクトの設定」にある「スクリプトID」に書き換える．`rootDir`はビルドの出力先の`dist`のままにする．

```sh
cp .clasp.example.json .clasp.json
```

## トリガー

GASのトリガーは，1時間おきに`runHourly`を呼ぶ1つだけである．このトリガーは，スプレッドシートの「PCSD」メニューの「トリガーを設定する」で作る．`runHourly`は，実行のたびにsetting シートの曜日と時刻を読み，シフト提出依頼メールの送信・返信の集計・シフトの作成・カレンダーの反映のうち，その時に動かすものを決める．曜日や時刻を変えても，トリガーを設定し直す必要はない．判断の詳細は[src/trigger/README.md](src/trigger/README.md)に書いてある．

「トリガーを設定する」は，押した人がこのスクリプトに持つトリガーをすべて消してから作る．GASのスクリプトはほかのアカウントのトリガーを消せないので，前に別の人が手で設定したトリガーは，その人がGASエディタの「トリガー」の画面で消す．メールは，トリガーを設定した人のアカウントから送られる．

スプレッドシートを開いたときに「PCSD」メニューを足す`onOpen`は，GASのシンプルトリガーなので設定は要らない．

### 権限の承認のやり直し

コードが新しいGoogleのサービス（例: カレンダー）を使うようになると，反映（`pnpm push`）の後に，そのサービスの権限の承認が要る．承認していない権限を使うスクリプトはトリガーから実行できないので，承認をやり直すまで，毎時のトリガーが失敗する．反映した後は，次のトリガーが動く前に，スプレッドシートの「PCSD」メニューの「使い方」を押し，承認の画面で許可する．承認はスクリプト全体が使うサービスについて求められるので，何も書き込まない「使い方」でも承認できる．

## コマンド

| コマンド | 内容 |
|---|---|
| `pnpm build` | `src/`をビルドし，GASのプロジェクトに置くファイルを`dist/`に出力する |
| `pnpm typecheck` | `tsc --noEmit`で型を検査する |
| `pnpm test` | 実際の返信からシフトを作って表を表示し，割り当ての規則を守っているかを確かめる |
| `pnpm test:live` | 生協と学年暦の今のページを通信で読み，期間の営業時間と注記を表示する．手元で動かす |
| `pnpm check` | Biomeで整形・Lint・importの並びを検査する |
| `pnpm check:fix` | Biomeで整形とimportの並べ替えを行い，直せるLintの指摘を直す |
| `pnpm push` | ビルドしてから`clasp push`で`dist/`をGASのプロジェクトにアップロードする |

## ビルドの仕組み

Rollupとesbuildが`src/`をGASのV8ランタイムが解釈できる1つのJavaScriptファイルにまとめ，`appsscript.json`と使い方のHTMLとともに`dist/`に出力する．claspは`dist/`だけをアップロードする．型検査はTypeScript 7の`tsc`が別に行う．

## 注意点

`clasp push`は，GASのプロジェクトのファイルを`dist/`の内容で置き換える．GASエディタで直接書き加えたコードは，次の`pnpm push`で失われる．コードの変更は，このリポジトリの`src/`で行う．

`pnpm push`は本番のGASのプロジェクトを書き換えるので，Claude Codeの設定（`.claude/settings.json`）では，`clasp push`・`clasp deploy`・`pnpm push`を実行のたびに確認を求める操作にしている．

## ほかのREADME

README.mdはフォルダごとに置き，深いフォルダほど詳しく書く．

- [src/README.md](src/README.md): コードのフォルダの役割と依存の向き．各フォルダのREADME.mdへの案内もここにある
- [scripts/README.md](scripts/README.md): 規約の検査スクリプトとGitHubの設定
- [test/README.md](test/README.md): テストで確かめることと，返信のデータの書き方
- [docs/guide/README.md](docs/guide/README.md): リポジトリを引き継ぐ人に向けた技術の解説

設計の理由は[docs/adr/](docs/adr/README.md)のADRに書いてある．ADRは，設計を変えるときと，設計に疑問をもったときに読む．ブランチ名・コミットメッセージの規約と作業上のルールは[AGENTS.md](AGENTS.md)に書いてある．

## 関連ADR

- [宛先などの実データと設定はスプレッドシートに置く](docs/adr/20261129-keep-recipients-and-settings-in-spreadsheet.md)
- [RollupとesbuildでGASに置く1つのJavaScriptファイルを作る](docs/adr/20261129-bundle-with-rollup-and-esbuild.md)
- [すべての処理を1時間おきの1つのトリガーから動かす](docs/adr/20261129-run-all-jobs-from-one-hourly-trigger.md)
