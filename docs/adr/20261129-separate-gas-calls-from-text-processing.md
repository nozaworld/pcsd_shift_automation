# 2026/11/29 GASの機能を使う処理と，文字列を読む・組み立てる処理をファイルで分ける

## Status

- accepted

## Situation

- GASの機能（スプレッドシート，Gmail，`UrlFetchApp`など）を使う関数は，GASの上でしか動かない．
- 返信の読み取り，メールの本文の組み立て，ページの読み取り，シフトの割り当ては，GASの機能を使わずに書ける．

## Context

- GASに反映する前に，返信の読み取りやシフトの割り当ての動作を手元で確かめたい．

## Material for decision

- `test/`のテスト
- `src/README.md`の「手元のNode.jsで確かめられるファイル」

## Decision

- GASの機能を使う処理と，文字列を読む・組み立てる処理を，別のファイルに書く．GASの機能を使わないファイルは，名前を`Text`・`Page`で終わらせるか，`lib/`・`schedule/plan/`に置く．
- `lib/date.ts`の`formatDate`は，スクリプトのタイムゾーンで書式化するためにGASの`Utilities`と`Session`を使う．

## Consequences

- GASの機能を使わない関数は，esbuildでまとめれば手元のNode.jsで動き，Vitestでテストできる．
- メールの本文の組み立て（`lib/mailBody.ts`）は，Gmailを扱う`mail/`に置かず，`lib/`に置く．
