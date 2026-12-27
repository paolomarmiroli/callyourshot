/* ===================================================================
   js/effetti.js — CYS_FX v1.1 (M5.7)
   Effetti visivi condivisi per CallYourShot.
   Caricare dopo hud.js e prima di giochi.js.

   M5.7: il canvas di sovrapposizione #cys-fx-layer ha border-radius: 12px,
   come i canvas dei giochi: flash, onde e particelle non sporgono piu'
   dagli angoli arrotondati.

   API:
     CYS_FX.flash(alpha, ms)         velo bianco (alpha 0.04–0.15)
     CYS_FX.ripple(x, y, colore)     anello di tocco
     CYS_FX.pop(x, y, n, colore)     particelle radiali
     CYS_FX.shake(px)                tremore del canvas (max 3 px)
     CYS_FX.pulse(scala, ms)         micro-zoom del canvas
     CYS_FX.congela(ms) / CYS_FX.dt(dt)   hit-stop (opzionale, 1 riga nel loop)
     CYS_FX.calore(v)                vignetta calda 0..1 (combo heat)
     CYS_FX.fondale(w, h, tinte)     fondale in gradiente, in cache
     CYS_FX.bolla(ctx, x, y, r, hue) bolla iridescente con riflesso
     CYS_FX.azzera(seme)             reset RNG effetti
     CYS_FX.imposta('pieno'|'ridotto'|'spento')
     CYS_FX.livello() / CYS_FX.eRidotto()

   Intensità: legge prefers-reduced-motion al primo caricamento,
   poi un valore salvato in localStorage (chiave "cys_fx").
   =================================================================== */
(function () {
  'use strict';
  if (window.CYS_FX) return;

  var CHIAVE = 'cys_fx';
  var PRM = (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)')) || null;
  var livello = 'pieno';
  try {
    var salv = localStorage.getItem(CHIAVE);
    if (salv === 'pieno' || salv === 'ridotto' || salv === 'spento') livello = salv;
    else if (PRM && PRM.matches) livello = 'ridotto';
  } catch (e) {
    if (PRM && PRM.matches) livello = 'ridotto';
  }

  function eRidotto() { return livello !== 'pieno'; }
  function eSpento() { return livello === 'spento'; }

  /* ---------- RNG dedicato agli effetti (mai gen.rngMonete) ---------- */
  var seme = 0x30FFEE >>> 0;
  function rnd() {
    seme = (seme + 0x6D2B79F5) >>> 0;
    var t = Math.imul(seme ^ (seme >>> 15), 1 | seme);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function azzera(s) {
    seme = ((s | 0) >>> 0) || 0x30FFEE;
  }

  /* ---------- canvas di sovrapposizione ---------- */
  var over = null, ctx = null, bersaglio = null, baseTrasform = '', trasformato = false;
  var DPR = Math.min(2, window.devicePixelRatio || 1);

  function creaOver() {
    over = document.createElement('canvas');
    over.id = 'cys-fx-layer';
    over.setAttribute('aria-hidden', 'true');
    /* M5.7: bordo arrotondato come i canvas dei giochi */
    over.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;z-index:80;border-radius:12px;';
    document.body.appendChild(over);
    ctx = over.getContext('2d');
  }

  function trovaBersaglio() {
    if (bersaglio && bersaglio.isConnected) return bersaglio;
    var lista = document.querySelectorAll('canvas');
    var best = null, area = 0;
    for (var i = 0; i < lista.length; i++) {
      var c = lista[i];
      if (c === over) continue;
      var r = c.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && r.width * r.height > area) {
        area = r.width * r.height; best = c;
      }
    }
    if (best) { bersaglio = best; baseTrasform = best.style.transform || ''; }
    return bersaglio;
  }

  function scala() {
    var b = trovaBersaglio();
    if (!b || !b.width) return 1;
    return b.getBoundingClientRect().width / b.width;
  }

  /* ---------- stato ---------- */
  var flashA = 0, flashRate = 0;
  var anelli = [], parti = [];
  var scossa = 0, impulso = 0, impulsoT = 0, impulsoDur = 1;
  var caldo = 0, caldoTarget = 0;
  var congelato = 0;
  var raf = 0, ultimo = 0;

  function avvia() {
    if (raf) return;
    ultimo = 0;
    raf = requestAnimationFrame(gira);
  }

  function pulisci() {
    flashA = 0; flashRate = 0;
    anelli.length = 0; parti.length = 0;
    scossa = 0; impulsoT = 0;
    caldo = 0; caldoTarget = 0;
    if (over && ctx) ctx.clearRect(0, 0, over.width, over.height);
    if (bersaglio && trasformato) { bersaglio.style.transform = baseTrasform; trasformato = false; }
    raf = 0;
  }

  function gira(ts) {
    raf = 0;
    if (!ultimo) ultimo = ts;
    var dt = Math.min(64, ts - ultimo);
    ultimo = ts;

    if (congelato > 0) congelato = Math.max(0, congelato - dt);

    var b = trovaBersaglio();
    if (!b || eSpento()) { pulisci(); return; }

    var r = b.getBoundingClientRect();
    var W = Math.max(1, Math.round(r.width)), H = Math.max(1, Math.round(r.height));
    if (!over) creaOver();
    if (over.width !== Math.round(W * DPR) || over.height !== Math.round(H * DPR)) {
      over.width = Math.round(W * DPR);
      over.height = Math.round(H * DPR);
      over.style.width = W + 'px';
      over.style.height = H + 'px';
    }
    over.style.left = r.left + 'px';
    over.style.top = r.top + 'px';

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);

    /* vignetta calda (combo heat) */
    if (caldo > 0.01) {
      var vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.78);
      vg.addColorStop(0, 'rgba(255,140,60,0)');
      vg.addColorStop(1, 'rgba(255,90,40,' + (0.38 * caldo).toFixed(3) + ')');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
    }

    /* anelli */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = anelli.length - 1; i >= 0; i--) {
      var a = anelli[i];
      a.r += a.vr * dt;
      a.alfa -= 0.0022 * dt;
      if (a.alfa <= 0) { anelli.splice(i, 1); continue; }
      ctx.globalAlpha = Math.max(0, a.alfa);
      ctx.strokeStyle = a.c;
      ctx.lineWidth = a.larg;
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    /* particelle */
    ctx.save();
    for (var k = parti.length - 1; k >= 0; k--) {
      var p = parti[k];
      p.t += dt;
      if (p.t >= p.vita) { parti.splice(k, 1); continue; }
      var f = 1 - p.t / p.vita;
      p.x += p.vx * dt / 1000;
      p.y += p.vy * dt / 1000;
      p.vy += 420 * dt / 1000;
      p.vx *= Math.pow(0.4, dt / 1000);
      ctx.globalCompositeOperation = p.solido ? 'source-over' : 'lighter';
      ctx.globalAlpha = f;
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (0.4 + 0.6 * f), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    /* flash */
    if (flashA > 0.005) {
      ctx.fillStyle = 'rgba(255,255,255,' + flashA.toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
      flashA = Math.max(0, flashA - flashRate * dt);
    } else {
      flashA = 0;
    }

    /* calore verso il target */
    caldo += (caldoTarget - caldo) * Math.min(1, dt / 220);

    /* trasforma il canvas: shake + pulse */
    if (scossa > 0.05 || impulsoT > 0) {
      var tx = 0, ty = 0;
      if (scossa > 0.05 && !eRidotto()) {
        tx = (rnd() * 2 - 1) * scossa;
        ty = (rnd() * 2 - 1) * scossa;
      }
      var s = 1;
      if (impulsoT > 0 && !eRidotto()) {
        var q = impulsoT / impulsoDur;
        s = 1 + (impulso - 1) * q;
        impulsoT = Math.max(0, impulsoT - dt);
      }
      b.style.transform = (baseTrasform ? baseTrasform + ' ' : '') +
        'translate(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) + 'px) scale(' + s.toFixed(3) + ')';
      trasformato = true;
      scossa *= Math.exp(-dt / 90);
    } else if (trasformato) {
      b.style.transform = baseTrasform;
      trasformato = false;
    }

    var ancora = (flashA > 0.005) || anelli.length || parti.length ||
                 scossa > 0.05 || impulsoT > 0 || caldo > 0.01;
    if (ancora) raf = requestAnimationFrame(gira);
    else pulisci();
  }

  /* ---------- API ---------- */
  function flash(alpha, ms) {
    if (eSpento()) return;
    var a = Math.max(0, Math.min(0.15, +alpha || 0.08));
    if (eRidotto()) a = Math.min(a, 0.05);
    var d = Math.max(60, +ms || 180);
    flashA = Math.max(flashA, a);
    flashRate = combinedRate(a, d);
    avvia();
  }
  function combinedRate(a, d) { return a / d; }

  function ripple(x, y, colore) {
    if (eSpento()) return;
    var sc = scala();
    anelli.push({ x: (x || 0) * sc, y: (y || 0) * sc, r: 6, vr: eRidotto() ? 0.12 : 0.22, alfa: 0.55, c: colore || '#C4B5FF', larg: 2 });
    if (anelli.length > 6) anelli.shift();
    avvia();
  }

  function pop(x, y, n, colore) {
    if (eSpento()) return;
    var sc = scala();
    var max = eRidotto() ? 60 : 200;
    var q = Math.min((n | 0) || 8, eRidotto() ? 24 : 80, max - parti.length);
    for (var i = 0; i < q; i++) {
      var ang = rnd() * Math.PI * 2;
      var vel = 40 + rnd() * 160;
      parti.push({
        x: (x || 0) * sc, y: (y || 0) * sc,
        vx: Math.cos(ang) * vel, vy: Math.sin(ang) * vel - 40,
        vita: 450 + rnd() * 350, t: 0,
        r: (1 + rnd() * 2.5) * sc, c: colore || '#ffffff',
        solido: rnd() < 0.35
      });
    }
    avvia();
  }

  function shake(p) {
    if (eSpento() || eRidotto()) return;
    scossa = Math.min(3, Math.max(scossa, +p || 1.5));
    avvia();
  }

  function pulse(s, ms) {
    if (eSpento() || eRidotto()) return;
    impulso = Math.min(1.05, +s || 1.03);
    impulsoDur = Math.max(80, +ms || 200);
    impulsoT = impulsoDur;
    avvia();
  }

  function congela(ms) {
    if (eSpento() || eRidotto()) return;
    congelato = Math.max(congelato, +ms || 50);
  }
  function dt(hit) {
    return congelato > 0 ? 0 : hit;
  }

  function calore(v) {
    if (eSpento()) return;
    caldoTarget = Math.max(0, Math.min(1, +v || 0));
    avvia();
  }

  var cacheF = {};
  function fondale(w, h, tinte, verticale) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    if (!tinte || !tinte.length) tinte = ['#0B0B1F', '#2A1B5E'];
    var k = w + 'x' + h + '|' + (verticale === false ? 'o' : 'v') + '|' + tinte.join(',');
    if (cacheF[k]) return cacheF[k];
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var g = c.getContext('2d');
    var lg = (verticale === false) ? g.createLinearGradient(0, 0, w, 0) : g.createLinearGradient(0, 0, 0, h);
    for (var i = 0; i < tinte.length; i++) {
      lg.addColorStop(tinte.length === 1 ? 0 : i / (tinte.length - 1), tinte[i]);
    }
    g.fillStyle = lg;
    g.fillRect(0, 0, w, h);
    cacheF[k] = c;
    return c;
  }

  function bolla(g, x, y, r, hue, sat, lum) {
    hue = ((hue % 360) + 360) % 360;
    sat = (sat == null) ? 78 : sat;
    lum = (lum == null) ? 55 : lum;
    var rg = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r);
    rg.addColorStop(0, 'hsla(' + hue + ',' + Math.min(100, sat + 12) + '%,' + Math.min(96, lum + 32) + '%,0.95)');
    rg.addColorStop(0.55, 'hsla(' + hue + ',' + sat + '%,' + lum + '%,0.92)');
    rg.addColorStop(1, 'hsla(' + ((hue + 28) % 360) + ',' + sat + '%,' + Math.max(18, lum - 26) + '%,0.95)');
    g.fillStyle = rg;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();

    g.save();
    g.globalAlpha = 0.45;
    g.strokeStyle = '#ffffff';
    g.lineWidth = Math.max(1, r * 0.16);
    g.lineCap = 'round';
    g.beginPath(); g.arc(x, y, r - g.lineWidth * 0.6, Math.PI * 1.08, Math.PI * 1.55); g.stroke();
    g.restore();

    g.fillStyle = 'rgba(255,255,255,0.8)';
    g.beginPath(); g.arc(x - r * 0.38, y - r * 0.42, Math.max(1, r * 0.10), 0, Math.PI * 2); g.fill();
  }

  function imposta(v) {
    if (v !== 'pieno' && v !== 'ridotto' && v !== 'spento') return;
    livello = v;
    try { localStorage.setItem(CHIAVE, v); } catch (e) {}
    if (v === 'spento') pulisci();
  }

  var API = {
    flash: flash, ripple: ripple, pop: pop, shake: shake, pulse: pulse,
    congela: congela, dt: dt, calore: calore, fondale: fondale, bolla: bolla,
    azzera: azzera, imposta: imposta, livello: function () { return livello; },
    eRidotto: eRidotto, versione: '1.1'
  };
  window.CYS_FX = API;
  window.H2_FX = API;
})();
