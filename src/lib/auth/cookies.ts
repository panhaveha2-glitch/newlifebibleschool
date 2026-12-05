export const EMBED_COOKIE = 'nlbs_embed';

export function isEmbeddedRequest(
  headers: {get(name: string): string | null},
  hasEmbedCookie: boolean,
): boolean {
  if (hasEmbedCookie) return true;
  if (headers.get('x-nlbs-embedded') === '1') return true;
  const dest = headers.get('sec-fetch-dest');
  if (dest === 'iframe') return true;
  const site = headers.get('sec-fetch-site');
  if (site === 'cross-site' && dest !== 'navigate') return true;
  return false;
}

export function cookieFlags(https: boolean, embedded = false) {
  if (https && embedded) {
    return {sameSite: 'none' as const, secure: true, partitioned: true};
  }
  return {sameSite: 'lax' as const, secure: https};
}
