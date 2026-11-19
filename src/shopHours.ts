// 生協の営業予定の凡例から，シフトの時間を求める．
// GAS の機能を使わないので，手元の Node.js でも動作を確かめられる

// シフトは開店の15分前に始まり，閉店の15分後に終わる
const SHIFT_MARGIN_MINUTES = 15;

// 凡例の1組（<dt>記号</dt><dd>営業時間</dd>）を取り出す正規表現
const LEGEND_REGEX = /<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g;

// 1つの時間帯（開店と閉店の時刻）を取り出す正規表現．区切りの文字（-・ｰ・～ など）は限定しない
const TIME_RANGE_REGEX = /^(\d{1,2}):(\d{2})\D+(\d{1,2}):(\d{2})$/;

// HTML のタグを除き，全角の数字・コロン・スラッシュを半角にして，前後の空白を除く
function normalize(text: string): string {
  return text
    .replace(/<[^>]*>/g, "")
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/：/g, ":")
    .replace(/／/g, "/")
    .trim();
}

// 0時からの分数を「9:45」の形にする
function formatMinutes(minutes: number): string {
  return `${Math.floor(minutes / 60)}:${`0${minutes % 60}`.slice(-2)}`;
}

// 営業予定の表の凡例を，記号から営業時間の文字列への対応にして返す
// 例: { "◎": "10:00ｰ15:00", "×": "休業" }
export function parseLegend(tableHtml: string): Record<string, string> {
  const legend: Record<string, string> = {};
  for (const [, symbol = "", hours = ""] of tableHtml.matchAll(LEGEND_REGEX)) {
    legend[normalize(symbol)] = normalize(hours);
  }
  return legend;
}

// 凡例の営業時間から，シフトの時間を求める．
// - 「10:00ｰ15:00」→「9:45-15:15」のように，時間帯ごとに開店の15分前から閉店の15分後までにする
// - 「10:30-15:00/16:30-19:00」のように「/」で区切られた時間帯は，時間帯ごとに求めて「/」でつなぐ
// - 時刻を含まない営業時間（「休業」など）は，そのまま返す
// - 時刻を含むのに読み取れない営業時間は「エラー」を返す
export function hoursToShiftInfo(hours: string): string {
  const text = normalize(hours);
  if (!/\d/.test(text)) {
    return text;
  }
  const shifts: string[] = [];
  for (const segment of text.split("/")) {
    const match = segment.trim().match(TIME_RANGE_REGEX);
    if (!match) {
      return "エラー";
    }
    const [, openHour, openMinute, closeHour, closeMinute] = match.map(Number);
    const open = (openHour ?? 0) * 60 + (openMinute ?? 0) - SHIFT_MARGIN_MINUTES;
    const close = (closeHour ?? 0) * 60 + (closeMinute ?? 0) + SHIFT_MARGIN_MINUTES;
    shifts.push(`${formatMinutes(open)}-${formatMinutes(close)}`);
  }
  return shifts.join("/");
}
