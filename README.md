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

Node.js 22.23.5以上とpnpm，Rust（rustup），wasm-bindgen CLI，binaryen（wasm-opt）が必要である．Rustのバージョンとtargetは`rust-toolchain.toml`で固定してあり，rustupが自動で入れる．wasm-bindgen CLIは，`Cargo.lock`のwasm-bindgenと同じバージョンを`cargo install wasm-bindgen-cli --version <バージョン> --locked`で入れる．binaryenは，Macなら`brew install binaryen`で入れる．22.23.5は，2026-11-11のセキュリティリリースで16件の脆弱性を修正した22系の版である（Node.jsのブログの[Wednesday, November 11, 2026 Security Releases](https://nodejs.org/en/blog/vulnerability/november-2026-security-releases)）．`pnpm-workspace.yaml`の`engineStrict`により，22.23.5より古いNode.jsでは`pnpm install`が失敗する．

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

GASのトリガーは，1時間おきに`runHourly`を呼ぶ1つだけである．このトリガーは，スプレッドシートの「PCSD」メニューの「トリガーを設定する」で作る．`runHourly`は，実行のたびにsetting シートの曜日と時刻を読み，シフト提出依頼メールの送信・返信の集計・シフトの作成・カレンダーの反映のうち，その時に動かすものを決める．曜日や時刻を変えたときも，今のトリガーのまま動く．判断の詳細は[src/trigger/README.md](src/trigger/README.md)に書いてある．

「トリガーを設定する」は，押した人がこのスクリプトに持つトリガーをすべて消してから作る．GASのスクリプトが消せるのは押した人のトリガーだけなので，前に別の人が手で設定したトリガーは，その人がGASエディタの「トリガー」の画面で消す．メールは，トリガーを設定した人のアカウントから送られる．

「PCSD」メニューを足す`onOpen`は，GASのシンプルトリガーなので，スプレッドシートを開くと自動で動く．

### 権限の承認のやり直し

コードが新しいGoogleのサービス（例: カレンダー）を使うようになると，反映（`pnpm gas:push`）の後に，そのサービスの権限の承認が要る．トリガーから実行するには，スクリプトが使うサービスの権限をすべて承認しておく必要があり，承認をやり直すまで毎時のトリガーが失敗する．反映した後は，次のトリガーが動く前に，スプレッドシートの「PCSD」メニューの「使い方」を押し，承認の画面で許可する．承認はスクリプト全体が使うサービスについて求められるので，何も書き込まない「使い方」でも承認できる．

## コマンド

| コマンド | 内容 |
|---|---|
| `pnpm build` | `crates/plan/`をwasmにしてから`src/`をビルドし，GASのプロジェクトに置くファイルを`dist/`に出力する |
| `pnpm build:wasm` | `crates/plan/`をwasmにし，wasm-bindgenのJavaScriptとbase64のwasmを`crates/plan/pkg/`に出力する．`typecheck`・`test`・`bench`も先に実行する |
| `pnpm typecheck` | `tsc --noEmit`で型を検査する |
| `pnpm bench` | シフトの割り当てのTypeScriptの実装とwasmの実装の時間を比べ，結果が一致するかを表示する |
| `pnpm test` | 実際の返信からシフトを作って表を表示し，割り当ての規則を守っているかを確かめる |
| `pnpm test:live` | 生協と学年暦の今のページを通信で読み，期間の営業時間と注記を表示する．手元で動かす |
| `pnpm lint` | Biomeで整形・Lint・importの並びを検査する |
| `pnpm lint:fix` | Biomeで整形とimportの並べ替えを行い，直せるLintの指摘を直す |
| `pnpm gas:push` | 実行できる状態かを検査し，ビルドしてから`clasp push`で`dist/`をGASのプロジェクトにアップロードする |

## ビルドの仕組み

Rollupとesbuildが`src/`をGASのV8ランタイムが解釈できる1つのJavaScriptファイルにまとめ，`appsscript.json`と使い方のHTMLとともに`dist/`に出力する．claspは`dist/`だけをアップロードする．型検査はTypeScript 7の`tsc`が別に行う．

シフトの割り当て（`src/schedule/plan/`）は，Rustで書いた`crates/plan/`をwasmにして使う．`pnpm build:wasm`は，wasm-bindgenでデバッグ用の名前を落とし，wasm-optの`-Oz`で縮めてから，wasmをbase64の文字列にする．Rollupはその文字列を`dist/main.js`に入れる．GASでは，締めの実行の中でwasmを同期で読み込む．GASのV8には`TextEncoder`・`TextDecoder`がないので，`src/schedule/plan/textCodec.ts`がUTF-8だけを扱う代わりを入れる．

## 注意点

`clasp push`は，GASのプロジェクトのファイルを`dist/`の内容で置き換える．GASエディタで直接書き加えたコードは，次の`pnpm gas:push`で失われる．コードの変更は，このリポジトリの`src/`で行う．

`pnpm gas:push`は，`origin/main`の最新のcommitをcheckoutし，commitしていない変更とGitの管理下にないファイルがない状態でだけ実行できる．条件を満たさないと，`scripts/check-gas-push.sh`がアップロードの前に止める．ただし，`pnpm exec clasp push`を直接実行すると，この検査を通らずにアップロードできるため，GASへの反映には`pnpm gas:push`だけを使う．

`pnpm gas:push`は本番のGASのプロジェクトを書き換えるので，Claude Codeの設定（`.claude/settings.json`）では，`clasp push`・`clasp deploy`・`pnpm gas:push`を実行のたびに確認を求める操作にしている．

## ほかのREADME

README.mdはフォルダごとに置き，深いフォルダほど詳しく書く．

- [src/README.md](src/README.md): コードのフォルダの役割と依存の向き．各フォルダのREADME.mdへの案内もここにある
- [scripts/README.md](scripts/README.md): 規約の検査スクリプトとGitHubの設定
- [test/README.md](test/README.md): テストで確かめることと，返信のデータの書き方
- [docs/guide/README.md](docs/guide/README.md): リポジトリを引き継ぐ人に向けた技術の解説

設計の理由は[docs/design/](docs/design/README.md)にテーマごとに書いてある．設計の理由は，設計を変えるときと，設計に疑問をもったときに読む．ブランチ名・コミットメッセージの規約と作業上のルールは[AGENTS.md](AGENTS.md)に書いてある．

## 設計の理由

- [docs/design/README.md](docs/design/README.md): テーマごとの設計の理由の一覧
