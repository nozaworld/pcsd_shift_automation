// エラーの扱い．

// catch で受け取った値からエラーメッセージを取り出す．
export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
