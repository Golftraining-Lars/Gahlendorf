/* ui-logic.js – reine Hilfsfunktionen der Oberfläche (ohne DOM), damit tests.js sie prüfen kann.
   Wird von index.html geladen (global UILogic) und von tests.js per require. */
(function(root,f){ if(typeof module==='object'&&module.exports) module.exports=f(); else root.UILogic=f(); })(typeof self!=='undefined'?self:this,function(){
  const isOpen=x=>x.st==='offen'||x.st==='läuft';
  const prioOf=x=>typeof x.prio==='number'?x.prio:9;
  /* Start: „Heute dran“ = höchstens n Aufgaben. Reihenfolge: fester Termin heute, dann Prio 1–2 überfällig/heute fällig, nach Prio und Datum. */
  function focusTasks(ts,T,n){ n=n||5; const open=ts.filter(isOpen);
    const heute=open.filter(x=>x.own===T);
    const dran=open.filter(x=>x.own!==T&&prioOf(x)<=2&&typeof x.due==='number'&&x.due<=T);
    const s=(a,b)=>prioOf(a)-prioOf(b)||(a.due||0)-(b.due||0)||a.nr-b.nr;
    return heute.sort(s).concat(dran.sort(s)).slice(0,n); }
  /* Aufräumen: alle überfälligen offenen Aufgaben, wichtigste und älteste zuerst */
  function triageList(ts,T,skip){ skip=skip||new Set();
    return ts.filter(x=>isOpen(x)&&typeof x.due==='number'&&x.due<T&&!skip.has(x.nr)).sort((a,b)=>prioOf(a)-prioOf(b)||a.due-b.due||a.nr-b.nr); }
  /* Datumsrechnung auf Tabellen-Seriennummern (Tage seit 30.12.1899) */
  const BASE=Date.UTC(1899,11,30);
  const toDate=n=>new Date(BASE+Math.round(n)*864e5);
  const fromYMD=(y,m,d)=>Math.round((Date.UTC(y,m,d)-BASE)/864e5);
  function addDays(n,d){ return n+d; }
  function addMonths(n,k){ const d=toDate(n); const y=d.getUTCFullYear(), m=d.getUTCMonth()+k, day=d.getUTCDate();
    const last=new Date(Date.UTC(y,m+1,0)).getUTCDate(); return fromYMD(y,m,Math.min(day,last)); }
  /* Statusanzeige oben in Klartext */
  function syncLabel(raw,pending,canSync){ raw=raw||''; const w=pending+' warten';
    if(!canSync) return pending?pending+' nur lokal':'nur lokal';
    if(raw==='synchron') return pending?w:'Alles gespeichert';
    if(raw==='geändert') return pending?w:'speichert …';
    if(raw.startsWith('gespeichert · sendet in')) return (pending?pending+' · ':'')+raw.replace('gespeichert · ','');
    if(raw==='sendet …') return 'Sendet …'; if(raw==='prüft …'||raw==='…') return 'Prüft …'; if(raw==='gleicht ab …') return 'Gleicht ab …';
    if(raw==='offline') return pending?'offline · '+w:'offline';
    if(raw==='Fehler') return 'Fehler – tippen';
    if(raw==='nur lesen') return 'nur lesen';
    if(raw.startsWith('lädt')) return 'Lädt '+raw.slice(4).trim();
    return raw||'–'; }
  function engineLabel(eng,elapsed,est){ if(eng==='bereit') return 'bereit'; if(eng==='rechnet …') return 'rechnet …';
    if(eng==='lädt'){ const s=Math.round(elapsed/1000); return est?'startet '+Math.min(99,Math.round(100*elapsed/est))+' %':'startet '+s+' s'; }
    return eng; }
  /* Aufgabenliste filtern und sortieren */
  function filterTasks(ts,f,T){ const q=String(f.q||'').toLowerCase().trim();
    const sets={offen:isOpen,prio1:x=>isOpen(x)&&x.prio===1,ueber:x=>isOpen(x)&&x.amp==='überfällig',eigen:x=>isOpen(x)&&/eigen/i.test(x.ausf||''),
      ohne:x=>isOpen(x)&&typeof x.due!=='number',erledigt:x=>x.st==='erledigt',alle:()=>true};
    let out=ts.filter(sets[f.a]||sets.offen);
    if(f.et) out=out.filter(x=>(x.etappe||'')===f.et); if(f.gw) out=out.filter(x=>(x.gew||'')===f.gw); if(f.au) out=out.filter(x=>(x.ausf||'')===f.au);
    if(q) out=out.filter(x=>String(x.nr)===q||[x.t,x.bem,x.eig,x.gew].join(' ').toLowerCase().includes(q));
    const due=x=>typeof x.due==='number'?x.due:1e9;
    const so={faellig:(a,b)=>due(a)-due(b)||prioOf(a)-prioOf(b)||a.nr-b.nr, prio:(a,b)=>prioOf(a)-prioOf(b)||due(a)-due(b)||a.nr-b.nr,
      nr:(a,b)=>a.nr-b.nr, nrab:(a,b)=>b.nr-a.nr, erl:(a,b)=>(b.erl||0)-(a.erl||0)||b.nr-a.nr};
    const key=f.s||(f.a==='erledigt'?'erl':'faellig'); return out.sort(so[key]||so.faellig); }
  /* Aufgabennummern in einem Text finden („Nr. 511“, „Nr. 505, 56, 504“, „Nr. 25/487“) */
  function taskRefs(text){ const out=[]; const s=String(text==null?'':text);
    for(const m of s.matchAll(/Nr\.\s*((?:\d{1,4}(?:\s*(?:,|\/|und|\+|–|-)\s*)?)+)/g)){ for(const n of m[1].match(/\d{1,4}/g)||[]){ const v=Number(n); if(!out.includes(v)) out.push(v); } }
    return out; }
  function numList(v){ if(v==null||v==='') return []; if(typeof v==='number') return [v]; return (String(v).match(/\d{1,4}/g)||[]).map(Number); }
  /* Einkaufsliste nach Bereich gruppieren */
  function groupBy(arr,key){ const m=new Map(); for(const x of arr){ const k=key(x)||'ohne Bereich'; if(!m.has(k)) m.set(k,[]); m.get(k).push(x); } return [...m.entries()]; }
  /* Zuletzt geöffnet: vorne einfügen, ohne Doppelte, höchstens n */
  function pushRecent(list,k,n){ return [k].concat((list||[]).filter(x=>x!==k)).slice(0,n||6); }
  /* Monatliche Kosten (Blatt Budget): gilt ein Posten im Monat m (Seriennummer Monatsanfang)? ab ≤ m, bis ≥ m */
  function budgetActive(x,m){ return (x.ab==null||x.ab<=m)&&(x.bis==null||m<=x.bis); }
  /* Summen für einen Monat. o.scen: 'lars' | 'mio' | 'haushalt' (seit 1.17.0) oder alt 'allein' (ohne Posten von Mio) | 'gemeinsam' (alles); o.verm: Zimmervermietung einrechnen;
     o.credit: {fb,kfw} = Kreditraten dieses Monats (statt der vollen Rate aus dem Budget). Rücklage zählt nicht als Abfluss. */
  /* Arbeitszeit (seit 1.7.0): Lars’ Gehalt im Budget gilt für 40 Std./Woche (Vertrag aufgestockt); Grundvertrag 35 Std. → linear 35/40 */
  const STD_FULL=40; const isSalary=x=>x&&x.art==='Einnahme'&&x.person==='Lars'&&(/gehalt/i.test(String(x.posten||''))||/^Sonderzahlungen Lars/.test(String(x.bereich||''))); // seit 1.8.2 auch Einzel-Sonderzahlungen
  /* Turnus „je Monat“ (seit 1.8.0): Beträge je Kalendermonat in Budget Spalten O–Z (Jan–Dez), z. B. Sonderzahlungen, saisonale Mieten */
  const JE_MONAT='je Monat'; const isSonder=x=>/^Sonderzahlungen/.test(String(x&&x.bereich||''));
  /* Fälligkeiten (seit 1.9.1): Turnus jährlich / vierteljährlich / halbjährlich; Budget Spalte AB „fällig am“ = „TT.MM.“, mehrere mit „/“.
     Geglättet zählt immer „pro Monat“ (Betrag ÷ 12 / 3 / 6); mit o.due zählt der volle Betrag im Fälligkeitsmonat (ohne Datum: geglättet). */
  const PERIODIC={'jährlich':12,'vierteljährlich':3,'halbjährlich':6}; const BU_DUE_COL=27;
  function parseDue(s){ const out=[]; String(s==null?'':s).split(/[\/;,]+/).forEach(p=>{ const m=p.trim().match(/^(\d{1,2})\.(\d{1,2})\.?$/); if(m){ const d=+m[1], mo=+m[2]; if(mo>=1&&mo<=12&&d>=1&&d<=31) out.push({d,m:mo}); } }); return out; }
  const isPeriodic=x=>!!PERIODIC[x&&x.turnus];
  function monthVal(x,m,o){ if(x.turnus===JE_MONAT){ const a=x.mv||[]; const v=a[toDate(m).getUTCMonth()]; return typeof v==='number'?v:0; }
    if(o&&o.due&&isPeriodic(x)){ const D=parseDue(x.faellig); if(D.length){ const mo=toDate(m).getUTCMonth()+1; return D.some(y=>y.m===mo)&&typeof x.betrag==='number'?x.betrag:0; } }
    return typeof x.mon==='number'?x.mon:0; }
  /* Kostenübersichten (seit 1.19.0): 'lars' | 'mio' = eigene Posten 100 % + Posten mit Person „gemeinsam“ zu 50 %;
     'gemeinsam' = alles von Lars und Mio, gemeinsame Posten 100 %. Lars + Mio = Gemeinsam. Alt: 'allein' = alles außer Mio. */
  const SCENES=[['lars','Lars'],['mio','Mio'],['gemeinsam','Gemeinsam']];
  /* seit 1.21.0: Monatlich/Jahreszahlungen zusätzlich „Gemeinsam ohne Neue Bergstraße“ = wie Gemeinsam, aber ohne Posten mit Bereich „Neue Bergstraße …“ (Geld-Überblick bleibt bei SCENES) */
  const NB_SCEN='gemeinsam-ohne-nb'; const isNB=x=>/^Neue Bergstra(ß|ss)e/i.test(String((x&&x.bereich)||'').trim());
  const BSCENES=[...SCENES,[NB_SCEN,'Gemeinsam ohne Neue Bergstraße']]; const isAllScen=s=>s==='gemeinsam'||s===NB_SCEN;
  function shareOf(x,scen){ const p=(x&&x.person)||''; if(scen==='gemeinsam') return 1; if(scen===NB_SCEN) return isNB(x)?0:1; if(scen==='allein'||scen==null) return p==='Mio'?0:1;
    if(p==='gemeinsam') return 0.5; if(scen==='lars') return p==='Mio'?0:1; if(scen==='mio') return p==='Mio'?1:0; return 0; }
  const scopeOk=(x,scen)=>shareOf(x,scen)>0;
  const sceneOf=v=>v==='allein'||v==='alles'||v==='beide'?'lars':v==='haushalt'?'gemeinsam':BSCENES.some(s=>s[0]===v)?v:'lars';
  /* zählt der Posten im Szenario? (gleiche Regeln wie budgetMonth) */
  const inScope=(x,m,o)=>!x.detail&&!(x.verm&&!o.verm)&&scopeOk(x,o.scen)&&budgetActive(x,m)&&!x.ruecklage;
  /* Fällige Zahlungen im Monat m: [{x,d,date,val}] nach Tag sortiert */
  function dueInMonth(rows,m,o){ o=o||{}; const t=toDate(m), mo=t.getUTCMonth()+1, y=t.getUTCFullYear(); const out=[];
    for(const x of rows){ if(!isPeriodic(x)||!inScope(x,m,o)||typeof x.betrag!=='number') continue; for(const D of parseDue(x.faellig)) if(D.m===mo){ const d=Math.min(D.d,new Date(Date.UTC(y,mo,0)).getUTCDate()); const sh=shareOf(x,o.scen); out.push({x,d,date:fromYMD(y,mo-1,d),share:sh,val:(x.art==='Einnahme'?x.betrag:-x.betrag)*sh}); } }
    return out.sort((a,b)=>a.d-b.d); }
  /* Fälligkeiten in den nächsten `days` Tagen ab heute (Seriennummer) */
  function dueSoon(rows,today,days,o){ o=Object.assign({scen:'gemeinsam',verm:true},o||{}); const t=toDate(today); const m0=fromYMD(t.getUTCFullYear(),t.getUTCMonth(),1); const out=[];
    for(const m of [m0,addMonths(m0,1)]) for(const z of dueInMonth(rows,m,o)) if(z.date>=today&&z.date<=today+days) out.push(z);
    return out.sort((a,b)=>a.date-b.date); }
  /* nächste Fälligkeit eines Postens ab Tag `from` (Seriennummer) oder null */
  function nextDue(x,from){ const D=parseDue(x&&x.faellig); if(!D.length) return null; const t=toDate(from); let best=null;
    for(let k=0;k<2;k++){ const y=t.getUTCFullYear()+k; for(const z of D){ const d=Math.min(z.d,new Date(Date.UTC(y,z.m,0)).getUTCDate()); const v=fromYMD(y,z.m-1,d); if(v>=from&&(best==null||v<best)) best=v; } }
    return best; }
  /* Jahresplan: n Monate ab start, je Monat die fälligen Posten und die Summe */
  function duePlan(rows,start,n,o){ o=Object.assign({scen:'gemeinsam',verm:true},o||{}); const out=[];
    for(let i=0;i<(n||12);i++){ const m=addMonths(start,i); const L=dueInMonth(rows,m,o); out.push({m,items:L,sum:L.reduce((a,z)=>a+z.val,0)}); } return out; }
  /* Jahres-/Quartalsposten ohne Datum, die in den 12 Monaten ab start zählen */
  function dueOpen(rows,start,o){ o=Object.assign({scen:'gemeinsam',verm:true},o||{});
    return rows.filter(x=>isPeriodic(x)&&!parseDue(x.faellig).length&&Array.from({length:12},(_,i)=>addMonths(start,i)).some(m=>inScope(x,m,o))); }
  /* Jahres-/Quartalsposten mit Datum, die im Monat m NICHT fällig sind, mit nächster Fälligkeit ab `from` */
  function dueElsewhere(rows,m,from,o){ o=o||{}; const mo=toDate(m).getUTCMonth()+1; const out=[];
    for(const x of rows){ if(!isPeriodic(x)||!inScope(x,m,o)) continue; const D=parseDue(x.faellig); if(!D.length||D.some(z=>z.m===mo)) continue; out.push({x,next:nextDue(x,from)}); }
    return out.sort((a,b)=>(a.next||9e9)-(b.next||9e9)); }
  /* die nächsten n Fälligkeiten ab heute (bis 13 Monate voraus) */
  function dueNext(rows,today,n,o){ const t=toDate(today); const m0=fromYMD(t.getUTCFullYear(),t.getUTCMonth(),1); const out=[];
    for(const p of duePlan(rows,m0,13,o)) for(const z of p.items) if(z.date>=today) out.push(z); return n?out.slice(0,n):out; }
  function budgetMonth(rows,m,o){ o=o||{}; const out={ein:0,aus:0,gahl:0,ruecklage:0,sonder:0,periodic:0,groups:[]}; const G=new Map();
    for(const x of rows){ if(x.detail) continue; if(x.verm&&!o.verm) continue; if(!scopeOk(x,o.scen)) continue; if(!budgetActive(x,m)) continue;
      const share=shareOf(x,o.scen); if(isPeriodic(x)&&x.art!=='Einnahme'&&!x.ruecklage&&typeof x.mon==='number') out.periodic+=x.mon*share; // Rücklage für Jahreszahlungen (geglättet)
      let v=monthVal(x,m,o); if(o.credit&&x.credit&&typeof o.credit[x.credit]==='number') v=o.credit[x.credit]; if(!v) continue;
      const std=isSalary(x)&&o.std&&o.std!==STD_FULL; if(std) v=(o.std===35&&typeof x.b35==='number')?x.b35:v*o.std/STD_FULL; // Arbeitszeit-Schalter: Wert aus Budget Spalte N (laut Abrechnung), sonst linear
      v*=share; const val=x.art==='Einnahme'?v:-v;
      if(isSonder(x)&&!x.ruecklage) out.sonder+=val;
      if(x.ruecklage) out.ruecklage+=v; else if(val>0) out.ein+=val; else { out.aus-=val; if(/^Gahlendorf/.test(x.bereich||'')) out.gahl-=val; }
      if(!G.has(x.bereich)) G.set(x.bereich,{bereich:x.bereich,sum:0,items:[]}); const g=G.get(x.bereich); g.items.push(Object.assign({},x,{val,share,std:std?o.std:undefined,stdSrc:std?(o.std===35&&typeof x.b35==='number'?'Abrechnung':'linear'):undefined})); if(!x.ruecklage) g.sum+=val; }
    out.groups=[...G.values()]; out.rest=out.ein-out.aus; return out; }
  /* Kreditraten eines Monats aus der Monatstabelle {Jahr*12+Monat:{fb,kfw}}; nach dem Tabellenende gilt der letzte Wert */
  function creditFor(map,m){ const d=toDate(m); const k=d.getUTCFullYear()*12+d.getUTCMonth(); if(map[k]) return map[k]; const all=Object.keys(map||{}).map(Number); const ks=all.filter(x=>x<k); if(ks.length) return map[Math.max(...ks)];
    return all.length?{fb:0,kfw:0,vor:true}:null; } // vor der ersten Auszahlung: noch keine Rate (seit 1.7.2 – vorher volle Rate)
  /* Navigation nach Bereichen (statt Blattliste). Schlüssel: Ansicht ('aufgaben'), 'blatt:<Name>' (Tabelle), 'bericht:<Name>' (Lesefassung), 'card:<Name>' (Karten) */
  /* Bereiche (seit 1.13.0, Konzept B aus dem Usability-Audit): je Bereich wenige Hauptpunkte; Tabellen-Blätter stehen nur noch unter Wissen → „Alle Blätter“ */
  const AREAS={
    heute:{label:'Heute',home:'start',items:[['start','Tagesliste'],['kal','Kalender'],['card:Fristen','Fristen',true],['suche','Suche',true]]},
    bauen:{label:'Bauen',home:'baustelle',items:[['baustelle','Baustelle'],['aufgaben','Aufgaben'],['material','Material'],['eigen','Eigenleistung',true],['card:Mängel','Mängel',true],['galerie','Fotos',true],['einkauf','Einkaufsliste',true],['card:Werkzeug','Werkzeug',true],['card:Balkenprüfung','Balkenprüfung',true],['elektro','Elektroplan']]},
    geld:{label:'Geld',home:'geld',items:[['geld','Überblick'],['monat','Monatlich'],['jahr','Jahreszahlungen'],['kosten','Renovierung'],['konten','Konten'],['planung','Planung'],['kredite','Kredite & Zahlungen'],['seite:Finanzen Überblick','Finanzen Überblick'],['seite:Finanzplan','Finanzplan (Rechenkern)'],['seite:Laufende Kosten','Laufende Kosten'],['seite:Heizungsvergleich','Heizungsvergleich'],['nebenkosten','Nebenkosten & Effizienz'],['seite:Vermietungskonzept','Vermietung']]},
    haus:{label:'Haus',home:'haus',items:[['haus','Überblick'],['card:Regelmäßige Wartung','Wartung'],['kontakte','Kontakte'],['card:Sicherheit & Notfall','Notfall'],['card:Behörden & Versorgung','Behörden & Versorger'],['bericht:Heizung Einstellung','Heizung'],['card:Einkaufen & Handwerk','Einkaufen & Handwerk'],['card:Mobilität','Mobilität'],['card:Familie & Gesundheit','Familie & Gesundheit'],['card:Freizeit','Freizeit'],['card:Natur & Garten','Natur & Garten'],['bericht:Fehmarn-Übersicht','Fehmarn']]},
    wissen:{label:'Wissen',home:'wissen',items:[['wissen','Wissensspeicher'],['dokumente','Dokumente (Dropbox)'],['entsch','Entscheidungen'],['card:Notizen','Notizen'],['archiv','Alle Blätter'],['einst','Einstellungen & Sicherung'],['pruef','Systemprüfung'],['log','Fehlerlog']]}
  };
  const AREA_ORDER=['heute','bauen','geld','haus','wissen'];
  /* Hauptpunkte je Bereich (immer sichtbar); der Rest steckt hinter „Weitere“ (seit 1.6.0) */
  const MAIN={heute:['start','kal'],bauen:['baustelle','aufgaben','material','elektro'], // Elektroplan seit 1.28.1 oben (Wunsch Lars)
    geld:['geld','monat','jahr','kosten','konten','planung','kredite'],haus:['haus','card:Regelmäßige Wartung','kontakte','card:Sicherheit & Notfall','card:Behörden & Versorgung'],
    wissen:['wissen','dokumente','entsch','card:Notizen','archiv','einst']};
  /* nächste laufende Nummer: 7 → 8, 'WA-09' → 'WA-10' (Breite bleibt) */
  function nextId(v){ if(typeof v==='number'&&Number.isInteger(v)) return v+1; const m=String(v==null?'':v).match(/^(.*?)(\d+)$/); if(!m||!m[1]) return null; const n=String(Number(m[2])+1); return m[1]+n.padStart(m[2].length,'0'); }
  /* Aufgaben gruppieren (seit 1.14.0): by = 'etappe' | 'gew'; Gruppen mit Zählern, natürlich sortiert, „ohne …“ zuletzt */
  function groupTasks(ts,by,T){ const lab=by==='gew'?'ohne Gewerk':'ohne Etappe'; const m=new Map();
    for(const x of ts||[]){ const k=String((by==='gew'?x.gew:x.etappe)||'').trim()||lab; if(!m.has(k)) m.set(k,[]); m.get(k).push(x); }
    const G=[...m.entries()].map(([key,items])=>({key,items,over:items.filter(x=>x.amp==='überfällig').length,prio1:items.filter(x=>x.prio===1).length,next:items.map(x=>x.due).filter(d=>typeof d==='number').sort((a,b)=>a-b)[0]??null}));
    return G.sort((a,b)=>(a.key===lab)-(b.key===lab)||a.key.localeCompare(b.key,'de',{numeric:true})); }
  /* Monatliche Budget-Zahlungen im Monat m (seit 1.15.0, Kalender): mit Tag (Spalte „fällig am“ = „15.“) einzeln, ohne Tag gesammelt */
  function monthlyDue(rows,m,o){ o=Object.assign({scen:'gemeinsam',verm:true},o||{}); const t=toDate(m), y=t.getUTCFullYear(), mo=t.getUTCMonth()+1, last=new Date(Date.UTC(y,mo,0)).getUTCDate(); const dated=[],undated=[];
    for(const x of rows||[]){ if(isPeriodic(x)||!inScope(x,m,o)) continue; const v=monthVal(x,m,o); if(!v) continue; const val=(x.art==='Einnahme'?v:-v)*shareOf(x,o.scen);
      const md=String(x.faellig==null?'':x.faellig).trim().match(/^(\d{1,2})\.?$/); if(md){ const d=Math.min(Math.max(1,+md[1]),last); dated.push({x,date:fromYMD(y,mo-1,d),val}); } else undated.push({x,val}); }
    return {dated:dated.sort((a,b)=>a.date-b.date),undated,sum:undated.reduce((a,z)=>a+z.val,0)}; }
  /* Agenda: Einträge {date,kind,title,…} → überfällig (date<T, außer noOver), Tage bis `to`, Monatsposten ohne Tag (monthOnly, date = Monatserster) */
  const AG_ORD={task:0,frist:1,wartung:2,zahlung:3,monat:4,ez:5};
  function agenda(items,T,to){ const over=[],days=new Map(),months=new Map(); const tm=fromYMD(toDate(T).getUTCFullYear(),toDate(T).getUTCMonth(),1);
    for(const z of items||[]){ if(typeof z.date!=='number') continue;
      if(z.monthOnly){ if(z.date>=tm&&z.date<=to){ if(!months.has(z.date)) months.set(z.date,[]); months.get(z.date).push(z); } continue; }
      if(z.date<T){ if(!z.noOver) over.push(z); continue; } if(z.date>to) continue; if(!days.has(z.date)) days.set(z.date,[]); days.get(z.date).push(z); }
    const so=(a,b)=>(AG_ORD[a.kind]??9)-(AG_ORD[b.kind]??9)||String(a.title).localeCompare(String(b.title),'de');
    const mk=M=>[...M.entries()].sort((a,b)=>a[0]-b[0]).map(([date,L])=>({date,items:L.sort(so)}));
    return {over:over.sort((a,b)=>a.date-b.date||so(a,b)),days:mk(days),months:mk(months)}; }

  /* Terminübersicht „Nächste 3 Wochen“ (seit 1.27.0) – App (Kalender, Startseite) und CLI (wbcli agenda, Morgen-Übersicht) nutzen dieselbe Logik */
  function isoWeek(serial){ const d=toDate(serial); const t=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate())); const wd=(t.getUTCDay()+6)%7; t.setUTCDate(t.getUTCDate()-wd+3);
    const y=t.getUTCFullYear(); const f=new Date(Date.UTC(y,0,4)); return {kw:1+Math.round(((t-f)/864e5-3+((f.getUTCDay()+6)%7))/7),year:y}; }
  function weekStart(serial){ const wd=(toDate(serial).getUTCDay()+6)%7; return serial-wd; }
  /* items: {date,kind:'task'|'frist'|'wartung'|'zahlung'|'monat'|'ez',title,…, anst?} · anstoss: offene Aufgaben mit „Spätestens anstoßen“ ≤ Ende, Fälligkeit danach */
  function weekPlan(items,T,days,anstoss){ days=days||21; const to=T+days-1; const over=[],weeks=new Map();
    for(const z of items||[]){ if(typeof z.date!=='number'||z.monthOnly) continue; if(z.date<T){ if(!z.noOver) over.push(z); continue; } if(z.date>to) continue;
      const ws=weekStart(z.date); if(!weeks.has(ws)) weeks.set(ws,[]); weeks.get(ws).push(z); }
    for(let ws=weekStart(T);ws<=to;ws+=7) if(!weeks.has(ws)) weeks.set(ws,[]);
    const so=(a,b)=>a.date-b.date||(AG_ORD[a.kind]??9)-(AG_ORD[b.kind]??9)||(((a.x||{}).prio||9)-((b.x||{}).prio||9))||String(a.title).localeCompare(String(b.title),'de');
    const W=[...weeks.entries()].sort((a,b)=>a[0]-b[0]).map(([ws,L])=>{ L.sort(so); const k=isoWeek(ws); return {start:ws,end:ws+6,from:Math.max(ws,T),to:Math.min(ws+6,to),kw:k.kw,year:k.year,current:ws<=T&&T<=ws+6,
      termine:L.filter(z=>z.kind==='frist'||z.kind==='wartung'),tasks:L.filter(z=>z.kind==='task'),zahl:L.filter(z=>z.kind==='zahlung'||z.kind==='monat'||z.kind==='ez'),count:L.length}; });
    const an=(anstoss||[]).filter(z=>typeof z.date==='number'&&z.date<=to).sort((a,b)=>a.date-b.date||(((a.x||{}).prio||9)-((b.x||{}).prio||9)));
    return {T,to,days,over:over.sort(so),weeks:W,anstoss:an,counts:{termine:W.reduce((a,w)=>a+w.termine.length,0),tasks:W.reduce((a,w)=>a+w.tasks.length,0),zahl:W.reduce((a,w)=>a+w.zahl.length,0),over:over.length,anstoss:an.length}}; }
  /* Baustelle: Fortschritt je Etappe (alle Aufgaben), nächste offene Schritte, Blockiertes */
  function etappenStats(ts,T,n){ n=n||3; const done=x=>x.st==='erledigt'||x.st==='entfällt'; const m=new Map();
    for(const x of ts||[]){ const k=String(x.etappe||'').trim()||'ohne Etappe'; if(!m.has(k)) m.set(k,[]); m.get(k).push(x); }
    const key=x=>{ const d=effDue(x); return [typeof d==='number'?d:9e9,x.prio||9,x.nr]; }; const cmp=(a,b)=>{ const A=key(a),B=key(b); return A[0]-B[0]||A[1]-B[1]||A[2]-B[2]; };
    return [...m.entries()].map(([k,L])=>{ const open=L.filter(x=>!done(x)).sort(cmp); const d=L.length-open.length;
      return {key:k,total:L.length,done:d,open:open.length,pct:L.length?Math.round(d/L.length*100):0,over:open.filter(x=>{ const e=effDue(x); return typeof e==='number'&&e<T; }).length,blocked:open.filter(x=>x.wartet).length,next:open.filter(x=>!x.wartet).slice(0,n)}; })
      .sort((a,b)=>(a.key==='ohne Etappe')-(b.key==='ohne Etappe')||a.key.localeCompare(b.key,'de',{numeric:true})); }
  /* Blätter hinter eigenen Ansichten – zählen nicht als „weitere Blätter“ */
  const VIEW_SHEETS={'Elektroplan':'elektro','Elektro Räume':'elektro','Elektro Pläne':'elektro','Balkenprüfung':'baustelle','Fristen':'kal','Regelmäßige Wartung':'haus','Werkzeug':'material','Mängel':'baustelle','Renovierungsplan':'aufgaben','Wissensspeicher':'wissen','Kontakte':'kontakte','Entscheidungen':'entsch','Einkaufsliste':'einkauf','Eigenleistung':'eigen','Kosten':'kosten','Förderung':'kosten','Kostenübersicht':'kosten','Nachweis Bank':'kosten'};
  /* Ampel einer Aufgabe nach dem gültigen Fälligkeitsdatum (seit 1.13.0: das Tagesdatum bestimmt) – überfällig nur, wenn das Datum erreicht ist */
  /* gültiges Datum einer Aufgabe: Tagesdatum (Spalte Z, „Tagesliste“) vor „fällig“ */
  function effDue(x){ return typeof x.own==='number'?x.own:(typeof x.due==='number'?x.due:null); }
  function ampFor(x,T){ const open=x.st==='offen'||x.st==='läuft'; if(!open) return x.amp||''; const d=effDue(x);
    if(typeof d==='number'&&d<T) return 'überfällig'; if(typeof d==='number'&&d===T) return 'jetzt anstoßen'; if(x.amp==='überfällig') return typeof d==='number'&&d-T<=14?'bald':'ok'; return x.amp||''; }
  function navSplit(area,items,cur){ const M=MAIN[area]||[]; const main=items.filter(x=>M.includes(x[0])||x[0]===cur); const more=items.filter(x=>!main.includes(x)&&x[2]!==true); return {main,more}; } /* Einträge mit drittem Element true: gehören zum Bereich, stehen aber nicht in der Leiste (Zugang über die Seite) */
  function areaOf(key){ for(const a of AREA_ORDER) if(AREAS[a].home===key||AREAS[a].items.some(x=>x[0]===key)) return a;
    const m=String(key).match(/^(?:blatt|bericht|card|seite):(.+)$/); if(m){ const n=m[1]; if(GELD_ROUTE[n]||GELD_PAGES.includes(n)) return 'geld'; for(const a of AREA_ORDER) if(AREAS[a].items.some(x=>x[0].replace(/^(blatt|bericht|card|seite):/,'')===n)) return a; }
    return 'wissen'; }
  /* Ziel beim Antippen eines Bereichs unten (seit 1.15.1): zuletzt besuchte Ansicht des Bereichs – aber nur, wenn sie noch zu diesem Bereich gehört
     (alte gespeicherte Ziele wie „bericht:Stand der Dinge“ oder „blatt:Gantt“ führten sonst nach Wissen) */
  function areaTarget(a,cur,last){ if(!AREAS[a]) return 'start'; if(a===cur||!last||areaOf(last)!==a) return AREAS[a].home; return last; }
  /* Blätter, die in keinem Bereich vorkommen → Archiv */
  function archiveSheets(names){ const used=new Set(); AREA_ORDER.forEach(a=>AREAS[a].items.forEach(x=>{ const m=x[0].match(/^(?:blatt|bericht|card|seite):(.+)$/); if(m) used.add(m[1]); })); Object.keys(GELD_ROUTE).forEach(n=>used.add(n)); GELD_PAGES.forEach(n=>used.add(n)); Object.keys(VIEW_SHEETS).forEach(n=>used.add(n)); return names.filter(n=>!used.has(n)); }
  /* Text sicher als HTML, Telefonnummern und Mails antippbar */
  function linkify(t){ const e=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    const re=/([\w.+-]+@[\w-]+\.[\w.-]+)|((?:\+49|0)\d[\d \/-]{4,}\d)/g; let out='',i=0,m; const s=String(t==null?'':t);
    while((m=re.exec(s))){ out+=e(s.slice(i,m.index)); if(m[1]) out+=`<a href="mailto:${e(m[1])}">${e(m[1])}</a>`; else { const tel=m[2].replace(/[^\d+]/g,''); out+=`<a href="tel:${tel}">${e(m[2])}</a>`; } i=m.index+m[0].length; }
    return out+e(s.slice(i)); }
  function backupName(d,ver){ const p=n=>String(n).padStart(2,'0'); return `Gahlendorf_Sicherung_${ver?ver+'_':''}${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`; }
  /* Fehlerlog: Text zum Kopieren/Teilen (neueste zuerst), Gerätedaten oben */
  function logText(entries,info,checks){ const L=(entries||[]).slice().reverse(); const head=Object.keys(info||{}).map(k=>k+': '+info[k]).join('\n');
    return 'Gahlendorf-App – Fehlerlog\n'+head+'\n'+(checks&&checks.length?'-'.repeat(40)+'\nSystemprüfung:\n'+healthText(checks)+'\n':'')+'-'.repeat(40)+'\n'+L.map(e=>`[${e.t}] ${String(e.lvl||'').toUpperCase()} ${e.area||''}: ${e.msg||''}${e.v?' (App '+e.v+', Ansicht '+(e.tab||'-')+', Rechenkern '+(e.eng||'-')+', Sync '+(e.sync||'-')+')':''}${e.x?'\n    '+String(e.x).replace(/\n/g,'\n    '):''}${e.bc?'\n    Zuvor: '+e.bc:''}`).join('\n'); }
  function logPush(list,entry,max){ const L=(list||[]).concat([entry]); return L.slice(Math.max(0,L.length-(max||300))); }
  /* Teilen (Web Share): Chrome/Android lässt NUR diese Dateitypen zu (Chromium share_service_impl.cc) –
     alles andere (.xlsx, .json, .gz, .zip) endet mit „NotAllowedError: Permission denied“, obwohl canShare() true meldet. */
  const SHARE_EXT=['avif','bmp','css','csv','ehtml','flac','gif','htm','html','ico','jfif','jpeg','jpg','m4a','m4v','mp3','mp4','mpeg','mpg','oga','ogg','ogm','ogv','opus','pdf','pjp','pjpeg','png','shtm','shtml','svg','svgz','text','tif','tiff','txt','wav','weba','webm','webp','xbm'];
  const SHARE_MIME=['application/pdf','audio/flac','audio/mp3','audio/mpeg','audio/ogg','audio/wav','audio/webm','audio/x-m4a','image/avif','image/bmp','image/gif','image/jpeg','image/png','image/svg+xml','image/tiff','image/webp','image/x-icon','image/x-ms-bmp','image/x-xbitmap','text/comma-separated-values','text/css','text/csv','text/html','text/plain','video/mp4','video/mpeg','video/ogg','video/webm'];
  function shareAllowed(name,type){ const ext=String(name||'').toLowerCase().split('.').pop(); return SHARE_EXT.includes(ext)&&SHARE_MIME.includes(String(type||'').toLowerCase().split(';')[0].trim()); }
  /* Systemprüfung */
  const REQUIRED_SHEETS=['Übersicht','Renovierungsplan','Kostenplan','Wissensspeicher','Entscheidungen','Fristen','Regelmäßige Wartung','Kontakte','Budget','Aenderungsprotokoll','Stand der Dinge','Werkzeug','Einkaufsliste'];
  function missingSheets(names){ const have=new Set(names||[]); return REQUIRED_SHEETS.filter(n=>!have.has(n)); }
  function formulaErrors(wb,max){ const list=[]; let n=0; for(const s of (wb&&wb.sheets)||[]) (s.val||[]).forEach((row,r)=>(row||[]).forEach((v,c)=>{ if(v&&typeof v==='object'&&'e' in v){ n++; if(list.length<(max||10)) list.push(s.name+' Z'+(r+1)+'/S'+(c+1)+': '+v.e); } })); return {n,list}; }
  const RANK={ok:0,info:0,warn:1,err:2};
  function healthWorst(checks){ let w='ok'; for(const c of checks||[]) if(RANK[c.st]>RANK[w]) w=c.st; return w; }
  function healthText(checks){ return (checks||[]).map(c=>(c.st==='err'?'✗':c.st==='warn'?'!':'✓')+' '+c.label+': '+c.detail).join('\n'); }
  function ageText(ms){ if(ms==null||!isFinite(ms)) return 'nie'; const m=Math.round(ms/60000); if(m<1) return 'gerade eben'; if(m<60) return 'vor '+m+' Min.'; const h=Math.round(m/60); if(h<48) return 'vor '+h+' Std.'; return 'vor '+Math.round(h/24)+' Tagen'; }
  /* Fehlerlog im Daten-Repo (je Gerät eine Datei) – damit Claude es lesen kann. Pfad passt zur Schreib-Freigabe des Workers (sheets/*.json),
     gehört aber NICHT zur Arbeitsmappe (steht nicht in meta.json → wird von App und wbcli beim Laden übergangen). */
  const devId=()=>Math.random().toString(36).slice(2,8).replace(/[^a-z0-9]/g,'x').padEnd(6,'x');
  const logPath=dev=>'sheets/app-log-'+String(dev||'x').toLowerCase().replace(/[^a-z0-9]/g,'')+'.json';
  const isLogPath=p=>/^sheets\/app-log-[a-z0-9]+\.json$/.test(String(p||''));
  function logFile(entries,info,checks,max){ const L=(entries||[]).slice(-(max||200)).map(e=>Object.assign({},e,{x:e.x?String(e.x).slice(0,1500):undefined}));
    return {format:'gahlendorf-app-log/1',updated:new Date().toISOString(),info:info||{},checks:checks||[],entries:L}; }
  /* Fehlermeldungen in Klartext mit nächstem Schritt (Rohtext bleibt im Fehlerlog) */
  function errText(msg,status){ const m=String(msg==null?'':msg); const st=Number(status)||Number((m.match(/HTTP (\d{3})/)||[])[1])||0;
    if(st===401||/\bkey\b|Schlüssel abgelehnt/i.test(m)) return 'Schlüssel abgelehnt – unter Wissen → Einstellungen Lese- und Schreib-Schlüssel prüfen.';
    if(st===403||/^path\b|\bpath /i.test(m)) return 'Der Sync-Server lässt diese Datei nicht zu – bitte Claude Bescheid geben (Fehlerlog).';
    if(st===413||/zu gro(ss|ß)/i.test(m)) return 'Zu groß zum Senden (viele Fotos?) – die App versucht es erneut; bleibt es, Claude fragen.';
    if(st===409||/stale base/i.test(m)) return 'Gleichzeitig wurde anderswo gespeichert – die App gleicht automatisch ab.';
    if(/Zeitüberschreitung|antwortet nicht|timeout/i.test(m)) return 'Der Sync-Server antwortet nicht – die App versucht es gleich erneut.';
    if(/Failed to fetch|NetworkError|nicht erreichbar|Load failed|internet/i.test(m)) return 'Keine Verbindung zum Sync-Server – Internet prüfen; die App versucht es erneut.';
    if(st>=500||/\b(tree|ref|blob|commit|new commit|raw) \d{3}\b/.test(m)) return 'GitHub oder der Sync-Server hat gerade ein Problem – die App versucht es gleich erneut.';
    if(/nicht mehr gefunden/.test(m)) return m+' – die Änderung wurde nicht übernommen.';
    return m; }
  /* Wiederholung nach Sendefehler: 30 s, 2, 5, 15 Min. (danach alle 15 Min.) */
  const retryDelay=n=>[30,120,300,900][Math.min(Math.max(0,n),3)]*1000;
  /* Suchtreffer Aufgaben: exakte Nr. zuerst, dann offen/läuft, dann der Rest (sonst Reihenfolge des Blatts) */
  function rankTasks(ts,q){ const qq=String(q||'').trim(); const rk=x=>String(x.nr)===qq?0:(x.st==='offen'||x.st==='läuft')?1:2; return ts.map((x,i)=>[x,i]).sort((a,b)=>rk(a[0])-rk(b[0])||a[1]-b[1]).map(a=>a[0]); }
  /* Sammelaktion: überfällige offene Aufgaben ab Prio p um n Tage verschieben (Liste der Nr.) */
  function bulkShift(ts,T,minPrio){ return (ts||[]).filter(x=>(x.st==='offen'||x.st==='läuft')&&typeof x.due==='number'&&x.due<T&&Number(x.prio)>=minPrio).map(x=>x.nr); }
  /* Schrittfolge: eine Aufgabe ist frühestens fällig, wenn ihre offenen Voraussetzungen („Abhängig von“) fällig sind.
     Setzt x.due = max(eigene Fälligkeit, Fälligkeit der offenen Voraussetzungen) und x.wartet = Nr. der spätesten Voraussetzung. */
  function propagateDue(ts){ const by=new Map(ts.map(x=>[x.nr,x])); const isOpen=x=>x&&(x.st==='offen'||x.st==='läuft');
    for(const x of ts){ x.dueSheet=x.due; x.deps=(String(x.dep||'').match(/\d+/g)||[]).map(Number).filter(n=>n!==x.nr); }
    for(let pass=0;pass<30;pass++){ let ch=false; for(const x of ts){ if(!isOpen(x)||typeof x.due!=='number') continue;
      for(const d of x.deps){ const y=by.get(d); if(isOpen(y)&&typeof y.due==='number'&&y.due>x.due){ x.due=y.due; x.wartet=d; ch=true; } } } if(!ch) break; }
    return ts; }
  /* Abhängigkeits-Prüfungen (seit 1.6.2 hier statt in Spalte J des Renovierungsplans – dort kosteten sie ~6 s je Statusänderung).
     Liefert {nr: [Hinweis, …]} – gleiche Regeln wie die frühere Tabellenformel. */
  function depHints(ts){ const by=new Map(); for(const x of ts) by.set(x.nr,(by.get(x.nr)||0)+1); const T=new Map(ts.map(x=>[x.nr,x])); const out={};
    const open=y=>y&&(y.st==='offen'||y.st==='läuft');
    for(const x of ts){ const raw=(String(x.dep||'').match(/\d+/g)||[]).map(Number); if(!raw.length) continue; const H=[]; const deps=[...new Set(raw.filter(n=>n!==x.nr))];
      const bad=raw.filter((n,i)=>n!==x.nr&&(!T.has(n)||raw.indexOf(n)!==i)); if(bad.length) H.push('Abhängigkeit unbekannt oder doppelt eingetragen: Nr. '+[...new Set(bad)].join(', ')+'.');
      if(x.st==='erledigt'){ const o=deps.filter(n=>open(T.get(n))); if(o.length) H.push('Erledigt, aber Vorgänger noch offen: Nr. '+o.join(', ')+'.'); }
      else if(x.st!=='entfällt'){ const ent=deps.filter(n=>T.get(n)&&T.get(n).st==='entfällt'); if(ent.length) H.push('Vorgänger Nr. '+ent.join(', ')+' entfällt – Ziel-Nr. eintragen.');
        if(typeof x.prio==='number'){ const p=deps.filter(n=>T.get(n)&&typeof T.get(n).prio==='number'&&T.get(n).prio>x.prio); if(p.length) H.push('Prio-Regel: Vorgänger Nr. '+p.join(', ')+' ist später eingestuft.'); }
        if(typeof x.etn==='number'){ const e=deps.filter(n=>{ const y=T.get(n); return open(y)&&typeof y.etn==='number'&&y.etn>x.etn; }); if(e.length) H.push('Etappen-Regel: Vorgänger Nr. '+e.join(', ')+' liegt in einer späteren Etappe.'); } }
      if(H.length) out[x.nr]=H; }
    return out; }
  /* Bereiche im Budget: Liste (Gahlendorf zuerst wie im Blatt) und Umbenennen (Budget Spalte A + gleichnamige Zeilen im Finanzen-Überblick) */
  function bereichList(rows){ const L=[]; for(const x of rows||[]){ const b=String(x.bereich||'').trim(); if(b&&!/^frei/.test(b)&&!L.includes(b)) L.push(b); } return L; }
  function renameBereich(old,neu,bud,fu){ old=String(old||'').trim(); neu=String(neu||'').trim().replace(/\s+/g,' ');
    if(!neu) return {err:'Bitte einen Namen eintragen'}; if(neu===old) return {err:'Name ist unverändert'}; if(/^frei/i.test(neu)) return {err:'„frei…“ ist für leere Zeilen reserviert'};
    const rows=(bud||[]).filter(x=>x.v===old).map(x=>({r:x.r,match:{c:0,v:old},cells:{0:neu}})); if(!rows.length) return {err:'Bereich nicht gefunden'};
    const fuRows=(fu||[]).filter(x=>x.v===old).map(x=>({r:x.r,match:{c:0,v:old},cells:{0:neu}}));
    const warn=[]; if((bud||[]).some(x=>x.v===neu)) warn.push('„'+neu+'“ gibt es schon – die Posten werden zusammengelegt.');
    if(/^Gahlendorf/.test(old)&&!/^Gahlendorf/.test(neu)) warn.push('Ohne „Gahlendorf“ am Anfang zählt der Bereich nicht mehr bei „davon Gahlendorf“.');
    if(!/^Gahlendorf/.test(old)&&/^Gahlendorf/.test(neu)) warn.push('Mit „Gahlendorf“ am Anfang zählt der Bereich ab jetzt bei „davon Gahlendorf“.');
    if(/\(Detail\)/.test(old)!==/\(Detail\)/.test(neu)) warn.push(/\(Detail\)/.test(old)?'Ohne „(Detail)“ zählen die Posten doppelt (sie sind schon in einer Summe enthalten).':'Mit „(Detail)“ zählen die Posten nicht mehr in der Monatsrechnung.');
    const vm=s=>/^Gahlendorf (Vermietung|Zimmermieten)/.test(s); if(vm(old)!==vm(neu)) warn.push(vm(old)?'Der Bereich hängt dann nicht mehr am Schalter „mit Vermietung“.':'Der Bereich hängt dann am Schalter „mit Vermietung“.');
    if((fu||[]).length&&!fuRows.length&&!/\(Detail\)/.test(old)) warn.push('Im Finanzen-Überblick gibt es keine Zeile mit diesem Namen – dort bleibt die Übersicht unverändert.');
    return {ops:[{op:'bulk',sheet:'Budget',rows,what:'Bereich umbenennen: '+old+' → '+neu}].concat(fuRows.length?[{op:'bulk',sheet:'Finanzen Überblick',rows:fuRows,what:'Bereich umbenennen (Überblick): '+old+' → '+neu}]:[]),n:rows.length,fu:fuRows.length,warn}; }
  /* Budget „+ Posten“: freie Zeile („frei …“) nehmen, sonst am Ende anhängen – höchstens bis Zeile 180 (seit 1.8.6; so weit rechnen Finanzplan und Finanzen-Überblick) */
  const BUDGET_MAX_ROW=180;
  function budgetSlot(freeR,nRows){ if(freeR>=0) return {mode:'free',r:freeR}; if(nRows>=BUDGET_MAX_ROW) return {err:'Budget ist bis Zeile '+BUDGET_MAX_ROW+' voll – bitte im Chat den Bereich erweitern lassen.'}; return {mode:'append',r:nRows}; }
  /* Budget: Bestätigung (Spalte AA = Datum), Automatik lösen, Entfernen (seit 1.8.1) */
  const BU_OK_COL=26; const budgetOwnCols=()=>[0,1,2,3,4,5,7,8,9,10,11].concat(Array.from({length:12},(_,i)=>14+i),[BU_DUE_COL]);
  function todaySerial(d){ d=d||new Date(); return Math.round((Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())-Date.UTC(1899,11,30))/864e5); }
  function budgetUnlink(pairs,note,link,dstr){ const cells={}; for(const [c,v] of pairs) cells[c]=(v===''||v===undefined)?null:v; const src=link||'verknüpftes Blatt';
    cells[11]=((cells[11]!=null?String(cells[11]):note)||'').replace(/\s*$/,'')+(note||cells[11]?' | ':'')+'Automatik gelöst '+dstr+' (vorher aus: '+src+') – Wert eingefroren, jetzt von Hand gepflegt'; cells[12]=null; return cells; }
  function budgetClear(){ const cells={0:'frei (neuer Posten)'}; for(const c of budgetOwnCols()) if(c) cells[c]=null; cells[12]=null; cells[13]=null; cells[BU_OK_COL]=null; return cells; }
  /* Schutz vor Überschreiben (seit 1.8.3): Vor dem Senden prüfen, ob sich EINGABEN in Blättern/Zeilen geändert haben, die keine
     ungesendete Änderung (journal) berührt. Das passiert nur, wenn der lokale Stand älter ist als die Repo-Basis (z. B. App
     während eines Abgleichs geschlossen) – dann würden neuere Repo-Änderungen (anderes Gerät, Claude) überschrieben. */
  const STALE_FREE=['Aenderungsprotokoll'];
  function opScope(ops){ const sc={}; let all=false; const whole=n=>{ sc[n]='*'; }; const rows=(n,rs)=>{ if(sc[n]==='*') return; const a=sc[n]||(sc[n]=new Set()); rs.forEach(r=>a.add(r)); };
    for(const o of ops||[]){ if(!o) continue; const k=o.op;
      if(k==='version'){ all=true; continue; } if(k==='ws'){ whole('Wissensspeicher'); continue; } if(k==='task'){ ['Renovierungsplan','Kostenplan','Wissensspeicher'].forEach(whole); continue; }
      if(k==='foto'){ whole('meta'); continue; }
      if(!o.sheet){ all=true; continue; }
      if(k==='row'||o.key!=null) { whole(o.sheet); continue; }
      if(k==='bulk'){ if((o.rows||[]).some(x=>x.key!=null||typeof x.r!=='number')) whole(o.sheet); else rows(o.sheet,o.rows.map(x=>x.r)); continue; }
      if(typeof o.r==='number') rows(o.sheet,[o.r]); else whole(o.sheet); }
    return {all,sc}; }
  function inpRows(t){ try{ const j=JSON.parse(t); return {name:j.name,inp:j.k||j.inp||[],frm:JSON.stringify([j.frm||null,j.tmpl||null])}; }catch(e){ return null; } } // Blattdatei: k = Eingaben (Konstanten), frm/tmpl = Formeln
  const rowKey=r=>{ const a=(r||[]).slice(); while(a.length&&(a[a.length-1]==null||a[a.length-1]==='')) a.pop(); return JSON.stringify(a); };
  function staleCheck(baseTexts,texts,ops){ const {all,sc}=opScope(ops); if(all) return []; const out=[];
    for(const p in texts){ if(!/^sheets\//.test(p)||isLogPath(p)) continue; const a=baseTexts&&baseTexts[p]; const b=texts[p]; if(a==null||a===b) continue;
      const A=inpRows(a), B=inpRows(b); if(!A||!B) continue; const n=B.name; if(STALE_FREE.includes(n)||sc[n]==='*') continue; const allowed=sc[n];
      const L=Math.max(A.inp.length,B.inp.length); const bad=[]; for(let r=0;r<L;r++){ if(rowKey(A.inp[r])!==rowKey(B.inp[r])&&!(allowed&&allowed.has(r))) bad.push(r+1); }
      if(!allowed&&A.frm!==B.frm) bad.unshift('Formeln');
      if(bad.length) out.push({path:p,sheet:n,rows:bad.slice(0,10),n:bad.length}); }
    return out; }

  /* Geld ohne Tabellen (seit 1.9.0): jedes Blatt des Bereichs Geld hat eine Seite im Weblayout.
     GELD_ROUTE = Blatt → eigene Ansicht; GELD_PAGES = Blatt → automatische Seite 'seite:<Blatt>'.
     geldRoute(key) lenkt 'blatt:'/'bericht:'/'card:' dieser Blätter um – eine Tabelle wird dafür nie geöffnet. */

  /* Nebenkosten & Effizienz (seit 1.26.0): Blatt → Modell für die eigene Ansicht (Stufen-Vergleich, Aufschlüsselung, Effizienzklasse, Amortisation) */
  const NK_SHEET='Nebenkosten & Effizienz';
  const NK_CLASSES=[['A+',30],['A',50],['B',75],['C',100],['D',130],['E',160],['F',200],['G',250],['H',Infinity]];
  function nkNum(v){ if(typeof v==='number') return v; const t=String(v==null?'':v).replace(/[≈ca.\s€]/g,'').replace(/\./g,''); if(!t||/^[–-]$/.test(t)) return 0; const m=t.match(/^(\d+(?:,\d+)?)(?:[–-](\d+(?:,\d+)?))?/); if(!m) return 0; const a=Number(m[1].replace(',','.')), b=m[2]?Number(m[2].replace(',','.')):a; return (a+b)/2; }
  function nkGroup(name){ const n=String(name).toLowerCase(); if(/heizöl|wärmepumpe$|strom wärmepumpe|brennholz|umwälzpumpe/.test(n)) return 'Heizen'; if(/haushaltsstrom/.test(n)) return 'Haushaltsstrom'; if(/versicherung|haftpflicht/.test(n)) return 'Versicherungen'; return 'Gebühren & Wartung'; }
  const NK_GROUPS=['Heizen','Haushaltsstrom','Versicherungen','Gebühren & Wartung'];
  function nkClass(t){ const m=String(t||'').match(/A\+|[A-H]/); return m?m[0]:''; }
  function nkModel(rows){ rows=rows||[]; const cell=(r,c)=>{ const v=(rows[r]||[])[c]; return v==null?'':v; };
    const hi=rows.findIndex(r=>String((r||[])[0]).trim()==='Posten'); if(hi<0) return null;
    const head=rows[hi]; const stages=[]; for(let c=1;c<head.length;c++){ const h=String(head[c]||'').trim(); if(!h||/^hinweis$/i.test(h)) continue; stages.push({c,name:h}); }
    const hc=head.findIndex(h=>/^hinweis$/i.test(String(h||'').trim()));
    const out={title:String(cell(0,0)),stages,klasse:[],posten:[],summe:[],extra:null,gesamt:[],amort:[],fazit:'',klasseHint:''};
    let r=hi+1; for(;r<rows.length;r++){ const n=String(cell(r,0)).trim(); if(!n) break; const vals=stages.map(s=>({t:cell(r,s.c),v:nkNum(cell(r,s.c))})); const hint=hc>=0?String(cell(r,hc)):'';
      if(/^effizienzklasse/i.test(n)){ out.klasse=stages.map(s=>({t:String(cell(r,s.c)),k:nkClass(cell(r,s.c))})); out.klasseHint=hint; continue; }
      if(/^summe/i.test(n)){ out.summe=vals; continue; } if(/^gesamt/i.test(n)){ out.gesamt=vals; continue; }
      if(/^\+/.test(n)){ out.extra={name:n.replace(/^\+\s*/,''),vals}; continue; }
      out.posten.push({name:n,group:nkGroup(n),vals,hint}); }
    if(!out.summe.length) out.summe=stages.map((s,i)=>({t:'',v:out.posten.reduce((a,p)=>a+p.vals[i].v,0)}));
    const ai=rows.findIndex((x,i)=>i>r&&String((x||[])[0]).trim()==='Maßnahme');
    if(ai>=0){ const H=rows[ai].map(x=>String(x||'').trim()); const col=re=>H.findIndex(h=>re.test(h));
      const C={eig:col(/eigenanteil/i),ers:col(/ersparnis/i),am:col(/amortisation/i),ein:col(/einsparung/i),wann:col(/wann/i),hint:col(/hinweis/i)};
      for(let k=ai+1;k<rows.length;k++){ const n=String(cell(k,0)).trim(); if(!n) continue; const g=c=>c>=0?String(cell(k,c)):'';
        if(/^gesamtbild/i.test(n)){ out.fazit=g(C.hint); continue; }
        const am=g(C.am); const m=am.match(/(\d+)\s*(?:[–-]\s*(\d+))?\s*(\+)?/); const jmin=m?Number(m[1]):null, jmax=m?(m[2]?Number(m[2]):(m[3]?40:Number(m[1]))):null;
        out.amort.push({name:n,eig:g(C.eig),ers:g(C.ers),jahre:am,jmin,jmax,einsp:g(C.ein),wann:g(C.wann),hint:g(C.hint)}); } }
    return out; }
  const GELD_ROUTE={'Budget':'monat','Kostenplan':'kosten','Konto Ist':'konten','Konto Ist Mio':'konten','Konto Neue Bergstraße':'konten','Liquidität':'planung','Einmalzahlungen & Kredite':'kredite','Nebenkosten & Effizienz':'nebenkosten'};
  const GELD_PAGES=['Kosten','Förderung','Kostenübersicht','Nachweis Bank','Finanzen Überblick','Finanzplan','Laufende Kosten','Heizungsvergleich','Vermietungskonzept'];
  const KONTEN=['Konto Ist','Konto Ist Mio','Konto Neue Bergstraße'];
  function geldRoute(key){ const m=String(key).match(/^(?:blatt|bericht|card|seite):(.+)$/); if(!m) return key; const n=m[1]; if(GELD_ROUTE[n]) return GELD_ROUTE[n]; if(GELD_PAGES.includes(n)) return 'seite:'+n; return key; }
  const isDateSerial=x=>typeof x==='number'&&x>40000&&x<60000;
  /* Blatt in Abschnitte zerlegen (für die automatische Seite).
     rows: [{r, cells:[{c,t,v,num,b,hdr,inp,f}]}] – nur sichtbare Zeilen, leere Zeilen mit cells:[].
     Ergebnis: [{type:'title',text}|{type:'note',text}|{type:'kv',rows:[{r,label,cells}]}
               |{type:'list',hdrR,cols:[{c,name}],rows:[{r,cells}|{group}]}|{type:'months',…wie list, xCol}] */
  function sheetSections(rows){ const out=[]; let list=null, kv=null;
    const txt=x=>String(x.t==null?'':x.t).trim();
    const closeKv=()=>{ if(kv){ out.push(kv); kv=null; } };
    const closeList=()=>{ if(!list) return; const items=list.rows.filter(x=>x.cells); const minC=Math.min(...items.map(x=>x.cells[0].c)); if(items.length&&minC<list.cols[0].c) list.cols.unshift({c:minC,name:''}); const xc=list.cols[0].c;
      const dated=items.filter(x=>{ const f=x.cells.find(y=>y.c===xc); return f&&isDateSerial(f.v); }).length;
      if(items.length&&dated>=6&&dated>=items.length*0.8){ list.type='months'; list.xCol=xc; list.rows=items; }
      if(list.rows.length) out.push(list); list=null; };
    const close=()=>{ closeList(); closeKv(); };
    const isHeader=(cells,next)=>cells.length>=3&&cells.every(x=>!x.num&&txt(x)!==''&&txt(x).length<=60)&&(cells.some(x=>x.b||x.hdr)||cells.every(x=>txt(x).length<=40))&&!!next&&next.cells.length>=2&&!(next.cells.length===1);
    for(let i=0;i<rows.length;i++){ const R=rows[i], cells=(R.cells||[]).filter(x=>txt(x)!==''); if(!cells.length){ close(); continue; }
      if(cells.length===1){ const t=txt(cells[0]);
        if(list&&t.length<=60){ list.rows.push({group:t,r:R.r}); continue; }
        close(); const title=(cells[0].b||cells[0].hdr||t.length<60)&&!/[.:;]$/.test(t)&&t.length<90; out.push({type:title?'title':'note',text:t,r:R.r}); continue; }
      let next=null; for(let j=i+1;j<rows.length&&j<=i+2;j++){ const nc=(rows[j].cells||[]).filter(x=>txt(x)!==''); if(nc.length){ next={cells:nc}; break; } }
      if(isHeader(cells,next)){ close(); list={type:'list',hdrR:R.r,cols:cells.map(x=>({c:x.c,name:txt(x)})),rows:[]}; continue; }
      if(list){ list.rows.push({r:R.r,cells}); continue; }
      if(!kv) kv={type:'kv',rows:[]}; const first=cells[0];
      kv.rows.push(first.num?{r:R.r,label:'',cells}:{r:R.r,label:txt(first),labelC:first.c,cells:cells.slice(1)}); }
    close(); return out; }
  /* Kontoblatt (Konto Ist …): Kopfzeile „Kategorie“, Monatsspalten „Jan 26“, Gruppenzeilen, Plan-Spalte */
  function kontoModel(rows){ let h=null; for(const R of rows){ const f=(R.cells||[])[0]; if(f&&/^Kategorie/.test(String(f.t))){ h=R; break; } } if(!h) return null;
    const months=[], extra=[]; let plan=null; h.cells.forEach(x=>{ const t=String(x.t).trim(); if(/^[A-ZÄÖÜ][a-zäöü]{2}\.? ?\d{2}\*?$/.test(t)) months.push({c:x.c,name:t}); else if(/^Plan/.test(t)) plan=x.c; else if(x.c!==h.cells[0].c) extra.push({c:x.c,name:t}); });
    const groups=[]; let g=null; for(const R of rows){ if(R.r<=h.r) continue; const cells=R.cells||[]; if(!cells.length){ if(groups.length||g) break; continue; }
      const nonEmpty=cells.filter(x=>String(x.t).trim()!==''); if(nonEmpty.length===1&&nonEmpty[0].c===h.cells[0].c){ g={name:String(nonEmpty[0].t),items:[]}; groups.push(g); continue; }
      if(!g){ g={name:'',items:[]}; groups.push(g); } g.items.push({r:R.r,name:String((cells.find(x=>x.c===h.cells[0].c)||{}).t||'')}); }
    return {hdrR:h.r,nameC:h.cells[0].c,plan,months,extra,groups}; }
  /* Renovierung (seit 1.10.0, Variante B): ein Bereich mit Plan, Angebote & Belege, Förderung & Nachweis, Geblockt & Finanzierung.
     Die Blätter Kosten, Förderung, Kostenübersicht und Nachweis Bank stehen nicht mehr einzeln in der Geld-Leiste, sondern als Reiter in „Renovierung“. */
  const KT=[['plan','Plan'],['belege','Belege'],['foerd','Förderung'],['block','Geblockt']];
  const ART_RANK={'Rechnung':4,'Auftrag':3,'Angebot':2,'Schätzung':1};
  /* bester Kostenstand je Aufgabe aus dem Blatt Kosten: Rechnung vor Auftrag vor Angebot vor Schätzung; gestrichene zählen nicht */
  function costSource(rows){ const m={}; for(const x of rows||[]){ const k=Number(x.nr); if(x.nr==null||x.nr===''||isNaN(k)||x.gestrichen) continue;
      const g=m[k]||(m[k]={art:null,rank:0,items:[]}); g.items.push(x); const rk=ART_RANK[x.art]||0; if(rk>g.rank){ g.rank=rk; g.art=x.art; } } return m; }
  /* Quartal sortierbar machen: Q4/2026 < Q1/2027 < 2028+ < ohne Quartal */
  function quarterOrder(w){ const m=String(w||'').match(/^Q(\d)\/(\d{4})$/); if(m) return Number(m[2])*10+Number(m[1]); const y=String(w||'').match(/^(\d{4})\+$/); if(y) return Number(y[1])*10+9; return 1e6; }
  /* Kostenplan als Zeitplan: aktive Maßnahmen nach Quartal gruppiert, Erledigtes/Entfallenes/Abgewähltes getrennt.
     filt: 'ja' (eingeplant), 'spaeter', 'offen' (ja + später), 'alle' */
  function kpModel(items,o){ o=o||{}; const q=String(o.q||'').toLowerCase().trim(); const f=o.filt||'ja';
    const done=x=>x.status==='erledigt'||x.status==='entfällt'||x.ein==='nein';
    const hit=x=>!q||String(x.nr)===q||String(x.titel||'').toLowerCase().includes(q)||String(x.hinweis||'').toLowerCase().includes(q);
    const keep=x=>f==='alle'||(f==='ja'&&x.ein==='ja')||(f==='spaeter'&&x.ein==='später')||(f==='offen'&&(x.ein==='ja'||x.ein==='später'));
    const act=(items||[]).filter(x=>hit(x)&&!done(x)&&keep(x)); const fertig=(items||[]).filter(x=>hit(x)&&done(x));
    const G=new Map(); for(const x of act){ const k=x.wann||'ohne Quartal'; if(!G.has(k)) G.set(k,{wann:k,items:[],sum:0}); const g=G.get(k); g.items.push(x); if(typeof x.kosten==='number') g.sum+=x.kosten; }
    const groups=[...G.values()].sort((a,b)=>quarterOrder(a.wann)-quarterOrder(b.wann));
    return {groups,fertig,count:act.length,sum:groups.reduce((a,g)=>a+g.sum,0)}; }
  /* Geblockte Kosten (seit 1.11.0 zentral unter Renovierung → Geblockt): je Posten eine Zeile in „Einmalzahlungen & Kredite“
     mit G = Kostenblock, H = Art, I = bezahlt am. Keine eigene Rücklage mehr: geblockt = Summe aller Posten (Unbekanntes = Posten „Reserve“). */
  const BLOCK_ART=['Anwalt','Gericht','Gutachter','Steuer','Stützzahlung','Wohnen','Reserve','Sonstiges'];
  const EZ_MAX_ROW=102; // letzte Zeile (0-basiert), die der Finanzplan aus „Einmalzahlungen & Kredite“ spiegelt
  function blockModel(rows,today,name){ name=name||blockName(rows); const num=x=>typeof x==='number';
    const items=(rows||[]).filter(x=>String(x.block||'').trim()===name).map(x=>Object.assign({},x,{betrag:Math.abs(Number(x.betrag)||0),paid:num(x.bezahlt),faellig:!num(x.bezahlt)&&num(x.monat)&&x.monat<=today}))
      .sort((a,b)=>(num(a.monat)?a.monat:9e9)-(num(b.monat)?b.monat:9e9));
    const sum=f=>items.filter(f).reduce((a,x)=>a+x.betrag,0); const summe=sum(()=>true), bezahlt=sum(x=>x.paid);
    const next=items.find(x=>!x.paid&&x.betrag>0&&num(x.monat))||null;
    return {name,items,summe,bezahlt,offen:summe-bezahlt,geblockt:summe,next}; }
  /* Name des Kostenblocks steht nur in den Daten (Spalte G) – nie im Code (öffentliches Repo) */
  function blockName(rows){ const x=(rows||[]).find(y=>String(y.block||'').trim()); return x?String(x.block).trim():'Geblockt'; }
  /* erste freie Zeile im Zahlungsteil (A–C leer, keine Formel) zwischen Kopf und EZ_MAX_ROW, sonst -1 */
  function ezFreeRow(cells,hz,max){ max=max==null?EZ_MAX_ROW:max; for(let r=hz+1;r<=max;r++){ const x=cells[r]||[]; if([0,1,2].every(c=>x[c]==null||x[c]==='')) return r; } return -1; }
  /* Geld-Überblick „Drei Fragen“ (seit 1.12.0): reicht es diesen Monat? · reicht es bis zum Ziel? · wie steht das Projekt? */
  const NOTGROSCHEN=10000;
  /* Achse mit „runden“ Schritten 1/2/2,5/5 × 10^k, ca. n Teilstriche, 0 immer enthalten */
  function niceScale(lo,hi,n){ n=n||5; lo=Math.min(0,lo); hi=Math.max(0,hi); if(hi===lo) hi=lo+1; const raw=(hi-lo)/n, p=Math.pow(10,Math.floor(Math.log10(raw)));
    const step=[1,2,2.5,5,10].map(f=>f*p).find(x=>x>=raw); return {lo:Math.floor(lo/step)*step,hi:Math.ceil(hi/step)*step,step}; }
  /* Monatsreste (Budget) auswerten: Minusmonate, erster Minusmonat, Summe der ersten 12 Monate */
  function restStats(list){ const neg=(list||[]).filter(x=>x.rest<0); const s12=(list||[]).slice(0,12).reduce((a,x)=>a+x.rest,0);
    return {neg:neg.map(x=>x.m),count:neg.length,first:neg.length?neg[0].m:null,min:neg.length?Math.min(...neg.map(x=>x.rest)):null,sum12:s12}; }
  /* Geld-Überblick (seit 1.19.0): dieselben drei Sichten wie Monatlich */
  const GSIGHTS=SCENES; const gsightOf=v=>{ const s=sceneOf(v); return s===NB_SCEN?'gemeinsam':s; }; const budgetScen=s=>s;
  /* Einmalzahlung zählt in der Sicht? Nur Schalter leer/„alles“ (nicht „gestreckt“, „Unterhalt“ …); Person wie im Budget */
  function ezShare(x,s){ if(x.schalter!=null&&x.schalter!==''&&x.schalter!=='alles') return 0; return shareOf({person:x.person||'Lars'},s); }
  const ezForSight=(x,s)=>ezShare(x,s)>0;
  /* Kontostand je Monat: Startstand + Monatsrest (Budget) + Einmalzahlungen der Sicht, kumuliert */
  function kontoSeries(months,rests,ez,sight,start){ let k=typeof start==='number'?start:0;
    return months.map((m,i)=>{ const nx=addMonths(m,1); const e=(ez||[]).filter(x=>typeof x.m==='number'&&x.m>=m&&x.m<nx&&typeof x.val==='number').reduce((a,x)=>a+x.val*ezShare(x,sight),0); const r=rests[i]||0; k+=r+e; return {m,rest:r,einm:e,konto:k}; }); }
  /* Kopfsatz mit Gesamtampel. o = {minG,minGm,minA,minAm,negA,negG,puffer,ng} – Monatswerte als Datums-Seriennummer, fmt/mon = Formatierer */
  function geldHeadline(o,fmt,mon){ const ng=o.ng==null?NOTGROSCHEN:o.ng; const P=[]; let lvl='ok'; const up=l=>{ if(l==='bad'||(l==='warn'&&lvl==='ok')) lvl=l; };
    for(const [k,m,lab] of [['minG','minGm',o.labG||'gemeinsam'],['minA','minAm',o.labA||'Lars (eigenes Konto)']]){ const v=o[k]; if(typeof v!=='number') continue;
      if(v<0){ up('bad'); P.push(`Kontostand ${lab} fällt ins Minus: ${fmt(v)} (${mon(o[m])})`); } else if(v<ng){ up('warn'); P.push(`Kontostand ${lab} unter Notgroschen: tiefster Stand ${fmt(v)} (${mon(o[m])})`); } }
    if(o.negA&&o.negA.count){ up('warn'); P.push(`Monatsrest ${o.labA||'Lars'} in ${o.negA.count} von 24 Monaten im Minus, erstmals ${mon(o.negA.first)} (bis ${fmt(o.negA.min)})`); }
    if(o.negG&&o.negG.count){ up('warn'); P.push(`Monatsrest ${o.labG||'gemeinsam'} in ${o.negG.count} Monaten im Minus, erstmals ${mon(o.negG.first)}`); }
    if(typeof o.puffer==='number'){ if(o.puffer<0){ up('bad'); P.push(`Renovierung: Lücke ${fmt(o.puffer)}`); } else if(o.puffer<ng){ up('warn'); P.push(`Renovierung: Puffer nur ${fmt(o.puffer)} (unter Notgroschen)`); } }
    const title=lvl==='ok'?'Das Geld reicht: kein Minusmonat, Kontostand und Renovierungspuffer über dem Notgroschen.':lvl==='bad'?'Achtung: Es reicht nicht überall.':'Es reicht – aber knapp.';
    return {level:lvl,title,points:P}; }
  /* Nächste Zahlungen/Fristen zusammenführen: nur innerhalb [from, to], nach Datum sortiert */
  function geldNext(items,from,to){ return (items||[]).filter(x=>typeof x.date==='number'&&x.date>=from&&x.date<=to).sort((a,b)=>a.date-b.date||String(a.title).localeCompare(String(b.title))); }

  /* ============================== Elektroplanung (seit 1.24.0) ==============================
     Blätter im Daten-Repo: „Elektroplan“ (eine Zeile je Elektropunkt), „Elektro Räume“ (Raum-Assistent + Lage im Grundriss), „Elektro Pläne“ (Grundrissbild je Geschoss).
     Steckdosen-Richtwerte: RAL-RG 678 / DIN 18015-2 (Ausstattungswert 1 = Mindestausstattung, 2 = Standard, 3 = Komfort);
     Licht- und Kommunikationsanschlüsse sind Orientierungswerte (SCHÄTZUNG), keine Normtabelle. */
  const EL_SHEET='Elektroplan', EL_ROOMS='Elektro Räume', EL_PLANS='Elektro Pläne';
  const EL_COL={id:0,gesch:1,raum:2,wand:3,abst:4,hoehe:5,art:6,fach:7,zweck:8,kreis:9,leitung:10,bestand:11,ausf:12,status:13,x:14,y:15,quelle:16,bem:17};
  const EL_HDR=['ID','Geschoss','Raum','Wand','Abstand ab Ecke (m)','Höhe (cm)','Art','Fach/Anzahl','Zweck / Gerät','Stromkreis','Leitung','Bestand/neu','Ausführung','Status','X (Plan)','Y (Plan)','Quelle','Bemerkung'];
  const ER_COL={code:0,name:1,gesch:2,flaeche:3,typ:4,stufe:5,tueren:6,betten:7,afl:8,geraete:9,tv:10,tisch:11,lan:12,uebernommen:13,bem:14,x:15,y:16,w:17,h:18};
  const ER_HDR=['Code','Raum','Geschoss','Fläche (m²)','Raumtyp','Ausstattung (1–3)','Türen','Betten','Arbeitsfläche Küche (m)','Geräte (Komma-Liste)','TV (ja/nein)','Schreibtisch (ja/nein)','LAN (ja/nein)','Assistent übernommen','Bemerkung','X (Plan)','Y (Plan)','Breite (Plan)','Höhe (Plan)'];
  /* Arten: k = Kürzel (Symbol), dose = zählt als Unterputzdose, licht/sd/iuk = zählt für die Raumprüfung, h = Standardhöhe (cm) */
  const EL_ARTEN=[
    {k:'SD',name:'Steckdose',sd:1,dose:1,h:30},{k:'SDA',name:'Steckdose über Arbeitsplatte',sd:1,dose:1,h:115},{k:'SDG',name:'Geräteanschluss (Steckdose, eigener Kreis)',dose:1,h:30},
    {k:'H4',name:'Herd/Kochfeld 400 V (Anschlussdose)',dose:1,h:30},{k:'AP',name:'Auslass Gerät fest (Lüfter, Boiler, Heizung)',dose:1,h:220},
    {k:'L',name:'Lichtauslass Decke',licht:1,dose:1,h:'Decke'},{k:'LW',name:'Lichtauslass Wand',licht:1,dose:1,h:200},
    {k:'S',name:'Schalter (Aus)',dose:1,h:105},{k:'W',name:'Wechselschalter',dose:1,h:105},{k:'K',name:'Kreuzschalter',dose:1,h:105},{k:'T',name:'Taster',dose:1,h:105},{k:'BM',name:'Bewegungsmelder',dose:1,h:220},
    {k:'LAN',name:'Netzwerkdose (LAN)',iuk:1,dose:1,h:30},{k:'TV',name:'TV/SAT-Dose',iuk:1,dose:1,h:30},{k:'LR',name:'Leerrohr (Reserve)',iuk:1,dose:1,h:30},
    {k:'RM',name:'Rauchwarnmelder',h:'Decke'},{k:'CO',name:'CO-Melder',h:150},{k:'AS',name:'Außensteckdose IP44',sd:1,dose:1,h:40},{k:'AL',name:'Außenleuchte',licht:1,dose:1,h:200},
    {k:'V',name:'Verteiler / Unterverteilung',h:150},{k:'NW',name:'Netzwerkschrank/Router',iuk:1,h:150},{k:'X',name:'Sonstiges',dose:1,h:30}];
  const EL_ART=Object.fromEntries(EL_ARTEN.map(a=>[a.k,a]));
  const elArtOf=v=>{ const t=String(v==null?'':v).trim(); if(EL_ART[t]) return EL_ART[t]; const m=EL_ARTEN.find(a=>a.name===t||a.name.toLowerCase().startsWith(t.toLowerCase())&&t.length>=4); return m||null; };
  const EL_STATUS=['geplant','geschlitzt','Dose gesetzt','Leitung gezogen','angeschlossen','geprüft','entfällt'];
  const EL_WAND=['N','O','S','W','Decke','Boden'];
  const EL_TYPEN=[['wohn','Wohn-/Esszimmer'],['schlaf','Schlaf-/Kinder-/Gästezimmer'],['arbeit','Arbeitszimmer'],['kueche','Küche'],['bad','Bad'],['wc','WC'],['flur','Flur/Diele'],['hwr','Hauswirtschaft/Waschen'],['technik','Heizung/Technik'],['abstell','Abstellraum/Ankleide'],['garage','Garage'],['werkstatt','Werkstatt/Hobby'],['aussen','Außen/Terrasse'],['dach','Spitzboden/Dachboden'],['entfällt','entfällt (Raum zusammengelegt)']];
  /* Richtwerte je Stufe [1,2,3]: sd = Steckdosen allgemein (RAL-RG 678), licht/iuk = Orientierung (SCHÄTZUNG) */
  const EL_NORM={
    wohn_s:{sd:[4,8,10],licht:[2,3,3],iuk:[3,4,8]}, wohn_l:{sd:[5,11,13],licht:[3,4,4],iuk:[5,8,12]},
    schlaf_s:{sd:[6,8,10],licht:[1,2,3],iuk:[2,3,4]}, schlaf_l:{sd:[7,9,11],licht:[2,2,3],iuk:[2,3,4]},
    arbeit:{sd:[4,8,12],licht:[1,2,3],iuk:[4,6,8]}, kueche:{sd:[3,3,5],proAfl:[2,3,3],licht:[2,3,3],iuk:[1,1,2]},
    bad:{sd:[2,4,5],licht:[2,2,3],iuk:[0,0,1]}, wc:{sd:[1,1,2],licht:[1,1,1],iuk:[0,0,0]}, flur:{sd:[1,2,3],licht:[1,2,3],iuk:[0,1,1]},
    hwr:{sd:[3,4,5],licht:[1,1,2],iuk:[0,0,1]}, technik:{sd:[1,2,3],licht:[1,1,2],iuk:[0,1,1]}, abstell:{sd:[1,1,1],licht:[1,1,1],iuk:[0,0,0]},
    garage:{sd:[1,2,3],licht:[1,2,2],iuk:[0,0,1]}, werkstatt:{sd:[4,6,8],licht:[1,2,3],iuk:[0,1,1]}, aussen:{sd:[1,2,3],licht:[1,2,3],iuk:[0,0,0]}, dach:{sd:[1,1,1],licht:[1,1,1],iuk:[0,0,0]}};
  /* Raumtyp aus dem Raumnamen erraten (Aufmaß) */
  function elTypGuess(name){ const n=String(name||'').toLowerCase();
    const R=[[/gäste-?wc|^wc|\bwc\b/,'wc'],[/wohn|party|ess/, 'wohn'],[/schlaf|kinder|gäste|gast/,'schlaf'],[/arbeit|büro|buero/,'arbeit'],[/küche|kueche/,'kueche'],[/gäste-?wc|^wc|\bwc\b/,'wc'],[/bad|dusch/,'bad'],[/diele|flur/,'flur'],[/wasch|hwr|hauswirt/,'hwr'],[/heiz|technik/,'technik'],[/abstell|kleider|ankleide|kammer|lager/,'abstell'],[/garage/,'garage'],[/werkstatt|hobby|schuppen/,'werkstatt'],[/außen|aussen|terrass|garten/,'aussen'],[/spitzboden|dachboden/,'dach']];
    for(const [re,t] of R) if(re.test(n)) return t; return 'abstell'; }
  const elJa=v=>/^(ja|j|x|1|true)$/i.test(String(v==null?'':v).trim());
  const elStufe=v=>{ const n=Math.round(Number(v)); return n>=1&&n<=3?n:2; };
  /* Soll-Werte eines Raums: {sd, licht, iuk, schalt, notes[]} */
  function elSoll(room){ const t=room.typ||elTypGuess(room.name); const st=elStufe(room.stufe)-1; const A=Number(room.flaeche)||0; let key=t;
    if(t==='wohn') key=A>20?'wohn_l':'wohn_s'; if(t==='schlaf') key=A>16?'schlaf_l':'schlaf_s'; const N=EL_NORM[key]||EL_NORM.abstell; const notes=[];
    let sd=N.sd[st]; if(t==='kueche'){ const afl=Number(room.afl)||0; const k=Math.max(1,Math.round(afl/1.2)); sd+=N.proAfl[st]*(afl?k:1); if(!afl) notes.push('Arbeitsfläche nicht angegeben – mit 1,20 m gerechnet'); }
    const betten=Math.max(0,Math.round(Number(room.betten)||0)); if(t==='schlaf'&&betten) { sd=Math.max(sd,2*betten+2); notes.push('je Bettplatz 2 Steckdosen und eine Schaltstelle (DIN 18015-2)'); }
    const tueren=Math.max(1,Math.round(Number(room.tueren)||1)); const schalt=tueren+(t==='schlaf'?betten:0);
    if(['wohn','schlaf','arbeit','kueche','flur'].includes(t)) notes.push('Licht/Kommunikation: Orientierungswerte (SCHÄTZUNG)');
    return {typ:t,sd,licht:N.licht[st],iuk:N.iuk[st],schalt,notes}; }
  /* Vorschläge des Raum-Assistenten → Liste von Punkten (ohne ID). Lage (Wand/Abstand) bleibt offen und wird im Grundriss gesetzt. */
  function elSuggest(room){ const S0=elSoll(room); const t=S0.typ; const P=[]; const add=(art,zweck,fach,extra)=>P.push(Object.assign({art,zweck,fach:fach||1,hoehe:EL_ART[art].h},extra||{}));
    const ger=String(room.geraete||'').split(/[,;]/).map(x=>x.trim()).filter(Boolean); const tueren=Math.max(1,Math.round(Number(room.tueren)||1)); const betten=Math.max(0,Math.round(Number(room.betten)||0));
    // Licht + Schalter
    for(let i=0;i<S0.licht;i++) add(t==='aussen'?'AL':'L',i===0?'Hauptlicht':'Zusatzlicht '+(i+1));
    if(tueren>=2){ for(let i=0;i<tueren;i++) add(i<2?'W':'K','Schalter an Tür '+(i+1)+(tueren===2?' (Wechselschaltung)':' (Kreuzschaltung)')); } else add('S','Schalter neben der Tür (Schloss-Seite)');
    if(t==='schlaf') for(let b=0;b<betten;b++){ add('W','Schalter am Bett '+(b+1)); add('SD','Bett '+(b+1)+' Nachttisch',2,{hoehe:70}); }
    // Steckdosen allgemein: in Gruppen (2-/3-fach) verteilen
    let rest=S0.sd-(t==='schlaf'?2*betten:0); const tv=elJa(room.tv), tisch=elJa(room.tisch);
    if(tv&&rest>0){ const f=Math.min(3,rest); add('SD','TV/Medien',f); rest-=f; }
    if(tisch&&rest>0){ const f=Math.min(3,rest); add('SD','Schreibtisch',f); rest-=f; }
    if(t==='kueche'){ const afl=Number(room.afl)||1.2; const k=Math.max(1,Math.round(afl/1.2)); for(let i=0;i<k&&rest>0;i++){ const f=Math.min(3,rest); add('SDA','Arbeitsplatte Abschnitt '+(i+1),f); rest-=f; } }
    if(t==='bad'&&rest>0){ const f=Math.min(2,rest); add('SD','Waschtisch/Spiegel',f,{hoehe:115}); rest-=f; }
    let n=1; while(rest>0){ const f=Math.min(2,rest); add('SD',(t==='flur'?'Flur':'Wand')+' '+(n++),f); rest-=f; }
    // Kommunikation
    if(elJa(room.lan)){ if(tv) add('LAN','TV/Medien',2); if(tisch) add('LAN','Schreibtisch',2); if(!tv&&!tisch) add('LAN','Netzwerk',2); } else if(S0.iuk>0&&['wohn','arbeit'].includes(t)) add('LR','Leerrohr für spätere Netzwerk-/TV-Dose');
    // Geräte
    const G={'haustür':['AL','Außenleuchte Haustür (mit Bewegungsmelder)'],'klingel':['X','Klingel/Türsprechanlage'],'treppe':['W','Treppenlicht (Wechselschalter unten/oben)'],'rauchmelder':['RM','Rauchwarnmelder (Rettungsweg, LBO SH)'],'garderobe':['SD','Garderobe/Ladestation'],'kühlschrank':['SDG','Kühlschrank'],'herd':['H4','Herd/Kochfeld 400 V'],'backofen':['SDG','Backofen'],'geschirrspüler':['SDG','Geschirrspüler'],'spülmaschine':['SDG','Geschirrspüler'],'dunstabzug':['SDG','Dunstabzug'],'mikrowelle':['SDG','Mikrowelle'],'waschmaschine':['SDG','Waschmaschine'],'trockner':['SDG','Wäschetrockner'],'lüfter':['AP','Lüfter'],'boiler':['AP','Boiler/Durchlauferhitzer'],'heizung':['AP','Heizung/Kessel'],'kaminofen':['X','Kaminofen (Ventilator/Steuerung, optional)'],'gefrier':['SDG','Gefriertruhe'],'wallbox':['AP','Wallbox (eigener Kreis, 400 V)'],'router':['NW','Router/Netzwerk']};
    for(const g of ger){ const m=Object.keys(G).find(k=>g.toLowerCase().includes(k)); if(m) add(G[m][0],G[m][1]); else add('SDG',g); }
    if(t==='bad'&&!ger.some(g=>/lüfter/i.test(g))) add('AP','Lüfter (Bad ohne Fenster Pflicht, mit Fenster empfohlen)');
    return P; }
  /* nächste ID im Raum: WOH-01, WOH-02 … */
  function elNextId(code,ids){ const c=String(code||'X').toUpperCase(); let mx=0; for(const id of ids||[]){ const m=String(id).match(new RegExp('^'+c.replace(/[^A-Z0-9-]/g,'')+'-(\\d+)$')); if(m) mx=Math.max(mx,+m[1]); } return c+'-'+String(mx+1).padStart(2,'0'); }
  /* Ist-Zählung je Raum (ohne „entfällt“): Steckdosen zählen nach Fach */
  function elIst(points,code){ const o={sd:0,licht:0,iuk:0,schalt:0,punkte:0}; for(const p of points||[]){ if(String(p.raum)!==String(code)||p.status==='entfällt') continue; const a=elArtOf(p.art); if(!a) continue; o.punkte++; const f=Math.max(1,Number(p.fach)||1);
      if(a.sd) o.sd+=f; if(a.licht) o.licht++; if(a.iuk) o.iuk+=1; if(['S','W','K','T','BM'].includes(a.k)) o.schalt++; } return o; }
  function elCheck(room,points){ const s=elSoll(room), i=elIst(points,room.code); const miss=[]; if(i.sd<s.sd) miss.push((s.sd-i.sd)+' Steckdose(n)'); if(i.licht<s.licht) miss.push((s.licht-i.licht)+' Lichtauslass'); if(i.schalt<Math.min(s.schalt,1)) miss.push('Schalter');
    return {soll:s,ist:i,ok:!miss.length,miss}; }
  /* Material: Unterputz-/Hohlwanddosen, Rahmen je Fach, Stückzahlen je Art und je Stromkreis */
  function elSummary(points){ const byArt={}, byKreis={}, byStatus={}, rahmen={}; let dosen=0, offen=0;
    for(const p of points||[]){ if(p.status==='entfällt') continue; const a=elArtOf(p.art); const k=a?a.k:'?'; const f=Math.max(1,Number(p.fach)||1);
      byArt[k]=(byArt[k]||0)+1; const kr=String(p.kreis||'').trim()||'ohne Kreis'; byKreis[kr]=(byKreis[kr]||0)+1; const st=p.status||'geplant'; byStatus[st]=(byStatus[st]||0)+1; if(st!=='geprüft') offen++;
      if(a&&a.dose){ dosen+=f>1&&['SD','SDA','LAN','TV'].includes(k)?f:1; if(['SD','SDA','AS','SDG'].includes(k)||['S','W','K','T','LAN','TV'].includes(k)) rahmen[f]=(rahmen[f]||0)+1; } }
    return {byArt,byKreis,byStatus,rahmen,dosen,offen,total:Object.values(byArt).reduce((x,y)=>x+y,0)}; }
  /* Installationszonen DIN 18015-3 für eine Wand (Maße in cm): waagerecht 15–45 cm unter Decke/über Boden, Mitte 100–130 cm (nur mit Arbeitsflächen),
     senkrecht 10–30 cm neben Rohbauecken und Öffnungen */
  function elZones(len,hgt,openings,kitchen){ const Z=[]; const L=Math.max(50,Number(len)||300), H=Math.max(150,Number(hgt)||240);
    Z.push({x:0,y:H-45,w:L,h:30,kind:'oben'}); Z.push({x:0,y:15,w:L,h:30,kind:'unten'}); if(kitchen) Z.push({x:0,y:100,w:L,h:30,kind:'mitte'});
    Z.push({x:10,y:0,w:20,h:H,kind:'senk'}); Z.push({x:L-30,y:0,w:20,h:H,kind:'senk'});
    for(const o of openings||[]){ const a=Number(o.from), b=Number(o.to); if(!(b>a)) continue; Z.push({x:Math.max(0,a-30),y:0,w:20,h:H,kind:'senk'}); Z.push({x:b+10,y:0,w:20,h:H,kind:'senk'}); }
    return Z; }
  /* liegt ein Punkt (Abstand cm, Höhe cm) in einer Zone? Steckdosen/Schalter dürfen außerhalb liegen, die LEITUNG läuft in der Zone – Hinweis, keine Fehlermeldung */
  /* Raum unter einem Punkt (seit 1.28.2): bei Überlappung gewinnt der kleinste Raum (z. B. Bad im großen Rahmen „Wohnen + Diele“); zusammengelegte Räume (Typ „entfällt“) zählen nicht */
  function elRoomAt(rooms,x,y){ let best=null,ba=Infinity; for(const r of rooms||[]){ if(typeof r.x!=='number'||r.typ==='entfällt') continue; if(x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h){ const a=r.w*r.h; if(a<ba){ ba=a; best=r; } } } return best; }
  const elActive=r=>!!r&&String(r.typ||'')!=='entfällt';
  function elInZone(zs,x,y){ return (zs||[]).some(z=>x>=z.x&&x<=z.x+z.w&&y>=z.y&&y<=z.y+z.h); }
  const VERSION='1.28.3'; // muss zu APP_VERSION (index.html) und core.js passen

  /* Dokumente aus Dropbox (seit 1.28.0): Verzeichnis dokumente/index.json vom Worker – files [[rel,Bytes,Datum,Hash]], neu [[rel,erkannt]] */
  const DOCS_PATH='dokumente/index.json';
  const DOC_KINDS={pdf:'PDF',jpg:'Bild',jpeg:'Bild',png:'Bild',heic:'Bild',webp:'Bild',gif:'Bild',doc:'Text',docx:'Text',odt:'Text',txt:'Text',md:'Text',xls:'Tabelle',xlsx:'Tabelle',ods:'Tabelle',csv:'Tabelle',mp4:'Video',mov:'Video'};
  function docKind(p){ const e=String(p||'').split('.').pop().toLowerCase(); return DOC_KINDS[e]||'Datei'; }
  function fmtBytes(n){ n=Number(n)||0; if(n<1024) return n+' B'; if(n<1048576) return Math.round(n/1024)+' KB'; if(n<1073741824) return (n/1048576).toFixed(n<10485760?1:0).replace('.',',')+' MB'; return (n/1073741824).toFixed(1).replace('.',',')+' GB'; }
  function docsModel(idx,o){ o=Object.assign({q:'',neuDays:14,today:null},o||{}); if(!idx||!Array.isArray(idx.files)) return null;
    const today=o.today||new Date().toISOString().slice(0,10); const lim=new Date(Date.parse(today)-o.neuDays*864e5).toISOString().slice(0,10);
    const neuMap=new Map((idx.neu||[]).filter(n=>n[1]>=lim).map(n=>[n[0].toLowerCase(),n[1]]));
    const words=String(o.q||'').toLowerCase().split(/\s+/).filter(Boolean);
    const all=idx.files.map(f=>{ const p=f[0], i=p.lastIndexOf('/'); return {p,name:i<0?p:p.slice(i+1),dir:i<0?'':p.slice(0,i),top:i<0?'(Hauptordner)':p.split('/')[0],size:f[1]||0,date:f[2]||'',kind:docKind(p),neu:neuMap.get(p.toLowerCase())||null}; });
    const hit=words.length?all.filter(x=>{ const h=x.p.toLowerCase(); return words.every(w=>h.includes(w)); }):all;
    const m=new Map(); for(const x of hit){ if(!m.has(x.top)) m.set(x.top,[]); m.get(x.top).push(x); }
    const folders=[...m.entries()].map(([k,files])=>({k,files,bytes:files.reduce((s,x)=>s+x.size,0),neu:files.filter(x=>x.neu).length,bilder:files.filter(x=>x.kind==='Bild').length}))
      .sort((a,b)=>(a.k==='(Hauptordner)')-(b.k==='(Hauptordner)')||a.k.localeCompare(b.k,'de',{numeric:true}));
    const neu=all.filter(x=>x.neu).sort((a,b)=>b.neu.localeCompare(a.neu)||a.p.localeCompare(b.p,'de'));
    return {count:all.length,bytes:idx.bytes||all.reduce((s,x)=>s+x.size,0),updated:idx.updated||null,hits:hit.length,folders,neu,q:words.join(' ')}; }
  return {DOCS_PATH,docKind,fmtBytes,docsModel,VERSION,isoWeek,weekStart,weekPlan,NK_SHEET,NK_CLASSES,NK_GROUPS,nkNum,nkGroup,nkClass,nkModel,EL_SHEET,EL_ROOMS,EL_PLANS,EL_COL,EL_HDR,ER_COL,ER_HDR,EL_ARTEN,EL_ART,elArtOf,EL_STATUS,EL_WAND,EL_TYPEN,EL_NORM,elTypGuess,elJa,elStufe,elSoll,elSuggest,elNextId,elIst,elCheck,elSummary,elZones,elInZone,elRoomAt,elActive,BSCENES,NB_SCEN,isNB,isAllScen,GSIGHTS,gsightOf,budgetScen,ezForSight,ezShare,kontoSeries,SCENES,shareOf,scopeOk,sceneOf,areaTarget,effDue,monthlyDue,agenda,etappenStats,groupTasks,VIEW_SHEETS,ampFor,nextId,NOTGROSCHEN,niceScale,restStats,geldHeadline,geldNext,KT,ART_RANK,costSource,quarterOrder,kpModel,blockModel,blockName,BLOCK_ART,EZ_MAX_ROW,ezFreeRow,PERIODIC,BU_DUE_COL,parseDue,isPeriodic,dueInMonth,dueSoon,nextDue,duePlan,dueOpen,dueElsewhere,dueNext,GELD_ROUTE,GELD_PAGES,KONTEN,geldRoute,sheetSections,kontoModel,isDateSerial,STD_FULL,opScope,staleCheck,BU_OK_COL,budgetOwnCols,todaySerial,budgetUnlink,budgetClear,JE_MONAT,monthVal,isSonder,budgetSlot,BUDGET_MAX_ROW,bereichList,renameBereich,isSalary,depHints,propagateDue,rankTasks,bulkShift,MAIN,navSplit,errText,retryDelay,shareAllowed,SHARE_EXT,REQUIRED_SHEETS,missingSheets,formulaErrors,healthWorst,healthText,ageText,devId,logPath,isLogPath,logFile,logText,logPush,AREAS,AREA_ORDER,areaOf,archiveSheets,linkify,backupName,budgetActive,budgetMonth,creditFor,isOpen,focusTasks,triageList,addDays,addMonths,syncLabel,engineLabel,filterTasks,taskRefs,numList,groupBy,pushRecent,fromYMD,toDate};
});
