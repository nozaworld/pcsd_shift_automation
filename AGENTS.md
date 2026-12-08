# このリポジトリについて

PCSDのシフトの募集から，シフトの作成と送信までを自動で行うGoogle Apps Script（GAS）のリポジトリ．

人とAIエージェント（Claude Codeほか）が共通で読む開発ガイド．`CLAUDE.md`は`@AGENTS.md`の1行でこのファイルを読み込むだけなので，編集はこのファイルに対して行う．

## 環境

- コードはTypeScriptで書き，パッケージ管理はpnpm，整形とLintはBiome，型検査は`tsc`（TypeScript 7）で行う．
- GASへの反映はclasp（3.x）で行う．clasp 3.xはTypeScriptを変換しないため，Rollupとesbuildで`dist/`に1つのJavaScriptファイルを出力し，`dist/`だけをpushする．
- Node.jsは22.23.5以上（`package.json`の`engines`）．
- シフトの割り当て（`src/schedule/plan/`）はRustでも書き，wasm-bindgenでwasmにして`dist/main.js`に埋め込む．Rustのバージョンは`rust-toolchain.toml`で固定する．

## リポジトリ構成

```
.github/          PR・issueテンプレート，ラベル定義，Actions（pr-checks・code-checks）
.claude/          Claude Codeの権限設定（settings.json），共有のskill（skills/）
scripts/          規約の検査，GitHubの設定のシェルスクリプト
src/              GASのコード（入口はsrc/main.ts，フォルダの役割はsrc/README.md）
test/             Vitestのテストと，名字を置き換えた実際の返信のデータ（test/README.md）
crates/plan/      シフトの割り当てのRustのcrate（wasmにしてGASで使う）
bench/            TypeScriptとwasmの割り当ての時間の比較（pnpm bench）
docs/design/      テーマごとの設計の理由（docs/design/README.md）
docs/guide/       リポジトリを引き継ぐ人に向けた技術の解説
LICENSE           MIT License
appsscript.json   GASのマニフェスト（ビルド時にdist/へ複製する）
rollup.config.mjs src/からdist/を作るビルドの設定
Cargo.toml        Rustのworkspace（rust-toolchain.tomlでバージョンを固定する）
lefthook.yml      commit・push前に動かす検査
.editorconfig     エディタの基本の設定（整形の規則の正本はbiome.json）
```

README.mdには，仕様，実行の手順，注意点，確かめた結果など，コードから読み取れない内容だけを書く．設計の理由は`docs/design/`にテーマごとに書き，README.mdの末尾の「設計の理由」の節からリンクする．各ファイルの処理の詳細は書かない．README.mdは`src/`の各フォルダにも置き，リポジトリ直下は全体を抽象的に，深いフォルダほど詳しく書く．同じ内容は2か所に書かず，浅いREADME.mdから深いREADME.mdへ案内する．流れや依存の向きは，必要に応じてmermaidの図で示す．フォルダを足したり役割を変えたりしたら，該当するREADME.md（全体の構成に関わるならリポジトリ直下のREADME.mdも）を更新する．

## はじめに（clone後に一度だけ行う）

```sh
pnpm install   # prepareスクリプトがlefthookのフック（pre-commit・commit-msg・pre-push）を入れる
pnpm clasp login
```

`.clasp.json`の作り方はREADME.mdを参照する．

## コーディング規約

- Biome（インデントは空白2つ，1行100文字）と`tsc --noEmit`の検査を通す．`pnpm lint:fix`で整形とimportの並べ替えを行う．
- `tsconfig.json`は，`strict`に加えて，`@tsconfig/strictest`に含まれる型の検査のオプションを有効にしている．Biomeの`useLiteralKeys`は，`noPropertyAccessFromIndexSignature`が求める`process.env["FROM"]`の書き方と一致しないので切っている．
- 定数の配列と表には`as const`を付け，関数の中で書き換えない配列の引数は`readonly T[]`にする．クラスのプロパティは，再代入しなければ`readonly`にする（Biomeの`useReadonlyClassProperties`が検査する）．`type`のプロパティには付けない．
- シートの`getValue()`・`getValues()`の値は`any`型なので，`unknown`（`unknown[][]`）の変数で受け，`typeof`・`instanceof`で確かめるか`String()`で文字列にしてから使う．
- GASから呼び出す関数（トリガー・メニュー・エディタからの実行）は`src/main.ts`でexportする．exportしない関数は，使われていなければビルドの出力から除かれる．
- コードにコメントを書かず，設計の理由をコメントで記さない．設計の理由は`docs/design/`に，仕様・実行の手順・注意点はREADME.mdに書く．設計の理由と仕様の正本はこの2か所なので，コメントに同じ内容を書くと正本が2か所になり，片方だけを直したときにずれが生じる．コメントはLintや型検査の対象外で，古い記述が検査で見つからずに残る（[docs/design/process.md](docs/design/process.md)）．Biomeや`tsc`への指示のコメント（`biome-ignore`など）は書いてよい．

## 現在地

変わりやすい状況はこのファイルに書かず，次の正本を参照する．作業の前に読むこと．

- 今の仕様: コードと設定
- 実行の手順と注意点: README.md
- 進行中の作業と未解決の問い: GitHubのopenなissue（`gh issue list`）

## 開発フロー

- `origin/main`からブランチを切る．名前は`<type>/<slug>`（issueがあれば`<type>/<issue番号>-<slug>`）．
- PRのタイトルもConventional Commits形式にし，CIのpassを待ってsquash mergeする．
- PRを積み重ねない（別のPRのブランチをbaseにしない）．squash mergeでは，後のPRがmainと衝突する．PRはmainをbaseに1つずつ出し，前のPRに依存する変更は，前のPRがmergeされてから`origin/main`の上に載せ直す．PRを作ったら，mainにmergeできる状態（`mergeStateStatus`が`CLEAN`）かを確かめる．
- 規約の検査は，手元ではlefthook（`lefthook.yml`），GitHub上ではActions（`.github/workflows/`）が行う．mainのrulesetは`scripts/setup-github-repo.sh`が設定する（`scripts/README.md`）．

## 作業上のルール

- ファイルの作成・編集，コマンドの実行は，明示的な指示がない限り行わない．
- 作業内容やコマンドは，実行前に提示し，承認を得てから実行する．
- コミットは，このルールの例外とする．機能ごとに，私の指示なしに，適切なコメント（コミットメッセージ）をつけて適宜行うこと．コミットは作業用のブランチ（`<type>/<slug>`）上で行い，mainには直接コミットしない．
- push・PRの作成・merge，GASへの反映（`pnpm gas:push`・`clasp push`・`clasp deploy`）は，私の指示を受けてから行う．
- 実装や修正を行った場合は，`pnpm lint`・`pnpm typecheck`・`pnpm build`・`pnpm test`を通してから完了を報告する．GAS上で実行していない動作は，確かめたと書かない．
- rm -rfなど破壊的な操作は，疑わしい場合に，その旨を明示して報告する．
- 長い実行ログや設定の全文は，まず必要な項目とエラーの周辺だけを読み，足りなければ範囲を広げる．
- メールの宛先・本文の実データ（氏名・メールアドレスなど）は，AIに渡さず，コードやissueに書かない．

## コミットメッセージ

- Conventional Commits形式（`<type>(<scope>): <subject>`）で，件名は日本語，本文は「なぜ」を中心に書く．1コミット1目的．
- typeの一覧と機械検査の正本は`scripts/check-commit-msg.sh`，書き方の詳細と例は`git-commit`のskill（`.claude/skills/git-commit/SKILL.md`）．
- フッターに`Co-Authored-By: Claude`のような共同コミット者の記載は行わない．

## AIエージェント向けの補足

- 設計判断を含む実装の着手前は，`grill-me`で判断を1つずつ確かめながら進める（入力に文書（仕様・設計の理由・issue）があれば`grill-spec`）．
- issueから作業を始めるときは`fix-issue`，commitメッセージは`git-commit`のskillを使う．
- プロジェクトの概要は，README.mdだけを読んでつかむ．`docs/design/`は，設計を変えるときと，設計に疑問をもったときに，README.mdの「設計の理由」から開いて読む．各ファイル末尾の「経緯」の節は，変更の経緯を追うときだけ読む．
- 方針を変えるときと長く続く判断（技術選定・リポジトリ全体のルール）は，`manage-design`に従い`docs/design/`を確かめ，記録する．
- `docs/guide/`は，リポジトリを引き継ぐ人に向けた技術の解説なので，作業では読まない．ただし，`package.json`の依存や，ビルド・検査の道具を変えたときは，該当する`docs/guide/`の節だけを開き，内容と確認日・版を更新する．
- 日本語の文章（README・設計の理由・issue・PR）を書く・推敲するときは，`japanese-natural-writing`のskillに従う．
- secret（`.env`・APIキー・`~/.clasprc.json`の認証情報など）や，メールの宛先などの実データをcommitしない．
