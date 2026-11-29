# 2026/11/29 依頼メールは下書きを作ってから送る

## Status

- accepted

## Situation

- 返信の集計は，timeLine シートに記録したスレッドIDから募集のスレッドを探す．
- 送った直後にメールを検索すると，メールがまだ検索結果に出ず，スレッドIDが空になることがある．

## Context

- 依頼メールを送った直後に，確実にスレッドIDを記録したい．

## Material for decision

- `src/mail/send.ts`

## Decision

- 依頼メールは，下書きを作ってから，下書きを送る．下書きの送信は送ったメールを返すので，検索せずにスレッドIDを取れる．

## Consequences

- 送信の直後に，timeLine シートにスレッドIDを記録できる．
