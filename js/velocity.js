function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtNum(n) {
  return Number(n || 0).toLocaleString("en-US");
}

function fmtCompact(n) {
  const num = Number(n || 0);
  if (Math.abs(num) >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
  if (Math.abs(num) >= 10000) return `${(num / 1000).toFixed(1)}K`;
  return fmtNum(num);
}

function monthShort(yyyyMmDd) {
  const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const m = Number((yyyyMmDd || "").slice(5, 7)) - 1;
  return months[m] || "";
}

function computeHeatmapThresholds(weeks) {
  const nonZero = [];
  for (const w of weeks) {
    for (const d of w.days) {
      if (d.count > 0) nonZero.push(d.count);
    }
  }
  if (!nonZero.length) return [1, 2, 4, 8];
  nonZero.sort((a, b) => a - b);
  const q = p => nonZero[Math.min(nonZero.length - 1, Math.floor(p * (nonZero.length - 1)))];
  return [Math.max(1, q(0.25)), Math.max(2, q(0.5)), Math.max(3, q(0.78)), Math.max(4, q(0.92))];
}

function heatLevel(count, t) {
  if (count <= 0) return 0;
  if (count <= t[0]) return 1;
  if (count <= t[1]) return 2;
  if (count <= t[2]) return 3;
  return 4;
}

function renderWeeklyOutputSvg(weeklyOutput) {
  const W = 560;
  const H = 184;
  const padL = 40;
  const padR = 10;
  const padT = 12;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxVal = Math.max(
    10,
    ...weeklyOutput.map(w => Math.max(w.total, w.rolling4w || 0, w.projected || 0))
  );
  const step = Math.pow(10, Math.floor(Math.log10(maxVal))) / 2;
  const yMax = Math.ceil(maxVal / step) * step;

  const n = weeklyOutput.length;
  const slotW = plotW / n;
  const barW = Math.max(6, slotW - 5);
  const yFor = v => padT + plotH - (v / yMax) * plotH;

  const gridLines = [0, 0.25, 0.5, 0.75, 1]
    .map(f => {
      const val = Math.round(yMax * f);
      const y = yFor(val);
      return `
        <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--chart-grid)" stroke-dasharray="${f === 0 ? "" : "2 3"}" />
        <text x="${padL - 7}" y="${y + 3}" text-anchor="end" fill="var(--ink-dim)" font-family="var(--font-mono)" font-size="9.5">${fmtCompact(val)}</text>
      `;
    })
    .join("");

  const bars = weeklyOutput
    .map((w, i) => {
      const x = padL + i * slotW + (slotW - barW) / 2;
      const y = yFor(w.total);
      const h = Math.max(1, padT + plotH - y);
      const tip = `${w.weekStart} · ${fmtNum(w.total)} activity · 4wk avg ${fmtNum(w.rolling4w)}${w.projected ? ` · proj ${fmtNum(w.projected)}` : ""}`;
      let projRect = "";
      if (w.isCurrentWeek && w.projected && w.projected > w.total) {
        const py = yFor(w.projected);
        const ph = Math.max(0, y - py);
        projRect = `<rect x="${x}" y="${py}" width="${barW}" height="${ph}" rx="2" fill="url(#proj-hatch)" stroke="var(--bar-proj)" stroke-width="0.9" data-tip="${esc(tip)}" />`;
      }
      return `
        ${projRect}
        <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="2" fill="var(--bar-base)" opacity="${w.isCurrentWeek ? "0.7" : "0.85"}" data-tip="${esc(tip)}" />
      `;
    })
    .join("");

  const avgPoints = weeklyOutput
    .map((w, i) => {
      const cx = padL + i * slotW + slotW / 2;
      const cy = yFor(w.rolling4w);
      return `${cx.toFixed(1)},${cy.toFixed(1)}`;
    })
    .join(" ");

  const xLabels = weeklyOutput
    .map((w, i) => {
      if (i % 5 !== 0 && i !== n - 1) return "";
      const cx = padL + i * slotW + slotW / 2;
      return `<text x="${cx}" y="${H - 6}" text-anchor="middle" fill="var(--ink-dim)" font-family="var(--font-mono)" font-size="9.5">${esc(w.label)}</text>`;
    })
    .join("");

  return `
    <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="26-week shipping output bar chart with 4-week rolling average">
      <defs>
        <pattern id="proj-hatch" width="5" height="5" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
          <line x1="0" y1="0" x2="0" y2="5" stroke="var(--bar-proj)" stroke-width="1.5" />
        </pattern>
      </defs>
      ${gridLines}
      ${bars}
      <polyline points="${avgPoints}" fill="none" stroke="var(--accent)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" />
      ${xLabels}
    </svg>
  `;
}

function renderPaceSvg(paceVsPrior) {
  const W = 420;
  const H = 184;
  const padL = 44;
  const padR = 10;
  const padT = 12;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const last = paceVsPrior[paceVsPrior.length - 1] || { current: 10, prior: 10 };
  const maxVal = Math.max(10, last.current, last.prior);
  const step = Math.pow(10, Math.floor(Math.log10(maxVal))) / 2;
  const yMax = Math.ceil(maxVal / step) * step;

  const n = Math.max(2, paceVsPrior.length);
  const xFor = i => padL + (i / (n - 1)) * plotW;
  const yFor = v => padT + plotH - (v / yMax) * plotH;

  const gridLines = [0, 0.33, 0.66, 1]
    .map(f => {
      const val = Math.round(yMax * f);
      const y = yFor(val);
      return `
        <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--chart-grid)" stroke-dasharray="${f === 0 ? "" : "2 3"}" />
        <text x="${padL - 7}" y="${y + 3}" text-anchor="end" fill="var(--ink-dim)" font-family="var(--font-mono)" font-size="9.5">${fmtCompact(val)}</text>
      `;
    })
    .join("");

  const curPts = paceVsPrior.map((p, i) => `${xFor(i).toFixed(1)},${yFor(p.current).toFixed(1)}`).join(" ");
  const priPts = paceVsPrior.map((p, i) => `${xFor(i).toFixed(1)},${yFor(p.prior).toFixed(1)}`).join(" ");
  const areaPts = `${xFor(0).toFixed(1)},${(padT + plotH).toFixed(1)} ${curPts} ${xFor(n - 1).toFixed(1)},${(padT + plotH).toFixed(1)}`;

  const midX = xFor(Math.floor(n / 2));
  const labelIndices = [0, Math.floor(n * 0.33), Math.floor(n * 0.66), n - 1];
  const xLabels = labelIndices
    .map(idx => {
      const p = paceVsPrior[idx];
      if (!p) return "";
      return `<text x="${xFor(idx)}" y="${H - 6}" text-anchor="middle" fill="var(--ink-dim)" font-family="var(--font-mono)" font-size="9.5">${esc(p.label)}</text>`;
    })
    .join("");

  const hitStrips = paceVsPrior
    .filter((_, i) => i % 3 === 0 || i === n - 1)
    .map(p => {
      const i = p.day - 1;
      const x = xFor(i);
      const diff = p.current - p.prior;
      const tip = `Day ${p.day} (${p.date}) · Now: ${fmtNum(p.current)} · Prior 91d: ${fmtNum(p.prior)} (${diff >= 0 ? "+" : ""}${fmtNum(diff)})`;
      return `<rect x="${Math.max(padL, x - 6)}" y="${padT}" width="12" height="${plotH}" fill="transparent" data-tip="${esc(tip)}" />`;
    })
    .join("");

  return `
    <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Cumulative 91-day shipping pace compared to prior 91 days">
      ${gridLines}
      <line x1="${midX}" y1="${padT}" x2="${midX}" y2="${padT + plotH}" stroke="var(--chart-grid)" stroke-dasharray="2 3" />
      <polygon points="${areaPts}" fill="var(--accent)" opacity="0.12" />
      <polyline points="${priPts}" fill="none" stroke="var(--ink-dim)" stroke-width="1.4" stroke-dasharray="3 3" />
      <polyline points="${curPts}" fill="none" stroke="var(--accent)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" />
      ${xLabels}
      ${hitStrips}
    </svg>
  `;
}

export function renderVelocitySection(gh) {
  const commitsBody = document.querySelector("#gh-commits-body");
  const commitsSub = document.querySelector("#gh-commits-sub");
  const streakPill = document.querySelector("#gh-streak-pill");
  const velocityBody = document.querySelector("#velocity-body");
  const velocitySub = document.querySelector("#velocity-sub");
  const wowPill = document.querySelector("#velocity-wow-pill");
  const footerSync = document.querySelector("#footer-sync");

  if (!gh || !gh.summary) {
    commitsBody.innerHTML = `<p class="card-sub">GitHub snapshot not found. Run <code>npm run sync:github</code>.</p>`;
    velocityBody.innerHTML = `<p class="card-sub">No velocity data yet.</p>`;
    return;
  }

  const s = gh.summary;
  commitsSub.textContent = `${fmtNum(s.commits91d)} commits · ${fmtNum(s.contributions91d)} contributions in the last 91 days across ${s.activeRepoCount91d || (gh.topRepos || []).length} repositories`;
  streakPill.textContent = `${s.streakDays}d streak`;
  if (footerSync && gh.generatedAt) {
    footerSync.textContent = `GitHub synced ${gh.generatedAt.slice(0, 10)}`;
  }

  // 13-week heatmap with clean month header spacing
  const heatWeeks = gh.heatmapWeeks || [];
  const thresholds = computeHeatmapThresholds(heatWeeks);
  let lastMonth = "";
  let lastLabelCol = -3;
  const monthCells = heatWeeks
    .map((w, idx) => {
      const m = monthShort(w.firstDay);
      const nextM = heatWeeks[idx + 1] ? monthShort(heatWeeks[idx + 1].firstDay) : m;
      const isTinyLeadingMonth = idx === 0 && nextM !== m;
      const show = m !== lastMonth && !isTinyLeadingMonth && idx - lastLabelCol >= 2 ? m : "";
      if (show) {
        lastMonth = m;
        lastLabelCol = idx;
      } else if (isTinyLeadingMonth) {
        lastMonth = m;
      }
      return `<span>${show}</span>`;
    })
    .join("");

  const heatCols = heatWeeks
    .map(w => {
      const byDay = new Map(w.days.map(d => [d.weekday, d]));
      const cells = [];
      for (let wd = 0; wd < 7; wd++) {
        const d = byDay.get(wd);
        if (!d) {
          cells.push(`<span class="heat-cell" style="opacity:0.25;"></span>`);
        } else {
          const lvl = heatLevel(d.count, thresholds);
          cells.push(
            `<span class="heat-cell" data-level="${lvl}" data-tip="${esc(`${d.date} · ${fmtNum(d.count)} contributions`)}"></span>`
          );
        }
      }
      return `<div class="heatmap-col">${cells.join("")}</div>`;
    })
    .join("");

  // Top repositories with real repo names & proportional activity bars
  const topRepos = (gh.topRepos || []).slice(0, 8);
  const maxRepoCommits = Math.max(1, ...topRepos.map(r => r.commits));
  const topReposHtml = topRepos
    .map(r => {
      const pct = Math.max(4, Math.round((r.commits / maxRepoCommits) * 100));
      const inner = `
        <span class="repo-name-wrap">
          <span class="repo-name">${esc(r.name)}</span>
          ${r.isPrivate ? `<span class="badge" style="font-size:9.5px;padding:0 6px;">private</span>` : `<span class="badge badge-green" style="font-size:9.5px;padding:0 6px;">public</span>`}
        </span>
        <span class="repo-bar-track" aria-hidden="true">
          <span class="repo-bar-fill ${r.isPrivate ? "" : "is-public"}" style="display:block;width:${pct}%;"></span>
        </span>
        <span class="repo-count">${fmtNum(r.commits)}</span>
      `;
      if (r.url && !r.isPrivate) {
        return `<a class="repo-row" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
      }
      return `<div class="repo-row">${inner}</div>`;
    })
    .join("");

  commitsBody.innerHTML = `
    <div class="kpi-strip-3">
      <div class="kpi-tile">
        <div class="kpi-label">Commits · 91 Days</div>
        <div class="kpi-num accent">${fmtNum(s.commits91d)}</div>
        <div class="kpi-foot">${fmtNum(s.priorCommits91d)} in prior 91d</div>
      </div>
      <div class="kpi-tile">
        <div class="kpi-label">Contributions · 91 Days</div>
        <div class="kpi-num green">${fmtNum(s.contributions91d)}</div>
        <div class="kpi-foot">${fmtNum(s.contributions365d)} over last 365 days</div>
      </div>
      <div class="kpi-tile">
        <div class="kpi-label">Commits · 365 Days</div>
        <div class="kpi-num">${fmtNum(s.commits365d)}</div>
        <div class="kpi-foot">Public + private GitHub activity</div>
      </div>
    </div>

    <div class="commits-split">
      <div class="heatmap-panel">
        <div>
          <h3 class="section-kicker">13-Week Activity</h3>
          <div class="heatmap-months"><span></span>${monthCells}</div>
          <div class="heatmap-body">
            <div class="heatmap-days">
              <span></span><span>MON</span><span></span><span>WED</span><span></span><span>FRI</span><span></span>
            </div>
            <div class="heatmap-grid">${heatCols}</div>
          </div>
          <div class="heatmap-legend" style="margin-top:8px;">
            <span>LESS</span>
            <span class="swatch" style="background:var(--heat-0);"></span>
            <span class="swatch" style="background:var(--heat-1);"></span>
            <span class="swatch" style="background:var(--heat-2);"></span>
            <span class="swatch" style="background:var(--heat-3);"></span>
            <span class="swatch" style="background:var(--heat-4);"></span>
            <span>MORE</span>
          </div>
        </div>

        <div class="mini-stat-pair">
          <div class="kpi-tile" style="padding:10px 12px;">
            <div class="kpi-label">Best Day</div>
            <div class="kpi-num" style="font-size:17px;">${fmtNum(s.bestDay.count)}</div>
            <div class="kpi-foot">on ${esc(s.bestDay.label)}</div>
          </div>
          <div class="kpi-tile" style="padding:10px 12px;">
            <div class="kpi-label">Streak</div>
            <div class="kpi-num green" style="font-size:17px;">${s.streakDays}d</div>
            <div class="kpi-foot">consecutive active</div>
          </div>
        </div>
      </div>

      <div>
        <h3 class="section-kicker">Top Repositories (91d Commits)</h3>
        <div class="repos-list">${topReposHtml}</div>
      </div>
    </div>
  `;

  // Shipping Velocity card
  const wowUp = s.vsLastWeekPct >= 0;
  wowPill.textContent = `${wowUp ? "+" : ""}${s.vsLastWeekPct}% WoW`;
  wowPill.className = wowUp ? "badge badge-green" : "badge badge-amber";
  velocitySub.textContent = `${fmtNum(s.contributions91d)} contributions / last 91 days · 26-week cadence (${gh.window.recentFrom} → ${gh.window.recentTo})`;

  const priorUp = s.vsPrior91dPct >= 0;
  const aheadDelta = s.aheadOfPrior91d;

  velocityBody.innerHTML = `
    <div class="kpi-strip-6">
      <div class="kpi-tile">
        <div class="kpi-label">Pace</div>
        <div class="kpi-num accent">${s.pacePerDay}/d</div>
        <div class="kpi-foot">Trailing 7d</div>
      </div>
      <div class="kpi-tile">
        <div class="kpi-label">vs Last Week</div>
        <div class="kpi-num ${wowUp ? "green" : "amber"}">${wowUp ? "+" : ""}${s.vsLastWeekPct}%</div>
        <div class="kpi-foot">Was ${s.prevPacePerDay}/day</div>
      </div>
      <div class="kpi-tile">
        <div class="kpi-label">Momentum</div>
        <div class="kpi-num">${fmtNum(s.momentumPerWeek)}/wk</div>
        <div class="kpi-foot">4-week mean</div>
      </div>
      <div class="kpi-tile">
        <div class="kpi-label">Ship Days</div>
        <div class="kpi-num green">${s.shipDays30}/30</div>
        <div class="kpi-foot">Active days (30d)</div>
      </div>
      <div class="kpi-tile">
        <div class="kpi-label">Best Week</div>
        <div class="kpi-num">${fmtNum(s.bestWeek.total)}</div>
        <div class="kpi-foot">Week of ${esc(s.bestWeek.label)}</div>
      </div>
      <div class="kpi-tile">
        <div class="kpi-label">vs Prior 91d</div>
        <div class="kpi-num ${priorUp ? "green" : "amber"}">${priorUp ? "+" : ""}${s.vsPrior91dPct}%</div>
        <div class="kpi-foot">${fmtCompact(s.contributions91d)} vs ${fmtCompact(s.priorContributions91d)}</div>
      </div>
    </div>

    <div class="charts-two-col">
      <div>
        <div class="chart-head">
          <h3 class="section-kicker" style="margin:0;">Weekly Output (26 Weeks)</h3>
          <span class="chart-legend">
            <span><i class="legend-dot" style="background:var(--bar-base);"></i>Weekly</span>
            <span><i class="legend-dot" style="background:var(--accent);"></i>4wk avg</span>
          </span>
        </div>
        ${renderWeeklyOutputSvg(gh.weeklyOutput || [])}
      </div>

      <div>
        <div class="chart-head">
          <h3 class="section-kicker" style="margin:0;">Pace vs Past Self (91d)</h3>
          <span class="chart-legend">
            <span><i class="legend-dot" style="background:var(--accent);"></i>Now</span>
            <span><i class="legend-dot" style="background:var(--ink-dim);"></i>Prior 91d</span>
          </span>
        </div>
        ${renderPaceSvg(gh.paceVsPrior || [])}
        <div class="pace-callout">
          <span style="color:var(--ink-muted);">${aheadDelta >= 0 ? "Ahead of prior 91 days by" : "Behind prior 91 days by"}</span>
          <strong class="mono" style="color:${aheadDelta >= 0 ? "var(--success)" : "var(--warn)"};">
            ${aheadDelta >= 0 ? "+" : ""}${fmtNum(aheadDelta)} contributions
          </strong>
        </div>
      </div>
    </div>
  `;
}
