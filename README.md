# Notch

Streak tracker app to help me learn how to use AI for building stuff.

Pick something you want to do more often, set how many days a week, and tap once on the days you did it.

## Where everything is

| What | Where |
|---|---|
| The code | This repository |
| The app you open | GitHub Pages, a GitHub feature that turns this code into a web address |
| Your activities, ticks and notes | Supabase, a database. They are never in this repository |

## What each file does

| File | What it does |
|---|---|
| `index.html` | The page your browser opens first |
| `style.css` | Colours, sizes and spacing |
| `js/app.js` | The screens, and what happens when you tap something |
| `js/logic.js` | The counting: weeks, targets and averages |
| `js/store.js` | Signing in, and saving to the database |
| `js/config.js` | The database's address and its public key |
| `database.sql` | Creates the tables, and the rules that keep each person's data private |
| `tests/` | Checks that the counting is right. Run them with `node --test tests/logic.test.mjs` |

## What is public

Anyone can read this code. The key in `js/config.js` is meant to be public. The rules in `database.sql` let each signed-in person reach only their own rows. A share link shows one activity's current week, and you can turn it off.
