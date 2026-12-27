#!/usr/bin/env node
/**
 * Syncs real GitHub commit & contribution velocity into data/github-stats.json.
 * - Counts both public and private commit contributions.
 * - Includes real repository names in topRepos (private repos are marked isPrivate and not linked).
 * - Does not include a recent commit message log.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outPath = resolve(root, "data/github-stats.json");

function getToken() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN.trim();
  try {
    return execFileSync("gh", ["auth", "token"], { encoding: "utf8" }).trim();
  } catch {
    throw new Error("No GITHUB_TOKEN found and `gh auth token` failed. Run `gh auth login` or set GITHUB_TOKEN.");
  }
}

const token = getToken();

async function ghGraphQL(query, variables = {}, attempt = 1) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "kayayalc-in-sync",
    },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) {
    if ([502, 503, 504].includes(res.status) && attempt < 3) {
      await new Promise(r => setTimeout(r, 800 * attempt));
      return ghGraphQL(query, variables, attempt + 1);
    }
    const text = await res.text().catch(() => "");
    throw new Error(`GitHub GraphQL ${res.status}: ${text.slice(0, 240)}`);
  }
  const data = await res.json();
  if (data.errors?.length) {
    throw new Error(`GraphQL errors: ${JSON.stringify(data.errors)}`);
  }
  return data.data;
}

function isoDate(d) {
  return d.toISOString().slice(0, 10);
}

function addDays(date, days) {
  const copy = new Date(date.getTime());
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

function formatShortDate(yyyyMmDd) {
  const [, m, d] = yyyyMmDd.split("-");
  return `${m}/${d}`;
}

async function main() {
  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  const recentTo = new Date(todayUtc.getTime() + 86399000);
  const recentFrom = addDays(todayUtc, -90);
  const priorTo = new Date(addDays(todayUtc, -91).getTime() + 86399000);
  const priorFrom = addDays(todayUtc, -181);
  const yearFrom = addDays(todayUtc, -364);

  const recentRes = await ghGraphQL(
    `query ($from: DateTime!, $to: DateTime!) {
      viewer {
        login
        contributionsCollection(from: $from, to: $to) {
          totalCommitContributions
          commitContributionsByRepository(maxRepositories: 35) {
            repository { name nameWithOwner isPrivate url }
            contributions { totalCount }
          }
          contributionCalendar {
            totalContributions
            weeks {
              firstDay
              contributionDays { date contributionCount weekday }
            }
          }
        }
      }
    }`,
    { from: recentFrom.toISOString(), to: recentTo.toISOString() }
  );

  const yearRes = await ghGraphQL(
    `query ($from: DateTime!, $to: DateTime!) {
      viewer {
        contributionsCollection(from: $from, to: $to) {
          totalCommitContributions
          contributionCalendar {
            totalContributions
            weeks {
              firstDay
              contributionDays { date contributionCount weekday }
            }
          }
        }
      }
    }`,
    { from: yearFrom.toISOString(), to: recentTo.toISOString() }
  );

  const priorRes = await ghGraphQL(
    `query ($from: DateTime!, $to: DateTime!) {
      viewer {
        contributionsCollection(from: $from, to: $to) {
          totalCommitContributions
        }
      }
    }`,
    { from: priorFrom.toISOString(), to: priorTo.toISOString() }
  );

  const login = recentRes.viewer.login;
  const recent91 = recentRes.viewer.contributionsCollection;
  const yearCol = yearRes.viewer.contributionsCollection;
  const priorCommits91d = priorRes.viewer.contributionsCollection.totalCommitContributions;

  const yearDaysMap = new Map();
  for (const w of yearCol.contributionCalendar.weeks) {
    for (const d of w.contributionDays) {
      yearDaysMap.set(d.date, { date: d.date, count: d.contributionCount, weekday: d.weekday });
    }
  }

  const recentDays = [];
  for (let i = 90; i >= 0; i--) {
    const dt = isoDate(addDays(todayUtc, -i));
    recentDays.push(yearDaysMap.get(dt) || { date: dt, count: 0, weekday: addDays(todayUtc, -i).getUTCDay() });
  }
  const priorDays = [];
  for (let i = 181; i >= 91; i--) {
    const dt = isoDate(addDays(todayUtc, -i));
    priorDays.push(yearDaysMap.get(dt) || { date: dt, count: 0, weekday: addDays(todayUtc, -i).getUTCDay() });
  }

  const heatmapWeeks = recent91.contributionCalendar.weeks.slice(-13).map(w => ({
    firstDay: w.firstDay,
    days: w.contributionDays.map(d => ({
      date: d.date,
      count: d.contributionCount,
      weekday: d.weekday,
    })),
  }));

  const allWeeks = yearCol.contributionCalendar.weeks.map(w => ({
    weekStart: w.firstDay,
    label: formatShortDate(w.firstDay),
    total: w.contributionDays.reduce((sum, d) => sum + d.contributionCount, 0),
    daysCount: w.contributionDays.length,
  }));
  const weeks26Raw = allWeeks.slice(-26);
  const weeklyOutput = weeks26Raw.map((w, idx) => {
    const prev = idx > 0 ? weeks26Raw[idx - 1].total : null;
    const slice = weeks26Raw.slice(Math.max(0, idx - 3), idx + 1);
    const rolling4w = Math.round(slice.reduce((s, item) => s + item.total, 0) / slice.length);
    const isCurrentWeek = idx === weeks26Raw.length - 1 && w.daysCount < 7;
    const projected = isCurrentWeek && w.daysCount > 0 ? Math.round((w.total / w.daysCount) * 7) : null;
    const compareValue = isCurrentWeek && projected !== null ? projected : w.total;
    const wowPct = prev && prev > 0 ? Math.round(((compareValue - prev) / prev) * 100) : 0;
    return {
      weekStart: w.weekStart,
      label: w.label,
      total: w.total,
      rolling4w,
      wowPct,
      isCurrentWeek,
      projected,
    };
  });

  const completeRecent = recentDays.slice(0, -1);
  const last7Total = completeRecent.slice(-7).reduce((s, d) => s + d.count, 0);
  const prev7Total = completeRecent.slice(-14, -7).reduce((s, d) => s + d.count, 0);
  const pacePerDay = Number((last7Total / 7).toFixed(1));
  const prevPacePerDay = Number((prev7Total / 7).toFixed(1));
  const vsLastWeekPct = prev7Total > 0 ? Math.round(((last7Total - prev7Total) / prev7Total) * 100) : 0;

  const completeWeeks = weeklyOutput.filter(w => !w.isCurrentWeek);
  const last4Weeks = completeWeeks.slice(-4);
  const momentumPerWeek = Math.round(last4Weeks.reduce((s, w) => s + w.total, 0) / Math.max(1, last4Weeks.length));

  const shipDays30 = completeRecent.slice(-30).filter(d => d.count > 0).length;
  const bestWeek = weeklyOutput.reduce((best, w) => (w.total > best.total ? w : best), weeklyOutput[0]);
  const bestDay = recentDays.reduce((best, d) => (d.count > best.count ? d : best), recentDays[0]);

  const sortedYearDates = [...yearDaysMap.values()].sort((a, b) => a.date.localeCompare(b.date));
  let streakDays = 0;
  let cursor = sortedYearDates.length - 1;
  if (cursor >= 0 && sortedYearDates[cursor].count === 0) cursor -= 1;
  while (cursor >= 0 && sortedYearDates[cursor].count > 0) {
    streakDays += 1;
    cursor -= 1;
  }

  let curCum = 0;
  let priCum = 0;
  const paceVsPrior = recentDays.map((d, i) => {
    curCum += d.count;
    priCum += priorDays[i]?.count ?? 0;
    return {
      day: i + 1,
      date: d.date,
      label: formatShortDate(d.date),
      current: curCum,
      prior: priCum,
    };
  });

  const recent91Total = curCum;
  const prior91Total = priCum;
  const vsPrior91dPct = prior91Total > 0 ? Math.round(((recent91Total - prior91Total) / prior91Total) * 100) : 0;

  // Show real repository names (public repos link to GitHub; private repos are marked isPrivate with url: null)
  const topRepos = recent91.commitContributionsByRepository
    .map(item => ({
      name: item.repository.nameWithOwner,
      shortName: item.repository.name,
      url: item.repository.isPrivate ? null : item.repository.url,
      isPrivate: Boolean(item.repository.isPrivate),
      commits: item.contributions.totalCount,
    }))
    .sort((a, b) => b.commits - a.commits);

  const output = {
    generatedAt: now.toISOString(),
    username: login,
    profileUrl: `https://github.com/${login}`,
    window: {
      recentFrom: isoDate(recentFrom),
      recentTo: isoDate(todayUtc),
      priorFrom: isoDate(priorFrom),
      priorTo: isoDate(addDays(todayUtc, -91)),
    },
    summary: {
      commits91d: recent91.totalCommitContributions,
      priorCommits91d,
      contributions91d: recent91Total,
      priorContributions91d: prior91Total,
      contributions365d: yearCol.contributionCalendar.totalContributions,
      commits365d: yearCol.totalCommitContributions,
      pacePerDay,
      prevPacePerDay,
      vsLastWeekPct,
      momentumPerWeek,
      shipDays30,
      bestWeek: {
        total: bestWeek.total,
        label: bestWeek.label,
        weekStart: bestWeek.weekStart,
      },
      bestDay: {
        count: bestDay.count,
        date: bestDay.date,
        label: formatShortDate(bestDay.date),
      },
      streakDays,
      vsPrior91dPct,
      aheadOfPrior91d: recent91Total - prior91Total,
      activeRepoCount91d: topRepos.length,
    },
    heatmapWeeks,
    weeklyOutput,
    paceVsPrior,
    topRepos: topRepos.slice(0, 10),
  };

  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(output, null, 2) + "\n", "utf8");
  console.log(
    `Synced GitHub stats for ${login}: ${output.summary.commits91d} commits / ${output.summary.contributions91d} contributions (91d), ${output.summary.streakDays}d streak, ${output.topRepos.length} top repos -> ${outPath}`
  );
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
