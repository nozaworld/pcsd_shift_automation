// 名古屋大学多元数理の学年暦から，曜日と開講授業が一致しない日（イレギュラー日）を取得する

import { offsetDate } from "./date";
import { errorMessage } from "./format";

// date の月から年度（4月始まり）を返す
function fiscalYearOf(date: Date): number {
  return date.getMonth() + 1 >= 4 ? date.getFullYear() : date.getFullYear() - 1;
}

// baseDate の次の月曜日を返す．baseDate が月曜日なら7日後を返す
function getNextMonday(baseDate: Date): Date {
  const nextMonday = new Date(baseDate.getTime());
  const currentDayOfWeek = baseDate.getDay();
  const daysUntilMonday =
    currentDayOfWeek === 0 ? 1 : currentDayOfWeek === 1 ? 7 : 8 - currentDayOfWeek;
  nextMonday.setDate(baseDate.getDate() + daysUntilMonday);
  return nextMonday;
}

// targetDate の次の月曜日から，その11日後の金曜日までのイレギュラー日の説明を日付順に返す
export function getIrregularScheduleForWeek(targetDate?: Date): string[] {
  // 引数がない場合は7日先の日付を使う
  const baseDate = targetDate || offsetDate(new Date(), 7);

  const allLectureDays = fetchLectureDays(baseDate);

  const nextMonday = getNextMonday(baseDate);
  nextMonday.setHours(0, 0, 0, 0);

  // 次の月曜日の11日後の金曜日の終わりまでを対象にする
  const followingFriday = new Date(nextMonday.getTime());
  followingFriday.setDate(nextMonday.getDate() + 11);
  followingFriday.setHours(23, 59, 59, 999);

  Logger.log(
    `対象期間: ${nextMonday.getFullYear()}/${nextMonday.getMonth() + 1}/${nextMonday.getDate()} 〜 ${followingFriday.getFullYear()}/${followingFriday.getMonth() + 1}/${followingFriday.getDate()}`,
  );

  const irregularList: { date: string; info: string; dateObj: Date }[] = [];

  for (const [key, value] of Object.entries(allLectureDays)) {
    const [month = 0, day = 0] = key.split("/").map(Number);

    // 学年暦のキーは「月/日」で年を持たないので，4月以降か1〜3月かで年を決める
    const year =
      month >= 4
        ? nextMonday.getFullYear()
        : nextMonday.getMonth() + 1 >= 4
          ? nextMonday.getFullYear() + 1
          : nextMonday.getFullYear();

    const eventDate = new Date(year, month - 1, day);

    if (eventDate >= nextMonday && eventDate <= followingFriday) {
      irregularList.push({ date: key, info: value, dateObj: eventDate });
      Logger.log(`✓ 対象: ${key} - ${value}`);
    }
  }

  irregularList.sort((a, b) => a.dateObj.getTime() - b.dateObj.getTime());
  const result = irregularList.map((item) => item.info);

  Logger.log("=== 対象期間のイレギュラー情報 ===");
  Logger.log(JSON.stringify(result, null, 2));
  Logger.log(`Total: ${result.length}`);

  return result;
}

// targetDate 以降の平日のイレギュラー日を「月/日」から説明への対応で返す．
// 次の月曜日から11日後の金曜日までが次年度にかかる場合は，次年度の学年暦も読む
export function fetchLectureDays(targetDate?: Date): Record<string, string> {
  // 引数がない場合は7日先の日付を使う
  const baseDate = targetDate || offsetDate(new Date(), 7);

  const fiscalYear = fiscalYearOf(baseDate);

  Logger.log(`基準日: ${baseDate.getFullYear()}/${baseDate.getMonth() + 1}/${baseDate.getDate()}`);
  Logger.log(`年度: ${fiscalYear}年度`);

  const currentYearData = fetchLectureDaysForYear(fiscalYear);

  // 基準日より前の日と土日を除く
  const filteredData: Record<string, string> = {};
  for (const [key, value] of Object.entries(currentYearData)) {
    const [eventMonth = 0, eventDay = 0] = key.split("/").map(Number);
    const eventDate = new Date(
      eventMonth >= 4 ? fiscalYear : fiscalYear + 1,
      eventMonth - 1,
      eventDay,
    );

    const dayOfWeek = eventDate.getDay(); // 0=日, 6=土

    if (eventDate >= baseDate && dayOfWeek !== 0 && dayOfWeek !== 6) {
      filteredData[key] = value;
      Logger.log(`✓ 追加: ${key} (${value}) - 曜日: ${dayOfWeek}`);
    } else if (dayOfWeek === 6) {
      Logger.log(`× 除外 (土曜日): ${key} (${value})`);
    }
  }

  const nextMonday = getNextMonday(baseDate);
  const followingFriday = new Date(nextMonday.getTime());
  followingFriday.setDate(nextMonday.getDate() + 11);

  Logger.log(
    `次の月曜日: ${nextMonday.getFullYear()}/${nextMonday.getMonth() + 1}/${nextMonday.getDate()}`,
  );
  Logger.log(
    `その11日後の金曜日: ${followingFriday.getFullYear()}/${followingFriday.getMonth() + 1}/${followingFriday.getDate()}`,
  );

  if (fiscalYearOf(followingFriday) > fiscalYearOf(nextMonday)) {
    Logger.log("次年度のデータも取得します");
    const nextYearData = fetchLectureDaysForYear(fiscalYear + 1);

    // 次年度の分は土日だけを除く
    for (const [key, value] of Object.entries(nextYearData)) {
      const [eventMonth = 0, eventDay = 0] = key.split("/").map(Number);
      const eventDate = new Date(
        eventMonth >= 4 ? fiscalYear + 1 : fiscalYear + 2,
        eventMonth - 1,
        eventDay,
      );

      const dayOfWeek = eventDate.getDay();

      if (dayOfWeek !== 0 && dayOfWeek !== 6) {
        filteredData[key] = value;
        Logger.log(`✓ 次年度追加: ${key} (${value})`);
      } else if (dayOfWeek === 6) {
        Logger.log(`× 次年度除外 (土曜日): ${key} (${value})`);
      }
    }
  }

  Logger.log("=== Final Result (平日のみ) ===");
  Logger.log(JSON.stringify(filteredData, null, 2));
  Logger.log(`Total entries: ${Object.keys(filteredData).length}`);

  return filteredData;
}

// fiscalYear 年度の学年暦のページから，春・秋の1・2期の「○曜日開講授業日」と「全授業の予備日」を
// 「月/日」から「月/日(曜)説明」への対応で返す．取得に失敗したら空の対応を返す
function fetchLectureDaysForYear(fiscalYear: number): Record<string, string> {
  const url = `https://www.math.nagoya-u.ac.jp/ja/education/${fiscalYear}/calendar.html`;
  Logger.log(`Fetching: ${url}`);

  try {
    // 学年暦のページは EUC-JP で書かれている
    const html = UrlFetchApp.fetch(url).getContentText("EUC-JP");

    const lectureDays: Record<string, string> = {};

    for (const tableMatch of html.matchAll(
      /<table[^>]*class="no-border"[^>]*>([\s\S]*?)<\/table>/gi,
    )) {
      const tableContent = tableMatch[1] ?? "";

      for (const trMatch of tableContent.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
        const rowHtml = trMatch[1] ?? "";

        // 各セルからタグを除いた文字列を取り出す
        const tds = Array.from(rowHtml.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi), (tdMatch) =>
          (tdMatch[1] ?? "").replace(/<[^>]*>/g, "").trim(),
        );

        // 日付と説明の2列の行だけを扱う
        const [dateText, infoText] = tds;
        if (tds.length !== 2 || dateText === undefined || infoText === undefined) continue;

        const dateMatch = dateText.match(/(\d+)月(\d+)日\((.)\)/);
        if (!dateMatch) continue;

        const [, month, day, dayOfWeek] = dateMatch;
        const key = `${month}/${day}`;

        if (
          /(春|秋)(1|2)期/.test(infoText) &&
          (/(月|火|水|木|金)曜日開講授業日/.test(infoText) || /全授業の予備日/.test(infoText))
        ) {
          const cleanInfo = infoText.replace(/\s*※予備日ではありません\s*/g, "");
          lectureDays[key] = `${month}/${day}(${dayOfWeek})${cleanInfo}`;
        }
      }
    }

    return lectureDays;
  } catch (e) {
    Logger.log(`Error fetching ${fiscalYear}年度: ${errorMessage(e)}`);
    return {};
  }
}
