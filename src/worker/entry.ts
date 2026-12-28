// The cookie that remembers a reader: when it ends, signed with the entry code.
const encoder = new TextEncoder();

/** Capital letters, spaces, hyphens and the invisible direction marks that a copied Hebrew text can hold make no difference. */
const normal = (code: string) => code.normalize('NFKC').replace(/[\s\p{Cf}\p{Pd}]+/gu, '').toLowerCase();

function key(code: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', encoder.encode(normal(code)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function sign(code: string, until: Date): Promise<string> {
  if (!normal(code)) return '';
  const end = String(until.getTime());
  const signature = await crypto.subtle.sign('HMAC', await key(code), encoder.encode(end));
  return `${end}.${Array.from(new Uint8Array(signature), b => b.toString(16).padStart(2, '0')).join('')}`;
}

export async function verify(code: string, cookie: string, now: Date): Promise<boolean> {
  if (!code || !normal(code)) throw new Error('ENTRY_CODE is not set');
  const [, end, signature] = /^(\d{1,15})\.([0-9a-f]{64})$/.exec(cookie) ?? [];
  if (!end || !signature || Number(end) < now.getTime()) return false;
  return crypto.subtle.verify('HMAC', await key(code), Uint8Array.from(signature.match(/../g)!, h => parseInt(h, 16)), encoder.encode(end));
}
