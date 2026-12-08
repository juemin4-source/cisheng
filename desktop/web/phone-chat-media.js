import { $, node } from './workspace.js';

// Presentation only: these are original phone message IDs, never notebook writes.
export const phoneFilesRoom = { id: 'files', title: '文件助手', art: 'files' };
const source = id => '/ui/v2/phone-attachment?id=' + encodeURIComponent(id);
const mime = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

export function phoneChatMedia(transcript) {
  const cards = new Map();
  const queue = new Set();
  const preview = $('phone-photo-preview');
  const large = $('phone-photo-original');
  const save = $('phone-photo-download');
  let active = 0;
  let previewId;
  const observer = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      const card = cards.get(target.dataset.attachment);
      if (!card) continue;
      if (isIntersecting && card.state === 'waiting') queue.add(card);
      if (!isIntersecting) queue.delete(card);
    }
    pump();
  }, { root: transcript, rootMargin: '180px 0px' });

  function closePreview() {
    previewId = undefined;
    large.removeAttribute('src');
    save.removeAttribute('href');
    save.download = '';
    large.alt = '';
    if (preview.open) preview.close();
  }
  $('phone-photo-close').addEventListener('click', closePreview);
  preview.addEventListener('close', () => { if (!preview.open) closePreview(); });

  function pump() {
    while (queue.size && active < 2) {
      const card = queue.values().next().value;
      queue.delete(card);
      if (card.state === 'waiting' && card.el.isConnected) void load(card);
    }
  }
  async function load(card) {
    card.state = 'loading';
    card.status.textContent = '正在接收图片…';
    card.retry.hidden = true;
    active++;
    try {
      const response = await fetch(source(card.item.id), { cache: 'no-store', signal: card.cancel.signal });
      if (response.status===425) throw Error('PHONE_OFFLINE');
      if (!response.ok || response.headers.get('content-type') !== mime[card.item.kind]) throw Error('Image unavailable');
      const bytes = await response.blob();
      if (card.cancel.signal.aborted) return;
      card.url = URL.createObjectURL(bytes);
      card.image.src = card.url;
      await card.image.decode();
      if (card.cancel.signal.aborted) return;
      card.state = 'ready';
      card.open.hidden = false;
      card.status.textContent = '';
    } catch (error) {
      if (card.cancel.signal.aborted) return;
      releaseImage(card);
      card.state = 'failed';
      card.status.textContent = error.message==='PHONE_OFFLINE'?'图片尚未同步，等手机上线。':'图片未能加载';
      card.retry.hidden = false;
    } finally {
      active--;
      pump();
    }
  }
  function releaseImage(card) {
    if (!card.url) return;
    card.image.removeAttribute('src');
    URL.revokeObjectURL(card.url);
    card.url = undefined;
  }
  function retain(items) {
    const keys = new Map(items.map(item => [item.id, item]));
    for (const [id, card] of cards) {
      const live = keys.get(id);
      if (live && live.name === card.item.name && live.kind === card.item.kind && live.roomId === card.item.roomId && (card.state==='ready'||live.available===card.item.available)) continue;
      if (previewId === id) closePreview();
      observer.unobserve(card.el);
      queue.delete(card);
      card.cancel.abort();
      releaseImage(card);
      card.el.remove();
      cards.delete(id);
    }
  }
  function tile(item, offline = false) {
    const existing = cards.get(item.id);
    if (existing) return existing.el;
    const wrap = node('div', undefined, 'chat-msg-content');
    const bubble = node('div', undefined, 'bubble phone-chat-media');
    wrap.dataset.attachment = item.id;
    wrap.append(bubble);
    if (item.kind === 'file') {
      const unavailable=offline&&!item.available;
      const file = node(unavailable?'div':'a', undefined, 'phone-chat-file');
      if(!unavailable){file.href = source(item.id);file.download = item.name;}
      file.append(node('span', '文件', 'chat-kind'), node('strong', item.name), node('small', unavailable?'尚未同步':'下载'));
      bubble.append(file);
      return wrap;
    }
    bubble.classList.add('phone-chat-photo');
    const open = node('button', undefined, 'phone-chat-image');
    open.type = 'button'; open.hidden = true;
    open.setAttribute('aria-label', '查看原图：' + item.name);
    const image = node('img', undefined, 'chat-photo');
    image.alt = item.name;
    open.append(image);
    const status = node('span', '正在接收图片…', 'caption');
    status.setAttribute('role', 'status');
    const retry = node('button', '重试', 'chat-button');
    retry.type = 'button'; retry.hidden = true;
    const card = { el: wrap, item, open, image, retry, status, state: 'waiting', cancel: new AbortController() };
    retry.addEventListener('click', () => {
      if (card.state !== 'failed') return;
      card.state = 'waiting';
      retry.hidden = true;
      queue.add(card);
      pump();
    });
    open.addEventListener('click', () => {
      if (card.state !== 'ready') return;
      previewId = item.id;
      large.src = card.url;
      large.alt = item.name;
      save.href = card.url;
      save.download = item.name;
      preview.showModal();
    });
    cards.set(item.id, card);
    bubble.append(open, status, retry);
    observer.observe(wrap);
    return wrap;
  }
  return { retain, tile };
}
