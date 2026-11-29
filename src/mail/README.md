# mail

GmailのAPIを呼ぶ処理を置く．ほかのフォルダは，このフォルダの関数を通してメールを送り，読む．

このフォルダは`lib/`だけを読み込む．スレッドは，スレッドIDと行番号だけを持つ`ThreadRef`で受け取る．行番号は，スレッドIDが空のときの例外の文言に使う．timeLineシートの行の型（`LatestSentMail`）は`ThreadRef`の項目を含むので，呼ぶ側はそのまま渡せる．

| ファイル | 処理 |
|---|---|
| `send.ts` | 新しいスレッドでの送信（シフト提出依頼メール，シフト担当への確認のメール） |
| `thread.ts` | 募集のスレッドのメールの読み出しと，1通目への返信（催促，シフトのメール） |

## 返す値の形

スレッドのメールは，受信日時・差出人・Reply-To・本文だけを持つ`ThreadMessage`で返す．`readThreadMessages`はスレッドのすべてのメールを返す．返信の集計の規則（1通目が依頼メールであること，実行者が送ったメールを除くことなど）は`reply/`が持つ．

## 見つからないときの扱い

スレッドIDが空のとき，スレッドが見つからないときは，このフォルダが例外を投げる．

メールの本文の形（破線で囲んだ日ごとの行）は`lib/mailBody.ts`が組み立てる．

## 関連ADR

- [Gmailの型とスレッドが見つからないときの例外をmail/の中に閉じ込める](../../docs/adr/20261129-hide-gmail-types-in-mail-folder.md)
- [src/のフォルダの間の依存の向きを決める](../../docs/adr/20261129-restrict-folder-dependencies.md)
- [依頼メールは下書きを作ってから送る](../../docs/adr/20261129-send-request-mail-via-draft.md)
- [シフトのメールはToを送ったアカウント自身にし，宛先をCcに入れる](../../docs/adr/20261129-send-shift-mail-to-self-with-cc.md)
