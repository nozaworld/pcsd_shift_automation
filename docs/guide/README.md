# 技術の解説

このリポジトリを引き継ぐ人に向けて，コードとREADME.mdを読むのに要る技術を解説する．HTML・CSS・JavaScriptは知っている前提で，それ以外の技術を扱う．

各技術の節には，確認日と，このリポジトリで使っている版を書く．確認日より後に技術が更新されていることがあるので，詳しい使い方は各節の公式の資料で確かめる．

## 読む順番

| 順 | ファイル | 扱う内容 | 読むとよい時機 |
|---|---|---|---|
| 1 | [gas.md](gas.md) | Google Apps Script（GAS） | 最初に読む．コードが動く場所と動く時機が分かる |
| 2 | [typescript.md](typescript.md) | TypeScriptと型検査 | コードを読み始める前に読む |
| 3 | [build.md](build.md) | Rollup・esbuild・clasp | 変更をGASへ反映する前に読む |
| 4 | [tooling.md](tooling.md) | Node.js・pnpm・Biome・Vitest・lefthook・GitHub Actions・Gitの運用・mermaid | コミットやpushが検査で止められたときに読む |
| 5 | [rust.md](rust.md) | Rust・WebAssembly・wasm-bindgen・wasm-opt | `crates/plan/`を読む前と，Rustの検査で止められたときに読む |
| 6 | [plan.md](plan.md) | シフトの割り当ての計算の考え方 | `crates/plan/src/range.rs`を読む前に読む |

コードのフォルダの役割と処理の流れは，リポジトリ直下の[README.md](../../README.md)から各フォルダのREADME.mdへたどる．ここの文書は，技術そのものの説明だけを書く．
