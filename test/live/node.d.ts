declare const process: { env: Record<string, string | undefined> };

declare function fetch(
  url: string,
): Promise<{ status: number; arrayBuffer(): Promise<ArrayBuffer> }>;

declare class TextDecoder {
  constructor(label?: string);
  decode(input: ArrayBuffer): string;
}
