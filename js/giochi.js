"use strict";
/* ============================================================
   CallYourShot — giochi.js (M5.1)
   ------------------------------------------------------------
   CONTRATTO DI GIOCO: ogni voce rispetta questa forma.
     id                 : interno, stabile per sempre (finisce nel backend)
     nome/descrizione   : da dizionario S("chiave") — niente testi qui
     monta(contenitore, seed, fine)
        contenitore : <div> dove il gioco disegna la propria UI
        seed        : numero intero del giorno (identico per tutti)
        fine(risultato) : chiamare UNA volta a fine run con
                          risultato = { risolto:bool, punti, dettaglio, extra? }
     simulaAmico(seed, amico) -> { risolto, punti, dettaglio, extra? }
        (fino a M3 i dati reali arriveranno dal server)
   Giochi VERI (7): sequenza e analogia (logica), hurdles (M2.1),
     skystreak (M1), brickbreaker (M3.1), flyjet (M4.1),
     poppedbubbles (M5.1).
   Stub rimanenti: nessuno. (_stubGiochi resta come utilita' per nuovi slot.)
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
        fine({risolto:true, punti:[0,100,70,50][colpi], dettaglio:S("chiusa_colpo",{n:colpo})});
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

/* ---------- Caricamento di Sky Streak su demanda ----------
   Phaser (3.80.1) e main.js vengono caricati UNA sola volta,
   in sequenza, solo la prima volta che la rotazione li richiede. */
let _stPromessa = null;
function _caricaScript(src){
  return new Promise(function(resolve, reject){
    const s=document.createElement("script");
    s.src=src; s.onload=function(){resolve();}; s.onerror=function(){reject(new Error("impossibile caricare "+src));};
    document.head.appendChild(s);
  });
}
function _caricaSkyStreak(){
  if(!_stPromessa){
    _stPromessa = _caricaScript("js/skystreak/phaser.min.js")
      .then(function(){ return _caricaScript("js/skystreak/main.js"); })
      .catch(function(e){ _stPromessa=null; throw e; });
  }
  return _stPromessa;
}

/* ---------- Sky Streak: simulazione amici ----------
   Basata sui dati del collaudo n.1: la maggior parte vince;
   preferenza schiacciante per Fuoco Pesante (che conserva piu'
   vite), Giri Stretti chiude con meno vite ma bonus tattica. */
function _simulaSkyStreak(seed, amico){
  const rnd=_rng(seed+amico.id.length*104729+amico.id.charCodeAt(0)+31);
  const risolto=rnd()<amico.accuratezza;
  const pesante=rnd()<0.85;                       // "tutti Fuoco Pesante"
  const tattica=pesante?"pesante":"stretti";
  let vite, ondata, dettaglio;
  if(risolto){
    ondata=40;
    vite=pesante?(rnd()<0.6?3:2):(rnd()<0.5?1:2);
    dettaglio=S("g_st_sim_v",{v:vite});
  }else{
    ondata=5+Math.floor(rnd()*30);
    vite=0;
    dettaglio=S("g_st_sim_m",{n:ondata});
  }
  /* Specchio della formula composita firmata (opzione B) */
  const daOndata=Math.round((ondata/40)*60);
  const daVite=vite*10;
  const bonus=risolto?(pesante?5:10):0;
  return { risolto:risolto, punti:daOndata+daVite+bonus, dettaglio:dettaglio,
           extra:{ tattica:tattica, vite:vite, ondata:ondata } };
}

/* ---------- Hurdles: caricamento e simulazione amici ---------- */
let _hPromessa=null;
function _caricaHurdles(){
  if(!_hPromessa) _hPromessa=_caricaScript("js/hurdles/hurdles.js");
  return _hPromessa;
}
function _simulaHurdles(seed, amico){
  const rnd=_rng(seed+amico.id.length*104729+amico.id.charCodeAt(0)+57);
  const vittoria=rnd()<amico.accuratezza;
  const distanza=vittoria?2000:Math.round(400+rnd()*1300);
  const salti=vittoria?Math.round(14+rnd()*8):Math.round(3+distanza/90);
  return { risolto:vittoria,
    punti: vittoria?100:Math.round((distanza/2000)*60+Math.min(salti*2,30)),
    dettaglio: vittoria?("arrivato con "+salti+" salti"):("caduto al metro "+distanza),
    extra:{ distanza_m:distanza, salti:salti, ostacoli_superati:Math.round(salti*0.9) } };
}

/* ---------- Brick Breaker: caricamento on demand ---------- */
let _bbPromessa=null;
function _caricaBrickBreaker(){
  if(!_bbPromessa){
    _bbPromessa=(window.H2_AUDIO?Promise.resolve():_caricaScript("js/hurdles/audio.js"))
      .catch(function(){ /* audio opzionale: senza audio il gioco gira lo stesso */ })
      .then(function(){ return _caricaScript("js/brickbreaker/brickbreaker.js"); });
  }
  return _bbPromessa;
}

/* ---------- Fly Jet: caricamento on demand ---------- */
let _fjPromessa=null;
function _caricaFlyJet(){
  if(!_fjPromessa){
    _fjPromessa=(window.H2_AUDIO?Promise.resolve():_caricaScript("js/hurdles/audio.js"))
      .catch(function(){ /* audio opzionale: senza audio il gioco gira lo stesso */ })
      .then(function(){ return _caricaScript("js/flyjet/flyjet.js"); });
  }
  return _fjPromessa;
}

/* ---------- Popped Bubbles: caricamento on demand ---------- */
let _pbPromessa=null;
function _caricaPoppedBubbles(){
  if(!_pbPromessa){
    _pbPromessa=(window.H2_AUDIO?Promise.resolve():_caricaScript("js/hurdles/audio.js"))
      .catch(function(){ /* audio opzionale: senza audio il gioco gira lo stesso */ })
      .then(function(){ return _caricaScript("js/poppedbubbles/poppedbubbles.js"); });
  }
  return _pbPromessa;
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

  { /* --- HURDLES: GREY-BOX (M2.1) --- */
    id:"hurdles",
    nome:S("g_hurdles_nome"), descrizione:S("g_hurdles_desc"), teaser:S("g_hurdles_teaser"),
    monta:function(contenitore, seed, fine){
      /* Cornice dimensionata (stessa cura di Sky Streak) */
      const rapporto=320/480;
      const largh=contenitore.clientWidth||480;
      const alt=Math.round(Math.min(largh*rapporto, window.innerHeight*0.6));
      contenitore.style.height=alt+"px";
      contenitore.style.padding="0";
      _caricaHurdles().then(() => {
      if (typeof window.avviaHurdles !== "function") {
      throw new Error("[Hurdles] avviaHurdles non trovato");
      }
      window.avviaHurdles(seed, fine, contenitore);
    });
    },
    simulaAmico:function(seed, amico){ return _simulaHurdles(seed, amico); }
  },

  { /* --- FLY JET: GIOCO VERO (M4.1) --- */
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
    simulaAmico:function(seed, amico){ return _simulaGenerica(seed, amico); }
  },

  { /* --- POPPED BUBBLES: GIOCO VERO (M5.1) --- */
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
    simulaAmico:function(seed, amico){ return _simulaGenerica(seed, amico); }
  },

  { /* --- BRICK BREAKER: GIOCO VERO (M3.1) --- */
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
    simulaAmico:function(seed, amico){ return _simulaGenerica(seed, amico); }
  },

  { /* --- SKY STREAK: GIOCO VERO (M1) --- */
    id:"skystreak",
    nome:S("g_skystreak_nome"), descrizione:S("g_skystreak_desc"), teaser:S("g_skystreak_teaser"),
    monta:function(contenitore, seed, fine){
      contenitore.innerHTML="";
      /* Cornice dimensionata: il canvas 480x854 deve stare dentro la
         carta E dentro lo schermo, altrimenti FIT trabocca. */
      var rapporto=854/480;
      var largh=contenitore.clientWidth;
      var alt=Math.round(Math.min(largh*rapporto, window.innerHeight*0.75));
      contenitore.style.height=alt+"px";
      contenitore.style.padding="0";
      const attesa=document.createElement("div"); attesa.className="stub";
      attesa.textContent=S("g_st_caricamento");
      contenitore.appendChild(attesa);
      _caricaSkyStreak().then(function(){
        if(typeof window.avviaSkyStreak==="function"){
          window.avviaSkyStreak(seed, fine);
        }else{
          attesa.textContent="[Sky Streak] avviaSkyStreak non trovato: verificare js/skystreak/main.js";
        }
      }).catch(function(e){
        attesa.textContent="[Sky Streak] errore di caricamento: "+e.message;
      });
    },
    simulaAmico:function(seed, amico){ return _simulaSkyStreak(seed, amico); }
  }

];

