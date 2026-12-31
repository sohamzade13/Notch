// The To-dos tab: lists, each holding mini items to tick off.
const esc = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const icon = (path) => `<svg viewBox="0 0 22 22" aria-hidden="true"><path d="${path}"/></svg>`;
const TICK = icon('M5 12l4 4 8-10'), CROSS = icon('M6 6l10 10M16 6L6 16'), PENCIL = icon('M4 18l1-4L15 4l3 3L8 17z'), GRIP = icon('M8 5v.01M8 11v.01M8 17v.01M14 5v.01M14 11v.01M14 17v.01');
export const BADGE = '<svg class="badge" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18"/><path d="M11 21l6 6 12-14"/></svg>';

let lists = [], store = null; // each list is { id, name, color, place, finished_at, note, items: [{ id, name, place, done_at }] }
let editing = '', askDelete = false, showFinished = false, celebrate = () => {}; // editing: the id of the list or mini item in the edit box
let hello = () => ''; // your quote, drawn by app.js for both tabs
let drafts = {}; // what you've typed but not added yet

export function setTodos(all, from) { lists = all || []; store = from; }
export function forgetTodos() { lists = []; drafts = {}; editing = ''; askDelete = showFinished = false; }
// Never redraw under someone who is typing or dragging.
export const todosBusy = () => Boolean(drag || held || editing || document.activeElement?.closest('.lists input'));

const screen = document.getElementById('screen');
const $ = (id) => document.getElementById(id);
const doneIn = (l) => l.items.filter((i) => i.done_at).length;
const share = (l) => (l.items.length ? (doneIn(l) / l.items.length) * 100 : 0);
const headline = (l) => (l.items.length ? `${doneIn(l)} of ${l.items.length} done` : 'Nothing here yet');
const toGo = (l) => (!l.items.length ? 'Break it into small steps' : l.items.length === doneIn(l) ? 'All done!' : `${l.items.length - doneIn(l)} to go`);

const pencil = (id, name) => `<button class="pencil" data-todo="edit" data-id="${id}" aria-label="Edit ${esc(name)}">${PENCIL}</button>`;
const editBox = (value, max, label) => `<input id="edit-box" aria-label="${label}" maxlength="${max}" autocomplete="off" enterkeyhint="done" value="${esc(value)}"><button class="save">Save</button>`;

function row(i) {
  if (editing === i.id) return `<form class="fix">${editBox(i.name, 80, 'Mini item')}<button type="button" class="pencil" data-todo="remove" data-id="${i.id}" aria-label="Delete ${esc(i.name)}">${CROSS}</button></form>`;
  return `<div class="row"><button id="item-${i.id}" class="item ${i.done_at ? 'on' : ''}" role="checkbox" aria-checked="${Boolean(i.done_at)}" data-todo="tick" data-id="${i.id}"><i>${TICK}</i><span><b>${esc(i.name)}</b></span></button>${pencil(i.id, i.name)}<span class="grip" title="Drag to move">${GRIP}</span></div>`;
}

function listForm(l) {
  return `<form class="about"><label for="edit-box">List name</label><input id="edit-box" maxlength="40" autocomplete="off" value="${esc(l.name)}">
      <label for="why">Note</label><textarea id="why" rows="2" maxlength="140" placeholder="A deadline, a reminder or some motivation">${esc(l.note)}</textarea>
      <button class="main dark">Save</button><button type="button" class="quiet" data-todo="delete" data-id="${l.id}">Delete this list</button></form>`;
}

function card(l) {
  const title = editing === l.id
    ? listForm(l)
    : `<div class="name"><h2>${esc(l.name)}</h2>${pencil(l.id, l.name)}</div>${l.note ? `<p class="why">${esc(l.note)}</p>` : `<button class="quiet more" data-todo="more" data-id="${l.id}">Add a note</button>`}`;
  return `<section class="card list c${l.color}" id="list-${l.id}" data-id="${l.id}">${title}
    <div><p class="big">${headline(l)}</p><p class="message">${toGo(l)}</p></div>
    <div class="meter"><i class="fill" style="width:${share(l)}%"></i>${BADGE}</div>
    <div class="items">${byPlace(l.items).map(row).join('')}</div>
    <form class="mini" data-list="${l.id}"><input id="add-${l.id}" aria-label="Add a mini item to ${esc(l.name)}" maxlength="80" autocomplete="off" enterkeyhint="done" placeholder="Add a mini item" value="${esc(drafts[`add-${l.id}`] || '')}"><button>Add</button></form>
  </section>`;
}

// A finished list stays whole, with everything crossed out.
const finishedCard = (l) => `<section class="card list done c${l.color}">
    <div class="name"><h2>${esc(l.name)}</h2><button class="quiet" data-todo="undo" data-id="${l.id}" aria-label="Undo ${esc(l.name)}">Undo</button></div>${l.note ? `<p class="why">${esc(l.note)}</p>` : ''}
    <div><p class="big">All ${l.items.length} done</p><p class="message">Finished ${new Date(l.finished_at).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</p></div>
    <div class="meter"><i class="fill" style="width:100%"></i>${BADGE}</div>
    <div class="items">${byPlace(l.items).map((i) => `<p class="item on"><i>${TICK}</i><span><b>${esc(i.name)}</b></span></p>`).join('')}</div></section>`;

export function showTodos() {
  letGo();
  const focused = document.activeElement?.id;
  const open = byPlace(lists.filter((l) => !l.finished_at)), finished = lists.filter((l) => l.finished_at).sort((a, b) => new Date(b.finished_at) - new Date(a.finished_at));
  screen.innerHTML = `<div class="home">${hello()}<div class="lists">${lists.length ? '' : '<section class="empty"><h2>What do you need to get done?</h2><p>Name one big thing, then break it into mini items.</p></section>'}<div class="cards">${open.map(card).join('')}
      <form class="new"><label for="new-list">Start a new list</label>
        <div><input id="new-list" maxlength="40" autocomplete="off" placeholder="One big thing to finish" value="${esc(drafts['new-list'] || '')}"><button>Add</button></div></form></div>
    ${open.length ? '<p class="hint"><span class="touch">Hold a mini item to edit it. Hold and drag to move it, or a whole list.</span><span class="mouse">Drag a mini item or a whole list to move it. Use the pencil to edit.</span></p>' : ''}
    ${finished.length ? `<section class="finished"><button class="quiet" data-todo="finished" aria-expanded="${showFinished}">${showFinished ? 'Hide' : 'Show'} finished lists (${finished.length})</button>
      ${showFinished ? `<div class="cards">${finished.map(finishedCard).join('')}</div>` : ''}</section>` : ''}</div></div>`;
  if (focused) $(focused)?.focus({ preventScroll: true });
}

const byPlace = (all) => [...all].sort((a, b) => a.place - b.place);
const listOf = (id) => lists.find((l) => l.items.some((i) => i.id === id));

// Keep what's in the open edit box. Leaving it empty keeps the old words.
export function saveOpenEdit() {
  if (!editing) return false;
  const name = $('edit-box')?.value.trim(), list = lists.find((x) => x.id === editing), i = listOf(editing)?.items.find((x) => x.id === editing);
  const note = $('why')?.value.trim();
  if (name && list && list.name !== name) store.editList(list, { name });
  if (list && note !== undefined && list.note !== note) store.editList(list, { note });
  if (name && i && i.name !== name) store.editItem(i, { name });
  editing = '';
  askDelete = false;
  return true;
}

function tick(el, id) {
  if (saveOpenEdit()) { showTodos(); el = $(`item-${id}`); }
  const l = listOf(id), i = l?.items.find((x) => x.id === id);
  if (!i) return showTodos(); // deleted on your other device
  if (l.finished_at) return; // its celebration is about to start
  store.editItem(i, { done_at: i.done_at ? null : new Date().toISOString() });
  // Change only what moved, so the tick and the meter can animate.
  const box = $(`list-${l.id}`), done = Boolean(i.done_at);
  el.classList.toggle('on', done);
  el.setAttribute('aria-checked', done);
  box.querySelector('.fill').style.width = `${share(l)}%`;
  box.querySelector('.big').textContent = headline(l);
  box.querySelector('.message').textContent = toGo(l);
  if (done) navigator.vibrate?.(15);
  if (doneIn(l) === l.items.length) finish(l);
}

function finish(l) {
  store.editList(l, { finished_at: new Date().toISOString() });
  setTimeout(() => {
    celebrate(l.color, BADGE, 'Well done!', `You finished ${esc(l.name)}. That’s ${l.items.length === 1 ? 'your one mini item' : `all ${l.items.length} mini items`} done.`);
    setTimeout(() => { if (location.hash === '#todos' && !todosBusy()) showTodos(); }, 500); // tidied away behind the celebration
  }, 550);
}

const actions = {
  tick,
  edit: (el, id) => { saveOpenEdit(); editing = id; showTodos(); $('edit-box')?.focus(); $('edit-box')?.setSelectionRange(999, 999); },
  more: (el, id) => { actions.edit(el, id); $('why')?.focus(); },
  remove: (el, id) => {
    const l = listOf(id);
    editing = '';
    if (l) store.removeItem(l, l.items.find((i) => i.id === id));
    showTodos();
    if (l?.items.length && doneIn(l) === l.items.length) finish(l); // only finished ones are left
  },
  delete: (el, id) => {
    if (!askDelete) { askDelete = true; el.textContent = 'Tap again to delete it and its mini items'; return; }
    editing = ''; askDelete = false;
    const l = lists.find((x) => x.id === id);
    if (l) store.removeList(l);
    showTodos();
  },
  finished: () => { saveOpenEdit(); showFinished = !showFinished; showTodos(); },
  undo: (el, id) => { // brings the list back with its last tick taken off
    saveOpenEdit();
    const l = lists.find((x) => x.id === id), [latest] = [...l.items].sort((a, b) => new Date(b.done_at) - new Date(a.done_at));
    store.editItem(latest, { done_at: null });
    store.editList(l, { finished_at: null });
    showTodos();
  }
};

function submit(form) {
  saveOpenEdit();
  if (form.matches('.fix, .about')) return showTodos();
  const box = form.querySelector('input'), name = box.value.trim();
  if (!name) { showTodos(); return $(box.id)?.focus(); }
  delete drafts[box.id];
  box.value = '';
  let next = box.id; // ready for the next one
  if (form.matches('.new')) next = `add-${store.addList(name)}`; // straight on to its first mini item
  else { const l = lists.find((x) => x.id === form.dataset.list); if (l && !l.finished_at) store.addItem(l, name); }
  showTodos();
  $(next)?.focus();
}

// ---- Moving a mini item or a list. A mouse drags straight away. A finger holds first, and letting go of a mini item without moving opens it for editing. ----

const calm = matchMedia('(prefers-reduced-motion: reduce)');
let hold = 0, held = null, drag = null, justDragged = false;
const movable = (target) => target.closest('.row') || (target.closest('input, .fix, .about, .items, .done') ? null : target.closest('.list'));
const group = (el) => [...el.parentElement.children].filter((x) => x.matches(el.matches('.row') ? '.row' : '.list'));

// Move the neighbours round the one being held, and slide them to their new places.
function place(el, to) {
  const all = group(el), from = all.indexOf(el);
  if (from === to || !all[to]) return;
  const was = all.map((x) => [x.offsetLeft, x.offsetTop]);
  if (to > from) el.before(...all.slice(from + 1, to + 1)); else el.after(...all.slice(to, from));
  if (!calm.matches) all.forEach((x, i) => {
    const dx = was[i][0] - x.offsetLeft, dy = was[i][1] - x.offsetTop;
    if (x !== drag?.el && (dx || dy)) x.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }], 180);
  });
}

const idOf = (el) => el.dataset.id || el.querySelector('.item').dataset.id;

// Save the new order from the screen.
function keepOrder(el) {
  const ids = group(el).map(idOf), to = ids.indexOf(idOf(el)), inOrder = (all) => ids.map((id) => all.find((x) => x.id === id));
  const isRow = el.matches('.row'), all = inOrder(isRow ? listOf(ids[to])?.items || [] : lists);
  if (all.length < 2 || !all.every(Boolean)) return; // something was deleted on your other device
  if (all.every((x, i) => !i || x.place > all[i - 1].place)) return; // nothing moved
  if (isRow) store.moveItem(all, to); else store.moveList(all, to);
}

// Runs on every frame of a drag, so it keeps up while the page scrolls too.
function follow() {
  if (!drag) return;
  const { el } = drag;
  if (!drag.moved) return requestAnimationFrame(follow);
  if (Math.abs(drag.y - drag.startY) > 10) scrollBy(0, drag.y < 90 ? -10 : drag.y > innerHeight - 130 ? 10 : 0);
  const box = el.offsetParent.getBoundingClientRect(), left = drag.x - box.left - drag.gripX, top = drag.y - box.top - drag.gripY;
  const x = left + el.offsetWidth / 2, y = top + el.offsetHeight / 2;
  const all = group(el), from = all.indexOf(el), oneColumn = all.every((s) => s.offsetLeft === el.offsetLeft);
  let to = from;
  all.forEach((s, i) => {
    if (s === el) return;
    const middle = s.offsetTop + s.offsetHeight / 2;
    if (!oneColumn) { if (x > s.offsetLeft && x < s.offsetLeft + s.offsetWidth && y > s.offsetTop && y < s.offsetTop + s.offsetHeight) to = i; }
    else if (i > from && y > middle) to = i;
    else if (i < from && y < middle) to = Math.min(to, i);
  });
  place(el, to);
  el.style.translate = `${left - el.offsetLeft}px ${top - el.offsetTop}px`;
  requestAnimationFrame(follow);
}

function pickUp(el, x, y) {
  const box = el.getBoundingClientRect();
  drag = { el, x, y, startX: x, startY: y, gripX: x - box.left, gripY: y - box.top };
  justDragged = true;
  navigator.vibrate?.(15);
  document.activeElement?.blur();
  const all = el.parentElement, height = all.offsetHeight, top = el.offsetTop;
  el.classList.add('lifted');
  all.classList.add('moving');
  if (el.matches('.list')) { // lists shrink to their names while you move one, and the one you hold stays under your finger
    all.style.minHeight = `${height}px`;
    all.style.paddingTop = `${top - el.offsetTop}px`;
    drag.gripY = Math.min(drag.gripY, el.offsetHeight - 12);
  }
  follow();
}

function letGo() {
  clearTimeout(hold);
  held = null;
  if (!drag) return;
  const { el } = drag, all = el.parentElement, y = el.getBoundingClientRect().top;
  drag = null;
  el.classList.remove('lifted');
  all.classList.remove('moving');
  el.style.translate = all.style.minHeight = all.style.paddingTop = '';
  if (el.matches('.list')) scrollBy(0, el.getBoundingClientRect().top - y); // full size again, still where you dropped it
  const rest = y - el.getBoundingClientRect().top;
  if (!calm.matches && rest) el.animate([{ translate: `0px ${rest}px` }, { translate: '0px 0px' }], 180);
  keepOrder(el);
}

document.addEventListener('pointermove', (e) => {
  if (drag) { drag.x = e.clientX; drag.y = e.clientY; drag.moved ||= Math.hypot(drag.x - drag.startX, drag.y - drag.startY) > 5; }
  else if (held && Math.hypot(e.clientX - held.x, e.clientY - held.y) > (held.mouse ? 4 : 10)) {
    if (!held.mouse) return letGo(); // a finger moving straight away is a scroll, not a hold
    const { el, x, y } = held;
    held = null;
    if (!el.isConnected) return;
    pickUp(el, x, y);
    drag.x = e.clientX; drag.y = e.clientY; drag.moved = true;
  }
});
document.addEventListener('pointercancel', letGo);
document.addEventListener('pointerup', (e) => {
  const still = drag?.el.matches('.row') && !drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) <= 5 && drag.el;
  letGo();
  if (still) actions.edit(null, idOf(still));
});
document.addEventListener('touchmove', (e) => { if (drag && e.cancelable) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', (e) => { if (held || drag) e.preventDefault(); });
document.addEventListener('click', (e) => { if (justDragged && e.target.closest('.lists')) { e.preventDefault(); e.stopPropagation(); } justDragged = false; }, true); // letting go is not a tick
document.addEventListener('keydown', (e) => { // Alt and an arrow key does the same from a keyboard
  const by = { ArrowUp: -1, ArrowDown: 1 }[e.key], el = by && e.altKey && e.target.closest('.lists') && movable(e.target);
  if (!el) return;
  e.preventDefault();
  const id = e.target.id;
  place(el, group(el).indexOf(el) + by);
  keepOrder(el);
  if (id) $(id)?.focus();
});

function press(e) {
  justDragged = false;
  const el = e.isPrimary && !e.button && movable(e.target);
  if (!el || drag) return;
  held = { el, x: e.clientX, y: e.clientY, mouse: e.pointerType === 'mouse' };
  if (held.mouse) return; // a mouse drags straight away
  hold = setTimeout(() => { if (held && el.isConnected) pickUp(el, held.x, held.y); }, 450);
}

export function startTodos(reward, quote) {
  celebrate = reward;
  hello = quote;
  // Handle what happens on this tab here, before the streaks code sees it.
  const mine = (e, act) => { if (e.target.closest('.lists')) { e.stopPropagation(); act?.(); } };
  screen.addEventListener('pointerdown', (e) => mine(e, () => press(e)));
  screen.addEventListener('click', (e) => mine(e, () => { const el = e.target.closest('[data-todo]'); if (el) actions[el.dataset.todo](el, el.dataset.id); }));
  screen.addEventListener('submit', (e) => mine(e, () => { e.preventDefault(); submit(e.target); }));
  screen.addEventListener('input', (e) => mine(e, () => { drafts[e.target.id] = e.target.value; }));
}
