// Saving and signing in: the only file that talks to the database (Supabase).
import { DATABASE_URL, PUBLISHABLE_KEY } from './config.js';
import { addDays, dateOf, dayIndex, key, mondayOf } from './logic.js';

const SESSION = 'notch-session'; // your sign-in, remembered by this browser
const ME = 'notch-me'; // your name and quote, kept here too so the quote shows the moment you open Notch
const session = () => JSON.parse(localStorage.getItem(SESSION) || 'null');
const remember = (s) => localStorage.setItem(SESSION, JSON.stringify({
  access: s.access_token, refresh: s.refresh_token, ends: Date.now() + s.expires_in * 1000
}));

const forget = () => { localStorage.removeItem(SESSION); localStorage.removeItem(ME); };

export const rememberedMe = () => JSON.parse(localStorage.getItem(ME) || 'null');

// Your sign-in says who you are. GitHub also passes on your name.
function whoAmI() {
  try {
    const part = session().access.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const about = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), (c) => c.charCodeAt(0))));
    const name = about.user_metadata?.full_name || about.user_metadata?.name || '';
    return { id: about.sub, name: name.trim().split(/\s+/)[0].slice(0, 30) };
  } catch { return { name: '' }; }
}

async function send(method, path, { body, token, prefer } = {}) {
  const headers = { apikey: PUBLISHABLE_KEY, 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (prefer) headers.Prefer = prefer;
  const answer = await fetch(DATABASE_URL + path, {
    method, headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(20000)
  });
  const text = await answer.text();
  if (!answer.ok) throw Object.assign(new Error(text), { status: answer.status });
  return text ? JSON.parse(text) : null;
}

// ---- Signing in ----

export const signedIn = () => Boolean(session());

const back = () => encodeURIComponent(location.origin + location.pathname);

export const githubLink = () => `${DATABASE_URL}/auth/v1/authorize?provider=github&redirect_to=${back()}`;

export function emailLink(email) {
  return send('POST', `/auth/v1/otp?redirect_to=${back()}`, { body: { email, create_user: true } });
}

// GitHub and the link in the email both bring you back here with your sign-in after the #.
export function finishSignIn() {
  const got = new URLSearchParams(location.hash.slice(1) || location.search);
  if (!got.has('access_token') && !got.has('error')) return '';
  history.replaceState(null, '', location.pathname);
  if (got.get('error_code') === 'otp_expired') return 'That sign-in link has expired or was already used. Ask for a new one.';
  if (got.has('error')) return 'Signing in didn’t work. Try again.';
  remember({ access_token: got.get('access_token'), refresh_token: got.get('refresh_token'), expires_in: Number(got.get('expires_in')) });
  return '';
}

export function signOut() {
  const s = session();
  forget();
  if (s) send('POST', '/auth/v1/logout?scope=local', { token: s.access }).catch(() => {});
}

// A sign-in lasts an hour, then the browser swaps it for a new one. One tab at a time.
async function token() {
  const fresh = (s) => s && s.ends - Date.now() > 60000;
  if (fresh(session())) return session().access;
  return navigator.locks.request(SESSION, async () => {
    const s = session();
    if (fresh(s)) return s.access;
    if (!s) throw Object.assign(new Error('signed out'), { status: 401 });
    try {
      remember(await send('POST', '/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: s.refresh } }));
    } catch (e) {
      if (e.status >= 400 && e.status < 500 && e.status !== 429) { forget(); e.status = 401; }
      throw e;
    }
    return session().access;
  });
}

// ---- What anyone with a share link can see ----

export async function sharedWeek(id) {
  const monday = mondayOf(new Date());
  const a = await send('POST', '/rest/v1/rpc/shared_week', { body: { share: id, monday: key(monday) } });
  if (!a) return null;
  return { ...a, since: key(monday), weeks: toWeeks(a.days) };
}

// ['2026-12-28', '2026-12-29'] becomes one number per week, as logic.js wants it.
function toWeeks(days) {
  const weeks = {};
  for (const day of days) {
    const date = dateOf(day), week = key(mondayOf(date));
    weeks[week] = (weeks[week] || 0) | (1 << dayIndex(date));
  }
  return weeks;
}

// ---- Your activities ----

export function openStore({ onData, onProblem, onSignedOut }) {
  let list = [], lists = [], me = null, loading = null, sending = null;
  const queue = new Map(); // changes not saved yet; the same thing twice keeps the last one
  const table = async (method, path, body, prefer) =>
    send(method, `/rest/v1/${path}`, { body, prefer, token: await token() });
  const fail = (e, words) => {
    if (e.status === 401) return onSignedOut();
    onProblem(words);
  };

  async function read() {
    // Only the last eight weeks, however long you've used Notch.
    const from = key(addDays(mondayOf(new Date()), -49));
    const todos = 'lists?select=id,name,color,place,finished_at,note,items(id,name,place,done_at)&finished_at=';
    const [rows, [mine], open, finished] = await Promise.all([
      table('GET', `activities?select=*,ticks(day)&ticks.day=gte.${from}&order=place,created_at`),
      table('GET', 'profiles?select=name,quote'),
      table('GET', `${todos}is.null`),
      table('GET', `${todos}not.is.null&order=finished_at.desc&limit=50`) // only the latest, however many you've finished
    ]);
    const found = rows.map(({ ticks, started, ...a }) => ({ ...a, since: key(mondayOf(dateOf(started))), weeks: toWeeks(ticks.map((t) => t.day)) }));
    return { found, todos: [...open, ...finished], mine: { name: mine?.name || whoAmI().name, quote: mine?.quote || '', fresh: !mine } }; // fresh: hasn't seen the welcome page yet
  }

  function refresh() {
    loading ||= read().then(({ found, todos, mine }) => {
      if (queue.size) return; // you tapped something meanwhile, so the screen is newer
      list = found;
      lists = todos;
      onProblem('');
      setMe(mine);
      show();
    }).catch((e) => fail(e, 'Notch couldn’t load your activities. Check your connection and open it again.'))
      .finally(() => { loading = null; });
    return loading;
  }

  function setMe(mine) {
    me = mine;
    if (signedIn()) localStorage.setItem(ME, JSON.stringify(me));
  }

  const show = () => onData(list, me, lists);

  function save(what, job, quiet) { // quiet: the screen already shows it
    queue.set(what, job);
    if (!quiet) show();
    sending ||= sendAll().finally(() => { sending = null; });
    return sending;
  }

  async function sendAll() { // one at a time, in the order you tapped
    while (queue.size) {
      const [what, job] = queue.entries().next().value;
      try {
        await job();
        if (queue.get(what) === job) queue.delete(what);
        onProblem('');
      } catch (e) {
        queue.clear();
        await loading;
        await refresh(); // show what is really saved
        fail(e, 'Your last change wasn’t saved. Check your connection and try again.');
      }
    }
  }

  const edit = (a, change) => {
    Object.assign(a, change);
    return save(`${Object.keys(change)} ${a.id}`, () => table('PATCH', `activities?id=eq.${a.id}`, change));
  };

  // Moving one thing saves one number: halfway between its new neighbours.
  function settle(all, to, change) {
    const above = all[to - 1]?.place ?? -Infinity, below = all[to + 1]?.place ?? Infinity;
    const place = to === 0 ? below - 1 : to === all.length - 1 ? above + 1 : (above + below) / 2;
    if (place > above && place < below) change(all[to], { place });
    else all.forEach((x, i) => change(x, { place: i })); // no room left between them, so number them afresh
  }

  // To-dos. Every change shows at once and saves behind it, like the ticks.
  const editList = (l, change) => { Object.assign(l, change); save(`${Object.keys(change)} ${l.id}`, () => table('PATCH', `lists?id=eq.${l.id}`, change), true); };
  const editItem = (i, change) => { Object.assign(i, change); save(`${Object.keys(change)} ${i.id}`, () => table('PATCH', `items?id=eq.${i.id}`, change), true); };
  const last = (all) => Math.max(Date.now() / 1000, ...all.map((x) => x.place + 1)); // new things go to the end

  return {
    editList, editItem,
    moveList: (all, to) => settle(all, to, editList),
    moveItem: (all, to) => settle(all, to, editItem),
    addList(name) {
      const used = [0, 0, 0, 0, 0, 0];
      for (const l of lists) if (!l.finished_at) used[l.color]++;
      const l = { id: crypto.randomUUID(), name, color: used.indexOf(Math.min(...used)), place: last(lists), finished_at: null, note: '' };
      lists.push({ ...l, items: [] });
      save(`add ${l.id}`, () => table('POST', 'lists', l), true);
      return l.id;
    },
    addItem(list, name) {
      const i = { id: crypto.randomUUID(), name, place: last(list.items), done_at: null };
      list.items.push(i);
      const row = { id: i.id, list_id: list.id, name, place: i.place };
      save(`add ${i.id}`, () => table('POST', 'items', row), true);
    },
    removeList(l) {
      lists.splice(lists.indexOf(l), 1);
      save(`remove ${l.id}`, () => table('DELETE', `lists?id=eq.${l.id}`), true); // its mini items go with it
    },
    removeItem(list, i) {
      list.items.splice(list.items.indexOf(i), 1);
      save(`remove ${i.id}`, () => table('DELETE', `items?id=eq.${i.id}`), true);
    },
    refresh() { if (!queue.size) return refresh(); },
    settled: () => sending,
    edit,
    tick(a, date, done) {
      const week = key(mondayOf(date)), bit = 1 << dayIndex(date), day = key(date);
      a.weeks[week] = done ? (a.weeks[week] || 0) | bit : (a.weeks[week] || 0) & ~bit;
      save(`${day} ${a.id}`, () => (done
        ? table('POST', 'ticks', { activity_id: a.id, day }, 'resolution=ignore-duplicates')
        : table('DELETE', `ticks?activity_id=eq.${a.id}&day=eq.${day}`)));
    },
    editMe(change) {
      setMe({ ...me, ...change, fresh: false });
      save('me', () => table('POST', 'profiles', { user_id: whoAmI().id, ...change }, 'resolution=merge-duplicates'));
    },
    move(a, to) {
      list = list.filter((x) => x !== a);
      list.splice(to, 0, a);
      settle(list, to, edit);
    },
    async add(name) {
      const used = [0, 0, 0, 0, 0, 0]; // six colours: pick the one you've used least
      for (const a of list) used[a.color]++;
      const id = crypto.randomUUID();
      try {
        await table('POST', 'activities', { id, name, color: used.indexOf(Math.min(...used)), started: key(new Date()) });
        await loading;
        await refresh();
        return id;
      } catch (e) { fail(e, 'That activity wasn’t added. Check your connection and try again.'); return null; }
    },
    async remove(a) {
      try {
        await sending;
        await table('DELETE', `activities?id=eq.${a.id}`); // its ticks go with it
        list = list.filter((x) => x.id !== a.id);
        show();
        return true;
      } catch (e) { fail(e, 'That activity wasn’t deleted. Check your connection and try again.'); return false; }
    }
  };
}
