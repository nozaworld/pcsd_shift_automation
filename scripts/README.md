# scripts

開発の規約の検査とGitHubの設定をまとめたシェルスクリプト．GASのコードは`src/`にある．

| ファイル | 呼び出し元 |
|---|---|
| `check-commit-msg.sh`（許可するtypeの一覧の正本） | lefthook（commit-msg），pr-checks |
| `check-branch-name.sh` | lefthook（pre-push），pr-checks |
| `check-gas-push.sh` | `pnpm gas:push`（`clasp push`の前） |
| `setup-github-repo.sh` | 手で実行する．何度実行しても同じ状態になる |

`setup-github-repo.sh`は，`.github/labels.yml`の解析にNode.jsを使う．

## 使い方

```sh
bash scripts/check-commit-msg.sh --subject "feat(mail): 送信先の一覧をシートから読む"
bash scripts/check-branch-name.sh feat/mail-recipients
bash scripts/check-gas-push.sh            # GASへアップロードしてよい状態かを検査するだけ
scripts/setup-github-repo.sh --dry-run   # 変更内容を表示するだけ
scripts/setup-github-repo.sh             # 適用する
```

`setup-github-repo.sh`がmainのrulesetで必須にするcheck（pr-checks・code-checks）は，一度もworkflowが動いていないリポジトリで必須にすると，PRがcheckの結果を待ったままmergeできなくなる．最初のPRでworkflowを一度動かしてから実行する．
