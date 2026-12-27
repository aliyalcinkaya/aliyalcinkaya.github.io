# Content Syndication Workflow (`kayayalc.in` / `aliyalcinkaya.com`)

Everything you publish across Vendo Data, Growth Analytics Marketing, X/Twitter, and ad-hoc notes can be syndicated straight into the **Feed** table in one command.

## 1. Sync published blog posts & GitHub velocity
Whenever you publish a new article on `growthanalyticsmarketing.com` or `vendodata.com` (or want fresh GitHub shipping velocity numbers):

```bash
cd /Users/ayk/Dev/aliyalcinkaya
npm run sync
```

This runs:
1. `scripts/sync-sites-content.mjs` — imports canonical summary cards from `gam-website` (`origin/main`), `vendo-website-v2` (`origin/main`), and any RSS feeds in `data/feeds.json` (never creates duplicate full-text SEO copies; every card links to its canonical original).
2. `scripts/build-bookmarks.mjs` — compiles all Markdown files in `content/bookmarks/` into `data/bookmarks.json`.
3. `scripts/sync-github-stats.mjs` — refreshes `data/github-stats.json`.

## 2. Post a link, bookmark, or note directly
```bash
npm run post -- https://example.com \
  --title "Title of what you liked" \
  --source shared \
  --tags "ai,data" \
  --note "One-line reason this is worth keeping."
```

## 3. Import X / Twitter bookmarks
```bash
npm run import:twitter -- ./path/to/twitter-bookmarks.json
```

## 4. Upload a new interactive experiment
1. Put a self-contained web demo inside `experiments/<slug>/index.html`.
2. Add an entry in `data/experiments.json` with `demoPath: "experiments/<slug>/index.html"`.
