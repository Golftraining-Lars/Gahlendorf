/* tests.js – Commit-Gate: `node tests.js` muss mit Exitcode 0 enden.
   Ohne echte Daten (das App-Repo ist öffentlich!). Mit GAHLENDORF_DATA=/pfad/workbook.json
   läuft zusätzlich der Abgleich aller Formeln gegen die gespeicherten Werte. */
const fs=require('fs'); const E=require('./engine.js'), C=require('./wbcodec.js'), G=require('./core.js');
let pass=0, fail=0; const t=(name,fn)=>{ try{ fn(); pass++; }catch(e){ fail++; console.log('✗',name,'–',e.message); } };
const eq=(a,b,m)=>{ const A=JSON.stringify(a),B=JSON.stringify(b); if(A!==B) throw new Error((m||'')+' erwartet '+B+' bekommen '+A); };
const near=(a,b)=>{ if(Math.abs(a-b)>1e-9) throw new Error('erwartet '+b+' bekommen '+a); };
E.setToday(46350); E.setFixedLocale('en-US');
const calc=(rows)=>{ const hf=E.HyperFormula.buildFromSheets({S:rows.map(r=>r.map(G.toHF))},E.CONFIG); return (a)=>{ const [c,r]=[C.colNum(a.match(/[A-Z]+/)[0]),Number(a.match(/\d+/)[0])-1]; let v=hf.getCellValue({sheet:0,row:r,col:c}); return v&&typeof v==='object'&&'type' in v?'#'+v.type:v; }; };
/* ---------- Engine: LibreOffice-Verhalten ---------- */
t('N()',()=>{ const v=calc([[5,'x',true,'=N(A1)','=N(B1)','=N(C1)']]); eq([v('D1'),v('E1'),v('F1')],[5,0,1]); });
t('TEXTJOIN mit Bereich',()=>{ const v=calc([['a',''],['b','=TEXTJOIN(",",TRUE(),A1:A3)'],[null]]); eq(v('B2'),'a,b'); });
t('LOOKUP letzter Treffer',()=>{ const v=calc([[1,'x'],[2,'y'],[2,'z'],['=LOOKUP(2,A1:A3,B1:B3)']]); eq(v('A4'),'z'); });
t('RANK',()=>{ const v=calc([[3,1,2,'=RANK(A1,A1:C1,1)','=RANK(A1,A1:C1)']]); eq([v('D1'),v('E1')],[3,1]); });
t('VALUE',()=>{ const v=calc([['=VALUE("12")','=VALUE("0")','=VALUE("24.11.2026")']]); eq([v('A1'),v('B1'),v('C1')],[12,0,46350]); });
t('COUNTIF leeres Kriterium = leere Zellen',()=>{ const v=calc([['a',1],[null,2],['b',3],['=COUNTIF(A1:A3,"")','=SUMIFS(B1:B3,A1:A3,"<>")','=SUMIFS(B1:B3,A1:A3,A2&"")']]); eq([v('A4'),v('B4'),v('C4')],[1,4,2]); });
t('MATCH mit Platzhalter',()=>{ const v=calc([['Bezugsfertig (Einzug)'],['x'],['=MATCH("Bezugs*",A1:A2,0)']]); eq(v('A3'),1); });
t('INDEX einzeilig = Spaltenindex',()=>{ const v=calc([['a','b','c'],['=INDEX(A1:C1,3)']]); eq(v('A2'),'c'); });
t('INDEX leere Zelle = ""',()=>{ const v=calc([[null,'=IF(INDEX(A1:A1,1)="","leer","x")']]); eq(v('B1'),'leer'); });
t('ROW(Bereich) als Matrix',()=>{ const v=calc([['erledigt',5],['offen',7],['=SMALL(IF(A1:A2="offen",B1:B2+ROW(B1:B2)/100000),1)']]); near(v('A3'),7.00002); });
t('MINIFS/MAXIFS',()=>{ const v=calc([['a',5],['a',3],['b',1],['=MINIFS(B1:B3,A1:A3,"a")','=MAXIFS(B1:B3,A1:A3,"a")']]); eq([v('A4'),v('B4')],[3,5]); });
t('AVERAGEIFS',()=>{ const v=calc([[1,10],[2,20],[3,30],['=AVERAGEIFS(B1:B3,A1:A3,">=2")']]); eq(v('A4'),25); });
t('TEXT',()=>{ const v=calc([['=TEXT(0.79,"0%")','=TEXT(7,"00")']]); eq([v('A1'),v('B1')],['79%','07']); });
t('ROUNDUP ohne Gleitkommafehler',()=>{ const v=calc([[122.72727272727272,0.1,'=ROUNDUP(A1*(1+B1),0)']]); eq(v('C1'),135); });
t('IRR',()=>{ const v=calc([[-100],[60],[60],['=IRR(A1:A3)']]); near(Math.round(v('A4')*1e6)/1e6,0.130662); });
t('FIXED',()=>{ const v=calc([['=FIXED(3720.4,0)']]); eq(v('A1'),'3,720'); });
t('HEUTE() einstellbar',()=>{ const v=calc([['=TODAY()']]); eq(v('A1'),46350); });
t('Text bleibt Text (kein Datum)',()=>{ const v=calc([['17.10.','=ISNUMBER(A1)']]); eq(v('B1'),false); });
/* ---------- Speicherformat ---------- */
const mini=()=>({schema:1,fmts:[],styles:{},validations:{},sheets:[
  {name:'Übersicht',hidden:false,cols:[],hiddenCols:[],hiddenRows:[],merges:[],fmt:{},dv:{},sty:{},inp:[['Datei'],[null],['Dateiversion','8.12','x']],val:[[null],[null],[null,null,null]]},
  {name:'Renovierungsplan',hidden:false,cols:[],hiddenCols:[],hiddenRows:[],merges:[],fmt:{},dv:{},sty:{},inp:[['Nr.','ToDo','Status','Prio'],[1,'A','offen',1,'=IF(C2="offen",1,0)'],[2,'B','=IFERROR(INDEX(Kostenplan!$C$2:$C$9,MATCH(A3,Kostenplan!$A$2:$A$9,0)),"offen")',2,'=IF(C3="offen",1,0)']],val:[[],[],[]]},
  {name:'Kostenplan',hidden:false,cols:[],hiddenCols:[],hiddenRows:[],merges:[],fmt:{},dv:{},sty:{},inp:[['Nr.','Maßnahme','Status'],[2,'B','läuft']],val:[[],[]]},
  {name:'Wissensspeicher',hidden:false,cols:[],hiddenCols:[],hiddenRows:[],merges:[],fmt:{},dv:{},sty:{},inp:[['ID','Datum','Nr.'],['W0001','01.01.2026',1]],val:[[],[]]},
  {name:'Aenderungsprotokoll',hidden:false,cols:[],hiddenCols:[],hiddenRows:[],merges:[],fmt:{},dv:{},sty:{},inp:[['Text'],['alt']],val:[[],[]]},
  {name:'Legende',hidden:false,cols:[],hiddenCols:[],hiddenRows:[],merges:[],fmt:{},dv:{},sty:{},inp:[['Legende – Version 8.12']],val:[[]]},
  {name:'Stand der Dinge',hidden:false,cols:[],hiddenCols:[],hiddenRows:[],merges:[],fmt:{},dv:{},sty:{},inp:[['Stand 8.12']],val:[[]]},
  {name:'Arbeitsweise',hidden:false,cols:[],hiddenCols:[],hiddenRows:[],merges:[],fmt:{},dv:{},sty:{},inp:Array.from({length:12},()=>[null,null]),val:Array.from({length:12},()=>[null,null])}]});
t('Kodierung verlustfrei',()=>{ const w=mini(); const d=C.decode(JSON.parse(JSON.stringify(C.encode(w)))); w.sheets.forEach((s,i)=>s.inp.forEach((row,r)=>row.forEach((x,c)=>eq((d.sheets[i].inp[r]||[])[c]??null,x,s.name+r+','+c)))); });
t('relative Formeln wandern mit',()=>{ eq(C.dec(C.enc("SUM(A2:C2)+'Laufende Kosten'!$A$86+Renovierungsplan!B$3",1,3),5,3),"SUM(A6:C6)+'Laufende Kosten'!$A$86+Renovierungsplan!B$3"); });
t('Zeichenketten in Formeln bleiben unberührt',()=>{ eq(C.dec(C.enc('IF(A2="E1","A2",B2)',1,0),2,0),'IF(A3="E1","A2",B3)'); });
/* ---------- Kern-Operationen ---------- */
t('Status über Schlüssel setzen + Protokoll',()=>{ const b=new G.Book(mini()).build(); b.apply({op:'set',sheet:'Kostenplan',key:2,c:2,input:'erledigt',who:'Test'});
  eq(b.value('Renovierungsplan',2,2),'erledigt'); eq(String(b.input('Aenderungsprotokoll',2,0)).startsWith('[Test] Kostenplan C2 (Nr. 2)'),true); });
t('sets: mehrere Zellen, ein Protokolleintrag',()=>{ const b=new G.Book(mini()).build(); b.apply({op:'sets',sheet:'Renovierungsplan',key:1,cells:{2:'läuft',3:4}});
  eq([b.value('Renovierungsplan',1,2),b.value('Renovierungsplan',1,3),b.value('Renovierungsplan',1,4)],['läuft',4,0]); eq(b.lastRow('Aenderungsprotokoll',0),2); });
t('neue Aufgabe kopiert Formeln der letzten Zeile',()=>{ const b=new G.Book(mini()).build(); const r=b.apply({op:'task',fields:{B:'Neu',D:1}});
  eq([r.nr,r.r],[3,3]); eq(b.input('Renovierungsplan',3,4),'=IF(C4="offen",1,0)'); eq(b.value('Renovierungsplan',3,4),1); eq(b.value('Renovierungsplan',3,1),'Neu'); });
t('Wissenseintrag fortlaufend',()=>{ const b=new G.Book(mini()).build(); const r=b.apply({op:'ws',fields:{inhalt:'x',nr:2}}); eq(r.id,'W0002'); eq(b.value('Wissensspeicher',2,2),2); });
t('Version fortschreiben',()=>{ const b=new G.Book(mini()).build(); b.apply({op:'version',to:'8.13',date:'24.11.2026'});
  eq([b.value('Übersicht',2,1),b.value('Legende',0,0),b.value('Stand der Dinge',0,0),b.value('Arbeitsweise',11,1)],['8.13','Legende – Version 8.13','Stand 8.13','Version 8.13 am 24.11.2026 (Renovierungsplan-Chat)']); });
t('Schnappschuss → Kodierung → neu laden rechnet gleich',()=>{ const b=new G.Book(mini()).build(); b.apply({op:'task',fields:{B:'Neu'}}); const e=JSON.parse(JSON.stringify(b.encoded()));
  const b2=new G.Book(e).build(); eq(b2.value('Renovierungsplan',3,4),1); eq(b2.input('Renovierungsplan',3,1),'Neu'); });
t('Journal-Replay auf frischer Fassung (Konfliktfall)',()=>{ const base=mini(); const a=new G.Book(JSON.parse(JSON.stringify(base))).build(); const ops=[{op:'sets',sheet:'Renovierungsplan',key:1,cells:{3:9}}];
  const remote=new G.Book(JSON.parse(JSON.stringify(base))).build(); remote.apply({op:'task',fields:{B:'vom Chat'}}); const fresh=remote.encoded();
  const m=new G.Book(fresh).build(); ops.forEach(o=>m.apply(o)); eq([m.value('Renovierungsplan',1,3),m.value('Renovierungsplan',3,1)],[9,'vom Chat']); });
t('Eine Datei je Blatt: verlustfrei',()=>{ const w=mini(); const tx=C.splitTexts(C.encodeSplit(w)); eq(Object.keys(tx).length,w.sheets.length+1); const d=C.fromTexts(tx); w.sheets.forEach((s,i)=>s.inp.forEach((row,r)=>row.forEach((x,c)=>eq((d.sheets[i].inp[r]||[])[c]??null,x,s.name)))); });
t('Eine Datei je Blatt: Änderung berührt nur ein Blatt',()=>{ const b=new G.Book(mini()).build(); const t1=C.splitTexts(b.split({})); b.setRaw('Wissensspeicher',1,7,'x'); const t2=C.splitTexts(b.split({}));
  const diff=Object.keys(t1).filter(p=>t1[p]!==t2[p]); eq(diff,['sheets/wissensspeicher.json']); });
t('Bild-Operation (Bildarchiv)',()=>{ const b=new G.Book(mini()).build(); b.apply({op:'addsheet',name:'Bildarchiv',rows:[['Nr','Kategorie','Datum','Beschreibung','Datei'],[1,'Dach','24.12.2026','Test','bilder/archiv/dach/001.jpg']]});
  let r=b.apply({op:'bild',sheet:'Bildarchiv',paths:['bilder/archiv/dach/001.jpg','bilder/archiv/dach/002.jpg']}); eq(r.neu,2);
  r=b.apply({op:'bild',sheet:'Bildarchiv',path:'bilder/archiv/dach/001.jpg'}); eq(r.neu,0); eq(b.wb.images.Bildarchiv.length,2);
  const m=b.split({}).meta; eq(m.images.Bildarchiv[1],'bilder/archiv/dach/002.jpg');
  let err=''; try{ b.apply({op:'bild',sheet:'Gibtsnicht',path:'x.jpg'}); }catch(e){ err=e.message; } eq(err.includes('Blatt fehlt'),true); });
t('Wissensspeicher: frueher + ersetzt (Status überholt)',()=>{ const b=new G.Book(mini()).build(); const a=b.apply({op:'ws',fields:{nr:2,thema:'Test',inhalt:'alt'}}); eq(a.id,'W0002');
  const n=b.apply({op:'ws',fields:{thema:'Test',inhalt:'neu',aufgabe:'2'},ersetzt:'W0002'}); eq(n.id,'W0003'); eq(n.frueher,['W0002']); eq(n.ersetzt,['W0002']);
  eq(b.input('Wissensspeicher',2,7),'überholt durch W0003'); eq(b.input('Wissensspeicher',3,7),'aktuell'); });
const RC=require('./tools/recall.js');
const memWb=()=>{ const w=mini(); const ws=w.sheets.find(s=>s.name==='Wissensspeicher');
  ws.inp=[['ID','Datum','Nr.','Thema','Typ','Inhalt','Quelle','Status','Aufgabe'],['W0001','01.12.2026',2,'Kamin','Hinweis','Kamin im Wohnzimmer prüfen','x','aktuell',''],
    ['W0002','02.12.2026','', 'Rähm','Hinweis','Streichbalken sichtbar, siehe W0001 und Nr. 1','x','überholt durch W0003',''],['W0004','01.01.2030','', 'Kamin','Frist','Kamin Termin in der Zukunft','x','aktuell',''],['W0003','03.12.2026','', 'Rähm','Hinweis','Balken neu bewertet, Kamin bleibt, siehe W0999','x','aktuell','']];
  ws.val=ws.inp.map(r=>r.map(()=>null));
  const rp=w.sheets.find(s=>s.name==='Renovierungsplan'); rp.inp[1][12]='Grundlage W0002'; rp.inp[2][12]='';
  w.sheets.push({name:'Themenstand',hidden:false,cols:[],hiddenCols:[],hiddenRows:[],merges:[],fmt:{},dv:{},sty:{},inp:[['Thema','Suchbegriffe','Stand','Entsch.','Zahlen','Offen','Aufgaben','W-Bezug','Aktualisiert'],['Schornstein','Schornstein','alt','','','','','W0001','01.12.2026']],val:[[],[]]});
  return w; };
t('recall: Synonyme, Nr.-Suche, Verweise, überholt',()=>{ const w=memWb(); let R=RC.recall(w,['Schornstein']); eq(R.hits.filter(h=>h.id).map(h=>h.id),['W0001','W0004','W0003']); eq(R.hits.some(h=>h.sheet==='Themenstand'),true);
  R=RC.recall(w,['Randbalken']); eq(R.hits.filter(h=>h.id).map(h=>h.id),['W0002','W0003']); eq(R.hits.find(h=>h.id==='W0002').old,true); eq(R.refW.map(e=>e.id),['W0001']); eq(R.refN.map(t=>t.nr),[1]); eq(R.missingW,['W0999']);
  R=RC.recall(w,['2']); eq(R.hits.filter(h=>h.id).map(h=>h.id),['W0001']); R=RC.recall(w,['schacht','rähm']); eq(R.hits.filter(h=>h.id).map(h=>h.id),['W0003']); R=RC.recall(w,['kamin','streichbalken'],{oder:true}); eq(R.hits.filter(h=>h.id).length,4);
  if(!RC.fmtRecall(RC.recall(w,['Rähm'])).includes('⚠')) throw new Error('überholt nicht markiert'); });
t('lint: fehlender Verweis, überholte Grundlage, Themenstand veraltet',()=>{ const f=RC.lint(memWb(),46380); const a=f.map(x=>x.art);
  for(const k of ['Verweis fehlt','überholte Grundlage','Themenstand veraltet']) if(!a.includes(k)) throw new Error('fehlt: '+k+' in '+JSON.stringify(f)); if(JSON.stringify(f).includes('W0004')) throw new Error('Zukunftsdatum gezählt'); });
t('Foto-Operation',()=>{ const b=new G.Book(mini()).build(); b.apply({op:'foto',nr:2,path:'bilder/aufgaben/2-x.jpg',date:'24.11.2026'}); eq(b.wb.fotos[2].length,1); const m=b.split({}).meta; eq(m.fotos[2][0].path,'bilder/aufgaben/2-x.jpg'); });
t('Protokoll zeigt Datum als TT.MM.JJJJ',()=>{ const b=new G.Book(mini()).build(); b.apply({op:'sets',sheet:'Renovierungsplan',key:1,cells:{15:46350}}); if(!String(b.input('Aenderungsprotokoll',2,0)).includes('24.11.2026')) throw new Error(b.input('Aenderungsprotokoll',2,0)); });
t('Worker: nur erlaubte Pfade schreibbar',()=>{ const src=fs.readFileSync(__dirname+'/worker/worker.js','utf8'); for(const s of ['force: false','same(','X-Read-Key','stale base']) if(!src.includes(s)) throw new Error('fehlt: '+s); });
/* ---------- Oberfläche (ui-logic.js, ohne DOM) ---------- */
const UL=require('./ui-logic.js'); const T0=46350; const mk=(nr,o)=>Object.assign({nr,t:'A'+nr,st:'offen',prio:3,due:null,own:null,amp:'',ausf:'',gew:'',etappe:'',bem:'',eig:''},o);
t('3-Wochen-Übersicht: isoWeek, weekPlan, agenda.js (1.27.0)',()=>{ const U=UL; const S=(y,m,d)=>Math.round((Date.UTC(y,m-1,d)-Date.UTC(1899,11,30))/864e5);
  eq(U.isoWeek(S(2026,12,31)),{kw:53,year:2026}); eq(U.isoWeek(S(2027,1,4)),{kw:1,year:2027}); eq(U.isoWeek(S(2027,6,15)).kw,24); eq(U.weekStart(S(2026,12,31)),S(2026,12,28));
  const T=S(2026,12,31); const it=[{date:T-3,kind:'task',title:'alt',x:{prio:1}},{date:T,kind:'frist',title:'Bauamt'},{date:T+2,kind:'task',title:'A',x:{prio:2}},{date:T+5,kind:'zahlung',title:'Z',val:-10,noOver:true},{date:T+20,kind:'task',title:'Ende',x:{prio:1}},{date:T+21,kind:'task',title:'zu spät',x:{}},{date:T-5,kind:'zahlung',title:'alt Z',noOver:true}];
  const P=U.weekPlan(it,T,21,[{date:T+3,kind:'task',title:'Anstoß',x:{prio:1}},{date:T+40,kind:'task',title:'später',x:{}}]);
  eq(P.over.map(z=>z.title),['alt']); eq(P.weeks.length,4); eq(P.weeks[0].current,true); eq(P.weeks[0].kw,53); eq(P.weeks[0].from,T); eq(P.weeks[3].to,T+20);
  eq(P.weeks[0].termine.map(z=>z.title),['Bauamt']); eq(P.weeks[0].tasks.map(z=>z.title),['A']); eq(P.weeks[1].zahl.length,1); eq(P.weeks[3].tasks.map(z=>z.title),['Ende']);
  eq(P.counts,{termine:1,tasks:2,zahl:1,over:1,anstoss:1});
  const A=require('./tools/agenda.js'); const sheet=(name,inp)=>({name,inp,val:inp.map(r=>r.map(()=>null))});
  const rp=[['Nr.','ToDo','Status','Prio']]; const row=(nr,t,st,prio,own,anst)=>{ const r=new Array(29).fill(null); r[0]=nr;r[1]=t;r[2]=st;r[3]=prio;r[25]=own;r[27]=anst; return r; };
  rp.push(row(1,'Erledigt','erledigt',1,T+1,null),row(2,'Termin machen','offen',1,T+2,null),row(3,'Vorlauf','offen',2,T+60,T+5),row(4,'Überfällig P2','offen',2,T-9,null));
  const w={sheets:[sheet('Renovierungsplan',rp),sheet('Fristen',[['Datum','Was','Art','Nr','erledigt'],[T+1,'Bauamt Eutin','Behörde',418,'nein'],[T+2,'Erledigt','x',1,'ja']]),sheet('Regelmäßige Wartung',[['Nr'],['WA-01',null,'Boiler',null,null,null,null,null,T+4]])]};
  const Q=A.plan(w,T,21); eq(Q.counts.tasks,1); eq(Q.counts.termine,2); eq(Q.counts.anstoss,1); eq(Q.counts.over,1);
  const tx=A.toText(Q); eq(/Termin machen/.test(tx)&&/Bauamt Eutin/.test(tx)&&/spätestens/.test(tx),true); eq(/Überfällig P2/.test(tx),false);
  const h=A.toHTML(Q,{stand:'x'}); eq(/<title>Gahlendorf – nächste 3 Wochen<\/title>/.test(h)&&/KW 53/.test(h)&&!/Erledigt/.test(h),true); });
t('Elektroplan: Richtwerte, Assistent, IDs, Prüfung, Stückliste, Zonen (1.24.0)',()=>{ const U=UL;
  eq(U.elTypGuess('Kinderzimmer 2'),'schlaf'); eq(U.elTypGuess('Gäste-WC'),'wc'); eq(U.elTypGuess('Diele'),'flur'); eq(U.elTypGuess('Küche'),'kueche'); eq(U.elTypGuess('Party'),'wohn');
  eq(U.elSoll({name:'Wohnen',flaeche:18,stufe:1}).sd,4); eq(U.elSoll({name:'Wohnen',flaeche:26,stufe:2}).sd,11); eq(U.elSoll({name:'Bad',stufe:3}).sd,5);
  eq(U.elSoll({name:'Küche',stufe:1,afl:2.4}).sd,3+2*2); eq(U.elSoll({name:'Schlafen',flaeche:12,stufe:1,betten:2}).sd,6); eq(U.elSoll({name:'Schlafen',flaeche:12,stufe:1,betten:2,tueren:1}).schalt,3);
  const room={code:'WOH',name:'Wohnen',flaeche:26.6,stufe:2,tueren:2,tv:'ja',lan:'ja'}; const L=U.elSuggest(room);
  const sd=L.filter(x=>U.EL_ART[x.art].sd).reduce((a,x)=>a+x.fach,0); eq(sd,11); eq(L.filter(x=>x.art==='W').length,2); eq(L.some(x=>x.art==='LAN'),true); eq(L.every(x=>U.EL_ART[x.art]),true);
  const K=U.elSuggest({code:'KUE',name:'Küche',stufe:2,afl:2.4,geraete:'Kühlschrank, Herd, Geschirrspüler'}); eq(K.some(x=>x.art==='H4'),true); eq(K.filter(x=>x.art==='SDA').length,2);
  eq(U.elSuggest({code:'BAD',name:'Bad',stufe:2}).some(x=>x.art==='AP'&&/Lüfter/.test(x.zweck)),true);
  eq(U.elNextId('WOH',['WOH-01','WOH-03','KUE-07']),'WOH-04'); eq(U.elNextId('kue',[]),'KUE-01');
  const pts=L.map((x,i)=>({...x,raum:'WOH',id:'WOH-'+(i+1),status:'geplant'})); eq(U.elCheck(room,pts).ok,true); pts.forEach(p=>{ if(U.EL_ART[p.art].sd) p.status='entfällt'; }); const c=U.elCheck(room,pts); eq(c.ok,false); eq(c.miss[0],'11 Steckdose(n)');
  const Su=U.elSummary([{art:'SD',fach:3,status:'geplant',kreis:'F1'},{art:'S',fach:1,status:'geprüft',kreis:'F1'},{art:'L',status:'geplant'},{art:'SD',fach:2,status:'entfällt'}]);
  eq(Su.total,3); eq(Su.dosen,5); eq(Su.rahmen,{1:1,3:1}); eq(Su.byKreis,{F1:2,'ohne Kreis':1}); eq(Su.offen,2); eq(U.elArtOf('Steckdose').k,'SD'); eq(U.elArtOf('Lichtauslass Decke').k,'L'); eq(U.elArtOf(''),null);
  const Z=U.elZones(400,250,[{from:100,to:200}],true); eq(Z.length,7); eq(U.elInZone(Z,50,30),true); eq(U.elInZone(Z,250,70),false); eq(U.elInZone(Z,350,215),true);
  eq(UL.AREAS.bauen.items.some(x=>x[0]==='elektro'),true); eq(UL.MAIN.bauen.includes('elektro'),true); eq(UL.navSplit('bauen',UL.AREAS.bauen.items,'baustelle').main.some(x=>x[0]==='elektro'),true); eq(UL.VIEW_SHEETS['Elektroplan'],'elektro'); eq(U.EL_HDR.length,18); eq(U.ER_HDR.length,19); });
t('Start: „Heute dran“ höchstens 5, fester Termin zuerst, nur Prio 1–2',()=>{ const ts=[mk(1,{prio:1,due:T0-30}),mk(2,{prio:2,due:T0}),mk(3,{prio:5,due:T0-90}),mk(4,{prio:4,own:T0,due:T0}),mk(5,{prio:1,due:T0+3}),mk(6,{prio:1,due:T0-1,st:'erledigt'}),
  ...[7,8,9,10,11].map(n=>mk(n,{prio:2,due:T0-5}))]; const f=UL.focusTasks(ts,T0,5); eq(f.length,5); eq(f[0].nr,4); eq(f.map(x=>x.nr).includes(3),false); eq(f.map(x=>x.nr).includes(5),false); eq(f[1].nr,1); });
t('Aufräumen: nur überfällig, ohne erledigte/übersprungene, wichtigste zuerst',()=>{ const ts=[mk(1,{prio:3,due:T0-2}),mk(2,{prio:1,due:T0-1}),mk(3,{due:T0}),mk(4,{due:T0-9,st:'entfällt'}),mk(5,{prio:1,due:T0-20})];
  eq(UL.triageList(ts,T0).map(x=>x.nr),[5,2,1]); eq(UL.triageList(ts,T0,new Set([5])).map(x=>x.nr),[2,1]); });
t('Datum +1 Monat am Monatsende',()=>{ const d=UL.fromYMD(2027,0,31); const m=UL.addMonths(d,1); const x=UL.toDate(m); eq([x.getUTCFullYear(),x.getUTCMonth(),x.getUTCDate()],[2027,1,28]); eq(UL.addMonths(T0,3)-T0,92); });
t('Statusanzeige in Klartext',()=>{ eq(UL.syncLabel('synchron',0,true),'Alles gespeichert'); eq(UL.syncLabel('geändert',3,true),'3 warten'); eq(UL.syncLabel('gespeichert · sendet in 2 Min.',1,true),'1 · sendet in 2 Min.');
  eq(UL.syncLabel('lokal',0,false),'nur lokal'); eq(UL.syncLabel('lokal',2,false),'2 nur lokal'); eq(UL.engineLabel('lädt',5000,10000),'startet 50 %'); });
t('Aufgaben: Filter Etappe/Gewerk, ohne Datum, Sortierung',()=>{ const ts=[mk(1,{etappe:'E1',gew:'Elektro',due:T0+5,prio:2}),mk(2,{etappe:'E1',gew:'Dach',prio:1}),mk(3,{etappe:'E3',due:T0+1,prio:1}),mk(4,{st:'erledigt',erl:T0})];
  eq(UL.filterTasks(ts,{a:'offen',et:'E1'}).map(x=>x.nr),[1,2]); eq(UL.filterTasks(ts,{a:'ohne'}).map(x=>x.nr),[2]); eq(UL.filterTasks(ts,{a:'offen',s:'prio'}).map(x=>x.nr),[3,2,1]);
  eq(UL.filterTasks(ts,{a:'offen',s:'nrab'}).map(x=>x.nr),[3,2,1]); eq(UL.filterTasks(ts,{a:'offen',q:'2'}).map(x=>x.nr),[2]); eq(UL.filterTasks(ts,{a:'erledigt'}).map(x=>x.nr),[4]); });
t('Aufgabennummern im Text erkennen',()=>{ eq(UL.taskRefs('siehe Nr. 511 und Nr. 505, 56, 504; Statik (Nr. 25/487)'),[511,505,56,504,25,487]); eq(UL.taskRefs('ohne'),[]); eq(UL.numList('82, 207 · SH-20'),[82,207,20]); eq(UL.numList(7),[7]); });
t('Monatliche Kosten: aktiv ab/bis, Szenario allein/gemeinsam, Vermietung, Rücklage, Kreditrate des Monats',()=>{ const M=UL.fromYMD(2027,0,1), A=UL.fromYMD(2027,3,1);
  const rows=[{bereich:'Einkommen Lars',posten:'Gehalt',art:'Einnahme',person:'Lars',mon:4000},{bereich:'Einkommen Mio',posten:'Gehalt Mio',art:'Einnahme',person:'Mio',mon:1800},
   {bereich:'Privat Mio',posten:'Handy',art:'Ausgabe',person:'Mio',mon:30},{bereich:'Gahlendorf laufend',posten:'Strom',art:'Ausgabe',person:'Lars',mon:123},
   {bereich:'Gahlendorf laufend',posten:'Rücklage Instandhaltung',art:'Ausgabe',person:'Lars',mon:200,ruecklage:true},
   {bereich:'Gahlendorf Hauptkredite',posten:'Kredit FuchsBau',art:'Ausgabe',person:'Lars',mon:1149.71,credit:'fb'},
   {bereich:'Gahlendorf Zusatzkredite',posten:'Wüstenrot',art:'Ausgabe',person:'Lars',mon:354.78,ab:M},
   {bereich:'Privat Mio',posten:'DSL',art:'Ausgabe',person:'Mio',mon:80,bis:UL.fromYMD(2027,1,20)},
   {bereich:'Gahlendorf Vermietung',posten:'Mieteinnahmen',art:'Einnahme',person:'Lars',mon:2230,verm:true,ab:UL.fromYMD(2027,1,20)},
   {bereich:'Gahlendorf Zimmermieten (Detail)',posten:'Miete EG',art:'Einnahme',person:'Lars',mon:550,detail:true,verm:true}];
  const cm={[2027*12+0]:{fb:757.58,kfw:354.17},[2027*12+3]:{fb:1149.71,kfw:354.17}};
  const a=UL.budgetMonth(rows,M,{scen:'allein',credit:UL.creditFor(cm,M)}); eq([a.ein,Math.round(a.aus*100)/100,Math.round(a.gahl*100)/100,a.ruecklage],[4000,1235.36,1235.36,200]);
  const dez=UL.budgetMonth(rows,UL.fromYMD(2026,11,1),{scen:'allein'}); eq(Math.round(dez.aus*100)/100,1272.71);
  const g=UL.budgetMonth(rows,M,{scen:'gemeinsam',credit:UL.creditFor(cm,M)}); eq([g.ein,Math.round(g.aus*100)/100],[5800,1345.36]);
  const ap=UL.budgetMonth(rows,A,{scen:'gemeinsam',verm:true,credit:UL.creditFor(cm,A)}); eq([ap.ein,Math.round(ap.aus*100)/100],[8030,1657.49]);
  eq(UL.creditFor(cm,UL.fromYMD(2028,5,1)).fb,1149.71); eq(UL.creditFor(cm,UL.fromYMD(2026,5,1)),{fb:0,kfw:0,vor:true}); eq(a.groups.find(x=>x.bereich==='Gahlendorf laufend').sum,-123); });
t('Reiter „Monatlich“ vorhanden',()=>{ const h=fs.readFileSync(__dirname+'/index.html','utf8'); for(const x of ['VIEWS.monat=','function budDlg','function newBudDlg']) if(!h.includes(x)) throw new Error('fehlt: '+x); });
t('Bereiche: Zuordnung, Archiv, jede Ansicht hat einen Bereich',()=>{ eq(UL.AREA_ORDER,['heute','bauen','geld','haus','wissen']); eq(UL.areaOf('card:Werkzeug'),'bauen'); eq(UL.areaOf('blatt:Werkzeug'),'bauen'); eq(UL.areaOf('monat'),'geld'); eq(UL.areaOf('kontakte'),'haus'); eq(UL.areaOf('start'),'heute'); eq(UL.areaOf('blatt:Unbekannt'),'wissen');
  eq(UL.archiveSheets(['Legende','Werkzeug','Budget','Listen']),['Legende','Listen']);
  const h=fs.readFileSync(__dirname+'/index.html','utf8'); for(const a of UL.AREA_ORDER) for(const [k] of UL.AREAS[a].items){ if(/^(blatt|bericht|card|seite):/.test(k)) continue; if(!h.includes('VIEWS.'+k+'=')) throw new Error('Ansicht fehlt: '+k); } if(!h.includes('VIEWS.seite=')) throw new Error('Ansicht seite fehlt'); });
t('Telefon und Mail antippbar, HTML sicher',()=>{ eq(UL.linkify('Tel 04371 506-0 · info@stadt.de <b>'),'Tel <a href="tel:043715060">04371 506-0</a> · <a href="mailto:info@stadt.de">info@stadt.de</a> &lt;b&gt;'); eq(UL.linkify('am 24.10.2026'),'am 24.10.2026'); });
t('Sicherung: Dateiname',()=>{ eq(UL.backupName(new Date(2026,10,30,7,5),'8.72'),'Gahlendorf_Sicherung_8.72_2026-11-30_0705'); });
t('Oberfläche 1.4: Bereiche, Suche, Karten, Sicherung',()=>{ const h=fs.readFileSync(__dirname+'/index.html','utf8'); for(const x of ['data-area="bauen"','id="srchChip"','VIEWS.card=','VIEWS.suche=','VIEWS.geld=','VIEWS.haus=','VIEWS.archiv=','async function backupNow','data-act="backup"','function areaNav']) if(!h.includes(x)) throw new Error('fehlt: '+x); });
t('Fehlerlog: Ringpuffer und Text',()=>{ let L=[]; for(let i=0;i<305;i++) L=UL.logPush(L,{t:'T'+i,lvl:'error',area:'A',msg:'m'+i},300); eq(L.length,300); eq(L[0].msg,'m5');
  const t=UL.logText([{t:'1',lvl:'info',area:'Sync',msg:'ok'},{t:'2',lvl:'error',area:'Sicherung',msg:'NotAllowedError: Permission denied',x:'stack',v:'1.4.1',tab:'einst'}],{App:'1.4.1'});
  if(!t.includes('App: 1.4.1')||t.indexOf('Sicherung')>t.indexOf('Sync')||!t.includes('ERROR Sicherung: NotAllowedError')||!t.includes('    stack')) throw new Error(t); });
t('Oberfläche 1.4.1: Fehlerlog + Sicherung mit eigenem Teilen-Tipp',()=>{ const h=fs.readFileSync(__dirname+'/index.html','utf8'); for(const x of ['const LOG=','VIEWS.log=','data-act="lgcopy"',"addEventListener('unhandledrejection'",'id="bkT"','id="bkX"','async function checkUpdate','compression:true','DecompressionStream']) if(!h.includes(x)) throw new Error('fehlt: '+x); eq(UL.areaOf('log'),'wissen'); });
t('Teilen: nur von Chrome erlaubte Dateitypen (Ursache „Permission denied“)',()=>{ eq(UL.shareAllowed('a.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),false); eq(UL.shareAllowed('a.json.gz','application/gzip'),false); eq(UL.shareAllowed('a.json','application/json'),false);
  eq(UL.shareAllowed('Gahlendorf_Daten.txt','text/plain'),true); eq(UL.shareAllowed('x.TXT','text/plain;charset=utf-8'),true); eq(UL.shareAllowed('x.txt','application/json'),false); eq(UL.shareAllowed('p.pdf','application/pdf'),true);
  const h=fs.readFileSync(__dirname+'/index.html','utf8'); if(/canShare\(/.test(h)) throw new Error('canShare() meldet bei Chrome fälschlich true – U.shareAllowed nehmen'); if(!h.includes("_Daten.txt'")) throw new Error('Daten-Textdatei fehlt'); if(!h.includes('.txt,application/json')) throw new Error('Import .txt'); });
t('Systemprüfung: Blätter, Formelfehler, Zusammenfassung, Alter',()=>{ eq(UL.missingSheets(UL.REQUIRED_SHEETS),[]); eq(UL.missingSheets(['Übersicht']).includes('Kostenplan'),true);
  const wb={sheets:[{name:'A',val:[[1,{e:'#REF!'}],[null,{e:'#DIV/0!'}]]},{name:'B',val:[[2]]}]}; const fe=UL.formulaErrors(wb,1); eq(fe.n,2); eq(fe.list,['A Z1/S2: #REF!']); eq(UL.formulaErrors({sheets:[]}).n,0);
  eq(UL.healthWorst([{st:'ok'},{st:'info'}]),'ok'); eq(UL.healthWorst([{st:'ok'},{st:'warn'}]),'warn'); eq(UL.healthWorst([{st:'warn'},{st:'err'},{st:'ok'}]),'err');
  eq(UL.healthText([{st:'err',label:'Sync',detail:'Fehler'},{st:'ok',label:'Kern',detail:'bereit'}]),'✗ Sync: Fehler\n✓ Kern: bereit');
  eq(UL.ageText(null),'nie'); eq(UL.ageText(20000),'gerade eben'); eq(UL.ageText(5*60000),'vor 5 Min.'); eq(UL.ageText(3*3600000),'vor 3 Std.'); eq(UL.ageText(5*864e5),'vor 5 Tagen'); eq(UL.areaOf('pruef'),'wissen'); });
t('Fehlerlog im Daten-Repo: Pfad passt zur Worker-Freigabe, gehört nicht zur Arbeitsmappe',()=>{ const d=UL.devId(); if(!/^[a-z0-9]{6}$/.test(d)) throw new Error(d);
  const p=UL.logPath(d); eq(UL.isLogPath(p),true); eq(UL.isLogPath('sheets/kostenplan.json'),false); eq(UL.logPath('AB-1'),'sheets/app-log-ab1.json');
  const wsrc=fs.readFileSync(__dirname+'/worker/worker.js','utf8'); const WRITE=eval(wsrc.match(/WRITE: (\[.*?\]),\n/)[1]); if(!WRITE.some(re=>re.test(p))) throw new Error('Worker lässt '+p+' nicht zu');
  const L=[]; for(let i=0;i<250;i++) L.push({t:'T'+i,lvl:'info',area:'A',msg:'m',x:'y'.repeat(4000)}); const f=UL.logFile(L,{App:'1.5.0'},[{id:'a',st:'ok',label:'x',detail:'y'}]);
  eq(f.entries.length,200); eq(f.entries[0].t,'T50'); eq(f.entries[0].x.length,1500); eq(f.format,'gahlendorf-app-log/1'); eq(L[0].x.length,4000);
  const t=UL.logText([{t:'1',lvl:'error',area:'A',msg:'m',bc:'Ansicht einst › Tipp backup'}],{App:'1.5.0'},[{st:'warn',label:'Sync',detail:'alt'}]); if(!t.includes('Systemprüfung:\n! Sync: alt')||!t.includes('Zuvor: Ansicht einst › Tipp backup')) throw new Error(t);
  const h=fs.readFileSync(__dirname+'/index.html','utf8'); for(const x of ['const HEALTH=','VIEWS.pruef=','async function logUpload','function logPayload','!U.isLogPath(p)','data-act="lgup"','function crumb(','healthBadge()']) if(!h.includes(x)) throw new Error('fehlt: '+x); });
t('1.6: Klartext-Fehler, Wiederholung, Suche-Ranking, Sammelaktion, Unterleiste',()=>{ eq(UL.errText('key').startsWith('Schlüssel abgelehnt'),true); eq(UL.errText('tree 502').includes('versucht es gleich erneut'),true); eq(UL.errText('x',413).startsWith('Zu groß'),true);
  eq(UL.errText('Senden: Zeitüberschreitung nach 90 s (Senden)').includes('antwortet nicht'),true); eq(UL.errText('Failed to fetch').startsWith('Keine Verbindung'),true); eq(UL.errText('irgendwas'),'irgendwas');
  eq([0,1,2,3,9].map(UL.retryDelay),[30000,120000,300000,900000,900000]);
  const ts=[{nr:5,st:'erledigt'},{nr:511,st:'entfällt'},{nr:7,st:'offen'},{nr:8,st:'läuft'}]; eq(UL.rankTasks(ts,'511').map(x=>x.nr),[511,7,8,5]); eq(UL.rankTasks(ts,'Ofen').map(x=>x.nr),[7,8,5,511]);
  eq(UL.bulkShift([{nr:1,st:'offen',due:10,prio:1},{nr:2,st:'offen',due:10,prio:3},{nr:3,st:'erledigt',due:10,prio:5},{nr:4,st:'läuft',due:30,prio:5},{nr:6,st:'läuft',due:5,prio:4}],20,3),[2,6]);
  const it=UL.AREAS.bauen.items; const sp=UL.navSplit('bauen',it,'aufgaben'); eq(sp.main.length<=6,true); eq(sp.main.length+sp.more.length,it.filter(x=>x[2]!==true).length); eq(UL.navSplit('haus',UL.AREAS.haus.items,'card:Freizeit').main.some(x=>x[0]==='card:Freizeit'),true);
  for(const a of UL.AREA_ORDER) for(const k of UL.MAIN[a]) if(!UL.AREAS[a].items.some(x=>x[0]===k)) throw new Error('MAIN '+a+': '+k); });
t('1.6: Zeile per Fingerabdruck wiederfinden, sonst Fehler; Sammelaktion in einem Rechengang',()=>{ const b=new G.Book({schema:1,sheets:[{name:'Fristen',inp:[['Datum','Was','Typ','Nr','Erledigt'],[1,'A','x',null,null],[2,'B','x',null,null],[3,'C','x',null,null]],val:[]},{name:'Aenderungsprotokoll',inp:[['x']],val:[]}]}).build();
  b.apply({op:'set',sheet:'Fristen',r:2,c:4,input:'ja',match:{c:1,v:'B'}}); eq(b.value('Fristen',2,4),'ja');
  b.hf.addRows(b.sid('Fristen'),[1,1]); b.apply({op:'set',sheet:'Fristen',r:2,c:4,input:'ja',match:{c:1,v:'C'}}); eq(b.value('Fristen',4,4),'ja'); eq(b.value('Fristen',3,4),'ja'); eq(b.value('Fristen',2,4),null);
  let err=''; try{ b.apply({op:'set',sheet:'Fristen',r:1,c:4,input:'ja',match:{c:1,v:'gibt es nicht'}}); }catch(e){ err=e.message; } eq(/nicht mehr gefunden/.test(err),true);
  b.apply({op:'bulk',sheet:'Fristen',rows:[{r:2,match:{c:1,v:'A'},cells:{3:7}},{r:3,match:{c:1,v:'B'},cells:{3:8}}],what:'Test'}); eq([b.value('Fristen',2,3),b.value('Fristen',3,3)],[7,8]);
  const h=fs.readFileSync(__dirname+'/index.html','utf8'); for(const x of ['function fetchT(','AbortController','recoverEngine(','queueReplay()',"IDB.set('snapSeq'",'U.retryDelay(','function importFile(','keine Gahlendorf-Arbeitsmappe','function bulkDlg(','data-act="srchall"','Warten auf Antwort','function idCol(']) if(!h.includes(x)) throw new Error('fehlt: '+x);
  if(!fs.readFileSync(__dirname+'/tools/wbcli.js','utf8').includes("setFixedLocale('de-DE')")) throw new Error('wbcli de-DE'); });
t('1.6: Schrittfolge – Fälligkeit nie vor der offenen Voraussetzung',()=>{ const ts=[{nr:1,st:'offen',due:100,dep:'2'},{nr:2,st:'läuft',due:200,dep:'3'},{nr:3,st:'offen',due:300,dep:''},{nr:4,st:'offen',due:50,dep:'5, 1'},{nr:5,st:'erledigt',due:900,dep:''},{nr:6,st:'offen',due:10,dep:'7'},{nr:7,st:'offen',due:20,dep:'6'}];
  UL.propagateDue(ts); eq(ts.map(x=>x.due),[300,300,300,300,900,20,20]); eq(ts[0].wartet,2); eq(ts[3].wartet,1); eq(ts[0].dueSheet,100); eq(ts[4].wartet,undefined); });
t('1.6.1: mehrere Änderungen in einem Rechengang (applyMany)',()=>{ const b=new G.Book({schema:1,sheets:[{name:'Fristen',inp:[['Datum','Was','Typ','Nr','Erledigt'],[1,'A','x',null,null],[2,'B','x',null,null],[3,'C','x',null,'=E3&"!"']],val:[]},{name:'Aenderungsprotokoll',inp:[['x']],val:[]}]}).build();
  const r=b.applyMany([{op:'set',sheet:'Fristen',r:1,c:4,input:'ja',seq:1},{op:'sets',sheet:'Fristen',r:2,cells:{4:'ja',2:'y'},seq:2,match:{c:1,v:'B'}},{op:'set',sheet:'Fristen',r:1,c:4,input:'nein',seq:3,match:{c:1,v:'weg'}},{op:'bulk',sheet:'Fristen',rows:[{r:1,cells:{3:7}}],seq:4,what:'t'}]);
  eq(r.map(x=>x.ok),[true,true,false,true]); eq([b.value('Fristen',1,4),b.value('Fristen',2,4),b.value('Fristen',2,2),b.value('Fristen',1,3),b.value('Fristen',3,4)],['ja','ja','y',7,'ja!']); eq(b.height('Aenderungsprotokoll')>=4,true);
  const h=fs.readFileSync(__dirname+'/index.html','utf8'); for(const x of ["engineCall('ops',{ops})","engineCall('ops',{ops:S.journal})",'S.flushing']) if(!h.includes(x)) throw new Error('fehlt: '+x);
  if(!fs.readFileSync(__dirname+'/engine-worker.js','utf8').includes("cmd==='ops'")) throw new Error('Worker ops'); });
t('1.6.2: Abhängigkeits-Hinweise in der App (wie frühere Spalte J)',()=>{ const ts=[{nr:1,st:'erledigt',dep:'2',prio:2,etn:1},{nr:2,st:'offen',dep:'',prio:3,etn:3},{nr:3,st:'offen',dep:'2, 4, 9, 4',prio:2,etn:2},{nr:4,st:'entfällt',dep:'',prio:1,etn:1},{nr:5,st:'offen',dep:'5',prio:1,etn:1}];
  const h=UL.depHints(ts); eq(h[1],['Erledigt, aber Vorgänger noch offen: Nr. 2.']); eq(h[3],['Abhängigkeit unbekannt oder doppelt eingetragen: Nr. 9, 4.','Vorgänger Nr. 4 entfällt – Ziel-Nr. eintragen.','Prio-Regel: Vorgänger Nr. 2 ist später eingestuft.','Etappen-Regel: Vorgänger Nr. 2 liegt in einer späteren Etappe.']); eq(h[2],undefined); eq(h[5],undefined); });
t('1.6.3: Senden nur, wenn der lokale Stand zur Repo-Basis passt',()=>{ const h=fs.readFileSync(__dirname+'/index.html','utf8'); for(const x of ['async function setTB(','S.engBase=S.textsBase','if(eb!==S.textsBase)','if(S.base&&S.textsBase!==S.base.commit)',"await setTB(base.commit); setWB(WBCodec.fromTexts(S.texts)); await startEngine();","IDB.get('textsBase')"]) if(!h.includes(x)) throw new Error('fehlt: '+x); });
t('1.6.4: nur ein Abgleich gleichzeitig',()=>{ const h=fs.readFileSync(__dirname+'/index.html','utf8'); for(const x of ['async function withSync(','if(!inner) return withSync(','await pull(true,true,true)','S.logUp=true; S.syncBusy=true;']) if(!h.includes(x)) throw new Error('fehlt: '+x); if(/await pull\(true,true\);/.test(h)) throw new Error('inneres pull ohne inner-Flag'); });
t('1.7.0: Arbeitszeit-Schalter – Gehalt linear 35/40',()=>{ const rows=[{bereich:'Einkommen Lars',posten:'Gehalt Lars netto (Grundbetrag)',art:'Einnahme',person:'Lars',mon:4000,turnus:'monatlich'},{bereich:'Hamburg',posten:'Miete',art:'Einnahme',person:'Lars',mon:1000},{bereich:'Einkommen Mio',posten:'Gehalt Mio',art:'Einnahme',person:'Mio',mon:1850},{bereich:'Privat',posten:'Handy',art:'Ausgabe',person:'Lars',mon:500}];
  const m=UL.fromYMD(2027,0,1); const a=UL.budgetMonth(rows,m,{scen:'gemeinsam'}), b=UL.budgetMonth(rows,m,{scen:'gemeinsam',std:35}), c=UL.budgetMonth(rows,m,{scen:'gemeinsam',std:40});
  eq(a.ein,6850); eq(c.ein,6850); eq(b.ein,3500+1000+1850); const rows2=rows.map((x,i)=>i===0?Object.assign({},x,{b35:3700}):x); const d=UL.budgetMonth(rows2,m,{scen:'gemeinsam',std:35}); eq(d.ein,3700+1000+1850); eq(d.groups.find(g=>g.bereich==='Einkommen Lars').items[0].stdSrc,'Abrechnung'); eq(b.rest-a.rest,-500); eq(b.groups.find(g=>g.bereich==='Einkommen Lars').items[0].std,35); eq(a.groups.find(g=>g.bereich==='Einkommen Lars').items[0].std,undefined);
  const h=fs.readFileSync(__dirname+'/index.html','utf8'); if(!h.includes('data-act="bstd"')||!h.includes('std:S.filter.bstd||40')) throw new Error('Schalter fehlt'); });
t('1.7.2: vor der ersten Kreditauszahlung keine Rate',()=>{ const map={[2027*12+0]:{fb:757.58,kfw:354.17},[2027*12+3]:{fb:1149.71,kfw:354.17}}; eq(UL.creditFor(map,UL.fromYMD(2026,11,1)),{fb:0,kfw:0,vor:true}); eq(UL.creditFor(map,UL.fromYMD(2027,1,1)).fb,757.58); eq(UL.creditFor(map,UL.fromYMD(2029,11,1)).fb,1149.71); eq(UL.creditFor({},UL.fromYMD(2027,1,1)),null);
  const rows=[{bereich:'Gahlendorf Kredite',posten:'Kredit FuchsBau',art:'Ausgabe',person:'Lars',mon:1149.71,credit:'fb'}]; eq(UL.budgetMonth(rows,UL.fromYMD(2026,11,1),{credit:UL.creditFor(map,UL.fromYMD(2026,11,1))}).aus,0); eq(Math.round(UL.budgetMonth(rows,UL.fromYMD(2027,0,1),{credit:UL.creditFor(map,UL.fromYMD(2027,0,1))}).aus),758); });
t('Zuletzt geöffnet',()=>{ eq(UL.pushRecent(['a','b','c'],'b',3),['b','a','c']); eq(UL.pushRecent(['a','b','c'],'d',3),['d','a','b']); });
t('Bereiche: Liste ohne „frei“, Umbenennen mit Überblick und Hinweisen',()=>{
  eq(UL.bereichList([{bereich:'A'},{bereich:'frei (neuer Posten)'},{bereich:'B'},{bereich:'A'},{bereich:''}]),['A','B']);
  const bud=[{r:5,v:'Gahlendorf laufend'},{r:6,v:'Privat'},{r:7,v:'Gahlendorf laufend'},{r:8,v:'frei (neuer Posten)'}], fu=[{r:36,v:'Gahlendorf laufend'},{r:37,v:'Privat'}];
  const x=UL.renameBereich('Gahlendorf laufend','  Gahlendorf   Betrieb ',bud,fu); eq([x.n,x.fu,x.warn.length],[2,1,0]);
  eq(x.ops[0],{op:'bulk',sheet:'Budget',rows:[{r:5,match:{c:0,v:'Gahlendorf laufend'},cells:{0:'Gahlendorf Betrieb'}},{r:7,match:{c:0,v:'Gahlendorf laufend'},cells:{0:'Gahlendorf Betrieb'}}],what:'Bereich umbenennen: Gahlendorf laufend → Gahlendorf Betrieb'});
  eq(x.ops[1].sheet,'Finanzen Überblick'); eq(x.ops[1].rows,[{r:36,match:{c:0,v:'Gahlendorf laufend'},cells:{0:'Gahlendorf Betrieb'}}]);
  if(!/davon Gahlendorf/.test(UL.renameBereich('Gahlendorf laufend','Haus',bud,fu).warn.join())) throw new Error('Warnung Präfix');
  if(!/zusammengelegt/.test(UL.renameBereich('Privat','Gahlendorf laufend',bud,fu).warn.join())) throw new Error('Warnung zusammenlegen');
  if(!/Vermietung/.test(UL.renameBereich('Gahlendorf laufend','Gahlendorf Vermietung',bud,fu).warn.join())) throw new Error('Warnung Vermietung');
  eq(UL.renameBereich('Privat','Privat',bud,fu).err,'Name ist unverändert'); if(!UL.renameBereich('Privat','',bud,fu).err||!UL.renameBereich('Privat','frei',bud,fu).err||!UL.renameBereich('Gibtsnicht','X',bud,fu).err) throw new Error('Fehlerfälle');
  eq(UL.renameBereich('Privat','Privat Lars',bud,[]).ops.length,1);
  const h=fs.readFileSync(__dirname+'/index.html','utf8'); if(/list="nbl"/.test(h)) throw new Error('Datalist für Bereich wieder da'); if(!h.includes('data-act="bren"')) throw new Error('Umbenennen-Knopf fehlt'); });
t('Geld: Konten erreichbar (Lars, Mio, Neue Bergstraße)',()=>{ if(!UL.AREAS.geld.items.some(([k])=>k==='konten')) throw new Error('Unterleiste'); eq(UL.KONTEN,['Konto Ist','Konto Ist Mio','Konto Neue Bergstraße']); for(const n of UL.KONTEN) eq(UL.geldRoute('blatt:'+n),'konten'); });
t('Geld ohne Tabellen: kein blatt:/bericht: im Bereich Geld, alle Geld-Blätter umgelenkt',()=>{ for(const [k] of UL.AREAS.geld.items) if(/^(blatt|bericht|card):/.test(k)) throw new Error('Tabelle im Bereich Geld: '+k);
  eq(UL.geldRoute('blatt:Budget'),'monat'); eq(UL.geldRoute('bericht:Finanzen Überblick'),'seite:Finanzen Überblick'); eq(UL.geldRoute('blatt:Liquidität'),'planung'); eq(UL.geldRoute('blatt:Einmalzahlungen & Kredite'),'kredite'); eq(UL.geldRoute('blatt:Kosten'),'seite:Kosten'); eq(UL.geldRoute('blatt:Material'),'blatt:Material'); eq(UL.geldRoute('aufgaben'),'aufgaben');
  eq(UL.GELD_ROUTE['Nebenkosten & Effizienz'],'nebenkosten'); eq(UL.AREAS.geld.items.some(x=>x[0]==='nebenkosten'),true); eq(UL.areaOf('blatt:Nebenkosten & Effizienz'),'geld'); eq(UL.geldRoute('blatt:Nebenkosten & Effizienz'),'nebenkosten');
  { const R=[['Titel X'],['Posten','Stufe 1','Stufe 2','Hinweis'],['Effizienzklasse (Ausweis)','H','C (knapp B)','h'],['Versicherung',100,50,''],['Heizöl',300,0,'x'],['Strom Wärmepumpe',0,'150–250',''],['Haushaltsstrom','90–110',100,''],['SUMME HAUS (ca.)',500,'≈ 400',''],['+ Haushalt (Internet)',10,10,''],['GESAMT (ca.)',510,410,''],[''],['Maßnahme','Eigenanteil (ca.)','Ersparnis pro Jahr','Amortisation','Einsparung Wärme','Wann','','Hinweis'],['WP','1 €','2 €','ca. 7–12 Jahre','9 %','2027','','n'],['Dach','3 €','4 €','30+ Jahre','–','2029','',''],['Gesamtbild','','','','','','','fazit']];
    const M=UL.nkModel(R); eq(M.stages.length,2); eq(M.klasse.map(k=>k.k),['H','C']); eq(M.posten.length,4); eq(M.posten.map(p=>p.group),['Versicherungen','Heizen','Heizen','Haushaltsstrom']);
    eq(M.posten[2].vals[1].v,200); eq(M.posten[3].vals[0].v,100); eq(M.summe[1].t,'≈ 400'); eq(M.extra.vals[0].v,10); eq(M.gesamt[0].v,510);
    eq(M.amort.length,2); eq([M.amort[0].jmin,M.amort[0].jmax],[7,12]); eq([M.amort[1].jmin,M.amort[1].jmax],[30,40]); eq(M.fazit,'fazit'); eq(UL.nkNum('1.250'),1250); eq(UL.nkNum('–'),0); eq(UL.nkModel([['x']]),null); }
  for(const n of UL.GELD_PAGES.concat(Object.keys(UL.GELD_ROUTE))) eq(UL.areaOf('blatt:'+n),'geld',n);
  eq(UL.archiveSheets(['Konto Ist','Liquidität','Legende']),['Legende']);
  const h=fs.readFileSync(__dirname+'/index.html','utf8'); if(!h.includes('v=U.geldRoute(v)')) throw new Error('openKey lenkt nicht um');
  const mon=h.slice(h.indexOf('VIEWS.monat='),h.indexOf('function bereichField')); if(/Als Tabelle/.test(mon)) throw new Error('Monatlich hat noch „Als Tabelle“');
  const geld=h.slice(h.indexOf('Geld ohne Tabellen (seit 1.9.0)'),h.indexOf('function newPayDlg')); if(/blatt:|Als Tabelle|<table/.test(geld)) throw new Error('Geld-Seiten verweisen auf Tabelle'); });
t('Automatische Seite: Abschnitte erkennen',()=>{ const c=(c,t,o)=>Object.assign({c,t:String(t),v:t,num:typeof t==='number'},o||{});
  const rows=[{r:0,cells:[c(0,'Testblatt – Verlauf',{b:true})]},{r:1,cells:[c(0,'Gelb = Eingabe. Grau = automatisch berechnet, nicht änderbar.')]},{r:2,cells:[]},
   {r:3,cells:[c(0,'Startmonat'),c(1,46000)]},{r:4,cells:[c(0,'Szenario'),c(1,'A',{inp:true}),c(2,'Ein langer Hinweistext, der nur als Erklärung neben dem Wert steht')]},{r:5,cells:[]},
   {r:6,cells:[c(0,'Was'),c(1,'Monat'),c(2,'Betrag'),c(3,'Person')]},{r:7,cells:[c(0,'Posten X'),c(1,46000),c(2,-100),c(3,'P1')]},{r:8,cells:[c(0,'Einnahmen')]},{r:9,cells:[c(0,'Posten Y'),c(1,46031),c(2,200),c(3,'P2')]},{r:10,cells:[]},
   {r:11,cells:[c(0,'Monat',{hdr:true}),c(1,'Einnahmen',{hdr:true}),c(2,'Ausgaben',{hdr:true}),c(3,'Kontostand',{hdr:true})]}].concat(Array.from({length:8},(_,i)=>({r:12+i,cells:[c(0,46000+31*i),c(1,10),c(2,-5),c(3,i)]})));
  const S=UL.sheetSections(rows); eq(S.map(x=>x.type),['title','note','kv','list','months']);
  eq(S[2].rows.map(x=>x.label),['Startmonat','Szenario']); eq(S[2].rows[1].cells.map(x=>x.c),[1,2]);
  eq(S[3].cols.map(x=>x.name),['Was','Monat','Betrag','Person']); eq(S[3].rows.map(x=>x.group||x.r),[7,'Einnahmen',9]); eq(S[4].xCol,0); eq(S[4].rows.length,8);
  const T=UL.sheetSections([{r:0,cells:[c(1,'Phase 1'),c(2,'Phase 2'),c(3,'Phase 3')]},{r:1,cells:[c(0,'Variante'),c(1,1),c(2,2),c(3,3)]}]); eq(T[0].cols.map(x=>x.c),[0,1,2,3]);
  eq(UL.sheetSections([{r:0,cells:[c(0,'Option mitrechnen'),c(1,'ja'),c(2,'Erklärung zur Option in einem längeren Satz ohne Zahlen')]},{r:1,cells:[c(0,'Szenario'),c(1,'x')]}]).map(x=>x.type),['kv']); });
t('Fälligkeiten: Turnus und Datum (1.9.1)',()=>{ eq(UL.parseDue('20.02./20.05./20.08./20.11.').map(x=>x.m),[2,5,8,11]); eq(UL.parseDue('1.3'),[{d:1,m:3}]); eq(UL.parseDue('offen'),[]); eq(UL.parseDue(''),[]); eq(UL.parseDue('32.13.'),[]);
  const F=UL.fromYMD; const rows=[{r:1,bereich:'A',posten:'Jahr',art:'Ausgabe',person:'gemeinsam',betrag:120,turnus:'jährlich',mon:10,faellig:'16.11.'},
   {r:2,bereich:'A',posten:'Quartal',art:'Ausgabe',person:'Lars',betrag:30,turnus:'vierteljährlich',mon:10,faellig:'15.02./15.05./15.08./15.11.'},
   {r:3,bereich:'A',posten:'ohne Datum',art:'Ausgabe',person:'Lars',betrag:60,turnus:'halbjährlich',mon:10,faellig:''},
   {r:4,bereich:'B',posten:'Gehalt',art:'Einnahme',person:'Lars',betrag:1000,turnus:'monatlich',mon:1000},
   {r:5,bereich:'A',posten:'Mio-Abo',art:'Ausgabe',person:'Mio',betrag:12,turnus:'jährlich',mon:1,faellig:'05.11.'}];
  const nov=F(2026,10,1), dez=F(2026,11,1);
  const g=UL.budgetMonth(rows,nov,{scen:'allein'}); eq(Math.round(g.aus),30); eq(Math.round(g.periodic),30);
  const d=UL.budgetMonth(rows,nov,{scen:'allein',due:true}); eq(Math.round(d.aus),160); eq(Math.round(d.periodic),30);
  eq(Math.round(UL.budgetMonth(rows,dez,{scen:'allein',due:true}).aus),10);
  eq(UL.dueInMonth(rows,nov,{scen:'allein'}).map(z=>[z.x.r,z.d,z.val]),[[2,15,-30],[1,16,-120]]);
  eq(UL.dueInMonth(rows,nov,{scen:'gemeinsam'}).map(z=>z.x.r),[5,2,1]);
  eq(UL.dueSoon(rows,F(2026,10,10),14).map(z=>z.x.r),[2,1]); eq(UL.dueSoon(rows,F(2026,10,20),14).length,0); eq(UL.dueSoon(rows,F(2027,0,25),30).map(z=>z.x.r),[2]);
  if(!UL.budgetOwnCols().includes(UL.BU_DUE_COL)||UL.budgetClear()[UL.BU_DUE_COL]!==null) throw new Error('Spalte fällig am wird beim Entfernen nicht geleert');
  const h=fs.readFileSync(__dirname+'/index.html','utf8'); if(!/'vierteljährlich','halbjährlich'/.test(h)) throw new Error('Turnus-Liste'); if(!h.includes('data-act="bdue"')) throw new Error('Umschalter fehlt'); });
t('Jahreszahlungen: Jahresplan, nächste Fälligkeit, nichts verschwindet (1.9.2)',()=>{ const F=UL.fromYMD;
  const rows=[{r:1,bereich:'A',posten:'Jahr',art:'Ausgabe',person:'gemeinsam',betrag:120,turnus:'jährlich',mon:10,faellig:'16.11.'},
   {r:2,bereich:'A',posten:'Quartal',art:'Ausgabe',person:'Lars',betrag:30,turnus:'vierteljährlich',mon:10,faellig:'15.02./15.05./15.08./15.11.'},
   {r:3,bereich:'A',posten:'ohne Datum',art:'Ausgabe',person:'Lars',betrag:60,turnus:'halbjährlich',mon:10,faellig:''},
   {r:4,bereich:'B',posten:'Gehalt',art:'Einnahme',person:'Lars',betrag:1000,turnus:'monatlich',mon:1000},
   {r:5,bereich:'A',posten:'Mio-Abo',art:'Ausgabe',person:'Mio',betrag:12,turnus:'jährlich',mon:1,faellig:'05.11.'},
   {r:6,bereich:'A',posten:'Schaltjahr',art:'Ausgabe',person:'Lars',betrag:24,turnus:'jährlich',mon:2,faellig:'31.02.'}];
  eq(UL.nextDue(rows[0],F(2026,11,3)),F(2027,10,16)); eq(UL.nextDue(rows[1],F(2026,11,3)),F(2027,1,15)); eq(UL.nextDue(rows[1],F(2027,1,15)),F(2027,1,15)); eq(UL.nextDue(rows[2],F(2026,11,3)),null); eq(UL.nextDue(rows[5],F(2026,11,3)),F(2027,1,28));
  const P=UL.duePlan(rows,F(2026,11,1),12,{scen:'allein'}); eq(P.length,12); eq(P.map(p=>p.items.length),[0,0,2,0,0,1,0,0,1,0,0,2]); eq(Math.round(P.reduce((a,p)=>a+p.sum,0)),-(120+4*30+24)); eq(P[11].items.map(z=>z.x.r),[2,1]);
  eq(UL.duePlan(rows,F(2026,11,1),12,{scen:'gemeinsam'})[11].items.map(z=>z.x.r),[5,2,1]);
  eq(UL.dueOpen(rows,F(2026,11,1),{scen:'allein'}).map(x=>x.r),[3]);
  const E=UL.dueElsewhere(rows,F(2026,11,1),F(2026,11,3),{scen:'allein'}); eq(E.map(z=>z.x.r),[2,6,1]); eq(E[0].next,F(2027,1,15));
  eq(UL.dueElsewhere(rows,F(2027,1,1),F(2027,1,1),{scen:'allein'}).map(z=>z.x.r),[1]);
  // jede Jahreszahlung mit Datum ist in Monat m entweder „fällig“ oder „nicht in diesem Monat“ – nie weg
  for(let i=0;i<12;i++){ const m=F(2027,i,1), o={scen:'gemeinsam',verm:true}; const a=new Set(UL.dueInMonth(rows,m,o).map(z=>z.x.r)), b=UL.dueElsewhere(rows,m,m,o).map(z=>z.x.r); if(b.some(r=>a.has(r))||a.size+b.length!==4) throw new Error('Monat '+i+': '+[...a]+' | '+b); }
  const N=UL.dueNext(rows,F(2026,11,3),3); eq(N.map(z=>z.x.r),[2,6,2]); eq(N[0].date,F(2027,1,15));
  eq(UL.areaOf('jahr'),'geld'); const h=fs.readFileSync(__dirname+'/index.html','utf8'); if(!/VIEWS\.jahr=/.test(h)||!h.includes('data-box="belse"')||!h.includes("kind:'zahlung'")) throw new Error('Ansichten fehlen'); });
t('Renovierung zusammengeführt: Reiter, Kostenherkunft, Zeitplan, geblockte Kosten (1.10.0)',()=>{
  eq(UL.KT.map(x=>x[0]),['plan','belege','foerd','block']);
  for(const k of ['seite:Kosten','seite:Förderung','seite:Kostenübersicht','seite:Nachweis Bank']) if(UL.AREAS.geld.items.some(x=>x[0]===k)) throw new Error('noch einzeln in Geld: '+k);
  if(!UL.AREAS.geld.items.some(x=>x[0]==='kosten')) throw new Error('Renovierung fehlt'); eq(UL.archiveSheets(['Kosten','Förderung','Nachweis Bank','Kostenübersicht','Legende']),['Legende']);
  eq(UL.areaOf('seite:Kosten'),'geld'); eq(UL.geldRoute('blatt:Kostenplan'),'kosten');
  const cs=UL.costSource([{nr:56,art:'Schätzung',betrag:500},{nr:56,art:'Angebot',betrag:400},{nr:7,art:'Rechnung',betrag:10,gestrichen:true},{nr:'Kauf',art:'Rechnung'},{nr:9,art:'Auftrag'},{nr:9,art:'Angebot'}]);
  eq(cs[56].art,'Angebot'); eq(cs[56].items.length,2); eq(cs[7],undefined); eq(cs[9].art,'Auftrag');
  eq([UL.quarterOrder('Q1/2027')>UL.quarterOrder('Q4/2026'),UL.quarterOrder('2028+')>UL.quarterOrder('Q4/2027'),UL.quarterOrder('')>UL.quarterOrder('2028+')],[true,true,true]);
  const it=[{nr:1,titel:'Wand',status:'offen',ein:'ja',wann:'Q1/2027',kosten:6000},{nr:2,titel:'Boden',status:'läuft',ein:'ja',wann:'Q4/2026',kosten:4000},{nr:3,titel:'Ofen',status:'offen',ein:'später',wann:'Q1/2027',kosten:100},
    {nr:4,titel:'Alt',status:'entfällt',ein:'ja',wann:'Q4/2026',kosten:9},{nr:5,titel:'Nein',status:'offen',ein:'nein',wann:'Q4/2026'},{nr:6,titel:'Fertig',status:'erledigt',ein:'ja',wann:'Q4/2026',kosten:1}];
  const m=UL.kpModel(it,{filt:'ja'}); eq(m.groups.map(g=>g.wann),['Q4/2026','Q1/2027']); eq(m.count,2); eq(m.sum,10000); eq(m.fertig.map(x=>x.nr),[4,5,6]);
  eq(UL.kpModel(it,{filt:'offen'}).groups[1].items.map(x=>x.nr),[1,3]); eq(UL.kpModel(it,{filt:'spaeter'}).count,1); eq(UL.kpModel(it,{filt:'alle',q:'ofen'}).count,1); eq(UL.kpModel(it,{filt:'alle',q:'2'}).count,1);
  const T=UL.fromYMD(2026,11,4); const rows=[{r:1,was:'Posten B',monat:UL.fromYMD(2027,0,1),betrag:-800,block:'Block X'},{r:2,was:'Posten A',monat:UL.fromYMD(2026,11,1),betrag:-100,block:'Block X'},{r:3,was:'Anderes',monat:T,betrag:-50,block:''}];
  const b=UL.blockModel(rows,T); eq([b.summe,b.geblockt,b.bezahlt,b.offen],[900,900,0,900]); eq(b.items.map(x=>x.was),['Posten A','Posten B']); eq(b.name,'Block X'); eq(b.items[0].faellig,true); eq(UL.blockModel([],T).geblockt,0);
  const h=fs.readFileSync(__dirname+'/index.html','utf8'); for(const s of ['function kpPlan','function kpBlock','function seiteHTML','data-act="kein"',"geblockt:()=>",'function blockDlg']) if(!h.includes(s)) throw new Error('fehlt: '+s); });
t('Geblockte Kosten zentral: Posten, bezahlt, Reserve, freie Zeile (1.11.0)',()=>{
  const T=UL.fromYMD(2026,11,4); eq(UL.blockName([]),'Geblockt'); eq(UL.blockName([{block:''},{block:' Block Y '}]),'Block Y'); if(!UL.BLOCK_ART.includes('Reserve')) throw new Error('Art Reserve fehlt');
  const rows=[{r:5,was:'Posten B',monat:UL.fromYMD(2027,1,1),betrag:-500,block:'Block Y',art:'Gutachter'},{r:6,was:'Posten A',monat:UL.fromYMD(2026,11,1),betrag:-100,block:'Block Y',bezahlt:UL.fromYMD(2026,11,3)},
    {r:7,was:'Reserve',betrag:0,block:'Block Y',art:'Reserve'},{r:8,was:'Posten C',monat:UL.fromYMD(2027,3,1),betrag:-300,block:'Block Y'},{r:9,was:'Fremd',monat:T,betrag:-99,block:'Anderes'}];
  const b=UL.blockModel(rows,T); eq([b.summe,b.bezahlt,b.offen,b.geblockt],[900,100,800,900]); eq(b.items.map(x=>x.was),['Posten A','Posten B','Posten C','Reserve']);
  eq([b.items[0].paid,b.items[0].faellig],[true,false]); eq(b.next.was,'Posten B');
  eq(UL.ezFreeRow([['Was'],['a',1,2],[null,null,null],['b']],0),2); eq(UL.ezFreeRow([['Was'],['a',1,2]],0,3),2); eq(UL.ezFreeRow([['Was'],['a'],['b']],0,2),-1);
  const h=fs.readFileSync(__dirname+'/index.html','utf8'); for(const s of ['function blockDlg','data-act="bpost"','bearbeiten unter Renovierung → Geblockt','U.ezFreeRow(']) if(!h.includes(s)) throw new Error('fehlt: '+s); });
t('Geld-Überblick „Drei Fragen“: Achse, Minusmonate, Kopfsatz, nächste Zahlungen (1.12.0)',()=>{
  eq(UL.NOTGROSCHEN,10000); eq(UL.niceScale(5000,110000),{lo:0,hi:125000,step:25000}); eq(UL.niceScale(-300,5400,6),{lo:-1000,hi:6000,step:1000}); eq(UL.niceScale(0,0).hi>0,true);
  const m=i=>UL.fromYMD(2027,i,1); const st=UL.restStats([{m:m(0),rest:100},{m:m(1),rest:-50},{m:m(2),rest:-250},{m:m(3),rest:300}]); eq([st.count,st.first,st.min,st.sum12],[2,m(1),-250,100]);
  const f=v=>String(Math.round(v)), mo=x=>'M'+x;
  const ok=UL.geldHeadline({minG:20000,minGm:1,minA:30000,minAm:2,negA:{count:0},negG:{count:0},puffer:15000},f,mo); eq([ok.level,ok.points.length],['ok',0]);
  const w=UL.geldHeadline({minG:4000,minGm:7,minA:30000,minAm:7,negA:{count:3,first:8,min:-100},negG:{count:0},puffer:2000},f,mo); eq(w.level,'warn'); eq(w.points.length,3); if(!/gemeinsam unter Notgroschen/.test(w.points[0])) throw new Error(w.points[0]);
  eq(UL.geldHeadline({minG:-10,minGm:1,puffer:20000},f,mo).level,'bad'); eq(UL.geldHeadline({puffer:-1},f,mo).level,'bad');
  eq(UL.geldNext([{date:5,title:'b'},{date:3,title:'a'},{date:99,title:'x'},{date:1,title:'alt'},{title:'ohne'}],2,10).map(x=>x.title),['a','b']);
  const h=fs.readFileSync(__dirname+'/index.html','utf8'); for(const x of ['function restBars','function kontoChart','function gmonDlg','data-act="gsel"','U.geldHeadline(']) if(!h.includes(x)) throw new Error('fehlt: '+x);
  if(/<h2>Alles zu Geld<\/h2>/.test(h)) throw new Error('doppelte Kacheln noch da'); });
t('Usability Konzept B: Navigation, Ampel nach Tagesdatum, Anlegen überall (1.13.0)',()=>{
  eq(UL.navSplit('heute',UL.AREAS.heute.items,'start').main.map(x=>x[0]),['start','kal']); for(const a of UL.AREA_ORDER){ if(UL.MAIN[a].length>7) throw new Error('zu viele Hauptpunkte '+a); if(UL.AREAS[a].items.some(x=>/^blatt:/.test(x[0]))) throw new Error('Tabelle in Navigation: '+a); }
  if(UL.AREAS.heute.items.some(x=>/Stand der Dinge|Cockpit/.test(x[0]))) throw new Error('Stand der Dinge/Cockpit noch in Navigation');
  eq(UL.archiveSheets(['Renovierungsplan','Wissensspeicher','Kontakte','Entscheidungen','Einkaufsliste','Kosten','Material','Stand der Dinge']),['Material','Stand der Dinge']);
  eq(UL.ampFor({st:'offen',due:10,amp:''},20),'überfällig'); eq(UL.ampFor({st:'offen',own:25,due:10,amp:'überfällig'},20),'bald'); eq(UL.ampFor({st:'offen',own:15,due:90,amp:''},20),'überfällig'); eq(UL.ampFor({st:'offen',due:20,amp:'überfällig'},20),'jetzt anstoßen'); eq(UL.ampFor({st:'läuft',due:30,amp:'überfällig'},20),'bald'); eq(UL.ampFor({st:'offen',due:60,amp:'überfällig'},20),'ok');
  eq(UL.ampFor({st:'offen',due:30,amp:'jetzt anstoßen'},20),'jetzt anstoßen'); eq(UL.ampFor({st:'erledigt',due:1,amp:'ok'},20),'ok'); eq([UL.nextId(7),UL.nextId('WA-09'),UL.nextId('WA-9'),UL.nextId('abc'),UL.nextId('12')],[8,'WA-10','WA-10',null,null]);
  const h=fs.readFileSync(__dirname+'/index.html','utf8'); for(const x of ['function newRowDlg','+ Frist','+ Position','+ Beleg','+ Entscheidung','x.amp=U.ampFor(x,T)','lim:50,wlim:50']) if(!h.includes(x)) throw new Error('fehlt: '+x); });
t('Aufgaben gruppiert, Kurzstand auf der Startseite (1.14.0)',()=>{
  const ts=[{nr:1,etappe:'2 Innen',gew:'Elektro',amp:'überfällig',prio:1,due:5},{nr:2,etappe:'1 Vorbereitung',gew:'Elektro',amp:'ok',prio:2,due:9},{nr:3,etappe:'',gew:'',amp:'',prio:3},{nr:4,etappe:'10 Außen',gew:'Dach',amp:'bald',prio:1,due:3}];
  const g=UL.groupTasks(ts,'etappe',4); eq(g.map(x=>x.key),['1 Vorbereitung','2 Innen','10 Außen','ohne Etappe']); eq([g[1].over,g[1].prio1,g[2].next],[1,1,3]);
  const w=UL.groupTasks(ts,'gew',4); eq(w.map(x=>[x.key,x.items.length]),[['Dach',1],['Elektro',2],['ohne Gewerk',1]]); eq(UL.groupTasks([],'gew',1),[]);
  const h=fs.readFileSync(__dirname+'/index.html','utf8'); for(const x of ['function kurzstand','function geldHeadNow','data-act="tgb"','class="tgrp"','${kurzChips()}']) if(!h.includes(x)) throw new Error('fehlt: '+x); });
t('Heute & Bauen neu: Kalender, Monatszahlungen, Baustelle, Material (1.15.0)',()=>{
  eq(UL.navSplit('bauen',UL.AREAS.bauen.items,'baustelle').main.map(x=>x[0]),['baustelle','aufgaben','material','elektro']); eq(UL.navSplit('bauen',UL.AREAS.bauen.items,'eigen').main.map(x=>x[0]).includes('eigen'),true);
  eq([UL.areaOf('eigen'),UL.areaOf('card:Werkzeug'),UL.areaOf('card:Fristen'),UL.areaOf('kal')],['bauen','bauen','heute','heute']); eq(UL.effDue({own:3,due:9}),3); eq(UL.effDue({due:9}),9); eq(UL.effDue({}),null);
  const m=UL.fromYMD(2027,0,1); const R=[{posten:'Miete',turnus:'monatlich',mon:500,art:'Ausgabe',faellig:'3.'},{posten:'Strom',turnus:'monatlich',mon:80,art:'Ausgabe'},{posten:'Gehalt',turnus:'monatlich',mon:3000,art:'Einnahme',faellig:'31'},{posten:'Kfz',turnus:'jährlich',betrag:300,mon:25,art:'Ausgabe',faellig:'15.01.'}];
  const M=UL.monthlyDue(R,m); eq(M.dated.map(z=>[z.x.posten,z.date-m+1,z.val]),[['Miete',3,-500],['Gehalt',31,3000]]); eq([M.undated.length,M.sum],[1,-80]);
  const T=100; const A=UL.agenda([{date:98,kind:'task',title:'a'},{date:99,kind:'zahlung',title:'z',noOver:true},{date:100,kind:'frist',title:'f'},{date:100,kind:'task',title:'t'},{date:103,kind:'wartung',title:'w'},{date:200,kind:'task',title:'spät'}],T,107);
  eq(A.over.map(z=>z.title),['a']); eq(A.days.map(d=>[d.date,d.items.map(z=>z.title)]),[[100,['t','f']],[103,['w']]]);
  const tm=UL.fromYMD(2026,11,1), T2=UL.fromYMD(2026,11,4); const B=UL.agenda([{date:tm,kind:'ez',monthOnly:true,title:'e'},{date:UL.fromYMD(2026,10,1),kind:'ez',monthOnly:true,title:'alt'}],T2,T2+40); eq(B.months.map(g=>g.items[0].title),['e']); eq(B.over.length,0);
  const E=UL.etappenStats([{nr:1,etappe:'E2',st:'erledigt'},{nr:2,etappe:'E2',st:'offen',due:5},{nr:3,etappe:'E2',st:'offen',own:2,wartet:9},{nr:4,etappe:'E1',st:'läuft',due:50,prio:1},{nr:5,etappe:'',st:'offen'}],10,3);
  eq(E.map(g=>[g.key,g.total,g.done,g.open,g.pct,g.over,g.blocked,g.next.map(x=>x.nr)]),[['E1',1,0,1,0,0,0,[4]],['E2',3,1,2,33,2,1,[2]],['ohne Etappe',1,0,1,0,0,0,[5]]]);
  const h=fs.readFileSync(__dirname+'/index.html','utf8'); for(const x of ['VIEWS.kal=','VIEWS.baustelle=','VIEWS.material=','function agendaItems','U.monthlyDue(','data-act="fpanel"','data-act="etgo"','function kalNewDlg']) if(!h.includes(x)) throw new Error('fehlt: '+x);
  if(/data-s="Stand der Dinge"/.test(h)) throw new Error('Rest-Link Stand der Dinge'); });
t('Bereich unten antippen: veraltete Ziele führen zur Startseite des Bereichs (1.15.1)',()=>{
  eq(UL.areaTarget('heute','geld','bericht:Stand der Dinge'),'start'); eq(UL.areaTarget('bauen','geld','blatt:Gantt kritisch'),'baustelle'); eq(UL.areaTarget('bauen','geld','eigen'),'eigen');
  eq(UL.areaTarget('bauen','bauen','eigen'),'baustelle'); eq(UL.areaTarget('heute','wissen',null),'start'); eq(UL.areaTarget('geld','heute','kosten'),'kosten'); eq(UL.areaTarget('x','heute',null),'start');
  for(const a of UL.AREA_ORDER) eq(UL.areaOf(UL.AREAS[a].home),a);
  const h=fs.readFileSync(__dirname+'/index.html','utf8'); if(!h.includes("U.areaTarget(a,cur,LS.get('areaLast:'+a,null))")) throw new Error('Leiste nutzt areaTarget nicht'); });
t('Neues Blatt per Op addsheet, Balkenprüfung als Karten (1.16.0)',()=>{ const b=new G.Book(mini()).build(); const n0=b.wb.sheets.length;
  b.apply({op:'addsheet',name:'Testblatt',rows:[['Titel'],[],[],['A','B','C','D'],['x',2,'=B5*2']],who:'Test'}); eq(b.wb.sheets.length,n0+1); eq(b.value('Testblatt',4,2),4); eq(b.value('Testblatt',3,3),'D');
  b.apply({op:'row',sheet:'Testblatt',col:0,fields:{0:'y',1:5}}); eq(b.value('Testblatt',5,1),5);
  let err=''; try{ b.apply({op:'addsheet',name:'Testblatt',rows:[['x']]}); }catch(e){ err=e.message; } if(!/existiert/.test(err)) throw new Error('doppeltes Blatt nicht abgewiesen');
  const sp=b.split({}); if(!sp.meta.order.some(o=>o.name==='Testblatt')) throw new Error('Blatt nicht in meta.order');
  b.wb.styles=Object.assign({},b.wb.styles,{gelb:{bg:'#fff2cc'}}); const res=b.apply({op:'style',sheet:'Testblatt',r0:4,r1:5,c0:0,c1:1,style:'gelb'}); eq(res.n,4); eq(b.wb.sheets[b.idx['Testblatt']].sty['5,1'],'gelb');
  let e2=''; try{ b.apply({op:'style',sheet:'Testblatt',r0:0,c0:0,style:'gibtsnicht'}); }catch(e){ e2=e.message; } if(!/Stil unbekannt/.test(e2)) throw new Error('unbekannter Stil nicht abgewiesen');
  eq(UL.areaOf('card:Balkenprüfung'),'bauen'); const h=fs.readFileSync(__dirname+'/index.html','utf8'); for(const x of ["'Balkenprüfung':{title:0","'card:Balkenprüfung':['+ Balken'","data-k=\"card:Balkenprüfung\""]) if(!h.includes(x)) throw new Error('fehlt: '+x); });
t('Kreditphasen im Geld-Überblick (1.9.3)',()=>{ const h=fs.readFileSync(__dirname+'/index.html','utf8'); const js=h.match(/<script>([\s\S]*?)<\/script>/)[1]; try{ new Function(js); }catch(e){ throw new Error('index.html-Skript: '+e.message); } if(!/function kreditPhasen\(compact\)/.test(h)) throw new Error('kreditPhasen fehlt'); if(!h.includes('function kreditKurz')) throw new Error('Überblick ohne Kreditrate (seit 1.12.0 kompakt)'); if(!/h\+=`<h2>Kreditphasen Gahlendorf<\/h2>\$\{kreditPhasen\(\)\}`/.test(h)) throw new Error('Kredite-Seite nutzt kreditPhasen nicht'); });
t('Kontoblatt: Monate, Plan, Gruppen',()=>{ const c=(c,t)=>({c,t:String(t),v:t,num:typeof t==='number'});
  const m=UL.kontoModel([{r:0,cells:[c(0,'Konto – Test')]},{r:4,cells:[c(0,'Kategorie'),c(1,'Plan / Monat'),c(2,'Jan 26'),c(3,'Feb 26'),c(4,'Nov 26*'),c(5,'Ø Mai–Okt'),c(6,'Ampel')]},{r:5,cells:[c(0,'Einnahmen')]},{r:6,cells:[c(0,'Einnahme A'),c(1,100),c(2,90),c(3,110)]},{r:7,cells:[c(0,'Feste Ausgaben')]},{r:8,cells:[c(0,'Ausgabe B'),c(2,-50)]},{r:9,cells:[]},{r:10,cells:[c(0,'Lesart:')]}]);
  eq(m.hdrR,4); eq(m.plan,1); eq(m.months.map(x=>x.name),['Jan 26','Feb 26','Nov 26*']); eq(m.extra.map(x=>x.name),['Ø Mai–Okt','Ampel']); eq(m.groups.map(g=>[g.name,g.items.map(x=>x.r)]),[['Einnahmen',[6]],['Feste Ausgaben',[8]]]); });
t('Budget + Posten: freie Zeile, sonst anhängen bis Zeile 180',()=>{ eq(UL.budgetSlot(40,110),{mode:'free',r:40}); eq(UL.budgetSlot(-1,110),{mode:'append',r:110}); eq(UL.budgetSlot(-1,130),{mode:'append',r:130}); eq(UL.budgetSlot(-1,179),{mode:'append',r:179}); if(UL.BUDGET_MAX_ROW!==180||!UL.budgetSlot(-1,180).err) throw new Error('Grenze'); const h=fs.readFileSync(__dirname+'/index.html','utf8'); if(/Keine freie Zeile im Budget/.test(h)) throw new Error('alte Meldung'); if(!/op:'row',sheet:n,col:0,copyFormulas:true/.test(h)) throw new Error('Anhängen fehlt'); });
t('Budget: Turnus „je Monat“ und Sonderzahlungen als eigener Bereich',()=>{ const mv=Array(12).fill(0); mv[4]=3000; mv[10]=2000; const nb=[100,50,80,100,100,100,100,100,100,100,80,80];
  const rows=[{bereich:'Einkommen Lars',posten:'Gehalt Lars netto',art:'Einnahme',person:'Lars',mon:4000,turnus:'monatlich'},{bereich:'Sonderzahlungen Lars',posten:'Gehalts-Sonderzahlungen Lars',art:'Einnahme',person:'Lars',turnus:'je Monat',mv,mon:0},
   {bereich:'Neue Bergstraße',posten:'Mieten',art:'Einnahme',person:'Mio',turnus:'je Monat',mv:nb,mon:100}];
  const mai=UL.budgetMonth(rows,UL.fromYMD(2027,4,1),{scen:'allein'}); eq([mai.ein,mai.sonder,mai.rest],[7000,3000,7000]);
  const feb=UL.budgetMonth(rows,UL.fromYMD(2027,1,1),{scen:'gemeinsam'}); eq([feb.ein,feb.sonder],[4050,0]);
  const mai35=UL.budgetMonth(rows,UL.fromYMD(2027,4,1),{scen:'allein',std:35}); eq(mai35.sonder,2625);
  eq(UL.monthVal({turnus:'je Monat',mv:[null]},UL.fromYMD(2027,0,1)),0); if(!UL.isSonder({bereich:'Sonderzahlungen Mio'})) throw new Error('isSonder');
  const h=fs.readFileSync(__dirname+'/index.html','utf8'); if(/Gehalts-Sonderzahlungen',1,true/.test(h)) throw new Error('alte Ø-Sonderzahlung'); });
t('Budget: bestätigen, Automatik lösen, entfernen',()=>{ eq(UL.BU_OK_COL,26); eq(UL.todaySerial(new Date(2026,11,1)),46357);
  const c=UL.budgetUnlink([[4,2230],[7,46438],[1,'Miete']],'aus Laufende Kosten','Finanzplan Zeile 77','01.12.2026'); eq([c[4],c[7],c[1],c[12]],[2230,46438,'Miete',null]); if(!/Automatik gelöst 01\.12\.2026 \(vorher aus: Finanzplan Zeile 77\)/.test(c[11])||!/^aus Laufende Kosten/.test(c[11])) throw new Error(c[11]);
  const d=UL.budgetClear(); eq([d[0],d[1],d[4],d[14],d[25],d[26],d[6]],['frei (neuer Posten)',null,null,null,null,null,undefined]);
  const h=fs.readFileSync(__dirname+'/index.html','utf8'); if(!/data-act="bok"/.test(h)||!/\.item\.okb\{/.test(h)||!/id="own"/.test(h)) throw new Error('UI fehlt'); if(/\$\{auto\?'':'<button class="btn danger" id="del"/.test(h)) throw new Error('Entfernen bei Automatik gesperrt'); });
t('Sonderzahlungen Lars als Einzelzahlung: 35-Std.-Schalter rechnet mit',()=>{ const rows=[{bereich:'Sonderzahlungen Lars',posten:'Urlaubsgeld 2027',art:'Einnahme',person:'Lars',mon:3200,turnus:'monatlich',ab:UL.fromYMD(2027,4,1),bis:UL.fromYMD(2027,4,31)}];
  eq(UL.budgetMonth(rows,UL.fromYMD(2027,4,1),{scen:'allein',std:35}).sonder,2800); eq(UL.budgetMonth(rows,UL.fromYMD(2027,5,1),{scen:'allein'}).sonder,0); });
t('Schutz vor Überschreiben: ältere Eingaben ohne eigene Änderung werden erkannt',()=>{ const sh=(name,inp)=>JSON.stringify({name,k:inp,frm:[],v:[]});
  const base={'sheets/budget.json':sh('Budget',[['a'],['b',1],['c',2]]),'sheets/wissensspeicher.json':sh('Wissensspeicher',[['W1'],['W2']]),'sheets/aenderungsprotokoll.json':sh('Aenderungsprotokoll',[['x']])};
  const mine=Object.assign({},base,{'sheets/budget.json':sh('Budget',[['a'],['b',5],['c',2]]),'sheets/aenderungsprotokoll.json':sh('Aenderungsprotokoll',[['x'],['y']])});
  eq(UL.staleCheck(base,mine,[{op:'sets',sheet:'Budget',r:1,cells:{1:5}}]),[]);
  const old=Object.assign({},mine,{'sheets/wissensspeicher.json':sh('Wissensspeicher',[['W1']])}); const x=UL.staleCheck(base,old,[{op:'sets',sheet:'Budget',r:1,cells:{1:5}}]); eq([x.length,x[0].sheet,x[0].rows],[1,'Wissensspeicher',[2]]);
  const oldRow=Object.assign({},mine,{'sheets/budget.json':sh('Budget',[['a'],['b',5],['c',9]])}); eq(UL.staleCheck(base,oldRow,[{op:'sets',sheet:'Budget',r:1,cells:{1:5}}])[0].rows,[3]);
  eq(UL.staleCheck(base,old,[{op:'ws',fields:{}},{op:'sets',sheet:'Budget',r:1,cells:{1:5}}]),[]); eq(UL.staleCheck(base,oldRow,[{op:'row',sheet:'Budget',fields:{}}]),[]); eq(UL.staleCheck(base,old,[{op:'version'}]),[]);
  eq(UL.staleCheck(base,Object.assign({},base,{'sheets/budget.json':sh('Budget',[['a'],['b',1,null,''],['c',2]])}),[]),[]); // nur leere Zellen am Ende
  eq(UL.staleCheck({'sheets/x.json':JSON.stringify({name:'X',k:[],frm:[[1,2,2,0]],tmpl:['A1']})},{'sheets/x.json':JSON.stringify({name:'X',k:[],frm:[],tmpl:[]})},[])[0].rows,['Formeln']);
  const h=fs.readFileSync(__dirname+'/index.html','utf8'); if(!/U\.staleCheck\(S\.base\.texts,S\.texts,S\.journal\)/.test(h)) throw new Error('Prüfung im Senden fehlt');
  if(h.indexOf("await IDB.set('texts',S.texts); S.snapSeq=S.journal.length")>h.indexOf("await setTB(base.commit); setWB(WBCodec.fromTexts(S.texts)); await startEngine();")) throw new Error('Reihenfolge rebase'); });
t('index.html lädt ui-logic.js, Service Worker hält es offline',()=>{ if(!fs.readFileSync(__dirname+'/index.html','utf8').includes('src="ui-logic.js?v=')) throw new Error('index'); if(!fs.readFileSync(__dirname+'/sw.js','utf8').includes("'ui-logic.js'")) throw new Error('sw'); });
t('Kostenübersichten Lars / Mio / Gemeinsam mit 50 % der gemeinsamen Posten (1.19.0)',()=>{ const M=UL.fromYMD(2027,1,1);
  const rows=[{bereich:'Einkommen Lars',posten:'Gehalt',art:'Einnahme',person:'Lars',mon:4000},{bereich:'Privat Lars',posten:'Handy',art:'Ausgabe',person:'Lars',mon:20},
   {bereich:'Einkommen Mio',posten:'Gehalt Mio',art:'Einnahme',person:'Mio',mon:2000},{bereich:'Privat Mio',posten:'Kita',art:'Ausgabe',person:'Mio',mon:300},
   {bereich:'Haushalt gemeinsam',posten:'Lebensmittel',art:'Ausgabe',person:'Mio',mon:800},{bereich:'Haushalt gemeinsam',posten:'Strom',art:'Ausgabe',person:'Lars',mon:100},
   {bereich:'Haushalt gemeinsam',posten:'Diesel',art:'Ausgabe',person:'gemeinsam',mon:250},{bereich:'Sonstiges',posten:'Abo',art:'Ausgabe',person:'gemeinsam',mon:10}];
  const L=UL.budgetMonth(rows,M,{scen:'lars'}), Mi=UL.budgetMonth(rows,M,{scen:'mio'}), G=UL.budgetMonth(rows,M,{scen:'gemeinsam'});
  eq([L.ein,L.aus,Mi.ein,Mi.aus,G.ein,G.aus],[4000,20+100+130,2000,300+800+130,6000,1480]); eq(L.aus+Mi.aus,G.aus); eq(L.rest+Mi.rest,G.rest); // Lars + Mio = Gemeinsam
  eq(L.groups.find(g=>g.bereich==='Haushalt gemeinsam').items.map(i=>[i.posten,i.share,i.val]),[['Strom',1,-100],['Diesel',0.5,-125]]); // Person bestimmt, nicht der Bereich
  eq(UL.budgetMonth(rows,M,{scen:'allein'}).aus,20+100+250+10); // Alt-Szenario (Kalender) unverändert
  eq([UL.sceneOf('allein'),UL.sceneOf('alles'),UL.sceneOf('haushalt'),UL.sceneOf(undefined),UL.sceneOf('mio'),UL.sceneOf('gemeinsam')],['lars','lars','gemeinsam','lars','mio','gemeinsam']); eq(UL.SCENES.map(s=>s[1]),['Lars','Mio','Gemeinsam']);
  const kfz=[{r:1,bereich:'Haushalt gemeinsam',posten:'Kfz',art:'Ausgabe',person:'gemeinsam',turnus:'jährlich',betrag:396,mon:33,faellig:'16.11.'}];
  eq(UL.dueInMonth(kfz,UL.fromYMD(2027,10,1),{scen:'lars'}).map(z=>[z.val,z.share]),[[-198,0.5]]); eq(UL.dueInMonth(kfz,UL.fromYMD(2027,10,1),{scen:'gemeinsam'})[0].val,-396);
  eq(UL.budgetMonth(kfz,UL.fromYMD(2027,10,1),{scen:'mio'}).periodic,16.5);
  const h=fs.readFileSync(__dirname+'/index.html','utf8'); if(/Ich trage alles|Gemeinsam mit Mio'\]|Lars trägt alles/.test(h)) throw new Error('alte Umschalter'); if((h.match(/U\.BSCENES\.map/g)||[]).length<2) throw new Error('Umschalter Monat/Jahr'); });
t('Monatlich: Sicht „Gemeinsam ohne Neue Bergstraße“ (1.21.0)',()=>{ const M=UL.fromYMD(2027,4,1);
  const rows=[{r:1,bereich:'Einnahmen',posten:'Gehalt',art:'Einnahme',person:'Lars',turnus:'monatlich',betrag:3000,mon:3000},
   {r:2,bereich:'Neue Bergstraße',posten:'Ferienvermietung',art:'Einnahme',person:'Mio',turnus:'monatlich',betrag:2000,mon:2000},
   {r:3,bereich:'Neue Bergstraße',posten:'Darlehen',art:'Ausgabe',person:'Mio',turnus:'monatlich',betrag:500,mon:500},
   {r:4,bereich:'Privat Mio',posten:'GEZ privat Neue Bergstraße',art:'Ausgabe',person:'Mio',turnus:'monatlich',betrag:20,mon:20},
   {r:5,bereich:'Haushalt gemeinsam',posten:'Strom',art:'Ausgabe',person:'gemeinsam',turnus:'monatlich',betrag:100,mon:100},
   {r:6,bereich:'Neue Bergstraße',posten:'Versicherung',art:'Ausgabe',person:'Mio',turnus:'jährlich',betrag:1200,mon:100,faellig:'01.05.'}];
  const G=UL.budgetMonth(rows,M,{scen:'gemeinsam'}), N=UL.budgetMonth(rows,M,{scen:UL.NB_SCEN});
  eq([N.ein,N.aus],[3000,120]); eq(G.ein-N.ein,2000); eq(G.aus-N.aus,600); // nur der Bereich zählt, nicht der Postenname
  eq(UL.dueInMonth(rows,M,{scen:UL.NB_SCEN}).length,0); eq(UL.dueInMonth(rows,M,{scen:'gemeinsam'}).length,1);
  eq(UL.BSCENES.map(s=>s[1]),['Lars','Mio','Gemeinsam','Gemeinsam ohne Neue Bergstraße']); eq(UL.SCENES.length,3);
  eq([UL.sceneOf(UL.NB_SCEN),UL.gsightOf(UL.NB_SCEN)],[UL.NB_SCEN,'gemeinsam']); eq([UL.isNB({bereich:'Neue Bergstrasse 24'}),UL.isNB({bereich:'Privat Mio'})],[true,false]); });
t('Geld-Überblick: drei Sichten und Kontostand je Sicht (1.19.0)',()=>{ eq(UL.GSIGHTS.map(x=>x[0]),['lars','mio','gemeinsam']); eq([UL.gsightOf('beide'),UL.gsightOf('alles'),UL.gsightOf('haushalt')],['lars','lars','gemeinsam']);
  const F=UL.fromYMD, ms=[F(2027,0,1),F(2027,1,1),F(2027,2,1)];
  const ez=[{m:F(2027,0,15),val:-1000,person:'Lars'},{m:F(2027,1,1),val:5000,person:'Mio'},{m:F(2027,1,20),val:-300,person:'gemeinsam'},{m:F(2027,2,1),val:-700,person:'Lars',schalter:'gestreckt'},{m:F(2027,2,1),val:-50,person:'Lars',schalter:'alles'},{m:F(2027,3,1),val:-9,person:'Lars'}];
  eq(UL.kontoSeries(ms,[100,100,100],ez,'lars',1000).map(x=>[x.einm,x.konto]),[[-1000,100],[-150,50],[-50,100]]);
  eq(UL.kontoSeries(ms,[10,10,10],ez,'mio',0).map(x=>x.konto),[10,4870,4880]); eq(UL.kontoSeries(ms,[0,0,0],ez,'gemeinsam').map(x=>x.einm),[-1000,4700,-50]);
  if(UL.ezForSight({person:'Mio',schalter:'Unterhalt',val:1},'mio')) throw new Error('Unterhalt darf nicht zählen');
  eq(UL.geldHeadline({minA:5000,minAm:3,labA:'Lars',puffer:20000},v=>String(v),x=>'M'+x).points[0],'Kontostand Lars unter Notgroschen: tiefster Stand 5000 (M3)');
  const h=fs.readFileSync(__dirname+'/index.html','utf8'); for(const x of ['function geldData','function geldHead(','U.kontoSeries(','U.GSIGHTS.map(([k,l])=>`<button data-act="gsel"']) if(!h.includes(x)) throw new Error('fehlt: '+x); if(/function geldMonths|Variante alles\)<\/div>/.test(h)) throw new Error('alte Geld-Ansicht'); if(!h.includes("byLabel('Finanzen Überblick',0,'Girokonto Postbank Mio',1)")||!/sight==='lars'\?ls:sight==='mio'\?ms:/.test(h)) throw new Error('Startstand Mio/Gemeinsam fehlt'); });
/* ---------- Elektro: zusammengelegte Räume, Raum unter Punkt, Diele-Extras (1.28.2) ---------- */
t('Elektro: Raum unter Punkt, entfällt, Diele-Extras (1.28.2)',()=>{ const R=[{code:'WOH',typ:'wohn',x:0.27,y:0.16,w:0.27,h:0.19},{code:'BAD',typ:'bad',x:0.41,y:0.29,w:0.07,h:0.06},{code:'DIE',typ:'entfällt',x:0.40,y:0.16,w:0.14,h:0.13}];
  eq(UL.elRoomAt(R,0.44,0.31).code,'BAD'); eq(UL.elRoomAt(R,0.45,0.20).code,'WOH'); eq(UL.elRoomAt(R,0.9,0.9),null); eq(UL.elActive(R[2]),false); eq(UL.elActive(R[0]),true);
  eq(UL.EL_TYPEN.some(x=>x[0]==='entfällt'),true);
  const P=UL.elSuggest({code:'WOH',name:'Wohnen + Diele',typ:'wohn',flaeche:43.6,stufe:2,tueren:3,geraete:'Haustür, Klingel, Treppe, Rauchmelder, Garderobe'}).map(x=>x.art);
  for(const a of ['AL','RM','X','SD','L']) if(!P.includes(a)) throw new Error('fehlt '+a); eq(P.filter(a=>a==='W').length>=3,true);
  const H=require('fs').readFileSync(__dirname+'/index.html','utf8'); if(/\/\/[^\n]*const g=w\.dataset\.g/.test(H)) throw new Error('elAfter: Code im Kommentar'); for(const k of ['S.elKeep=','w.style.minHeight=K.h','function elTray','function elPinch','elpick:','touch-action:pan-x pan-y',"String(g(RC.typ)||'')==='entfällt'"]) if(!H.includes(k)) throw new Error('index.html: '+k); });
/* ---------- Dokumente aus Dropbox (1.28.0) ---------- */
const WK=(()=>{ const src=fs.readFileSync(__dirname+'/worker/worker.js','utf8').replace('export default {','const __default = {'); return new Function(src+'\nreturn {mergeDocs,relPath,safeRel,dbxArg,CFG,__default};')(); })();
t('Worker v3: Verzeichnis zusammenführen (neu, geändert, gelöscht)',()=>{ const R='/Gahlendorf 10';
  let m=WK.mergeDocs(null,[{'.tag':'file',path_display:R+'/A/x.pdf',size:5,server_modified:'2027-01-01T10:00:00Z',content_hash:'abc'},{'.tag':'folder',path_display:R+'/A'},{'.tag':'file',path_display:'/Anderes/y.pdf',size:1}],R,'2027-01-01',true);
  eq([m.idx.count,m.idx.neu.length,m.idx.files[0]],[1,0,['A/x.pdf',5,'2027-01-01','abc']]);
  m=WK.mergeDocs(m.idx,[{'.tag':'file',path_display:R+'/B.jpg',size:9,server_modified:'2027-01-02T08:00:00Z',content_hash:'d'},{'.tag':'file',path_display:R+'/A/x.pdf',size:6,content_hash:'abd',server_modified:'2027-01-02T08:00:00Z'}],R,'2027-01-02',false);
  eq([m.add,m.chg,m.idx.neu.map(n=>n[0])],[1,1,['B.jpg','A/x.pdf']]);
  m=WK.mergeDocs(m.idx,[{'.tag':'deleted',path_display:R+'/A'}],R,'2027-01-03',false); eq([m.del,m.idx.files.map(f=>f[0]),m.idx.neu.map(n=>n[0])],[1,['B.jpg'],['B.jpg']]);
  m=WK.mergeDocs(m.idx,[],R,'2027-04-01',false); eq(m.idx.neu.length,0,'alte Neu-Einträge fallen nach 60 Tagen weg'); });
t('Worker v3: Pfadschutz und Dropbox-Argument',()=>{ eq([WK.safeRel('A/b.pdf'),WK.safeRel('../x'),WK.safeRel('/abs'),WK.safeRel('')],['A/b.pdf',null,null,null]); eq(WK.relPath('/Gahlendorf 10','/gahlendorf 10/Öltank/a.pdf'),'Öltank/a.pdf'); eq(WK.relPath('/Gahlendorf 10','/Gahlendorf 100/a'),null);
  eq(WK.dbxArg({path:'/Gahlendorf 10/Öl'}),'{"path":"/Gahlendorf 10/\\u00d6l"}'); if(!WK.CFG.DOCS_READ.some(re=>re.test('dokumente/index.json'))||WK.CFG.READ.some(re=>re.test('dokumente/index.json'))) throw new Error('Verzeichnis darf nicht ins Manifest');
  if(typeof WK.__default.scheduled!=='function') throw new Error('Cron-Handler fehlt'); });
t('Dokumente: Modell, Suche, neu, Ordner (1.28.0)',()=>{ const idx={updated:'2027-01-01T03:15:00Z',files:[['Bilder der Immobilie/a.jpg',2e6,'2026-12-01','h'],['IMMOBILIENKAUF/Kaufvertrag.pdf',5e5,'2026-10-06','k'],['Nächste Schritte.docx',3e4,'2026-10-01','n']],neu:[['Bilder der Immobilie/a.jpg','2026-12-30'],['IMMOBILIENKAUF/Kaufvertrag.pdf','2026-11-01']]};
  const M=UL.docsModel(idx,{today:'2027-01-01',neuDays:14}); eq([M.count,M.folders.map(f=>f.k),M.neu.map(x=>x.name)],[3,['Bilder der Immobilie','IMMOBILIENKAUF','(Hauptordner)'],['a.jpg']]);
  eq([M.folders[0].bilder,UL.docKind('x.PDF'),UL.docKind('y.ods'),UL.fmtBytes(1536),UL.fmtBytes(2.5e9)],[1,'PDF','Tabelle','2 KB','2,3 GB']);
  eq(UL.docsModel(idx,{q:'kauf vertrag',today:'2027-01-01'}).hits,1); eq(UL.docsModel(null),null);
  const h=fs.readFileSync(__dirname+'/index.html','utf8'); for(const x of ['VIEWS.dokumente=','docopen','docoff','docsync','?doclink=1','?docthumb=1','?docget=1','U.DOCS_PATH']) if(!h.includes(x)) throw new Error('fehlt: '+x);
  if(!UL.AREAS.wissen.items.some(x=>x[0]==='dokumente')) throw new Error('Menüpunkt Dokumente fehlt'); });
/* ---------- Doku-Pflicht: jede Operation steht im README ---------- */
t('alle Operationen dokumentiert',()=>{ const src=fs.readFileSync(__dirname+'/core.js','utf8'); const ops=[...src.matchAll(/case '(\w+)':/g)].map(m=>m[1]); const doc=fs.readFileSync(__dirname+'/README.md','utf8');
  for(const o of ops) if(!doc.includes('`'+o+'`')) throw new Error('Operation '+o+' fehlt im README'); });
t('fremde Caches bleiben (Golf-App unter derselben Adresse)',()=>{ const sw=fs.readFileSync(__dirname+'/sw.js','utf8'), h=fs.readFileSync(__dirname+'/index.html','utf8');
  const m=sw.match(/ks\.filter\((k=>[^)]*\)[^)]*)\)/); if(!m) throw new Error('Filter in sw.js nicht gefunden'); const cur=sw.match(/CACHE='([^']+)'/)[1];
  const weg=['golf-shell-v5','golf-tiles-v4','g10-app-1.0.0',cur].filter(new Function('CACHE','return '+m[1])(cur)); if(weg.join()!=='g10-app-1.0.0') throw new Error('gelöscht würde: '+weg);
  for(const z of h.split('\n')) if(z.includes('caches.delete(')&&!z.includes("startsWith('g10-')")) throw new Error('index.html löscht Caches ohne Präfix-Filter'); });
t('App-Version überall gleich',()=>{ const v=require('./core.js').VERSION; const h=fs.readFileSync(__dirname+'/index.html','utf8'); const sw=fs.readFileSync(__dirname+'/sw.js','utf8');
  if(!h.includes("APP_VERSION='"+v+"'")) throw new Error('index.html'); if(!sw.includes('g10-app-'+v)) throw new Error('sw.js'); if(UL.VERSION!==v) throw new Error('ui-logic.js VERSION'); if(/typeof U===|[^a-zA-Z.]U\.VERSION/.test(h.slice(0,h.indexOf('const U=UILogic')))) throw new Error('U vor der Definition benutzt (TDZ)'); if(!h.includes('ui-logic.js?v='+v)||!h.includes('wbcodec.js?v='+v)) throw new Error('Skript-Versionen in index.html'); if(!fs.readFileSync(__dirname+'/README.md','utf8').includes('## '+v)) throw new Error('Changelog'); });
/* ---------- optional: echte Daten ---------- */
if(process.env.GAHLENDORF_DATA){ E.setToday(null); E.setFixedLocale('de-DE'); /* echtes Heute und deutsches Format wie App/wbcli – sonst falsche Abweichungen */ const P=process.env.GAHLENDORF_DATA; const path=require('path'); let d; if(fs.statSync(P).isDirectory()){ const meta=JSON.parse(fs.readFileSync(path.join(P,'meta.json'),'utf8')); const files={}; for(const o of meta.order) files[o.file]=JSON.parse(fs.readFileSync(path.join(P,o.file),'utf8')); d={meta,files}; } else d=JSON.parse(fs.readFileSync(P,'utf8')); const b=new G.Book(d).build(); let tot=0,bad=0;
  for(const s of b.wb.sheets){ const id=b.sid(s.name); const vals=b.hf.getSheetValues(id); s.inp.forEach((row,r)=>row.forEach((x,c)=>{ if(typeof x==='string'&&x[0]==='='){ tot++; let v=vals[r]&&vals[r][c]; if(v&&typeof v==='object'&&'type' in v) v={e:v.value};
    const o=s.val[r][c]; const ok=JSON.stringify(o)===JSON.stringify(v??null)||(typeof o==='number'&&typeof v==='number'&&Math.abs(o-v)<1e-6*Math.max(1,Math.abs(o)))||(o==null&&v==='')||(o===''&&v==null)||(o===0&&v==null); if(!ok) bad++; } })); }
  t('echte Daten: Formeln rechnen wie gespeichert (≥ 99,9 %)',()=>{ if(bad>tot*0.001) throw new Error(bad+' von '+tot+' abweichend'); }); console.log('Datenabgleich',tot-bad,'/',tot); }
console.log(`${pass} bestanden, ${fail} fehlgeschlagen`); process.exit(fail?1:0);
