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

## 経緯

- 2026-11-29 ~~Node.jsの下限を22にする（`engines`は`>=22`）．~~ 22.23.5より古い版に，2026-11-11のセキュリティリリースで修正された脆弱性が残るため（このPR）
