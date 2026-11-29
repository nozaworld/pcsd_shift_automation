#!/usr/bin/env bash
# GAS のプロジェクトへアップロードしてよい状態かを検証する（pnpm gas:push が clasp push の前に呼ぶ）．
# 条件: 今のブランチが main で，commit していない変更と Git の管理下にないファイルがなく，
#   HEAD が origin/main の最新の commit と一致する．1 つでも満たさなければ終了コード 1 で止まる．
# 使い方:
#   check-gas-push.sh  条件を検査する（origin から main を fetch する）
set -euo pipefail

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then
  sed -n '2,6p' "$0" | sed -E 's/^# ?//'
  exit 0
fi

fail() {
  {
    echo "✖ GAS へのアップロードを中止しました: $1"
    echo "  pnpm gas:push は，origin/main の最新の commit を checkout した状態でだけ実行できます．"
  } >&2
  exit 1
}

branch="$(git branch --show-current)"
[[ "$branch" == "main" ]] || fail "今のブランチが main ではありません（'${branch:-detached HEAD}'）"

# Git の管理下にないファイルもビルドに入るので，untracked のファイルも検査の対象にする
if [[ -n "$(git status --porcelain)" ]]; then
  fail "commit していない変更か，Git の管理下にないファイルがあります（git status で確かめてください）"
fi

# 手元の origin/main が古いままだと検査が通ってしまうので，先に fetch する
git fetch --quiet origin main || fail "origin から main を fetch できませんでした"
[[ "$(git rev-parse HEAD)" == "$(git rev-parse FETCH_HEAD)" ]] ||
  fail "HEAD が origin/main の最新の commit と一致しません（git pull で更新してください）"
