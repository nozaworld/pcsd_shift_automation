# 2026/11/29 設計の理由はADRに書き，README.mdからリンクする

## Status

- accepted

## Situation

- 各フォルダのREADME.mdには，仕様と実行の手順に加えて，設計の理由（「〜のためである」）を書いていた．
- プロジェクトの概要をつかむ人も，設計を変えるときにしか要らない理由を読むことになっていた．

## Context

- 概要をつかむための文書と，設計を変えるときに読む文書を分けたい．

## Material for decision

- AGENTS.mdのREADME.mdの規則
- 各フォルダのREADME.md
- `manage-adrs`のskill（`.claude/skills/manage-adrs/SKILL.md`）

## Decision

- 設計の理由は，`docs/adr/`に1件1決定のADRとして書く．
- README.mdには，仕様，実行の手順，注意点，確かめた結果を書き，関係するADRを「関連ADR」の節でリンクする．
- ADRは，設計を変えるときと，設計に疑問をもったときに読む．プロジェクトの概要をつかむときはREADME.mdだけを読む．

## Consequences

- README.mdが短くなり，概要をつかむ人が読む量が減る．
- 理由を知りたい人は，README.mdからリンクを1つたどる．
- README.mdから理由を移したADRは，移した日（2026-11-29）を日付にする．決定した日は記録に残っていない．
