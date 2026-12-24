/* SAND DRIFTER — the ear. Listens to a whole song once and writes down its beats, bars, sections and hits,
   so that the ride and the dancer can follow it exactly. Runs in a worker; nothing leaves the computer. */
(function (root) {
  const FS = 100, { sin, cos, exp, log, sqrt, floor, round, min, max, abs, PI } = Math;
  const N = 1024, BITS = 10, rev = new Uint16Array(N), tc = new Float32Array(N / 2), ts = new Float32Array(N / 2), win = new Float32Array(N);
  for (let i = 0; i < N; i++) { let r = 0; for (let b = 0; b < BITS; b++) r |= (i >> b & 1) << (BITS - 1 - b); rev[i] = r; win[i] = .5 - .5 * cos(2 * PI * i / N); } for (let i = 0; i < N / 2; i++) { tc[i] = cos(2 * PI * i / N); ts[i] = -sin(2 * PI * i / N); }
  function fft(re, im) {
    for (let i = 0; i < N; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let s = 2, st = N / 2; s <= N; s <<= 1, st >>= 1) { const h = s >> 1; for (let i = 0; i < N; i += s) for (let k = 0, q = 0; k < h; k++, q += st) { const a = i + k, b = a + h, x = re[b] * tc[q] - im[b] * ts[q], y = re[b] * ts[q] + im[b] * tc[q]; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; } }
  }
  const BANDS = 26, pct = (a, p) => { const s = Float32Array.from(a).sort(); return s.length ? s[min(s.length - 1, floor(p * s.length))] : 0; };
  const avg = (a, i, j) => { i = max(0, floor(i)); j = min(a.length, floor(j)); let s = 0; for (let k = i; k < j; k++) s += a[k]; return j > i ? s / (j - i) : 0; };

  function analyse(x, sr, tell = () => { }) {
    const dur = x.length / sr, F = max(8, floor(dur * FS)), hop = sr / FS, S = new Float32Array(F * BANDS), hz = sr / N;
    const edge = []; for (let b = 0; b <= BANDS; b++) edge.push(max(b + 1, round(30 * Math.pow(min(10000, sr * .47) / 30, b / BANDS) / hz))); for (let b = 1; b <= BANDS; b++) edge[b] = max(edge[b], edge[b - 1] + 1);
    const re = new Float32Array(N), im = new Float32Array(N), loud = new Float32Array(F), low = new Float32Array(F), mid = new Float32Array(F), hi = new Float32Array(F);
    for (let f = 0; f < F; f += 2) {   // two frames per transform
      const a = round(f * hop) - N / 2, b = round((f + 1) * hop) - N / 2; for (let i = 0; i < N; i++) { re[i] = (x[a + i] || 0) * win[i]; im[i] = (x[b + i] || 0) * win[i]; } fft(re, im);
      for (let k = 0; k < BANDS; k++) { let p = 0, q = 0; for (let i = edge[k]; i < edge[k + 1] && i < N / 2; i++) { const j = N - i, ar = re[i] + re[j], ai = im[i] - im[j], br = im[i] + im[j], bi = re[j] - re[i]; p += ar * ar + ai * ai; q += br * br + bi * bi; } S[f * BANDS + k] = sqrt(p) * .5; if (f + 1 < F) S[(f + 1) * BANDS + k] = sqrt(q) * .5; }
      if (f % 4000 === 0) tell(f / F * .7);
    }
    const fc = k => (edge[k] + edge[k + 1]) / 2 * hz, isLow = [], isMid = [], isHi = [], isCl = []; for (let k = 0; k < BANDS; k++) { const f = fc(k); isLow.push(f < 160); isMid.push(f > 280 && f < 3600); isHi.push(f > 5200); isCl.push(f > 900 && f < 5200); }
    let top = 0; for (let i = 0; i < S.length; i++) top = max(top, S[i]); const g = 400 / (top || 1), L = new Float32Array(S.length); for (let i = 0; i < S.length; i++) L[i] = log(1 + S[i] * g);
    const fl = new Float32Array(F), fm = new Float32Array(F), fh = new Float32Array(F), fcp = new Float32Array(F), fk = new Float32Array(F);
    for (let f = 0; f < F; f++) for (let k = 0; k < BANDS; k++) { const v = S[f * BANDS + k]; loud[f] += v * v; if (isLow[k]) low[f] += v * v; if (isMid[k]) mid[f] += v * v; if (isHi[k]) hi[f] += v * v; if (f > 1) { if (isLow[k]) fk[f] += max(0, v - S[(f - 2) * BANDS + k]); const d = L[f * BANDS + k] - L[(f - 2) * BANDS + k]; if (d > 0) { if (isLow[k]) fl[f] += d; else if (isHi[k]) fh[f] += d; else fm[f] += d; if (isCl[k]) fcp[f] += d; } } }
    for (const a of [loud, low, mid, hi]) for (let f = 0; f < F; f++) a[f] = sqrt(a[f]);
    const flat = a => { const o = new Float32Array(F), m = avg(a, 0, F) || 1; let s = 0; const w = 40; for (let i = 0; i < min(w, F); i++) s += a[i]; for (let i = 0; i < F; i++) { if (i + w < F) s += a[i + w]; if (i - w - 1 >= 0) s -= a[i - w - 1]; o[i] = max(0, a[i] - s / (2 * w + 1)) / m; } return o; };
    const nl = flat(fl), nm = flat(fm), nh = flat(fh), nk = flat(fk), ncl = flat(fcp), O = new Float32Array(F); for (let i = 0; i < F; i++) O[i] = nl[i] * 1.3 + nm[i] + nh[i] * .5; const Os = O.map((v, i) => .5 * v + .25 * (O[i - 1] || 0) + .25 * (O[i + 1] || 0));
    // tempo: the lag at which the hits repeat, preferring what people dance to
    const ac = new Float32Array(860); { const st = F > 30000 ? 2 : 1; for (let l = 20; l < 860; l++) { let s = 0, n = 0; for (let i = 0; i + l < F; i += st) { s += Os[i] * Os[i + l]; n++; } ac[l] = n ? s / n : 0; } } const A = l => { const i = floor(l), t = l - i; return (ac[i] || 0) * (1 - t) + (ac[i + 1] || 0) * t; };
    let bpm = 120, bs = -1; for (let q = 70; q < 190; q += .2) { const l = 6000 / q, p = log(q / 124) / .62; let s = A(l) + .7 * A(2 * l) + .4 * A(3 * l) + .7 * A(4 * l) + .3 * A(8 * l); s *= exp(-.5 * p * p); if (s > bs) { bs = s; bpm = q; } } tell(.8);
    const at = t => { const i = floor(t), f = t - i; return (Os[i] || 0) * (1 - f) + (Os[i + 1] || 0) * f; };
    const grid = (q, ph) => { const p = 6000 / q; let s = 0, n = 0; for (let t = ph; t < F - 1; t += p) { s += at(t); n++; } return n ? s / n : 0; };
    let best = [-1, bpm, 0]; const scan = (a, b, dq, pa, pb, dp) => { for (let q = a; q <= b; q += dq) for (let p = pa; p < min(pb, 6000 / q + pa); p += dp) { const s = grid(q, p); if (s > best[0]) best = [s, q, p]; } };
    const fine = dur > 90 ? .02 : .05; scan(bpm * .985, bpm * 1.015, fine, 0, 99, 2); { const [, q, p] = best; scan(q - fine * 1.5, q + fine * 1.5, fine / 4, max(0, p - 3), p + 3, .5); } { const q = best[1], r = round(q); if (abs(q - r) < .045) for (let p = max(0, best[2] - 4); p < best[2] + 4; p += .5) { const s = grid(r, p); if (s > best[0] * .985) best = [max(s, best[0]), r, p]; } }
    bpm = best[1]; const P = 6000 / bpm; let ph = best[2] % P;
    // single hits
    const hits = (a, gap, k) => { const t = [], v = [], m = pct(a, .97) || 1; for (let i = 2; i < F - 2; i++) if (a[i] >= a[i - 1] && a[i] > a[i + 1] && a[i] > m * k) { const l = t.length - 1, c = a[i - 1] - 2 * a[i] + a[i + 1], q = i + (c ? .5 * (a[i - 1] - a[i + 1]) / c : 0); if (l >= 0 && q / FS - t[l] < gap) { if (a[i] > v[l] * m) { t[l] = q / FS; v[l] = a[i] / m; } } else { t.push(q / FS); v.push(a[i] / m); } } return { t: Float32Array.from(t), v: Float32Array.from(v, q => min(1.2, q)) }; };
    // the bass swells after the drum is struck: go back to the stroke, and onto the sixteenth it belongs to
    const neat = (h, snap) => { for (let j = 0; j < h.t.length; j++) { const i = round(h.t[j] * FS); let b = i, m = -1; for (let q = i - 6; q <= i + 1; q++) { const v = (nl[q] || 0) + (nm[q] || 0); if (v > m) { m = v; b = q; } } let t = b / FS; if (snap) { const s = P / 400, g0 = snap / FS, g = g0 + round((t - g0) / s) * s; if (abs(g - t) < .028) t = g; } h.t[j] = t; } return h; };
    const Od = Os.slice(); { const h = neat(hits(nk, .13, .30), false); for (let j = 0; j < h.t.length; j++) { const i = round(h.t[j] * FS); Od[i] += 4 * h.v[j]; if (i) Od[i - 1] += 2 * h.v[j]; Od[i + 1] += 2 * h.v[j]; } }
    // or, when a band breathes, beats that follow it
    const D = new Float32Array(F), from = new Int32Array(F).fill(-1), lo = floor(P * .55), up = floor(P * 1.8), pen = new Float32Array(up + 1); for (let l = lo; l <= up; l++) { const q = log(l / P); pen[l] = -110 * q * q; } const sd = pct(Od, .93) || 1; for (let i = 0; i < F; i++) { let b = -1e9, j = -1; for (let l = lo; l <= up && l <= i; l++) { const s = D[i - l] + pen[l] * sd * .25; if (s > b) { b = s; j = i - l; } } D[i] = Od[i] + (j >= 0 ? max(b, 0) : 0); from[i] = b > 0 ? j : -1; }
    let e = F - 1; for (let i = max(0, F - floor(P * 2)); i < F; i++) if (D[i] > D[e]) e = i; const free = []; for (let i = e; i >= 0; i = from[i]) free.push(i); free.reverse(); const fs = free.reduce((a, i) => a + Os[i], 0) / (free.length || 1), steady = best[0] >= fs * .80 || free.length < 8; tell(.9);
    let beats = []; if (steady) for (let t = ph; t < F + P * 8; t += P) beats.push(t); else { const d0 = free[1] - free[0]; for (let t = free[0] - d0; t >= 0; t -= d0) beats.unshift(t); beats.push(...free.map((v, i) => i && i < free.length - 1 ? (free[i - 1] + 2 * v + free[i + 1]) / 4 : v)); const d1 = P; for (let t = beats[beats.length - 1] + d1; t < F + P * 8; t += d1) beats.push(t); }
    // on or off the beat: the bass drum decides
    if (steady) { const pk = (a, i) => { let m = 0; for (let j = -1; j < 6; j++) m = max(m, a[i + j] || 0); return m; }, q = o => { let s = 0, n = 0; for (const t of beats) { const i = round(t + o); if (i < F) { s += pk(nk, i) + .35 * pk(ncl, i); n++; } } return s / n; }; if (q(P / 2) > q(0) * 1.12) { beats = beats.map(t => t + P / 2); if (beats[0] - P >= 0) beats.unshift(beats[0] - P); } }
    const nb = beats.filter(t => t < F - 2).length, spec = new Float32Array((nb + 1) * BANDS); for (let b = 0; b < nb; b++) { const i0 = round(beats[b]), i1 = max(i0 + 1, min(F, round(beats[b + 1]))); for (let i = i0; i < i1; i++) for (let k = 0; k < BANDS; k++) spec[b * BANDS + k] += L[i * BANDS + k] / (i1 - i0); }
    const nov = new Float32Array(nb); for (let b = 4; b < nb - 3; b++) { let s = 0; for (let k = 0; k < BANDS; k++) { let u = 0, v = 0; for (let q = 0; q < 4; q++) { u += spec[(b + q) * BANDS + k]; v += spec[(b - 1 - q) * BANDS + k]; } s += abs(u - v) * (isLow[k] ? 2 : 1); } nov[b] = s; }
    const vote = [0, 0, 0, 0]; for (let b = 0; b < nb; b++) { const i = round(beats[b]); vote[b % 4] += Math.pow(nov[b] / (pct(nov, .95) || 1), 3) + .02 * (nk[i] || 0); } const off = vote.indexOf(max(...vote)), bars = max(1, floor((nb - off) / 4));
    // how much is going on in every bar
    const per = a => { const o = new Float32Array(bars); for (let b = 0; b < bars; b++) o[b] = avg(a, beats[off + b * 4], beats[off + b * 4 + 4]); const l = pct(o, .06), h = pct(o, .92); return o.map(v => min(1.15, max(0, (v - l * .8) / (h - l * .8 || 1)))); }, bl = per(low), ba = per(loud), bh = per(hi), bf = per(O), E = bl.map((v, i) => .42 * v + .26 * ba[i] + .14 * bh[i] + .18 * bf[i]);
    const jump = new Float32Array(bars), W = 4; for (let b = 2; b < bars - 1; b++) jump[b] = avg(E, b, b + W) - avg(E, b - W, b); const cuts = [[0, 0]], ord = [...jump.keys()].sort((a, b) => abs(jump[b]) - abs(jump[a])); for (const b of ord) { if (abs(jump[b]) < .13) break; if (cuts.every(c => abs(c[0] - b) >= 4) && bars - b >= 2) cuts.push([b, jump[b]]); } cuts.sort((a, b) => a[0] - b[0]);
    const secs = cuts.map(([b, j], i) => { const n = (cuts[i + 1]?.[0] ?? bars) - b, en = avg(E, b, b + n); return { b, n, e: en, j, k: en < .42 ? 'calm' : en < .74 ? 'groove' : 'hot', drop: j > .24 && avg(bl, b, b + 4) - avg(bl, b - 4, b) > .22 && en > .5 }; });
    { const out = []; for (const s of secs) { const nx = secs[secs.indexOf(s) + 1]; if (nx?.drop) { const n = min(s.n, s.n >= 12 ? 8 : 4); if (s.n - n >= 2) out.push({ ...s, n: s.n - n }); out.push({ ...s, b: s.b + s.n - n, n, k: 'build', drop: s.n === n && s.drop }); } else out.push(s); } secs.length = 0; secs.push(...out); }
    const env = a => { const h = pct(a, .97) || 1; return Uint8Array.from(a, v => min(255, v / h * 230)); };  let peak = 0; for (let i = 0; i < x.length; i += 3) peak = max(peak, abs(x[i]));
    return { dur, bpm, steady, bars, off, beats: Float64Array.from(beats, t => t / FS), secs, E, kick: neat(hits(nk, .13, .30), steady && beats[0] + 1e-6), clap: neat(hits(ncl, .16, .42), steady && beats[0] + 1e-6), hat: hits(nh, .08, .34), mid: env(mid), loud: env(loud), rms: sqrt(x.reduce((a, v) => a + v * v, 0) / x.length), peak };
  }
  root.KumEar = { analyse, FS };
  if (typeof document === 'undefined' && typeof postMessage === 'function' && typeof importScripts === 'function') onmessage = e => { try { const r = analyse(e.data.x, e.data.sr, p => postMessage({ id: e.data.id, p })); postMessage({ id: e.data.id, r }); } catch (q) { postMessage({ id: e.data.id, err: String(q) }); } };
})(typeof window !== 'undefined' ? window : globalThis);
