const LABELS = {
  MS1: "MS 1",
  MSX: "MS X",
  MS2: "MS 2",
  "1X": "1X ÇŞ",
  "12": "12 ÇŞ",
  X2: "X2 ÇŞ",
  KG_VAR: "KG Var",
  KG_YOK: "KG Yok",
  O15: "1.5 Üst",
  U15: "1.5 Alt",
  O25: "2.5 Üst",
  U25: "2.5 Alt",
  O35: "3.5 Üst",
  U35: "3.5 Alt",
};

const BSD_MAP = {
  home_win: "MS1",
  draw: "MSX",
  away_win: "MS2",
  btts_yes: "KG_VAR",
  both_teams_to_score_yes: "KG_VAR",
  btts_no: "KG_YOK",
  both_teams_to_score_no: "KG_YOK",
  over_15_goals: "O15",
  under_15_goals: "U15",
  over_25_goals: "O25",
  under_25_goals: "U25",
  over_35_goals: "O35",
  under_35_goals: "U35",
};

const LEAGUE_NAMES = {
  T1: "🇹🇷 Türkiye Süper Lig",
  T2: "🇹🇷 Türkiye TFF 1. Lig",
  E0: "🇬🇧 İngiltere Premier Lig",
  E1: "🇬🇧 İngiltere Championship",
  E2: "🇬🇧 İngiltere League One",
  D1: "🇩🇪 Almanya Bundesliga",
  D2: "🇩🇪 Almanya 2. Bundesliga",
  I1: "🇮🇹 İtalya Serie A",
  I2: "🇮🇹 İtalya Serie B",
  SP1: "🇪🇸 İspanya La Liga",
  SP2: "🇪🇸 İspanya La Liga 2",
  F1: "🇫🇷 Fransa Ligue 1",
  F2: "🇫🇷 Fransa Ligue 2",
  N1: "🇳🇱 Hollanda Eredivisie",
  P1: "🇵🇹 Portekiz Primeira Liga",
  B1: "🇧🇪 Belçika Pro League",
  SC0: "🇬🇧 İskoçya Premiership",
  SC1: "🇬🇧 İskoçya Championship",
  G1: "🇬🇷 Yunanistan Süper Lig",
  A1: "🇦🇹 Avusturya Bundesliga",
  SW1: "🇨🇭 İsviçre Süper Lig",
};

const CORE_KEYS = ["MS1", "MSX", "MS2", "KG_VAR", "O25", "U25"];

const dateSelect = document.getElementById("dateSelect");
const leagueSelect = document.getElementById("leagueSelect");
const highlightToggle = document.getElementById("highlightToggle");
const metaBar = document.getElementById("metaBar");
const matchList = document.getElementById("matchList");
const statusMsg = document.getElementById("statusMsg");

let currentData = null;
let currentReportMap = new Map();
let currentResultsMap = new Map();
let onlyHighlights = false;

function formatPct(val) {
  return `%${(val * 100).toFixed(1)}`;
}

function formatFairOdd(val) {
  if (!val || val <= 0) return "-";
  return (1 / val).toFixed(2);
}

function formatTime(isoStr) {
  if (!isoStr) return "--:--";
  const d = new Date(isoStr);
  return d.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
}

function formatDateTime(isoStr) {
  if (!isoStr) return "-";
  const d = new Date(isoStr);
  return d.toLocaleString("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getLeagueName(code) {
  return LEAGUE_NAMES[code] || code || "Diğer";
}

function normTeam(name) {
  return (name || "")
    .toLowerCase()
    .replace(/\b(fc|afc|kv|sc|sk|rc|us|club)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function matchKey(league, home, away) {
  return `${league || ""}|${normTeam(home)}|${normTeam(away)}`;
}

function normalizeMatch(match) {
  const mKey = matchKey(match.league_code, match.home, match.away);
  const rMatch =
    currentReportMap.get(match.match_id) ||
    currentReportMap.get(mKey) ||
    null;

  const resMatch =
    (rMatch && currentResultsMap.get(rMatch.match_id)) ||
    currentResultsMap.get(match.match_id) ||
    null;

  let scoreText = null;
  let hg = resMatch?.home_goals ?? match.home_goals;
  let ag = resMatch?.away_goals ?? match.away_goals;
  if (hg !== undefined && hg !== null && ag !== undefined && ag !== null) {
    scoreText = `${hg}-${ag}`;
  }

  const isFinished = match.status === "finished" || resMatch?.status === "final";

  const probs = {};
  let best = null;
  let sourceTag = null;

  const mp = match.market_probs || {};
  Object.entries(mp).forEach(([k, v]) => {
    const mapped = BSD_MAP[k];
    const num = Number(v);
    if (mapped && Number.isFinite(num) && num > 0) {
      probs[mapped] = num;
    }
  });

  if (Object.keys(probs).length > 0) {
    sourceTag = "Piyasa";
  } else if (rMatch && rMatch.probs) {
    Object.entries(rMatch.probs).forEach(([k, v]) => {
      const num = Number(v);
      if (Number.isFinite(num) && num > 0) {
        probs[k] = num;
      }
    });
    best = rMatch.best || null;
    sourceTag = "Kilitli Rapor";
  } else {
    const co = match.consensus_odds || {};
    Object.entries(co).forEach(([k, v]) => {
      const mapped = BSD_MAP[k];
      const num = Number(v);
      if (mapped && Number.isFinite(num) && num > 1) {
        probs[mapped] = 1 / num;
      }
    });
    if (Object.keys(probs).length > 0) sourceTag = "Oran";
  }

  if (probs["1X"] === undefined && (probs.MS1 !== undefined || probs.MSX !== undefined || probs.MS2 !== undefined)) {
    probs["1X"] = (probs.MS1 || 0) + (probs.MSX || 0);
    probs["12"] = (probs.MS1 || 0) + (probs.MS2 || 0);
    probs["X2"] = (probs.MSX || 0) + (probs.MS2 || 0);
  }

  if (!best) {
    let bestVal = -1;
    CORE_KEYS.forEach((k) => {
      if (probs[k] !== undefined && probs[k] > bestVal) {
        bestVal = probs[k];
        best = k;
      }
    });
  }

  let outcome = null;
  if (best && resMatch?.outcomes && typeof resMatch.outcomes[best] === "boolean") {
    outcome = resMatch.outcomes[best];
  } else if (isFinished && best && hg !== undefined && hg !== null && ag !== undefined && ag !== null) {
    const h = Number(hg);
    const a = Number(ag);
    const total = h + a;
    if (Number.isFinite(h) && Number.isFinite(a)) {
      if (best === "MS1") outcome = h > a;
      else if (best === "MSX") outcome = h === a;
      else if (best === "MS2") outcome = h < a;
      else if (best === "1X") outcome = h >= a;
      else if (best === "12") outcome = h !== a;
      else if (best === "X2") outcome = h <= a;
      else if (best === "KG_VAR") outcome = h > 0 && a > 0;
      else if (best === "KG_YOK") outcome = h === 0 || a === 0;
      else if (best === "O15") outcome = total > 1.5;
      else if (best === "U15") outcome = total < 1.5;
      else if (best === "O25") outcome = total > 2.5;
      else if (best === "U25") outcome = total < 2.5;
      else if (best === "O35") outcome = total > 3.5;
      else if (best === "U35") outcome = total < 3.5;
    }
  }

  const parts = [];
  const st = isFinished
    ? scoreText
      ? `Maç bitti (${scoreText})`
      : "Maç tamamlandı"
    : match.status === "halftime"
    ? "Devre arası"
    : match.status === "1st_half"
    ? "1. Yarı"
    : match.status === "2nd_half"
    ? "2. Yarı"
    : "Maç başlamadı";
  parts.push(st);
  if (match.lineup_status === "confirmed") parts.push("Kadrolar kesinleşti");
  else if (match.lineup_status === "predicted") parts.push("Tahmini kadro");

  const ha = match.home_summary?.absent_count;
  const aa = match.away_summary?.absent_count;
  if (ha != null || aa != null) {
    parts.push(`Eksik: ${match.home} (${ha ?? "-"}) · ${match.away} (${aa ?? "-"})`);
  }
  if (sourceTag === "Kilitli Rapor") {
    parts.push("Tahmin maç öncesi kilitli rapordan alındı");
  }

  let reason = rMatch?.reason ? `${rMatch.reason} — ${parts.join(" · ")}` : parts.join(" · ");

  return {
    ...match,
    idKey: match.match_id || match.id,
    probs,
    best,
    reason,
    sourceTag,
    scoreText,
    isFinished,
    outcome,
    isHighlight: Boolean(rMatch?.isHighlight),
  };
}

function getSpecificNote(match, key) {
  if (!key) {
    return match.isFinished
      ? "Maç tamamlandı; piyasa olasılıkları kapanmış ve eşleşen kilitli rapor bulunamadı."
      : "Bu maç için henüz piyasa olasılığı bulunmuyor.";
  }
  const p = match.probs || {};
  const val = p[key];
  const label = LABELS[key] || key;
  const pct = val !== undefined ? formatPct(val) : "-";
  const odd = formatFairOdd(val);
  const srcText = match.sourceTag ? ` [${match.sourceTag}]` : "";

  if (key === "MS1") {
    const dc = p["1X"] !== undefined ? formatPct(p["1X"]) : "-";
    return `<strong>${label}${srcText}:</strong> ${pct} (Adil oran ${odd}). Kaybetmeme (1X) olasılığı ${dc}.`;
  }
  if (key === "MSX") {
    const noDraw = p["12"] !== undefined ? formatPct(p["12"]) : "-";
    return `<strong>${label}${srcText}:</strong> ${pct} (Adil oran ${odd}). Beraberlik dışı (12) ihtimali ${noDraw}.`;
  }
  if (key === "MS2") {
    const dc = p["X2"] !== undefined ? formatPct(p["X2"]) : "-";
    return `<strong>${label}${srcText}:</strong> ${pct} (Adil oran ${odd}). Kaybetmeme (X2) olasılığı ${dc}.`;
  }
  if (key === "KG_VAR") {
    const yok = p["KG_YOK"] !== undefined ? formatPct(p["KG_YOK"]) : "-";
    return `<strong>${label}${srcText}:</strong> ${pct} (Adil oran ${odd}). KG Yok olasılığı ${yok}.`;
  }
  if (key === "O25") {
    const o15 = p["O15"] !== undefined ? formatPct(p["O15"]) : "-";
    const o35 = p["O35"] !== undefined ? formatPct(p["O35"]) : "-";
    return `<strong>${label}${srcText}:</strong> ${pct} (Adil oran ${odd}). 1.5 Üst: ${o15} · 3.5 Üst: ${o35}.`;
  }
  if (key === "U25") {
    const u15 = p["U15"] !== undefined ? formatPct(p["U15"]) : "-";
    const u35 = p["U35"] !== undefined ? formatPct(p["U35"]) : "-";
    return `<strong>${label}${srcText}:</strong> ${pct} (Adil oran ${odd}). 1.5 Alt: ${u15} · 3.5 Alt: ${u35}.`;
  }
  return `<strong>${label}${srcText}:</strong> ${pct} (Adil oran ${odd}).`;
}

function createMatchRow(rawMatch, forceHighlight = false) {
  const match = normalizeMatch(rawMatch);
  const isHighlight = forceHighlight || match.isHighlight;
  const bestKey = match.best;
  const bestProb = bestKey ? (match.probs?.[bestKey] ?? 0) : 0;

  let badgeText = "";
  let badgeStyle = "";
  if (bestKey) {
    let statusPrefix = "";
    if (match.outcome === true) {
      statusPrefix = "✓ ";
      badgeStyle = ' style="background:#dcfce7;color:#166534;border-color:#bbf7d0;"';
    } else if (match.outcome === false) {
      statusPrefix = "✗ ";
      badgeStyle = ' style="background:#fee2e2;color:#991b1b;border-color:#fecaca;"';
    } else if (match.isFinished) {
      statusPrefix = "";
    }
    badgeText = `${isHighlight ? "★ " : ""}${statusPrefix}${LABELS[bestKey] || bestKey}`;
  } else {
    badgeText = match.isFinished
      ? "MS"
      : match.status === "halftime"
      ? "İY"
      : match.status === "1st_half"
      ? "1. Yarı"
      : match.status === "2nd_half"
      ? "2. Yarı"
      : "Bekliyor";
  }

  let statusText = formatTime(match.kickoff);
  let statusClass = "";
  if (match.isFinished) {
    statusText = "MS";
    statusClass = "is-finished";
  } else if (match.status === "halftime") {
    statusText = "İY";
    statusClass = "is-live";
  } else if (match.status === "1st_half") {
    statusText = "1Y";
    statusClass = "is-live";
  } else if (match.status === "2nd_half") {
    statusText = "2Y";
    statusClass = "is-live";
  }

  const hg = match.scoreText ? match.scoreText.split("-")[0] : "";
  const ag = match.scoreText ? match.scoreText.split("-")[1] : "";

  const details = document.createElement("details");
  details.className = `match-row${isHighlight ? " is-highlight" : ""}`;

  const probItemsHtml = CORE_KEYS.map((key) => {
    const p = match.probs?.[key];
    if (p === undefined) return "";
    const isTop = key === bestKey;
    return `
      <div class="prob-item${isTop ? " top selected" : ""}" data-key="${key}">
        <div class="prob-key">${LABELS[key] || key}</div>
        <div class="prob-pct">${formatPct(p)}</div>
        <div class="prob-fair">Oran: ${formatFairOdd(p)}</div>
      </div>
    `;
  }).join("");

  details.innerHTML = `
    <summary class="mk-summary">
      <span class="mk-time ${statusClass}">
        <span>${formatTime(match.kickoff)}</span>
        ${match.isFinished || match.status === "halftime" || match.status === "1st_half" || match.status === "2nd_half" ? `<span class="mk-status">${statusText}</span>` : ""}
      </span>
      <span class="mk-teams">
        <span class="mk-team-row">
          <span class="mk-team-name">${match.home}</span>
          <span class="mk-score">${hg}</span>
        </span>
        <span class="mk-team-row">
          <span class="mk-team-name">${match.away}</span>
          <span class="mk-score">${ag}</span>
        </span>
      </span>
      <span class="row-pick mk-pick"${badgeStyle}>
        <span class="row-pick-label">${badgeText}</span>
        ${bestKey ? `<span>${formatPct(bestProb)}</span>` : ""}
      </span>
      <span class="row-caret">▾</span>
    </summary>
    <div class="row-body">
      ${probItemsHtml ? `<div class="prob-grid">${probItemsHtml}</div>` : ""}
      <div class="market-note">${getSpecificNote(match, bestKey)}</div>
      ${match.reason ? `<div class="reason"><strong>Maç özeti:</strong> ${match.reason}</div>` : ""}
    </div>
  `;

  const items = details.querySelectorAll(".prob-item");
  const noteBox = details.querySelector(".market-note");
  items.forEach((item) => {
    item.addEventListener("click", () => {
      items.forEach((el) => el.classList.remove("selected"));
      item.classList.add("selected");
      noteBox.innerHTML = getSpecificNote(match, item.dataset.key);
    });
  });

  return details;
}

function renderMatches() {
  if (!currentData) return;
  const selectedLeague = leagueSelect.value;
  const highlightSet = new Set(currentData.highlight_ids || []);

  const filtered = (currentData.matches || []).filter((m) => {
    const id = m.match_id || m.id;
    const norm = normalizeMatch(m);
    const leagueOk = selectedLeague === "ALL" ? true : m.league_code === selectedLeague;
    const hlOk = onlyHighlights ? highlightSet.has(id) || norm.isHighlight : true;
    return leagueOk && hlOk;
  });

  matchList.innerHTML = "";

  const groups = {};
  filtered.forEach((m) => {
    const code = m.league_code || "OTHER";
    if (!groups[code]) groups[code] = [];
    groups[code].push(m);
  });

  Object.keys(groups)
    .sort()
    .forEach((code) => {
      const groupWrap = document.createElement("div");
      groupWrap.className = "league-group";

      const title = document.createElement("div");
      title.className = "league-group-title";
      title.textContent = `${getLeagueName(code)} (${groups[code].length})`;
      groupWrap.appendChild(title);

      const rowsWrap = document.createElement("div");
      rowsWrap.className = "rows-wrap";
      groups[code].forEach((m) => {
        const id = m.match_id || m.id;
        rowsWrap.appendChild(createMatchRow(m, highlightSet.has(id)));
      });
      groupWrap.appendChild(rowsWrap);

      matchList.appendChild(groupWrap);
    });

  statusMsg.textContent = filtered.length === 0 ? "Bu filtreye uygun maç bulunamadı." : "";
}

async function loadDate(dateStr) {
  statusMsg.textContent = "Veriler yükleniyor...";
  currentReportMap = new Map();
  currentResultsMap = new Map();

  try {
    const [bsdRes, repRes, resRes] = await Promise.allSettled([
      fetch(`./site_data/bsd/${dateStr}.json?v=${Date.now()}`),
      fetch(`./site_data/reports/${dateStr}.json?v=${Date.now()}`),
      fetch(`./site_data/results/${dateStr}.json?v=${Date.now()}`),
    ]);

    if (bsdRes.status === "fulfilled" && bsdRes.value.ok) {
      currentData = await bsdRes.value.json();
    } else if (repRes.status === "fulfilled" && repRes.value.ok) {
      currentData = await repRes.value.json();
    } else {
      throw new Error("Ne BSD ne de rapor dosyası okunabildi.");
    }

    if (repRes.status === "fulfilled" && repRes.value.ok) {
      const repData = await repRes.value.json();
      const hlSet = new Set(repData.highlight_ids || []);
      (repData.matches || []).forEach((rm) => {
        const enriched = { ...rm, isHighlight: hlSet.has(rm.match_id) };
        if (rm.match_id) currentReportMap.set(rm.match_id, enriched);
        currentReportMap.set(matchKey(rm.league_code, rm.home, rm.away), enriched);
      });
    }

    if (resRes.status === "fulfilled" && resRes.value.ok) {
      const resData = await resRes.value.json();
      const rMatches = resData.matches || {};
      Object.entries(rMatches).forEach(([id, val]) => {
        currentResultsMap.set(id, val);
      });
    }

    const leagues = [...new Set((currentData.matches || []).map((m) => m.league_code))].sort();
    leagueSelect.innerHTML = `<option value="ALL">Tüm Ligler (${leagues.length} lig)</option>`;
    leagues.forEach((lg) => {
      const opt = document.createElement("option");
      opt.value = lg;
      opt.textContent = getLeagueName(lg);
      leagueSelect.appendChild(opt);
    });

    metaBar.innerHTML = `
      <span class="meta-chip">Tarih: <strong>${currentData.report_date || currentData.date || dateStr}</strong></span>
      <span class="meta-chip">Güncelleme: <strong>${formatDateTime(currentData.generated_at || currentData.captured_at)}</strong></span>
      <span class="meta-chip">Maç Sayısı: <strong>${(currentData.matches || []).length}</strong></span>
    `;

    renderMatches();
  } catch (err) {
    console.error(err);
    statusMsg.textContent = `Veri yüklenemedi: ${dateStr}.json (${err.message})`;
  }
}

async function init() {
  try {
    const res = await fetch(`./site_data/catalog.json?v=${Date.now()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const catalog = await res.json();
    const dates = [...(catalog.dates || [])].sort().reverse();

    dateSelect.innerHTML = "";
    dates.forEach((d) => {
      const opt = document.createElement("option");
      opt.value = d;
      opt.textContent = d;
      dateSelect.appendChild(opt);
    });

    if (dates.length > 0) {
      await loadDate(dates[0]);
    } else {
      statusMsg.textContent = "Katalogda tarih bulunamadı.";
    }
  } catch (err) {
    console.error(err);
    statusMsg.textContent = "catalog.json okunamadı.";
  }
}

dateSelect.addEventListener("change", (e) => loadDate(e.target.value));
leagueSelect.addEventListener("change", renderMatches);
highlightToggle.addEventListener("click", () => {
  onlyHighlights = !onlyHighlights;
  highlightToggle.classList.toggle("active", onlyHighlights);
  renderMatches();
});

init();
