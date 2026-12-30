import { decryptSecret, encryptSecret, resolveEncryptionKey } from './token-crypto';
import { createOAuthState, verifyOAuthState } from './oauth-state';

describe('token crypto', () => {
  const key = resolveEncryptionKey('a'.repeat(64));

  it('round-trips a secret', () => {
    const encrypted = encryptSecret('refresh-token', key);
    expect(encrypted).not.toContain('refresh-token');
    expect(decryptSecret(encrypted, key)).toBe('refresh-token');
  });
});

describe('oauth state', () => {
  it('signs and verifies a user id', () => {
    const state = createOAuthState('user_123', 'secret');
    expect(verifyOAuthState(state, 'secret').userId).toBe('user_123');
  });

  it('rejects a tampered state', () => {
    const state = createOAuthState('user_123', 'secret');
    expect(() => verifyOAuthState(`${state}x`, 'secret')).toThrow();
  });
});
