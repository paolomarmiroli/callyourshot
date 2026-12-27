"use strict";
/* ============================================================
   CallYourShot — M5.3.5 · Motore
   ------------------------------------------------------------
   Responsabilità: seed del giorno, rotazione settimanale, profezie,
   responso, streak, share, Veggente della settimana, i18n, DEBUG.
   NON contiene logica di gioco (sta in giochi.js) né testi (sta in stringhe.js).
   Amici SIMULATI (deterministici sul seed del giorno) fino a M3.
   ------------------------------------------------------------
   M5.3.5: PROFILO DEGLI AMICI PER GIOCO + EFFETTI RIDOTTI NEL MOTORE.
   - PROFILO PER GIOCO: ogni amico ha un'accuratezza diversa a seconda
     del gioco (perGioco: { sequenza, blocchi, hurdles, skystreak,
     brickbreaker, flyjet, poppedbubbles }). Le medie restano quelle
     di sempre (Anna ~85%, Giulia ~65%, Marco ~49%), ma la predizione
     non e' piu' la stessa per qualunque gioco: Anna metodica forte
     su Sequenza e Incastri e piu' fragile su Hurdles e Fly Jet, Marco
     impulsivo il contrario, Giulia imprevedibile (buona sui fisici,
     piu' incerta sui ragionamenti). Se manca la voce per un gioco si
     usa l'accuratezza base.
     fineRun passa a simulaAmico una copia dell'amico con accuratezza
     gia' risolta per il gioco del giorno: giochi.js non cambia.
   - EFFETTI_RIDOTTI: il motore espone window.EFFETTI_RIDOTTI letto da
     CYS_FX.livello() ("ridotto"/"spento") e da prefers-reduced-motion,
     cosi' i giochi che lo consultano all'avvio si adeguano. Si
     aggiorna se il sistema cambia preferenza durante la sessione.
   ------------------------------------------------------------
   M5.3.4: FLAG DI DEBUG PERSISTENTE DI SESSIONE.
   - ?debug=1 accende il debug E lo ricorda in sessionStorage: navigando
     tra home e giochi (o ricaricando senza parametro) il debug resta
     attivo finché la scheda non viene chiusa.
   - ?debug=0 lo spegne subito e cancella il ricordo.
   - localhost / 127.0.0.1 / ::1 / file:// restano sempre in debug.
   - console.info("[motore] M5.3.4") all'avvio: bastano Console aperta
     e un accordo sulla versione per sapere che file sta girando.
   ------------------------------------------------------------
   M5.3.3: TORNA ALLA HOME DAL RESPONSO.
   - tornaHome(): riporta a s-home e ridisegna la home (dove il
     pulsante diventa "Rivedi il responso" e compare "Allenamento"
     con i run rimasti). Chiude il giro che prima richiedeva una
     ricarica della pagina. Scroll in cima, se no dopo il responso
     lungo la home si apre a metà.
   ------------------------------------------------------------
   M5.3.2: DEBUG BLINDATO E RITOCCHI ALLA CORNICE.
   - DEBUG_ATTIVO: ?debug=1 in URL, oppure localhost / 127.0.0.1 /
     file://. Solo allora il pannello DEBUG esiste, il 3-tap sul
     titolo lo apre e azzeraOggi() funziona. In produzione il
     pannello resta nascosto, il pulsante "Svuota dati di oggi"
     sparisce dal responso e azzeraOggi() non fa nulla.
   - sotto-gioco: la schermata del gioco mostra la riga gioco_sotto
     (era un <p> vuoto mai valorizzato).
   - creaCondividi(): il nome del gioco va su una riga a parte,
     cosi' la prima riga resta corta e non trabocca nelle anteprime
     a larghezza fissa.
   - _assicuraBottoneAllenamento(): margin-top 8 px sul secondo
     pulsante, che altrimenti restava appiccicato a "Inizia".
   ------------------------------------------------------------
   M5.3.1: PULIZIA DEL PULSANTE ALLENAMENTO.
   - tolta una riga ridondante che assegnava il testo del pulsante
     e veniva subito sovrascritta;
   - al posto del listener su visibilitychange (che non scattava
     chiudendo l'overlay) si passa una callback di chiusura a
     CYS_ALLENAMENTO.apri(g, onFine): se il modulo la ignora non
     succede nulla, il pulsante si riallinea al prossimo disegno
     della home.
   ------------------------------------------------------------
   M5.3 — ALLENAMENTO CON SEED LIBERO (js/allenamento.js).
   Il vecchio allenamento rimontava lo STESSO seed del giorno (utile
   per allenarsi sul campo della sfida, inutile per chi voleva una
   partita diversa). Ora il pulsante "Allenamento" delega a
   CYS_ALLENAMENTO.apri(voce): seed libero (orologio + contatore),
   massimo 3 al giorno, punteggio che NON tocca streak, profezie,
   veggente né classifica. Il pulsante mostra quante run restano.
   Se js/allenamento.js non è caricato si ricade sul comportamento
   M5.2 (stesso seed, nessun effetto sullo stato).
   ------------------------------------------------------------
   M5.2: IL SIGILLO E' UN IMPEGNO.
   - ST.sigillato: alla prima firma delle profezie lo stato si congela.
   - Una sola run ufficiale al giorno: al primo fine() ST.finito
     blocca le successive.
   - Allenamento visibile solo a giornata chiusa.
   ------------------------------------------------------------
   M5.1: la rosa del registro è di 7 giochi veri (nessuno stub):
   la rotazione settimanale ora copre 7 settimane. Tre piccole
   protezioni in più: contenitore del gioco pulito prima del monta,
   monta() dentro try/catch (un errore di un gioco non lascia la
   schermata muta), e giocoSettimana() robusto di fronte a un
   indice DEBUG fuori intervallo.
   ============================================================ */

function _rngM(a){return function(){a|=0;a=a+0x6D2B79F5|0;var t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};}

/* --- DEBUG: si accende solo in sviluppo (?debug=1 o localhost/file) ---
   M5.3.4: ?debug=1 viene ricordato in sessionStorage, cosi' il debug
   resta attivo per tutta la sessione della scheda anche togliendo il
   parametro dall'URL (?debug=0 lo spegne e cancella il ricordo). */
const DEBUG_CHIAVE="cys_debug_sessione";
const DEBUG_ATTIVO=(function(){
  try{
    const q=location.search;
    if(/[?&]debug=0(&|$)/.test(q)){                /* spegnimento esplicito */
      try{ sessionStorage.removeItem(DEBUG_CHIAVE); }catch(e){}
      return false;
    }
    if(/[?&]debug=1(&|$)/.test(q)){                /* accensione: ricorda nella scheda */
      try{ sessionStorage.setItem(DEBUG_CHIAVE,"1"); }catch(e){}
      return true;
    }
    const h=location.hostname;
    if(h==="localhost" || h==="127.0.0.1" || h==="::1" || h==="[::1]" || location.protocol==="file:") return true;
    try{ if(sessionStorage.getItem(DEBUG_CHIAVE)==="1") return true; }catch(e){}
    return false;
  }catch(e){ return false; }
})();

/* --- EFFETTI RIDOTTI (M5.3.5) ---
   Il motore pubblica window.EFFETTI_RIDOTTI letto da CYS_FX.livello()
   ("ridotto"/"spento") e da prefers-reduced-motion. I giochi che lo
   consultano all'avvio (Sequenza, Incastri, briciola...) si adeguano.
   Se il sistema cambia preferenza durante la sessione, il flag si
   aggiorna: vale dal gioco successivo. */
function _leggiEffettiRidotti(){
  try{
    if(window.CYS_FX && typeof CYS_FX.livello==="function" && CYS_FX.livello()!=="pieno") return true;
  }catch(e){}
  try{
    if(typeof window.matchMedia==="function" &&
       window.matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
  }catch(e){}
  return false;
}
window.EFFETTI_RIDOTTI=_leggiEffettiRidotti();
try{
  const _mq=window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  if(_mq && _mq.addEventListener){
    _mq.addEventListener("change", function(){ window.EFFETTI_RIDOTTI=_leggiEffettiRidotti(); });
  }
}catch(e){}

/* --- Persone (livello sociale) ---
   M5.3.5: ogni amico ha un profilo per gioco. La media delle sette voci
   resta quella di sempre (Anna ~85%, Giulia ~65%, Marco ~49%); quello
   che cambia e' su quale gioco ciascuno e' forte o fragile. "accuratezza"
   resta la base (usata se perGioco non ha la voce del gioco del giorno). */
const AMICI=[
  {id:"marco",  nome:"Marco",  emoji:"🔴", accuratezza:0.45, notaChiave:"nota_marco",
   perGioco:{sequenza:0.36, blocchi:0.40, hurdles:0.58, skystreak:0.55,
             brickbreaker:0.48, flyjet:0.53, poppedbubbles:0.50}},
  {id:"anna",   nome:"Anna",   emoji:"🟢", accuratezza:0.85, notaChiave:"nota_anna",
   perGioco:{sequenza:0.91, blocchi:0.90, hurdles:0.72, skystreak:0.76,
             brickbreaker:0.84, flyjet:0.74, poppedbubbles:0.88}},
  {id:"giulia", nome:"Giulia", emoji:"🟡", accuratezza:0.65, notaChiave:"nota_giulia",
   perGioco:{sequenza:0.60, blocchi:0.58, hurdles:0.72, skystreak:0.68,
             brickbreaker:0.62, flyjet:0.70, poppedbubbles:0.62}}
];
/* copia dell'amico con l'accuratezza risolta per il gioco indicato */
function _amicoPerGioco(amico, idGioco){
  let a=amico.accuratezza;
  if(amico.perGioco && idGioco && amico.perGioco[idGioco]!=null) a=amico.perGioco[idGioco];
  return {id:amico.id, nome:amico.nome, emoji:amico.emoji,
          accuratezza:a, notaChiave:amico.notaChiave};
}
const PT_PROFEZIA=30;
const BASE="cys_";

/* --- DEBUG: override data/gioco (persistente finché disattivato) --- */
function leggiDebug(){ try{ return JSON.parse(localStorage.getItem(BASE+"debug")||"{}"); }catch(e){ return {}; } }
const DBG=DEBUG_ATTIVO ? leggiDebug() : {};

/* --- Tempo: tutto in UTC. oggi() onora l'override di debug. --- */
function oggi(){ return DBG.data ? new Date(DBG.data+"T12:00:00Z") : new Date(); }
function chiaveGiorno(){ const d=oggi(); return d.getUTCFullYear()+"-"+String(d.getUTCMonth()+1).padStart(2,"0")+"-"+String(d.getUTCDate()).padStart(2,"0"); }
function chiaveIeri(){ const d=new Date(oggi().getTime()-86400000); return d.getUTCFullYear()+"-"+String(d.getUTCMonth()+1).padStart(2,"0")+"-"+String(d.getUTCDate()).padStart(2,"0"); }
function seedGiorno(){ return parseInt(chiaveGiorno().replace(/-/g,""),10)*7919; }

function settimanaISO(){ /* settimana ISO 1..53, lunedì primo giorno */
  const d=oggi(); const o=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()));
  const gg=(o.getUTCDay()+6)%7; o.setUTCDate(o.getUTCDate()-3+gg);
  const w1=new Date(Date.UTC(o.getUTCFullYear(),0,4));
  return 1+Math.round(((o-w1)/86400000-3+((w1.getUTCDay()+6)%7))/7);
}
function _validoIndice(i){ return typeof i==="number" && i>=0 && i<REGISTRO_GIOCHI.length; }
function giocoSettimana(){
  if(_validoIndice(DBG.gioco)) return REGISTRO_GIOCHI[DBG.gioco];
  return REGISTRO_GIOCHI[(settimanaISO()-1)%REGISTRO_GIOCHI.length];
}
function giocoProssimoSettimana(){
  if(_validoIndice(DBG.gioco)) return REGISTRO_GIOCHI[(DBG.gioco+1)%REGISTRO_GIOCHI.length];
  return REGISTRO_GIOCHI[settimanaISO()%REGISTRO_GIOCHI.length];
}

/* --- Stato del giorno --- */
let ST=null;
function caricaStato(){
  const raw=localStorage.getItem(BASE+"stato_"+chiaveGiorno());
  ST=raw?JSON.parse(raw):{fase:"home",profezie:{},sigillato:false,finito:false,puntiGioco:0,puntiProfezia:0,puntiTotali:0,dettaglio:"",verdetti:[],giorniStreak:0,veggente:0,condividi:""};
  if(typeof ST.sigillato!=="boolean") ST.sigillato=false;   /* stati salvati prima di M5.2 */
}
function salvaStato(){ localStorage.setItem(BASE+"stato_"+chiaveGiorno(), JSON.stringify(ST)); }

/* --- Streak (Effetto Ovsiankina: celebrato a ridosso del 7) --- */
function leggiStreak(){ return JSON.parse(localStorage.getItem(BASE+"streak")||'{"ultimo":"","conteggio":0}'); }
function aggiornaStreak(){
  const s=leggiStreak(); const oggiK=chiaveGiorno();
  if(s.ultimo===oggiK) return s.conteggio;
  s.conteggio=(s.ultimo===chiaveIeri())?s.conteggio+1:1;
  s.ultimo=oggiK; localStorage.setItem(BASE+"streak",JSON.stringify(s));
  return s.conteggio;
}

/* --- Veggente della settimana (il filo che resta sempre aperto) --- */
function chiaveVeggente(){ return BASE+"veg_"+oggi().getUTCFullYear()+"_"+settimanaISO(); }
function aggiornaVeggente(pt){
  const tot=parseInt(localStorage.getItem(chiaveVeggente())||"0",10)+pt;
  localStorage.setItem(chiaveVeggente(),String(tot)); return tot;
}

/* --- Navigazione e testi statici --- */
function schermo(id){ document.querySelectorAll(".schermo").forEach(function(s){s.classList.remove("attiva");}); document.getElementById(id).classList.add("attiva"); }
function applicaStatiche(){ document.querySelectorAll("[data-str]").forEach(function(e){ e.textContent=S(e.dataset.str); }); }

/* M5.3.2: in produzione il pannello DEBUG e il pulsante di azzeramento non
   devono esistere per l'utente. Restano solo con ?debug=1 o in locale. */
function _blindaDebug(){
  if(DEBUG_ATTIVO) return;
  const p=document.getElementById("p-debug");
  if(p) p.style.display="none";
  document.querySelectorAll("#s-risultato button[onclick*='azzeraOggi']").forEach(function(b){
    b.style.display="none";
  });
}

/* --- Home --- */
function disegnaHome(){
  const g=giocoSettimana();
  document.getElementById("sotto-home").textContent=S("home_sotto",{d:chiaveGiorno()});
  document.getElementById("badge-gioco").textContent=S("badge_settimana",{g:g.nome});
  document.getElementById("titolo-gioco").textContent=g.nome;
  document.getElementById("desc-gioco").textContent=g.descrizione;
  const s=leggiStreak();
  document.getElementById("barra-streak").textContent = s.conteggio>0
    ? S("streak_bar",{n:s.conteggio, parola:s.conteggio===1?S("giorno"):S("giorni"), extra:s.conteggio===6?S("extra_6"):""})
    : S("streak_zero");
  document.getElementById("btn-inizia").textContent=ST.finito?S("btn_rivedi"):S("btn_inizia");
  _assicuraBottoneAllenamento();          /* M5.2: compare solo a giornata chiusa */
}

/* M5.3 — il pulsante di allenamento esiste solo dopo la run ufficiale e
   dice quante run restano (max 3 al giorno, contatore in allenamento.js) */
function _allenamentiDisponibili(){
  if(window.CYS_ALLENAMENTO && typeof CYS_ALLENAMENTO.disponibili==="function"){
    try{ return CYS_ALLENAMENTO.disponibili(); }catch(e){}
  }
  return Infinity;                         /* senza modulo: comportamento M5.2 */
}
function _assicuraBottoneAllenamento(){
  let b=document.getElementById("btn-allenamento");
  if(!b){
    const rif=document.getElementById("btn-inizia");
    if(!rif) return null;
    b=document.createElement("button");
    b.id="btn-allenamento";
    b.className=rif.className;
    b.style.marginTop="8px";               /* M5.3.2: stacco dal pulsante sopra */
    b.onclick=avviaAllenamento;
    rif.parentNode.insertBefore(b, rif.nextSibling);
  }
  const n=_allenamentiDisponibili();
  if(n===Infinity){
    /* senza js/allenamento.js: pulsante semplice, come in M5.2 */
    b.textContent=S("btn_allenamento");
    b.disabled=false;
  }else if(n>0){
    b.textContent=S("btn_allenamento")+" ("+n+")";
    b.disabled=false;
  }else{
    b.textContent=S("btn_allenamento")+" — "+S("g_all_esaurito");
    b.disabled=true;
  }
  b.style.display=ST.finito?"":"none";
  return b;
}

/* --- Profezie --- */
function disegnaProfezie(){
  const box=document.getElementById("lista-amici"); box.innerHTML="";
  AMICI.forEach(function(f){
    const v=ST.profezie[f.id];
    const div=document.createElement("div"); div.className="amico";
    div.innerHTML=
      '<div class="avatar">'+f.emoji+'</div>'+
      '<div class="info"><div class="nome">'+f.nome+' <span class="nota">'+S(f.notaChiave)+'</span></div>'+
      '<div class="riga-scelta">'+
        '<button class="scelta'+(v==="si"?" sel-si":"")+'" data-f="'+f.id+'" data-v="si">'+S("pred_si")+'</button>'+
        '<button class="scelta'+(v==="no"?" sel-no":"")+'" data-f="'+f.id+'" data-v="no">'+S("pred_no")+'</button>'+
      '</div></div>';
    box.appendChild(div);
  });
  /* M5.2: a firma avvenuta le scelte non si toccano più */
  box.querySelectorAll(".scelta").forEach(function(b){
    if(ST.sigillato){ b.disabled=true; return; }
    b.onclick=function(){ ST.profezie[b.dataset.f]=b.dataset.v; salvaStato(); disegnaProfezie(); };
  });
  document.getElementById("btn-sigilla").disabled=ST.sigillato||!AMICI.every(function(f){return ST.profezie[f.id];});
}

/* --- Gioco: il motore monta il modulo della settimana --- */
function _montaGioco(fineCb){
  const g=giocoSettimana();
  document.getElementById("titolo-gioco-run").textContent=S("titolo_run",{g:g.nome,d:chiaveGiorno()});
  const sotto=document.getElementById("sotto-gioco");
  if(sotto) sotto.textContent=S("gioco_sotto");   /* M5.3.2: riga mai valorizzata */
  const corpo=document.getElementById("corpo-gioco");
  corpo.innerHTML="";                       /* via il gioco precedente, per pulizia */
  try{
    g.monta(corpo, seedGiorno(), fineCb);
  }catch(e){
    console.error("[motore] gioco "+g.id+" non montato:", e);
    corpo.innerHTML='<div class="stub">'+S("gioco_errore")+" "+e.message+'</div>';
  }
}
function disegnaGioco(){
  if(ST.finito){ schermo("s-risultato"); disegnaRisultato(); return; }  /* M5.2: chiusa, niente seconda run */
  _montaGioco(fineRun);
}

/* M5.3 — ALLENAMENTO: seed libero, max 3 al giorno, nessun effetto sullo stato.
   Il modulo js/allenamento.js apre un overlay a tutto schermo con il gioco,
   gestisce il contatore giornaliero e il fine() fittizio. Se il modulo non
   è caricato, si ricade sul vecchio allenamento (stesso seed del giorno). */
function avviaAllenamento(){
  if(!ST.finito) return;                    /* solo dopo la run ufficiale */
  const g=giocoSettimana();
  if(window.CYS_ALLENAMENTO && typeof CYS_ALLENAMENTO.apri==="function"){
    /* la callback di chiusura (opzionale) riallinea il contatore mostrato
       sul pulsante; se il modulo non la chiama, lo farà il prossimo disegno
       della home */
    try{
      CYS_ALLENAMENTO.apri(g, function(){ _assicuraBottoneAllenamento(); });
    }catch(e){
      console.warn("[motore] allenamento non avviato:", e);
    }
    return;
  }
  /* fallback M5.2: stessa partita (stesso seed), nessun effetto sullo stato */
  schermo("s-gioco");
  document.getElementById("titolo-gioco-run").textContent=S("titolo_allenamento",{g:g.nome});
  _montaGioco(fineAllenamento);
}
function fineAllenamento(){
  /* il gioco ha finito: si torna alla home, lo stato non è stato toccato */
  setTimeout(function(){ schermo("s-home"); disegnaHome(); }, 2200);
}

/* --- Fine run: calcolo verdetti, streak, veggente --- */
function fineRun(risultato){
  if(ST.finito) return;
  const g=giocoSettimana();
  ST.puntiGioco=risultato.punti; ST.dettaglio=risultato.dettaglio;
  let pro=0; ST.verdetti=[];
  AMICI.forEach(function(f){
    /* M5.3.5: l'amico gioca con l'accuratezza del gioco del giorno */
    const res=g.simulaAmico(seedGiorno(), _amicoPerGioco(f, g.id));
    const pred=ST.profezie[f.id];
    const ok=(pred==="si"&&res.risolto)||(pred==="no"&&!res.risolto);
    if(ok) pro+=PT_PROFEZIA;
    ST.verdetti.push({nome:f.nome, emoji:f.emoji, pred:pred, res:res, ok:ok});
  });
  ST.puntiProfezia=pro;
  ST.puntiTotali=risultato.punti+pro;
  ST.finito=true;
  ST.sigillato=true;                        /* M5.2: a giornata chiusa il sigillo è definitivo */
  ST.giorniStreak=aggiornaStreak();
  ST.veggente=aggiornaVeggente(pro);
  ST.condividi=creaCondividi();
  salvaStato();
  setTimeout(disegnaRisultato,650);
}

/* --- Risultato --- */
function disegnaRisultato(){
  const g=giocoSettimana();
  document.getElementById("data-risultato").textContent=S("data_risultato",{d:chiaveGiorno(),g:g.nome,det:ST.dettaglio});
  document.getElementById("pt-gioco").textContent=ST.puntiGioco;
  document.getElementById("pt-profezia").textContent=ST.puntiProfezia;

  /* Streak: celebra a ridosso del traguardo (Ovsiankina) */
  const n=ST.giorniStreak;
  document.getElementById("banner-streak").textContent =
    n===7 ? S("streak7") :
    n===6 ? S("streak6") :
    n===4 ? S("streak4") :
    S("streak_res",{n:n, parola:n===1?S("giorno"):S("giorni")});

  /* Filo settimanale sempre aperto (Zeigarnik) */
  document.getElementById("linea-settimana").textContent=S("veggente_linea",{p:ST.veggente});

  /* Teaser del nuovo gioco: solo la domenica UTC, ultimo giorno della settimana di gioco */
  const zt=document.getElementById("zona-teaser");
  if(oggi().getUTCDay()===0){ zt.style.display="block"; zt.textContent=giocoProssimoSettimana().teaser; }

  const v=document.getElementById("verdetti"); v.innerHTML="";
  ST.verdetti.forEach(function(x){
    const d=document.createElement("div"); d.className="verdetto";
    d.innerHTML=x.emoji+" <b>"+x.nome+"</b> — "+S("dicevi")+" «"+(x.pred==="si"?S("ce_fa"):S("sbaglia_lbl"))+"» → "+
      (x.ok?'<span class="ok">+30 ✓</span>':'<span class="ko">✗</span>')+
      ' <span class="muto">('+x.res.dettaglio+", "+x.res.punti+" pt)</span>";
    v.appendChild(d);
  });

  const righe=[{nome:"Tu", punti:ST.puntiTotali, tu:true}];
  ST.verdetti.forEach(function(x){ righe.push({nome:x.nome+" "+x.emoji, punti:x.res.punti, tu:false}); });
  righe.sort(function(a,b){return b.punti-a.punti;});
  const c=document.getElementById("classifica"); c.innerHTML="";
  righe.forEach(function(r,i){
    const d=document.createElement("div"); d.className="verdetto";
    d.innerHTML="<b>"+(i+1)+".</b> "+r.nome+(r.tu?" — <b style='color:var(--gold)'>"+r.punti+" pt</b>":" — "+r.punti+" pt");
    c.appendChild(d);
  });

  document.getElementById("griglia-share").textContent=ST.condividi;
  schermo("s-risultato");
  _blindaDebug();
}

function creaCondividi(){
  const linea=ST.verdetti.map(function(x){return x.emoji+(x.ok?"✅":"❌")+(x.res.risolto?"🟩":"🟥");}).join(" ");
  /* M5.3.2: nome del gioco su una riga a parte, cosi' la prima riga non trabocca */
  return "🔭 CallYourShot — "+chiaveGiorno()+"\n"+giocoSettimana().nome+"\n"+linea+"\n"+ST.puntiTotali+" pt · streak "+ST.giorniStreak;
}

/* --- Azioni --- */
function iniziaGiornata(){
  if(ST.finito){ disegnaRisultato(); return; }
  if(ST.sigillato){                          /* M5.2: sigillo = si va dritti in pista */
    schermo("s-gioco"); disegnaGioco(); return;
  }
  schermo("s-profezia"); disegnaProfezie();
}
function sigilla(){
  if(ST.finito){ disegnaRisultato(); return; }
  if(!ST.sigillato){ ST.sigillato=true; salvaStato(); }   /* M5.2: da qui le profezie sono chiuse */
  schermo("s-gioco"); disegnaGioco();
}
function copiaCondividi(){ navigator.clipboard.writeText(ST.condividi).then(function(){ alert(S("copiato_alert")); }); }

/* M5.3.3: dal responso si torna alla home senza ricaricare la pagina.
   disegnaHome() rimette "Rivedi il responso" e "Allenamento (n)" perche'
   ST.finito e' vero; lo scroll in cima evita di aprire la home a meta'. */
function tornaHome(){
  schermo("s-home");
  disegnaHome();
  window.scrollTo(0, 0);
}

function azzeraOggi(){
  if(!DEBUG_ATTIVO) return;                  /* M5.3.2: in produzione non azzera nulla */
  localStorage.removeItem(BASE+"stato_"+chiaveGiorno()); location.reload();
}

/* --- DEBUG: 3 tap sul titolo (solo se DEBUG_ATTIVO) --- */
let _dbgTap=0, _dbgT0=0;
function registraTapTitolo(){
  if(!DEBUG_ATTIVO) return;
  const ora=Date.now();
  _dbgTap=(ora-_dbgT0<1200)?_dbgTap+1:1; _dbgT0=ora;
  if(_dbgTap>=3){ _dbgTap=0; toggleDebug(); }
}
function toggleDebug(){
  if(!DEBUG_ATTIVO) return;
  const p=document.getElementById("p-debug");
  const apri=p.style.display==="none";
  p.style.display=apri?"block":"none";
  if(apri){
    document.getElementById("dbg-data").value=DBG.data||"";
    const sel=document.getElementById("dbg-gioco");
    sel.innerHTML='<option value="">— rotazione naturale —</option>';
    REGISTRO_GIOCHI.forEach(function(g,i){
      const o=document.createElement("option"); o.value=String(i); o.textContent=g.nome+(g.stub?" (stub)":"");
      sel.appendChild(o);
    });
    sel.value=(typeof DBG.gioco==="number")?String(DBG.gioco):"";
  }
}
function salvaDebug(){
  if(!DEBUG_ATTIVO) return;
  const d=document.getElementById("dbg-data").value;
  const g=document.getElementById("dbg-gioco").value;
  const nd={}; if(d) nd.data=d; if(g!=="") nd.gioco=parseInt(g,10);
  localStorage.setItem(BASE+"debug", JSON.stringify(nd));
  location.reload();
}
function azzeraDebug(){
  if(!DEBUG_ATTIVO) return;
  localStorage.removeItem(BASE+"debug"); location.reload();
}

/* --- Avvio --- */
console.info("[motore] M5.3.5 — debug "+(DEBUG_ATTIVO?"attivo":"spento")+" · effetti ridotti "+(window.EFFETTI_RIDOTTI?"sì":"no"));
document.getElementById("titolo-app").addEventListener("click", registraTapTitolo);
applicaStatiche();
_blindaDebug();
caricaStato(); disegnaHome();
if(ST.sigillato && !ST.finito){             /* M5.2: ricarica a metà partita -> si riprende il gioco */
  schermo("s-gioco"); disegnaGioco();
}else{
  schermo("s-home");
}
