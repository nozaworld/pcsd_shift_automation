export type Page = { status: number; body: ArrayBuffer };

const pages = new Map<string, Page>();

export async function prefetchPages(urls: string[]): Promise<Map<string, Page>> {
  for (const url of urls) {
    const response = await fetch(url);
    pages.set(url, { status: response.status, body: await response.arrayBuffer() });
  }
  return pages;
}

function formatDate(date: Date, _timeZone: string, pattern: string): string {
  return pattern
    .replace("yyyy", String(date.getFullYear()))
    .replace("MM", String(date.getMonth() + 1).padStart(2, "0"))
    .replace("dd", String(date.getDate()).padStart(2, "0"));
}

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

export function installGasStub(): void {
  Object.assign(globalThis, {
    UrlFetchApp: { fetch: fetchPage },
    Utilities: { formatDate },
    Session: { getScriptTimeZone: () => "Asia/Tokyo" },
  });
}
