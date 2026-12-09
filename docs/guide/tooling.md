# 開発の道具と運用

確認日: 2026-11-29．このリポジトリは，Node.js 22.23.5以上（`package.json`の`engines`．`pnpm-workspace.yaml`の`engineStrict`により，合わない版では`pnpm install`が失敗する），pnpm 12.21.0（`packageManager`），Biome 2.6.8，lefthook 2.2.2，Vitest 5.1.1を使う．

## 検査が動く場所

```mermaid
flowchart LR
  A["git commit"] -->|lefthook| B["Biome・型検査・rustfmt・clippy・<br>コミットメッセージの形"]
  C["git push"] -->|lefthook| D["ブランチ名の形"]
  E["PR を作る・更新する"] -->|GitHub Actions| F["code-checks: Biome・型検査・ビルド・テスト・<br>rustfmt・clippy・cargo test<br>pr-checks: PR のタイトル・ブランチ名"]
```

Rustの検査の中身は[rust.md](rust.md)にある．同じ検査を，手元ではlefthookが，GitHubではGitHub Actionsが行う．手元の検査は早く気付くためのもので，GitHubの検査はmainにmergeできるかを決める．

## Node.js

Node.jsは，ブラウザの外でJavaScriptを動かす実行環境である．GASのコードはGoogleのサーバーで動くが，ビルド・検査の道具はNode.jsの上で動く．GASの機能を使わない関数を手元で試すときも，Node.jsで動かす．

- [Node.jsの公式の資料](https://nodejs.org/docs/latest/api/)

## pnpm

pnpmは，Node.jsのパッケージ（ライブラリと道具）を入れて，`package.json`のスクリプトを動かす道具である．npmと同じ役割で，同じパッケージを複数のプロジェクトで共有して保存するので，ディスクの使用量が少ない．入れたパッケージの正確な版は`pnpm-lock.yaml`に記録され，誰が`pnpm install`しても同じ版が入る．`pnpm build`などのコマンドは，`package.json`の`scripts`に書いたコマンドを動かす．

- [pnpmの公式の資料](https://pnpm.io/motivation)

## Biome

Biomeは，コードの整形（フォーマッター）と，誤りやすい書き方の検出（リンター）を1つで行う道具である．`pnpm lint`が検査し，`pnpm lint:fix`が整形とimportの並べ替えを行う．設定は`biome.json`にあり，インデントは空白2つ，1行100文字である．Markdownのファイルは検査しない．リンターは推奨の規則を使い，`useLiteralKeys`を切って，`useReadonlyClassProperties`（再代入しないクラスのプロパティに`readonly`を求める規則）を足している．`useLiteralKeys`は`process.env["FROM"]`を`process.env.FROM`に直すよう指摘し，型検査の`noPropertyAccessFromIndexSignature`（[typescript.md](typescript.md)）が求める書き方と一致しないためである．

- [Biomeの公式の資料](https://biomejs.dev/guides/getting-started/)

## Vitest

Vitestは，TypeScriptのテストを動かす道具である．テストのファイル（名前が`.test.ts`で終わるファイル）を探して実行し，`expect`で書いた期待と結果が一致するかを報告する．TypeScriptを変換せずに読み込めるので，テストのためのビルドは要らない．`pnpm test`と`pnpm test:live`がテストを動かし，テストは`test/`にある．テストで確かめる内容は[test/README.md](../../test/README.md)に書いてある．

Vitestは，AIエージェントの中で動いていると判定すると，成功したテストの`console.log`を表示しない．人がターミナルで実行したときとGitHub Actionsでは，`console.log`の出力が表示される．

- [Vitestの公式の資料](https://vitest.dev/guide/)

## lefthook

lefthookは，Gitのフック（`git commit`や`git push`の直前に動くスクリプト）を設定ファイルで管理する道具である．設定は`lefthook.yml`にあり，`pnpm install`がフックを`.git/hooks`に入れる．検査に通らないと，コミットやpushが止められる．止められたときは，表示された検査の名前を見て直す．Biomeの整形の違いなら，`pnpm lint:fix`で直る．

- [lefthookの公式の資料](https://lefthook.dev/)

## GitHub Actions

GitHub Actionsは，GitHubの上で決まった処理を自動で動かす仕組みである．設定は`.github/workflows/`のYAMLのファイルにある．このリポジトリでは，PRごとにcode-checksとpr-checksが動き，両方に通らないとmainにmergeできない．

- [GitHub Actionsの公式の資料](https://docs.github.com/ja/actions)

## Gitの運用

ブランチは`origin/main`から切り，名前は`<type>/<slug>`（例: `feat/mail-recipients`）にする．コミットメッセージとPRのタイトルは，Conventional Commitsの形（`<type>(<scope>): <件名>`）で書く．typeは，新機能なら`feat`，バグの修正なら`fix`，文書なら`docs`のように，変更の種類を表す．

PRはsquash mergeする．squash mergeは，PRの複数のコミットを1つにまとめてmainに入れる方法で，PRのタイトルがmainのコミットの件名になる．規約の詳細は[AGENTS.md](../../AGENTS.md)にある．

- [Conventional Commits](https://www.conventionalcommits.org/ja/v1.0.0/)

## mermaid

mermaidは，文字で書いた記述から図を描く記法である．README.mdの中に` ```mermaid `のコードブロックで書くと，GitHubが図として表示する．このリポジトリでは，処理の流れとフォルダの間の依存を図にしている．

- [mermaidの公式の資料](https://mermaid.js.org/intro/)
