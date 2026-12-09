# RustとWebAssembly（wasm）

確認日: 2026-12-09．このリポジトリは，Rust 1.100.0（`rust-toolchain.toml`），wasm-bindgen 0.2.130，rustc-hash 2.1.4，binaryen 134（CIはversion_134.a）を使う．

シフトの割り当ての計算は，`crates/plan/`にRustで書いてある．`pnpm build`がこのRustをWebAssembly（以下，wasm）に変換し，`dist/main.js`に埋め込む．GASは，締めのたびにそのwasmを読み込んで割り当てを計算する．ここでは，この流れに出てくる技術を順に説明する．割り当ての計算の考え方は[plan.md](plan.md)にある．

## 全体の流れ

```mermaid
flowchart LR
  A["crates/plan/ の Rust"] -->|cargo build| B["plan.wasm"]
  B -->|wasm-bindgen| C["plan.js と plan_bg.wasm"]
  C -->|wasm-opt で縮める| D["plan_bg.wasm"]
  D -->|base64 の文字列にする| E["plan_wasm.js"]
  E -->|Rollup| F["dist/main.js"]
  F -->|GAS が復号して読み込む| G["planDays を呼ぶ"]
```

`pnpm build:wasm`（`scripts/build-wasm.sh`）が，`cargo build`から`plan_wasm.js`までを行う．`pnpm build`・`pnpm typecheck`・`pnpm test`は，先に`pnpm build:wasm`を実行する．出力先の`crates/plan/pkg/`はGitで管理せず，ビルドのたびに作り直す．

## Rust

### 何をするものか

Rustは，型を持ち，実行の前に機械語やwasmへ変換（コンパイル）するプログラミング言語である．TypeScriptと同じく型検査があり，加えて，メモリの使い方の誤り（解放した値を使うなど）をコンパイルの段階で見つける．実行中に不要なメモリを回収する仕組み（ガベージコレクション）を持たないので，同じ計算をJavaScriptで書くときに比べて，速さが安定しやすい．

### CargoとRustのバージョン

Cargoは，Rustのビルドと依存の管理を行う道具で，Node.jsのpnpmに当たる．依存の単位をcrateと呼び，リポジトリ直下の`Cargo.toml`が，`crates/plan/`を含むworkspace（複数のcrateをまとめて扱う単位）を定める．`Cargo.lock`は，pnpmの`pnpm-lock.yaml`と同じく，依存の正確なバージョンを固定する．

Rustの本体はrustupで入れる．rustupは，リポジトリ直下の`rust-toolchain.toml`を読み，そこに書かれたバージョンのRust・rustfmt・clippy・wasmの出力先（`wasm32-unknown-unknown`）を，最初に`cargo`を実行したときに自動で入れる．そのため，Rustのバージョンを上げるときは`rust-toolchain.toml`の1行を変える．

### コードを読むための文法

`crates/plan/src/`を読むときに出てくる文法を，このリポジトリの例で説明する．

- `struct`と`impl`: `struct`はTypeScriptの`type`に当たる値の形で，`impl`はその型に関数（メソッド）を足す．`range.rs`の`Plan`は，`impl Plan`の中で`is_better`を持つ．
- `enum`と`match`: `enum`は，いくつかの形のどれか1つを取る値である．`range.rs`の`Entry`は，長い勤務の候補（`Long`）か，細切れOKの時間帯（`Window`）のどちらかで，`match`が形ごとに処理を分ける．
- `Option`と`?`: `Option<T>`は，値があれば`Some(値)`，なければ`None`を取る型で，TypeScriptの`T | undefined`に当たる．`codec.rs`の読み取りは，配列の終わりを越えると`None`を返し，`?`が`None`をそのまま呼び出し元へ返す．
- `&`と`&mut`: `&`は値を借りて読むだけの参照，`&mut`は書き換えてよい参照である．Rustは，同じ値に`&mut`の参照が同時に2つできることを，コンパイルの段階で禁じる．
- `Vec`と`Rc`: `Vec<T>`は伸び縮みする配列である．`Rc<T>`は，1つの値を複数の場所から共有する参照で，最後の参照が消えたときに値を解放する．`range.rs`は，割り当ての列を`Rc`でつないだリストで持つ（[plan.md](plan.md)）．
- `#[derive(...)]`と`#[cfg(test)]`: `#[derive(Clone, Debug)]`は，値の複製や表示の処理をコンパイラに作らせる指示である．`#[cfg(test)]`を付けた`mod tests`は，`cargo test`のときだけコンパイルされるテストで，`codec.rs`のように同じファイルの末尾に書く．

### 検査

Rustの検査は3つある．

| コマンド | 内容 | 動く時機 |
|---|---|---|
| `cargo fmt` | rustfmtで整形する．CIでは`--check`で，整形済みかだけを確かめる | commit前（lefthook）・PR（Actions） |
| `cargo clippy --all-targets -- -D warnings` | clippyで，誤りやすい書き方と遅い書き方を見つける．警告もエラーとして扱う | commit前（lefthook）・PR（Actions） |
| `cargo test` | `#[cfg(test)]`のテストを実行する | PR（Actions） |

割り当ての結果が正しいかは，Vitestの`test/wasm.test.ts`が，wasmを呼んで確かめる（[test/README.md](../../test/README.md)）．

- [The Rust Programming Language（日本語訳）](https://doc.rust-jp.rs/book-ja/)
- [The Cargo Book](https://doc.rust-lang.org/cargo/)
- [rustupの`rust-toolchain.toml`の説明](https://rust-lang.github.io/rustup/overrides.html)
- [clippyの規則の一覧](https://rust-lang.github.io/rust-clippy/master/)

## WebAssembly（wasm）

### 何をするものか

wasmは，ブラウザやNode.jsのJavaScriptエンジンが実行できる，機械語に近い形式のプログラムである．GASが使うJavaScriptエンジン（V8）もwasmを実行できる．Rustは，出力先を`wasm32-unknown-unknown`にすると，OSの機能を使わないwasmを出力する．

### GASでの読み込み

GASのプロジェクトには，`.js`・`.html`・`.json`のファイルしか置けない．そのため，`scripts/build-wasm.sh`がwasmのバイト列をbase64の文字列にし，Rollupがその文字列を`dist/main.js`に入れる．GASは実行のたびにスクリプトを読み込み直すので，割り当てを初めて呼んだときに，`src/schedule/plan/wasm.ts`が次の2つを行う．

1. base64の文字列を，GASの組み込みの`Utilities.base64Decode`でバイト列に戻す．Node.jsのテストでは`Utilities`がないので，`wasm.ts`の`decodeBase64`で戻す．
2. wasm-bindgenが生成した`initSync`で，バイト列をコンパイルし，呼べる状態にする．GASの処理は同期で書いてあるので，非同期の読み込み（`plan.js`の既定のexport）は使わない．

## wasm-bindgen

wasm-bindgenは，RustとJavaScriptの間で値を受け渡すためのコードを生成する道具である．Rustの関数に`#[wasm_bindgen]`を付けると，wasm-bindgen CLIが，その関数をJavaScriptから呼ぶための`plan.js`と，型の宣言の`plan.d.ts`を出力する．このリポジトリでは，`lib.rs`の`plan_days`が，JavaScriptの`planDays`になる．

wasm-bindgenは，Rustの`&[i32]`をJavaScriptの`Int32Array`として受け取り，`Option<Vec<i32>>`を`Int32Array | undefined`として返す．割り当ての入力と出力は，`wasm.ts`と`codec.rs`がこの整数の並びに詰めて受け渡す．並べ方は[src/schedule/plan/README.md](../../src/schedule/plan/README.md)にある．

wasm-bindgen CLIのバージョンは，`Cargo.lock`のwasm-bindgen crateのバージョンと一致している必要がある．一致しないと，`pnpm build:wasm`がエラーで止まる．CLIは`cargo install wasm-bindgen-cli --version <バージョン> --locked`で入れる．

- [wasm-bindgenの資料](https://wasm-bindgen.github.io/wasm-bindgen/)

## wasm-opt（binaryen）

binaryenは，wasmを読み書きする道具の集まりで，その中のwasm-optが，wasmのコードを最適化し直して小さくする．`scripts/build-wasm.sh`は，wasm-bindgenで関数の名前のセクション（デバッグ用）を落とした後に，wasm-optを`-Oz`（大きさを最も優先する設定）で通す．wasmが小さいほど，GASが実行のたびに行う復号とコンパイルの量が減る．

binaryenは，Macなら`brew install binaryen`で入れる．CIは，GitHubのリリースのファイルを，SHA-256の値を照合してから入れる．

- [binaryenのリポジトリ](https://github.com/WebAssembly/binaryen)
