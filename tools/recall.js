/* recall.js – Gedächtnis-Werkzeuge für die Claude-Chats (seit 1.23.0, Regel 27 der Arbeitsweise).
   Arbeitet direkt auf der dekodierten Arbeitsmappe (C.decodeAny) – ohne Rechenkern, daher in Sekunden.
   recall(w, begriffe, opt)  → Volltextsuche über alle Blätter mit Synonymen, Verweisen (W-Nr./Aufgaben-Nr.) und Status „überholt“
   lint(w, heute)            → Konsistenzprüfung (Verweise, überholte Grundlagen, Fristen, Themenstand veraltet …)
   Keine echten Daten in diesem Repo – Synonyme hier sind allgemeine Baubegriffe; eigene ergänzt das Blatt „Suchbegriffe“. */
const SYN=[ // allgemeine Synonymgruppen (Kleinschreibung, ohne Umlaute – siehe norm())
  ['schornstein','kamin','schacht','abgasanlage','esse','rauchrohr','leichtbauschornstein','edelstahlschornstein'],
  ['streichbalken','raehm','rahm','randbalken','deckenbalken','balkenkopf','balkenkoepfe','sichtbalken'],
  ['feuchte','feucht','nass','naesse','feuchtigkeit','feuchtemessung','schimmel','algen'],
  ['heizung','kessel','oelkessel','waermepumpe','heizkoerper','vorlauf'],
  ['dach','dachrinne','rinne','dachdecker','eindeckung','pfannen','first'],
  ['putz','kalkputz','moertel','verputz','fuge','fugen'],
  ['statik','statiker','tragend','tragfaehigkeit','last'],
  ['ofen','kaminofen','speicherofen','kachelofen','feuerstaette'],
  ['asbest','schadstoff','pak','labor','laborprobe','kmf'],
  ['elektro','elektrik','kabel','leitung','steckdose','sicherung','verteiler'],
  ['angebot','kostenvoranschlag','preis','kosten','rechnung'],
  ['bad','duschbad','dusche','badezimmer','waschkueche'],
  ['fenster','tuer','tueren','haustuer','falttuer','pendeltuer'],
  ['daemmung','daemmen','zugluft','luftdichtheit','waermebruecke'],
  ['zaun','gehege','hundezaun'],
];
const norm=s=>String(s==null?'':s).toLowerCase().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss');
const cellText=(s,r,c)=>{ const x=s.inp[r]&&s.inp[r][c]; if(typeof x==='string'&&x[0]==='='){ const v=s.val&&s.val[r]&&s.val[r][c]; return v==null?'':typeof v==='object'?(v.e||''):String(v); } return x==null?'':String(x); };
const rowText=(s,r)=>{ const n=Math.max((s.inp[r]||[]).length,(s.val&&s.val[r]||[]).length); const a=[]; for(let c=0;c<n;c++) a.push(cellText(s,r,c)); return a; };
const sheet=(w,n)=>w.sheets.find(s=>s.name===n);
const WS='Wissensspeicher', RP='Renovierungsplan', TS='Themenstand', SB='Suchbegriffe';
const SKIP=new Set(['Aenderungsprotokoll','Aenderungsprotokoll-Archiv','Änderungsprotokoll','Änderungsprotokoll-Archiv']);
const refsIn=t=>{ const W=new Set(), N=new Set(); String(t).replace(/\bW\d{4}\b/g,m=>{W.add(m);return m;});
  String(t).replace(/(?:Nr\.?|Aufgaben?|Nummern?)\s*((?:\d{1,4}(?:\s*(?:,|\/|und|bis|–|-)\s*)?)+)/gi,(m,g)=>{ g.split(/[^\d]+/).filter(Boolean).forEach(x=>N.add(Number(x))); return m; }); return {W,N}; };
function synGroups(w){ const g=SYN.map(a=>a.slice()); const s=sheet(w,SB); if(s) for(let r=1;r<s.inp.length;r++){ const t=rowText(s,r).join(',').split(/[,;]/).map(x=>norm(x).trim()).filter(Boolean); if(t.length>1) g.push(t); } return g; }
function expand(term,groups){ const t=norm(term); const out=new Set([t]); for(const g of groups) if(g.some(x=>x===t||(t.length>=5&&(x.startsWith(t)||t.startsWith(x))))) g.forEach(x=>out.add(x)); return [...out]; }
const isOld=st=>/überholt|ueberholt|ersetzt|veraltet|falsch/i.test(String(st||''));
function wIndex(w){ const s=sheet(w,WS); const m=new Map(); if(!s) return m; for(let r=1;r<s.inp.length;r++){ const a=rowText(s,r); if(/^W\d{4}$/.test(a[0])) m.set(a[0],{r,id:a[0],datum:a[1],nr:a[2],thema:a[3],typ:a[4],inhalt:a[5],quelle:a[6],status:a[7],aufgabe:a[8]}); } return m; }
function tIndex(w){ const s=sheet(w,RP); const m=new Map(); if(!s) return m; for(let r=1;r<s.inp.length;r++){ const a=rowText(s,r); const n=Number(a[0]); if(n>0&&String(Number(a[0]))===String(a[0]).trim()) m.set(n,{r,nr:n,text:a[1],status:a[2],prio:a[3],bem:a[12],due:a[25]}); } return m; }
/* Suche: jeder Begriff (inkl. Synonyme) muss in der Zeile vorkommen (UND); opt.oder → irgendein Begriff.
   Begriff „W1234“ = W-Eintrag, reine Zahl = Aufgabe Nr. (Renovierungsplan + alle Verweise „Nr. …“). */
function recall(w,terms,opt){ opt=opt||{}; const groups=synGroups(w); const W=wIndex(w), T=tIndex(w);
  const qs=terms.filter(Boolean).map(t=>/^W\d{4}$/i.test(t)?{w:t.toUpperCase()}:/^\d{1,4}$/.test(t)?{n:Number(t)}:{alt:expand(t,groups)});
  const hit=(s,r,txt)=>{ const ok=q=>q.w?txt.includes(norm(q.w)):q.n!=null?((s.name===RP&&Number(cellText(s,r,0))===q.n)||(s.name===WS&&Number(cellText(s,r,2))===q.n)||refsIn(rowText(s,r).join(' ')).N.has(q.n)):q.alt.some(a=>txt.includes(a));
    return opt.oder?qs.some(ok):qs.every(ok); };
  const res=[]; const refW=new Set(), refN=new Set();
  const order=[TS,WS,RP,'Entscheidungen','Stand der Dinge',...w.sheets.map(s=>s.name)];
  const seen=new Set();
  for(const name of order){ if(seen.has(name)) continue; seen.add(name); if(!opt.alle&&SKIP.has(name)) continue; const s=sheet(w,name); if(!s) continue;
    for(let r=1;r<s.inp.length;r++){ const a=rowText(s,r); const txt=norm(a.join(' ')); if(!txt.trim()||!hit(s,r,txt)) continue;
      const f=refsIn(a.join(' ')); f.W.forEach(x=>refW.add(x)); f.N.forEach(x=>refN.add(x));
      if(name===WS){ const e=W.get(a[0]); if(e) res.push({sheet:name,r,id:e.id,datum:e.datum,nr:e.nr,thema:e.thema,status:e.status,old:isOld(e.status),text:e.inhalt}); }
      else if(name===RP){ const n=Number(a[0]); if(n>0) refN.add(n); res.push({sheet:name,r,nr:a[0],status:a[2],prio:a[3],text:a[1],bem:a[12]}); }
      else res.push({sheet:name,r,text:a.filter(Boolean).join(' · ')}); } }
  const hitW=new Set(res.filter(x=>x.id).map(x=>x.id)), hitN=new Set(res.filter(x=>x.sheet===RP).map(x=>Number(x.nr)));
  const verW=[...refW].filter(x=>!hitW.has(x)&&W.has(x)).map(x=>W.get(x)), verN=[...refN].filter(x=>!hitN.has(x)&&T.has(x)).map(x=>T.get(x));
  return {terms:qs, hits:res, refW:verW, refN:verN, missingW:[...refW].filter(x=>!W.has(x))}; }
function fmtRecall(R,opt){ opt=opt||{}; const L=[]; const cut=(t,n)=>{ t=String(t||'').replace(/\s+/g,' '); return opt.voll||t.length<=n?t:t.slice(0,n)+' …'; };
  const by=n=>R.hits.filter(h=>h.sheet===n); const other=R.hits.filter(h=>![TS,WS,RP].includes(h.sheet));
  const ts=by(TS); if(ts.length){ L.push('=== THEMENSTAND ('+ts.length+')'); ts.forEach(h=>L.push('  '+cut(h.text,opt.voll?1e9:1200))); }
  const ws=by(WS); L.push('=== WISSENSSPEICHER ('+ws.length+' Treffer, '+ws.filter(h=>h.old).length+' überholt)');
  ws.slice(-(opt.max||60)).forEach(h=>L.push('  '+h.id+' '+h.datum+(h.nr!==''&&h.nr!=null?' [Nr. '+h.nr+']':'')+(h.old?' ⚠ '+h.status:'')+' · '+h.thema+'\n      '+cut(h.text,opt.voll?1e9:400)));
  if(ws.length>(opt.max||60)) L.push('  … '+(ws.length-(opt.max||60))+' ältere Treffer ausgelassen (--max N)');
  const rp=by(RP); L.push('=== AUFGABEN ('+rp.length+')'); rp.forEach(h=>L.push('  Nr. '+h.nr+' ['+h.status+', Prio '+h.prio+'] '+cut(h.text,200)+(h.bem?'\n      Bem.: '+cut(h.bem,opt.voll?1e9:400):'')));
  if(other.length){ L.push('=== ANDERE BLÄTTER ('+other.length+')'); other.slice(0,opt.voll?1e9:40).forEach(h=>L.push('  '+h.sheet+' Z'+(h.r+1)+': '+cut(h.text,250))); if(!opt.voll&&other.length>40) L.push('  … '+(other.length-40)+' weitere'); }
  if(R.refW.length||R.refN.length){ L.push('=== VERWEISE (in den Treffern genannt, selbst kein Treffer)');
    R.refW.forEach(e=>L.push('  '+e.id+' '+e.datum+(isOld(e.status)?' ⚠ '+e.status:'')+' · '+e.thema));
    R.refN.forEach(t=>L.push('  Nr. '+t.nr+' ['+t.status+'] '+cut(t.text,140))); }
  if(R.missingW.length) L.push('!!! Verweis auf nicht vorhandene Einträge: '+R.missingW.join(', '));
  return L.join('\n'); }
/* Konsistenzprüfung – liefert Befunde {art, text}; heute = Serienzahl */
function lint(w,heute){ const out=[]; const add=(art,text)=>out.push({art,text}); const W=wIndex(w), T=tIndex(w); const s=sheet(w,WS);
  // 1) doppelte W-Nummern
  if(s){ const cnt={}; for(let r=1;r<s.inp.length;r++){ const id=cellText(s,r,0); if(id) cnt[id]=(cnt[id]||0)+1; } for(const id in cnt) if(cnt[id]>1) add('Dublette',id+' kommt '+cnt[id]+'× vor'); }
  // 2) Verweise auf fehlende W-Einträge / fehlende Aufgaben-Nr. (Spalte Nr.)
  const missing=new Map(); for(const e of W.values()) for(const x of refsIn(e.inhalt+' '+e.quelle).W) if(!W.has(x)) missing.set(x,(missing.get(x)||[]).concat(e.id));
  for(const t of T.values()) for(const x of refsIn(t.bem+' '+t.text).W) if(!W.has(x)) missing.set(x,(missing.get(x)||[]).concat('Nr. '+t.nr));
  for(const [x,by] of missing) add('Verweis fehlt',x+' wird genannt in '+by.slice(0,5).join(', ')+', existiert aber nicht');
  for(const e of W.values()){ const n=Number(e.nr); if(e.nr!==''&&n>0&&!T.has(n)&&n<10000) add('Aufgabe fehlt',e.id+' bezieht sich auf Nr. '+n+', die es im Renovierungsplan nicht gibt'); }
  // 3) offene Aufgaben, deren Bemerkung auf überholte W-Einträge verweist
  for(const t of T.values()){ if(/erledigt|entf/i.test(t.status)) continue; const old=[...refsIn(t.bem).W].filter(x=>W.has(x)&&isOld(W.get(x).status)); if(old.length) add('überholte Grundlage','Nr. '+t.nr+' (offen) verweist auf '+old.map(x=>x+' ('+W.get(x).status+')').join(', ')); }
  // 4) „überholt“ ohne Nachfolger
  for(const e of W.values()) if(isOld(e.status)&&!/W\d{4}/.test(e.status)) add('überholt ohne Nachfolger',e.id+' ist „'+e.status+'“, nennt aber keinen neuen Eintrag');
  // 5) Fristen abgelaufen, Aufgabe noch offen
  const f=sheet(w,'Fristen'); if(f&&heute) for(let r=1;r<f.inp.length;r++){ const d=Number(cellText(f,r,0)), n=Number(cellText(f,r,3)); if(d>0&&d<heute&&T.has(n)&&!/erledigt|entf/i.test(T.get(n).status)) add('Frist abgelaufen','Fristen Z'+(r+1)+': '+cellText(f,r,1).slice(0,90)+' (Nr. '+n+' noch '+T.get(n).status+')'); }
  // 6) Themenstand veraltet: neuere W-Einträge zu den Suchbegriffen als „Aktualisiert“
  const ts=sheet(w,TS); const SG=synGroups(w); const hd=heute?new Date(Date.UTC(1899,11,30)+heute*864e5):null; const hn=hd?hd.getUTCFullYear()*10000+(hd.getUTCMonth()+1)*100+hd.getUTCDate():99999999; if(ts) for(let r=1;r<ts.inp.length;r++){ const a=rowText(ts,r); if(!a[0]) continue; const m=String(a[8]||'').match(/(\d{2})\.(\d{2})\.(\d{4})/); if(!m) { add('Themenstand','„'+a[0]+'“ ohne Datum „Aktualisiert“'); continue; }
    const akt=Number(m[3]+m[2]+m[1]); const begr=String(a[1]||a[0]).split(/[,;]/).map(x=>x.trim()).filter(Boolean); const known=new Set(refsIn(a[7]).W);
    const neu=[]; for(const e of W.values()){ const dm=String(e.datum||'').match(/(\d{2})\.(\d{2})\.(\d{4})/); const dn=dm?Number(dm[3]+dm[2]+dm[1]):0; if(!dm||dn<=akt||dn>hn||known.has(e.id)) continue; const tx=norm(e.thema+' '+e.inhalt); if(begr.some(b=>expand(b,SG).some(x=>tx.includes(x)))) neu.push(e.id); }
    if(neu.length) add('Themenstand veraltet','„'+a[0]+'“ (Stand '+m[0]+'): neuere Einträge '+neu.slice(0,12).join(', ')+(neu.length>12?' …':'')); }
  return out; }
module.exports={recall,fmtRecall,lint,expand,norm,refsIn,SYN};
