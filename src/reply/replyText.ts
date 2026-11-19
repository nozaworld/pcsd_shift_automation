// シフトの返信メールの解析．
// GAS の機能を使わないので，手元の Node.js でも動作を確かめられる．

import { addDays, mondayOnOrAfter, monthDayKey } from "../lib/date";
import { toHalfWidth } from "../lib/format";
import { isTimeRangesText } from "../lib/timeRange";

// 返信の本文で，シフトを書く部分を囲む破線．
const BLOCK_REGEX = /-{3,}([\s\S]*?)-{3,}/;
// 1行のシフト．例: 「12/7(月) 10:00-12:00」「12/7 x」．
const LINE_REGEX = /^(\d{1,2})\/(\d{1,2})(?:\([^)]*\))?(.*)$/;

// 再送の返信で，変更前と変更後の値を区切る矢印．例: 「9:45-15:15 → 「×」に変更」．
const CHANGE_ARROW_REGEX = /→|⇒|➡|[-－ー]+[>＞]|[=＝]+[>＞]/;
// 変更後の値を囲む括弧．
const QUOTE_REGEX = /[「」『』"“”]/g;
// 変更後の値の後ろに書かれる語．例: 「に変更」「へ変更します。」．
const CHANGE_SUFFIX_REGEX =
  /[にへ]?変更(?:します|しました|でお願いします|をお願いします)?[。．.]?$/;

// 値を x か時間の形に揃える．どちらの形でもなければ null を返す．
function toShiftValue(text: string): string | null {
  const compact = toHalfWidth(text)
    .replace(/\s+/g, "")
    .replace(/[~～〜ｰー−–—－]/g, "-");
  if (/^[x×✖✕✗✘]$/i.test(compact)) {
    return "x";
  }
  if (isTimeRangesText(compact)) {
    return compact;
  }
  return null;
}

// 返信に書かれたシフトの欄を，シートに書く値にする．
// - 時間（「/」区切りを含む）は，空白を除き，区切りを「-」に揃える．
// - ×・✖・✕・✗・✘・x は「x」にする．
// - 空欄は空欄にする．
// - 「元の値 → 新しい値」の形の変更は，最後の矢印より後ろの値を使う．
// - それ以外（「午前のみ」など）は，シフト作成者が読んで判断できるよう，書かれたまま返す．
export function normalizeShiftValue(raw: string): string {
  const text = raw.trim();
  if (text === "") {
    return "";
  }
  const value = toShiftValue(text);
  if (value !== null) {
    return value;
  }
  if (CHANGE_ARROW_REGEX.test(text)) {
    const changed = (text.split(CHANGE_ARROW_REGEX).pop() ?? "")
      .replace(QUOTE_REGEX, "")
      .trim()
      .replace(CHANGE_SUFFIX_REGEX, "");
    const changedValue = toShiftValue(changed);
    if (changedValue !== null) {
      return changedValue;
    }
  }
  return text;
}

// 返信の本文から，日付のキーからシフトの値への対応を返す．
// 先頭が「>」の引用の行を除いてから，破線で囲まれた部分を読む．破線の部分がなければ null を返す．
// 日付で始まらない行は無視する．
export function parseShiftReply(body: string): Map<string, string> | null {
  const ownText = body
    .split(/\r?\n/)
    .filter((line) => !/^\s*>/.test(line))
    .join("\n");
  const block = ownText.match(BLOCK_REGEX)?.[1];
  if (block === undefined) {
    return null;
  }

  const shifts = new Map<string, string>();
  for (const line of block.split("\n")) {
    const match = toHalfWidth(line)
      .trim()
      .replace(/\s*\/\s*/, "/")
      .match(LINE_REGEX);
    if (!match) continue;
    const [, month = "", day = "", rest = ""] = match;
    shifts.set(monthDayKey(Number(month), Number(day)), normalizeShiftValue(rest));
  }
  return shifts;
}

// 「名前 <address>」の形の差出人から，小文字にしたメールアドレスを取り出す．
export function parseAddress(from: string): string {
  return (from.match(/<([^>]+)>/)?.[1] ?? from).trim().toLowerCase();
}

// 返信の受付の終わり（送信の日の直後の月曜日の9:00）を返す．
export function replyDeadline(sentAt: Date): Date {
  const nextDay = addDays(sentAt, 1);
  nextDay.setHours(0, 0, 0, 0);
  const deadline = mondayOnOrAfter(nextDay);
  deadline.setHours(9, 0, 0, 0);
  return deadline;
}
