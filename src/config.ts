// スクリプトプロパティから設定値を読む．
// メールアドレスなどの実データはコードに書かず，GAS のスクリプトプロパティに置く

// スクリプトプロパティ key の値を返す．未設定なら例外を投げて処理を止める
function getRequiredProperty(key: string): string {
  const value = PropertiesService.getScriptProperties().getProperty(key);
  if (!value) {
    throw new Error(`スクリプトプロパティ ${key} が設定されていません。`);
  }
  return value;
}

// シフト提出依頼メールの宛先
export function getRecipientEmail(): string {
  return getRequiredProperty("RECIPIENT_EMAIL");
}

// timeLine シートに送信者として記録するメールアドレス
export function getSenderEmail(): string {
  return getRequiredProperty("SENDER_EMAIL");
}
