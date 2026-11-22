// GAS の UrlFetchApp・Utilities・Session の代わりの実装．ページの読み取りの関数を手元の Node.js で動かすために使う．
// GAS の UrlFetchApp.fetch は通信が終わるまで待つ同期の関数だが，Node.js の fetch は非同期なので，
// 先に prefetchPages でページを読んでおき，UrlFetchApp.fetch はその結果を返す．

// 読んだページ．
export type Page = { status: number; body: ArrayBuffer };

const pages = new Map<string, Page>();

// urls のページを Node.js の fetch で読み，UrlFetchApp.fetch が返せるようにしておく．
export async function prefetchPages(urls: string[]): Promise<Map<string, Page>> {
  for (const url of urls) {
    const response = await fetch(url);
    pages.set(url, { status: response.status, body: await response.arrayBuffer() });
  }
  return pages;
}

// pattern の「yyyy」「MM」「dd」を date の年・月・日に置き換える．
// ページの読み取りが使う書式（yyyyMMdd・yyyyMM）だけを扱う．時刻帯は，実行する環境の時刻帯を使う．
function formatDate(date: Date, _timeZone: string, pattern: string): string {
  return pattern
    .replace("yyyy", String(date.getFullYear()))
    .replace("MM", String(date.getMonth() + 1).padStart(2, "0"))
    .replace("dd", String(date.getDate()).padStart(2, "0"));
}

// GAS の UrlFetchApp.fetch は，既定で，応答の状態が400以上なら例外を投げる．
function fetchPage(url: string) {
  const page = pages.get(url);
  if (!page) throw new Error(`${url} を先に読んでいません。`);
  if (page.status >= 400) {
    throw new Error(`Request failed for ${url} returned code ${page.status}`);
  }
  return {
    getContentText: (charset = "UTF-8") => new TextDecoder(charset).decode(page.body),
  };
}

// GAS の機能の代わりの実装を，GAS と同じ名前でグローバルに置く．
export function installGasStub(): void {
  Object.assign(globalThis, {
    UrlFetchApp: { fetch: fetchPage },
    Utilities: { formatDate },
    // appsscript.json の timeZone と同じ値を返す．
    Session: { getScriptTimeZone: () => "Asia/Tokyo" },
  });
}
