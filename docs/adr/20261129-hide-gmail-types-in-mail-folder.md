# 2026/11/29 Gmailの型とスレッドが見つからないときの例外をmail/の中に閉じ込める

## Status

- accepted

## Situation

- 依頼メールの送信，返信の集計，催促，シフトのメールは，どれもGmailのスレッドを扱う．
- GmailのAPIを呼ぶのは`mail/`だけにする（[20261129-restrict-folder-dependencies](./20261129-restrict-folder-dependencies.md)）．

## Context

- Gmailの扱いを変えるときに，`mail/`の外のファイルを直さずに済むようにしたい．
- スレッドが見つからないときの扱いを，返信の集計・催促・シフトのメールで揃えたい．

## Material for decision

- `src/mail/thread.ts`

## Decision

- スレッドのメールは，受信日時・差出人・Reply-To・本文だけを持つ`ThreadMessage`の型で返す．
- `readThreadMessages`はスレッドのすべてのメールを返す．1通目が依頼メールであること，実行者が送ったメールを除くことなど，返信の集計の規則は`reply/`が持つ．
- スレッドIDが空のときと，スレッドが見つからないときは，`mail/`が例外を投げる．

## Consequences

- `mail/`の外のファイルは，GmailのAPIの型に依存しない．
- 返信の集計・催促・シフトのメールは，スレッドが見つからないときに同じ例外で止まる．
