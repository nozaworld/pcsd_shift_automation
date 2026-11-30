# 文書と運用の設定の設計の理由

## 設計の理由をdocs/design/に書く

- 決定: 設計の理由は`docs/design/`にテーマごとに書き，README.mdは末尾の「設計の理由」の節からリンクする．README.mdには，仕様，実行の手順，注意点，確かめた結果を書く．
- 理由: プロジェクトの概要をつかむ人は，README.mdだけを読めば済む．設計を変える人は，リンクを1つたどって理由を読める．
- トレードオフ: 仕様を変えるときに，README.mdと`docs/design/`の両方を直すことがある．

## 実データと運用の設定をスプレッドシートに置く

- 決定: 宛先，名簿，送る曜日・時刻，提出期限などは，GASを紐付けたスプレッドシートに置き，コードは毎回シートから読む．募集の期間の長さと送信の周期は，`src/lib/period.ts`の定数で決める．
- 理由: コードを読めない運用者も，スプレッドシートを書き換えるだけで設定を変えられる．宛先などの実データ（氏名・メールアドレス）をリポジトリに書かずに済む．
- トレードオフ: シートの形を変えるときは，`src/sheets/`と使い方のページ（`src/ui/usage.html`）を直す．

## リポジトリの名前をpcsd_shift_automationにする

- 決定: リポジトリの名前を`pcsd_shift_automation`にする．`package.json`の`name`とREADME.mdの見出しも同じ名前にする．
- 理由: このリポジトリは，メールの送信に加えて，返信の集計，シフトの作成，カレンダーへの登録までを自動で行う．名前でシフトの業務の自動化であることを示す．
- トレードオフ: GitHubは古いURLから新しいURLへ転送するが，手元のcloneは`git remote set-url`で新しいURLに変える必要がある．

## pnpmのスクリプトの名前

- 決定: Biomeの検査は`pnpm lint`・`pnpm lint:fix`にする．
- 理由: `pnpm typecheck`と並ぶと，`pnpm check`では何を検査するのかを名前から読み取れない．`lint`は整形と静的解析の検査を指す名前として広く使われている．
- トレードオフ: `pnpm lint`が整形の検査も含むことは，名前から読み取れない．

## GASへの反映をmainへのmergeによるCDに限る

- 決定: 本番のGASのプロジェクトへの反映は，mainへのpushで動くcode-checksのworkflowのdeployのjobだけが行う．deployのjobは，同じworkflowの検査のjob（code-checks）が通ったときだけ動き，`clasp push --force`で`dist/`を送る．反映の前に人の承認は挟まない．手元から反映する`pnpm gas:push`と`scripts/check-gas-push.sh`は置かない．作業ブランチの動作を確かめる検証用のGASのプロジェクトは作らない．
- 理由: `clasp push`はGitのブランチを見ずに，手元の`dist/`の内容で本番のGASのプロジェクトを置き換える．手元から反映できると，レビュー前の作業ブランチのコードや，commitしていないコードが本番で動き，本番のコードとmainの間にディスクレパンシーが生じる．mainへのmergeを反映のきっかけにすれば，本番で動くコードは，検査を通ってmainにあるコードに限られる．1人で開発している間は，mergeが反映の判断を兼ねるので，承認を挟むと同じ判断を2回求めることになる．
- トレードオフ: スプレッドシートの編集者は紐付いたGASのプロジェクトも編集できるので，手元からの`clasp push`は技術的には止められず，README.mdの注意点で禁じるにとどまる．作業ブランチの動作は，mainにmergeするまでGAS上で確かめられない．

## 反映の認証情報を共有アカウントのものにし，mainのjobだけに渡す

- 決定: deployのjobは，実行用の共有アカウントで`clasp login`した`.clasprc.json`の全文を，environment「production」のsecret（`CLASPRC_JSON`）から書き出して使う．environment「production」は，mainからのjobだけが使えるように`scripts/setup-github-repo.sh`が設定する．送り先のスクリプトIDは同じenvironmentのvariable（`GAS_SCRIPT_ID`）に置く．
- 理由: Apps Script APIはサービスアカウントでは動かない（clasp 3.4.1の`--adc`も動作しない）ので，人のアカウントのrefresh tokenを使うしかない．個人のアカウントのtokenは，その人が抜けると使えなくなるが，共有アカウントのtokenはメンバーが入れ替わっても使い続けられる．tokenが漏れると，承認済みの権限（Gmail・シート・外部への通信）の範囲で動くコードを本番に置かれるので，secretを読めるjobをmainのものに限る．リポジトリはpublicなので，GitHub Freeでもenvironmentのsecretとbranchの制限を使える．
- トレードオフ: refresh tokenは6か月使われないと失効するので，6か月mainへのmergeがないと，次の反映が失敗し，README.mdの手順で登録し直す必要がある．新しいGoogleのサービスを使う変更では，mergeした人が反映の後に権限を承認する必要があり，PRのテンプレートの確認の項目で促す．

## 経緯

- 2026-11-29 ~~リポジトリの名前をpcsd_auto_mailにする．~~ スコープが返信の集計・シフトの作成・カレンダーへの登録まで広がり，メールの送信だけを表す名前になったため（#61）
- 2026-11-29 ~~Biomeの検査を`pnpm check`・`pnpm check:fix`，アップロードを`pnpm push`にする．~~ 何を検査し，どこへアップロードするかを名前から読み取れなかったため（#64）
- 2026-11-30 ~~ビルドしてGASのプロジェクトにアップロードするスクリプトを`pnpm gas:push`にする．~~ 反映をCDに限り，スクリプトを消したため（#69）
- 2026-11-30 ~~`pnpm gas:push`は`scripts/check-gas-push.sh`で，mainの最新のcommitからだけ反映できるようにする．~~ 手元から反映できる経路を残さないよう，反映をmainへのmergeによるCDに限ったため（#69）
