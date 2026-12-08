# ビルドとGASへの反映（Rollup・esbuild・clasp）

確認日: 2026-11-29．このリポジトリは，Rollup 4.68.6，esbuild 0.28.2（`rollup-plugin-esbuild` 6.2.1から使う），clasp 3.4.1を使う．

## 全体の流れ

```mermaid
flowchart LR
  A["src/ の TypeScript<br>複数のファイル"] -->|Rollup がまとめる| B["1つのファイル"]
  B -->|esbuild が型を除き<br>ES2019 に変換| C["dist/main.js"]
  C -->|clasp push| D["GAS のプロジェクト"]
```

`pnpm build`がRollupとesbuildを動かし，`pnpm gas:push`がビルドしてから`clasp push`を動かす．

## Rollup

### 何をするものか

Rollupは，`import`と`export`でつながった複数のファイルを，1つのJavaScriptファイルにまとめる道具（バンドラー）である．入口のファイルから`import`をたどり，使われていない関数は出力から除く．

### このリポジトリで使う理由

GASは`import`と`export`を解釈しない．GASのプロジェクトの複数のファイルは，同じ1つの場所で順に読み込まれる．そのため，ファイルを分けて書いたコードは，GASのプロジェクトにアップロードする前に1つにまとめる必要がある．

### 読むのに要る知識

設定は，リポジトリ直下の`rollup.config.mjs`にある．入口は`src/main.ts`である．GASは，トップレベルに宣言された関数だけをトリガーやメニューから呼べる．Rollupは，入口で`export`した関数をトップレベルの関数として残すので，GASから呼ぶ関数は`src/main.ts`で`export`する．設定の中の自作のプラグインは，次の3つを行う．

- 出力の末尾の`export`文を除く．
- `appsscript.json`を`dist/`に複製する．
- 使い方のHTMLにCSSを埋め込む．

## esbuild

### 何をするものか

esbuildは，TypeScriptの型の注釈を取り除き，JavaScriptの新しい構文を古い構文に書き換える道具である．型検査はしない．

### このリポジトリで使う理由

型の注釈を取り除く処理を，`tsc`ではなくesbuildが行う．TypeScript 7は，Rollupの公式のTypeScriptプラグインが使う従来のJavaScriptのAPIを持たないためである．型検査は`pnpm typecheck`が`tsc`で別に行う．出力の構文はES2019にしている．手元で`src/`の関数を試すときも，esbuildで1つのファイルにまとめればNode.jsで動かせる．

## clasp

### 何をするものか

claspは，手元のファイルとGASのプロジェクトのファイルをやりとりするコマンドラインの道具である．`clasp push`は，手元のファイルでGASのプロジェクトのファイルを置き換える．

### このリポジトリで使う理由

GASエディタで直接書くと，Gitで変更を管理できない．claspを使うと，コードをこのリポジトリで管理し，検査を通したものだけをGASのプロジェクトにアップロードできる．clasp 3からは，claspがTypeScriptを変換しなくなった．そのため，このリポジトリはRollupとesbuildで変換した`dist/`だけを送る．

### 読むのに要る知識

- **送り先とフォルダ:** 送り先は`.clasp.json`の`scriptId`で，送るフォルダは`rootDir`の`dist`である．`.clasp.json`は人ごとに手元で作り，コミットしない．
- **`clasp push`の置き換え:** `clasp push`は，GASのプロジェクトのファイルを全部置き換える．GASエディタで直接書き加えたコードは消える．

### 権限の仕組み

`clasp login`は，ブラウザでGoogleのアカウントにログインし，claspにそのアカウントの権限を与える．`clasp push`は，ログインしたアカウントの権限でGASのプロジェクトを書き換える．そのため，ログインしたアカウントが，送り先のGASのプロジェクトを編集できる必要がある．スプレッドシートに紐付いたGASは，スプレッドシートの編集権限を持つ人が編集できる．

`clasp push`で送る人と，トリガーを作った人は，別のアカウントでもよい．トリガーの処理は，`clasp push`した人ではなく，トリガーを作った人の権限で動く（[gas.md](gas.md)）．claspからGASを操作するには，そのアカウントの設定で「Google Apps Script API」をオンにしておく必要がある．

## Rustとwasm-bindgen

確認日: 2026-12-08．Rust 1.100.0（`rust-toolchain.toml`），wasm-bindgen 0.2.130，serde-wasm-bindgen 0.6.5，binaryen 134（CIはversion_134.a）を使う．

シフトの割り当ては`crates/plan/`のRustで書き，`wasm32-unknown-unknown`のtargetでwasmにする．wasm-bindgenは，RustとJavaScriptの間で値を受け渡すコードを生成する．`#[wasm_bindgen]`を付けたRustの関数が，生成されたJavaScriptの関数として呼べるようになる．wasm-bindgen CLIのバージョンは，`Cargo.lock`のwasm-bindgen crateと一致している必要がある．binaryenのwasm-optは，wasmのコードを最適化し直して小さくする道具で，`-Oz`は大きさを最も優先する設定である．

## 資料

- [Rollupの公式の資料](https://rollupjs.org/introduction/)
- [esbuildの公式の資料](https://esbuild.github.io/)
- [claspのリポジトリ（README）](https://github.com/google/clasp)
- [wasm-bindgenの資料](https://wasm-bindgen.github.io/wasm-bindgen/)
