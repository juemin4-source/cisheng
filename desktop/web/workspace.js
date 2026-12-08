export const $ = id => document.getElementById(id);
const asset = name => `/media/${name}.png`;
const art = new Map(Object.entries({
  life: 'avatars_life_lily', books: 'avatars_reading_books', daily: 'avatars_daily_mail', work: 'avatars_work_laptop',
  things: 'icons_drawer_box', sport: 'icons_drawer_sport', files: 'avatars_file_floppy', creative: 'icons_drawer_creation',
  day: 'icons_drawer_daily', note: 'icons_drawer_box',
}));
export const iconFor = name => asset(art.get(name) ?? 'icons_drawer_box');
export const voidNotebook = () => ({ rooms: [], notes: [], drawers: [], tasks: [], traces: [], answers: [], session: null, budget: null, welcomeRead: null });
export function node(tag, text, className = '') {
  const result = document.createElement(tag);
  if (className) result.className = className;
  if (text !== undefined) result.textContent = text;
  return result;
}
export const isLifeV02 = () => document.documentElement.dataset.theme === 'life-v02';
export const isCurrentDesign = () => document.documentElement.dataset.theme === 'life-v03';
export const keepsPanelHistory = () => isLifeV02() || isCurrentDesign();
export function lifeAmbient(el, name) {
  if (isLifeV02()) el.dataset.lifeAmbient = name;
  return el;
}
// Verbatim glyph shapes from the supplied Motion Study 05 (not user-provided markup).
const lifeGlyphs = new Map(Object.entries({
  chat: '<path d="M20 11.5a8 8 0 0 1-8 8H5l1.8-3.2A8 8 0 1 1 20 11.5Z"/><path d="M8 11h8m-8 4h5"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/>',
  flag: '<path d="M5 21V4m0 1c5-4 9 4 15 0v10c-6 4-10-4-15 0"/>',
  future: '<path d="M6 3h12M6 21h12M7 3v4c0 3 5 4 5 5s-5 2-5 5v4m10-18v4c0 3-5 4-5 5s5 2 5 5v4"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2"/>',
  pen: '<path d="m4 20 4-1 12-12-4-4L4 15v5Zm10-15 4 4"/>',
  leaf: '<path d="M5 20C4 6 12 3 21 3c0 9-4 16-13 15M5 20 16 9"/>',
  book: '<path d="M12 5C8 3 5 3 3 4v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-2-1-5-1-9 1Zm0 0v15"/>',
  spark: '<path d="m12 3 2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4L12 3Z"/>',
  box: '<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M3 10h18m-11 4h4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
  heart: '<path d="M12 20 4.5 12.5a5 5 0 0 1 7.5-6.6 5 5 0 0 1 7.5 6.6Z"/>',
}));
const lifeArt = new Map(Object.entries({
  life:'leaf', books:'book', daily:'mail', work:'pen', things:'box', sport:'heart', files:'box',
  creative:'spark', day:'calendar', note:'book', icons_hourglass:'future', avatars_life_lily:'heart', avatars_reading_books:'book',
}));
export function lifeIcon(name) {
  const tpl = document.createElement('template');
  tpl.innerHTML = `<svg class="life-icon" viewBox="0 0 24 24" aria-hidden="true">${lifeGlyphs.get(name) ?? lifeGlyphs.get('chat')}</svg>`;
  return tpl.content.firstElementChild;
}
export function lifeAvatar(name, classes = '') {
  const avatar = lifeAmbient(node('span', undefined, `life-avatar ${classes}`.trim()), 'mineral');
  avatar.dataset.lifeIcon = name;
  avatar.setAttribute('aria-hidden', 'true');
  avatar.append(lifeIcon(name));
  return avatar;
}
const roomAmbient = new Map(Object.entries({ life:'citrus', books:'rain', daily:'citrus', work:'lake', things:'mineral', sport:'lake', files:'rain' }));
export function roomPortrait(room, classes = 'tile-art') {
  if (isCurrentDesign() && roomAmbient.has(room.id)) {
    const portrait = node('span', undefined, classes);
    portrait.dataset.defaultRoom = room.id;
    portrait.setAttribute('aria-hidden', 'true');
    return portrait;
  }
  const portrait = defaultPortrait(room.art, classes);
  if (roomAmbient.has(room.id)) lifeAmbient(portrait, roomAmbient.get(room.id));
  return portrait;
}
export function defaultPortrait(name, classes = 'tile-art', fallback = 'chat', legacy = iconFor(name)) {
  if (isLifeV02()) return lifeAvatar(lifeArt.get(name) ?? fallback, classes);
  const icon = node('img', undefined, classes);
  icon.src = legacy;
  icon.alt = '';
  return icon;
}
const date = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const onlyTime = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export function time(at, short = false) {
  const today = new Date(at).toDateString() === new Date().toDateString();
  const result = node('time', (short && today ? onlyTime : date).format(at));
  result.dateTime = new Date(at).toISOString();
  return result;
}
export function duration(ms) {
  if (ms > 0 && ms < 60000) return '不足 1 分钟';
  const minutes = Math.floor(ms / 60000);
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}
function action(title, key, id, classes = '') {
  const button = node('button', title, classes);
  button.type = 'button';
  button.dataset[key] = id;
  return button;
}
function lines(title, detail, pinned = false) {
  const body = node('span', undefined, 'record-body');
  const name = node('strong', title);
  if (pinned) name.append(node('span', '置顶', 'pinned-label'));
  body.append(name, node('small', detail));
  return body;
}
function row(classes = '') { return node('li', undefined, classes); }
function recentByRoom(notes, activityOnly) {
  const result = new Map();
  for (const note of notes) if ((!activityOnly||!['proactive','chat_rule','want_reminder','future_invite'].includes(note.kind)) && (result.get(note.roomId)?.at ?? -Infinity) <= note.at) result.set(note.roomId, note);
  return result;
}
export function renderRooms(book, chatUI, drafts, phoneFilesRoom) {
  const attachments = (book.phoneAttachments ?? []).map(item => ({ ...item, text: item.kind === 'file' ? '[文件] ' + item.name : '[图片]' }));
  const last = recentByRoom(attachments.length ? [...book.notes, ...attachments] : book.notes,book.chatAvailable);
  const rooms = phoneFilesRoom ? [...book.rooms, phoneFilesRoom] : book.rooms;
  const configs=new Map(book.chat?.settings.map(c=>[c.roomId,c])??[]);
  $('rooms-loading').hidden = !!book.rooms.length;
  const dailyHero = isLifeV02() && !!(book.today || book.mailAvailable);
  $('room-list').replaceChildren(...rooms.filter(room=>!configs.get(room.id)?.hidden && !(dailyHero && room.id === 'daily')).map(room => {
    const shell = row();
    const latest = last.get(room.id);
    const config=configs.get(room.id), pinned=config?.pinned??room.id==='life';
    const button = action(undefined, 'room', room.id, 'record-row' + (pinned ? ' pinned-room' : ''));
    const draft=drafts?.get(room.id);
    const preview = draft ? '[草稿] '+draft : room.id === 'daily' ? '打开今天的信，或回看以前的日记' : latest?.text ?? (room === phoneFilesRoom ? '接收手机发来的照片和文件' : room.id === 'life' ? '有话，就写给生活。' : '还没有消息');
    button.append(chatUI?chatUI.roomAvatar(config,room,'tile-art'):roomPortrait(room), lines(room.title, preview, pinned));
    if (latest && room.id !== 'daily') button.append(time(latest.at, true));
    shell.append(button);
    if(chatUI && room !== phoneFilesRoom){
      shell.classList.add('room-with-menu');
      chatUI.bindHold(button,()=>chatUI.roomMenu(room.id,false));
      const menu=action('···','roomMenu',room.id,'chat-more room-menu');menu.setAttribute('aria-label','管理聊天：'+room.title);
      menu.addEventListener('click',()=>chatUI.roomMenu(room.id,false));shell.append(menu);
    }
    return shell;
  }));
}
export function renderDrawers(book, drawerId) {
  const weekly = new Map();
  const open = new Map();
  for (const trace of book.traces) weekly.set(trace.drawerId, (weekly.get(trace.drawerId) ?? 0) + (trace.periods?.['本周'] ?? 0));
  for (const task of book.tasks) if (!task.done) open.set(task.drawerId, (open.get(task.drawerId) ?? 0) + 1);
  const b = book.budget;
  const allocated = b?.allocations.reduce((sum, amount) => sum + amount, 0);
  $('week-left').textContent = b ? `${Math.max(0, b.capacity - allocated).toLocaleString('zh-CN', { maximumFractionDigits: 1 })} h` : '未设';
  $('week-budget-caption').textContent = b ? `已分配 ${allocated} / ${b.capacity} h` : '还没设置周预算。已确认投入只统计实际时迹。';
  $('week-invested').textContent = duration([...weekly.values()].reduce((sum,value)=>sum+value,0));
  $('drawer-list').replaceChildren(...book.drawers.map(drawer => {
    const shell = row();
    const button = action(undefined, 'drawer', drawer.id, 'record-row');
    button.append(defaultPortrait(drawer.art, 'tile-art', 'box'), lines(drawer.title, `${open.get(drawer.id) ?? 0} 个待做事项 · 本周 ${duration(weekly.get(drawer.id) ?? 0)}`), node('span', '›', 'chevron'));
    shell.append(button);
    return shell;
  }));
  renderTasks(book, drawerId);
}
export function renderTasks(book, drawerId) {
  const drawer = book.drawers.find(item => item.id === drawerId);
  const tasks = book.tasks.filter(item => item.drawerId === drawerId).sort((a, b) => Number(a.done) - Number(b.done));
  $('drawer-title').textContent = drawer?.title ?? '抽屉';
  $('tasks-empty').hidden = !!tasks.length;
  $('tasks').replaceChildren(...tasks.map(task => {
    const shell = row('record-row task-row');
    const checked = action(task.done ? '✓' : '○', 'toggleTask', task.id, 'subtle-button task-check mutation');
    checked.setAttribute('aria-label', `${task.done ? '恢复待做：' : '标为完成：'}${task.title}`);
    checked.setAttribute('aria-pressed', String(task.done));
    checked.id = `toggle-${task.id}`;
    if (book.session?.taskId === task.id) checked.dataset.blocked = 'yes';
    shell.append(checked, lines(task.title, task.bookmark || (task.done ? '已完成' : '待做')));
    const intent=book.notes.find(n=>n.kind==='intent'&&n.fact?.taskId===task.id);
    const source=intent&&(book.notes.find(n=>n.id===intent.fact.sourceId)??intent);
    if(source)shell.append(action('来源聊天','taskSource',source.id,'subtle-button'));
    if (!task.done) {
      const current = book.session?.taskId === task.id;
      const start = action(current ? '查看计时' : '开始', 'startTask', task.id, 'subtle-button mutation');
      if (book.session && !current) { start.dataset.blocked = 'yes'; start.title = '请先为正在进行的计时收工'; }
      shell.append(start);
    }
    return shell;
  }));
}
function futureCard(title, icon, count, caption, years) {
  const section = node('section', undefined, 'panel future-stat');
  const heading = node('h3', title);
  const head = node('div', undefined, 'future-stat-head');
  head.append(defaultPortrait(icon, 'tile-art', 'spark', asset(icon)), heading);
  section.append(head, node('strong', count), node('p', caption, 'subtle'));
  if (years) {
    const grid = node('div', undefined, 'years-grid');
    grid.setAttribute('aria-hidden', 'true');
    grid.append(...Array.from({ length: years.horizon }, (_, i) => node('i', undefined, i >= years.age ? 'unlived' : '')));
    section.append(grid, node('small', '一格一年 · 绿色为设想中的余年', 'subtle'));
  }
  return section;
}
export function renderFuture(book) {
  const last = book.answers[0];
  $('future-heading').textContent = last ? '上一次，你这样想象未来。' : '以后，还想做些什么？';
  $('future-caption').textContent = last ? `最近作答 ${date.format(last.at)} · 这是当时的设想，不是倒计时。` : '记下此刻的设想。它不是预测，也不是任务。';
  $('answer-future').textContent = last ? '重新认识未来' : '认识未来';
  const cards = last ? [
    futureCard('人生', 'icons_hourglass', `设想还有 ${last.horizon - last.age} 年`, `假设 ${last.horizon} 岁 · 作答时 ${last.age} 岁`, last),
    futureCard('相遇', 'avatars_life_lily', `${last.years * last.visits} 次`, `${last.years} 年 × 每年 ${last.visits} 次${last.visitDays === undefined ? '' : ` · 每次 ${last.visitDays} 天`}`),
    futureCard('阅读', 'avatars_reading_books', `${last.readingTotal} 本`, `${last.readYears ?? last.horizon - last.age} 年 × 每年 ${last.books} 本 · 不是任务。`),
  ] : [futureCard('人生 · 相遇 · 阅读', 'icons_hourglass', '还没有答案', '这里不会替你假定年龄、寿命或生活目标。')];
  $('future-cards').replaceChildren(...cards);
  $('answers-empty').hidden = !!last;
  $('answer-list').replaceChildren(...book.answers.map(answer => {
    const item = row('entry');
    item.append(time(answer.at), node('h3', `人生 ${answer.horizon - answer.age} 年 · 相遇 ${answer.years * answer.visits} 次 · 阅读 ${answer.readingTotal} 本`));
    if (answer.wish) item.append(node('p', answer.wish));
    return item;
  }));
}

// Presentation only. Never use an animation's completion to update product state.
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const active = new Map();
const effects = {
  // Motion Study 05: page entry and paper reveal.
  page: {
    duration: '--life-motion-page',
    frames: [{ opacity: .5, transform: 'translateY(7px)' }, { opacity: 1, transform: 'translateY(0)' }],
  },
  unseal: {
    duration: '--life-motion-unseal',
    frames: [
      { opacity: .3, transform: 'translateY(13px) scale(.988)', clipPath: 'inset(0 0 5% 0 round 8px)' },
      { opacity: 1, transform: 'translateY(0) scale(1)', clipPath: 'inset(0 0 0 0 round 0px)' },
    ],
  },
};
export function cancelLifeMotion() {
  for (const animation of active.values()) animation.cancel();
  active.clear();
}
reducedMotion.addEventListener('change', event => { if (event.matches) cancelLifeMotion(); });
export function playLifeMotion(el, kind) {
  if (!el?.animate || document.documentElement.dataset.theme !== 'life-v02' || reducedMotion.matches) return;
  const effect = effects[kind];
  const style = getComputedStyle(el);
  const duration = parseFloat(style.getPropertyValue(effect.duration)); // milliseconds by contract
  if (!(duration > 0)) return;
  active.get(kind)?.cancel();
  const animation = el.animate(effect.frames, { duration, easing: style.getPropertyValue('--life-motion-ease').trim() });
  animation.id = `life-${kind}`;
  active.set(kind, animation);
  const clear = () => { if (active.get(kind) === animation) active.delete(kind); };
  animation.addEventListener('cancel', clear, { once: true });
  animation.addEventListener('finish', clear, { once: true });
}

// The original Study 05 envelope flight, from the visible invitation to the real editor.
export function snapshotLifeEnvelope(svg) {
  if (!svg || reducedMotion.matches || document.documentElement.dataset.theme!=='life-v02') return;
  const rect = svg.getBoundingClientRect();
  if (rect.width < 5 || rect.bottom < 0 || rect.top > innerHeight) return;
  return { copy: cloneLifeEnvelope(svg, 'flight'), rect };
}
export function cloneLifeEnvelope(svg, instance) {
  const copy = svg.cloneNode(true);
  for (const node of copy.querySelectorAll('[id]')) node.id = `${instance}-${node.id}`;
  for (const node of copy.querySelectorAll('*')) {
    for (const attr of [...node.attributes]) {
      if (attr.value.includes('url(#life-mail-')) node.setAttribute(attr.name, attr.value.replaceAll('url(#life-mail-', `url(#${instance}-life-mail-`));
    }
  }
  return copy;
}
export function flyLifeEnvelope(snapshot, paper) {
  if (!snapshot || !paper || reducedMotion.matches) return;
  const { copy, rect } = snapshot;
  const duration = parseFloat(getComputedStyle(paper).getPropertyValue('--life-motion-unseal'));
  if (!(duration > 0)) return;
  const target = paper.getBoundingClientRect();
  const dx = target.left + target.width * .5 - rect.left - rect.width * .5;
  const dy = target.top + Math.min(target.height * .21, 90) - rect.top - rect.height * .5;
  copy.classList.add('motion-fly');
  Object.assign(copy.style,{ left:`${rect.left}px`, top:`${rect.top}px`, width:`${rect.width}px`, height:`${rect.height}px` });
  document.body.append(copy);
  active.get('flight')?.cancel();
  const animation = copy.animate([
    { opacity:.94, transform:'translate(0,0) scale(1)' },
    { opacity:.8, transform:`translate(${dx*.72}px,${dy*.72}px) scale(.79)`, offset:.46 },
    { opacity:0, transform:`translate(${dx}px,${dy}px) scale(.42)` },
  ],{ duration, easing:'cubic-bezier(.2,.7,.3,1)', fill:'forwards' });
  animation.id = 'life-envelope-flight';
  active.set('flight',animation);
  animation.finished.catch(()=>{}).finally(()=>{
    copy.remove();
    if (active.get('flight')===animation) active.delete('flight');
  });
}

// Keep the viewport attached either to the end of the conversation or to a specific message.
export function createTranscriptViewport(scroller, messages) {
  let frame, trackedTop;
  const visible = () => scroller.clientHeight > 0;
  const max = () => scroller.scrollHeight - scroller.clientHeight;
  const rowTop = row => messages.offsetTop + row.getBoundingClientRect().top - messages.getBoundingClientRect().top;
  const position = top => scroller.scrollTo({ top, behavior: 'instant' });
  function capture() {
    if (!visible()) return;
    const top = scroller.scrollTop;
    if (max() - top <= 32) return { latest: true };
    // Ordered rows: find the first visible message without measuring every bubble.
    const rows = messages.children;
    let first = 0, end = rows.length;
    while (first < end) {
      const middle = (first + end) >> 1, row = rows[middle];
      if (rowTop(row) + row.offsetHeight > top) end = middle;
      else first = middle + 1;
    }
    const row = rows[first];
    return { top, anchor: row?.id, offset: row ? rowTop(row) - top : 0 };
  }
  function remember() {
    frame = capture();
    trackedTop = scroller.scrollTop;
  }
  function restore(next) {
    if (!visible() || !next) return;
    const row = next.anchor ? $(next.anchor) : undefined;
    position(next.latest ? max() : row && row.parentElement === messages ? rowTop(row) - next.offset : next.top);
    remember();
  }
  function jump(id) {
    const row = $(`note-${id}`);
    if (!row || row.parentElement !== messages || !visible()) return false;
    row.focus({ preventScroll: true });
    const y = rowTop(row), top = scroller.scrollTop, height = scroller.clientHeight;
    if (y < top || row.offsetHeight >= height) position(y - 12);
    else if (y + row.offsetHeight > top + height) position(y + row.offsetHeight - height + 12);
    remember();
    return true;
  }
  scroller.addEventListener('scroll', () => {
    if (scroller.scrollTop !== trackedTop && visible()) remember();
  }, { passive: true });
  const resize = new ResizeObserver(() => restore(frame));
  resize.observe(scroller);
  resize.observe(messages);
  return { capture, restore, jump, latest: () => restore({ latest: true }), clear: () => { frame = undefined; } };
}

// Leave normal scrolling to the browser. Only unconsumed outward input at an edge
// moves the list surface; release is integrated by the same spring as navigation.
export function createEdgeElastic(scroller, surface) {
  let target, pull = 0, offset = 0, timer, raf, touch;
  const options = { passive: true };
  const motion = () => window.LifeMotion;
  const reduced = () => !motion() || motion().reduced();
  const edge = delta => {
    const max = scroller.scrollHeight - scroller.clientHeight;
    return max > 1 && (delta < 0 ? scroller.scrollTop <= 1 : scroller.scrollTop >= max - 1);
  };
  function reset() {
    clearTimeout(timer);
    cancelAnimationFrame(raf);
    target?.style.removeProperty('--life-edge-offset');
    target = undefined;pull = offset = 0;touch = undefined;
  }
  function draw() { target.style.setProperty('--life-edge-offset', `${offset.toFixed(2)}px`); }
  function add(delta, limit) {
    const layer = surface();
    if (!layer || reduced()) return;
    if (target && target !== layer) reset();
    target = layer;
    cancelAnimationFrame(raf);
    pull = Math.sign(delta) * Math.min(360, (Math.sign(pull) === Math.sign(delta) ? Math.abs(pull) : 0) + Math.abs(delta));
    offset = -limit * pull / (72 + Math.abs(pull));
    draw();
  }
  function release() {
    if (!target || reduced()) { reset(); return; }
    const style = getComputedStyle(document.documentElement);
    const f = parseFloat(style.getPropertyValue('--life-nav-f')) || 5.2;
    const z = parseFloat(style.getPropertyValue('--life-nav-z')) || 1;
    let start;
    const from = offset;
    function step(now) {
      if (!target || target !== surface() || reduced()) { reset(); return; }
      start ??= now;
      const [x, v] = motion().step(from, 0, 0, (now - start) / 1000, f, z);
      if (Math.abs(x) < 0.16 && Math.abs(v) < 2) { reset(); return; }
      offset = x;draw();raf = requestAnimationFrame(step);
    }
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(step);
  }
  function own(event) {
    for (let el = event.target; el && el !== scroller; el = el.parentElement) {
      if (el.matches?.('input, textarea, select, [contenteditable], dialog')) return false;
      if (el.clientHeight > 0 && el.scrollHeight > el.clientHeight + 1 && /^(auto|scroll)$/.test(getComputedStyle(el).overflowY)) return false;
    }
    return true;
  }
  scroller.addEventListener('wheel', event => {
    if (!surface() || reduced() || event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY) || !own(event)) return;
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? scroller.clientHeight : 1);
    if (!edge(delta)) { if (target) reset(); return; }
    add(delta, 22);
    clearTimeout(timer);
    timer = setTimeout(release, 75);
  }, options);
  scroller.addEventListener('touchstart', event => {
    if (event.touches.length !== 1 || !surface() || reduced() || !own(event)) { if (target) reset(); return; }
    reset();
    const point = event.touches[0];
    touch = { id: point.identifier, x: point.clientX, y: point.clientY };
  }, options);
  scroller.addEventListener('touchmove', event => {
    if (!touch || event.touches.length !== 1) return;
    const point = event.touches[0];
    if (point.identifier !== touch.id) return;
    const delta = touch.y - point.clientY;
    if (Math.abs(delta) > Math.abs(touch.x - point.clientX) && edge(delta) && (!pull || Math.sign(pull) === Math.sign(delta))) add(delta, 30);
    else if (target) {
      const previous = touch;
      reset();touch = previous;
    }
    touch.y = point.clientY;touch.x = point.clientX;
  }, options);
  for (const type of ['touchend','touchcancel']) scroller.addEventListener(type, () => { if(touch){touch=undefined;release();} }, options);
  scroller.addEventListener('scroll', () => { if (target && !edge(pull)) reset(); }, options);
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => { if (reduced()) reset(); });
  return reset;
}
