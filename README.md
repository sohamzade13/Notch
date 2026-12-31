# Notch

Streak tracker app to help me learn how to use AI for building stuff.

Pick something you want to do more often, set how many days a week, and tap once on the days you did it. A second tab, To-dos, holds lists of mini items to tick off.

## Where everything is

| What | Where |
|---|---|
| The code | This repository |
| The app you open | GitHub Pages, a GitHub feature that turns this code into a web address |
| Your activities, ticks, notes and to-dos | Supabase, a database. They are never in this repository |

## What each file does

| File | What it does |
|---|---|
| `index.html` | The page your browser opens first |
| `style.css` | Colours, sizes and spacing |
| `js/app.js` | The screens, and what happens when you tap something |
| `js/todos.js` | The To-dos tab: lists, mini items, and moving them around |
| `js/logic.js` | The counting: weeks, targets and averages |
| `js/store.js` | Signing in, and saving to the database |
| `js/config.js` | The database's address and its public key |
| `database.sql` | Creates the tables, and the rules that keep each person's data private |
| `tests/` | Checks that the counting is right. Run them with `node --test tests/logic.test.mjs` |

## Versions

Each version is a full copy of the code, kept as a branch with that name.

| Version | What it has |
|---|---|
| `version-1` | Streaks, targets, quotes and share links |
| `version-2` | The same, plus the To-dos tab |
| `version-3` | The same, plus your quote and a note on each list in To-dos, and dragging with a mouse |

To go back, put that branch's code on `main`, which is the one the app runs from. Your streaks and to-dos stay in the database either way.

## What is public

Anyone can read this code. The key in `js/config.js` is meant to be public. The rules in `database.sql` let each signed-in person reach only their own rows. A share link shows one activity's current week, and you can turn it off.
