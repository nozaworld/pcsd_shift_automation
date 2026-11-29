# TypeScript

確認日: 2026-11-29．このリポジトリは，TypeScript 7.0.2（`package.json`の`typescript`）と，GASの型定義の`@types/google-apps-script` 2.0.15を使う．

## 何をするものか

TypeScriptは，JavaScriptに型の注釈を足した言語である．型検査器（`tsc`）が，変数や関数の引数に違う種類の値を渡していないかを，実行の前に調べる．型の注釈を取り除くと，JavaScriptとして動く．

TypeScript 7は，型検査器をGo言語で書き直した版である．型検査の結果と`tsc`のオプションは，TypeScript 6と同じになるように作られており，型検査が速くなった．

## このリポジトリで使う理由

GASのサービスは種類が多く，メソッドの名前や返す値の種類を覚えきれない．`@types/google-apps-script`の型定義があると，`tsc`が呼び出し方の誤りを実行の前に見つける．GASは実行してみるまで誤りが分からず，実行するとメールが送られてしまうこともあるので，実行の前に見つけられることの価値が大きい．

## 読むのに要る知識

### 型の注釈

```ts
function addDays(date: Date, days: number): Date { ... }
type TimeRange = { start: number; end: number };
const memo = new Map<string, Plan>();
```

`: Date`は引数や戻り値の型，`type`は型に名前を付ける宣言，`<string, Plan>`は`Map`の鍵と値の型である．型の注釈は，ビルドで取り除かれる．

### 書き換えない値の書き方

```ts
export const WEEKDAYS_JA = ["日", "月", "火", "水", "木", "金", "土"] as const;
function mergeRanges(ranges: readonly TimeRange[]): TimeRange[] { ... }
```

`const`は変数への再代入だけを防ぎ，変数が指す配列の中身の変更は防がない．`readonly T[]`の配列は，`push`・`sort`・`a[0] = …`のような中身の変更を型検査で誤りにする．`as const`は式の全体を`readonly`にし，要素の型を`"日" | "月" | …`のような文字列の合併型に狭める．どちらも型検査だけの働きで，ビルドで取り除かれる．

このリポジトリでは，定数の配列と表に`as const`を付け，関数の中で書き換えない配列の引数を`readonly T[]`にする．`readonly`を付けた引数を渡す先の関数も`readonly`の引数でないと型検査が誤りにするので，書き換える関数（`schedule/plan/passes.ts`の`plans`を受ける関数など）だけが`readonly`なしの配列を受ける．引数の`readonly`は機械では検査していない．`type`のプロパティには付けない．クラスのプロパティは，コンストラクタの外で再代入しなければ`readonly`を付け，Biomeの`useReadonlyClassProperties`が検査する．

### 値がないかもしれないときの書き方

```ts
const name = members.get(address)?.name;
const hours = legend[symbol] ?? "エラー";
```

`?.`は，左の値が`undefined`か`null`ならそこで止めて`undefined`を返す．`??`は，左の値が`undefined`か`null`のときだけ右の値を使う．このリポジトリは`noUncheckedIndexedAccess`を有効にしているので，配列の要素や`Map`から取り出した値は「ないかもしれない」型になる．そのため，`?? ""`や`if (!x) continue;`の形がコードに多く出てくる．

### シートの値の受け方

```ts
const data: unknown[][] = getSheet(TIME_LINE_SHEET_NAME).getDataRange().getValues();
const sentAt: unknown = row[SENT_AT_COLUMN - 1];
if (sentAt instanceof Date) { ... }
```

`@types/google-apps-script`は，`getValue()`の戻り値を`any`型，`getValues()`の戻り値を`any[][]`型にしている．`any`型の値は型検査を受けないので，日時のつもりで文字列を使っても`tsc`は誤りにしない．`unknown`型は「何の値か分からない」ことを表す型で，`typeof`・`instanceof`で種類を確かめるまで，メソッドの呼び出しや別の型の引数への受け渡しを`tsc`が誤りにする．このリポジトリでは，シートの値を必ず`unknown`の変数で受け，`typeof`・`instanceof`で確かめるか，`String()`で文字列にしてから使う．値の形を検査するライブラリ（Zodなど）は，`dist/`が大きくなることと，GAS上で動くかを確かめていないことから使っていない（issue #41）．

### `import`と`export`

ファイルは`export`した関数や型だけを，ほかのファイルに見せる．ほかのファイルは`import`で読み込む．`import { type Member }`の`type`は，型だけを読み込むことを示す．GASは`import`と`export`を解釈しないので，ビルドが1つのファイルにまとめる（[build.md](build.md)）．

### 型検査の設定

型検査の設定は，リポジトリ直下の`tsconfig.json`にある．`strict`を有効にしており，型を書き漏らした値や，`null`かもしれない値の扱いの漏れを誤りにする．`strict`のほかに，`@tsconfig/strictest`に含まれる型の検査のオプションも有効にしている．たとえば，`noUnusedLocals`は使っていない変数を，`noImplicitReturns`は値を返さない道筋がある関数を，`noPropertyAccessFromIndexSignature`は任意のキーを持てる型（`process.env`など）の値を`.`で読むことを誤りにする．任意のキーを持てる型の値は`process.env["FROM"]`の形で読み，キーがないかもしれないことを書き方で示す．`pnpm typecheck`が`tsc --noEmit`で型だけを検査し，JavaScriptは出力しない．

## 資料

- [TypeScriptの公式のハンドブック](https://www.typescriptlang.org/docs/handbook/intro.html)
- [TypeScript 7.0の告知](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)
- [tsconfigのオプションの一覧](https://www.typescriptlang.org/tsconfig/)
