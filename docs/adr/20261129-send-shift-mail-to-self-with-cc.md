# 2026/11/29 シフトのメールはToを送ったアカウント自身にし，宛先をCcに入れる

## Status

- accepted

## Situation

- シフトのメールは，募集のスレッドの1通目（依頼メール）への返信として送る．
- 依頼メールは，スクリプトを実行しているアカウントが送ったメールである．
- GASの資料には，自分が送ったメールに`replyAll`で返信したときの宛先が書かれていない．

## Context

- シフトのメールを，setting シートの「宛先」に確実に届けたい．

## Material for decision

- GASの`GmailMessage.reply`・`replyAll`の資料
- `src/mail/thread.ts`

## Decision

- シフトのメールは`reply`で送り，Toを送ったアカウント自身にし，setting シートの「宛先」のアドレスをCcに入れる．

## Consequences

- 宛先は，GASの資料に書かれていない`replyAll`の動作に左右されない．
- 送ったアカウントにも，シフトのメールが1通届く．
