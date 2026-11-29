# 2026/11/29 使い方のページのCSSは別のファイルに書き，ビルドでHTMLに入れる

## Status

- accepted

## Situation

- スプレッドシートのサイドバーに，使い方のページ（`src/ui/usage.html`）を表示する．
- GASにはプロジェクトのファイルをURLで配る仕組みがなく，GASのHTMLから別のCSSファイルを読み込めない．

## Context

- 使い方のページの見た目を，HTMLと分けて書き，手元のブラウザでも確かめたい．

## Material for decision

- `rollup.config.mjs`の`copyUsage`

## Decision

- 見た目は`src/ui/usage.css`に書き，`usage.html`から`<link rel="stylesheet" href="usage.css" />`で読み込む．
- ビルドは，この`<link>`をCSSの中身を入れた`<style>`に置き換えて，`dist/usage.html`に出力する．

## Consequences

- 手元で`usage.html`をブラウザで開くと，GASと同じ見た目を確かめられる．
- `usage.html`から`<link>`の行を消すか書き換えると，ビルドが失敗する．
