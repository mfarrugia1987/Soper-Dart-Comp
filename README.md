# Soper Dart Comp

A free, open-source, mobile-friendly **Around the World** family darts championship web application built with pure HTML, CSS, and JavaScript. Designed to work directly with **GitHub Pages** with zero paid APIs, zero hosting fees, and no build step required.

> **Status:** Stage 1 complete — temporary browser local storage is used until Firebase is connected in Stage 2. Not published to GitHub Pages yet.

## Game Rules (Around the World)

- Players throw **3 darts** at each number from **1 through 20**.
- Scoring per dart:
  - **Miss** = 0 points
  - **Single** = 1 point
  - **Double** = 2 points
  - **Triple** = 3 points
- Max score per number: **9 points**
- Max game score: **180 points**
- Supports **1 to 10 players** per game with custom playing order and duplicate prevention.
- **5 Rounds** (each player completes 4 numbers before the next player throws, then play returns to Player 1 for the next round):
  - Round 1: Numbers 1–4
  - Round 2: Numbers 5–8
  - Round 3: Numbers 9–12
  - Round 4: Numbers 13–16
  - Round 5: Numbers 17–20

## Features Included

- **Home:** Championship emblem, quick navigation, unfinished game resume card, real stats summary, and rules guide.
- **Play Game:** Player selection (1–10), playing order controls & shuffle, Live Scoring with **Individual Darts** (Miss / Single / Double / Triple) and **Quick Score (0–9)** modes, **Undo**, **Edit Previous Scores**, **Current Standings**, **Save & Pause**, **Resume**, and **Cancel Game**.
- **Players:** Create, edit, search, and delete player profiles with duplicate name prevention and real stats.
- **Leaderboard:** Real standings and championship records (High Score, Most Wins, Most 9-Pt Targets, Most Games) calculated strictly from completed games.
- **Game History:** Completed match cards, expandable Round 1–5 & target-by-target scorecards, delete game, and free JSON backup export/import.

## Preview & Test Locally

You only need Python 3 (or any static web server) to preview the app locally:

```bash
npm run serve
```

Then open `http://localhost:8080` in your browser (or use your browser's mobile preview mode at ~390px wide).

To run the automated game-rules tests (uses Node.js 22 built-in test runner, no packages to install):

```bash
npm test
```

## Project Structure

- `index.html` — Main mobile-first app shell
- `manifest.json` — Progressive Web App manifest for phone Home Screen support
- `assets/` — Custom championship emblem and app icons
- `css/styles.css` — Dark background, emerald green highlights, gold trophy styling
- `js/rules.js` — Pure Around the World game rules, turn rotation, scoring, undo, and stats
- `js/storage.js` — Local storage adapter (isolated so Firebase can be plugged in cleanly later)
- `js/ui.js` — Icons, formatting helpers, and toast notifications
- `js/app.js` — Screen rendering and user interaction controller
- `tests/rules.test.js` — Automated unit tests for game rules
- `.nojekyll` — Tells GitHub Pages to serve all static files as-is

## Publishing to GitHub Pages (Later, When You're Ready)

Nothing has been published yet. When you are ready to share the app with your family for free:

1. Open your repository on GitHub: **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
3. Select branch **main** and folder **/ (root)**, then click **Save**.
4. Your free public URL will appear at `https://mfarrugia1987.github.io/Soper-Dart-Comp/`.
