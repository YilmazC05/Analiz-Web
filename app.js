"use strict";
const LEAGUES = { E0:"Premier League", T1:"Süper Lig", SP1:"La Liga", I1:"Serie A", D1:"Bundesliga", N1:"Eredivisie", SC0:"İskoçya" };
const LABELS = {MS1:"Ev sahibi kazanır",MSX:"Beraberlik",MS2:"Deplasman kazanır",U25:"2,5 Alt",O25:"2,5 Üst",KG_VAR:"KG Var",KG_YOK:"KG Yok",U15:"1,5 Alt",O15:"1,5 Üst",U35:"3,5 Alt",O35:"3,5 Üst","1X":"Ev sahibi veya beraberlik","X2":"Deplasman veya beraberlik","12":"Beraberlik olmaz"};
const CORE=["MS1","MSX","MS2","U25","O25","KG_VAR","KG_YOK"];
const EXTRAS=["U15","O15","U35","O35","1X","X2","12"];
const KEY="football-analyst-reports-v1", FILTER_KEY="football-analyst-tab-v2";
const $=id=>document.getElementById(id);
const num=new Intl.NumberFormat("tr-TR",{maximumFractionDigits:1,minimumFractionDigits:1});
const time=new Intl.DateTimeFormat("tr-TR",{timeZone:"Europe/Istanbul",hour:"2-digit",minute:"2-digit"});
const dateTime=new Intl.DateTimeFormat("tr-TR",{timeZone:"Europe/Istanbul",dateStyle:"short",timeStyle:"short"});
function dateKey(d=new Date()) {
  const parts=new Intl.DateTimeFormat("en",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(d);
  const val=key=>parts.find(x=>x.type===key).value;
  return val("year")+"-"+val("month")+"-"+val("day");
}
function validDate(s){return /^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s+"T00:00:00Z"))&&new Date(s+"T00:00:00Z").toISOString().slice(0,10)===s;}
function isText(x,max=300){return typeof x==="string"&&x.length>0&&x.length<=max;}
function validTime(x){return typeof x==="string"&&!Number.isNaN(Date.parse(x))&&/(Z|[+-]\d\d:\d\d)$/.test(x)}
function validateMatch(m,r,ids){
  if(!m||!isText(m.match_id,300)||ids.has(m.match_id)||!Object.hasOwn(LEAGUES,m.league_code)||!isText(m.home,100)||!isText(m.away,100)||!isText(m.reason,1200)||!validTime(m.kickoff)||!validTime(m.fresh)||dateKey(new Date(m.kickoff))!==r.report_date||Date.parse(m.kickoff)<=Date.parse(r.generated_at)||Date.parse(m.fresh)>Date.parse(r.generated_at)||!m.probs)return "Rapor maç kaydı geçersiz.";
  for(const k of CORE.concat(EXTRAS))if(!Number.isFinite(m.probs[k])||m.probs[k]<0||m.probs[k]>1)return "Olasılık değeri geçersiz.";
  const p=m.probs, close=(a,b)=>Math.abs(a-b)<.0001;
  if(!close(p.MS1+p.MSX+p.MS2,1)||!close(p.U25+p.O25,1)||!close(p.KG_VAR+p.KG_YOK,1)||!close(p.U15+p.O15,1)||!close(p.U35+p.O35,1)||!close(p["1X"]+p.MS2,1)||!close(p.X2+p.MS1,1)||!close(p["12"]+p.MSX,1))return "Olasılık toplamları tutarsız.";
  return null;
}
function validate(r) {
  if(!r||r.schema_version!==1||!validDate(r.report_date)||!validTime(r.generated_at)||dateKey(new Date(r.generated_at))!==r.report_date||!["latest-db","local_db","archive_test"].includes(r.source)||!Number.isInteger(r.history_count)||r.history_count<0||r.threshold!==.65||!Array.isArray(r.matches)||r.matches.length>300)throw Error("Rapor biçimi geçersiz.");
  const ids=new Set(), validMatches=[], skipped=[];
  for(const m of r.matches) {
    const err=validateMatch(m,r,ids);
    if(err){skipped.push({id:m?.match_id||"bilinmeyen",reason:err});continue;}
    ids.add(m.match_id);
    validMatches.push(m);
  }
  return {...r,matches:validMatches,_skipped:skipped};
}
let archive={}, demo=null, bsd=null, lockedReports={}, resultReports={}, bsdReports={}, loadErrors={}, archiveDates=[], activeLeague="all", date=dateKey();
try{
  const stored=JSON.parse(localStorage.getItem(KEY)||"{}");
  for(const [k,r] of Object.entries(stored)){try{if(k===r.report_date&&r.source!=="archive_test")archive[k]=validate(r)}catch{}}
  const saved=localStorage.getItem(FILTER_KEY);
  if(saved==="all"||Object.hasOwn(LEAGUES,saved))activeLeague=saved;
}catch{}
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
function showNotice(message,error=false){const node=$("notice");node.hidden=false;node.className=error?"notice error":"notice";node.textContent=message;}
function clearNotice(){const node=$("notice");node.hidden=true;node.className="notice";node.textContent="";}
function persistFilters(){try{localStorage.setItem(FILTER_KEY,activeLeague);}catch{}}
function filterButtons(report){
  const parent=$("leagueFilters");parent.replaceChildren();
  const counts={all:report?.matches.length??0};
  for(const k of Object.keys(LEAGUES))counts[k]=report?.matches.filter(m=>m.league_code===k).length??0;
  for(const [k,label] of [["all","Tümü"],...Object.entries(LEAGUES)]){
    const b=el("button","chip");b.type="button";b.setAttribute("aria-pressed",String(activeLeague===k));
    b.append(el("span","",label),el("span","chip-count",String(counts[k])));
    b.addEventListener("click",()=>{activeLeague=k;persistFilters();render()});parent.append(b);
  }
}
function pct(p){return "%"+num.format(100*p)}
function ranking(report, league="all"){return report.matches.filter(m=>league==="all"||m.league_code===league).map(m=>{const best=report.locked_at&&CORE.includes(m.best)?m.best:CORE.reduce((a,b)=>m.probs[b]>m.probs[a]?b:a);return {m,best,p:m.probs[best]}}).sort((x,y)=>y.p-x.p||Date.parse(x.m.kickoff)-Date.parse(y.m.kickoff)||x.m.match_id.localeCompare(y.m.match_id));}
function outcome(m,k){
  const r=resultReports[date]?.matches?.[m.match_id];
  if(!r)return null;
  if(r.status==="void")return "void";
  if(r.status!=="final"||typeof r.outcomes?.[k]!=="boolean")return null;
  return r.outcomes[k]?"correct":"incorrect";
}
function outcomeMark(m,k){
  const state=outcome(m,k);
  if(!state||state==="void")return null;
  const n=el("span","outcome-mark "+state,state==="correct"?"✓":"×");
  n.setAttribute("aria-label",state==="correct"?"Gerçekleşti":"Gerçekleşmedi");n.title=state==="correct"?"Gerçekleşti":"Gerçekleşmedi";return n;
}
function scoreLabel(m){
  const r=resultReports[date]?.matches?.[m.match_id];
  if(r?.status==="final")return "Kesinleşen skor: "+r.home_goals+" – "+r.away_goals;
  if(r?.status==="void")return "İptal / ertelendi · değerlendirilmiyor";
  return lockedReports[date]?"Kilitli · sonuç bekleniyor":"";
}
function card(row){
  const {m,best,p}=row, box=el("article","card"), top=el("header");
  top.append(el("span","",LEAGUES[m.league_code]),el("span","",time.format(new Date(m.kickoff))+" TSİ"));
  const team=el("h3","",m.home+" – "+m.away), market=el("p","market",LABELS[best]);const marker=outcomeMark(m,best);if(marker)market.append(marker);
  const number=el("div","number");number.append(el("strong","",pct(p)),el("span","","model olasılığı (deneysel)"));
  const bar=el("div","progress"), fill=el("div");fill.style.width=(p*100).toFixed(2)+"%";bar.append(fill);bar.setAttribute("aria-hidden","true");
  const reason=el("p","reason",m.reason);
  const detail=el("details"), summary=el("summary","","Diğer sonuç olasılıkları"), dl=el("dl");
  for(const k of CORE.concat(EXTRAS)){const value=el("dd","",pct(m.probs[k]));const mark=outcomeMark(m,k);if(mark)value.append(mark);dl.append(el("dt","",LABELS[k]),value)}
  detail.append(summary,dl);
  box.append(top,team,market,number,bar,reason);const score=scoreLabel(m);if(score)box.append(el("p","score-note",score));box.append(detail);return box;
}
function empty(parent,title,message){const x=el("div","empty-state");x.append(el("h3","",title),el("p","",message));parent.append(x);}
function matchRow(row){
  const {m,best,p}=row, item=el("details","match-row"), summary=el("summary","match-summary");
  const timeBox=el("span","match-time",time.format(new Date(m.kickoff)));
  const content=el("div","match-teams"), teams=el("strong","",m.home+" – "+m.away), bestText=el("span","match-market",LABELS[best]);
  const mark=outcomeMark(m,best);if(mark)bestText.append(mark);content.append(teams,bestText);const score=scoreLabel(m);if(score)content.append(el("span","match-market",score));
  const result=el("div","match-result");result.append(el("strong","",pct(p)),el("span","","model"));
  const chevron=el("span","expand-mark","+");chevron.setAttribute("aria-hidden","true");
  summary.append(timeBox,content,result,chevron);
  const expanded=el("div","match-expanded");
  expanded.append(el("p","row-reason",m.reason),el("h4","","Sonuç olasılıkları"));
  const grid=el("div","prob-grid");
  for(const k of CORE.concat(EXTRAS)){
    const mini=el("div","prob-cell");const label=el("span","",LABELS[k]),value=el("strong","",pct(m.probs[k]));const mark=outcomeMark(m,k);if(mark)value.append(mark);mini.append(label,value);grid.append(mini)
  }
  expanded.append(grid,el("p","row-note","BSD kadro verileri modele katılmadı. Ham deneysel model olasılığıdır."));
  item.append(summary,expanded);return item;
}
const ODDS_LABELS={home_win:"Ev sahibi",draw:"Beraberlik",away_win:"Deplasman",under_15_goals:"1,5 alt",over_15_goals:"1,5 üst",under_25_goals:"2,5 alt",over_25_goals:"2,5 üst",under_35_goals:"3,5 alt",over_35_goals:"3,5 üst",btts_yes:"KG var",btts_no:"KG yok",both_teams_to_score_yes:"KG var",both_teams_to_score_no:"KG yok"};
const CORE_BSD_KEYS=["home_win","draw","away_win","under_25_goals","over_25_goals","btts_yes","btts_no","both_teams_to_score_yes","both_teams_to_score_no"];
const LINEUP_LABELS={confirmed:"Onaylı ilk 11",predicted:"Tahmini ilk 11",unavailable:"Kadro yok",unknown:"Kadro durumu bilinmiyor"};
const STATUS_LABELS={notstarted:"Başlamadı",upcoming:"Başlamadı",scheduled:"Başlamadı",finished:"Tamamlandı",live:"Başladı",inprogress:"Başladı","1st_half":"Başladı","2nd_half":"Başladı",halftime:"Başladı",half_time:"Başladı",postponed:"Ertelendi",cancelled:"İptal",extra_time:"Başladı",penalties:"Başladı"};
const oddsNum=new Intl.NumberFormat("tr-TR",{minimumFractionDigits:2,maximumFractionDigits:2});
function validBSD(r){
  if(!r||r.source!=="BSD"||!validDate(r.date)||!validTime(r.captured_at)||!Array.isArray(r.matches)||r.matches.length>70)throw Error("BSD verisi okunamadı.");
  const ids=new Set(), validMatches=[];
  for(const m of r.matches){
    if(!m||!Number.isInteger(m.id)||ids.has(m.id)||!Object.hasOwn(LEAGUES,m.league_code)||!isText(m.home,100)||!isText(m.away,100)||!validTime(m.kickoff)||dateKey(new Date(m.kickoff))!==r.date)continue;
    ids.add(m.id);
    validMatches.push(m);
  }
  return {...r,matches:validMatches,_skipped_count:r.matches.length-validMatches.length};
}
function bestBSDPick(m){
  const mp=m?.market_probs;
  if(!mp||typeof mp!=="object")return null;
  let bestKey=null, bestVal=-1;
  for(const k of CORE_BSD_KEYS){
    const v=mp[k];
    if(Number.isFinite(v)&&v>=0&&v<=1&&v>bestVal){bestVal=v;bestKey=k;}
  }
  return bestKey?{key:bestKey,label:ODDS_LABELS[bestKey]||bestKey,p:bestVal}:null;
}
function bsdCard(m,pick){
  const box=el("article","card"), top=el("header");
  top.append(el("span","",LEAGUES[m.league_code]),el("span","",time.format(new Date(m.kickoff))+" TSİ"));
  const team=el("h3","",m.home+" – "+m.away), market=el("p","market",pick.label);
  const number=el("div","number");number.append(el("strong","",pct(pick.p)),el("span","","piyasa olasılığı (BSD)"));
  const bar=el("div","progress"), fill=el("div");fill.style.width=(pick.p*100).toFixed(2)+"%";bar.append(fill);bar.setAttribute("aria-hidden","true");
  const lineupText=LINEUP_LABELS[m.lineup_status]||"Kadro durumu bilinmiyor";
  const hAbs=Number.isInteger(m.home_summary?.absent_count)?m.home_summary.absent_count+" eksik":"eksik bilgisi yok";
  const aAbs=Number.isInteger(m.away_summary?.absent_count)?m.away_summary.absent_count+" eksik":"eksik bilgisi yok";
  const reason=el("p","reason",lineupText+" · "+m.home+": "+hAbs+" · "+m.away+": "+aAbs);
  const detail=el("details"), summary=el("summary","","Diğer piyasa olasılıkları"), dl=el("dl");
  for(const [k,label] of Object.entries(ODDS_LABELS)){
    const v=m.market_probs?.[k];
    if(Number.isFinite(v)&&v>=0&&v<=1)dl.append(el("dt","",label),el("dd","",pct(v)));
  }
  detail.append(summary,dl);
  box.append(top,team,market,number,bar,reason,detail);
  return box;
}
function bsdTeam(m,side){
  const d=m[side+"_summary"]||{}, team=el("div","bsd-team");
  team.append(el("h4","",m[side]));
  team.append(el("p","bsd-label",LINEUP_LABELS[m.lineup_status]||"Kadro durumu bilinmiyor"));
  team.append(el("p","",Number.isInteger(d.lineup_count)?d.lineup_count+" oyuncu bilgisi":"Kadro bilgisi yok"));
  team.append(el("p","bsd-label","Bildirilen eksikler"));
  team.append(el("p","",Number.isInteger(d.absent_count)?d.absent_count+" eksik kaydı":"Veri yok"));
  return team;
}
function bsdRow(m){
  const item=el("details","match-row"), summary=el("summary","match-summary");
  const timeBox=el("span","match-time",time.format(new Date(m.kickoff)));
  const teams=el("div","match-teams");teams.append(el("strong","",m.home+" – "+m.away),el("span","match-market",LINEUP_LABELS[m.lineup_status]||"Kadro bilgisi yok"));
  const sr=el("div","match-result");let state=STATUS_LABELS[m.status]||"Durum bilinmiyor";if(state==="Başlamadı"&&Date.parse(m.kickoff)<=Date.now())state="Saati geçti";sr.append(el("span","bsd-status-chip",state));
  const plus=el("span","expand-mark","+");plus.setAttribute("aria-hidden","true");summary.append(timeBox,teams,sr,plus);
  const expanded=el("div","match-expanded");
  const title=el("h4","","Kadro uygunluğu özeti");expanded.append(title);
  if(validTime(m.lineup_updated))expanded.append(el("p","row-note","Kaynak güncellemesi: "+dateTime.format(new Date(m.lineup_updated))+" TSİ"));
  const sides=el("div","bsd-sides");sides.append(bsdTeam(m,"home"),bsdTeam(m,"away"));expanded.append(sides);
  expanded.append(el("h4","","Marjı arındırılmış piyasa olasılıkları"));
  const values=Object.entries(ODDS_LABELS).filter(([k])=>Date.parse(m.kickoff)>Date.now()&&Number.isFinite(m.market_probs?.[k])&&m.market_probs[k]>=0&&m.market_probs[k]<=1);
  if(values.length){
    const grid=el("div","prob-grid");for(const [k,label] of values){const c=el("div","prob-cell");c.append(el("span","",label),el("strong","",pct(m.market_probs[k])));grid.append(c)}expanded.append(grid);
    expanded.append(el("p","row-note",validTime(m.odds_updated)?"Kaynak güncellemesi: "+dateTime.format(new Date(m.odds_updated))+" TSİ · Konsensüs fiyatlarının grup içinde normalizasyonu; tek sitenin oranı değildir.":"Kaynak güncelleme zamanı bildirilmedi."));
  }else expanded.append(el("p","row-note","Bu maç için maç öncesi piyasa olasılığı sunulmuyor."));
  if(m.stats){
    const x=el("div","bsd-stat");for(const side of ["home","away"]){const v=m.stats[side+"_xg"];if(Number.isFinite(v?.value))x.append(el("p","",m[side]+" xG: "+oddsNum.format(v.value)+(v.estimated===true?" (tahmini)":"")))}
    if(x.childNodes.length){expanded.append(el("h4","","Maç xG (kayıt anı)"),x);}
  }
  expanded.append(el("p","row-note","Kaynak: BSD · türetilmiş özet. Ham API akışı, oyuncu listeleri ve oran kayıtları özel depoda tutulur. Kayıt anındaki veri; canlı takip değildir."));
  item.append(summary,expanded);return item;
}
function renderBSD(){
  const section=$("bsdSection");section.hidden=bsd?.date!==date;
  if(section.hidden)return;
  const list=$("bsdList");list.replaceChildren();
  const rows=bsd.matches.filter(m=>activeLeague==="all"||m.league_code===activeLeague).sort((a,b)=>Date.parse(a.kickoff)-Date.parse(b.kickoff));
  $("bsdCount").textContent=rows.length+" maç";
  const unavailable=Object.keys(bsd.failures||{}).filter(k=>activeLeague==="all"||k===activeLeague);
  $("bsdStatus").textContent="BSD · "+dateTime.format(new Date(bsd.captured_at))+" TSİ · Anlık kayıt (otomatik yenilenmez)"+(unavailable.length?" · Doğrulanamayan lig: "+unavailable.map(k=>LEAGUES[k]).join(", "):"");
  if(!rows.length){empty(list,"Maç kaydı yok",unavailable.length?"Seçili kaynakta lig verisi doğrulanamadı.":"BSD bu tarih ve lig için maç döndürmedi.");return;}
  for(const [k,name] of Object.entries(LEAGUES)){
    const groupRows=rows.filter(m=>m.league_code===k);if(!groupRows.length)continue;
    const group=el("section","league-group"), heading=el("div","group-heading");
    heading.append(el("h3","",name),el("span","muted",groupRows.length+" maç"));group.append(heading);
    for(const m of groupRows)group.append(bsdRow(m));list.append(group);
  }
}
function render(){
  $("dateInput").value=date;$("dateInput").max=dateKey();$("nextDay").disabled=date>=dateKey();
  const report=lockedReports[date]||archive[date]||(demo&&demo.report_date===date?demo:null), status=$("status");bsd=bsdReports[date]||null;
  const cards=$("cards"), list=$("matchList");
  const warnings=[];
  if(loadErrors[date]?.length)warnings.push(...loadErrors[date]);
  if(report?._skipped?.length)warnings.push(report._skipped.length+" bozuk maç kaydı atlandı.");
  if(bsd?._skipped_count)warnings.push(bsd._skipped_count+" bozuk BSD maç kaydı atlandı.");
  if(warnings.length)showNotice(warnings.join(" "),true);else clearNotice();
  renderBSD();
  cards.replaceChildren();list.replaceChildren();$("matchCount").textContent="";$("bulletinCount").textContent="";
  const hasBSD=bsd?.date===date&&bsd.matches.length>0;
  $("results").hidden=activeLeague!=="all"||(!report&&!hasBSD);
  $("bulletinTitle").textContent=activeLeague==="all"?"Deneysel model bülteni (referans)":LEAGUES[activeLeague]+" deneysel model bülteni";
  filterButtons(hasBSD?bsd:report);

  if(hasBSD&&activeLeague==="all"){
    const bsdPicks=bsd.matches.map(m=>({m,pick:bestBSDPick(m)})).filter(x=>x.pick).sort((a,b)=>b.pick.p-a.pick.p||Date.parse(a.m.kickoff)-Date.parse(b.m.kickoff));
    $("matchCount").textContent=bsd.matches.length+" BSD maçı";
    if(bsdPicks.length){
      for(const item of bsdPicks.slice(0,2))cards.append(bsdCard(item.m,item.pick));
      if(bsdPicks.length===1)empty(cards,"İkinci maç yok","Bu tarihte piyasa olasılığı olan yalnızca bir maç bulundu.");
    }else if(report){
      const rankedFallback=ranking(report,"all");
      for(const row of rankedFallback.slice(0,2))cards.append(card(row));
    }else{
      empty(cards,"Öne çıkan maç yok","Bu tarih için piyasa olasılığı sunulan maç bulunmadı.");
    }
  }

  if(!report){
    if(hasBSD){
      status.className="status real";$("statusLabel").textContent="Piyasa özeti · BSD";$("statusDetail").textContent=dateTime.format(new Date(bsd.captured_at))+" TSİ · Model raporu henüz yok";
      empty(list,"Model raporu bulunamadı","Piyasa olasılıkları ve kadro özeti yukarıda listelendi.");
    }else{
      status.className="status empty";$("statusLabel").textContent="Rapor yok";$("statusDetail").textContent="Bu tarih için kayıt yüklenmedi.";
      $("results").hidden=true;empty(list,"Bu güne ait kayıt bulunamadı","Günlük rapor JSON dosyasını yükleyebilir veya başka bir tarih seçebilirsin.");
    }
    return;
  }

  const isDemo=report.source==="archive_test";const isLocked=!!report.locked_at;
  status.className="status "+(isDemo?"demo":"real");
  $("statusLabel").textContent=hasBSD?"Piyasa özeti · BSD (öncelikli)":isLocked?"Günlük model · Kilitli":isDemo?"Arşiv model testi · Canlı veri değil":report.source==="latest-db"?"Günlük rapor · Kullanıcı yükledi":"Yerel veri raporu";
  $("statusDetail").textContent=hasBSD?dateTime.format(new Date(bsd.captured_at))+" TSİ · BSD verisi öne alındı · "+report.history_count.toLocaleString("tr-TR")+" geçmiş maçlı deneysel arşiv":dateTime.format(new Date(isLocked?report.locked_at:report.generated_at))+" TSİ · "+report.history_count.toLocaleString("tr-TR")+" geçmiş maç"+(isLocked?" · Değiştirilemez kayıt":"");
  const ranked=ranking(report,activeLeague);$("bulletinCount").textContent=ranked.length+" maç";
  if(!hasBSD&&activeLeague==="all"){
    $("matchCount").textContent=ranked.length+" incelenen maç";
    const top=isLocked?report.highlight_ids.map(id=>ranked.find(r=>r.m.match_id===id)).filter(Boolean):ranked.slice(0,2);
    if(!top.length)empty(cards,"Öne çıkan maç yok","Bu tarih için işlenmiş maç bulunmadı.");
    for(const row of top)cards.append(card(row));
    if(top.length===1)empty(cards,"İkinci maç yok","Bu tarihte yalnızca bir maç değerlendirildi.");
  }
  if(!ranked.length){empty(list,"Bu ligde kayıtlı maç yok","Seçili tarih için değerlendirilmiş maç bulunmadı; başka bir tarih veya lig seçebilirsin.");return;}
  if(activeLeague==="all"){
    for(const [k,name] of Object.entries(LEAGUES)){
      const rows=ranked.filter(row=>row.m.league_code===k);
      if(!rows.length)continue;
      const group=el("section","league-group"), heading=el("div","group-heading");
      heading.append(el("h3","",name),el("span","muted",rows.length+" maç"));
      group.append(heading);for(const row of rows)group.append(matchRow(row));list.append(group);
    }
  }else{
    const group=el("section","league-group");for(const row of ranked)group.append(matchRow(row));list.append(group);
  }
}
function shiftDay(delta){const d=new Date(date+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+delta);const next=d.toISOString().slice(0,10);if(next<=dateKey()){date=next;render()}}
$("dateInput").addEventListener("change",e=>{if(validDate(e.target.value)&&e.target.value<=dateKey()){date=e.target.value;render()}});
$("prevDay").addEventListener("click",()=>shiftDay(-1));$("nextDay").addEventListener("click",()=>shiftDay(1));$("todayButton").addEventListener("click",()=>{date=dateKey();render()});

$("importButton").addEventListener("click",()=>$("fileInput").click());
$("fileInput").addEventListener("change",async e=>{
  const file=e.target.files[0];e.target.value="";if(!file)return;
  try {
    if(file.size>2_000_000)throw Error("Rapor dosyası fazla büyük.");
    const r=validate(JSON.parse(await file.text()));if(lockedReports[r.report_date])throw Error("Bu tarihte kilitli resmi rapor var; değiştirilemez.");
    if(r.report_date>dateKey())throw Error("Gelecek tarihli rapor kabul edilmez.");
    if(r.source==="archive_test"){demo=r;date=r.report_date;render();showNotice("Arşiv testi geçici olarak gösteriliyor; canlı rapor değildir."+(r._skipped.length?" ("+r._skipped.length+" bozuk maç atlandı.)":""));return;}
    if(archive[r.report_date]){
      if(JSON.stringify(archive[r.report_date])!==JSON.stringify(r))throw Error("Bu tarih için kayıt zaten var. Eski rapor değiştirilmedi.");
      date=r.report_date;render();showNotice("Bu rapor zaten kayıtlı.");return;
    }
    const next={...archive,[r.report_date]:r};
    try{localStorage.setItem(KEY,JSON.stringify(next));}catch{throw Error("Tarayıcı depolama alanı kullanılamıyor; rapor kaydedilmedi.")}
    archive=next;date=r.report_date;render();showNotice("Rapor bu cihazda tarihli olarak kaydedildi."+(r._skipped.length?" ("+r._skipped.length+" bozuk maç atlandı.)":""));
  }catch(err){showNotice(err instanceof Error?err.message:"Dosya okunamadı.",true)}
});
function validLocked(r){
  const checked=validate(r);
  if(checked.source!=="latest-db"||!validTime(checked.locked_at)||Date.parse(checked.locked_at)<Date.parse(checked.generated_at)||dateKey(new Date(checked.locked_at))!==checked.report_date||!Array.isArray(checked.highlight_ids)||checked.highlight_ids.length>2||new Set(checked.highlight_ids).size!==checked.highlight_ids.length)throw Error("Kilitli rapor geçersiz.");
  const validIds=new Set(checked.matches.map(m=>m.match_id));
  const cleanHighlights=checked.highlight_ids.filter(id=>validIds.has(id));
  const skippedLocked=[];
  const validMatches=[];
  for(const m of checked.matches){
    if(Date.parse(m.kickoff)<=Date.parse(checked.locked_at)||!CORE.includes(m.best)){skippedLocked.push({id:m.match_id,reason:"Kilitli rapor maç kuralına uymuyor."});continue;}
    validMatches.push(m);
  }
  return {...checked,matches:validMatches,highlight_ids:cleanHighlights.filter(id=>validMatches.some(m=>m.match_id===id)),_skipped:[...(checked._skipped||[]),...skippedLocked]};
}
function validatedResults(r,report){
  if(!r||r.date!==report.report_date||!validTime(r.evaluated_at)||dateKey(new Date(r.evaluated_at))<=report.report_date||!r.matches||typeof r.matches!=="object")throw Error("Sonuç kaydı geçersiz");
  const matches={};
  for(const m of report.matches){
    const x=r.matches[m.match_id];if(!x||!validTime(x.source_at)||Date.parse(x.source_at)<=Date.parse(m.kickoff)||Date.parse(x.source_at)>Date.parse(r.evaluated_at))continue;
    if(x.status==="void"){matches[m.match_id]=x;continue;}
    if(x.status!=="final"||!Number.isInteger(x.home_goals)||!Number.isInteger(x.away_goals)||x.home_goals<0||x.away_goals<0||CORE.concat(EXTRAS).some(k=>typeof x.outcomes?.[k]!=="boolean"))continue;
    matches[m.match_id]=x;
  }
  return {...r,matches};
}
async function readJSON(url){const r=await fetch(url,{cache:"no-store"});if(!r.ok)throw Error("Veri dosyası bulunamadı");return r.json();}
async function loadDate(key){
  if(!validDate(key)||!archiveDates.includes(key))return;
  const errs=[];
  const results=await Promise.allSettled([readJSON("site_data/reports/"+key+".json"),readJSON("site_data/bsd/"+key+".json"),readJSON("site_data/results/"+key+".json")]);
  if(results[0].status==="fulfilled"){
    try{const x=validLocked(results[0].value);if(x.report_date===key)lockedReports[key]=x;}catch(err){errs.push("Rapor okunamadı: "+(err instanceof Error?err.message:"biçim hatası"));}
  }
  if(results[1].status==="fulfilled"){
    try{const x=validBSD(results[1].value);if(x.date===key)bsdReports[key]=x;}catch(err){errs.push("BSD kaydı okunamadı.");}
  }
  if(results[2].status==="fulfilled"&&lockedReports[key]){
    try{resultReports[key]=validatedResults(results[2].value,lockedReports[key]);}catch(err){errs.push("Sonuç dosyası okunamadı.");}
  }
  loadErrors[key]=errs;
  if(date===key)render();
}
render();
readJSON("site_data/catalog.json").then(r=>{
  if(!Array.isArray(r.dates))throw Error("Tarih listesi geçersiz");
  archiveDates=r.dates.filter(validDate);
  return loadDate(date);
}).catch(()=>render());
$("dateInput").addEventListener("change",()=>loadDate(date));
$("prevDay").addEventListener("click",()=>loadDate(date));
$("nextDay").addEventListener("click",()=>loadDate(date));
$("todayButton").addEventListener("click",()=>loadDate(date));
