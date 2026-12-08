import { createHash, generateKeyPairSync, randomBytes, sign, X509Certificate } from 'node:crypto';

// The full DER certificate travels in the visually confirmed QR. A remembered
// pairing pins the persisted identity; tests can still use a short-lived one.
function der(tag, ...parts) {
  const body = Buffer.concat(parts);
  const length = body.length < 128 ? [body.length] : body.length < 256 ? [0x81, body.length] : [0x82, body.length >> 8, body.length & 255];
  return Buffer.concat([Buffer.from([tag, ...length]), body]);
}
function oid(hex) { return der(6, Buffer.from(hex, 'hex')); }
function generalTime(ms) {
  return der(0x18, Buffer.from(new Date(ms).toISOString().slice(0, 19).replace(/[-:T]/g, '') + 'Z'));
}
export function privateLanAddress(address, loopbackTest = false) {
  if (typeof address !== 'string' || !/^\d{1,3}(?:\.\d{1,3}){3}$/.test(address)) return false;
  const octets = address.split('.').map(Number);
  if (octets.join('.') !== address || octets.some(n => n > 255)) return false;
  const [a,b] = octets;
  return a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (loopbackTest && address === '127.0.0.1');
}
export function desktopTls(address, now = Date.now(), validMs = 86_400_000) {
  if (!privateLanAddress(address, true)) throw new Error('Expected a private IPv4 address');
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const serial = randomBytes(16); serial[0] = (serial[0] & 0x3f) | 0x40;
  const algorithm = der(0x30, oid('2a8648ce3d040302')); // ecdsa-with-SHA256
  const name = der(0x30, der(0x31, der(0x30, oid('550403'), der(0x0c, Buffer.from('This Life')))));
  const san = der(0x30, oid('551d11'), der(4, der(0x30, der(0x87, Buffer.from(address.split('.').map(Number))))));
  const tbs = der(0x30, der(0xa0, der(2, Buffer.from([2]))), der(2, serial), algorithm, name,
    der(0x30, generalTime(now - 3600_000), generalTime(now + validMs)), name, publicKey.export({ type:'spki', format:'der' }),
    der(0xa3, der(0x30, san)));
  const certificate = der(0x30, tbs, algorithm, der(3, Buffer.from([0]), sign('sha256', tbs, privateKey)));
  return { cert: new X509Certificate(certificate).toString(), key: privateKey.export({ type:'pkcs8', format:'pem' }),
    certificate: certificate.toString('base64url'), fingerprint: createHash('sha256').update(certificate).digest('hex') };
}
