// 新しいスレッドでのメールの送信．

// to（「,」でつないだアドレス）へ，新しいスレッドでメールを送る．
export function sendMail(to: string, subject: string, body: string): void {
  GmailApp.sendEmail(to, subject, body);
}

// to へ新しいスレッドでメールを送り，送ったメールのスレッドIDと送信日時を返す．
// 下書きを作ってから送ると，送ったメールが返るので，検索せずにスレッドIDを取れる．
// 送った直後に検索すると，メールがまだ検索結果に出ず，スレッドIDが空になることがある．
export function sendMailAndGetThread(
  to: string,
  subject: string,
  body: string,
): { threadId: string; sentAt: Date } {
  const message = GmailApp.createDraft(to, subject, body).send();
  return {
    threadId: message.getThread().getId(),
    // GAS の型定義では getDate() が GAS 独自の Date 型なので，標準の Date に直す．
    sentAt: new Date(message.getDate().getTime()),
  };
}
