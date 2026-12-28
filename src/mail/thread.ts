export type ThreadRef = {
  threadId: string;
  row: number;
};

export type ThreadMessage = {
  date: Date;
  from: string;
  replyTo: string;
  body: string;
};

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

export function readThreadMessages(ref: ThreadRef): ThreadMessage[] {
  return getThread(ref)
    .getMessages()
    .map((message) => ({
      date: new Date(message.getDate().getTime()),
      from: message.getFrom(),
      replyTo: message.getReplyTo() ?? "",
      body: message.getPlainBody(),
    }));
}

export function replyToFirstMessage(
  ref: ThreadRef,
  body: string,
  options: { cc?: string; bcc?: string; htmlBody?: string },
): void {
  const first = getThread(ref).getMessages()[0];
  if (!first) {
    throw new Error(`スレッド ${ref.threadId} が見つかりません。`);
  }
  first.reply(body, options);
}
