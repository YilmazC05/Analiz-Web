const LABELS = {
  MS1: "MS 1", MSX: "MS X", MS2: "MS 2",
  "1X": "1X ÇŞ", "12": "12 ÇŞ", X2: "X2 ÇŞ",
  KG_VAR: "KG Var", KG_YOK: "KG Yok",
  O15: "1.5 Üst", U15: "1.5 Alt",
  O25: "2.5 Üst", U25: "2.5 Alt",
  O35: "3.5 Üst", U35: "3.5 Alt",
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

// Farklı kaynaklardaki takım adlarını ortak anahtara çeviren tablo
const TEAM_ALIASES = {
  ipswichtown: "ipswich",
  hullcity: "hull",
  manchestercity: "mancity",
  manchesterutd: "manunited",
  manchesterunited: "manunited",
  tottenhamhotspur: "tottenham",
  brightonhovealbion: "brighton",
  wolverhamptonwanderers: "wolves",
  wolverhampton: "wolves",
  westhamunited: "westham",
  newcastleunited: "newcastle",
  nottinghamforest: "nottmforest",
  leedsunited: "leeds",
  queensparkrangers: "qpr",
  clubbruggekv: "clubbrugge",
  rcsportingcharleroi: "charleroi",
  royaleunionsaintgilloise: "unionsg",
  oudheverleeleuven: "ohl",
  kvcwesterlo: "westerlo",
  kvkortrijk: "kortrijk",
  cerclebrugge: "cerclebrugge",
  standardliege: "standard",
  liverpoolfc: "liverpool",
  falkirkfc: "falkirk",
  dundeefc: "dundee",
  dundeeunited: "dundeeutd",
  usavellino1912: "avellino",
};

const CORE_KEYS = ["MS1", "MSX", "MS2", "KG_VAR", "O25", "U25"];
const LIVE = { halftime: ["İY", "Devre arası"], "1st_half": ["1Y", "1. Yarı"], "2nd_half": ["2Y", "2. Yarı"] };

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

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function formatPct(val) {
  if (typeof val !== "number" || !Number.isFinite(val)) return "-";
  return `%${(val * 100).toFixed(1)}`;
}

function formatFairOdd(val) {
  if (typeof val !== "number" || !Number.isFinite(val) || val <= 0) return "-";
  return (1 / val).toFixed(2);
}

function formatTime(isoStr) {
  if (!isoStr) return "--:--";
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return "--:--";
  return d.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
}

function formatDateTime(isoStr) {
  if (!isoStr) return "-";
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function getLeagueName(code) {
  return LEAGUE_NAMES[code] || code || "Diğer";
}

function normTeam(name) {
  const base = String(name || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\b(fc|afc|kv|sc|sk|rc|us|club)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
  return TEAM_ALIASES[base] || base;
}

function matchKey(league, home, away) {
  return `${String(league || "")}|${normTeam(home)}|${normTeam(away)}`;
}

function normalizeMatch(match) {
  const rMatch =
    (match.match_id && currentReportMap.get(match.match_id)) ||
    currentReportMap.get(matchKey(match.league_code, match.home, match.away)) ||
    null;

  const resMatch =
    (rMatch && rMatch.match_id && currentResultsMap.get(rMatch.match_id)) ||
    (match.match_id && currentResultsMap.get(match.match_id)) ||
    null;

  const hg = resMatch?.home_goals ?? match.home_goals;
  const ag = resMatch?.away_goals ?? match.away_goals;
  const scoreText = hg !== undefined && hg !== null && ag !== undefined && ag !== null ? `${hg}-${ag}` : null;
  const isFinished = match.status === "finished" || resMatch?.status === "final";

  // 1) Kilitli model raporu (tek geçerli tahmin kaynağı)
  const modelProbs = {};
  let modelBest = null;
  if (rMatch && rMatch.probs && typeof rMatch.probs === "object") {
    Object.entries(rMatch.probs).forEach(([k, v]) => {
      const num = Number(v);
      if (Number.isFinite(num) && num > 0) modelProbs[k] = num;
    });
    if (rMatch.best && LABELS[rMatch.best]) modelBest = rMatch.best;
  }

  // 2) ✓ / ✗ yalnızca kilitli rapor + results/ üzerinden verilir
  let outcome = null;
  if (rMatch && modelBest && resMatch?.status === "final" && resMatch.outcomes && typeof resMatch.outcomes[modelBest] === "boolean") {
    outcome = resMatch.outcomes[modelBest];
  }

  // 3) BSD piyasa verisi (ayrı tutulur, model yerine geçmez)
  const marketProbs = {};
  const mp = match.market_probs && typeof match.market_probs === "object" ? match.market_probs : {};
  Object.entries(mp).forEach(([k, v]) => {
    const mapped = BSD_MAP[k];
    const num = Number(v);
    if (mapped && Number.isFinite(num) && num > 0) marketProbs[mapped] = num;
  });

  const parts = [];
  parts.push(
    isFinished
      ? scoreText ? `Maç bitti (${scoreText})` : "Maç tamamlandı"
      : LIVE[match.status]?.[1] || "Maç başlamadı"
  );
  if (match.lineup_status === "confirmed") parts.push("Kadrolar kesinleşti");
  else if (match.lineup_status === "predicted") parts.push("Tahmini kadro");

  const ha = match.home_summary?.absent_count;
  const aa = match.away_summary?.absent_count;
  if (ha != null || aa != null) {
    parts.push(`Eksik: ${match.home} (${ha ?? "-"}) · ${match.away} (${aa ?? "-"})`);
  }

  return {
    home: String(match.home || "-"),
    away: String(match.away || "-"),
    kickoff: match.kickoff,
    status: match.status,
    league_code: match.league_code,
    hasReport: Boolean(rMatch),
    modelProbs,
    modelBest,
    marketProbs,
    reason: rMatch?.reason ? `${rMatch.reason} — ${parts.join(" · ")}` : parts.join(" · "),
    scoreText,
    isFinished,
    outcome,
    isHighlight: Boolean(rMatch?.isHighlight),
  };
}

function probGrid(probs, best) {
  const grid = el("div", "prob-grid");
  CORE_KEYS.forEach((key) => {
    const p = probs[key];
    if (p === undefined) return;
    const item = el("div", `prob-item${key === best ? " top selected" : ""}`);
    item.appendChild(el("div", "prob-key", LABELS[key] || key));
    item.appendChild(el("div", "prob-pct", formatPct(p)));
    item.appendChild(el("div", "prob-fair", `Oran: ${formatFairOdd(p)}`));
    grid.appendChild(item);
  });
  return grid;
}

function paint(node, bg, color, border) {
  node.style.background = bg;
  node.style.color = color;
  node.style.borderColor = border;
}

function createMatchRow(rawMatch) {
  const match = normalizeMatch(rawMatch);
  const details = el("details", `match-row${match.isHighlight ? " is-highlight" : ""}`);
  const summary = el("summary", "mk-summary");

  // Sol: saat + durum
  const live = LIVE[match.status];
  const timeBox = el("span", `mk-time ${match.isFinished ? "is-finished" : live ? "is-live" : ""}`);
  timeBox.appendChild(el("span", "", formatTime(match.kickoff)));
  if (match.isFinished || live) {
    timeBox.appendChild(el("span", "mk-status", match.isFinished ? "MS" : live[0]));
  }
  summary.appendChild(timeBox);

  // Orta: takımlar ve skorlar (alt alta)
  const [hg, ag] = match.scoreText ? match.scoreText.split("-") : ["", ""];
  const teamsBox = el("span", "mk-teams");
  [[match.home, hg], [match.away, ag]].forEach(([name, score]) => {
    const row = el("span", "mk-team-row");
    row.appendChild(el("span", "mk-team-name", name));
    row.appendChild(el("span", "mk-score", score));
    teamsBox.appendChild(row);
  });
  summary.appendChild(teamsBox);

  // Sağ: yalnızca kilitli model tahmini
  const pickBox = el("span", "row-pick mk-pick");
  if (match.hasReport && match.modelBest) {
    let prefix = "";
    if (match.outcome === true) {
      prefix = "✓ ";
      paint(pickBox, "#dcfce7", "#166534", "#bbf7d0");
    } else if (match.outcome === false) {
      prefix = "✗ ";
      paint(pickBox, "#fee2e2", "#991b1b", "#fecaca");
    } else {
      paint(pickBox, "#f1f5f9", "#334155", "#cbd5e1");
    }
    const labelText = `${match.isHighlight ? "★ " : ""}${prefix}${LABELS[match.modelBest] || match.modelBest}`;
    pickBox.appendChild(el("span", "row-pick-label", labelText));
    pickBox.appendChild(el("span", "", formatPct(match.modelProbs[match.modelBest])));
  } else {
    paint(pickBox, "#f1f5f9", "#64748b", "#e2e8f0");
    pickBox.appendChild(el("span", "row-pick-label", "Rapor Yok"));
  }
  summary.appendChild(pickBox);
  summary.appendChild(el("span", "row-caret", "▾"));
  details.appendChild(summary);

  // Detay paneli
  const body = el("div", "row-body");
  if (match.hasReport && Object.keys(match.modelProbs).length > 0) {
    body.appendChild(el("div", "market-note", "Kilitli Model Olasılıkları (Maç öncesi rapor)"));
    body.appendChild(probGrid(match.modelProbs, match.modelBest));
  } else {
    body.appendChild(el("div", "market-note", "Bu maç için kilitli model raporu bulunmuyor."));
  }

  if (Object.keys(match.marketProbs).length > 0) {
    const warn = match.status !== "notstarted"
      ? "BSD Piyasa Verisi (Bilgi amaçlı — maç başladıktan sonra güncellenmiş olabilir)"
      : "BSD Piyasa Verisi (Bilgi amaçlı)";
    body.appendChild(el("div", "market-note", warn));
    body.appendChild(probGrid(match.marketProbs, null));
  }

  if (match.reason) {
    const rBox = el("div", "reason");
    rBox.appendChild(el("strong", "", "Maç özeti: "));
    rBox.appendChild(document.createTextNode(match.reason));
    body.appendChild(rBox);
  }

  details.appendChild(body);
  return details;
}

function renderMatches() {
  if (!currentData) return;
  const selectedLeague = leagueSelect.value;

  const filtered = (currentData.matches || []).filter((m) => {
    const norm = normalizeMatch(m);
    const leagueOk = selectedLeague === "ALL" ? true : m.league_code === selectedLeague;
    const hlOk = onlyHighlights ? norm.isHighlight : true;
    return leagueOk && hlOk;
  });

  matchList.textContent = "";

  const groups = {};
  filtered.forEach((m) => {
    const code = m.league_code || "OTHER";
    if (!groups[code]) groups[code] = [];
    groups[code].push(m);
  });

  Object.keys(groups).sort().forEach((code) => {
    const groupWrap = el("div", "league-group");
    groupWrap.appendChild(el("div", "league-group-title", `${getLeagueName(code)} (${groups[code].length})`));
    const rowsWrap = el("div", "rows-wrap");
    groups[code].forEach((m) => rowsWrap.appendChild(createMatchRow(m)));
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

    // Rapor gövdesi yalnızca bir kez okunabilir
    const repData = repRes.status === "fulfilled" && repRes.value.ok ? await repRes.value.json() : null;

    if (bsdRes.status === "fulfilled" && bsdRes.value.ok) {
      currentData = await bsdRes.value.json();
    } else if (repData) {
      currentData = repData;
    } else {
      throw new Error("Ne BSD ne de rapor dosyası okunabildi.");
    }

    if (repData) {
      const hlSet = new Set(repData.highlight_ids || []);
      (repData.matches || []).forEach((rm) => {
        const enriched = { ...rm, isHighlight: hlSet.has(rm.match_id) };
        if (rm.match_id) currentReportMap.set(rm.match_id, enriched);
        currentReportMap.set(matchKey(rm.league_code, rm.home, rm.away), enriched);
      });
    }

    if (resRes.status === "fulfilled" && resRes.value.ok) {
      const resData = await resRes.value.json();
      Object.entries(resData.matches || {}).forEach(([id, val]) => currentResultsMap.set(id, val));
    }

    const leagues = [...new Set((currentData.matches || []).map((m) => m.league_code))].sort();
    leagueSelect.textContent = "";
    const allOpt = el("option", "", `Tüm Ligler (${leagues.length} lig)`);
    allOpt.value = "ALL";
    leagueSelect.appendChild(allOpt);
    leagues.forEach((lg) => {
      const opt = el("option", "", getLeagueName(lg));
      opt.value = lg;
      leagueSelect.appendChild(opt);
    });

    metaBar.textContent = "";
    [
      ["Tarih: ", currentData.report_date || currentData.date || dateStr],
      ["Güncelleme: ", formatDateTime(currentData.generated_at || currentData.captured_at)],
      ["Maç Sayısı: ", (currentData.matches || []).length],
    ].forEach(([label, value]) => {
      const chip = el("span", "meta-chip");
      chip.appendChild(document.createTextNode(label));
      chip.appendChild(el("strong", "", value));
      metaBar.appendChild(chip);
    });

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

    dateSelect.textContent = "";
    dates.forEach((d) => {
      const opt = el("option", "", d);
      opt.value = d;
      dateSelect.appendChild(opt);
    });

    if (dates.length > 0) await loadDate(dates[0]);
    else statusMsg.textContent = "Katalogda tarih bulunamadı.";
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
