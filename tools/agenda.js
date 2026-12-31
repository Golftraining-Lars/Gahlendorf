/* Terminübersicht „Nächste 3 Wochen“ für die Kommandozeile und die Morgen-Übersicht (seit 1.27.0).
   Nutzt dieselbe Logik wie die App (ui-logic.js: weekPlan, propagateDue, effDue, ampFor).
   Zahlungen aus dem Budget werden hier nicht berechnet (nur in der App). */
const U=require('../ui-logic.js');
const RP='Renovierungsplan', FR='Fristen', WA='Regelmäßige Wartung';
function cellV(s,r,c){ const x=((s.inp||[])[r]||[])[c]; if(typeof x==='string'&&x[0]==='='){ const v=((s.val||[])[r]||[])[c]; return v&&typeof v==='object'?null:v; } return x; }
function items(w,T,to){ const sh=n=>w.sheets.find(x=>x.name===n); const out=[], anst=[];
  const R=sh(RP); if(R){ const ts=[]; for(let r=1;r<R.inp.length;r++){ const g=c=>cellV(R,r,c); const nr=g(0); if(typeof nr!=='number'||!g(1)) continue;
      ts.push({r,nr,t:g(1),st:g(2)||'',prio:g(3),gew:g(5)||'',due:g(26),amp:g(28)||'',bem:g(12)||'',own:g(25),dep:g(7),anst:g(27)}); }
    for(const x of U.propagateDue(ts)){ x.amp=U.ampFor(x,T); if(x.st!=='offen'&&x.st!=='läuft') continue; const d=U.effDue(x);
      if(typeof d==='number'&&d<=to) out.push({date:d,kind:'task',title:x.t,x});
      else if(typeof x.anst==='number'&&x.anst<=to) anst.push({date:x.anst,kind:'task',title:x.t,x}); } }
  const F=sh(FR); if(F) for(let r=0;r<F.inp.length;r++){ const d=cellV(F,r,0), t=cellV(F,r,1); if(typeof d!=='number'||!t||cellV(F,r,4)==='ja'||d>to) continue; out.push({date:d,kind:'frist',title:String(t),sub:cellV(F,r,2)||''}); }
  const W=sh(WA); if(W) for(let r=0;r<W.inp.length;r++){ const d=cellV(W,r,8), t=cellV(W,r,2); if(typeof d!=='number'||typeof t!=='string'||!/^WA-/.test(String(cellV(W,r,0)||''))||d>to) continue; out.push({date:d,kind:'wartung',title:t,sub:String(cellV(W,r,0))}); }
  return {out,anst}; }
function plan(w,T,days){ days=days||21; const to=T+days-1; const I=items(w,T,to); return U.weekPlan(I.out,T,days,I.anst); }
const WT=['So','Mo','Di','Mi','Do','Fr','Sa'];
const fd=s=>{ const d=U.toDate(s); return String(d.getUTCDate()).padStart(2,'0')+'.'+String(d.getUTCMonth()+1).padStart(2,'0')+'.'; };
const day=(s,T)=>WT[U.toDate(s).getUTCDay()]+' '+fd(s)+(s===T?' (heute)':s===T+1?' (morgen)':'');
const lab=z=>z.kind==='task'?`Nr. ${z.x.nr}${z.x.prio!=null?' · Prio '+z.x.prio:''}`:z.kind==='frist'?(z.sub||'Termin'):'Wartung '+(z.sub||'');
const keyOver=P=>P.over.filter(z=>z.kind==='frist'||(z.kind==='task'&&z.x.prio===1));
function toText(P){ const T=P.T, L=[]; const C=P.counts; const KO=keyOver(P);
  L.push(`Gahlendorf – nächste 3 Wochen (${fd(T)}–${fd(P.to)}${U.toDate(P.to).getUTCFullYear()})`);
  L.push(`${C.termine} Termine/Fristen · ${C.tasks} Aufgaben fällig · ${C.anstoss} jetzt anstoßen · ${C.over} überfällig`);
  const row=z=>`- ${day(z.date,T)}: ${String(z.title).slice(0,140)} [${lab(z)}]`;
  if(P.over.length){ L.push('',`ÜBERFÄLLIG – Prio 1 und Termine (${KO.length} von ${P.over.length})`); KO.slice(0,15).forEach(z=>L.push(row(z))); if(KO.length>15) L.push(`- … ${KO.length-15} weitere`); }
  if(P.anstoss.length){ L.push('','JETZT ANSTOSSEN (Vorlauf beginnt)'); P.anstoss.slice(0,15).forEach(z=>L.push(`- spätestens ${fd(z.date)}: ${String(z.title).slice(0,140)} [Nr. ${z.x.nr}]`)); }
  for(const w of P.weeks){ L.push('',`KW ${w.kw} (${fd(w.from)}–${fd(w.to)})${w.current?' – diese Woche':''}`); if(!w.count){ L.push('- nichts geplant'); continue; }
    if(w.termine.length){ L.push('Termine & Fristen:'); w.termine.forEach(z=>L.push(row(z))); } if(w.tasks.length){ L.push('Aufgaben:'); w.tasks.forEach(z=>L.push(row(z))); } }
  return L.join('\n'); }
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function toHTML(P,o){ o=o||{}; const T=P.T, C=P.counts; const KO=keyOver(P); const now=o.stand||new Date().toLocaleString('de-DE',{timeZone:'Europe/Berlin',dateStyle:'medium',timeStyle:'short'});
  const it=z=>`<li class="${z.kind}"><span class="d">${esc(day(z.date,T))}</span><span class="t">${esc(z.title)}</span><span class="m">${esc(lab(z))}</span></li>`;
  const wk=P.weeks.map(w=>`<section class="${w.current?'cur':''}"><h2>KW ${w.kw} <small>${esc(fd(w.from))}–${esc(fd(w.to))}</small>${w.current?'<em>diese Woche</em>':''}</h2>${w.count?`${w.termine.length?`<h3>Termine &amp; Fristen</h3><ul>${w.termine.map(it).join('')}</ul>`:''}${w.tasks.length?`<h3>Aufgaben</h3><ul>${w.tasks.map(it).join('')}</ul>`:''}`:'<p class="none">Nichts geplant.</p>'}</section>`).join('');
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Gahlendorf – nächste 3 Wochen</title>
<meta name="claude:search" content="Tägliche Übersicht der Termine, Fristen und fälligen Aufgaben der nächsten drei Wochen für eine Haussanierung. Kennzahlen oben, darunter Überfälliges, jetzt anzustoßende Aufgaben und Wochenblöcke nach Kalenderwoche. Wie eine Agenda oder ein Wochenplan."><meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap">
<style>
:root{--bg:#eef4f8;--sf:#fff;--sf2:#e6eef5;--ln:#d8e3ec;--fg:#0f2740;--mu:#5b7189;--ac:#1d6fb8;--acs:#dcebf8;--wa:#c96f1c;--was:#fbe9d6;--bad:#c0392b;--bads:#fbe0dc}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#0b1724;--sf:#13243a;--sf2:#1a2f48;--ln:#243b57;--fg:#e8f0f8;--mu:#93a8bf;--ac:#5aa9ec;--acs:#163452;--wa:#f0a45a;--was:#3a2a18;--bad:#f08a80;--bads:#3e2120;color-scheme:dark}}
:root[data-theme="dark"]{--bg:#0b1724;--sf:#13243a;--sf2:#1a2f48;--ln:#243b57;--fg:#e8f0f8;--mu:#93a8bf;--ac:#5aa9ec;--acs:#163452;--wa:#f0a45a;--was:#3a2a18;--bad:#f08a80;--bads:#3e2120;color-scheme:dark}
body{background:var(--bg);color:var(--fg);font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;line-height:1.45}
main{max-width:720px;margin:0 auto;padding-block:18px 40px;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px))}
h1{font-size:22px;margin:0 0 2px;letter-spacing:-.01em;text-wrap:balance}.stand{color:var(--mu);font-size:13px;margin:0 0 14px}
.k{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-bottom:16px}.k div{background:var(--sf);border:1px solid var(--ln);border-radius:14px;padding:10px 6px;text-align:center}.k b{display:block;font-size:24px}.k span{font-size:11px;color:var(--mu)}.k .w{background:var(--was)}.k .w b{color:var(--wa)}.k .x{background:var(--bads)}.k .x b{color:var(--bad)}
section{background:var(--sf);border:1px solid var(--ln);border-radius:16px;padding:12px 14px;margin-bottom:12px}section.cur{border-color:var(--ac);box-shadow:0 0 0 1px var(--ac) inset}
h2{font-size:17px;margin:0 0 6px;display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}h2 small{font-weight:500;color:var(--mu);font-size:13px}h2 em{font-style:normal;font-size:11px;background:var(--ac);color:#fff;border-radius:999px;padding:2px 8px}
h3{font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--mu);margin:10px 0 4px}ul{list-style:none;margin:0;padding:0}
li{display:grid;grid-template-columns:7.2em minmax(0,1fr);gap:2px 10px;padding:7px 0;border-top:1px solid var(--ln)}li:first-child{border-top:0}
.d{font-size:12px;font-weight:600;color:var(--mu)}.t{font-size:14px;min-width:0}.m{grid-column:2;font-size:11px;color:var(--mu)}li.frist .t{font-weight:600}li.frist .d{color:var(--ac)}
.over{background:var(--bads);border-color:transparent}.over h2{color:var(--bad)}.anst{background:var(--was);border-color:transparent}.anst h2{color:var(--wa)}.none{color:var(--mu);margin:4px 0}
a{color:var(--ac)}.foot{color:var(--mu);font-size:12px;margin-top:16px}
@media (max-width:420px){li{grid-template-columns:1fr}.m{grid-column:1}}
</style></head><body>
<main><h1>Gahlendorf – nächste 3 Wochen</h1><p class="stand">${esc(fd(T))}–${esc(fd(P.to))}${U.toDate(P.to).getUTCFullYear()} · Stand ${esc(now)}</p>
<div class="k"><div><b>${C.termine}</b><span>Termine &amp; Fristen</span></div><div><b>${C.tasks}</b><span>Aufgaben fällig</span></div><div class="${C.anstoss?'w':''}"><b>${C.anstoss}</b><span>jetzt anstoßen</span></div><div class="${C.over?'x':''}"><b>${C.over}</b><span>überfällig</span></div></div>
${KO.length?`<section class="over"><h2>Überfällig <small>Prio 1 und Termine · ${KO.length} von ${P.over.length}</small></h2><ul>${KO.slice(0,20).map(it).join('')}</ul><p class="none">${P.over.length-Math.min(KO.length,20)} weitere überfällige Einträge (Prio 2+, Wartung) in der App unter Start → „Aufräumen“.</p></section>`:''}
${P.anstoss.length?`<section class="anst"><h2>Jetzt anstoßen <small>Vorlauf beginnt</small></h2><ul>${P.anstoss.slice(0,15).map(z=>`<li><span class="d">spät. ${esc(fd(z.date))}</span><span class="t">${esc(z.title)}</span><span class="m">Nr. ${esc(z.x.nr)}${typeof U.effDue(z.x)==='number'?' · fällig '+esc(fd(U.effDue(z.x))):''}</span></li>`).join('')}</ul></section>`:''}
${wk}
<p class="foot">Zahlungen und alle Details: <a href="https://golftraining-lars.github.io/Gahlendorf/" target="_blank" rel="noopener">Gahlendorf-App → Kalender „3 Wochen“</a></p></main></body></html>`; }
module.exports={items,plan,toText,toHTML};
