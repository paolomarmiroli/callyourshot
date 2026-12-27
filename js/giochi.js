"use strict";
/* ============================================================
   CallYourShot — giochi.js (M5.6)
   ------------------------------------------------------------
   CONTRATTO DI GIOCO: ogni voce rispetta questa forma.
     id                 : interno, stabile per sempre
     nome/descrizione   : da dizionario S("chiave")
     monta(contenitore, seed, fine)
     simulaAmico(seed, amico) -> { risolto, punti, dettaglio, extra? }
   Giochi VERI: sequenza, blocchi, hurdles, skystreak,
     brickbreaker, flyjet, poppedbubbles. Nessuno stub.
   ------------------------------------------------------------
   M5.6: SIMULAZIONI SEQUENZA E INCASTRI ALLINEATE AGLI ALTRI GIOCHI.
   - Sequenza v2.0 e Incastri v1.0 erano gli unici due in cui
     "risolto" non seguiva l'accuratezza dell'amico: la Sequenza
     non poteva mai arrivare a 10/10 e Incastri non poteva mai
     superare 60. Ora entrambe estraggono risolto = rnd() < accuratezza,
     come Hurdles, Sky Streak, Brick Breaker, Fly Jet e Popped Bubbles
     (Anna 85%, Giulia 65%, Marco 45%).
   - Il resto (punti, dettaglio, extra) resta coerente con la regola
     vera del gioco: Sequenza 10 serie / 2 vite / 80+20; Incastri
     obiettivo 60 su 100 con 800 punti interni = 100.
   - _simulaBlocchi non legge piu' BL_infoGiorno(seed).celleMedie.
   ------------------------------------------------------------
   M5.5: INCASTRI SOSTITUISCE ANALOGIA + SEQUENZA v2.0.
   - Incastri (js/blocchi/blocchi.js): blocchi da incastrare su
     griglia 8x8, tre pezzi in riva, righe/colonne piene, 3 minuti,
     difficolta' media. Nuovo loader _caricaBlocchi() e nuova
     _simulaBlocchi().
   - Sequenza v2.0: 10 serie, tetto 3:00, VITE = 2 (un solo errore
     tollerato).
   - "analogia" e la sua cartella js/analogia/ sono fuori dal
     registro: il file si puo' eliminare.
   ------------------------------------------------------------
   M5.4.5: BRICK BREAKER — UNA SOLA VITA ANCHE NELLA SIMULAZIONE.
   - Il gioco ha una vita sola (VITE_INIZIALI: 1), ma la simulazione
     degli amici lavorava ancora su 2 palline: "palline_perse" ora e'
     0 se il muro e' completato, 1 se la pallina e' persa, e la causa
     e' "pallina persa" invece di "palline esaurite".
   - Il punteggio non cambia: la formula usa rotti, duri, capsule,
     completamento e tempo, non le palline.
   - _simulaBrickBreaker legge sempre il muro vero del giorno
     (BB_infoMuro(seed)) quando l'hook c'e'.
   ------------------------------------------------------------
   M5.4.4: SEQUENZA e ANALOGIA DIVENTANO GIOCHI VERI.
   - Sequenza (js/sequenza/sequenza.js): generatore dal seed, 9 famiglie
     di regole, 6 domande, 3 vite. Espone SQ_infoGiorno(seed) ->
     { nDomande, livelli, famiglie }.
   - Analogia (js/analogia/analogia.js): banca strutturata per relazione,
     6 domande, 3 vite. Espone AN_infoGiorno(seed) ->
     { nDomande, livelli, relazioni }. (Rimosso in M5.5.)
   - _simulaSequenza / _simulaAnalogia usano quei dati veri del giorno
     (come gia' per Brick Breaker, Fly Jet, Popped Bubbles) e ripiegano
     su una stima se l'hook non c'e'.
   ------------------------------------------------------------
   M5.4.3: SKY STREAK v2.0 — CANVAS 2D, NIENTE PHASER.
   - _caricaSkyStreak non carica piu' js/skystreak/phaser.min.js
     (il file si puo' eliminare dal progetto).
   - monta di Sky Streak: passa il contenitore al gioco
     (avviaSkyStreak(seed, fine, contenitore)) e lascia che sia
     il gioco a dimensionare il canvas (height:"auto").
   - _simulaSkyStreak: chiavi tattica allineate al gioco
     (giriStretti, fuocoPesante, ventaglio, perforante) e bonus
     con la stessa regola reale (10 sulla sfidante del giorno,
     5 sulle altre). La sfidante e' la quarta estrazione di
     rng(seed+777), come nel gioco.
   ------------------------------------------------------------
   M5.4.2: AUDIO GARANTITO DAI LOADER.
   Se window.H2_AUDIO (alias di CYS_AUDIO) non esiste quando si
   apre un gioco, il loader carica js/audio.js prima del gioco.
   Caricato una volta sola: il secondo gioco lo trova gia' in memoria.
   ------------------------------------------------------------
   M5.4.1: i loader non tentano piu' di caricare il vecchio
   js/hurdles/audio.js (rimosso: l'audio e' unico in js/audio.js).
   ------------------------------------------------------------
   M5.4: SIMULAZIONI SUI DATI VERI DEL CAMPO DEL GIORNO.
   brickbreaker, flyjet e poppedbubbles leggono i dati veri del
   campo del giorno esposti dai giochi stessi (stesso seed):
     window.BB_infoMuro(seed)     -> { rompibili, duriOro }
     window.FJ_infoPercorso(seed) -> { nOstacoli, nMonete }
     window.PB_infoCampo(seed)    -> { schema, nBolle }
   Se l'hook non c'e' la simulazione usa la stima di prima.
   ============================================================ */

function _rng(a){return function(){a|=0;a=a+0x6D2B79F5|0;var t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};}

/* Simulazione comune per i giochi a colpi */
function _simulaGenerica(seed, amico){
  const rnd=_rng(seed+amico.id.length*104729+amico.id.charCodeAt(0));
  const risolto=rnd()<amico.accuratezza;
  const colpo=risolto?(rnd()<0.6?1:(rnd()<0.5?2:3)):3;
  return { risolto:risolto, punti:risolto?[0,100,70,50][colpo]:0,
           dettaglio:risolto?S("chiusa_colpo",{n:colpo}):S("colpi_vuoto") };
}

function _mischia(arr, rnd){
  const a=arr.slice();
  for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1)); const t=a[i]; a[i]=a[j]; a[j]=t;}
  return a;
}

function _stubGiochi(id, chiNome, chiDesc, chiTeaser){
  return {
    id:id, nome:S(chiNome), descrizione:S(chiDesc),
    teaser:S(chiTeaser), stub:true,
    monta:function(contenitore, seed, fine){
      void seed;
      const box=document.createElement("div"); box.className="stub";
      box.textContent=S("stub_msg");
      contenitore.innerHTML=""; contenitore.appendChild(box);
      const b=document.createElement("button"); b.className="secondario"; b.style.marginTop="12px";
      b.textContent=S("stub_btn");
      b.onclick=function(){ b.disabled=true; fine({risolto:true, punti:60, dettaglio:S("stub_det")}); };
      contenitore.appendChild(b);
    },
    simulaAmico:function(seed, amico){ return _simulaGenerica(seed, amico); }
  };
}

/* ---------- caricamento di uno script (base dei loader on demand) ---------- */
function _caricaScript(src){
  return new Promise(function(resolve, reject){
    const s=document.createElement("script");
    s.src=src; s.onload=function(){resolve();}; s.onerror=function(){reject(new Error("impossibile caricare "+src));};
    document.head.appendChild(s);
  });
}

/* ---------- AUDIO GARANTITO (M5.4.2) ----------
   Se il modulo audio non e' in pagina (index.html senza <script src="js/audio.js">,
   o con il vecchio percorso js/hurdles/audio.js ora rimosso) lo carica qui,
   una volta sola, prima di montare il gioco. Senza questo i giochi restavano
   muti in silenzio, perche' tutte le chiamate audio sono protette da guardia. */
let _audioPromessa = null;
function _assicuraAudio(){
  if (window.CYS_AUDIO || window.H2_AUDIO) return Promise.resolve();
  if (!_audioPromessa) {
    _audioPromessa = _caricaScript("js/audio.js")
      .catch(function(e){
        _audioPromessa = null;                 /* riprova al prossimo gioco */
        console.warn("[audio] modulo audio non caricato: " + e.message);
      });
  }
  return _audioPromessa;
}

/* ---------- Caricamento di Sky Streak on demand (v2.0: canvas 2D) ----------
   Niente Phaser: un solo script. js/skystreak/phaser.min.js puo' essere
   rimosso dal progetto. */
let _stPromessa = null;
function _caricaSkyStreak(){
  if(!_stPromessa){
    _stPromessa = _assicuraAudio()
      .then(function(){ return _caricaScript("js/skystreak/skystreak.js"); })
      .catch(function(e){ _stPromessa=null; throw e; });
  }
  return _stPromessa;
}

/* ---------- Sky Streak: simulazione amici (v2.0, 4 tattiche) ---------- */
function _simulaSkyStreak(seed, amico){
  const rnd=_rng(seed+amico.id.length*104729+amico.id.charCodeAt(0)+31);
  const TATTICHE=["giriStretti","fuocoPesante","ventaglio","perforante"];
  const risolto=rnd()<amico.accuratezza;
  const tattica=TATTICHE[Math.floor(rnd()*TATTICHE.length)];
  /* sfidante del giorno: quarta estrazione di rng(seed+777), come nel gioco
     (grafico: palette, ampiezzaDrone, velocitaKamikaze -> poi la sfidante) */
  const rv=_rng(seed+777);
  rv(); rv(); rv();
  const sfidante=TATTICHE[Math.floor(rv()*TATTICHE.length)];
  let vite, ondata, dettaglio;
  if(risolto){
    ondata=40;
    vite=rnd()<0.5?3:2;
    dettaglio=S("g_st_sim_v",{v:vite});
  }else{
    ondata=5+Math.floor(rnd()*30);
    vite=0;
    dettaglio=S("g_st_sim_m",{n:ondata});
  }
  const daOndata=Math.round((ondata/40)*60);
  const daVite=vite*10;
  const bonus=risolto?(tattica===sfidante?10:5):0;
  return { risolto:risolto, punti:daOndata+daVite+bonus, dettaglio:dettaglio,
           extra:{ tattica:tattica, tatticaSfidante:sfidante, vite:vite, ondata:ondata } };
}

/* ---------- SEQUENZA DI NUMERI (v2.0: 10 serie, 3 minuti, 1 errore) ---------- */
let _sqPromessa=null;
function _caricaSequenza(){
  if(!_sqPromessa) _sqPromessa=_assicuraAudio().then(function(){ return _caricaScript("js/sequenza/sequenza.js"); })
    .catch(function(e){ _sqPromessa=null; throw e; });
  return _sqPromessa;
}
function _simulaSequenza(seed, amico){
  const rnd=_rng(seed+amico.id.length*104729+amico.id.charCodeAt(0)+131);
  let n=10;
  if(typeof window.SQ_infoGiorno==="function"){
    try { n = window.SQ_infoGiorno(seed).nDomande || 10; } catch(e) { n = 10; }
  }
  const acc=Math.max(0.05, Math.min(0.98, amico.accuratezza||0.6));

  /* M5.6: stesso modello degli altri cinque giochi: l'amico ce la fa
     con probabilita' pari alla sua accuratezza (Anna 85%, Giulia 65%,
     Marco 45%). Il dettaglio poi e' coerente con la regola vera:
     10 serie, 3 minuti, due vite = un errore tollerato. */
  const risolto = rnd() < acc;

  let corrette, errori, vite, tempo, causa;
  if(risolto){
    errori = rnd() < 0.45 ? 1 : 0;          /* un errore non chiude: si finisce */
    corrette = n;
    vite = 2 - errori;
    tempo = Math.round(50 + rnd()*70);      /* 50-120 s su un tetto di 180 */
    causa = "";
  }else if(rnd() < 0.35){                   /* tempo scaduto, qualche vita in mano */
    errori = 1;
    vite = 1;
    corrette = Math.max(0, Math.min(n-1, Math.round(n*(0.40 + 0.45*rnd()))));
    tempo = 180;
    causa = S("g_seq_causa_tempo");
  }else{                                    /* due errori: partita chiusa */
    errori = 2;
    vite = 0;
    corrette = Math.max(0, Math.min(n-1, Math.round(n*rnd()*0.7)));
    tempo = Math.round(30 + rnd()*100);
    causa = S("g_seq_causa_vite");
  }

  const punti = Math.max(0, Math.min(100, Math.round(corrette/n*80) + vite*10));

  return {
    risolto: risolto,
    punti: punti,
    dettaglio: risolto ? S("g_seq_det_v",{n:n,t:tempo})
                       : S("g_seq_det_m",{i:Math.min(corrette+1,n),n:n,c:corrette}),
    extra:{ corrette:corrette, domande:n, vite:vite, tempo_s:tempo,
            tentativi:corrette+errori, livello_max:3, causa:causa }
  };
}

/* ---------- INCASTRI (v1.0: blocchi da incastrare, 8x8, 3 minuti) ---------- */
let _blPromessa=null;
function _caricaBlocchi(){
  if(!_blPromessa) _blPromessa=_assicuraAudio().then(function(){ return _caricaScript("js/blocchi/blocchi.js"); })
    .catch(function(e){ _blPromessa=null; throw e; });
  return _blPromessa;
}
function _simulaBlocchi(seed, amico){
  const rnd=_rng(seed+amico.id.length*104729+amico.id.charCodeAt(0)+137);
  const acc=Math.max(0.05, Math.min(0.98, amico.accuratezza||0.6));

  /* M5.6: come gli altri giochi: "ce la fa" = obiettivo raggiunto,
     con probabilita' pari all'accuratezza dell'amico. */
  const risolto = rnd() < acc;

  let punti, punteggio, linee, pezzi, tempo, causa;
  if(risolto){
    punti = Math.round(60 + 40*rnd());      /* 60-100: obiettivo (60) raggiunto */
    punteggio = Math.round(punti/100*800);  /* stessa scala del gioco: 800 = 100 */
    linee = Math.max(1, Math.round(punteggio/45));
    pezzi = Math.max(8, Math.round(punteggio/14));
    tempo = 180;                            /* la partita arriva a fine timer */
    causa = "";
  }else{
    punti = Math.round(rnd()*50);           /* sotto la soglia di 60 */
    punteggio = Math.round(punti/100*800);
    linee = Math.round(punteggio/45);
    pezzi = Math.max(6, Math.round(punteggio/14));
    if(rnd() < 0.65){ tempo = 180; causa = S("g_blo_causa_tempo"); }
    else { tempo = Math.round(60 + rnd()*90); causa = S("g_blo_causa_blocco"); }
  }

  return {
    risolto: risolto,
    punti: Math.max(0, Math.min(100, punti)),
    dettaglio: S("g_blo_det",{l:linee,p:pezzi,s:punteggio}),
    extra:{ linee:linee, pezzi:pezzi,
            combo_max: risolto ? Math.max(2, 1 + Math.floor(rnd()*4)) : 1,
            punteggio: punteggio, tempo_s: tempo, causa: causa }
  };
}

/* ---------- Hurdles ---------- */
let _hPromessa=null;
function _caricaHurdles(){
  if(!_hPromessa) _hPromessa=_assicuraAudio().then(function(){ return _caricaScript("js/hurdles/hurdles.js"); });
  return _hPromessa;
}
function _simulaHurdles(seed, amico){
  const rnd=_rng(seed+amico.id.length*104729+amico.id.charCodeAt(0)+57);
  const vittoria=rnd()<amico.accuratezza;
  const distanza=vittoria?2600:Math.round(400+rnd()*1900);
  const nOst=Math.max(1, Math.round(distanza/44));
  const salti=vittoria?Math.round(30+rnd()*20):Math.round(4+distanza/110);
  const ostacoli=vittoria?nOst:Math.round(nOst*0.85);
  const monetine=Math.round(distanza/70*(0.3+0.5*rnd()));
  const punti=Math.min(50, Math.round(distanza/2600*50))
            + Math.min(30, ostacoli*2)
            + (vittoria?10:0)
            + Math.min(10, monetine);
  return { risolto:vittoria,
    punti:Math.max(0,Math.min(100,punti)),
    dettaglio: vittoria?("arrivato con "+salti+" salti"):("caduto al metro "+distanza),
    extra:{ distanza_m:distanza, salti:salti, ostacoli_superati:ostacoli,
            monetine:monetine, causa:vittoria?"":"ostacolo",
            tempo_s:Math.round(distanza/22*10)/10 } };
}

/* ---------- Brick Breaker (M5.4.5: UNA SOLA VITA anche qui) ---------- */
let _bbPromessa=null;
function _caricaBrickBreaker(){
  if(!_bbPromessa) _bbPromessa=_assicuraAudio().then(function(){ return _caricaScript("js/brickbreaker/brickbreaker.js"); });
  return _bbPromessa;
}
function _simulaBrickBreaker(seed, amico){
  const rnd=_rng(seed+amico.id.length*104729+amico.id.charCodeAt(0)+73);
  const acc=Math.max(0.05, Math.min(0.98, amico.accuratezza||0.6));
  let base, duriOro;
  if(typeof window.BB_infoMuro==="function"){
    const info=window.BB_infoMuro(seed);
    base=info.rompibili; duriOro=info.duriOro;
  }else{
    base=50+Math.floor(rnd()*40); duriOro=8+Math.floor(rnd()*10);
  }
  const completa=rnd()<acc;
  const frazione=completa?1:Math.max(0.15, acc*(0.45+0.45*rnd()));
  const rotti=Math.round(base*frazione);
  const capsule=Math.min(5, Math.floor((rotti/14)*(0.5+0.8*rnd())));
  const duriRotti=completa && rnd()<0.55 ? duriOro : Math.floor(duriOro*Math.min(1, frazione*0.5));
  const tempo=completa?Math.round(90+90*rnd()):Math.round(60+120*rnd());
  const punti=Math.min(60, Math.round(rotti/Math.max(1,base)*60))
            + (duriRotti>=duriOro?10:0)
            + Math.min(15, capsule*3)
            + (completa?10:0)
            + ((completa && tempo<=150)?5:0);
  return {
    risolto:completa,
    punti:Math.max(0,Math.min(100,punti)),
    dettaglio:completa?("muro completato in "+tempo+" s ("+capsule+" capsule)")
                      :(rotti+"/"+base+" mattoni"),
    extra:{ mattoni_rotti:rotti, mattoni_totali:base, duriOro:duriOro, duri_rotti:duriRotti,
            capsule:capsule, durata_s:tempo,
            palline_perse:completa?0:1,          /* M5.4.5: una vita sola */
            vite_iniziali:1,
            vita_massima_mattone:3, powerup_presi:[],
            causa:completa?"":"pallina persa" }
  };
}

/* ---------- Fly Jet ---------- */
let _fjPromessa=null;
function _caricaFlyJet(){
  if(!_fjPromessa) _fjPromessa=_assicuraAudio().then(function(){ return _caricaScript("js/flyjet/flyjet.js"); });
  return _fjPromessa;
}
function _simulaFlyJet(seed, amico){
  const rnd=_rng(seed+amico.id.length*104729+amico.id.charCodeAt(0)+89);
  const acc=Math.max(0.05, Math.min(0.98, amico.accuratezza||0.6));
  const TRAGUARDO=1500;
  let nOst, nMon;
  if(typeof window.FJ_infoPercorso==="function"){
    const info=window.FJ_infoPercorso(seed);
    nOst=info.nOstacoli; nMon=info.nMonete;
  }else{
    nOst=Math.max(1, Math.round(TRAGUARDO/26));
    nMon=Math.max(1, Math.round(TRAGUARDO/2.2));
  }
  const arriva=rnd()<acc;
  const frazione=arriva?1:Math.min(0.95, 0.2+acc*0.3+acc*0.6*rnd());
  const metri=Math.round(TRAGUARDO*frazione);
  const ostacoliSuperati=Math.round(nOst*frazione);
  const monete=Math.round(nMon*frazione*(0.35+0.45*rnd()));
  const vitePerse=arriva?(rnd()<0.5?0:1):Math.min(3,1+Math.floor(rnd()*3));
  const punti=Math.min(50, Math.round(Math.min(1, metri/TRAGUARDO)*50))
            + Math.min(20, Math.round(monete*0.5))
            + Math.min(15, Math.round(ostacoliSuperati/30*15))
            + (arriva?15:0);
  const tempo=Math.round(metri/17);
  return {
    risolto:arriva,
    punti:Math.max(0,Math.min(100,punti)),
    dettaglio:arriva?("traguardo "+TRAGUARDO+" m con "+monete+" monete")
                    :(metri+" m, "+monete+" monete, incidente"),
    extra:{ distanza_m:metri, monete:monete, ostacoli_superati:ostacoliSuperati,
            durata_s:tempo, vite_perse:vitePerse, causa:arriva?"":"incidente" }
  };
}

/* ---------- Popped Bubbles ---------- */
let _pbPromessa=null;
function _caricaPoppedBubbles(){
  if(!_pbPromessa) _pbPromessa=_assicuraAudio().then(function(){ return _caricaScript("js/poppedbubbles/poppedbubbles.js"); });
  return _pbPromessa;
}
function _simulaPoppedBubbles(seed, amico){
  const rnd=_rng(seed+amico.id.length*104729+amico.id.charCodeAt(0)+101);
  const acc=Math.max(0.05, Math.min(0.98, amico.accuratezza||0.6));
  let tot, schema;
  if(typeof window.PB_infoCampo==="function"){
    const info=window.PB_infoCampo(seed);
    tot=info.nBolle; schema=info.schema;
  }else{
    tot=50+Math.floor(rnd()*40); schema="?";
  }
  const pulito=rnd()<acc;
  const frazione=pulito?1:Math.max(0.2, acc*(0.4+0.45*rnd()));
  const eliminate=Math.round(tot*frazione);
  const scoppiate=Math.round(eliminate*0.75), cadute=eliminate-scoppiate;
  const gruppo=pulito?Math.floor(4+rnd()*5):Math.floor(3+rnd()*3);
  const tempo=Math.round(80+150*rnd());
  const colpi=Math.round(eliminate/(1.8+rnd()));
  const p1=Math.round(60*Math.min(1, eliminate/tot));
  const p2=gruppo>=7?15:gruppo>=5?10:gruppo>=4?5:0;
  const p3=pulito?20:0, p4=(pulito && tempo<=150)?5:0;
  return {
    risolto:pulito,
    punti:p1+p2+p3+p4,
    dettaglio:pulito?("campo pulito in "+tempo+" s ("+colpi+" colpi)")
                    :(eliminate+"/"+tot+" bolle, "+tempo+" s"),
    extra:{ schema:schema, bolle_scoppiate:scoppiate, bolle_totali:tot, bolle_cadute:cadute,
            colpi_sparati:colpi, gruppo_massimo:gruppo, durata_s:tempo,
            causa:pulito?"":"bolle in basso" }
  };
}

const REGISTRO_GIOCHI = [

  { /* --- SEQUENZA DI NUMERI (v2.0: 10 serie, 3 minuti, 1 errore) --- */
    id:"sequenza",
    nome:S("g_seq_nome"), descrizione:S("g_seq_desc"), teaser:S("g_seq_teaser"),
    monta:function(contenitore, seed, fine){
      contenitore.innerHTML="";
      contenitore.style.padding="0";
      contenitore.style.height="auto";
      const attesa=document.createElement("div"); attesa.className="stub";
      attesa.textContent=S("g_st_caricamento");
      contenitore.appendChild(attesa);
      _caricaSequenza().then(function(){
        if(typeof window.avviaSequenza==="function"){
          window.avviaSequenza(seed, fine, contenitore);
        }else{
          attesa.textContent="[Sequenza] avviaSequenza non trovata: verificare js/sequenza/sequenza.js";
        }
      }).catch(function(e){
        attesa.textContent="[Sequenza] errore di caricamento: "+e.message;
      });
    },
    simulaAmico:function(seed, amico){ return _simulaSequenza(seed, amico); }
  },

  { /* --- INCASTRI (v1.0: blocchi da incastrare, 8x8, 3 minuti) --- */
    id:"blocchi",
    nome:S("g_blo_nome"), descrizione:S("g_blo_desc"), teaser:S("g_blo_teaser"),
    monta:function(contenitore, seed, fine){
      contenitore.innerHTML="";
      contenitore.style.padding="0";
      contenitore.style.height="auto";
      const attesa=document.createElement("div"); attesa.className="stub";
      attesa.textContent=S("g_st_caricamento");
      contenitore.appendChild(attesa);
      _caricaBlocchi().then(function(){
        if(typeof window.avviaBlocchi==="function"){
          window.avviaBlocchi(seed, fine, contenitore);
        }else{
          attesa.textContent="[Incastri] avviaBlocchi non trovata: verificare js/blocchi/blocchi.js";
        }
      }).catch(function(e){
        attesa.textContent="[Incastri] errore di caricamento: "+e.message;
      });
    },
    simulaAmico:function(seed, amico){ return _simulaBlocchi(seed, amico); }
  },

  { /* --- HURDLES --- */
    id:"hurdles",
    nome:S("g_hurdles_nome"), descrizione:S("g_hurdles_desc"), teaser:S("g_hurdles_teaser"),
    monta:function(contenitore, seed, fine){
      const rapporto=320/480;
      const largh=contenitore.clientWidth||480;
      const alt=Math.round(Math.min(largh*rapporto, window.innerHeight*0.6));
      contenitore.style.height=alt+"px";
      contenitore.style.padding="0";
      _caricaHurdles().then(function(){
        if (typeof window.avviaHurdles === "function") {
          window.avviaHurdles(seed, fine, contenitore);
        } else {
          throw new Error("[Hurdles] avviaHurdles non trovato");
        }
      });
    },
    simulaAmico:function(seed, amico){ return _simulaHurdles(seed, amico); }
  },

  { /* --- FLY JET --- */
    id:"flyjet",
    nome:S("g_flyjet_nome"), descrizione:S("g_flyjet_desc"), teaser:S("g_flyjet_teaser"),
    monta:function(contenitore, seed, fine){
      contenitore.innerHTML="";
      contenitore.style.padding="0";
      const attesa=document.createElement("div"); attesa.className="stub";
      attesa.textContent=S("g_st_caricamento");
      contenitore.appendChild(attesa);
      _caricaFlyJet().then(function(){
        if(typeof window.avviaFlyJet==="function"){
          window.avviaFlyJet(seed, fine, contenitore);
        }else{
          attesa.textContent="[Fly Jet] avviaFlyJet non trovata: verificare js/flyjet/flyjet.js";
        }
      }).catch(function(e){
        attesa.textContent="[Fly Jet] errore di caricamento: "+e.message;
      });
    },
    simulaAmico:function(seed, amico){ return _simulaFlyJet(seed, amico); }
  },

  { /* --- POPPED BUBBLES --- */
    id:"poppedbubbles",
    nome:S("g_poppedbubbles_nome"), descrizione:S("g_poppedbubbles_desc"), teaser:S("g_poppedbubbles_teaser"),
    monta:function(contenitore, seed, fine){
      contenitore.innerHTML="";
      contenitore.style.padding="0";
      const attesa=document.createElement("div"); attesa.className="stub";
      attesa.textContent=S("g_st_caricamento");
      contenitore.appendChild(attesa);
      _caricaPoppedBubbles().then(function(){
        if(typeof window.avviaPoppedBubbles==="function"){
          window.avviaPoppedBubbles(seed, fine, contenitore);
        }else{
          attesa.textContent="[Popped Bubbles] avviaPoppedBubbles non trovata: verificare js/poppedbubbles/poppedbubbles.js";
        }
      }).catch(function(e){
        attesa.textContent="[Popped Bubbles] errore di caricamento: "+e.message;
      });
    },
    simulaAmico:function(seed, amico){ return _simulaPoppedBubbles(seed, amico); }
  },

  { /* --- BRICK BREAKER --- */
    id:"brickbreaker",
    nome:S("g_brickbreaker_nome"), descrizione:S("g_brickbreaker_desc"), teaser:S("g_brickbreaker_teaser"),
    monta:function(contenitore, seed, fine){
      contenitore.innerHTML="";
      contenitore.style.padding="0";
      const attesa=document.createElement("div"); attesa.className="stub";
      attesa.textContent=S("g_st_caricamento");
      contenitore.appendChild(attesa);
      _caricaBrickBreaker().then(function(){
        if(typeof window.avviaBrickBreaker==="function"){
          window.avviaBrickBreaker(seed, fine, contenitore);
        }else{
          attesa.textContent="[Brick Breaker] avviaBrickBreaker non trovata: verificare js/brickbreaker/brickbreaker.js";
        }
      }).catch(function(e){
        attesa.textContent="[Brick Breaker] errore di caricamento: "+e.message;
      });
    },
    simulaAmico:function(seed, amico){ return _simulaBrickBreaker(seed, amico); }
  },

  { /* --- SKY STREAK (v2.0: canvas 2D, niente Phaser) --- */
    id:"skystreak",
    nome:S("g_skystreak_nome"), descrizione:S("g_skystreak_desc"), teaser:S("g_skystreak_teaser"),
    monta:function(contenitore, seed, fine){
      contenitore.innerHTML="";
      contenitore.style.padding="0";
      contenitore.style.height="auto";
      const attesa=document.createElement("div"); attesa.className="stub";
      attesa.textContent=S("g_st_caricamento");
      contenitore.appendChild(attesa);
      _caricaSkyStreak().then(function(){
        if(typeof window.avviaSkyStreak==="function"){
          window.avviaSkyStreak(seed, fine, contenitore);
        }else{
          attesa.textContent="[Sky Streak] avviaSkyStreak non trovato: verificare js/skystreak/skystreak.js";
        }
      }).catch(function(e){
        attesa.textContent="[Sky Streak] errore di caricamento: "+e.message;
      });
    },
    simulaAmico:function(seed, amico){ return _simulaSkyStreak(seed, amico); }
  }

];
