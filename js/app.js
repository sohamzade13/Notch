// The screens: Today, one activity, Share my week, and signing in. The To-dos tab is in todos.js.
import { DAYS, addDays, count, dayIndex, dayNumber, days, has, key, mondayOf, summary } from './logic.js';
import { emailLink, finishSignIn, githubLink, openStore, rememberedMe, sharedWeek, signOut, signedIn } from './store.js?v=3'; // the number makes browsers fetch the new file
import { forgetTodos, saveOpenEdit, setTodos, showTodos, startTodos, todosBusy } from './todos.js?v=3';

const $ = (id) => document.getElementById(id);
const esc = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const icon = (path) => `<svg viewBox="0 0 22 22" aria-hidden="true"><path d="${path}"/></svg>`;
const TICK = icon('M5 12l4 4 8-10'), NEXT = icon('M8 4l7 7-7 7'), BACK = icon('M14 4l-7 7 7 7'), PENCIL = icon('M4 18l1-4L15 4l3 3L8 17z');
const FLAME = '<path d="M12 1c1 5 8 8 8 16a8 8 0 0 1-16 0c0-4 2-6 3-9 1 2 2 3 3 3 1-3 1-6 2-10z"/><path d="M12 14c1 3 4 4 4 7a4 4 0 0 1-8 0c0-3 3-4 4-7z"/>';

const visiting = new URLSearchParams(location.search).get('s');
let activities = null, store = null, me = null;
let draft = '', email = '', sentTo = '', copied = false, askDelete = false;
let noteTimer = 0, lifted = 0, unsentNote = null, missed = false, pressing = false, adding = false;
let renaming = null, arranging = false, hold = 0, held = null, drag = null;
let editing = null, introTimer = 0, rewardTimer = 0, introSeen = false, leftAt = 0;

// The part after # in the address says which screen is open, so the back button works.
function route() {
  const [, screen, id] = location.hash.match(/^#(activity|share)-([\w-]+)$/) || [];
  const activity = activities?.find((a) => a.id === id);
  return activity ? { screen, activity } : { screen: 'today' };
}

function dayRow(s, tappable) {
  return `<div class="days">${DAYS.map((name, i) => {
    const on = has(s.week, i);
    const kind = [on ? 'on' : '', i === s.today ? 'today' : '', i > s.today ? 'later' : ''].join(' ');
    const label = `${name}, ${on ? 'done' : i > s.today ? 'still to come' : 'not done'}`;
    const inside = `${name[0]}<i>${on ? TICK : ''}</i>`;
    return tappable
      ? `<button id="day-${i}" class="day ${kind}" data-do="day" data-day="${i}" aria-label="${label}" aria-pressed="${on}" ${i > s.today ? 'disabled' : ''}>${inside}</button>`
      : `<div class="day ${kind}" role="img" aria-label="${label}">${inside}</div>`;
  }).join('')}</div>`;
}

const colorOfTheDay = () => `c${dayNumber(new Date()) % 6}`; // for the opening page and the top of Today
const quote = () => me?.quote || 'Welcome to Notch'; // until you write your own
const greeting = (what = 'here is your week') => (me?.name ? `Hi ${me.name}, ${what}` : `Hello, beautiful unnamed person. ${what[0].toUpperCase()}${what.slice(1)}`);

// Your quote and greeting at the top of both tabs, or the form that changes them.
function hello(what) {
  if (editing) return `<form id="me" class="hello ${colorOfTheDay()}"><label for="quote">Your quote</label>
      <textarea id="quote" rows="2" maxlength="100" placeholder="I am a CEO in training">${esc(editing.quote)}</textarea>
      <label for="my-name">Your name</label><input id="my-name" maxlength="30" autocomplete="given-name" value="${esc(editing.name)}">
      <div><button class="main dark">Save</button><button type="button" class="quiet" data-do="keep">Cancel</button></div></form>`;
  return `<section class="hello ${colorOfTheDay()}"><div><h2>${esc(quote())}</h2>
      <button id="edit-me" data-do="edit" aria-label="Edit your quote and name">${PENCIL}Edit</button></div>
    <p>${esc(greeting(what))}</p></section>`;
}

// The full page with your quote that opens Notch, then slides away. Tap to skip it.
function intro() {
  if (!me || me.fresh || !signedIn()) return;
  const page = $('intro'), changed = page.dataset.quote !== quote();
  if (!page.hidden && !changed) return;
  page.dataset.quote = quote();
  page.className = `page ${colorOfTheDay()}`;
  page.innerHTML = `<h2>${esc(quote())}</h2><p>${esc(greeting())}</p>`;
  page.hidden = false;
  clearTimeout(introTimer);
  introTimer = setTimeout(endIntro, 2200 + quote().length * 20);
}

function endIntro() {
  clearTimeout(introTimer);
  $('intro').classList.add('leaving');
  introTimer = setTimeout(() => { $('intro').hidden = true; }, 600);
}

// The reward for hitting a target or finishing a list: a grey flame or tick shakes, then bursts into colour. Tap to close it.
function celebrate(color, symbol, heading, text) {
  const page = $('reward');
  const bits = Array.from({ length: 48 }, (_, i) => {
    const angle = i * 2.4, reach = 12 + (i * 37) % 48; // spread evenly all the way round
    return `<i class="c${i % 6}" style="--x:${(Math.cos(angle) * reach).toFixed(1)}vmax;--y:${(Math.sin(angle) * reach).toFixed(1)}vmax;--turn:${i * 97 % 720}deg"></i>`;
  }).join('');
  page.className = `page c${color}`;
  page.innerHTML = `<div class="unlock"><b></b>${bits}${symbol}</div>
    <h2>${heading}</h2><p>${text}</p>`;
  page.hidden = false;
  navigator.vibrate?.([40, 60, 40, 60, 40, 400, 120]);
  clearTimeout(rewardTimer);
  rewardTimer = setTimeout(endReward, 5000);
}

function endReward() {
  clearTimeout(rewardTimer);
  $('reward').classList.add('leaving');
  rewardTimer = setTimeout(() => { $('reward').hidden = true; }, 600);
}

// Shown once, after the first sign-in.
function welcomeScreen() {
  editing ||= { name: me.name, quote: '' };
  return `<form id="me" class="welcome"><h2>Welcome to Notch</h2>
    <label for="my-name">What should we call you?</label><input id="my-name" maxlength="30" autocomplete="given-name" value="${esc(editing.name)}">
    <label for="quote">What do you want to remind yourself every day?</label>
    <textarea id="quote" rows="2" maxlength="100" placeholder="I am a CEO in training">${esc(editing.quote)}</textarea>
    <p>You’ll see this each time you open Notch. You can change it whenever you like.</p>
    <div><button class="main dark">Start</button><button type="button" class="quiet" data-do="skip">Skip</button></div></form>`;
}

function todayScreen(now) {
  const cards = activities.map((a) => {
    const s = summary(a, now), part = (n) => `${(n / 7) * 100}%`;
    return `<section class="card c${a.color}" data-id="${a.id}">
      <a class="name" id="open-${a.id}" href="#activity-${a.id}" draggable="false"><h2>${esc(a.name)}</h2><span>Details ${NEXT}</span></a>
      <div><p class="big">${days(s.done)} done</p><p class="message">${s.message}</p></div>
      <div class="meter" role="img" aria-label="${days(s.done)} done, target ${s.target}">
        <i class="goal" style="width:${part(s.target)}"></i><i class="extra" style="width:${part(s.done)}"></i><i class="fill" style="width:${part(Math.min(s.done, s.target))}"></i>
        <svg class="flame ${s.done >= s.target ? 'lit' : ''}" viewBox="0 0 24 28" style="left:${part(s.target)}" aria-hidden="true">${FLAME}</svg>
      </div>
      ${dayRow(s)}
      <button id="did-${a.id}" class="main ${s.doneToday ? 'undo' : ''}" data-do="today" data-id="${a.id}">${s.doneToday ? 'Done today. Undo?' : 'I did it today'}</button>
    </section>`;
  }).join('');
  const first = `<section class="empty"><h2>What do you want to do more often?</h2>
    <p>Add one thing below, or start with one of these.</p>
    <div class="ideas">${['Slept 8 hours', 'Worked out', 'Read a book'].map((t) => `<button data-do="idea" data-name="${t}">${t}</button>`).join('')}</div></section>`;
  return `<div class="home ${arranging ? 'arranging' : ''}">${hello()}${activities.length ? `<div class="cards">${cards}</div>` : first}
    ${activities.length > 1 ? '<button id="arrange" class="quiet" data-do="arrange">Hold an activity to reorder</button><button id="arranged" class="main dark" data-do="arranged">Done</button>' : ''}
    <form id="add"><label for="new-name" class="hidden">New activity to track</label>
      <input id="new-name" maxlength="28" autocomplete="off" placeholder="Track something new" value="${esc(draft)}">
      <button ${adding ? 'disabled' : ''}>${adding ? 'Adding' : 'Add'}</button></form>
    <button class="quiet" data-do="leave">Sign out</button></div>`;
}

function activityScreen(a, now) {
  const s = summary(a, now), top = 84;
  const over = s.done > s.target;
  return `<div class="one c${a.color}"><div class="col">
      <div class="target"><h2>Weekly target</h2><div>
        <button id="less" data-do="target" data-by="-1" aria-label="Lower target" ${s.target === 1 ? 'disabled' : ''}>−</button>
        <strong aria-live="polite">${days(s.target)}</strong>
        <button id="more" data-do="target" data-by="1" aria-label="Raise target" ${s.target === 7 ? 'disabled' : ''}>+</button></div></div>
      <div class="note"><label for="note">Note to self</label>
        <textarea id="note" rows="2" maxlength="140" placeholder="Why does this one matter?">${esc(a.note)}</textarea></div>
      <div class="stats">
        <div><span>This week</span><strong>${over ? days(s.done) : `${s.done} out of ${s.target}`}</strong><small>${over ? `target was ${s.target}` : 'days done'}</small></div>
        <div><span>Last week</span><strong>${s.lastWeek ?? '–'}</strong><small>${s.lastWeek === null ? 'not started' : 'days done'}</small></div>
        <div><span>Average</span><strong>${s.average ?? '–'}</strong><small>${s.average === null ? 'after 1 week' : `over ${s.averageWeeks} ${s.averageWeeks === 1 ? 'week' : 'weeks'}`}</small></div>
      </div></div><div class="col">
      <div><h2>Tap a day to fix it</h2>${dayRow(s, true)}</div>
      <div><h2>Days done, by week starting</h2>
        <div class="chart">${s.recent.map((w) => `<div class="${w.current ? 'now' : ''}"><b>${w.tracked ? w.done : ''}</b>
          <i style="height:${w.tracked ? Math.max((w.done / 7) * top, 3) : 0}px"></i><span>${w.day}<br>${w.month}</span></div>`).join('')}</div></div>
      <a id="share" class="main" href="#share-${a.id}">Share my week</a>
      <button id="delete" class="quiet" data-do="delete">${askDelete ? 'Tap again to delete it and all its days' : 'Delete this activity'}</button>
    </div></div>`;
}

function poster(a, now, note) {
  const s = summary(a, now);
  const score = s.done > s.target ? `days, target was ${s.target} this week` : `out of ${days(s.target)} this week`;
  return `<div class="poster"><div><h2>${esc(a.name)}</h2><span>${s.dates}</span></div>
      <div><strong>${s.done}</strong><b>${score}</b></div>${dayRow(s)}
      ${note ? `<p>${esc(note)}</p>` : ''}</div>`;
}

function shareScreen(a, now) {
  return `<div class="share c${a.color}"><p>This is what people see with your link</p>
    ${poster(a, now, a.share_note ? a.note : '')}
    <label class="check" for="show-note">Show my note<input id="show-note" type="checkbox" ${a.share_note ? 'checked' : ''}></label>
    <button id="copy" class="main dark" data-do="copy">${copied ? 'Link copied' : 'Copy link'}</button>
    ${a.share_id ? '<button id="unshare" class="quiet" data-do="unshare">Turn off this link</button>' : ''}</div>`;
}

function signInScreen() {
  if (sentTo) return `<section class="empty"><h2>Check your email</h2>
    <p>We sent a sign-in link to ${esc(sentTo)}. Open it on this device.</p>
    <button class="quiet" data-do="again">Use a different email</button></section>`;
  return `<section class="empty"><h2>Sign in to Notch</h2>
    <a id="github" class="main" href="${esc(githubLink())}">Continue with GitHub</a>
    <p>Or we’ll email you a link. There’s no password.</p></section>
    <form id="sign-in"><label for="email" class="hidden">Your email</label>
      <input id="email" type="email" autocomplete="email" required placeholder="Your email" value="${esc(email)}">
      <button ${adding ? 'disabled' : ''}>${adding ? 'Sending' : 'Email me a link'}</button></form>`;
}

function render() {
  if (visiting) return;
  $('tabs').hidden = true;
  if (!signedIn()) {
    $('title').textContent = 'Notch';
    $('back').innerHTML = '';
    $('screen').innerHTML = signInScreen();
    return;
  }
  if (!activities) return;
  if (me?.fresh) {
    if (document.activeElement?.closest('#me')) return;
    $('title').textContent = 'Notch';
    $('back').innerHTML = '';
    $('screen').innerHTML = welcomeScreen();
    return;
  }
  const onTodos = location.hash === '#todos';
  $('tabs').hidden = !onTodos && route().screen !== 'today';
  $(onTodos ? 'tab-streaks' : 'tab-todos').removeAttribute('aria-current');
  $(onTodos ? 'tab-todos' : 'tab-streaks').setAttribute('aria-current', 'page');
  if (onTodos) { $('title').textContent = 'Notch'; $('back').innerHTML = ''; if (todosBusy() || document.activeElement?.matches('#quote, #my-name')) missed = true; else { missed = false; showTodos(); } return; }
  const active = document.activeElement;
  // Never redraw under someone who is typing or mid-tap. Catch up when they finish.
  if (pressing || drag || active?.matches('#note, #new-name, #rename, #quote, #my-name')) { missed = true; return; }
  missed = false;
  const now = new Date(), { screen, activity } = route(), focused = active?.id;
  if (screen === 'activity') $('title').innerHTML = renaming === activity.id
    ? `<form id="new-title"><input id="rename" aria-label="Activity name" maxlength="28" autocomplete="off" enterkeyhint="done" value="${esc(activity.name)}"></form>`
    : `<button id="rename-it" data-do="rename" aria-label="Rename ${esc(activity.name)}"><span>${esc(activity.name)}</span>${PENCIL}</button>`;
  else $('title').textContent = screen === 'today' ? 'Notch' : 'Share my week';
  const back = screen === 'share' ? `#activity-${activity.id}` : '#today';
  $('back').innerHTML = screen === 'today' ? '' : `<a href="${back}" aria-label="Back">${BACK}</a>`;
  $('screen').innerHTML = screen === 'today' ? todayScreen(now) : screen === 'share' ? shareScreen(activity, now) : activityScreen(activity, now);
  if (focused) $(focused)?.focus({ preventScroll: true });
}

function toggle(activity, day) {
  const monday = mondayOf(new Date()), done = !has(activity.weeks[key(monday)] || 0, day);
  store.tick(activity, addDays(monday, day), done);
  if (done && count(activity.weeks[key(monday)]) === activity.target) celebrate(activity.color,
    `<svg class="flame" viewBox="0 0 24 28" aria-hidden="true">${FLAME}</svg>`, 'Well done!', `You hit your target for ${esc(activity.name)}: ${days(activity.target)} this week.`);
}

async function add(name) {
  name = name.trim();
  if (!name || !store || adding) return;
  adding = true;
  document.activeElement?.blur();
  render();
  const added = await store.add(name);
  adding = false;
  if (added) { draft = ''; location.hash = `activity-${added}`; } // straight to its page, to set a target
  render();
}

// ---- Reordering: hold a card until they all jiggle, then drag ----

const cardsOnScreen = () => [...document.querySelectorAll('.card')];

function arrange(on) {
  arranging = on;
  document.querySelector('.home')?.classList.toggle('arranging', on);
}

function pickUp(card, x, y, pointer) {
  const cards = cardsOnScreen(), from = cards.indexOf(card);
  const slots = cards.map((c) => ({ x: c.offsetLeft + c.offsetWidth / 2, y: c.offsetTop + c.offsetHeight / 2 }));
  const box = card.parentElement.getBoundingClientRect(), within = (n, size) => Math.min(size / 2, Math.max(-size / 2, n));
  drag = { card, cards, slots, from, to: from, x, y, pointer, startY: y,
    gripX: within(x - box.left - slots[from].x, card.offsetWidth), gripY: within(y - box.top - slots[from].y, card.offsetHeight) };
  card.classList.add('lifted');
  follow();
}

// Runs on every frame of a drag: the card stays under the finger and the others make room.
function follow() {
  if (!drag) return;
  const { card, cards, slots, from } = drag, edge = 90;
  if (Math.abs(drag.y - drag.startY) > 10) scrollBy(0, drag.y < edge ? -12 : drag.y > innerHeight - edge ? 12 : 0);
  const box = card.parentElement.getBoundingClientRect();
  const x = drag.x - box.left - drag.gripX, y = drag.y - box.top - drag.gripY;
  const far = slots.map((s) => Math.hypot(s.x - x, s.y - y));
  const to = drag.to = far.indexOf(Math.min(...far));
  cards.forEach((c, i) => {
    const slot = slots[i > from && i <= to ? i - 1 : i < from && i >= to ? i + 1 : i];
    c.style.translate = i === from ? `${x - slots[i].x}px ${y - slots[i].y}px` : `${slot.x - slots[i].x}px ${slot.y - slots[i].y}px`;
  });
  requestAnimationFrame(follow);
}

function putDown(keep) {
  clearTimeout(hold);
  held = null;
  if (!drag) return;
  const { card, cards, from, to } = drag;
  drag = null;
  card.classList.remove('lifted');
  for (const c of cards) c.style.translate = '';
  if (!keep || from === to) return;
  cards.splice(to, 0, ...cards.splice(from, 1));
  card.parentElement.append(...cards);
  store.move(activities.find((a) => a.id === card.dataset.id), to);
}

document.addEventListener('pointerdown', (e) => {
  const card = e.target.closest('.card');
  if (!card || drag || !e.isPrimary || e.button || activities.length < 2) return;
  if (arranging && e.pointerType === 'mouse') return pickUp(card, e.clientX, e.clientY, e.pointerId);
  held = { x: e.clientX, y: e.clientY };
  hold = setTimeout(() => {
    document.activeElement?.blur();
    navigator.vibrate?.(15);
    arrange(true);
    pickUp(card, held.x, held.y, e.pointerId);
  }, arranging ? 150 : 450); // once they jiggle, a short hold picks up another and a quick swipe scrolls
});
document.addEventListener('pointermove', (e) => {
  if (drag?.pointer === e.pointerId) { drag.x = e.clientX; drag.y = e.clientY; }
  else if (held && Math.hypot(e.clientX - held.x, e.clientY - held.y) > 10) putDown(false); // that's a scroll, not a hold
});
document.addEventListener('pointerup', (e) => { if (!drag || drag.pointer === e.pointerId) putDown(true); });
document.addEventListener('pointercancel', (e) => { if (!drag || drag.pointer === e.pointerId) putDown(false); });
document.addEventListener('touchmove', (e) => { if (drag && e.cancelable) e.preventDefault(); }, { passive: false }); // no scrolling mid-drag
document.addEventListener('contextmenu', (e) => { if (held || drag) e.preventDefault(); }); // no long-press menu
document.addEventListener('click', (e) => { // while the cards jiggle, taps on them do nothing
  if (arranging && e.target.closest('.card')) { e.preventDefault(); e.stopPropagation(); }
}, true);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && renaming) { renaming = null; e.target.blur(); }
  if (!arranging) return;
  if (e.key === 'Escape') { putDown(false); arrange(false); }
  const by = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key], card = e.target.closest('.card');
  if (!by || !card || drag) return;
  e.preventDefault();
  const from = activities.findIndex((a) => a.id === card.dataset.id), to = from + by;
  if (activities[to]) store.move(activities[from], to);
});

function sendNote() {
  clearTimeout(noteTimer);
  const note = unsentNote;
  unsentNote = null;
  const activity = note && activities.find((a) => a.id === note.id);
  if (activity) store.edit(activity, { note: note.text });
}

const actions = {
  edit: () => { saveOpenEdit(); editing = { quote: '', name: '', ...me }; render(); $('quote').focus(); $('quote').setSelectionRange(999, 999); },
  skip: () => { store.editMe({ name: me.name, quote: '' }); editing = null; render(); },
  keep: () => { editing = null; render(); },
  rename: () => { renaming = route().activity.id; render(); $('rename').focus(); $('rename').select(); },
  arrange: () => { arrange(true); cardsOnScreen()[0].querySelector('.name').focus({ preventScroll: true }); },
  arranged: () => arrange(false),
  today: (el) => toggle(activities.find((a) => a.id === el.dataset.id), dayIndex(new Date())),
  day: (el) => toggle(route().activity, Number(el.dataset.day)),
  target: (el) => { const a = route().activity; store.edit(a, { target: Math.min(7, Math.max(1, a.target + Number(el.dataset.by))) }); },
  idea: (el) => add(el.dataset.name),
  copy: async () => {
    const a = route().activity, id = a.share_id || crypto.randomUUID();
    if (!a.share_id) store.edit(a, { share_id: id });
    try {
      await navigator.clipboard.writeText(`${location.origin}${location.pathname}?s=${id}`);
      copied = true;
    } catch { problem('Your browser blocked copying. Allow it for this site and try again.'); }
    render();
  },
  unshare: () => { copied = false; store.edit(route().activity, { share_id: null }); },
  again: () => { sentTo = ''; render(); },
  leave: async () => {
    await store.settled();
    signOut();
    signedOut();
  },
  delete: async () => {
    if (!askDelete) { askDelete = true; return render(); }
    askDelete = false;
    if (await store.remove(route().activity)) location.hash = 'today';
  }
};

function problem(text) { $('notice').textContent = text; $('notice').hidden = !text; }

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-do]');
  pressing = false;
  sendNote();
  if (el && !el.disabled) { if (el.dataset.do !== 'delete') askDelete = false; actions[el.dataset.do](el); }
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.id === 'me') {
    const tidy = (text) => text.trim().replace(/\s+/g, ' '), change = { quote: tidy(editing.quote), name: tidy(editing.name) };
    const first = me.fresh;
    editing = null;
    document.activeElement?.blur();
    store.editMe(change);
    if (first) { render(); intro(); }
  } else if (e.target.id === 'new-title') $('rename').blur(); // leaving the box saves it
  else if (e.target.id === 'add') add($('new-name').value); else signIn();
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'new-name') draft = e.target.value;
  if (e.target.id === 'quote') editing.quote = e.target.value;
  if (e.target.id === 'my-name') editing.name = e.target.value;
  if (e.target.id === 'email') email = e.target.value;
  if (e.target.id === 'note') {
    unsentNote = { id: route().activity.id, text: e.target.value };
    clearTimeout(noteTimer);
    noteTimer = setTimeout(sendNote, 700);
  }
});
document.addEventListener('change', (e) => { if (e.target.id === 'show-note') store.edit(route().activity, { share_note: e.target.checked }); });
document.addEventListener('focusout', (e) => {
  // Wait a moment, so a tap on a button lands before the screen is redrawn.
  const id = e.target.id === 'rename' && renaming, name = e.target.value?.trim();
  if (e.target.id === 'rename') { renaming = null; missed = true; }
  setTimeout(() => {
    sendNote();
    const activity = id && name && activities?.find((a) => a.id === id);
    if (activity && activity.name !== name) store.edit(activity, { name });
    if (missed) render();
  }, 100);
});
document.addEventListener('pointerdown', () => { clearTimeout(lifted); pressing = true; });
for (const end of ['pointerup', 'pointercancel']) {
  document.addEventListener(end, () => { lifted = setTimeout(() => { pressing = false; if (missed) render(); }, 100); });
}
addEventListener('hashchange', () => { sendNote(); saveOpenEdit(); putDown(false); editing = null; arranging = copied = askDelete = false; document.activeElement?.blur(); render(); scrollTo(0, 0); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { leftAt = Date.now(); return sendNote(); }
  if (Date.now() - leftAt > 30 * 60000 && !visiting && !editing) intro(); // back after a while counts as opening it
  render(); // a new day may have started
  store?.refresh(); // and you may have ticked something on your other device
});

async function signIn() {
  if (adding) return;
  adding = true;
  render();
  try { await emailLink(email.trim()); sentTo = email.trim(); problem(''); } catch (e) {
    problem(e.status === 429 ? 'Too many sign-in emails for now. Try again in an hour.' : 'The email wasn’t sent. Check the address and your connection, then try again.');
  }
  adding = false;
  render();
}

function signedOut() {
  putDown(false);
  activities = store = me = editing = null;
  forgetTodos();
  clearTimeout(introTimer);
  $('intro').hidden = $('reward').hidden = true;
  introSeen = false;
  arranging = false;
  sentTo = '';
  history.replaceState(null, '', location.pathname);
  render();
}

startTodos(celebrate, () => hello('here are your to-dos'));
$('intro').addEventListener('click', endIntro);
$('reward').addEventListener('click', endReward);

function start() {
  me = rememberedMe();
  intro();
  store = openStore({ onData: (list, mine, lists) => { activities = list; me = mine; setTodos(lists, store); if (!introSeen || (!$('intro').hidden && !$('intro').matches('.leaving'))) intro(); introSeen = true; render(); }, onProblem: problem, onSignedOut: signedOut });
  store.refresh().then(() => { if (signedIn() && !activities) $('screen').innerHTML = ''; });
}

// Someone opened a share link: show that one week, with nothing to sign in to.
async function visit(id) {
  let words = 'This link is no longer shared.';
  try {
    const a = await sharedWeek(id);
    if (a) { $('screen').innerHTML = `<div class="share c${a.color}">${poster(a, new Date(), a.note)}</div>`; return; }
  } catch (e) { if (e.status !== 400) words = 'This week couldn’t be loaded. Check your connection and try again.'; }
  $('screen').innerHTML = `<p class="loading">${words}</p>`;
}

if (visiting) visit(visiting);
else {
  problem(finishSignIn());
  if (signedIn()) start(); else render();
}
