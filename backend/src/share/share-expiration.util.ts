/** Expiration is an instant, including its boundary. Epoch zero means never. */
export function isShareExpired(expiration: Date, now = new Date()): boolean {
  const timestamp = expiration.getTime();
  return timestamp !== 0 && timestamp <= now.getTime();
}

/** An upload opened before its link ended may still finish for a day. */
export const REVERSE_SHARE_UPLOAD_GRACE_MS = 24 * 60 * 60 * 1000;

export function isUploadWindowClosed(
  linkExpiration: Date,
  now = new Date(),
): boolean {
  const timestamp = linkExpiration.getTime();
  return (
    timestamp !== 0 &&
    timestamp + REVERSE_SHARE_UPLOAD_GRACE_MS <= now.getTime()
  );
}
