// 型検査（tsc）の設定は GAS の型だけを読むので，テストが使う Node.js の機能の型をここで宣言する．
// 開発用の依存に @types/node を足さないため，使う分だけを書く．

declare const process: { env: Record<string, string | undefined> };

declare function fetch(
  url: string,
): Promise<{ status: number; arrayBuffer(): Promise<ArrayBuffer> }>;

declare class TextDecoder {
  constructor(label?: string);
  decode(input: ArrayBuffer): string;
}
