/* Gahlendorf-Kern: Arbeitsmappe im Rechenkern halten, ändern, protokollieren,
   serialisieren. Läuft im Web Worker der App und in Node (Tests, Chat-Werkzeug).
   Alle Änderungen laufen als OPERATIONEN (op) – dieselben Ops werden lokal
   ausgeführt, im Journal gespeichert und bei einem Sync-Konflikt auf die frische
   Fassung erneut angewandt. */
(function(root,f){ if(typeof module==='object'&&module.exports) module.exports=f(require('./engine.js'),require('./wbcodec.js')); else root.GCore=f(root.GEngine,root.WBCodec); })(typeof self!=='undefined'?self:this,function(E,C){
  const VERSION='1.23.0';
  // Schlüsselspalten: Zeilen werden über ihre ID gefunden, nicht über die Position
  const KEYS={'Renovierungsplan':0,'Kostenplan':0,'Wissensspeicher':0,'Kontakte':0,'Regelmäßige Wartung':0,'Kosten':null};
  const toHF=v=>{ if(typeof v==='string'){ if(v[0]==='=') return v; return "'"+(v[0]==="'"?v.slice(1):v); } return v===undefined?null:v; };
  const fromHF=v=>{ if(typeof v==='string'&&v[0]==="'") { const s=v.slice(1); return (s[0]==='='||s[0]==="'")?"'"+s:s; } return v===undefined?null:v; };
  const plainVal=v=>{ if(v&&typeof v==='object'){ if('value' in v&&'type' in v) return {e:v.value}; } return v===undefined?null:v; };
  const today=()=>{const d=new Date();return d.getDate().toString().padStart(2,'0')+'.'+(d.getMonth()+1).toString().padStart(2,'0')+'.'+d.getFullYear()};
  const serial=(d)=>E.serialOf(d||new Date());
  class Book{
    constructor(wb){ this.wb=C.decodeAny(wb); if(!this.wb.fotos) this.wb.fotos={}; this.hf=null; this.idx={}; this.wb.sheets.forEach((s,i)=>this.idx[s.name]=i); }
    build(){ const data={}; for(const s of this.wb.sheets) data[s.name]=s.inp.map(r=>r.map(toHF));
      this.hf=E.HyperFormula.buildFromSheets(data,E.CONFIG); return this; }
    sid(name){ const id=this.hf.getSheetId(name); if(id===undefined) throw new Error('Blatt fehlt: '+name); return id; }
    value(sheet,r,c){ return plainVal(this.hf.getCellValue({sheet:this.sid(sheet),row:r,col:c})); }
    input(sheet,r,c){ return fromHF(this.hf.getCellSerialized({sheet:this.sid(sheet),row:r,col:c})); }
    isFormula(sheet,r,c){ const x=this.input(sheet,r,c); return typeof x==='string'&&x[0]==='='; }
    height(sheet){ return this.hf.getSheetDimensions(this.sid(sheet)).height; }
    findRow(sheet,col,val){ const h=this.height(sheet); const id=this.sid(sheet);
      for(let r=0;r<h;r++){ const v=plainVal(this.hf.getCellValue({sheet:id,row:r,col})); if(v===val||(v!=null&&val!=null&&String(v)===String(val))) return r; } return -1; }
    lastRow(sheet,col){ const h=this.height(sheet); const id=this.sid(sheet); for(let r=h-1;r>=0;r--){ const v=this.hf.getCellSerialized({sheet:id,row:r,col}); if(v!==null&&v!==undefined&&v!=='') return r; } return -1; }
    maxNum(sheet,col){ const h=this.height(sheet); const id=this.sid(sheet); let m=0; for(let r=0;r<h;r++){ const v=this.hf.getCellValue({sheet:id,row:r,col}); if(typeof v==='number'&&v>m) m=v; } return m; }
    setRaw(sheet,r,c,input){ const ch=this.hf.setCellContents({sheet:this.sid(sheet),row:r,col:c},[[toHF(input)]]); return ch; }
    // Zeile kopieren wie in LibreOffice (relative Bezüge wandern mit). Liest zuerst, schreibt dann –
    // daher auch innerhalb eines batch() nutzbar, wenn rowInputs() vorher geholt wurde.
    rowInputs(sheet,from,ncols){ const id=this.sid(sheet); const w=ncols||this.hf.getSheetDimensions(id).width; const out=[];
      for(let c=0;c<w;c++) out.push(fromHF(this.hf.getCellSerialized({sheet:id,row:from,col:c}))); return out; }
    writeRowShifted(sheet,inputs,from,to){ inputs.forEach((x,c)=>{ if(typeof x==='string'&&x[0]==='=') x='='+C.dec(C.enc(x.slice(1),from,c),to,c); this.setRaw(sheet,to,c,x); }); }
    copyRow(sheet,from,to,ncols){ const ins=this.rowInputs(sheet,from,ncols); this.batch(()=>this.writeRowShifted(sheet,ins,from,to)); }
    isDateCell(sheet,r,c){ if((DATECOLS[sheet]||[]).includes(c)) return true; const s=this.wb.sheets[this.idx[sheet]]; const fi=s&&s.fmt&&s.fmt[r+','+c]; return fi!=null&&/yy|dd/i.test(this.wb.fmts[fi]||''); }
    lv(sheet,r,c,v){ return typeof v==='number'&&v>20000&&v<80000&&this.isDateCell(sheet,r,c)?dstr(v):short(v); }
    // ---------- Operationen ----------
    resolveRow(op){ let r=op.r; if(op.key!==undefined&&op.key!==null&&KEYS[op.sheet]!=null){ const k=this.findRow(op.sheet,KEYS[op.sheet],op.key); if(k>=0) r=k; }
      // Fingerabdruck (seit 1.6.0): {c, v} = Inhalt einer Kennspalte beim Erfassen der Änderung. Hat sich die Zeile inzwischen verschoben
      // (z. B. ein Chat hat Zeilen eingefügt), wird sie über diesen Inhalt wiedergefunden – sonst lieber Fehler als falsche Zeile.
      if(op.match&&op.match.v!=null&&op.match.v!==''){ const m=op.match; const cur=v=>v==null?'':String(v);
        if(r==null||cur(this.value(op.sheet,r,m.c))!==String(m.v)){ const h=this.height(op.sheet); let best=-1;
          for(let i=0;i<h;i++) if(cur(this.value(op.sheet,i,m.c))===String(m.v)&&(best<0||Math.abs(i-(r||0))<Math.abs(best-(r||0)))) best=i;
          if(best<0) throw new Error('Zeile „'+String(m.v).slice(0,50)+'“ in '+op.sheet+' nicht mehr gefunden'); r=best; } }
      return r; }
    apply(op){
      switch(op.op){
        case 'set': { const r=this.resolveRow(op); const old=this.input(op.sheet,r,op.c); if(op.log!==false) this.logRow(); if(op.log!==false) this._logR--;
          this.batch(()=>{ this.setRaw(op.sheet,r,op.c,op.input);
            if(op.log!==false) this.log(op.sheet+' '+C.colStr(op.c)+(r+1)+(op.key!=null?' (Nr. '+op.key+')':'')+': '+this.lv(op.sheet,r,op.c,old)+' → '+this.lv(op.sheet,r,op.c,op.input),op.key,op.who); });
          return {r}; }
        case 'sets': { // mehrere Zellen einer Zeile in EINEM Rechengang (Formular speichern, Status + Datum)
          const r=this.resolveRow(op); const olds={}; for(const c in op.cells) olds[c]=this.input(op.sheet,r,Number(c)); this.logRow(); this._logR--;
          this.batch(()=>{ const parts=[]; for(const c in op.cells){ this.setRaw(op.sheet,r,Number(c),op.cells[c]); parts.push(C.colStr(Number(c))+(r+1)+': '+this.lv(op.sheet,r,Number(c),olds[c])+' → '+this.lv(op.sheet,r,Number(c),op.cells[c])); }
            if(op.log!==false) this.log(op.sheet+(op.key!=null?' (Nr. '+op.key+')':'')+' '+parts.join('; '),op.key,op.who); });
          return {r}; }
        case 'bulk': { // Sammelaktion: viele Zeilen eines Blattes in EINEM Rechengang (rows:[{key|r, match?, cells}]), ein Protokolleintrag
          const rs=op.rows.map(x=>({r:this.resolveRow(Object.assign({sheet:op.sheet},x)),cells:x.cells,key:x.key})); this.logRow(); this._logR--;
          this.batch(()=>{ for(const x of rs) for(const c in x.cells) this.setRaw(op.sheet,x.r,Number(c),x.cells[c]);
            if(op.log!==false) this.log(op.sheet+': Sammelaktion – '+(op.what||'')+' ('+rs.length+' Zeilen: '+rs.map(x=>x.key!=null?x.key:x.r+1).slice(0,40).join(', ')+(rs.length>40?' …':'')+')',null,op.who); });
          return {n:rs.length}; }
        case 'version': { // Versionspflege wie bisher (Übersicht B3/C3, Legende A1, Arbeitsweise B12, Stand der Dinge A1)
          const old=String(this.value('Übersicht',2,1)||''); const nv=op.to; const by=op.by||'Renovierungsplan-Chat'; const d=op.date||today();
          const pre=[['Legende',0,0],['Stand der Dinge',0,0]].map(([sh,r,c])=>[sh,r,c,this.input(sh,r,c)]);
          this.logRow(); this._logR--;
          this.batch(()=>{ this.setRaw('Übersicht',2,1,nv); this.setRaw('Übersicht',2,2,'Arbeitsmappe: Repo Gahlendorf-Daten/workbook.json (Verlauf: GitHub-Commits)');
            for(const [sh,r,c,x] of pre) if(typeof x==='string'&&old&&x.includes(old)) this.setRaw(sh,r,c,x.split(old).join(nv));
            this.setRaw('Arbeitsweise',11,1,'Version '+nv+' am '+d+' ('+by+')');
            this.log('Übersicht B3/C3, Legende A1, Arbeitsweise B12, Stand der Dinge A1',null,by); });
          return {from:old,to:nv}; }
        case 'foto': { // Foto zu einer Aufgabe (Datei liegt im Daten-Repo unter bilder/aufgaben/)
          const L=this.wb.fotos[op.nr]||(this.wb.fotos[op.nr]=[]); if(!L.some(f=>f.path===op.path)) L.push({path:op.path,date:op.date||today(),who:op.who||'',text:op.text||''});
          this.logRow(); this._logR--; this.batch(()=>this.log('Foto zu Nr. '+op.nr+': '+op.path,op.nr,op.who)); return {n:L.length}; }
        case 'bild': { // Bilder einem Blatt zuordnen (seit 1.22.0, z. B. Bildarchiv): op.sheet, op.path oder op.paths[] – Dateien liegen im Daten-Repo (bilder/…); ein Protokolleintrag
          if(this.idx[op.sheet]==null) throw new Error('Blatt fehlt: '+op.sheet); const P=op.paths||(op.path?[op.path]:[]); if(!P.length) throw new Error('Pfad fehlt');
          const im=this.wb.images||(this.wb.images={}); const L=im[op.sheet]||(im[op.sheet]=[]); let neu=0; for(const p of P) if(!L.includes(p)){ L.push(p); neu++; }
          if(op.log!==false){ this.logRow(); this._logR--; this.batch(()=>this.log('Bilder zu '+op.sheet+': '+neu+' neu'+(P.length===1?' ('+P[0]+')':''),null,op.who)); } return {n:L.length,neu}; }
        case 'addsheet': { // neues einfaches Blatt (seit 1.16.0): op.name, op.rows (Eingaben, Formeln mit „=“), op.cols (Spaltenbreiten)
          if(this.idx[op.name]!=null) throw new Error('Blatt existiert schon: '+op.name); const rows=op.rows||[[op.name]]; const W=Math.max(1,...rows.map(r=>r.length));
          const inp=rows.map(r=>{ const a=new Array(W).fill(null); r.forEach((x,i)=>{ a[i]=x===undefined?null:x; }); return a; });
          this.wb.sheets.push({name:op.name,hidden:!!op.hidden,cols:op.cols||new Array(W).fill(140),hiddenCols:[],hiddenRows:[],merges:[],inp,val:inp.map(r=>r.map(x=>typeof x==='string'&&x[0]==='='?null:x)),fmt:{},dv:{},sty:Object.assign({},op.sty||{})});
          this.idx[op.name]=this.wb.sheets.length-1; this.hf.addSheet(op.name); this.hf.setSheetContent(this.hf.getSheetId(op.name),inp.map(r=>r.map(toHF)));
          this.logRow(); this._logR--; this.batch(()=>this.log('Neues Blatt: '+op.name+' ('+rows.length+' Zeilen)',null,op.who)); return {name:op.name}; }
        case 'style': { // Zellformat (Stil-ID aus meta.styles, z. B. gelb = Eingabe) für einen Bereich setzen (seit 1.16.0)
          const sh=this.wb.sheets[this.idx[op.sheet]]; if(!sh) throw new Error('Blatt fehlt: '+op.sheet); if(op.style!=null&&!(this.wb.styles||{})[op.style]) throw new Error('Stil unbekannt: '+op.style); let n=0;
          for(let r=op.r0;r<=(op.r1!=null?op.r1:op.r0);r++) for(let c=op.c0;c<=(op.c1!=null?op.c1:op.c0);c++){ if(op.style==null) delete sh.sty[r+','+c]; else sh.sty[r+','+c]=op.style; n++; }
          this.logRow(); this._logR--; this.batch(()=>this.log(op.sheet+': Format '+(op.style||'entfernt')+' für '+n+' Zellen',null,op.who)); return {n}; }
        case 'task': return this.newTask(op);
        case 'ws': return this.newWS(op);
        case 'row': { // generische neue Zeile am Ende eines Blattes (Kontakte, Einkaufsliste …)
          const lr=this.lastRow(op.sheet,op.col||0); const r=lr+1; this.logRow(); this._logR--;
          const row=op.copyFormulas&&lr>=0?this.rowInputs(op.sheet,lr).map((x,c)=>typeof x==='string'&&x[0]==='='?'='+C.dec(C.enc(x.slice(1),lr,c),r,c):null):[];
          for(const k in op.fields) row[Number(k)]=op.fields[k];
          this.batch(()=>{ row.forEach((v,c)=>{ if(v!==undefined) this.setRaw(op.sheet,r,c,v); }); this.log('Neue Zeile '+op.sheet+' '+(r+1),null,op.who); }); return {r}; }
        default: throw new Error('unbekannte Operation '+op.op);
      }
    }
    /* Mehrere Ops in EINEM Rechengang (seit 1.6.1): set/sets/bulk werden gesammelt – erst alle Zeilen auflösen (Lesen),
       dann alles schreiben, HyperFormula rechnet nur einmal. Andere Ops laufen einzeln dazwischen. Ergebnis je Op {seq, ok, error?}. */
    applyMany(ops){ const res=[]; let grp=[];
      const flush=()=>{ if(!grp.length) return; const plan=[]; this.logRow(); this._logR--;
        for(const op of grp){ try{ const items=op.op==='bulk'?op.rows.map(x=>Object.assign({sheet:op.sheet},x)):[op];
            const rows=items.map(x=>{ const r=this.resolveRow(x); const cells=x.op==='set'?{[x.c]:x.input}:x.cells; const olds={}; for(const c in cells) olds[c]=this.input(op.sheet,r,Number(c)); return {r,cells,olds,key:x.key}; });
            plan.push({op,rows}); res.push({seq:op.seq,ok:true}); }
          catch(e){ res.push({seq:op.seq,ok:false,error:String(e&&e.message||e)}); } }
        this.batch(()=>{ for(const p of plan) for(const x of p.rows) for(const c in x.cells) this.setRaw(p.op.sheet,x.r,Number(c),x.cells[c]);
          for(const p of plan){ const op=p.op; if(op.log===false) continue;
            if(op.op==='bulk'){ this.log(op.sheet+': Sammelaktion – '+(op.what||'')+' ('+p.rows.length+' Zeilen: '+p.rows.map(x=>x.key!=null?x.key:x.r+1).slice(0,40).join(', ')+')',null,op.who); continue; }
            const x=p.rows[0]; const parts=Object.keys(x.cells).map(c=>C.colStr(Number(c))+(x.r+1)+': '+this.lv(op.sheet,x.r,Number(c),x.olds[c])+' → '+this.lv(op.sheet,x.r,Number(c),x.cells[c]));
            this.log(op.sheet+(op.key!=null?' (Nr. '+op.key+')':'')+' '+parts.join('; '),op.key,op.who); } });
        grp=[]; };
      for(const op of ops){ if(op.op==='set'||op.op==='sets'||op.op==='bulk') grp.push(op); else { flush(); try{ res.push({seq:op.seq,ok:true,res:this.apply(op)}); }catch(e){ res.push({seq:op.seq,ok:false,error:String(e&&e.message||e)}); } } }
      flush(); return res; }
    newTask(op){ // wie newtask() im ODS-Werkzeug: letzte Aufgabenzeile mit Formeln kopieren
      const S='Renovierungsplan'; let lr=-1; const h=this.height(S); const id=this.sid(S);
      for(let r=1;r<h;r++){ const v=this.hf.getCellValue({sheet:id,row:r,col:0}); if(typeof v==='number'&&v>0) lr=r; }
      const r=lr+1; const nr=op.nr||this.maxNum(S,0)+1; this.logRow(); this._logR--;
      const F=Object.assign({C:'offen',T:'beide',O:'Lars'},op.fields||{}); F.A=nr;
      // Zeile fertig zusammenstellen und jede Zelle GENAU EINMAL schreiben (HyperFormula verträgt im batch kein Überschreiben frischer Formeln)
      const row=this.rowInputs(S,lr,34).map((x,c)=>typeof x==='string'&&x[0]==='='?'='+C.dec(C.enc(x.slice(1),lr,c),r,c):x);
      for(const c of [7,13,15,29,25,24,22]) row[c]=null; // H N P AD Z Y W leeren (wie newtask im ODS-Werkzeug)
      for(const k in F){ let v=F[k]; if(typeof v==='string'&&/^\d{2}\.\d{2}\.\d{4}$/.test(v)){ const [d,m,y]=v.split('.').map(Number); v=serial(new Date(y,m-1,d)); } row[C.colNum(k)]=v; }
      this.batch(()=>{ row.forEach((v,c)=>this.setRaw(S,r,c,v));
        this.log('Neue Aufgabe '+nr+': '+short(F.B||''),nr,op.who); }); return {r,nr};
    }
    newWS(op){ const S='Wissensspeicher'; const lr=this.lastRow(S,0); const r=lr+1; this.logRow(); this._logR--;
      const prev=String(this.input(S,lr,0)||'W0000'); const n=(parseInt(prev.replace(/\D/g,''),10)||0)+1; const wid=op.id||('W'+String(n).padStart(4,'0'));
      const F=op.fields||{}; const row=[wid,F.datum||today(),F.nr||null,F.thema||'',F.typ||'Hinweis',F.inhalt||'',F.quelle||'',F.status||'aktuell',F.aufgabe||''];
      // seit 1.23.0: frühere Einträge zur selben Aufgabe melden (frueher) und überholte Einträge kennzeichnen (op.ersetzt / fields.ersetzt: W-Nummern)
      const nrs=new Set(String((F.nr!=null?F.nr:'')+' '+(F.aufgabe||'')).split(/[^\d]+/).filter(x=>x&&x.length<=4).map(Number)); const frueher=[];
      const ers=String(op.ersetzt||F.ersetzt||'').match(/W\d{4}/g)||[]; const ersR=[];
      for(let i=1;i<=lr;i++){ const id=String(this.input(S,i,0)||''); if(!/^W\d{4}$/.test(id)) continue;
        if(nrs.size){ const n=Number(this.input(S,i,2)); const a=String(this.input(S,i,8)||''); if(nrs.has(n)||a.split(/[^\d]+/).some(x=>x&&nrs.has(Number(x)))) frueher.push(id); }
        if(ers.includes(id)) ersR.push(i); }
      this.batch(()=>{ row.forEach((v,c)=>this.setRaw(S,r,c,v)); for(const i of ersR) this.setRaw(S,i,7,'überholt durch '+wid);
        this.log('Wissensspeicher '+wid+': '+short(F.inhalt||'')+(ersR.length?' – ersetzt '+ers.join(', '):''),F.nr,op.who); });
      return {r,id:wid,frueher:frueher.slice(-30),ersetzt:ersR.map(i=>String(this.input(S,i,0)))}; }
    logRow(){ const S='Aenderungsprotokoll'; if(this.hf.getSheetId(S)===undefined) return -1; if(this._logR===undefined) this._logR=this.lastRow(S,0); return ++this._logR; }
    log(text,nr,who){ const S='Aenderungsprotokoll'; const r=this.logRow(); if(r<0) return;
      [ '['+(who||'PWA')+'] '+text,'-','-',nr==null?'-':String(nr),today() ].forEach((v,c)=>this.setRaw(S,r,c,v)); }
    // Alle Lesezugriffe VOR dem Block, Schreibzugriffe gesammelt: HyperFormula rechnet dann nur einmal.
    batch(fn){ let out; this.hf.batch(()=>{ out=fn(); }); return out; }
    // ---------- Serialisieren ----------
    snapshot(meta){ const sheets=this.wb.sheets.map(s=>{ const id=this.sid(s.name); const inp=this.hf.getSheetSerialized(id).map(r=>r.map(fromHF)); const vals=this.hf.getSheetValues(id);
        const val=inp.map((row,r)=>row.map((x,c)=>typeof x==='string'&&x[0]==='='?plainVal(vals[r][c]):null));
        return Object.assign({},s,{inp,val}); });
      return Object.assign({},this.wb,{sheets},meta||{}); }
    encoded(meta){ return C.encode(this.snapshot(meta)); }
    split(meta){ return C.encodeSplit(this.snapshot(meta)); }
  }
  const short=v=>{ v=v==null?'':String(v); return v.length>60?v.slice(0,57)+'…':v; };
  const DATECOLS={'Renovierungsplan':[15,25,26,27],'Kostenplan':[3],'Fristen':[0]};
  const dstr=n=>{ const d=new Date(Date.UTC(1899,11,30)+Math.round(n)*864e5); return String(d.getUTCDate()).padStart(2,'0')+'.'+String(d.getUTCMonth()+1).padStart(2,'0')+'.'+d.getUTCFullYear(); };
  return {Book,VERSION,KEYS,toHF,fromHF,today,serial};
});
