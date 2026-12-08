import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const digest = value => createHash('sha256').update(value).digest('hex');
const validProof = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
const pendingMs = 2 * 60_000, approvedMs = 15 * 60_000;
export const validTab = value => typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value);

// No HTTP route receives the process proof or can approve a request. The console
// approves just the displayed reference, for one tab and one of the two desks.
export function createSceneAccess(hostControlProof, now) {
  const sessions = new Map();
  const enabled = validProof(hostControlProof);
  const prune = () => { for (const [key,s] of sessions) if (now() >= s.until) sessions.delete(key); };
  // Cookies alone are not port-isolated. Also require the per-dialog random CSRF
  // header, never saved to browser storage, echoed to the page, or put in a URL.
  const name = tab => 'life_scene_' + digest(tab).slice(0,24);
  const cookie = (scope,tab,value,age) => `${name(tab)}=${value}; Path=/ui/v2/owner/${scope}/; Max-Age=${age}; Secure; HttpOnly; SameSite=Strict`;
  function find(scope,tab,cookies) {
    if (!validTab(tab)) return;
    const prefix = name(tab)+'=';
    const matches = (cookies ?? '').split(';').map(s=>s.trim()).filter(s=>s.startsWith(prefix));
    if (matches.length !== 1) return;
    const token = matches[0].slice(prefix.length);
    if (!validProof(token)) return;
    const s = sessions.get(digest(token));
    if (s?.scope === scope && s.tab === tab && now() < s.until) return s;
  }
  return {
    enabled,
    request(scope,tab) {
      prune();
      if (!enabled || !validTab(tab) || !['scenes','maintenance'].includes(scope) || sessions.size >= 32) return;
      const token = randomBytes(32).toString('base64url'), key = digest(token);
      const reference = (scope === 'scenes' ? 'S-' : 'M-') + randomBytes(6).toString('hex').toUpperCase();
      if ([...sessions.values()].some(s=>s.reference===reference)) return;
      sessions.set(key,{key,scope,tab,reference,approved:false,until:now()+pendingMs});
      return {reference,cookie:cookie(scope,tab,token,(pendingMs+approvedMs)/1000)};
    },
    approve(proof,reference) {
      if (!enabled || !validProof(proof) || !timingSafeEqual(Buffer.from(proof),Buffer.from(hostControlProof))) return false;
      prune();
      const s = [...sessions.values()].find(s=>s.reference===reference && !s.approved);
      if (!s) return false;
      s.approved = true; s.until = now()+approvedMs; return true;
    },
    authorized(scope,tab,cookies) { return find(scope,tab,cookies)?.approved === true; },
    lock(scope,tab,cookies) {
      const s = find(scope,tab,cookies);
      if (!s) return;
      sessions.delete(s.key); return cookie(scope,tab,'',0);
    },
    clear() { sessions.clear(); },
  };
}
