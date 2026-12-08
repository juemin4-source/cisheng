import qrcode from './vendor/qrcode-generator.mjs';

export function pairingQr(origin, code, notebookId) {
  const qr = qrcode(0, 'M');
  // The scanner opens the URL, but the fragment is not part of the HTTP request.
  qr.addData(`${origin}/#${notebookId ? `life-harmony=${notebookId}.` : 'pair='}${code}`, 'Byte');
  qr.make();
  const size = qr.getModuleCount();
  return Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, column) =>
    qr.isDark(row, column) ? '1' : '0').join(''));
}
