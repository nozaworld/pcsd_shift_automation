export function sendMail(
  to: string,
  subject: string,
  body: string,
  options: { htmlBody?: string } = {},
): void {
  GmailApp.sendEmail(to, subject, body, options);
}

export function sendMailAndGetThread(
  to: string,
  subject: string,
  body: string,
): { threadId: string; sentAt: Date } {
  const message = GmailApp.createDraft(to, subject, body).send();
  return {
    threadId: message.getThread().getId(),
    sentAt: new Date(message.getDate().getTime()),
  };
}
