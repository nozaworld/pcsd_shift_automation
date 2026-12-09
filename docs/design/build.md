# ビルドの設計の理由

## RollupとesbuildでGASに置く1つのJavaScriptファイルを作る

- 決定: Rollupとesbuildで`src/`を1つのJavaScriptファイルにまとめ，`appsscript.json`と使い方のHTMLとともに`dist/`に出力する．claspは`dist/`だけをアップロードする．型検査は`tsc --noEmit`で別に行う．ビルドの設定は，出力の末尾の`export`文を取り除く．
- 理由: clasp 3.xはTypeScriptをJavaScriptに変換しない．GASのV8ランタイムは`import`文・`export`文を解釈できない．型検査に使うTypeScript 7は従来のJavaScript APIを持たないので，Rollupの公式TypeScriptプラグインは使えない．
- トレードオフ: 型検査とビルドが別のコマンドになる．GASから呼び出す関数は`src/main.ts`でexportする必要がある．

## 使い方のページのCSSを別のファイルに書き，ビルドでHTMLに入れる

- 決定: 見た目は`src/ui/usage.css`に書き，`usage.html`から`<link rel="stylesheet" href="usage.css" />`で読み込む．ビルドは，この`<link>`をCSSの中身を入れた`<style>`に置き換えて`dist/usage.html`に出力する．
- 理由: GASにはプロジェクトのファイルをURLで配る仕組みがなく，GASのHTMLから別のCSSファイルを読み込めない．CSSを分けておくと，手元で`usage.html`をブラウザで開いて同じ見た目を確かめられる．
- トレードオフ: `usage.html`から`<link>`の行を消すか書き換えると，ビルドが失敗する．

## Node.jsの下限を22.23.5にし，engineStrictで守る

- 決定: `package.json`の`engines`を`>=22.23.5`にし，`pnpm-workspace.yaml`に`engineStrict: true`を書く．CIは`node-version: 22`のまま，22系の最新版で動かす．
- 理由: 2026-11-11のNode.jsのセキュリティリリースは16件の脆弱性を修正し，22系の修正版は22.23.5である．pnpmの`engineStrict`の既定値は`false`で，`engines`に合わない版でも`pnpm install`が成功するので，`engineStrict`を有効にして修正前の版での開発を止める．
- トレードオフ: Node.jsを22.23.5より古い版のまま使っている開発者は，版を上げるまで`pnpm install`が失敗する．

## シフトの割り当てをRustのwasmにし，main.jsにbase64で埋め込む

- 決定: シフトの割り当ては`crates/plan/`のRustで書き，`pnpm build`が`cargo build`・wasm-bindgen CLI（`--target web`）・Rollupの順に実行する．wasmはbase64の文字列にして`dist/main.js`に入れ，GASでは`initSync`で同期で読み込む．JavaScriptとの受け渡しは，数値の並び（`Int32Array`）に詰めて行う．Rustのバージョンは`rust-toolchain.toml`で固定し，wasm-bindgen CLIは`Cargo.lock`と同じバージョンを使う．生成物はcommitせず，ビルドのたびに作る．wasm-bindgenでデバッグ用の名前のセクションを落とし，wasm-optの`-Oz`で縮める．GASでは，base64をGASの組み込みの`Utilities.base64Decode`で復号する．
- 理由: GASの実行時間の上限（1回6分）の中で，人数の多い組織でもシフトを作れるようにする．割り当ての探索は計算だけでできていて，GASのサービスを呼ばないので，wasmにすると速くなる．GASに置けるファイルは`.js`・`.html`・`.json`だけなので，wasmは文字列にして埋め込む．毎時の処理は同期で書いてあるので，非同期の読み込みは使わない．GASは実行のたびにwasmを読み込み直し，10人・2週間のシートでは読み込みの時間が割り当ての計算の時間の数倍になる．読み込みの時間は主に復号とコンパイルの量で決まるので，wasmを小さくし，復号を組み込みの関数で行う．受け渡しを数値の並びにすると，serdeが生成する変換のコードが消え，wasmは216KBから166KBになり，Rustの依存のcrateは21個から11個になる．依存が減る分，更新への追従とサプライチェーンの攻撃面が減り，詰め方と読み方を自前で持つ負担と釣り合う．受け渡しの変換の時間は，serdeでも数値の並びでも計算の時間の0.01%未満で，計算の速さは同じである．wasm-packは開発元のrustwasmのorganizationがアーカイブされたので使わない．
- トレードオフ: 開発とCIにRust・wasm-bindgen CLI・binaryenが要る．`dist/main.js`がwasmの分（base64で約220KB）大きくなる．受け渡しの並べ方を変えるときは，Rustの`codec.rs`とTypeScriptの`wasm.ts`の両方を直す．並べ方の正本は[src/schedule/plan/README.md](../../src/schedule/plan/README.md)である．

## 経緯

- 2026-12-10 ~~GASのV8にない`TextEncoder`・`TextDecoder`の代わりを`textCodec.ts`で入れる．~~ serdeを外した後のwasm-bindgenの生成コードが，これらを使わなくなったため（#76）
- 2026-12-09 ~~JavaScriptとの受け渡しはserde-wasm-bindgenで行う．~~ GAS上でのwasmの読み込みの時間を縮め，Rustの依存を減らすため（#74）
- 2026-11-29 ~~Node.jsの下限を22にする（`engines`は`>=22`）．~~ 22.23.5より古い版に，2026-11-11のセキュリティリリースで修正された脆弱性が残るため（#65）
