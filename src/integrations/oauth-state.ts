import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export type OAuthStatePayload = {
  userId: string;
  exp: number;
  nonce: string;
};

function encode(value: string): string {
  return Buffer.from(value, 'utf8').toString('base64url');
}

function decode(value: string): string {
  return Buffer.from(value, 'base64url').toString('utf8');
}

function sign(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

export function createOAuthState(userId: string, secret: string, ttlMs = 10 * 60 * 1000): string {
  const payload: OAuthStatePayload = {
    userId,
    exp: Date.now() + ttlMs,
    nonce: randomBytes(16).toString('hex'),
  };
  const encoded = encode(JSON.stringify(payload));
  return `${encoded}.${sign(encoded, secret)}`;
}

export function verifyOAuthState(state: string, secret: string): OAuthStatePayload {
  const [encoded, signature] = state.split('.');
  if (!encoded || !signature) {
    throw new Error('Invalid OAuth state');
  }

  const expected = sign(encoded, secret);
  const actualBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expected);
  if (actualBuf.length !== expectedBuf.length || !timingSafeEqual(actualBuf, expectedBuf)) {
    throw new Error('Invalid OAuth state signature');
  }

  const payload = JSON.parse(decode(encoded)) as OAuthStatePayload;
  if (!payload.userId || !payload.exp || payload.exp < Date.now()) {
    throw new Error('OAuth state expired');
  }
  return payload;
}
