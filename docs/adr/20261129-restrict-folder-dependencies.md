# 2026/11/29 src/のフォルダの間の依存の向きを決める

## Status

- accepted

## Situation

- `src/`は，機能のフォルダ（`request/`・`reply/`・`schedule/`），シートとGmailを扱うフォルダ（`sheets/`・`mail/`），共通の処理（`lib/`），毎時の処理（`trigger/`），メニュー（`ui/`）に分かれている．

## Context

- シートの列の位置やGmailの扱いを変えるときに，直すファイルを1つのフォルダに収めたい．

## Material for decision

- `src/README.md`の依存の図

## Decision

- 依存は，`src/README.md`の図の矢印の向きに限る．
- シートの列と行の位置は`sheets/`だけが知り，GmailのAPIは`mail/`だけが呼ぶ．`sheets/`と`mail/`は機能のフォルダを読み込まず，`mail/`は`sheets/`も読み込まない．
- 機能のフォルダの間では，`schedule/`だけが`reply/`を読み込む．シフトの作成の前に，受付の終わりまでの返信を書くためである．
- `trigger/`は機能のフォルダの入口の関数を呼び，機能のフォルダは`trigger/`を読み込まない．
- `ui/`は，GASのメニューから関数名で呼び出すので，ほかのフォルダを読み込まない．

## Consequences

- シートの列や行の位置を変えるときに直すファイルは`sheets/`の中に，Gmailの扱いを変えるときに直すファイルは`mail/`の中に収まる．
- `mail/`は，timeLine シートの行の型を受け取れないので，スレッドIDと行番号だけを持つ型（`ThreadRef`）で受け取る．
