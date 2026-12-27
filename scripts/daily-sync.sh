#!/usr/bin/env bash
set -euo pipefail

export PATH="${HOME}/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"

REPO_DIR="/Users/ayk/Dev/aliyalcinkaya"
LOG_DIR="${HOME}/.local/log"
LOG_FILE="${LOG_DIR}/kayayalcin-daily-sync.log"
FORCE="${1:-}"

mkdir -p "${LOG_DIR}"
cd "${REPO_DIR}"

timestamp() {
  date "+%Y-%m-%d %H:%M:%S %Z"
}

echo "[$(timestamp)] Starting kayayalc.in sync..." >> "${LOG_FILE}"

content_hash() {
  node -e '
    const fs = require("fs");
    const crypto = require("crypto");
    const h = crypto.createHash("sha256");
    for (const p of ["data/github-stats.json", "data/bookmarks.json"]) {
      if (!fs.existsSync(p)) continue;
      const obj = JSON.parse(fs.readFileSync(p, "utf8"));
      delete obj.generatedAt;
      delete obj.syncedAt;
      h.update(JSON.stringify(obj));
    }
    process.stdout.write(h.digest("hex"));
  '
}

# Snapshot content & GitHub stats before sync so we only deploy when something actually changed
BEFORE_HASH="$(content_hash)"

if ! npm run sync >> "${LOG_FILE}" 2>&1; then
  echo "[$(timestamp)] ERROR: npm run sync failed." >> "${LOG_FILE}"
  exit 1
fi

AFTER_HASH="$(content_hash)"

if [[ "${FORCE}" != "--force" && "${BEFORE_HASH}" == "${AFTER_HASH}" ]]; then
  echo "[$(timestamp)] No GitHub or syndicated post changes; skipping deploy." >> "${LOG_FILE}"
  exit 0
fi

echo "[$(timestamp)] Changes detected; rebuilding dist/ and deploying to kayayalc.in..." >> "${LOG_FILE}"
if npm run deploy >> "${LOG_FILE}" 2>&1; then
  echo "[$(timestamp)] Deploy complete." >> "${LOG_FILE}"
else
  echo "[$(timestamp)] ERROR: npm run deploy failed." >> "${LOG_FILE}"
  exit 1
fi
