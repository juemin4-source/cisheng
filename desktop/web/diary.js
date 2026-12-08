import { $, node } from './workspace.js';

const dateFormat = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'full', timeZone: 'UTC' });
function printDate(element, day) {
  element.dateTime = day;
  element.textContent = day ? dateFormat.format(new Date(`${day}T00:00:00Z`)) : '';
}

export function createDiary({ show, command }) {
  const editor = $('diary-text');
  const save = $('save-diary');
  const overwrite = $('diary-overwrite');
  const history = $('diary-history');
  const picker = $('diary-date');
  const drafts = new Map();
  let entries = new Map();
  let today = '';
  let day = '';
  let busy = false;
  let connected = false;

  function error(message = '') {
    const target = $('diary-error');
    target.textContent = message;
    target.hidden = !message;
  }
  function drawControls() {
    const draft = drafts.get(day);
    const entry = entries.get(day);
    const stale = !!draft && draft.revision !== (entry?.diaryRevision ?? 0);
    const savable = draft && draft.text.trim() && draft.text.length <= editor.maxLength;
    editor.readOnly = busy;
    save.disabled = busy || !connected || !savable || stale;
    overwrite.disabled = busy || !connected || !savable || !stale;
    $('diary-use-saved').disabled = busy;
    $('diary-conflict').hidden = !stale;
    const current = stale ? (entry?.text ?? '这一天没有已保存的日记。') : '';
    if ($('diary-other-text').textContent !== current) $('diary-other-text').textContent = current;
    $('diary-status').textContent = !day ? '' : draft
      ? (draft.text.trim() ? '草稿未保存 · 刷新前记得保存' : '正文为空时不能保存')
      : entry ? '已保存 · 不进入全局搜索' : '这一天还没有日记';
  }
  function drawEditor() {
    printDate($('diary-day'), day);
    const text = drafts.get(day)?.text ?? entries.get(day)?.text ?? '';
    if (editor.value !== text) editor.value = text;
    drawControls();
  }
  function drawShelf() {
    printDate($('diary-today-date'), today);
    $('diary-today').disabled = !today;
    $('diary-today-action').textContent = entries.has(today) ? '查看今天的日记 ›' : '打开信纸 ›';
    const past = [...entries.values()].filter(item => item.day < today).sort((a, b) => b.day.localeCompare(a.day));
    $('diary-history-count').textContent = past.length ? `${past.length} 篇` : '';
    $('diary-history-empty').hidden = past.length > 0;
    history.replaceChildren(...past.map(item => {
      const li = node('li');
      const button = node('button', undefined, 'record-row diary-history-row');
      button.type = 'button';
      button.dataset.diaryDay = item.day;
      const label = node('time');
      printDate(label, item.day);
      const body = node('span', undefined, 'record-body');
      body.append(label, node('small', '回看这一天'));
      const chevron = node('span', '›', 'chevron');
      chevron.setAttribute('aria-hidden', 'true');
      button.append(body, chevron);
      li.append(button);
      return li;
    }));
  }
  function render(notebook) {
    const nextToday = notebook.today ?? '';
    const next = new Map(notebook.notes.filter(note => note.roomId === 'daily' && note.day).map(note => [note.day, note]));
    const changed = nextToday !== today || next.size !== entries.size || [...next].some(([key, item]) => {
      const previous = entries.get(key);
      return item.diaryRevision !== previous?.diaryRevision || item.text !== previous?.text;
    });
    if (!changed) return;
    if (!picker.value || picker.value === today) picker.value = nextToday;
    picker.max = nextToday;
    today = nextToday;
    entries = next;
    // Refreshing the notebook after an uncertain response can confirm that the exact draft was saved.
    for (const [key, draft] of drafts) {
      if (draft.text.trim() === entries.get(key)?.text) {
        drafts.delete(key);
        if (key === day) error();
      }
    }
    drawShelf();
    drawEditor();
  }
  function open(date) {
    if (!today || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) return;
    day = date;
    error();
    $('diary-conflict').querySelector('details').open = false;
    drawEditor();
    show('diary');
  }
  function submit(replace = false) {
    const draft = drafts.get(day);
    const revision = entries.get(day)?.diaryRevision ?? 0;
    const savingDay = day;
    if (!draft || busy || !connected || !draft.text.trim() || (draft.revision !== revision) !== replace) return;
    error();
    void command({ op: 'write_diary', diaryDay: day, expectedDiaryRevision: revision, text: draft.text }, () => {
      if (day === savingDay) error();
    }, (message, code) => {
      if (day !== savingDay) return;
      error(code === 'CONFLICT' ? '这页刚刚发生变化。请核对另一端的版本后再保存。' : message);
    });
  }
  $('diary-today').addEventListener('click', () => open(today));
  history.addEventListener('click', event => {
    const button = event.target.closest('[data-diary-day]');
    if (button) open(button.dataset.diaryDay);
  });
  $('diary-date-form').addEventListener('submit', event => {
    event.preventDefault();
    open(picker.value);
  });
  $('diary-form').addEventListener('submit', event => { event.preventDefault(); submit(); });
  overwrite.addEventListener('click', () => submit(true));
  $('diary-use-saved').addEventListener('click', () => { drafts.delete(day); error(); drawEditor(); editor.focus(); });
  $('back-from-daily').addEventListener('click', () => show('home'));
  $('back-to-daily').addEventListener('click', () => show('daily'));
  editor.addEventListener('input', () => {
    const entry = entries.get(day);
    const text = editor.value;
    if (text.trim() === (entry?.text ?? '')) drafts.delete(day);
    else drafts.set(day, { text, revision: drafts.get(day)?.revision ?? entry?.diaryRevision ?? 0 });
    error();
    drawControls();
  });
  const unload = event => {
    if (!drafts.size) return;
    event.preventDefault();
    event.returnValue = true;
  };
  window.addEventListener('beforeunload', unload);
  return {
    render,
    controls(state) { ({ busy, connected } = state); drawControls(); },
    clear() { day = ''; drafts.clear(); error(); drawEditor(); },
  };
}
