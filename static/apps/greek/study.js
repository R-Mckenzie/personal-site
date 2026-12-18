'use strict';
const el = id => document.getElementById(id);
const key = 'nt-greek.v1';
const day = 86400000;
const words = new Set(deck.map(row => row[0]));
const names = {
  Mat:'Matthew', Mrk:'Mark', Luk:'Luke', Jhn:'John', Act:'Acts', Rom:'Romans',
  '1Co':'1 Corinthians', '2Co':'2 Corinthians', Gal:'Galatians', Eph:'Ephesians',
  Php:'Philippians', Col:'Colossians', '1Th':'1 Thessalonians', '2Th':'2 Thessalonians',
  '1Ti':'1 Timothy', '2Ti':'2 Timothy', Tit:'Titus', Phm:'Philemon', Heb:'Hebrews',
  Jas:'James', '1Pe':'1 Peter', '2Pe':'2 Peter', '1Jn':'1 John', '2Jn':'2 John',
  '3Jn':'3 John', Jud:'Jude', Rev:'Revelation'
};
for (const code of Object.keys(books)) el('book').add(new Option(names[code], code));

let state = {version:1, limit:10, cards:{}, book:'NT', order:'frequency', under:null};

function selection() {
  const rows = state.book === 'NT' ? deck : books[state.book].map(([index, count, verse]) =>
    [deck[index][0], deck[index][1], count, state.book + ' ' + verse]);
  if (state.book !== 'NT' && state.order === 'frequency') rows.sort((a,b) => b[2]-a[2]);
  return state.under === null ? rows : rows.filter(row => row[2] < state.under);
}
let current, revealed, timer, blocked = false;

function parse(text) {
  const data = JSON.parse(text);
  const validTime = n => Number.isSafeInteger(n) && n > 0 && n < 8640000000000000;
  if (data.version !== 1 || ![5,10,20,50].includes(data.limit) ||
      !data.cards || typeof data.cards !== 'object' || Array.isArray(data.cards)) throw Error();
  for (const [id, card] of Object.entries(data.cards)) {
    if (!/^[01]/.test(id) || !words.has(id.slice(1)) ||
        !validTime(card.start) || !validTime(card.due) ||
        !Number.isInteger(card.days) || card.days < 0 || card.days > 3650) throw Error();
  }
  data.book ??= 'NT';
  data.order ??= 'frequency';
  data.under ??= null;
  if (data.under !== null && (!Number.isSafeInteger(data.under) || data.under < 1)) throw Error();
  if (typeof data.book !== 'string' || (data.book !== 'NT' && !Object.hasOwn(books, data.book)) ||
      !['frequency','appearance'].includes(data.order)) throw Error();
  return data;
}

try {
  const saved = localStorage.getItem(key);
  if (saved !== null) state = parse(saved);
} catch {
  blocked = true;
  el('warning').textContent = 'Cannot read saved progress. Changes are temporary. Download a backup before leaving.';
}

function save() {
  if (!blocked) {
    try {
      localStorage.setItem(key, JSON.stringify(state));
      el('warning').textContent = '';
    } catch {
      el('warning').textContent = 'Progress is temporary. Download a backup before leaving.';
    }
  }
  render();
}

function queue(now) {
  const today = new Date(now).setHours(0,0,0,0);
  const due = [], fresh = [];
  let next = Infinity;
  const rows = selection();
  const introduced = rows.filter(([word]) => state.cards['0'+word]).length;
  const started = deck.filter(([word]) => state.cards['0'+word]?.start >= today).length;
  let allowance = state.limit - started;
  if (introduced < rows.length) next = new Date(now).setHours(24,0,0,0);
  for (let i = 0; i < rows.length; i += 5) {
    for (const reverse of [0,1]) {
      for (const row of rows.slice(i,i+5)) {
        const id = reverse + row[0];
        const card = state.cards[id];
        const item = {row, reverse, id, card};
        if (card) {
          if (card.due <= now) due.push(item);
          else next = Math.min(next, card.due);
        } else if (reverse ? state.cards['0'+row[0]] : allowance-- > 0) {
          fresh.push(item);
        }
      }
    }
  }
  due.sort((a,b) => a.card.due - b.card.due);
  return {item:due[0] || fresh[0], next, introduced, total:rows.length, count:due.length};
}

function action(label, handler, interval) {
  const button = document.createElement('button');
  button.textContent = label;
  if (label === 'Show answer' || label === 'Good') button.className = 'primary';
  if (interval !== undefined) {
    const small = document.createElement('small');
    small.textContent = interval ? interval + (interval === 1 ? ' day' : ' days') : '1 min';
    button.append(small);
  }
  button.onclick = handler;
  el('actions').append(button);
}

function render() {
  clearTimeout(timer);
  revealed = false;
  const now = Date.now();
  const {item, next, introduced, total, count} = queue(now);
  current = item;
  el('limit').value = state.limit;
  el('book').value = state.book;
  el('under').value = state.under ?? '';
  el('order').disabled = state.book === 'NT';
  el('order').value = state.book === 'NT' ? 'frequency' : state.order;
  el('progress').textContent = introduced + ' / ' + total.toLocaleString() + ' words started';
  el('bar').max = total || 1;
  el('bar').value = introduced;
  el('due').textContent = count + ' due';
  el('actions').replaceChildren();
  el('answer').textContent = '';
  el('hint').hidden = !item?.reverse;
  el('hint').textContent = 'First letter';
  el('prompt').lang = 'en';
  if (!total) {
    el('direction').textContent = 'No matching words';
    el('kind').textContent = '';
    el('prompt').textContent = 'Try a higher number';
    el('reference').textContent = '';
    el('keys').textContent = '';
    action('Clear frequency filter', () => {
      state.under = null;
      save();
    });
    return;
  }
  if (!item) {
    el('direction').textContent = 'Session complete';
    el('kind').textContent = '';
    el('prompt').textContent = 'All caught up';
    el('reference').textContent = 'Next session · ' + new Date(next).toLocaleString();
    el('keys').textContent = 'This page will refresh when it’s time.';
    timer = setTimeout(render, Math.min(day, next-now+100));
    return;
  }
  const {row, reverse, card} = item;
  el('direction').textContent = reverse ? 'English → Greek' : 'Greek → English';
  el('kind').textContent = card ? 'Review' : 'New';
  el('prompt').lang = reverse ? 'en' : 'grc';
  el('prompt').textContent = row[reverse];
  el('reference').textContent = row[3] + '  ·  ' + row[2].toLocaleString() + '× in ' + (names[state.book] || 'the NT');
  el('keys').textContent = 'Press Space to reveal';
  action('Show answer', reveal);
}

function reveal() {
  revealed = true;
  const {row, reverse, card, id} = current;
  el('hint').hidden = true;
  el('answer').lang = reverse ? 'grc' : 'en';
  el('answer').textContent = row[1-reverse];
  el('keys').textContent = 'Rate your recall with keys 1–4';
  el('actions').replaceChildren();
  const previous = card?.days || 0;
  const intervals = previous ? [0,1.3,2.5,4].map(m => Math.min(3650, Math.ceil(previous*m))) : [0,1,2,4];
  ['Again','Hard','Good','Easy'].forEach((label,i) => {
    const days = intervals[i];
    action(label, () => {
      const now = Date.now();
      state.cards[id] = {start:card?.start ?? now, days, due:now + (days*day || 60000)};
      save();
    }, days);
  });
}

el('hint').onclick = () => el('hint').textContent = current.row[0][0] + '…';
for (const field of ['book','order']) {
  el(field).onchange = event => {
    state[field] = event.target.value;
    save();
  };
}
el('under').oninput = ({target}) => {
  if (!target.validity.valid) return;
  state.under = target.value === '' ? null : target.valueAsNumber;
  save();
};
el('under').onblur = ({target}) => {
  if (!target.validity.valid) target.value = state.under ?? '';
};
el('limit').onchange = event => {
  state.limit = Number(event.target.value);
  save();
};
document.addEventListener('keydown', event => {
  if (!current || event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
      event.target.closest('button,select,summary,input,a')) return;
  if (event.code === 'Space' && !revealed) {
    event.preventDefault();
    reveal();
  } else if (revealed && /^[1-4]$/.test(event.key)) {
    el('actions').children[event.key-1].click();
  }
});

el('backup').onclick = () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(state)], {type:'application/json'}));
  link.download = 'nt-greek-progress.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
};
el('restore').onclick = () => el('file').click();
el('file').onchange = async event => {
  const file = event.target.files[0];
  if (!file) return;
  event.target.value = '';
  try {
    const backup = parse(await file.text());
    if (confirm('Replace current progress with this backup of ' + Object.keys(backup.cards).length + ' cards?')) {
      state = backup;
      blocked = false;
      save();
    }
  } catch {
    alert('Invalid Greek vocabulary backup. Choose a JSON file downloaded from this app.');
  }
};
render();
