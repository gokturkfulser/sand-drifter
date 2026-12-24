/* SAND DRIFTER — the singer. An original wordless mawwal ("yâ leyl, amân") in Hijaz on F, sung by a synthesised female voice:
   a glottal pulse through five moving formants, with slides, turns and a vibrato that opens on long notes. No samples. */
(function () {
  const BEAT = 60 / 140, SR = 32000, mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  // mouth shapes: five formants (Hz), loudness, breath
  const V = {
    a: [[880, 1420, 2900, 3950, 4900], 1, .5], e: [[520, 2150, 2950, 4050, 4900], .95, .5], i: [[360, 2650, 3250, 4200, 5000], .85, .5], o: [[540, 960, 2850, 3900, 4900], .95, .5],
    l: [[380, 1350, 2850, 3900, 4900], .55, .3], n: [[290, 1650, 2650, 3700, 4900], .42, .2], m: [[280, 1050, 2350, 3600, 4900], .4, .2], h: [[800, 1450, 2900, 3950, 4900], .25, 3], _: [[700, 1300, 2800, 3900, 4900], 0, .2],
  };
  const F = 65, G = 66.12, A = 68.9, B = 70, C = 72, D = 73, E = 75, F2 = 77, G2 = 78.1;   // Hijaz, with the third a hair low and the second a hair high
  // [beat, pitch, mouth, loudness]
  const PH = {
    open: [[0, C, 'h', .6], [.18, C, 'a', .7], [2.6, D, 'a', .8], [2.85, C, 'a', .8], [3.1, B, 'a', .8], [3.35, C, 'a', .85], [5.2, B, 'a', .8], [5.45, A, 'a', .8], [5.7, B, 'a', .75], [5.95, A, 'a', .75], [6.2, G, 'a', .7], [6.6, F, 'a', .7], [9.6, F, '_', 0]],
    leyl: [[0, A, 'i', .7], [.22, C, 'a', .9], [3.0, D, 'a', .95], [3.22, C, 'a', .9], [3.44, D, 'a', .95], [3.66, C, 'a', .9], [4, B, 'l', .8], [4.2, B, 'e', .95], [5.6, C, 'e', .95], [5.85, B, 'e', .9], [6.1, A, 'e', .9], [6.35, B, 'e', .85], [6.75, A, 'i', .85], [7.5, A, 'l', .7], [7.9, A, '_', 0],
      [8.4, D, 'i', .8], [8.6, E, 'a', 1], [10, F2, 'a', 1], [10.22, E, 'a', 1], [10.44, D, 'a', 1], [10.66, C, 'a', .95], [10.9, D, 'a', .95], [11.15, C, 'a', .9], [11.4, B, 'a', .9], [11.65, A, 'a', .9], [12, B, 'l', .8], [12.18, B, 'e', .9], [12.6, A, 'e', .85], [12.9, G, 'e', .85], [13.25, F, 'i', .8], [15.2, F, 'l', .5], [15.6, F, '_', 0]],
    high: [[0, C, 'h', .7], [.15, E, 'a', .9], [.5, F2, 'a', 1], [3, G2, 'a', 1], [3.2, F2, 'a', 1], [3.4, E, 'a', 1], [3.6, F2, 'a', 1], [4.6, E, 'a', 1], [4.8, D, 'a', .95], [5, E, 'a', .95], [5.2, D, 'a', .95], [5.4, C, 'a', .95], [5.8, D, 'a', .95], [6.05, C, 'a', .9], [6.3, B, 'a', .9], [6.6, A, 'a', .9], [7.6, A, '_', 0],
      [8.1, A, 'm', .5], [8.3, B, 'a', .85], [8.8, C, 'a', .9], [9.6, B, 'a', .9], [9.8, A, 'a', .85], [10, B, 'a', .85], [10.2, A, 'a', .85], [10.4, G, 'a', .85], [10.8, A, 'n', .6], [11, G, 'a', .8], [11.4, F, 'a', .8], [14.8, F, 'n', .4], [15.4, F, '_', 0]],
    aman: [[0, F, 'h', .6], [.14, A, 'a', .85], [.9, B, 'm', .5], [1.1, B, 'a', .95], [2, C, 'a', .95], [2.22, B, 'a', .9], [2.44, A, 'a', .9], [2.8, B, 'n', .5], [3.3, B, '_', 0], [3.9, C, 'h', .6], [4.02, D, 'a', .95], [4.7, C, 'm', .5], [4.9, C, 'a', .95], [5.6, B, 'a', .9], [5.8, A, 'a', .9], [6, G, 'a', .85], [6.25, A, 'a', .85], [6.5, G, 'a', .8], [6.8, F, 'a', .8], [9.2, F, 'n', .4], [9.7, F, '_', 0]],
    reply: [[0, F2, 'i', .8], [.15, F2, 'a', .95], [.9, E, 'a', .95], [1.1, D, 'a', .95], [1.3, E, 'a', .95], [1.5, D, 'a', .95], [1.7, C, 'a', .9], [2.4, D, 'l', .7], [2.55, D, 'e', .9], [2.8, C, 'e', .9], [3.05, B, 'e', .9], [3.3, A, 'i', .85], [5.6, A, 'l', .5], [6, A, '_', 0]],
  };

  const cache = {};
  function sing(name, slow = 1) {   // slow > 1 stretches the line, turns included
    const key = name + slow; if (cache[key]) return cache[key];
    const S = PH[name].map(([b, ...q]) => [b * slow, ...q]), end = (S[S.length - 1][0] + 1) * BEAT, N = end * SR | 0, out = new Float32Array(N);
    let seed = 7 + name.length * 131 + name.charCodeAt(0); const rnd = () => { seed = seed * 1664525 + 1013904223 | 0; return seed / 2147483648; };
    const K = 32, st = Array.from({ length: 5 }, () => [0, 0, 0, 0, 0]), f = V[S[0][2]][0].slice(), BW = [85, 105, 170, 260, 340];
    let p = S[0][1] - 1.2, amp = 0, br = .5, ph = 0, k = 0, j1 = 0, j2 = 0, tilt = 0, vib = 0, f0 = 300, peak = 0;
    for (let n = 0; n < N; n++) {
      if (n % K === 0) {
        const t = n / SR, bt = t / BEAT; while (k < S.length - 1 && S[k + 1][0] <= bt) k++;
        const [b0, m, v, g] = S[k], nx = S[k + 1], long = nx ? (nx[0] - b0) * BEAT : 1, held = (bt - b0) * BEAT, dt = K / SR, ap = (x, y, tau) => x + (y - x) * (1 - Math.exp(-dt / tau));
        const M = V[v]; p = ap(p, m, long < .16 ? .02 : .042); amp = ap(amp, g * M[1], M[1] < amp ? .035 : .028); br = ap(br, M[2], .03);
        for (let i = 0; i < 5; i++) f[i] = ap(f[i], M[0][i], .038);
        j1 += (rnd() - j1) * .012; j2 += (rnd() - j2) * .1; vib += 5.5 * (1 + j1) * dt * 2 * Math.PI;
        const open = Math.min(1, Math.max(0, (held - .22) / .55)), cents = Math.sin(vib) * (6 + 38 * open) + j1 * 60 + j2 * 9; f0 = mtof(p + cents / 100);
        for (let i = 0; i < 5; i++) { // Klatt resonators in cascade; the first one follows the pitch up, as singers do
          const q = st[i], fr = i ? f[i] : Math.max(f[0], f0 * 1.04), bw = BW[i] * (1 + .25 * open * Math.sin(vib)), c = -Math.exp(-2 * Math.PI * bw / SR), b = 2 * Math.exp(-Math.PI * bw / SR) * Math.cos(2 * Math.PI * fr / SR); q[2] = 1 - b - c; q[3] = b; q[4] = c;
        }
        st.g = amp * (1 + .10 * open * Math.sin(vib + .6)) * (1 + j2 * .12);
      }
      // glottal flow derivative, box-filtered over four sub-steps against aliasing
      let s = 0; for (let q = 0; q < 4; q++) { ph += f0 / SR / 4; if (ph >= 1) ph -= 1; s += ph < .44 ? 3.57 * Math.sin(Math.PI * ph / .44) : ph < .64 ? -7.85 * Math.sin(Math.PI / 2 * (ph - .44) / .2) : 0; }
      let x = s * .03 + rnd() * br * (.035 + (ph < .64 ? .05 : 0)); tilt += (x - tilt) * .62; x = tilt * st.g;
      for (let i = 0; i < 5; i++) { const q = st[i], y = q[2] * x + q[3] * q[0] + q[4] * q[1]; q[1] = q[0]; q[0] = y; x = y; }
      out[n] = x; const a = Math.abs(x); if (a > peak) peak = a;
    }
    let e = 0; for (let n = 0; n < N; n++) { const x = out[n] / (peak || 1); e = Math.max(Math.abs(x), e * .99985); out[n] = x * Math.pow(Math.max(e, .02), -.45) * .85 * Math.min(1, (N - n) / 600); }   // even out loud and quiet notes
    return cache[key] = out;
  }

  window.KumVoice = { SR, PH, sing, names: Object.keys(PH),
    // [bar, phrase, loudness, stretch]: slow and wide where the song opens up, shorter calls over the beat
    CUES: [[-7.6, 'open', .85, 1.3], [12, 'reply', .55, 1.15], [20, 'aman', .55, 1.2], [33, 'leyl', .85, 1.4], [46, 'reply', .55, 1.15], [56, 'high', .6, 1.15], [65, 'leyl', .85, 1.25], [70, 'high', .8, 1.25], [82, 'aman', .6, 1.2], [100, 'open', .85, 1.3]],
    singing: b => window.KumVoice.CUES.some(([a, n, , k]) => b >= a && b < a + PH[n][PH[n].length - 1][0] * k / 4),
    // render ahead in small bites so that starting the song never stalls
    warm() { const L = [[0, 'open', 0, 1.6], [0, 'aman', 0, 1.6], ...window.KumVoice.CUES]; const go = () => { const c = L.shift(); if (c) { sing(c[1], c[3]); setTimeout(go, 60); } }; setTimeout(go, 300); },
  };
})();
