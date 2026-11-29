# 2026/11/29 生協と学年暦のページの読み取りのテストは手元で手で動かす

## Status

- accepted

## Situation

- 依頼メールは，生協の営業予定と多元数理の学年暦のページを通信で読む．
- `test/live/`のテストは，今のページを通信で読み，ページの形が読み取りのコードと合っているかを確かめる．
- サイトに接続できない日や，ページの形が変わった日には，このリポジトリの変更と関係なくテストが失敗する．

## Context

- ページの形の変化に気付きたいが，PRのmergeをサイトの状態に左右させたくない．

## Material for decision

- `test/live/pages.test.ts`
- `.github/workflows/code-checks.yml`

## Decision

- `test/live/`のテストはCIで動かさず，`pnpm test:live`で手元で動かす．`pnpm test`は`test/live/`を除く．
- 依頼メールを送る前など，ページを読めるかを確かめたいときに動かす．

## Consequences

- サイトの状態によってPRをmergeできなくなることがない．
- ページの形の変化には，誰かが`pnpm test:live`を動かすか，依頼メールの営業時間の欄が「エラー」になるまで気付かない．
