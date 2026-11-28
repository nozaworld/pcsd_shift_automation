// 募集のスレッドの読み書き：スレッドIDからスレッドを取り出し，メールを読む，1通目へ返信する．
// GmailApp の型は，このファイルの外に出さない．

// 取り出すスレッドの指定．row は，スレッドIDがないときの例外の文言に使う timeLine シートの行番号．
export type ThreadRef = {
  threadId: string;
  row: number;
};

// スレッドの1通のメール．replyTo は Reply-To がなければ空の文字列．
export type ThreadMessage = {
  date: Date;
  from: string;
  replyTo: string;
  body: string;
};

// ref のスレッドを返す．スレッドIDが空か，スレッドが見つからなければ例外を投げる．
function getThread(ref: ThreadRef): GoogleAppsScript.Gmail.GmailThread {
  if (ref.threadId === "") {
    throw new Error(`timeLine シートの ${ref.row} 行目にスレッドIDがありません。`);
  }
  const thread = GmailApp.getThreadById(ref.threadId);
  if (!thread) {
    throw new Error(`スレッド ${ref.threadId} が見つかりません。`);
  }
  return thread;
}

// ref のスレッドのすべてのメールを，スレッドの順（1通目が先頭）で返す．
export function readThreadMessages(ref: ThreadRef): ThreadMessage[] {
  return getThread(ref)
    .getMessages()
    .map((message) => ({
      // GAS の型定義では getDate() が GAS 独自の Date 型なので，標準の Date に直す．
      date: new Date(message.getDate().getTime()),
      from: message.getFrom(),
      replyTo: message.getReplyTo() ?? "",
      body: message.getPlainBody(),
    }));
}

// ref のスレッドの1通目へ，本文 body で返信する．cc・bcc は「,」でつないだアドレス．
// 自分が送ったメールへの reply の To は，送ったアカウント自身になる．
// スレッドIDが空か，スレッドかその1通目が見つからなければ例外を投げる．
export function replyToFirstMessage(
  ref: ThreadRef,
  body: string,
  options: { cc?: string; bcc?: string },
): void {
  const first = getThread(ref).getMessages()[0];
  if (!first) {
    throw new Error(`スレッド ${ref.threadId} が見つかりません。`);
  }
  first.reply(body, options);
}
