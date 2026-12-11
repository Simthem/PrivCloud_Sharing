/**
 * ML-KEM notification encryption is on unless the Team turns it off. A member
 * without a registered PQ public key keeps the X25519-only envelope.
 */
export const selectPqNotificationPublicKey = (
  teamOptedIn: boolean,
  publicKey?: string | null,
): string | null => (teamOptedIn && publicKey ? publicKey : null);
