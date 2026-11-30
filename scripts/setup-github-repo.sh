#!/usr/bin/env bash
# GitHub repo の設定を gh CLI で一括適用する。何度実行しても同じ状態になる。
#   1. .github/labels.yml のラベルを作成・更新する。--prune 指定時は、定義に無いラベルを削除する
#   2. merge 方式を squash のみにし、squash commit の件名を PR タイトルに固定し、
#      merge 後に head branch を自動削除する
#   3. 本番の GAS へ反映する job が使う environment「production」を作り、使える branch を main だけにする
#      （secret の CLASPRC_JSON と variable の GAS_SCRIPT_ID は README.md の手順で手で登録する）
#   4. 既定ブランチに ruleset「main-protection」を適用する
#      （PR 必須・pr-checks と code-checks の pass 必須・merge は squash のみ・
#        linear history・force push と削除の禁止。1 人開発なので approve は必須にしない。
#        repo の admin だけは、PR の merge 時に限り CI を待たずに merge できる）
# 使い方: scripts/setup-github-repo.sh [--repo <owner>/<name>] [--prune] [--skip-ruleset] [--dry-run]
#   --repo 省略時はカレントリポジトリの origin を使う。
#   --dry-run は変更内容を表示するだけで実行しない（読み取りは行う）。
#   必須にする check は .github/workflows/ の job 名。workflow が一度も
#   動いていない repo で必須化すると PR が待ち状態のまま merge できなくなるので、先に PR で一度動かす。
set -euo pipefail

REPO=""
DRY_RUN=0
PRUNE=0
SKIP_RULESET=0
RULESET_NAME="main-protection"
ENVIRONMENT_NAME="production"
DEPLOY_BRANCH="main"
# bypass_actors の actor_id 5 は GitHub の組み込みロール「admin」を指す
REQUIRED_CHECKS=("pr-checks" "code-checks")

while [[ $# -gt 0 ]]; do
  case "$1" in
    --repo) REPO="${2:?--repo には <owner>/<name> が必要です}"; shift 2;;
    --prune) PRUNE=1; shift;;
    --skip-ruleset) SKIP_RULESET=1; shift;;
    --dry-run) DRY_RUN=1; shift;;
    -h|--help) sed -n '2,16p' "$0" | sed -E 's/^# ?//'; exit 0;;
    *) echo "不明な引数: $1" >&2; exit 2;;
  esac
done

command -v gh >/dev/null 2>&1 || { echo "✖ gh CLI が必要です（brew install gh）" >&2; exit 1; }
command -v node >/dev/null 2>&1 || { echo "✖ node が必要です" >&2; exit 1; }

if [[ -z "$REPO" ]]; then
  REPO="$(gh repo view --json nameWithOwner --jq .nameWithOwner)"
fi
if ! printf '%s\n' "$REPO" | grep -qE '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$'; then
  echo "✖ --repo は <owner>/<name> 形式で指定してください: $REPO" >&2
  exit 2
fi

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LABELS_FILE="$ROOT/.github/labels.yml"
[[ -f "$LABELS_FILE" ]] || { echo "✖ ${LABELS_FILE} がありません" >&2; exit 1; }

run() {
  if [[ $DRY_RUN -eq 1 ]]; then
    printf 'dry-run: %s\n' "$*"
  else
    "$@"
  fi
}

echo "▶ 対象: $REPO"

# 1. ラベル
echo "▶ ラベルを同期"
# labels.yml を「name<TAB>color<TAB>description」の行に変換する
labels_tsv="$(node - "$LABELS_FILE" <<'JS'
const fs = require("node:fs");
const entries = [];
let cur = null;
for (const raw of fs.readFileSync(process.argv[2], "utf8").split("\n")) {
  if (raw.trimStart().startsWith("#")) continue;
  const m = raw.trimEnd().match(/^\s*(-\s+)?(name|color|description):\s*"?(.*?)"?\s*$/);
  if (!m) continue;
  if (m[1]) {
    cur = {};
    entries.push(cur);
  }
  if (cur === null) {
    console.error("labels.yml の形式が不正です（- name から始めてください）");
    process.exit(1);
  }
  cur[m[2]] = m[3];
}
for (const e of entries) {
  if (!["name", "color", "description"].every((k) => k in e)) {
    console.error(`name / color / description が揃っていません: ${JSON.stringify(e)}`);
    process.exit(1);
  }
  console.log([e.name, e.color, e.description].join("\t"));
}
JS
)"
while IFS=$'\t' read -r name color desc; do
  run gh label create "$name" --repo "$REPO" --color "$color" --description "$desc" --force
done <<< "$labels_tsv"

if [[ $PRUNE -eq 1 ]]; then
  defined="$(cut -f1 <<< "$labels_tsv")"
  while IFS= read -r existing; do
    [[ -z "$existing" ]] && continue
    if ! grep -qxF "$existing" <<< "$defined"; then
      run gh label delete "$existing" --repo "$REPO" --yes
    fi
  done < <(gh label list --repo "$REPO" --limit 200 --json name --jq '.[].name')
fi

# 2. merge 方式
echo "▶ merge 方式を squash のみに設定"
run gh api -X PATCH "repos/$REPO" --silent \
  -F allow_squash_merge=true -F allow_merge_commit=false -F allow_rebase_merge=false \
  -F delete_branch_on_merge=true \
  -f squash_merge_commit_title=PR_TITLE -f squash_merge_commit_message=PR_BODY

# 3. environment
echo "▶ environment「${ENVIRONMENT_NAME}」を作り、使える branch を ${DEPLOY_BRANCH} だけにする"
# custom_branch_policies を true にすると、下で足した branch の規則に合う branch だけが使える
run gh api -X PUT "repos/$REPO/environments/$ENVIRONMENT_NAME" --input - --silent <<'JSON'
{ "deployment_branch_policy": { "protected_branches": false, "custom_branch_policies": true } }
JSON
# 同じ名前の規則を 2 つ作れないので、無いときだけ足す
policy_names="$(gh api "repos/$REPO/environments/$ENVIRONMENT_NAME/deployment-branch-policies" \
  --jq '.branch_policies[].name' 2>/dev/null || true)"
if grep -qxF "$DEPLOY_BRANCH" <<< "$policy_names"; then
  echo "  branch の規則「${DEPLOY_BRANCH}」は既にある"
else
  run gh api -X POST "repos/$REPO/environments/$ENVIRONMENT_NAME/deployment-branch-policies" \
    --silent -f name="$DEPLOY_BRANCH" -f type=branch
fi

# 4. ruleset
if [[ $SKIP_RULESET -eq 1 ]]; then
  echo "▶ ruleset の適用をスキップ（--skip-ruleset）"
  exit 0
fi
echo "▶ ruleset「${RULESET_NAME}」を既定ブランチに適用"
# 必須の check を JSON の配列の要素に並べる
required_checks_json="$(printf '{ "context": "%s" },' "${REQUIRED_CHECKS[@]}")"
required_checks_json="${required_checks_json%,}"
ruleset_json="$(cat <<JSON
{
  "name": "${RULESET_NAME}",
  "target": "branch",
  "enforcement": "active",
  "bypass_actors": [
    { "actor_id": 5, "actor_type": "RepositoryRole", "bypass_mode": "pull_request" }
  ],
  "conditions": { "ref_name": { "include": ["~DEFAULT_BRANCH"], "exclude": [] } },
  "rules": [
    { "type": "deletion" },
    { "type": "non_fast_forward" },
    { "type": "required_linear_history" },
    { "type": "pull_request", "parameters": {
        "required_approving_review_count": 0,
        "dismiss_stale_reviews_on_push": false,
        "require_code_owner_review": false,
        "require_last_push_approval": false,
        "required_review_thread_resolution": false,
        "allowed_merge_methods": ["squash"]
    } },
    { "type": "required_status_checks", "parameters": {
        "strict_required_status_checks_policy": false,
        "required_status_checks": [ ${required_checks_json} ]
    } }
  ]
}
JSON
)"
existing_id="$(gh api "repos/$REPO/rulesets" --jq ".[] | select(.name == \"${RULESET_NAME}\") | .id" | head -n1)"
if [[ $DRY_RUN -eq 1 ]]; then
  printf 'dry-run: %s ruleset (id=%s)\n%s\n' "$([[ -n "$existing_id" ]] && echo 更新 || echo 作成)" "${existing_id:-なし}" "$ruleset_json"
elif [[ -n "$existing_id" ]]; then
  gh api -X PUT "repos/$REPO/rulesets/$existing_id" --input - --silent <<< "$ruleset_json"
else
  gh api -X POST "repos/$REPO/rulesets" --input - --silent <<< "$ruleset_json"
fi
echo "✔ 完了"
