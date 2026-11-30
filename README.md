# pcsd_shift_automation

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

Node.js 22.23.5以上とpnpmが必要である．22.23.5は，2026-11-11のセキュリティリリースで16件の脆弱性を修正した22系の版である（Node.jsのブログの[Wednesday, November 11, 2026 Security Releases](https://nodejs.org/en/blog/vulnerability/november-2026-security-releases)）．`pnpm-workspace.yaml`の`engineStrict`により，22.23.5より古いNode.jsでは`pnpm install`が失敗する．

clone後に次を一度だけ実行する．`pnpm install`は，依存を入れたあとにprepareスクリプトでlefthookのフック（pre-commit・commit-msg・pre-push）を`.git/hooks`に入れる．

```sh
pnpm install
```

## GASへの反映

本番のGASのプロジェクトへの反映は，GitHub Actionsだけが行う．mainにPRをmergeすると，code-checksのworkflowが検査を行い，検査が通ったときだけdeployのjobが`clasp push`でGASのプロジェクトのファイルを`dist/`の内容で置き換える．手元から本番へ反映する手順は，このリポジトリには用意していない．

反映に失敗すると，GitHubがmergeした人にメールで知らせる．mergeした人は，Actionsの画面でdeployのjobのログを読んで原因を直し，jobを再実行する．`invalid_grant`のエラーで失敗したときは，認証情報が使えなくなっているので，次の節の手順で登録し直す．

deployのjobは，GitHubのenvironment「production」に置いた次の2つを使う．environment「production」はmainからのjobだけが使えるように，`scripts/setup-github-repo.sh`が設定する．

| 名前 | 種類 | 値 |
|---|---|---|
| `CLASPRC_JSON` | secret | 実行用の共有アカウントで`clasp login`したときに作られる`.clasprc.json`の全文 |
| `GAS_SCRIPT_ID` | variable | GASエディタの「プロジェクトの設定」にある「スクリプトID」 |

### 認証情報の登録と更新

Apps Script APIはサービスアカウントでは使えないので，deployのjobは，実行用の共有アカウントの認証情報で`clasp push`を行う．共有アカウントがGASのプロジェクトを書き換えるには，共有アカウントが，GASを紐付けたスプレッドシートの編集者であり，<https://script.google.com/home/usersettings>で「Google Apps Script API」をオンにしている必要がある．

登録する人は，リポジトリの管理者の権限で次を実行する．`clasp_config_auth`で保存先を一時的なフォルダに変えるのは，登録する人が自分のアカウントで使っている`~/.clasprc.json`を上書きしないためである．`clasp login`がブラウザを開いたら，共有アカウントでログインする．

```sh
auth_dir="$(mktemp -d)"
clasp_config_auth="$auth_dir/.clasprc.json" pnpm exec clasp login
gh secret set CLASPRC_JSON --env production < "$auth_dir/.clasprc.json"
rm "$auth_dir/.clasprc.json"
gh variable set GAS_SCRIPT_ID --env production --body "<スクリプトID>"
```

登録した認証情報は，6か月使われなかったとき（6か月mainへのmergeがなかったとき）と，共有アカウントのGoogleの設定でclaspへのアクセスを取り消したときに使えなくなる（Googleの[refresh tokenの期限](https://developers.google.com/identity/protocols/oauth2#expiration)）．使えなくなったら，上の手順の先頭から4行を実行して登録し直す．

## トリガー

GASのトリガーは，1時間おきに`runHourly`を呼ぶ1つだけである．このトリガーは，スプレッドシートの「PCSD」メニューの「トリガーを設定する」で作る．`runHourly`は，実行のたびにsetting シートの曜日と時刻を読み，シフト提出依頼メールの送信・返信の集計・シフトの作成・カレンダーの反映のうち，その時に動かすものを決める．曜日や時刻を変えたときも，今のトリガーのまま動く．判断の詳細は[src/trigger/README.md](src/trigger/README.md)に書いてある．

「トリガーを設定する」は，押した人がこのスクリプトに持つトリガーをすべて消してから作る．GASのスクリプトが消せるのは押した人のトリガーだけなので，前に別の人が手で設定したトリガーは，その人がGASエディタの「トリガー」の画面で消す．メールは，トリガーを設定した人のアカウントから送られる．

「PCSD」メニューを足す`onOpen`は，GASのシンプルトリガーなので，スプレッドシートを開くと自動で動く．

### 権限の承認のやり直し

コードが新しいGoogleのサービス（例: カレンダー）を使うようになると，mainへのmergeで反映された後に，そのサービスの権限の承認が要る．トリガーから実行するには，スクリプトが使うサービスの権限をすべて承認しておく必要があり，承認をやり直すまで毎時のトリガーが失敗する．そのようなPRをmergeした人は，deployのjobが終わった後，次のトリガーが動く前に，トリガーを設定したアカウントでスプレッドシートの「PCSD」メニューの「使い方」を押し，承認の画面で許可する．PRのテンプレートの確認の項目が，この承認を忘れないように促す．承認はスクリプト全体が使うサービスについて求められるので，何も書き込まない「使い方」でも承認できる．

## コマンド

| コマンド | 内容 |
|---|---|
| `pnpm build` | `src/`をビルドし，GASのプロジェクトに置くファイルを`dist/`に出力する |
| `pnpm typecheck` | `tsc --noEmit`で型を検査する |
| `pnpm test` | 実際の返信からシフトを作って表を表示し，割り当ての規則を守っているかを確かめる |
| `pnpm test:live` | 生協と学年暦の今のページを通信で読み，期間の営業時間と注記を表示する．手元で動かす |
| `pnpm lint` | Biomeで整形・Lint・importの並びを検査する |
| `pnpm lint:fix` | Biomeで整形とimportの並べ替えを行い，直せるLintの指摘を直す |

## ビルドの仕組み

Rollupとesbuildが`src/`をGASのV8ランタイムが解釈できる1つのJavaScriptファイルにまとめ，`appsscript.json`と使い方のHTMLとともに`dist/`に出力する．claspは`dist/`だけをアップロードする．型検査はTypeScript 7の`tsc`が別に行う．

## 注意点

`clasp push`は，GASのプロジェクトのファイルを`dist/`の内容で置き換える．GASエディタで直接書き加えたコードは，次のmainへのmergeで失われる．コードの変更は，このリポジトリの`src/`で行う．

スプレッドシートの編集者は，紐付いたGASのプロジェクトも編集できるので，自分のアカウントで`clasp login`すれば，手元から`clasp push`で本番を書き換えられる．運用者はsetting シートを書き換えるので，編集者から外すことはできない．本番のコードとmainの間にディスクレパンシーを生じさせないため，手元から`clasp push`を実行しない．Claude Codeの設定（`.claude/settings.json`）では，`clasp push`と`clasp deploy`を実行のたびに確認を求める操作にしている．

## ほかのREADME

README.mdはフォルダごとに置き，深いフォルダほど詳しく書く．

- [src/README.md](src/README.md): コードのフォルダの役割と依存の向き．各フォルダのREADME.mdへの案内もここにある
- [scripts/README.md](scripts/README.md): 規約の検査スクリプトとGitHubの設定
- [test/README.md](test/README.md): テストで確かめることと，返信のデータの書き方
- [docs/guide/README.md](docs/guide/README.md): リポジトリを引き継ぐ人に向けた技術の解説

設計の理由は[docs/design/](docs/design/README.md)にテーマごとに書いてある．設計の理由は，設計を変えるときと，設計に疑問をもったときに読む．ブランチ名・コミットメッセージの規約と作業上のルールは[AGENTS.md](AGENTS.md)に書いてある．

## 設計の理由

- [docs/design/README.md](docs/design/README.md): テーマごとの設計の理由の一覧
