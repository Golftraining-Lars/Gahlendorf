#!/usr/bin/env node
/* Werkzeug für die Claude-Chats (und Notfälle): Arbeitsmappe ohne App bearbeiten.
   Nutzt DENSELBEN Kern wie die App (core.js) – gleiche Ops, gleiche Formeln.
   <daten> = Ordner des Daten-Repos (meta.json + sheets/) – oder eine einzelne JSON-Datei
   node tools/wbcli.js split   <daten> <ordner>                         (Altformat → eine Datei je Blatt)
   node tools/wbcli.js info    <daten>
   node tools/wbcli.js read    <daten> <Blatt> [vonZeile bisZeile]     (Zeilen 1-basiert)
   node tools/wbcli.js find    <daten> <Blatt> <Text>
   node tools/wbcli.js apply   <daten> <ops.json>                       (Ops-Liste, siehe README)
   node tools/wbcli.js script  <daten> <skript.js>                      (module.exports = async (book,h) => {...})
   node tools/wbcli.js verify  <daten>                                   (neu rechnen, mit gespeicherten Werten vergleichen)
   node tools/wbcli.js xlsx    <daten> <ziel.xlsx>                       (Export für LibreOffice/Excel)
   node tools/wbcli.js log     <daten> [alle|N]                         (Fehlerlogs der App-Geräte: sheets/app-log-*.json; Standard: Fehler+Warnungen, letzte 40)
   node tools/wbcli.js agenda  <daten> [--tage 21] [--html datei.html] [--datum TT.MM.JJJJ]   (Termine/Aufgaben der nächsten Wochen als Text bzw. HTML-Seite – Morgen-Übersicht)
   node tools/wbcli.js recall  <daten> <Begriff …> [--voll] [--oder] [--alle] [--max N]   (Gedächtnis-Suche über alle Blätter, Synonyme, Verweise, „überholt“ – Regel 27)
   node tools/wbcli.js lint    <daten> [TT.MM.JJJJ] [--voll]                   (Konsistenzprüfung: Verweise, überholte Grundlagen, Fristen, Themenstand veraltet)
   node tools/wbcli.js serial  24.11.2026                                        (Datum → Zahl für Datumszellen)          */
const fs=require('fs'), path=require('path');
const G=require('../core.js'), C=require('../wbcodec.js');
require('../engine.js').setFixedLocale('de-DE'); // wie die App (engine-worker.js) – sonst „3,888 €“ statt „3.888 €“ und unnötige Unterschiede in jedem Commit
const [,,cmd,file,...rest]=process.argv;
if(cmd==='serial'&&file){ const [d,m,y]=file.split('.').map(Number); console.log(Math.round((Date.UTC(y,m-1,d)-Date.UTC(1899,11,30))/864e5)); process.exit(0); }
if(!cmd||!file){ console.log(fs.readFileSync(__filename,'utf8').split('*/')[0]); process.exit(1); }
// <ziel> = Ordner des Daten-Repos (meta.json + sheets/) oder eine einzelne JSON-Datei (Altformat/Export)
const isDir=()=>fs.existsSync(file)&&fs.statSync(file).isDirectory();
const load=()=>{ if(isDir()){ const meta=JSON.parse(fs.readFileSync(path.join(file,'meta.json'),'utf8')); const files={}; for(const o of meta.order) files[o.file]=JSON.parse(fs.readFileSync(path.join(file,o.file),'utf8')); return {meta,files}; } return JSON.parse(fs.readFileSync(file,'utf8')); };
const save=(book,meta)=>{ const m=Object.assign({exported:new Date().toISOString()},meta||{});
  if(isDir()){ const t=C.splitTexts(book.split(m)); let n=0; for(const p in t){ const fp=path.join(file,p); const old=fs.existsSync(fp)?fs.readFileSync(fp,'utf8'):null; if(old!==t[p]){ fs.mkdirSync(path.dirname(fp),{recursive:true}); fs.writeFileSync(fp+'.tmp',t[p]); fs.renameSync(fp+'.tmp',fp); n++; } } console.error('geänderte Dateien:',n); return; }
  const e=book.encoded(m); fs.writeFileSync(file+'.tmp',JSON.stringify(e)); fs.renameSync(file+'.tmp',file); };
const U_today=()=>{ const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin'}).format(new Date()).split('-').map(Number); return Math.round((Date.UTC(p[0],p[1]-1,p[2])-Date.UTC(1899,11,30))/864e5); };
const fmt=v=>v==null?'':(typeof v==='object'&&v.e?v.e:String(v));
(async()=>{
  if(cmd==='log'){ const dir=path.join(file,'sheets'); const fl=fs.existsSync(dir)?fs.readdirSync(dir).filter(f=>/^app-log-[a-z0-9]+\.json$/.test(f)):[]; if(!fl.length){ console.log('Keine App-Logs im Repo (sheets/app-log-*.json).'); return; }
    const all=rest[0]==='alle'; const n=Number(rest[0])||40;
    for(const f of fl){ const L=JSON.parse(fs.readFileSync(path.join(dir,f),'utf8')); console.log('=== '+f+' · übertragen '+L.updated); for(const k in L.info||{}) console.log('  '+k+': '+L.info[k]);
      if((L.checks||[]).length){ console.log('  --- Systemprüfung'); for(const c of L.checks) console.log('  '+(c.st==='err'?'✗':c.st==='warn'?'!':'✓')+' '+c.label+': '+c.detail); }
      const E=(L.entries||[]).filter(e=>all||e.lvl!=='info').slice(-n); console.log('  --- '+(all?'alle':'Fehler/Warnungen')+' ('+E.length+')');
      for(const e of E){ console.log('  ['+e.t+'] '+String(e.lvl).toUpperCase()+' '+e.area+': '+e.msg+' (App '+e.v+', '+(e.tab||'-')+', Kern '+(e.eng||'-')+', Sync '+(e.sync||'-')+(e.on===false?', offline':'')+')'); if(e.x) console.log('      '+String(e.x).replace(/\n/g,'\n      ')); if(e.bc) console.log('      Zuvor: '+e.bc); } }
    return; }
  if(cmd==='split'){ const t=C.splitTexts(C.encodeSplit(load())); for(const p in t){ const fp=path.join(rest[0],p); fs.mkdirSync(path.dirname(fp),{recursive:true}); fs.writeFileSync(fp,t[p]); } console.log(Object.keys(t).length,'Dateien'); return; }
  if(cmd==='info'){ const w=C.decodeAny(load()); console.log('Version',w.sheets.find(s=>s.name==='Übersicht').inp[2][1],'· exportiert',w.exported); for(const s of w.sheets) console.log((s.hidden?'  (ausgeblendet) ':'  ')+s.name+' · '+s.inp.length+' Zeilen'); return; }
  if(cmd==='agenda'){ const A=require('./agenda.js'); const w=C.decodeAny(load()); const gi=k=>{ const i=rest.indexOf(k); return i>=0?rest[i+1]:null; };
    let T=U_today(); const dd=gi('--datum'); if(dd){ const [d,m,y]=dd.split('.').map(Number); T=Math.round((Date.UTC(y,m-1,d)-Date.UTC(1899,11,30))/864e5); }
    const P=A.plan(w,T,Number(gi('--tage')||21)); const h=gi('--html'); if(h){ fs.writeFileSync(h,A.toHTML(P)); console.error('HTML geschrieben:',h); } console.log(A.toText(P)); return; }
  if(cmd==='recall'||cmd==='lint'){ const R=require('./recall.js'); const w=C.decodeAny(load());
    if(cmd==='recall'){ const o={voll:rest.includes('--voll'),oder:rest.includes('--oder'),alle:rest.includes('--alle')}; const mi=rest.indexOf('--max'); if(mi>=0) o.max=Number(rest[mi+1]);
      const terms=rest.filter((x,i)=>!x.startsWith('--')&&!(mi>=0&&i===mi+1)); if(!terms.length) throw new Error('Suchbegriff fehlt');
      console.log(R.fmtRecall(R.recall(w,terms,o),o)); return; }
    const d=rest[0]&&/^\d/.test(rest[0])?rest[0].split('.').map(Number):null; const heute=d?Math.round((Date.UTC(d[2],d[1]-1,d[0])-Date.UTC(1899,11,30))/864e5):Math.floor((Date.now()-Date.UTC(1899,11,30))/864e5);
    const f=R.lint(w,heute); const by={}; f.forEach(x=>(by[x.art]=by[x.art]||[]).push(x.text));
    console.log('Konsistenzprüfung: '+f.length+' Befund(e)'); const voll=rest.includes('--voll'); for(const a in by){ console.log('--- '+a+' ('+by[a].length+')'); by[a].slice(0,voll?1e9:15).forEach(t=>console.log('  '+t)); if(!voll&&by[a].length>15) console.log('  … '+(by[a].length-15)+' weitere (--voll)'); } return; }
  if(cmd==='read'||cmd==='find'){ const w=C.decodeAny(load()); const s=w.sheets.find(x=>x.name===rest[0]); if(!s) throw new Error('Blatt fehlt');
    const show=(r)=>console.log((r+1)+'\t'+s.inp[r].map((x,c)=>typeof x==='string'&&x[0]==='='?'ƒ'+fmt(s.val[r][c]):fmt(x)).join('\t'));
    if(cmd==='read'){ const a=Number(rest[1]||1)-1, b=Number(rest[2]||s.inp.length)-1; for(let r=a;r<=b&&r<s.inp.length;r++) show(r); }
    else { const q=String(rest[1]).toLowerCase(); s.inp.forEach((row,r)=>{ if(row.some((x,c)=>String(typeof x==='string'&&x[0]==='='?fmt(s.val[r][c]):fmt(x)).toLowerCase().includes(q))) show(r); }); }
    return; }
  const t0=Date.now(); const book=new G.Book(load()).build(); console.error('Rechenkern bereit in',Date.now()-t0,'ms');
  if(cmd==='apply'){ const ops=JSON.parse(fs.readFileSync(rest[0],'utf8')); const res=[]; for(const op of ops){ op.who=op.who||'Renovierungsplan-Chat'; res.push(book.apply(op)); } save(book); console.log(JSON.stringify(res)); return; }
  if(cmd==='script'){ const fn=require(path.resolve(rest[0])); const out=await fn(book,{G,C}); save(book); if(out!==undefined) console.log(JSON.stringify(out)); return; }
  if(cmd==='verify'){ const w=book.wb; let tot=0,bad=0; for(const s of w.sheets){ const id=book.sid(s.name); const vals=book.hf.getSheetValues(id);
      s.inp.forEach((row,r)=>row.forEach((x,c)=>{ if(typeof x==='string'&&x[0]==='='){ tot++; let v=vals[r]&&vals[r][c]; if(v&&typeof v==='object'&&'type' in v) v={e:v.value}; const o=s.val[r][c];
        const same=JSON.stringify(o)===JSON.stringify(v??null)||(typeof o==='number'&&typeof v==='number'&&Math.abs(o-v)<1e-6*Math.max(1,Math.abs(o)));
        if(!same){ bad++; if(bad<=15) console.log('Abweichung',s.name,C.colStr(c)+(r+1),JSON.stringify(o),'→',JSON.stringify(v)); } } })); }
    console.log('Formeln',tot,'Abweichungen',bad,'(Datumsformeln mit HEUTE() weichen normal ab)'); return; }
  if(cmd==='xlsx'){ const XLSX=require('xlsx'); const snap=book.snapshot(); const wb=XLSX.utils.book_new();
    for(const s of snap.sheets){ const ws={}; let R=0,Cn=0; s.inp.forEach((row,r)=>row.forEach((x,c)=>{ if(x==null) return; R=Math.max(R,r); Cn=Math.max(Cn,c); const a=XLSX.utils.encode_cell({r,c}); const v=s.val[r][c];
        if(typeof x==='string'&&x[0]==='='){ const vv=v&&typeof v==='object'?null:v; ws[a]={f:x.slice(1),t:typeof vv==='number'?'n':typeof vv==='boolean'?'b':'s',v:vv==null?'':vv}; }
        else if(typeof x==='number') ws[a]={t:'n',v:x}; else if(typeof x==='boolean') ws[a]={t:'b',v:x}; else ws[a]={t:'s',v:x[0]==="'"?x.slice(1):x};
        const fi=s.fmt[r+','+c]; if(fi!=null&&ws[a].t==='n') ws[a].z=snap.fmts[fi]; }));
      ws['!ref']=XLSX.utils.encode_range({s:{r:0,c:0},e:{r:R,c:Cn}}); XLSX.utils.book_append_sheet(wb,ws,s.name.slice(0,31)); }
    XLSX.writeFile(wb,rest[0]); console.log('geschrieben',rest[0]); return; }
  throw new Error('unbekannter Befehl '+cmd);
})().catch(e=>{ console.error('FEHLER',e.message); process.exit(2); });
