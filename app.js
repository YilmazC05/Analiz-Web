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

const LEAGUE_NAMES = {
  E0: "İngiltere Premier Lig",
  SC0: "İskoçya Premiership",
  T1: "Süper Lig",
  D1: "Almanya Bundesliga",
  SP1: "İspanya La Liga",
  I1: "İtalya Serie A",
  F1: "Fransa Ligue 1",
  N1: "Hollanda Eredivisie",
};

const CORE_KEYS = ["MS1", "MSX", "MS2", "KG_VAR", "O25", "U25"];

const dateSelect = document.getElementById("dateSelect");
const leagueSelect = document.getElementById("leagueSelect");
const metaBar = document.getElementById("metaBar");
const highlightSection = document.getElementById("highlightSection");
const highlightList = document.getElementById("highlightList");
const matchList = document.getElementById("matchList");
const statusMsg = document.getElementById("statusMsg");

let currentData = null;

function formatPct(val) {
  return `%${(val * 100).toFixed(1)}`;
}

function formatFairOdd(val) {
  if (!val || val <= 0) return "-";
  return (1 / val).toFixed(2);
}

function formatTime(isoStr) {
  if (!isoStr) return "";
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

function createCard(match, isHighlight = false) {
  const bestKey = match.best;
  const bestProb = match.probs?.[bestKey] ?? 0;
  const bestLabel = LABELS[bestKey] || bestKey;

  const card = document.createElement("article");
  card.className = `card${isHighlight ? " is-highlight" : ""}`;

  const probItemsHtml = CORE_KEYS.map((key) => {
    const p = match.probs?.[key];
    if (p === undefined) return "";
    const isTop = key === bestKey;
    return `
      <div class="prob-item${isTop ? " top" : ""}">
        <div class="prob-key">${LABELS[key] || key}</div>
        <div class="prob-pct">${formatPct(p)}</div>
        <div class="prob-fair">Oran: ${formatFairOdd(p)}</div>
      </div>
    `;
  }).join("");

  card.innerHTML = `
    <div class="card-head">
      <span>${getLeagueName(match.league_code)}</span>
      <span class="time-badge">${formatTime(match.kickoff)}</span>
    </div>
    <div class="teams">
      <span>${match.home}</span>
      <span class="vs">vs</span>
      <span>${match.away}</span>
    </div>
    <div class="best-box">
      <div>
        <div class="best-label">${isHighlight ? "Öne Çıkan" : "En Olası"}</div>
        <div class="best-value">${bestLabel}</div>
      </div>
      <div class="best-metrics">
        <div class="best-prob">${formatPct(bestProb)}</div>
        <div class="best-odds">Adil oran: ${formatFairOdd(bestProb)}</div>
      </div>
    </div>
    <details class="card-details">
      <summary>İstatistik ve diğer olasılıklar ▾</summary>
      <div class="prob-grid">${probItemsHtml}</div>
      ${match.reason ? `<div class="reason">${match.reason}</div>` : ""}
    </details>
  `;

  return card;
}

function renderMatches() {
  if (!currentData) return;
  const selectedLeague = leagueSelect.value;
  const highlightSet = new Set(currentData.highlight_ids || []);

  const filtered = (currentData.matches || []).filter((m) =>
    selectedLeague === "ALL" ? true : m.league_code === selectedLeague
  );

  highlightList.innerHTML = "";
  matchList.innerHTML = "";

  const highlights = filtered.filter((m) => highlightSet.has(m.match_id));
  if (highlights.length > 0) {
    highlightSection.classList.remove("hidden");
    highlights.forEach((m) => highlightList.appendChild(createCard(m, true)));
  } else {
    highlightSection.classList.add("hidden");
  }

  // Liglere göre grupla
  const groups = {};
  filtered.forEach((m) => {
    const code = m.league_code || "OTHER";
    if (!groups[code]) groups[code] = [];
    groups[code].push(m);
  });

  // matchList'i lig gruplarına uygun tek sütunlu kapsayıcı olarak kullan
  matchList.className = "";
  Object.keys(groups)
    .sort()
    .forEach((code) => {
      const groupWrap = document.createElement("div");
      groupWrap.className = "league-group";

      const title = document.createElement("div");
      title.className = "league-group-title";
      title.textContent = `${getLeagueName(code)} (${groups[code].length})`;
      groupWrap.appendChild(title);

      const grid = document.createElement("div");
      grid.className = "cards-grid";
      groups[code].forEach((m) =>
        grid.appendChild(createCard(m, highlightSet.has(m.match_id)))
      );
      groupWrap.appendChild(grid);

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
      <span class="meta-chip">Tarih: <strong>${currentData.report_date || dateStr}</strong></span>
      <span class="meta-chip">Güncelleme: <strong>${formatDateTime(currentData.generated_at)}</strong></span>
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

init();
