import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const webDirectory = fileURLToPath(new URL('./web/', import.meta.url));
const mediaDirectory = fileURLToPath(new URL('../entry/src/main/resources/base/media/', import.meta.url));
const files = new Map([
  ['/', [join(webDirectory, 'index.html'), 'text/html; charset=utf-8']],
  ...['app.js', 'phone-chat-media.js', 'workspace.js', 'diary.js', 'mailbox.js', 'mailbox-diary.js', 'mailbox-letters.js', 'mailbox-common.js', 'chat-feature.js', 'chat-notify.js', 'want-do.js', 'future.js', 'history.js', 'private-tools.js', 'scenes.js', 'scene-fields.js'].map(name => [`/${name}`, [join(webDirectory, name), 'text/javascript; charset=utf-8']]),
  ...['closed_lily', 'open_leaf', 'letter_stack', 'closed_wax', 'closed_airmail', 'paper_plane', 'stamp_moon', 'seal_green'].map(name => [`/mail/${name}.png`, [join(webDirectory, 'mail', `${name}.png`), 'image/png']]),
  ...Object.entries({ 'interface.css': 'text/css; charset=utf-8', 'index.js': 'text/javascript; charset=utf-8', 'motion.js': 'text/javascript; charset=utf-8', 'visuals.js': 'text/javascript; charset=utf-8', 'settings.js': 'text/javascript; charset=utf-8', 'select-1.svg': 'image/svg+xml', 'select-2.svg': 'image/svg+xml', 'wordmark.png': 'image/png' })
    .map(([name, mime]) => [`/design/${name}`, [join(webDirectory, 'design', name), mime]]),
  ['/life-tokens.css', [fileURLToPath(new URL('../docs/design/v02/life-tokens.css', import.meta.url)), 'text/css; charset=utf-8']],
  ['/life-mark.svg', [join(webDirectory, 'life-mark.svg'), 'image/svg+xml']],
  ['/life-v02.css', [join(webDirectory, 'life-v02.css'), 'text/css; charset=utf-8']],
  ['/style.css', [join(webDirectory, 'style.css'), 'text/css; charset=utf-8']],
  ['/mailbox.css', [join(webDirectory, 'mailbox.css'), 'text/css; charset=utf-8']],
  ['/future.css', [join(webDirectory, 'future.css'), 'text/css; charset=utf-8']],
  ['/want-do.css', [join(webDirectory, 'want-do.css'), 'text/css; charset=utf-8']],
  ['/history.css', [join(webDirectory, 'history.css'), 'text/css; charset=utf-8']],
  ['/scenes.css', [join(webDirectory, 'scenes.css'), 'text/css; charset=utf-8']],
  ['/chat.css', [join(webDirectory, 'chat.css'), 'text/css; charset=utf-8']],
  ...['brand_this_life_logo', 'avatars_life_lily', 'avatars_daily_mail', 'avatars_file_floppy', 'avatars_reading_books', 'avatars_work_laptop',
    'decor_chat_header_desktop', 'decor_past_header_photos', 'decor_drawer_header_desktop', 'decor_balance_header_desktop',
    'decor_sleeping_white_cat', 'decor_sleeping_orange_cat', 'decor_books_and_strawberry', 'decor_past_books_coffee',
    'icons_now_headphones', 'icons_hourglass', 'icons_mail_envelope', 'icons_budget_clock',
    'icons_drawer_box', 'icons_learning_books', 'icons_drawer_sport', 'icons_drawer_creation', 'icons_drawer_daily',
    'navigation_chat', 'navigation_drawer', 'navigation_remaining', 'navigation_past']
    .map(name => [`/media/${name}.png`, [join(mediaDirectory, `${name}.png`), 'image/png']]),
]);

export function webStatic(path, theme) {
  if (!files.has(path)) return;
  const [file, type] = files.get(path);
  let bytes = readFileSync(file);
  if (path === '/' && theme === 'life-v02') {
    bytes = bytes.toString('utf8')
      .replace('<html lang="zh-CN">', '<html lang="zh-CN" data-theme="life-v02">')
      .replace('href="/media/avatars_life_lily.png"', 'href="/life-mark.svg"')
      // Built-in bitmap decorations belong to the legacy theme. Keep static DOM anchors,
      // but do not ship image sources in the new theme, even on hidden compatibility screens.
      .replace(/<img\b[^>]*>/g, tag => tag.replace(/ src="\/(?:media|mail)\/[a-z0-9_]+\.png"/g, ' data-legacy-art'))
      .replace('</head>', '  <link rel="stylesheet" href="/life-tokens.css">\n  <link id="life-v02-style" rel="stylesheet" href="/life-v02.css">\n</head>');
  }
  if (path === '/' && theme !== 'life-v02' && theme !== 'pixel') {
    bytes = bytes.toString('utf8')
      .replace('<html lang="zh-CN">', '<html lang="zh-CN" data-theme="life-v03" class="life-system">')
      .replace('href="/media/avatars_life_lily.png"', 'href="/design/wordmark.png"')
      .replace('src="/media/brand_this_life_logo.png"', 'src="/design/wordmark.png"')
      .replace(/<img\b[^>]*>/g, tag => tag.replace(/ src="\/media\/[a-z0-9_]+\.png"/g, ' data-legacy-art'))
      .replace('</head>', '  <link rel="stylesheet" href="/design/interface.css">\n</head>');
  }
  return { bytes, type };
}
