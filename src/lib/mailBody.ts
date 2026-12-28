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

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildHtmlBody(body: string, highlighted: readonly string[]): string {
  return body
    .split("\n")
    .map((line) => {
      const html = escapeHtml(line).replace(/https?:\/\/\S+/g, '<a href="$&">$&</a>');
      return highlighted.includes(line)
        ? `<span style="color:#c5221f;font-weight:bold">${html}</span>`
        : html;
    })
    .join("<br>\n");
}
