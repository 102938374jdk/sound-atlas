// 聲音圖鑑：合成引擎。純 JavaScript、不依賴 Web Audio，瀏覽器 Worker 與 Node 都能跑。
// SoundEngine(catalog).render(index, onProgress) -> {L, R, sections}
function SoundEngine(catalog) {
  const SR = 44100, TAU = Math.PI * 2;
  const rng = seed => { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const arr = v => Array.isArray(v) ? v : [v];
  // 等距折點、指數內插
  const curve = (p, x) => { if (p.length === 1) return p[0]; const y = Math.min(.999999, Math.max(0, x)) * (p.length - 1), i = y | 0; return p[i] * Math.pow(p[i + 1] / p[i], y - i); };

  // 狀態變數濾波器
  function svf(buf, mode, freqs, q) {
    const f = arr(freqs), n = buf.length, k = 1 / (q || .7); let a = 0, b = 0, g = 0, a1 = 0, a2 = 0, a3 = 0;
    for (let i = 0; i < n; i++) {
      if ((i & 31) === 0 && (i === 0 || f.length > 1)) { g = Math.tan(Math.PI * Math.min(.45, Math.max(10, curve(f, i / n)) / SR)); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; }
      const v3 = buf[i] - b, v1 = a1 * a + a2 * v3, v2 = b + a2 * a + a3 * v3; a = 2 * v1 - a; b = 2 * v2 - b;
      buf[i] = mode === 0 ? v2 : mode === 1 ? buf[i] - k * v1 - v2 : v1 * k;
    }
    return buf;
  }
  const blep = (t, dt) => t < dt ? (t /= dt, t + t - t * t - 1) : t > 1 - dt ? (t = (t - 1) / dt, t * t + t + t + 1) : 0;
  // [倍率, 音量, 衰減倍數]
  const MODES = {
    bell: [[.5, .5, 1], [1, 1, .8], [1.19, .6, .65], [1.5, .4, .5], [2, .7, .45], [2.51, .3, .3], [3.01, .25, .25], [4.1, .15, .18]],
    glass: [[1, 1, 1], [2.32, .6, .7], [4.25, .4, .45], [6.63, .25, .3], [9.38, .12, .2]],
    metal: [[1, 1, 1], [1.48, .8, .9], [2.09, .7, .8], [2.56, .6, .7], [3.39, .5, .6], [4.08, .45, .5], [5.27, .3, .4], [6.8, .2, .3]],
    wood: [[1, 1, 1], [2.57, .4, .5], [4.95, .2, .3], [7.1, .08, .2]],
    bar: [[1, 1, 1], [3.93, .3, .35], [9.2, .08, .15]],
    skin: [[1, 1, 1], [1.59, .6, .7], [2.14, .45, .55], [2.3, .3, .5], [2.65, .25, .4], [2.92, .2, .35]],
    gong: [[1, 1, 1], [1.26, .7, 1.05], [1.51, .8, .9], [1.93, .7, .8], [2.33, .6, .75], [2.87, .55, .6], [3.42, .4, .5], [4.21, .35, .4], [5.4, .25, .3]]
  };
  const VOWEL = { a: [800, 1200, 2600], e: [480, 1900, 2600], i: [300, 2300, 3000], o: [480, 850, 2500], u: [330, 750, 2300], m: [250, 1000, 2100] };

  // 產生單一聲層（單聲道）
  function voice(s, rnd, fMul) {
    const n = Math.max(32, s.d * SR | 0), o = new Float32Array(n), w = s.w || 's', f = arr(s.f || 440).map(x => x * (fMul || 1));
    if (w === 'n' || w === 'p' || w === 'b') {
      let b0 = 0, b1 = 0, b2 = 0, br = 0;
      for (let i = 0; i < n; i++) { const x = rnd() * 2 - 1; if (w === 'n') o[i] = x; else if (w === 'p') { b0 = .99765 * b0 + x * .099046; b1 = .963 * b1 + x * .2965164; b2 = .57 * b2 + x * 1.0526913; o[i] = (b0 + b1 + b2 + x * .1848) * .28; } else { br = (br + .02 * x) / 1.02; o[i] = br * 3.5; } }
    } else if (w === 'm') {
      const T = s.d / 5.5;
      for (const [r, a, dc] of MODES[s.md || 'bell']) { const fr = f[0] * r; if (fr > 17000) continue; const c = 2 * Math.cos(TAU * fr / SR), e = Math.exp(-1 / (T * dc * SR)); let y1 = 0, y2 = -Math.sin(TAU * fr / SR), g = a * .3; for (let i = 0; i < n; i++) { const y = c * y1 - y2; y2 = y1; y1 = y; o[i] += y1 * g; g *= e; } }
    } else if (w === 'k') {
      pluck(o, f[0], s.br == null ? .5 : s.br, s.dm || .996, rnd);
    } else {
      let ph = 0, mp = 0, jv = 0, jt = 0, fr = f[0], inc = 0; const vb = s.vib, fm = s.fm, j = s.jit;
      for (let i = 0; i < n; i++) {
        if ((i & 15) === 0) { const t = i / SR; fr = curve(f, i / n); if (vb) fr *= Math.pow(2, vb[1] * Math.sin(TAU * vb[0] * t) / 12); if (j) { if (t >= jt) { jt = t + 1 / j[0]; s._j = (rnd() * 2 - 1) * j[1]; } jv += (s._j - jv) * .12; fr *= Math.pow(2, jv / 12); } inc = Math.min(.45, fr / SR); }
        ph += inc; if (ph >= 1) ph -= 1; let x;
        if (w === 's') x = Math.sin(TAU * ph);
        else if (w === 't') x = 1 - 4 * Math.abs(ph - .5);
        else if (w === 'w') x = 2 * ph - 1 - blep(ph, inc);
        else if (w === 'q') { const pw = s.pw || .5; let p2 = ph + 1 - pw; if (p2 >= 1) p2 -= 1; x = (ph < pw ? 1 : -1) + blep(ph, inc) - blep(p2, inc) - (2 * pw - 1); x *= .7; }
        else { mp += inc * fm[0]; if (mp >= 1) mp -= mp | 0; x = Math.sin(TAU * ph + fm[1] * Math.exp(-(fm[2] || 0) * i / n) * Math.sin(TAU * mp)); }
        o[i] = x;
      }
    }
    if (s.vo) { const v = [...s.vo].map(c => VOWEL[c]), src = o.slice(); o.fill(0); [1, .6, .3].forEach((g, k) => { const b = svf(src.slice(), 2, v.map(x => x[k] * (s.vs || 1)), 6 + k * 2); for (let i = 0; i < n; i++) o[i] += b[i] * g * 1.8; }); }
    if (s.dr) for (let i = 0; i < n; i++) o[i] = Math.tanh(o[i] * s.dr);
    if (s.lp) svf(o, 0, s.lp, s.q); if (s.hp) svf(o, 1, s.hp, s.bp ? .7 : s.q); if (s.bp) svf(o, 2, s.bp, s.q || 2);
    const a = Math.max(8, (s.a == null ? .003 : s.a) * SR), k = s.k == null ? (w === 'm' || w === 'k' ? 0 : 5) : s.k, r = Math.max(60, n * (s.r || (k ? .08 : .12)));
    const lf = s.lfo; let lv = 0, l0 = rnd(), l1 = rnd(), lp = 0;
    let g = 1;
    for (let i = 0; i < n; i++) {
      if ((i & 15) === 0) {
        g = 1;
        if (s.am) { const y = (s.am[0] * i / SR) % 1; g *= s.am[2] ? (y < .5 ? 1 : 1 - s.am[1]) : 1 - s.am[1] * (.5 + .5 * Math.cos(TAU * y)); }
        if (lf) { lp += 16 / SR / lf[0]; if (lp >= 1) { lp -= 1; l0 = l1; l1 = rnd(); } lv = l0 + (l1 - l0) * (.5 - .5 * Math.cos(Math.PI * lp)); g *= 1 - lf[1] * lv; }
      }
      const e = (i < a ? i / a : k ? Math.exp(-k * (i - a) / (n - a)) : 1) * (i > n - r ? (n - i) / r : 1);
      o[i] *= e * g;
    }
    return o;
  }
  // Karplus-Strong 撥弦
  function pluck(o, f, br, dm, rnd) {
    const P = SR / f, s = .5 * (1 - br * .55), D = P - s, N = Math.max(2, Math.floor(D)), fr = D - N, B = new Float32Array(N + 2); let lp = 0, mean = 0;
    for (let i = 0; i < N + 2; i++) { lp += (rnd() * 2 - 1 - lp) * (.2 + .8 * br); B[i] = lp; mean += lp; }
    mean /= N + 2; const pk = Math.max(1, N * .18 | 0), C = B.map((x, i) => x - mean - .8 * (B[(i + N + 2 - pk) % (N + 2)] - mean));
    const M = N + 2, at = new Float32Array(M); at.set(C); let w = 0, prev = 0, g = Math.pow(dm, Math.max(.35, P / 200));
    for (let i = 0; i < o.length; i++) { const i0 = (w - N + M * 2) % M, i1 = (w - N - 1 + M * 2) % M, x = at[i0] * (1 - fr) + at[i1] * fr, y = ((1 - s) * x + s * prev) * g; prev = x; o[i] = y * .9; at[w] = y; w = (w + 1) % M; }
  }
  function paste(L, R, b, t, g, pan, rate) {
    const s = Math.round(t * SR), gl = g * Math.cos((pan + 1) * Math.PI / 4), gr = g * Math.sin((pan + 1) * Math.PI / 4);
    if (!rate || rate === 1) { const e = Math.min(b.length, L.length - s); for (let i = Math.max(0, -s); i < e; i++) { L[s + i] += b[i] * gl; R[s + i] += b[i] * gr; } }
    else { const e = Math.min(b.length / rate - 1 | 0, L.length - s); for (let i = Math.max(0, -s); i < e; i++) { const p = i * rate, j = p | 0, x = b[j] + (b[j + 1] - b[j] || 0) * (p - j); L[s + i] += x * gl; R[s + i] += x * gr; } }
  }
  function layers(L, R, ls, seed) {
    const rnd = rng(seed);
    for (const s of ls) {
      const t = s.t || 0, g = s.g == null ? .5 : s.g, pn = s.pn || 0;
      if (s.sub) { // 把另一個音效散佈在時間軸上
        const it = catalog.find(c => c.n === s.sub), vs = []; for (let v = 0; v < 3; v++) { const d = lengthOf(it.l), a = new Float32Array(d * SR | 0), b = new Float32Array(a.length); layers(a, b, it.l, seed + v * 77); let p = 0; for (let i = 0; i < a.length; i++) { a[i] = (a[i] + b[i]) * .5; p = Math.max(p, Math.abs(a[i])); } for (let i = 0; i < a.length; i++) a[i] /= p || 1; if (s.lp) svf(a, 0, s.lp); vs.push(a); }
        const [c, sp, pj, gj] = s.n; for (let i = 0; i < c; i++) paste(L, R, vs[i % 3], t + sp * (i + rnd() * .9) / c, g * (1 - (gj || 0) * rnd()), (rnd() * 2 - 1) * (s.wd == null ? .8 : s.wd), Math.pow(2, (rnd() * 2 - 1) * (pj || 0) / 12)); continue;
      }
      if (s.i) { s.ns.forEach((m, i) => { if (m) paste(L, R, note(s.i, m, s.d), t + i * (s.gap || 0), g * 1.6 * (s.cr ? .5 + .5 * i / s.ns.length : 1), pn + (s.wd || 0) * (i / s.ns.length - .5)); }); continue; }
      if (s.st) { const a = voice(s, rnd), b = voice(s, rnd); paste(L, R, a, t, g, -.8); paste(L, R, b, t, g, .8); continue; }
      if (s.n) { const [c, sp, pj, gj] = s.n; for (let i = 0; i < c; i++) paste(L, R, voice(s, rnd, Math.pow(2, (rnd() * 2 - 1) * (pj || 0) / 12)), t + sp * Math.pow(rnd(), s.nc || 1), g * (1 - (gj || 0) * rnd()), (rnd() * 2 - 1) * (s.wd == null ? .7 : s.wd)); continue; }
      if (s.seq) { const [c, gp, st, ac] = s.seq; let tt = t; for (let i = 0; i < c; i++) { paste(L, R, voice(s, rnd, Math.pow(2, i * (st || 0) / 12)), tt, g * Math.pow(s.dec || 1, i), pn); tt += gp * Math.pow(ac || 1, i); } continue; }
      paste(L, R, voice(s, rnd), t, g, pn);
    }
  }
  const lengthOf = ls => Math.max(...ls.map(s => {
    if (s.sub) return (s.t || 0) + s.n[1] + 1; let e = (s.t || 0) + (s.i ? s.d + 1.2 + (s.gap || 0) * (s.ns.length - 1) : s.d);
    if (s.n) e += s.n[1]; if (s.seq) { let gp = s.seq[1]; for (let i = 1; i < s.seq[0]; i++) { e += gp; gp *= s.seq[3] || 1; } } return e; }));

  // 8 線回授延遲殘響
  // 以半取樣率運算（殘響本來就偏暗），輸出再線性內插回來
  function reverb(S, L, R, amt, size, damp) {
    const D = [779, 811, 743, 709, 641, 677, 593, 557].map(x => x * (.8 + size * 1.4) | 0), O = []; let tot = 0; for (const d of D) { O.push(tot); tot += d; }
    const B = new Float32Array(tot), P = Int32Array.from(O), E = Int32Array.from(O, (o, k) => o + D[k]), Z = new Float32Array(8), I0 = Int32Array.from(O);
    const fb = .74 + .2 * Math.min(1, size), dp = 1 - Math.min(.9, (damp == null ? .35 : damp) * .6), pre = new Float32Array(441); let pp = 0, hp = 0, pl = 0, pr = 0;
    for (let i = 0; i + 1 < S.length; i += 2) {
      const x0 = pre[pp]; pre[pp] = (S[i] + S[i + 1]) * .5; if (++pp === 441) pp = 0; hp += (x0 - hp) * .05; const x = (x0 - hp) * .35; let sum = 0;
      for (let k = 0; k < 8; k++) { const z = Z[k] + (B[P[k]] - Z[k]) * dp; Z[k] = z; sum += z; }
      sum *= .25;
      for (let k = 0; k < 8; k++) { B[P[k]] = x + (Z[k] - sum) * fb + 1e-20; if (++P[k] === E[k]) P[k] = I0[k]; }
      const l = (Z[0] - Z[2] + Z[4] - Z[6]) * amt, r = (Z[1] - Z[3] + Z[5] - Z[7]) * amt;
      L[i] += (pl + l) * .5; R[i] += (pr + r) * .5; L[i + 1] += l; R[i + 1] += r; pl = l; pr = r;
    }
  }

  // ---- 樂器 ----
  // ad 加法合成：p 泛音、dec 衰減秒數（0 為持續）；su 減法：w 波形、u 疊音、dt 失諧音分、c 截止倍率；ks 撥弦；fm 調頻
  const I = {
    grand: { gr: [.34, .04], dec: 3.4, a: .005, r: .4 }, softp: { gr: [.6, .04], dec: 3.4, a: .011, r: .5 },
    piano: { gr: [.36, .04], dec: 3.2, a: .005, r: .3 }, felt: { gr: [.62, .04], dec: 3.2, a: .011, r: .4 }, epiano: { gr: [.7, .02], dec: 3, a: .01, r: .3 }, dx: { fm: [2, 1.8, 3, 7, .1], dec: 2.2, r: .15 },
    organ: { ad: [1, .8, .6, .5, 0, .35, 0, .25], a: .01, r: .06, vib: [6, .08] }, pipe: { ad: [1, .7, .5, .55, .2, .3, .1, .35], a: .05, r: .25, dt: 4 }, accord: { su: 'q', pw: .3, u: 2, dt: 14, c: 6, a: .04, r: .08 }, harmonica: { su: 'q', pw: .25, u: 2, dt: 8, c: 5, a: .04, r: .08, vib: [5.5, .2] },
    strings: { su: 'w', u: 4, dt: 16, c: 5, a: .14, r: .35, vib: [5, .1] }, stac: { su: 'w', u: 3, dt: 12, c: 6, a: .012, dec: .28, r: .1 }, pizz: { gr: [0.9,0,0.3], dec: 2, a: .012, r: 0.35 }, cello: { su: 'w', u: 2, dt: 6, c: 5, a: .07, r: .2, vib: [5.2, .22] }, violin: { su: 'w', u: 1, c: 6, a: .06, r: .15, vib: [5.8, .3] },
    pad: { su: 'w', u: 4, dt: 18, c: 2.6, a: .5, r: .9 }, warm: { su: 't', u: 3, dt: 10, c: 4, a: .35, r: .8 }, dark: { su: 'w', u: 3, dt: 22, c: 1.8, a: .7, r: 1 }, choir: { su: 'w', u: 4, dt: 20, vo: 'a', a: .22, r: .5, vib: [5, .15] }, ooh: { su: 'w', u: 3, dt: 14, vo: 'u', a: .2, r: .5, vib: [5, .15] },
    brass: { su: 'w', u: 2, dt: 8, c: 2, ce: 5, cd: .25, a: .03, r: .1 }, horn: { su: 'w', u: 3, dt: 8, c: 2.6, a: .08, r: .25 }, trumpet: { su: 'w', u: 1, c: 3, ce: 5, cd: .12, a: .025, r: .08, vib: [5.5, .15] }, mute: { su: 'q', pw: .2, u: 1, c: 6, a: .025, r: .08, vib: [5.5, .2] }, tuba: { su: 'w', u: 1, c: 3, a: .03, r: .1 }, bassoon: { su: 'q', pw: .3, u: 1, c: 4.5, a: .025, r: .07, vib: [5, .12] }, kazoo: { su: 'w', u: 1, vo: 'e', mixv: .3, c: 5, a: .02, r: .06, vib: [6, .25], gl: [-1, .05] }, sax: { su: 'w', u: 1, c: 4, ce: 2, cd: .1, a: .035, r: .1, vib: [5, .25], br: .03 }, clarinet: { ad: [1, .02, .5, .02, .25, .02, .12], a: .035, r: .08, br: .012, vib: [4.5, .06] },
    flute: { ad: [1, .28, .1, .03], a: .06, r: .12, vib: [5, .18], br: .06 }, dizi: { ad: [1, .5, .35, .2, .1], a: .035, r: .1, vib: [5.5, .25], br: .07, gl: [-1, .05] }, shaku: { ad: [1, .15, .12, .03], a: .1, r: .25, vib: [4.5, .4], br: .14, gl: [-1.2, .12] }, whistle: { ad: [1, .12, .05], a: .03, r: .1, vib: [5.5, .2], br: .03, gl: [1, .03] }, ocarina: { ad: [1, .06, .05], a: .04, r: .12, vib: [5, .15], br: .03 }, pan: { ad: [1, .1, .2, .03], a: .04, r: .18, br: .12, vib: [4.5, .1] },
    erhu: { su: 'w', u: 1, vo: 'e', mixv: .5, c: 6, a: .07, r: .15, vib: [5.8, .45], gl: [-1.5, .07] }, oboe: { su: 'q', pw: .18, u: 1, c: 7, a: .04, r: .1, vib: [5, .2] }, bagpipe: { su: 'q', pw: .22, u: 2, dt: 5, c: 8, a: .015, r: .03 },
    guitar: { gr: [0.55,0,0.6], dec: 2, a: .012, r: 0.35 }, nylon: { gr: [0.7,0,0.5], dec: 2, a: .012, r: 0.35 }, mutegt: { gr: [0.8,0,0.25], dec: 2, a: .012, r: 0.35 }, clean: { gr: [0.7,0,0.7], dec: 2, a: .012, r: 0.35 }, banjo: { gr: [0.6,0,0.3], dec: 2, a: .012, r: 0.35 }, uke: { gr: [0.7,0,0.35], dec: 2, a: .012, r: 0.35 }, mando: { gr: [0.6,0,0.4], dec: 2, a: .012, r: 0.35 }, harp: { gr: [0.75,0,0.9], dec: 3, a: .012, r: 0.9 }, guzheng: { gr: [0.5,0,0.75], dec: 3, a: .012, r: 0.9, gl: [0.3, .05], vib: [5, .12] }, pipa: { gr: [0.55,0,0.4], dec: 2, a: .012, r: 0.35 }, koto: { gr: [0.55,0,0.6], dec: 2, a: .012, r: 0.9, gl: [0.21, .04] }, shami: { gr: [0.6,0,0.35], dec: 2, a: .012, r: 0.35 }, sitar: { gr: [0.5,0,0.75], dec: 2, a: .012, r: 0.9, gl: [0.36, .07] }, oud: { gr: [0.65,0,0.45], dec: 2, a: .012, r: 0.35 }, hpsi: { gr: [0.6,0,0.6], dec: 2, a: .012, r: 0.35 },
    dist: { su: 'w', u: 2, dt: 9, drv: 5, fl: 3800, a: .004, r: .06, fifth: 1 }, chug: { su: 'w', u: 2, dt: 9, drv: 6, fl: 2600, a: .003, dec: .11, r: .03, fifth: 1 }, lead: { su: 'w', u: 1, drv: 4, fl: 4200, a: .008, r: .1, vib: [5.5, .3], gl: [-.6, .04] },
    bell: { fm: [3.5, 1.6, 2.2], a: .012, dec: 3, r: .8 }, mbox: { ad: [1, 0, .25, 0, .12, .05], a: .012, dec: 1.5, pd: .6, r: .8 }, celesta: { ad: [1, .1, .05, .25], a: .012, dec: 1.6, pd: .5, r: .6 }, glock: { ad: [1, 0, .2, .02, 0, .12], a: .012, dec: 1.4, pd: .6, r: .7 }, vibes: { ad: [1, 0, .02, .28], a: .012, dec: 2.8, pd: .3, r: .5, am: [5, .3] }, marimba: { ad: [1, 0, .02, .16], dec: .6, pd: .3, a: .008, r: .2 }, xylo: { ad: [1, 0, .25, .06], dec: .35, pd: .4, a: .006, r: .15 }, kalimba: { ad: [1, .08, 0, 0, .06, .06], dec: 1.1, pd: .25, a: .008, r: .4 }, pan2: { ad: [1, .75, .3, .25, .08], dec: .9, pd: .55, r: .25, a: .008 }, gender: { fm: [2.76, 1.4, 2.5], a: .012, dec: 2.4, r: .8, bt: 5 }, bowl: { ad: [1, 0, .35, 0, .12], dec: 9, pd: .7, r: 2, a: .05, bt: 1.2 },
    p12: { su: 'q', c: 4, pw: .125, u: 1, a: .002, r: .02, dec: .5 }, p25: { su: 'q', c: 4, pw: .25, u: 1, a: .002, r: .02 }, p50: { su: 'q', c: 4, u: 1, a: .002, r: .02 }, chipb: { su: 't', u: 1, a: .002, r: .015 }, saw: { su: 'w', u: 2, dt: 9, c: 6, a: .008, r: .12 }, sqlead: { su: 'q', u: 2, dt: 7, c: 5, a: .01, r: .12, vib: [5.5, .12] }, super: { su: 'w', u: 7, dt: 26, c: 9, a: .01, r: .22 }, stab: { su: 'w', u: 5, dt: 20, c: 3, ce: 6, cd: .15, a: .003, dec: .35, r: .1 }, plk: { su: 'w', u: 2, dt: 8, c: 1.5, ce: 7, cd: .1, a: .002, dec: .4, r: .15 }, glide: { ad: [1, .15, .04], a: .02, r: .15, vib: [5.5, .15], gl: [-3, .09] }, there: { ad: [1, .12, .03], a: .12, r: .25, vib: [6, .4], gl: [-2, .16] },
    sub: { ad: [1, .12, .05], a: .008, r: .06 }, s808: { ad: [1, .2, .08], a: .003, dec: 1.4, pd: .4, r: .1, gl: [7, .02], drv: 1.8 }, bass: { ad: [1, .5, .25, .12, .05], a: .011, dec: 1.8, pd: .5, r: .1 }, upright: { ad: [1, .42, .16, .06], a: .014, dec: 1.5, pd: .5, r: .12 }, slap: { gr: [0.8,0,0.5], dec: 2, a: .012, r: 0.35 }, sbass: { su: 'w', u: 2, dt: 6, c: 2.5, ce: 5, cd: .14, q: 1.4, a: .003, r: .05 }, acid: { su: 'w', u: 1, c: 1.6, ce: 12, cd: .11, q: 5, a: .002, r: .03 }, reese: { su: 'w', u: 3, dt: 34, c: 5, q: 1, a: .01, r: .06 }, wob: { su: 'w', u: 3, dt: 16, c: 3, q: 2.5, a: .005, r: .04, wb: 1, drv: 2 }, drone: { su: 'w', u: 3, dt: 9, c: 3, a: .8, r: 1.2 }
  };
  const cache = new Map();
  function note(name, m, dur, bpm) {
    const key = name + m + '_' + dur.toFixed(3); let o = cache.get(key); if (o) return o;
    const p = I[name], f = mtof(m), rnd = rng(hash(key)), r = p.r || .15, n = (p.ks ? Math.min(6, Math.max(dur + .25, p.dm > .995 ? 1.2 : .5)) : p.dec ? Math.min(dur + r, p.dec * 4 + r) : dur + r) * SR | 0;
    o = new Float32Array(n); const vb = p.vib, gl = p.gl;
    // 音高調變（顫音延遲進入＋起音滑音）
    const bend = i => { const t = i / SR; let s = 0; if (vb) s += vb[1] * Math.sin(TAU * vb[0] * t) * Math.min(1, Math.max(0, (t - .12) * 3)); if (gl) s += gl[0] * Math.exp(-t / gl[1]); return s ? Math.pow(2, s / 12) : 1; };
    const A = (p.a || (p.ks ? .008 : .003)) * SR; // 撥弦類也放軟起音，避免像敲擊
    if (p.gr) { // 鋼琴模型：每個泛音兩條微微失諧的弦（先快後慢的衰減）＋琴槌悶響
      const [k0, nz, ts0 = 1] = p.gr, k = k0 * Math.pow(2, (m - 60) / 30), T = 1.5 * ts0 * Math.pow(2, (60 - m) / 24), B = .00035 * Math.pow(2, (m - 60) / 14);
      for (let h = 1; h <= 24; h++) { const fh = f * h * Math.sqrt(1 + B * h * h); if (fh > 9000) break; const amp = Math.exp(-(h - 1) * k) * (.2 + .8 * Math.abs(Math.sin(Math.PI * h / 7.6))), tau = T / (1 + .13 * Math.pow(h, 1.25));
        for (const [g, ts, df] of [[.72, 1, 0], [.28, 3.6, .22 + .1 * h * rnd()]]) { const w = TAU * (fh + df) / SR, d = Math.exp(-1 / (tau * ts * SR)), c = Math.cos(w) * d, s = Math.sin(w) * d, ph = rnd() * .6; let x = Math.cos(ph) * amp * g, y = Math.sin(ph) * amp * g; const N2 = Math.min(n, tau * ts * SR * 8 | 0); for (let i = 0; i < N2; i++) { o[i] += y; const q = x * c - y * s; y = x * s + y * c; x = q; } } }
      const e = Math.min(n, 3500), z = new Float32Array(e); for (let i = 0; i < e; i++) z[i] = (rnd() * 2 - 1) * Math.exp(-i / 700); svf(z, 0, 420); for (let i = 0; i < e; i++) o[i] += z[i] * nz * 3;
      if (gl || vb) { const b = o.slice(); let x = 0; for (let i = 0, bd = 1; i < n; i++) { if ((i & 31) === 0) bd = bend(i); const j = x | 0; o[i] = j + 1 < n ? b[j] + (b[j + 1] - b[j]) * (x - j) : 0; x += bd; } }
    } else if (p.ad) {
      const ps = p.ad, dtn = p.bt ? [0, p.bt / f] : p.dt ? [-p.dt / 1731, p.dt / 1731] : [0], kd = Math.pow(2, (60 - m) / 30);
      ps.forEach((amp, h) => { if (!amp) return; for (const dd of dtn) { const hr = (h + 1) * Math.sqrt(1 + (p.B || 0) * (h + 1) * (h + 1)) * (1 + dd); if (f * hr > 15000) return; let ph = rnd(), inc = f * hr / SR, e = 1; const base = inc, dk = p.dec ? Math.exp(-3.2 / (p.dec * kd * Math.pow(h + 1, -(p.pd || .4)) * SR)) : 1, g = amp / dtn.length; for (let i = 0; i < n; i++) { if ((i & 31) === 0 && (vb || gl)) inc = base * bend(i); ph += inc; if (ph > 1) ph -= 1; o[i] += Math.sin(TAU * ph) * g * e; e *= dk; } } });
      if (p.br) { const z = new Float32Array(n); for (let i = 0; i < n; i++) z[i] = rnd() * 2 - 1; svf(z, 2, f * 2 > 9000 ? 9000 : f * 2, 1.2); for (let i = 0; i < n; i++) o[i] += z[i] * p.br * 4 * (1 + 2 * Math.exp(-i / 2500)); }
      if (p.nz) { const e = Math.min(n, 1300), z = new Float32Array(e); for (let i = 0; i < e; i++) z[i] = (rnd() * 2 - 1) * Math.exp(-i / 260); svf(z, 0, 1800); for (let i = 0; i < e; i++) o[i] += z[i] * p.nz * 6; }
    } else if (p.fm) {
      const [ra, ix, idk, r2, a2] = p.fm, dt = p.dec * Math.pow(2, (60 - m) / 40), i2 = Math.min(1, 700 / f + .25); let a = 0, b = 0, c = 0, d = 0;
      for (let i = 0; i < n; i++) { const t = i / SR, e = Math.exp(-3 * t / dt); a += f / SR; b += f * ra / SR; let x = Math.sin(TAU * a + ix * i2 * Math.exp(-idk * t) * Math.sin(TAU * b)); if (r2 && f * r2 < 14000) { c += f * r2 / SR; x += a2 * Math.sin(TAU * c) * Math.exp(-9 * t); } if (p.bt) { d += (f + p.bt) / SR; x = (x + Math.sin(TAU * d)) * .6; } o[i] = x * e; }
    } else if (p.ks) {
      if (gl || vb) { const b = new Float32Array(n * 1.08 + 200 | 0); pluck(b, f, p.ks, p.dm, rnd); let x = 0; for (let i = 0, bd = 1; i < n; i++) { if ((i & 31) === 0) bd = bend(i); const j = x | 0; o[i] = b[j] + ((b[j + 1] || 0) - b[j]) * (x - j); x += bd; } } else pluck(o, f, p.ks, p.dm, rnd);
      if (p.bz) for (let i = 0; i < n; i++) o[i] = Math.tanh(o[i] * 3) * .6 + Math.max(0, o[i]) * .5;
      if (p.ch) { const z = o.slice(); for (let i = 900; i < n; i++) o[i] = z[i] * .7 + z[i - 500 - (180 * Math.sin(i * .00011) | 0)] * .5; }
      if (p.lowb) { let ph = 0; for (let i = 0; i < n; i++) { ph += f / SR; o[i] = o[i] * .7 + .3 * Math.sin(TAU * ph) * Math.exp(-i / SR * 2.2); } }
      const e0 = (dur + .05) * SR; for (let i = e0 | 0; i < n; i++) o[i] *= Math.exp(-(i - e0) / (SR * .09));
    } else {
      const u = p.u || 1, fs = p.fifth ? [1, 1.4983] : [1];
      for (const q of fs) for (let v = 0; v < u; v++) { const base = f * q * Math.pow(2, (u > 1 ? (v / (u - 1) * 2 - 1) * p.dt : 0) / 1200) / SR; let ph = rnd(), inc = base; const pw = p.pw || .5; for (let i = 0; i < n; i++) { if ((i & 31) === 0 && (vb || gl)) inc = base * bend(i); ph += inc; if (ph >= 1) ph -= 1; if (p.su === 'w') o[i] += 2 * ph - 1 - blep(ph, inc); else if (p.su === 't') o[i] += 1 - 4 * Math.abs(ph - .5); else { let p2 = ph + 1 - pw; if (p2 >= 1) p2 -= 1; o[i] += (ph < pw ? 1 : -1) + blep(ph, inc) - blep(p2, inc) - (2 * pw - 1); } } }
      if (p.vo) { const src = o.slice(); o.fill(0); VOWEL[p.vo].forEach((vf, k) => { const b = svf(src.slice(), 2, vf, 5); for (let i = 0; i < n; i++) o[i] += b[i] * [1.6, 1, .5][k]; }); const dr = p.mixv == null ? .06 : p.mixv; for (let i = 0; i < n; i++) o[i] += src[i] * dr; }
      if (p.drv) { const z = p.drv / u; for (let i = 0; i < n; i++) o[i] = Math.tanh(o[i] * z); }
      if (p.fl) { svf(o, 0, p.fl); svf(o, 1, 70); }
      if (p.c) {
        const k = 1 / (p.q || .8), fb = Math.max(f, 110); let a = 0, b = 0, a1 = 0, a2 = 0, a3 = 0;
        for (let i = 0; i < n; i++) { if ((i & 31) === 0) { const t = i / SR; let c = fb * (p.c + (p.ce || 0) * Math.exp(-t / (p.cd || .1))); if (p.wb) c = fb * (1.2 + 11 * Math.pow(.5 - .5 * Math.cos(TAU * t * (bpm || 140) / 60 * (dur > .9 ? 2 : 1.5)), 1.6)); const g = Math.tan(Math.PI * Math.min(12500, c) / SR); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; } const v3 = o[i] - b, v1 = a1 * a + a2 * v3, v2 = b + a2 * a + a3 * v3; a = 2 * v1 - a; b = 2 * v2 - b; o[i] = v2; }
      }
      if (p.br) for (let i = 0; i < n; i++) o[i] += (rnd() * 2 - 1) * p.br;
      if (p.dec) for (let i = 0; i < n; i++) o[i] *= Math.exp(-3 * i / (p.dec * SR));
    }
    if (p.drv && !p.su) for (let i = 0; i < n; i++) o[i] = Math.tanh(o[i] * p.drv);
    const R = r * SR, rs = p.ks ? n - 400 : n - R, rl = n - rs;
    for (let i = 0; i < n; i++) { let e = i < A ? i / A : 1; if (i > rs) { const x = (n - i) / rl; e *= x * x; } if (p.am) e *= 1 - p.am[1] * (.5 + .5 * Math.sin(TAU * p.am[0] * i / SR)); o[i] *= e; }
    // 以 50ms 視窗的最大 RMS 統一音量
    let mx = 0; for (let i = 0; i < n; i += 2205) { let s = 0, c = Math.min(n, i + 2205); for (let j = i; j < c; j++) s += o[j] * o[j]; mx = Math.max(mx, s / 2205); }
    const g = .16 / Math.sqrt(mx || 1); for (let i = 0; i < n; i++) o[i] *= g;
    cache.set(key, o); return o;
  }

  // ---- 鼓組（用聲層定義） ----
  // 刻意不用木頭敲擊與帶「喀」聲的起音：原本的木魚、響板、鼓邊、牛鈴等一律改成輕柔的沙鈴／鼓刷質感
  const N = 'n', DR = {
    bd: [{ f: [105, 48], d: 0.32, a: .008, k: 4, g: 0.8 }], bdh: [{ f: [130, 50], d: 0.3, a: .008, k: 4, g: 0.85 }], bd8: [{ f: [100, 44], d: 0.8, a: .008, k: 4, g: 0.8 }], bds: [{ f: [85, 52], d: 0.24, a: .008, k: 4, g: 0.6 }],
    sd: [{ w: N, bp: 2600, q: .8, d: 0.16, a: .01, g: 0.42 }], sde: [{ w: N, bp: 2900, q: .8, d: 0.13, a: .01, g: 0.34 }], sdb: [{ w: N, bp: 2200, q: .8, d: 0.26, a: .01, g: 0.46 }], br: [{ w: 'p', bp: 3500, q: .6, d: .22, a: .03, g: .5 }], roll: [{ w: N, bp: 2800, q: .8, d: 0.06, a: .01, g: 0.22 }], cp: [{ w: N, bp: 1900, q: .8, d: 0.16, a: .01, g: 0.4 }],
    rim: [{ w: N, bp: 4200, q: .8, d: 0.06, a: .01, g: 0.2 }], snap: [{ w: N, bp: 3600, q: .8, d: 0.06, a: .01, g: 0.18 }], wb: [{ w: N, bp: 4200, q: .8, d: 0.06, a: .01, g: 0.16 }], wl: [{ w: N, bp: 3800, q: .8, d: 0.06, a: .01, g: 0.16 }], cw: [{ w: N, bp: 5200, q: .8, d: 0.06, a: .01, g: 0.14 }], cv: [{ w: N, bp: 5000, q: .8, d: 0.06, a: .01, g: 0.14 }], cas: [{ w: N, bp: 5200, q: .8, d: 0.06, a: .01, g: 0.14 }], muyu: [{ w: N, bp: 3400, q: .8, d: 0.1, a: .01, g: 0.12 }], gu: [{ w: N, bp: 4400, q: .8, d: 0.1, a: .01, g: 0.16 }],
    hh: [{ w: N, hp: 7000, lp: 12000, d: .05, a: .003, g: .3 }], ho: [{ w: N, hp: 6500, lp: 12000, d: .26, a: .005, k: 4, g: .26 }], rd: [{ w: N, hp: 6500, lp: 12000, d: .3, a: .005, g: .14 }], cr: [{ w: N, hp: 4200, lp: 11000, d: 1.8, a: .03, k: 4.5, g: .26 }], sh: [{ w: N, bp: 6200, q: 1.2, d: .07, a: .02, g: .4 }], tb: [{ w: N, hp: 7500, lp: 12000, d: .09, a: .006, g: .22 }], sl: [{ w: 'm', md: 'metal', f: 4600, d: .1, n: [6, .07, 3, .6], g: .08 }], tr: [{ w: 'm', md: 'metal', f: 4100, d: 1.1, a: .01, g: .1 }],
    t1: [{ f: [170, 130], d: 0.3, a: .008, k: 4, g: 0.5 }], t2: [{ f: [135, 100], d: 0.36, a: .008, k: 4, g: 0.55 }], t3: [{ f: [105, 74], d: 0.42, a: .008, k: 4, g: 0.6 }], ch: [{ f: [210, 190], d: 0.18, a: .008, k: 4, g: 0.3 }], cl: [{ f: [170, 150], d: 0.26, a: .008, k: 4, g: 0.38 }], bh: [{ f: [240, 220], d: 0.12, a: .008, k: 4, g: 0.26 }], bl: [{ f: [200, 185], d: 0.15, a: .008, k: 4, g: 0.3 }],
    tk: [{ f: [88, 52], d: 0.6, a: .008, k: 4, g: 0.75 }], tm: [{ f: [110, 72], d: 0.7, a: .008, k: 4, g: 0.6 }], tna: [{ f: [230, 215], d: 0.24, a: .008, k: 4, g: 0.28 }], tge: [{ f: [92, 110], d: 0.4, a: .008, k: 4, g: 0.5 }], du: [{ f: [115, 84], d: 0.36, a: .008, k: 4, g: 0.55 }], te: [{ w: N, bp: 3600, q: .8, d: 0.06, a: .01, g: 0.16 }],
    gg: [{ w: 'm', md: 'gong', f: 110, d: 5, a: .06, g: .35 }], luo: [{ w: N, hp: 3500, lp: 9000, d: .4, a: .02, g: .14 }], bo: [{ w: N, hp: 3500, lp: 9000, d: .5, a: .02, g: .18 }],
    rise: [{ w: N, bp: [300, 7000], q: 1.2, d: 3.4, a: 3.2, k: 0, r: .02, g: .3 }], boom: [{ f: [70, 34], d: 2.4, a: .02, k: 4, g: .6 }]
  };
  const dcache = {};
  function drum(k) { if (dcache[k]) return dcache[k]; const n = (lengthOf(DR[k]) + .01) * SR | 0, a = new Float32Array(n), b = new Float32Array(n); layers(a, b, DR[k], hash(k)); for (let i = 0; i < n; i++) a[i] = (a[i] + b[i]) * .6; return dcache[k] = a; }

  // ---- 編曲 ----
  const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const QU = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], M7: [0, 4, 7, 11], m7: [0, 3, 7, 10], dim: [0, 3, 6], dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], 9: [0, 4, 10, 14], m9: [0, 3, 10, 14], M9: [0, 4, 11, 14], sus4: [0, 5, 7], sus2: [0, 2, 7], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], add9: [0, 4, 7, 14], 5: [0, 7], aug: [0, 4, 8], '7b9': [0, 4, 10, 13], 13: [0, 4, 10, 21] };
  const SC = { maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 10], har: [0, 2, 3, 5, 7, 8, 11], dor: [0, 2, 3, 5, 7, 9, 10], mix: [0, 2, 4, 5, 7, 9, 10], lyd: [0, 2, 4, 6, 7, 9, 11], phr: [0, 1, 3, 5, 7, 8, 10], hij: [0, 1, 4, 5, 7, 8, 10], pen: [0, 2, 4, 7, 9], mpen: [0, 3, 5, 7, 10], blu: [0, 3, 5, 6, 7, 10], insen: [0, 1, 5, 7, 10], hira: [0, 2, 3, 7, 8], pelog: [0, 1, 3, 7, 8], who: [0, 2, 4, 6, 8, 10] };
  const chord = s => { const m = /^([A-G])([#b]?)(.*)$/.exec(s); if (!m || !QU[m[3]]) throw Error('和弦無法解析：' + s); return { r: (PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? 11 : 0)) % 12, q: QU[m[3]] }; };
  const SEC = { I: '前奏', A: '主歌', B: '副歌', C: '橋段', D: '獨奏', O: '尾奏' };
  const events = bar => { const e = []; for (let i = 0; i < bar.length; i++) if (bar[i] !== '.' && bar[i] !== '-') { let j = i + 1; while (j < bar.length && bar[j] === '-') j++; e.push([i, j - i, bar[i]]); } return e; };

  function plan(T) {
    const st = T.st || 16, sd = 60 / T.bpm / 4, secs = []; let bar = 0;
    for (const c of T.form) { const nb = T.sb && T.sb[c] || 8; secs.push({ c, bar, nb, t: bar * st * sd }); bar += nb; }
    return { st, sd, secs, bars: bar, end: bar * st * sd };
  }
  function song(T, prog) {
    const { st, sd, secs, bars, end } = plan(T), seed = hash(T.n), rnd = rng(seed), n = (end + (T.tail || 4.2)) * SR | 0;
    const L = new Float32Array(n), R = new Float32Array(n), S = new Float32Array(n), sw = T.sw || 0, su = T.su || 2, hu = T.hu == null ? .005 : T.hu;
    const at = (b, s) => { const x = b * st + s, u = Math.floor(x / su); return (x + (u % 2 ? sw * su * (1 - (x - u * su) / su) : sw * su * ((x - u * su) / su))) * sd; };
    const chs = []; for (const c of secs) { const p = (T.pr[c.c] || T.pr.A).split(' '); for (let b = 0; b < c.nb; b++) chs[c.bar + b] = p[b % p.length].split(',').map(chord); }
    const chAt = (b, s) => { const c = chs[Math.min(b, bars - 1)]; return c[Math.min(c.length - 1, s * c.length / st | 0)]; };
    const key = PC[T.key[0]] + (T.key[1] === '#' ? 1 : T.key[1] === 'b' ? -1 : 0), scale = SC[T.sc].map(x => (x + key + 12) % 12);
    const kicks = [];
    const put = (b, t, g, pn, o) => {
      const s = Math.round(t * SR); if (s < 0 || s >= n) return; const e = Math.min(b.length, n - s), gl = g * Math.cos((pn + 1) * Math.PI / 4) * 1.41, gr = g * Math.sin((pn + 1) * Math.PI / 4) * 1.41, rv = (o.rv == null ? .25 : o.rv) * g, w = o.w ? 500 : 0, dk = o.dk;
      let ki = 0, next = Infinity, last = -1e9; if (dk) { let a = 0, z = kicks.length; while (a < z) { const m = a + z >> 1; kicks[m] <= s ? a = m + 1 : z = m; } ki = a; last = a ? kicks[a - 1] : -1e9; next = a < kicks.length ? kicks[a] : Infinity; }
      if (!dk && !w) for (let i = 0; i < e; i++) { const x = b[i], p = s + i; L[p] += x * gl; R[p] += x * gr; S[p] += x * rv; }
      else for (let i = 0; i < e; i++) { const p = s + i; let x = b[i]; if (dk) { if (p >= next) { last = next; next = ++ki < kicks.length ? kicks[ki] : Infinity; } const q = (p - last) / 9500; if (q < 1) x *= 1 - dk * (1 - q) * (1 - q) * (q < .02 ? q * 50 : 1); } L[p] += x * gl; R[p] += (w && i >= w ? b[i - w] : w ? 0 : x) * gr; S[p] += x * rv; }
      if (o.dl) { const [tm, fb] = o.dl; let g2 = g; for (let k = 1; k < 5; k++) { g2 *= fb; if (g2 < .02) break; put(b, t + tm * sd * k, g2, k % 2 ? .6 : -.6, { rv: o.rv, dk: o.dk, w: o.w }); } }
    };
    const total = T.p.length + 3; let done = 0; const tick = () => prog && prog(++done / total);
    // 鼓
    for (const [mask, d] of T.dr || []) for (const c of secs) if (mask.includes(c.c)) for (const k in d) { if (k[0] === '_') continue; const bs = d[k].split('|'), key2 = k.split('_')[0]; for (let b = 0; b < c.nb; b++) { if (T.fill && b === c.nb - 1 && !/hh|rd|sh/.test(k) && c.c !== 'O') continue; const ps = bs[b % bs.length]; for (let s = 0; s < st; s++) { const ch = ps[s % ps.length]; if (ch === '.' || !ch) continue; const v = ch === 'x' ? 1 : ch === 'o' ? .6 : .3, t = at(c.bar + b, s) + (rnd() - .5) * hu; if (key2.startsWith('bd')) kicks.push(t * SR | 0); put(drum(key2), t, v * (T.dg || .5) * (.92 + .08 * rnd()), DPAN[key2] || 0, { rv: T.drv == null ? .1 : T.drv }); } } }
    for (const c of secs) {
      const has = (T.dr || []).some(d => d[0].includes(c.c));
      if (T.fill && has && c.c !== 'O') { const fs = T.fill, b = c.bar + c.nb - 1; [...fs].forEach((ch, s) => { if (s < st && FILL[ch]) put(drum(FILL[ch]), at(b, s), (T.dg || .5) * (.6 + .4 * s / fs.length), DPAN[FILL[ch]] || 0, { rv: .12 }); }); }
      if (T.crash && has && c.bar) put(drum(T.crash), at(c.bar, 0), (T.dg || .5) * .7, .25, { rv: .3 });
      if (T.rise && T.rise.includes(c.c)) { put(drum('rise'), Math.max(0, c.t - 3.4), .35, 0, { rv: .2 }); put(drum('boom'), c.t, .5, 0, { rv: .3 }); }
    }
    kicks.sort((a, b) => a - b); tick();
    // 旋律：動機 → 變化 → 收尾，強拍靠和弦音
    const near = (m, pcs) => { for (let d = 0; d < 12; d++) { if (pcs.includes(((m - d) % 12 + 12) % 12)) return m - d; if (pcs.includes((m + d) % 12)) return m + d; } return m; };
    const stepS = (m, k) => { const dir = k < 0 ? -1 : 1; let c = Math.abs(k); while (c) { m += dir; if (scale.includes((m % 12 + 12) % 12)) c--; } return m; };
    const RY = [[0, 6], [0, 4, 8], [4, 6, 8], [0, 3, 6], [2, 4, 10], [0, 8], [6, 8, 12], [0, 6, 10], [4, 10], [0, 2, 4, 8], [0, 10], [2, 6]];
    const lofi = (c, ins, g, pn, o) => {
      const rt = rng(seed + c.c.charCodeAt(0) * 977), rb = rng(seed + c.bar * 131 + 7), pk = (a, r) => a[r() * a.length | 0], th = [0, 1, 2].map(() => { const y = pk(RY, rt); return y.map(s => [s, pk([1, -1, -1, 2, -2, 1, -3], rt)]); }), top = o.o || 74; let last = -1, prev = top;
      const hit = (m, b, s, l, v, i = o.lead || ins) => put(note(i, m, Math.max(.3, l * sd), T.bpm), at(b, s) + rnd() * hu * 1.5, g * v * (.9 + .1 * rnd()), pn + (m - 60) * .008, o), inR = (m, lo) => lo + ((m - lo) % 12 + 12) % 12;
      const voi = ck => ({ r: inR(ck.r, 38), sh: [ck.q[1], ck.q[3] == null ? ck.q[2] == null ? 12 : ck.q[2] : ck.q[3]].map(x => inR(ck.r + x, 53)).sort((a, b) => a - b), col: inR(ck.r + (ck.q[4] || ck.q[2] || 7), 58) });
      const LH = [(b, v) => { hit(v.r, b, 0, 15, .75, ins); v.sh.forEach((m, i) => hit(m, b, 4 + i * .15, 11, .42, ins)); }, (b, v) => { hit(v.r, b, 0, 15, .75, ins); hit(v.sh[0], b, 4, 11, .45, ins); hit(v.sh[1], b, 8, 7, .42, ins); }, (b, v) => { hit(v.r, b, 0, 9, .72, ins); v.sh.forEach((m, i) => hit(m, b, 6 + i * .15, 9, .42, ins)); }, (b, v) => { [v.r, ...v.sh].forEach((m, i) => hit(m, b, i * .3, 15, i ? .42 : .7, ins)); }, (b, v) => { hit(v.r, b, 0, 15, .72, ins); hit(v.sh[1], b, 3, 12, .4, ins); hit(v.sh[0], b, 6, 9, .42, ins); hit(v.col, b, 10, 6, .4, ins); }, (b, v) => { hit(v.r, b, 0, 15, .7, ins); hit(v.sh[0], b, 8, 7, .42, ins); hit(v.col, b, 12, 4, .36, ins); }];
      const left = (b, k) => { const c0 = chAt(b, 0), c1 = chAt(b, 8); if (c0 !== c1) { for (const [q, s] of [[c0, 0], [c1, 8]]) { const v = voi(q); hit(v.r, b, s, 7, .72, ins); v.sh.forEach((m, i) => hit(m, b, s + 2 + i * .15, 5, .4, ins)); } last = -1; return; } if (k == null) do k = rb() * LH.length | 0; while (k === last); last = k; LH[k](b, voi(c0)); };
      const right = (b, t, oc = 0, v = 1) => t.forEach(([s, d], i) => { const pcs = chAt(b, s).q.map(x => (x + chAt(b, s).r) % 12); let m = i ? stepS(prev, d) : near(Math.round((prev + top) / 2), pcs); if (s % 8 === 0 || i === t.length - 1) m = near(m, pcs); if (m > top + 9) m = stepS(m, -5); if (m < top - 8) m = stepS(m, 4); prev = m; hit(m + oc, b, s, Math.min(8, (t[i + 1] ? t[i + 1][0] : 15) - s), v * (i ? .88 : 1)); });
      const run = (b, up, s0 = 0) => { const q = chAt(b, 0), a = q.q.slice(0, 4).map(x => inR(q.r + x, top - 7)).sort((x, y) => up ? x - y : y - x); a.forEach((m, i) => hit(m, b, s0 + i * 3, 9, .8 - i * .06)); };
      const held = b => LH[3](b, voi(chAt(b, 0))), B = c.bar;
      if (c.c === 'I') { const w = rb() * 4 | 0; [() => { run(B, 0); left(B + 1, 0); left(B + 2, 1); right(B + 2, th[0]); held(B + 3); right(B + 3, [[10, 1], [13, 1]]); }, () => { held(B); left(B + 1, 4); left(B + 2, 2); right(B + 2, [[2, 1], [10, -1]]); run(B + 3, 1, 2); }, () => { right(B, th[0]); right(B + 1, th[1], -12, .8); left(B + 2, 4); held(B + 3); right(B + 3, [[8, 1], [12, 2]]); }, () => { left(B, 5); right(B + 1, th[1]); left(B + 1, 3); run(B + 2, 1); left(B + 3, 1); }][w](); return; }
      if (c.c === 'O') { left(B, 1); right(B, th[0]); left(B + 1, 2); run(B + 2, 0); held(B + 3); return; }
      // 主旋律八小節：問、答、問、留白、問（變奏）、答、轉折、收；配角獨奏的段落右手不彈
      const solo = o.solo && o.solo.includes(c.c), ord = c.c === 'B' ? [0, 2, -1, 1, 0, 2, 1, -1] : [0, 1, 0, -1, 0, 1, 2, -1];
      for (let b = 0; b < c.nb; b++) { left(B + b); if (solo) continue; const k = ord[b % 8]; if (k < 0) { if (rb() < .4) right(B + b, [[8, 1], [12, -1]], 0, .7); continue; } let t = th[k]; if (b > 3 || rb() < .3) { const x = rb(); t = x < .35 ? t.slice(0, -1) : x < .65 ? [...t, [Math.min(14, t[t.length - 1][0] + 3), 1]] : t.map(([s, d], i) => [s, i % 2 ? -d : d]); if (!t.length) t = th[k]; } right(B + b, t, c.c === 'B' && b > 3 && rb() < .35 ? 12 : 0, c.c === 'B' ? 1.05 : .95); }
    };
    T.p.forEach(([ins, role, pat, o = {}], pi) => {
      const g = o.g == null ? .5 : o.g, pn = o.pn || 0, bs = pat.split('|'), base = o.o || 60; let prev = null;
      const motifs = {};
      for (const c of secs) {
        if (o.s && !o.s.includes(c.c)) continue;
        if (role === 'tune') { // 明確寫好的旋律：音名+八度/長度
          let s = 0; const tot = c.nb * st; const tk = pat.trim().split(/\s+/); for (let i = 0; s < tot; i++) { const [nm, l] = tk[i % tk.length].split('/'); if (nm !== 'R') { const m = /^([A-G])([#b]?)(\d)$/.exec(nm), md = PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] + 1) + (o.tr || 0); put(note(ins, md, +l * sd * .95, T.bpm), at(c.bar, s) + (rnd() - .5) * hu, g * (.9 + .1 * rnd()), pn, o); } s += +l; } continue;
        }
        if (role === 'lo') { lofi(c, ins, g, pn, o); continue; }
        if (role === 'mel' && !motifs[c.c]) { const r2 = rng(seed + pi * 101 + c.c.charCodeAt(0) * 977); motifs[c.c] = [0, 1, 2, 3].map(k => { const ev = events(bs[k % bs.length]); let d = 0; return ev.map(() => { const x = r2(); d = x < .15 ? 0 : x < .45 ? 1 : x < .75 ? -1 : x < .85 ? 2 : x < .94 ? -2 : r2() < .5 ? 3 : -3; return d; }); }); }
        let mel = base + 7;
        for (let b = 0; b < c.nb; b++) {
          const B = c.bar + b, ev = events(bs[role === 'mel' ? [0, 1, 0, 2, 0, 1, 0, 3][b % 8] % bs.length : b % bs.length]);
          const last = b === c.nb - 1;
          for (let i = 0; i < ev.length; i++) {
            const [s, l, ch] = ev[i], ck = chAt(B, s), t = at(B, s) + (rnd() - .5) * hu, d = Math.max(.05, (at(B, s + l) - at(B, s)) * (o.gate || .95)), v = g * (s % 4 === 0 ? 1 : .86) * (.93 + .07 * rnd());
            if (role === 'bass') { const nx = chAt(s + l >= st ? B + 1 : B, (s + l) % st); let m = 24 + ck.r; while (m < base - 5) m += 12; const q = ck.q; m += ch === '5' ? q[2] === 6 ? 6 : 7 : ch === '8' ? 12 : ch === '3' ? q[1] : ch === '7' ? (q[3] || 10) % 12 : 0; if (ch === 'a') { m = 24 + nx.r - 1; while (m < base - 5) m += 12; } put(note(ins, m, d, T.bpm), t, v, pn, o); }
            else if (role === 'ch') { const pcs = [...new Set(ck.q.map(x => (x + ck.r) % 12))]; const vs = pcs.map(p => { let m = base - 6 + ((p - (base - 6)) % 12 + 12) % 12; return m; }).sort((a, b) => a - b); if (o.r5) vs.splice(1); vs.forEach((m, j) => put(note(ins, m, d, T.bpm), t + j * (o.sm || 0), v * (ch === 'o' ? .6 : 1) / Math.sqrt(vs.length), pn + (o.w ? 0 : (j - 1) * .12), o)); }
            else if (role === 'arp') { const k = parseInt(ch, 16), q = ck.q.map(x => x % 12).sort((a, b) => a - b); let r = base - 6 + ((ck.r - (base - 6)) % 12 + 12) % 12; put(note(ins, r + q[k % q.length] + 12 * (k / q.length | 0), d, T.bpm), t, v, pn + (o.sp || 0) * (i % 2 ? 1 : -1), o); }
            else if (role === 'dn') { let m = base - 6 + ((key - (base - 6)) % 12 + 12) % 12; put(note(ins, m + (ch === '5' ? 7 : ch === '8' ? 12 : 0), d, T.bpm), t, v, pn, o); }
            else if (role === 'mel') {
              if (last && s >= st * .6 && i > 0) continue; const mv = motifs[c.c][[0, 1, 0, 2, 0, 1, 0, 3][b % 8]][i] || 0; const pcs = ck.q.map(x => (x + ck.r) % 12);
              mel = i === 0 ? near(Math.round(mel * .5 + (base + 7) * .5), pcs) : stepS(mel, mv + (b === 4 && i === 1 ? 1 : 0)); if (s % 8 === 0 || l >= 6) { const cn = near(mel, pcs); if (Math.abs(cn - mel) <= 3) mel = cn; }
              if (last && i === (ev.filter(x => x[0] < st * .6).length - 1)) mel = near(mel, [ck.r]);
              if (mel > base + 16) mel = stepS(mel, -4); if (mel < base - 3) mel = stepS(mel, 4);
              put(note(ins, mel, d, T.bpm), t, v, pn, o); if (o.hm) put(note(ins, near(mel - 4, pcs), d, T.bpm), t, v * .55, -pn, o);
            }
          }
        }
      }
      tick();
    });
    // 收尾：回到主和弦，讓尾音自然散去
    { const fc = chord(T.pr.A.split(' ')[0].split(',')[0]), pcs = [...new Set(fc.q.map(x => (x + fc.r) % 12))], te = end + .01, up = (pc, lo) => lo + ((pc - lo) % 12 + 12) % 12;
      for (const [ins, role, , o = {}] of T.p) { if (o.s && !o.s.includes('O')) continue; const g = (o.g == null ? .5 : o.g) * .9, base = o.o || 60, oo = { ...o, dl: 0, dk: 0, rv: (o.rv == null ? .25 : o.rv) + .1 };
        const ms = role === 'bass' || role === 'dn' ? [up(role === 'dn' ? key : fc.r, base - 5)] : role === 'mel' || role === 'tune' ? [near(base + 7, [fc.r])] : pcs.map(p => up(p, base - 6)).sort((a, b) => a - b);
        ms.forEach((m, i) => put(note(ins, m, 2.4, T.bpm), te + i * (role === 'arp' ? .07 : o.sm || 0), g / Math.sqrt(ms.length), (o.pn || 0) + (ms.length > 1 ? (i - 1) * .12 : 0), oo)); }
      if (T.crash && (T.dr || []).some(d => d[0].includes('O'))) put(drum(T.crash), te, (T.dg || .5) * .7, .2, { rv: .3 }); }
    cache.clear();
    reverb(S, L, R, T.rva == null ? .9 : T.rva, T.rvs == null ? .5 : T.rvs, T.rvd); tick();
    if (T.swp) for (const c of secs) if (T.swp.includes(c.c)) { const a = c.t * SR | 0, z = Math.min(n, (c.t + c.nb * st * sd) * SR | 0); for (const X of [L, R]) svf(X.subarray(a, z), 0, [350, 900, 3000, 16000], .8); }
    if (T.soft) for (const X of [L, R]) svf(X, 0, T.soft); // 只修掉高頻，不加唱片雜音
    if (T.lofi) { for (const X of [L, R]) { svf(X, 0, T.lofi); } const bed = [{ w: 'p', d: n / SR, hp: 900, lp: 5000, k: 0, r: .02, a: .8, g: .012, st: 1 }, { w: N, bp: 2500, q: 1, d: .004, n: [n / SR * 7 | 0, n / SR - .1, 9, .9], g: .12 }]; layers(L, R, bed, seed); }
    if (T.bed) layers(L, R, T.bed.map(b => ({ ...b, d: b.n || b.sub ? b.d : n / SR })), seed);
    tick(); return { L, R, sections: secs.map(c => [SEC[c.c], c.t]) };
  }
  const DPAN = { hh: .25, ho: .25, rd: .35, sh: -.35, tb: -.3, t1: -.3, t2: 0, t3: .35, ch: -.35, cl: -.2, bh: .35, bl: .25, cw: .3, cv: -.3, gu: .4, tr: .4, sl: .2, cp: 0, wb: .3, wl: .15, cas: -.35, luo: .3, bo: -.25, snap: .1 };
  const FILL = { s: 'sd', e: 'sde', r: 'roll', 1: 't1', 2: 't2', 3: 't3', k: 'bd', c: 'cp', T: 'tk', h: 'ch', l: 'cl' };

  function master(L, R, music) {
    const n = L.length; for (const X of [L, R]) { let x1 = 0, y1 = 0; for (let i = 0; i < n; i++) { const y = X[i] - x1 + .9975 * y1; x1 = X[i]; y1 = y; X[i] = y; } }
    let g; if (music) { const ws = []; for (let i = 0; i < n; i += 22050) { let s = 0, c = Math.min(n, i + 22050); for (let j = i; j < c; j += 4) s += L[j] * L[j] + R[j] * R[j]; ws.push(s / (c - i) * 2); } ws.sort((a, b) => b - a); g = music / Math.sqrt(ws[ws.length / 5 | 0] || 1); }
    else { let p = 0; for (let i = 0; i < n; i++) p = Math.max(p, Math.abs(L[i]), Math.abs(R[i])); let w = 0; for (let i = 0; i < n; i += 2205) { let s = 0; const c = Math.min(n, i + 2205); for (let j = i; j < c; j++) s += L[j] * L[j] + R[j] * R[j]; w = Math.max(w, s / 4410); } g = .85 / (p || 1); g = Math.min(g * 1.6, Math.max(g * .3, .22 / Math.sqrt(w || 1))); }
    const sc = x => { const a = Math.abs(x); if (a < .6) return x; const y = .6 + .35 * Math.tanh((a - .6) / .35); return x < 0 ? -y : y; };
    for (let i = 0; i < n; i++) { L[i] = sc(L[i] * g); R[i] = sc(R[i] * g); }
  }
  function render(idx, prog) {
    const it = catalog[idx]; let r;
    if (it.k === 'music') { r = song(it.m, prog); const n = r.L.length, f = SR * 2.5; for (let i = 0; i < f; i++) { const g = i / f; r.L[n - 1 - i] *= g; r.R[n - 1 - i] *= g; } master(r.L, r.R, .17); }
    else {
      const o = it.o || {}, n0 = (lengthOf(it.l) + (o.tail == null ? (o.rv ? .6 + o.rv * 1.6 : .08) : o.tail)) * SR | 0; let n = n0, L = new Float32Array(n), R = new Float32Array(n); layers(L, R, it.l, hash(it.n)); prog && prog(.6);
      if (o.dl) { const [t, fb] = o.dl, d = t * SR | 0; for (let i = d; i < n; i++) { L[i] += R[i - d] * fb; R[i] += L[i - d] * fb; } }
      if (o.rv) { const S = new Float32Array(n); for (let i = 0; i < n; i++) S[i] = (L[i] + R[i]) * .5; reverb(S, L, R, o.rv * 1.6, o.sz || .5, o.dp); }
      if (it.k === 'sfx') { let p = 0, z = n - 1; for (let i = 0; i < n; i++) p = Math.max(p, Math.abs(L[i]), Math.abs(R[i])); while (z > 0 && Math.abs(L[z]) < p * .004 && Math.abs(R[z]) < p * .004) z--; n = Math.min(n, z + 2600); L = L.slice(0, n); R = R.slice(0, n); } // 去掉尾端空白
      const f = Math.min(n * .1, it.k === 'amb' ? SR * 4 : 900) | 0; for (let i = 0; i < f; i++) { const g = i / f; L[n - 1 - i] *= g; R[n - 1 - i] *= g; if (it.k === 'amb') { L[i] *= g; R[i] *= g; } }
      master(L, R, it.k === 'amb' ? .12 : 0); r = { L, R, sections: it.k === 'amb' ? (it.sec || []) : [] }; cache.clear();
    }
    prog && prog(1); return r;
  }
  function wav(L, R) { const n = L.length, b = new ArrayBuffer(44 + n * 4), v = new DataView(b), s = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0))); s(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, SR, true); v.setUint32(28, SR * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * 4, true); const o = new Int16Array(b, 44); for (let i = 0; i < n; i++) { o[i * 2] = L[i] * 32767; o[i * 2 + 1] = R[i] * 32767; } return b; }
  function peaks(L, R, c) { const p = []; for (let i = 0; i < c; i++) { const a = i * L.length / c | 0, z = (i + 1) * L.length / c | 0; let m = 0; for (let j = a; j < z; j += 3) m = Math.max(m, Math.abs(L[j]), Math.abs(R[j])); p.push(m); } return p; }
  return { render, wav, peaks, note, SR, instruments: Object.keys(I) };
}
if (typeof module !== 'undefined') module.exports = SoundEngine;
