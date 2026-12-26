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

const BSD_ODD_MAP = {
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
  T1: "Türkiye Süper Lig",
  T2: "Türkiye TFF 1. Lig",
  E0: "İngiltere Premier Lig",
  E1: "İngiltere Championship",
  E2: "İngiltere League One",
  D1: "Almanya Bundesliga",
  D2: "Almanya 2. Bundesliga",
  I1: "İtalya Serie A",
  I2: "İtalya Serie B",
  SP1: "İspanya La Liga",
  SP2: "İspanya La Liga 2",
  F1: "Fransa Ligue 1",
  F2: "Fransa Ligue 2",
  N1: "Hollanda Eredivisie",
  P1: "Portekiz Primeira Liga",
  B1: "Belçika Pro League",
  SC0: "İskoçya Premiership",
  SC1: "İskoçya Championship",
  G1: "Yunanistan Süper Lig",
  A1: "Avusturya Bundesliga",
  SW1: "İsviçre Süper Lig",
};

const CORE_KEYS = ["MS1", "MSX", "MS2", "KG_VAR", "O25", "U25"];

const dateSelect = document.getElementById("dateSelect");
const leagueSelect = document.getElementById("leagueSelect");
const highlightToggle = document.getElementById("highlightToggle");
const metaBar = document.getElementById("metaBar");
const matchList = document.getElementById("matchList");
const statusMsg = document.getElementById("statusMsg");

let currentData = null;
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

function getInitials(name) {
  if (!name) return "?";
  const words = name.trim().split(/\s+/);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function buildTeamHtml(name, logoUrl) {
  const initials = getInitials(name);
  const logoHtml = logoUrl
    ? `<img class="team-logo" src="${logoUrl}" alt="${name}" loading="lazy" onerror="this.outerHTML='<span class=&quot;team-fallback&quot;>${initials}</span>'" />`
    : `<span class="team-fallback">${initials}</span>`;
  return `<span class="team-item">${logoHtml}<span class="team-name">${name}</span></span>`;
}

// Hem model raporu (probs/best) hem ham BSD JSON (consensus_odds) icin tekil format
function normalizeMatch(match) {
  if (match.probs && match.best) {
    return {
      ...match,
      idKey: match.match_id || match.id,
      probs: match.probs,
      best: match.best,
    };
  }

  const probs = {};
  const odds = match.consensus_odds || {};
  Object.entries(odds).forEach(([k, v]) => {
    const mapped = BSD_ODD_MAP[k];
    const num = Number(v);
    if (mapped && Number.isFinite(num) && num > 1) {
      probs[mapped] = 1 / num;
    }
  });

  // 1X2 olasılıklarını normalize et
  const sum1x2 = (probs.MS1 || 0) + (probs.MSX || 0) + (probs.MS2 || 0);
  if (sum1x2 > 0) {
    if (probs.MS1) probs.MS1 /= sum1x2;
    if (probs.MSX) probs.MSX /= sum1x2;
    if (probs.MS2) probs.MS2 /= sum1x2;
    probs["1X"] = (probs.MS1 || 0) + (probs.MSX || 0);
    probs["12"] = (probs.MS1 || 0) + (probs.MS2 || 0);
    probs["X2"] = (probs.MSX || 0) + (probs.MS2 || 0);
  }

  let best = null;
  let bestVal = -1;
  CORE_KEYS.forEach((k) => {
    if (probs[k] !== undefined && probs[k] > bestVal) {
      bestVal = probs[k];
      best = k;
    }
  });

  let reason = match.reason || "";
  if (!reason && match.stats) {
    const hx = match.stats.home_xg?.value;
    const ax = match.stats.away_xg?.value;
    if (hx != null && ax != null) {
      reason = `Maç xG: ${Number(hx).toFixed(2)} – ${Number(ax).toFixed(2)} (Şut: ${match.stats.shots ?? "-"})`;
    }
  }

  return {
    ...match,
    idKey: match.match_id || match.id,
    probs,
    best,
    reason,
  };
}

function extractXG(reason) {
  if (!reason) return null;
  const m = reason.match(/(\d+(?:\.\d+)?)\s*[–-]\s*(\d+(?:\.\d+)?)/);
  if (!m) return null;
  return {
    home: parseFloat(m[1]),
    away: parseFloat(m[2]),
    total: parseFloat(m[1]) + parseFloat(m[2]),
  };
}

function getSpecificNote(match, key) {
  if (!key) return "Bu maç için henüz oran veya olasılık verisi bulunmuyor.";
  const p = match.probs || {};
  const val = p[key];
  const label = LABELS[key] || key;
  const xg = extractXG(match.reason);
  const pct = val !== undefined ? formatPct(val) : "-";
  const odd = formatFairOdd(val);

  if (key === "MS1") {
    const dc = p["1X"] !== undefined ? formatPct(p["1X"]) : "-";
    const xgText = xg ? ` (${match.home} gol beklentisi: ${xg.home.toFixed(2)})` : "";
    return `<strong>${label}:</strong> ${pct} (Adil oran ${odd}). Kaybetmeme (1X) olasılığı ${dc}${xgText}.`;
  }
  if (key === "MSX") {
    const noDraw = p["12"] !== undefined ? formatPct(p["12"]) : "-";
    const xgText = xg ? ` Gol beklentisi farkı: ${Math.abs(xg.home - xg.away).toFixed(2)}.` : "";
    return `<strong>${label}:</strong> ${pct} (Adil oran ${odd}). Beraberlik dışı (12) ihtimali ${noDraw}.${xgText}`;
  }
  if (key === "MS2") {
    const dc = p["X2"] !== undefined ? formatPct(p["X2"]) : "-";
    const xgText = xg ? ` (${match.away} gol beklentisi: ${xg.away.toFixed(2)})` : "";
    return `<strong>${label}:</strong> ${pct} (Adil oran ${odd}). Kaybetmeme (X2) olasılığı ${dc}${xgText}.`;
  }
  if (key === "KG_VAR") {
    const yok = p["KG_YOK"] !== undefined ? formatPct(p["KG_YOK"]) : "-";
    const minXg = xg ? ` Düşük tarafın gol beklentisi: ${Math.min(xg.home, xg.away).toFixed(2)}.` : "";
    return `<strong>${label}:</strong> ${pct} (Adil oran ${odd}). KG Yok olasılığı ${yok}.${minXg}`;
  }
  if (key === "O25") {
    const o15 = p["O15"] !== undefined ? formatPct(p["O15"]) : "-";
    const o35 = p["O35"] !== undefined ? formatPct(p["O35"]) : "-";
    const tot = xg ? ` Toplam gol beklentisi: ${xg.total.toFixed(2)}.` : "";
    return `<strong>${label}:</strong> ${pct} (Adil oran ${odd}). 1.5 Üst: ${o15} · 3.5 Üst: ${o35}.${tot}`;
  }
  if (key === "U25") {
    const u15 = p["U15"] !== undefined ? formatPct(p["U15"]) : "-";
    const u35 = p["U35"] !== undefined ? formatPct(p["U35"]) : "-";
    const tot = xg ? ` Toplam gol beklentisi: ${xg.total.toFixed(2)}.` : "";
    return `<strong>${label}:</strong> ${pct} (Adil oran ${odd}). 1.5 Alt: ${u15} · 3.5 Alt: ${u35}.${tot}`;
  }
  return `<strong>${label}:</strong> ${pct} (Adil oran ${odd}).`;
}

function createMatchRow(rawMatch, isHighlight = false) {
  const match = normalizeMatch(rawMatch);
  const bestKey = match.best;
  const bestProb = bestKey ? (match.probs?.[bestKey] ?? 0) : 0;
  const bestLabel = bestKey ? (LABELS[bestKey] || bestKey) : "Veri yok";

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
    <summary>
      <span class="row-time">${formatTime(match.kickoff)}</span>
      <span class="row-teams">
        ${buildTeamHtml(match.home, match.home_logo)}
        <span class="row-vs">-</span>
        ${buildTeamHtml(match.away, match.away_logo)}
      </span>
      <span class="row-pick">
        <span class="row-pick-label">${isHighlight && bestKey ? "★ " : ""}${bestLabel}</span>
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
    const leagueOk = selectedLeague === "ALL" ? true : m.league_code === selectedLeague;
    const hlOk = onlyHighlights ? highlightSet.has(id) : true;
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
  try {
    const res = await fetch(`./site_data/bsd/${dateStr}.json?v=${Date.now()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    currentData = await res.json();

    const leagues = [...new Set((currentData.matches || []).map((m) => m.league_code))].sort();
    leagueSelect.innerHTML = `<option value="ALL">Tüm Ligler (${currentData.matches.length})</option>`;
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
