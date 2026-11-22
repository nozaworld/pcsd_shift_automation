// Vitest（Vite）は，「?raw」を付けた import でファイルの中身を文字列として読み込む．
// その import を型検査（tsc）に通すための宣言．
declare module "*?raw" {
  const content: string;
  export default content;
}
