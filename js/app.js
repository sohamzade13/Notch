// The screens: Today, one activity, Share my week, and signing in.
import { DAYS, addDays, dayIndex, days, has, key, mondayOf, summary } from './logic.js';
import { emailLink, finishSignIn, githubLink, openStore, sharedWeek, signOut, signedIn } from './store.js';

const $ = (id) => document.getElementById(id);
const esc = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const icon = (path) => `<svg viewBox="0 0 22 22" aria-hidden="true"><path d="${path}"/></svg>`;
const TICK = icon('M5 12l4 4 8-10'), NEXT = icon('M8 4l7 7-7 7'), BACK = icon('M14 4l-7 7 7 7');

const visiting = new URLSearchParams(location.search).get('s');
let activities = null, store = null;
let draft = '', email = '', sentTo = '', copied = false, askDelete = false;
let noteTimer = 0, lifted = 0, unsentNote = null, missed = false, pressing = false, adding = false;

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

function todayScreen(now) {
  const cards = activities.map((a) => {
    const s = summary(a, now), part = (n) => `${(n / 7) * 100}%`;
    return `<section class="card c${a.color}">
      <a class="name" id="open-${a.id}" href="#activity-${a.id}"><h2>${esc(a.name)}</h2><span>Details ${NEXT}</span></a>
      <div><p class="big">${days(s.done)} done</p><p class="message">${s.message}</p></div>
      <div class="meter" role="img" aria-label="${days(s.done)} done, target ${s.target}">
        <i class="goal" style="width:${part(s.target)}"></i><i class="extra" style="width:${part(s.done)}"></i><i class="fill" style="width:${part(Math.min(s.done, s.target))}"></i>
      </div>
      ${dayRow(s)}
      <button id="did-${a.id}" class="main ${s.doneToday ? 'undo' : ''}" data-do="today" data-id="${a.id}">${s.doneToday ? 'Done today. Undo?' : 'I did it today'}</button>
    </section>`;
  }).join('');
  const first = `<section class="empty"><h2>What do you want to do more often?</h2>
    <p>Add one thing below, or start with one of these.</p>
    <div class="ideas">${['Slept 8 hours', 'Worked out', 'Read a book'].map((t) => `<button data-do="idea" data-name="${t}">${t}</button>`).join('')}</div></section>`;
  return `<div class="home">${activities.length ? `<div class="cards">${cards}</div>` : first}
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
  if (!signedIn()) {
    $('title').textContent = 'Notch';
    $('back').innerHTML = '';
    $('screen').innerHTML = signInScreen();
    return;
  }
  if (!activities) return;
  const active = document.activeElement;
  // Never redraw under someone who is typing or mid-tap. Catch up when they finish.
  if (pressing || (active?.matches('#note, #new-name') && $('screen').contains(active))) { missed = true; return; }
  missed = false;
  const now = new Date(), { screen, activity } = route(), focused = active?.id;
  $('title').textContent = screen === 'today' ? 'Notch' : screen === 'share' ? 'Share my week' : activity.name;
  const back = screen === 'share' ? `#activity-${activity.id}` : '#today';
  $('back').innerHTML = screen === 'today' ? '' : `<a href="${back}" aria-label="Back">${BACK}</a>`;
  $('screen').innerHTML = screen === 'today' ? todayScreen(now) : screen === 'share' ? shareScreen(activity, now) : activityScreen(activity, now);
  if (focused) $(focused)?.focus({ preventScroll: true });
}

function toggle(activity, day) {
  const monday = mondayOf(new Date());
  store.tick(activity, addDays(monday, day), !has(activity.weeks[key(monday)] || 0, day));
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

function sendNote() {
  clearTimeout(noteTimer);
  const note = unsentNote;
  unsentNote = null;
  const activity = note && activities.find((a) => a.id === note.id);
  if (activity) store.edit(activity, { note: note.text });
}

const actions = {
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
  if (e.target.id === 'add') add($('new-name').value); else signIn();
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'new-name') draft = e.target.value;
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
  setTimeout(() => { sendNote(); if (missed) render(); }, 100);
});
document.addEventListener('pointerdown', () => { clearTimeout(lifted); pressing = true; });
for (const end of ['pointerup', 'pointercancel']) {
  document.addEventListener(end, () => { lifted = setTimeout(() => { pressing = false; if (missed) render(); }, 100); });
}
addEventListener('hashchange', () => { sendNote(); copied = askDelete = false; document.activeElement?.blur(); render(); scrollTo(0, 0); });
document.addEventListener('visibilitychange', () => { if (document.hidden) return sendNote();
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
  activities = store = null;
  sentTo = '';
  history.replaceState(null, '', location.pathname);
  render();
}

function start() {
  store = openStore({ onData: (list) => { activities = list; render(); }, onProblem: problem, onSignedOut: signedOut });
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
