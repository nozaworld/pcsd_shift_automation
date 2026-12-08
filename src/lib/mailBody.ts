import { ORGANIZATION_NAME } from "./organization";
import { WEEKDAYS_PER_WEEK } from "./period";

export function buildMailBody(lead: string, lines: readonly string[], notes = ""): string {
  let schedule = "";
  lines.forEach((line, index) => {
    schedule += `${line}\n`;
    if (index === WEEKDAYS_PER_WEEK - 1 && index !== lines.length - 1) {
      schedule += "\n";
    }
  });
  return (
    `${ORGANIZATION_NAME}の皆様\n\nいつもお世話になっております．\n\n${lead}\n-----------------\n` +
    `${schedule}------------------${notes}\n\nよろしくお願いいたします．`
  );
}
