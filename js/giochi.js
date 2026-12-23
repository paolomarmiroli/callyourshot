"use strict";
/* ============================================================
   CallYourShot — giochi.js (M5.4.3)
   ------------------------------------------------------------
   CONTRATTO DI GIOCO: ogni voce rispetta questa forma.
     id                 : interno, stabile per sempre
     nome/descrizione   : da dizionario S("chiave")
     monta(contenitore, seed, fine)
     simulaAmico(seed, amico) -> { risolto, punti, dettaglio, extra? }
   Giochi VERI: sequenza, analogia, hurdles, skystreak,
     brickbreaker, flyjet, poppedbubbles. Nessuno stub.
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

function _montaSceltaMultipla(contenitore, domandaHTML, valori, indiceGiusto, fine){
  const ordine=[0,1,2,3];
  let colpi=0, chiusa=false;
  const q=document.createElement("div"); q.className="seq"; q.innerHTML=domandaHTML;
  contenitore.innerHTML=""; contenitore.appendChild(q);
  const g=document.createElement("div"); g.className="opzioni";
  ordine.forEach(function(v){
    const b=document.createElement("button"); b.className="opzione";
    b.textContent=valori[v]; b.dataset.val=String(v);
    b.onclick=function(){
      if(chiusa||b.disabled)return;
      colpi++;
      if(v===indiceGiusto){
        chiusa=true; g.querySelectorAll(".opzione").forEach(function(x){x.disabled=true;});
        b.classList.add("corretta");
        fine({risolto:true, punti:[0,100,70,50][colpi], dettaglio:S("chiusa_colpo",{n:colpi})});
      }else{
        b.classList.add("sbagliata"); b.disabled=true;
        if(colpi>=3){
          chiusa=true;
          g.querySelectorAll(".opzione").forEach(function(x){x.disabled=true; if(x.dataset.val===String(indiceGiusto))x.classList.add("corretta");});
          fine({risolto:false, punti:0, dettaglio:S("colpi_vuoto")});
        }
      }
    };
    g.appendChild(b);
  });
  contenitore.appendChild(g);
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

/* ---------- Brick Breaker ---------- */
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
            palline_perse:completa?Math.floor(rnd()*2):2,
            vita_massima_mattone:3, powerup_presi:[],
            causa:completa?"":"palline esaurite" }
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

  { /* --- GIOCO DI TEST 1 --- */
    id:"sequenza",
    nome:S("g_seq_nome"), descrizione:S("g_seq_desc"), teaser:S("g_seq_teaser"),
    monta:function(contenitore, seed, fine){
      const rnd=_rng(seed);
      const base=2+Math.floor(rnd()*4), mult=2+Math.floor(rnd()*3), off=1+Math.floor(rnd()*5);
      const seq=[0,1,2,3].map(function(n){return base*Math.pow(mult,n)+off;});
      const giusto=base*Math.pow(mult,4)+off;
      const valori=[giusto, giusto+mult, giusto-mult, seq[3]+Math.max(base,mult)];
      const ordine=_mischia([0,1,2,3],rnd);
      _montaSceltaMultipla(contenitore, seq.join(" · ")+" · <b>?</b>", ordine.map(function(i){return valori[i];}), ordine.indexOf(0), fine);
    },
    simulaAmico:function(seed, amico){ return _simulaGenerica(seed, amico); }
  },

  { /* --- GIOCO DI TEST 2 --- */
    id:"analogia",
    nome:S("g_ana_nome"), descrizione:S("g_ana_desc"), teaser:S("g_ana_teaser"),
    monta:function(contenitore, seed, fine){
      const rnd=_rng(seed);
      const SET=[
        {a:"ORSO",b:"TANA",c:"UCCELLO",g:"NIDO",e:["ACQUA","ZAMPA"]},
        {a:"MEDICO",b:"OSPEDALE",c:"CUOCO",g:"CUCINA",e:["TERMOMETRO","AMBULANZA"]},
        {a:"NOTTE",b:"BUIO",c:"GIORNO",g:"LUCE",e:["LUNA","SONNO"]},
        {a:"CHIAVE",b:"PORTA",c:"PASSWORD",g:"ACCOUNT",e:["SERRATURA","DENTE"]}
      ];
      const p=SET[Math.floor(rnd()*SET.length)];
      const valori=[p.g, p.e[0], p.e[1], p.b];
      const ordine=_mischia([0,1,2,3],rnd);
      _montaSceltaMultipla(contenitore, p.a+" : "+p.b+"<br>:: "+p.c+" : <b>?</b>", ordine.map(function(i){return valori[i];}), ordine.indexOf(0), fine);
    },
    simulaAmico:function(seed, amico){ return _simulaGenerica(seed, amico); }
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
      attesa.textContent="Caricamento…";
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
      attesa.textContent="Caricamento…";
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
      attesa.textContent="Caricamento…";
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
