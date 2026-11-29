# 2026/11/29 RollupとesbuildでGASに置く1つのJavaScriptファイルを作る

## Status

- accepted

## Situation

- コードはTypeScriptで書く．
- clasp 3.xは，TypeScriptをJavaScriptに変換しない．
- GASのV8ランタイムは，ES Modulesの`import`文・`export`文を解釈できない．
- 型検査に使うTypeScript 7は従来のJavaScript APIを持たないので，Rollupの公式TypeScriptプラグインは使えない．

## Context

- `src/`の複数のTypeScriptファイルを，GASが実行できる形にしたい．

## Material for decision

- `rollup.config.mjs`
- `docs/guide/build.md`

## Decision

- Rollupとesbuildで`src/`を1つのJavaScriptファイルにまとめ，`appsscript.json`と使い方のHTMLとともに`dist/`に出力する．claspは`dist/`だけをアップロードする．
- 型検査は，ビルドとは別に`tsc --noEmit`で行う．
- Rollupは入口の`src/main.ts`でexportした関数を，元の名前のままトップレベルの`function`宣言として残す．ビルドの設定は，出力の末尾の`export`文を取り除く．

## Consequences

- 型検査とビルドが別のコマンド（`pnpm typecheck`・`pnpm build`）になる．
- GASから呼び出す関数は`src/main.ts`でexportする．ほかから使われていない関数は，Rollupが出力から除く．
