/* SAND DRIFTER — original track, fully synthesised in the browser. 140 BPM, F phrygian dominant. */
(function () {
  const BPM = 140, BEAT = 60 / BPM, BAR = BEAT * 4, S16 = BEAT / 4, BARS = 104;
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const within = (b, ...r) => r.some(([a, z]) => b >= a && b < z);

  // Arrangement, in bars. The visuals read the same table, so world and music never drift apart.
  const DROPS = [40, 76];
  const has = {
    kick: b => within(b, [0, 32], [40, 64], [76, 102]),
    rumble: b => within(b, [4, 32], [40, 64], [76, 102]),
    clap: b => within(b, [16, 32], [40, 64], [76, 100]),
    openHat: b => within(b, [8, 32], [40, 64], [76, 100]),
    hat: b => within(b, [12, 32], [40, 64], [76, 102]),
    ride: b => within(b, [48, 64], [84, 100]),
    perc: b => within(b, [4, 32], [40, 64], [80, 102]),
    acid: b => within(b, [16, 36], [40, 64], [70, 100]),
    stab: b => within(b, [8, 24], [56, 64], [76, 84]),
    chant: b => within(b, [2, 6], [24, 40], [52, 56], [64, 76], [88, 100]),
    pad: b => within(b, [32, 40], [64, 76], [88, 104]),
    arp: b => within(b, [48, 60], [68, 76], [84, 100]),
    darbuka: b => within(b, [8, 32], [42, 64], [66, 73], [80, 100]),
    oud: b => within(b, [16, 20], [44, 46], [48, 52], [60, 64], [84, 88]),
  };

  class Track {
    constructor(ctx, out) {
      this.ctx = ctx; this.next = 0; this.t0 = 0;
      const sr = ctx.sampleRate;
      const G = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
      const F = (type, f, q, to) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; if (to) n.connect(to); return n; };
      const shaper = (k, to) => {
        const n = ctx.createWaveShaper(), c = new Float32Array(2049);
        for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1; c[i] = Math.tanh(x * k) / Math.tanh(k); }
        n.curve = c; if (to) n.connect(to); return n;
      };
      this.G = G; this.F = F;

      // master: everything → "under the sand" lowpass → glue → soft clip
      this.volume = G(0.85, out);
      const clip = shaper(1.35, this.volume);
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -9; comp.ratio.value = 3; comp.attack.value = 0.006; comp.release.value = 0.12; comp.connect(clip);
      this.pre = G(0.62, comp);
      this.muffle = F('lowpass', 20000, 0.5, this.pre);
      this.drums = G(1, this.muffle);
      this.duck = G(1, this.muffle);     // sidechained by the kick
      this.sfx = G(0.8, comp);

      // space
      const ir = ctx.createBuffer(2, sr * 3.6 | 0, sr);
      for (let c = 0; c < 2; c++) {
        const d = ir.getChannelData(c); let lp = 0;
        for (let i = 0; i < d.length; i++) {
          const t = i / d.length, k = 0.55 * (1 - t) + 0.08;
          lp += ((Math.random() * 2 - 1) - lp) * k; d[i] = lp * Math.pow(1 - t, 3.2);
        }
      }
      const conv = ctx.createConvolver(); conv.buffer = ir; conv.connect(G(0.9, this.duck));
      this.verb = G(1); const vhp = F('highpass', 220, 0.5, conv); this.verb.connect(vhp);
      this.echo = G(1); const dl = ctx.createDelay(2); dl.delayTime.value = S16 * 3;
      const fb = G(0.46), dlp = F('bandpass', 1500, 0.5);
      this.echo.connect(dl); dl.connect(dlp); dlp.connect(fb); fb.connect(dl); dlp.connect(G(0.6, this.duck)); dlp.connect(G(0.3, this.verb));

      if (ctx.sandKit) this.s = ctx.sandKit; else { this.makeSamples(sr); ctx.sandKit = this.s; }   // the kit is shared by the song and the menu music

      this.kickLP = F('lowpass', 20000, 0.7, this.drums);

      // acid voice: one oscillator, played by automation
      const ac = this.acid = {};
      ac.osc = ctx.createOscillator(); ac.osc.type = 'sawtooth'; ac.osc.frequency.value = 87;
      ac.f1 = F('lowpass', 300, 13); ac.f2 = F('lowpass', 900, 2); ac.vca = G(0);
      ac.out = G(0.23, this.duck);
      ac.osc.connect(ac.f1); ac.f1.connect(ac.f2); ac.f2.connect(ac.vca);
      const dist = shaper(5, ac.out); ac.vca.connect(dist); ac.out.connect(G(0.35, this.echo));
      ac.drive = 0; ac.osc.start();

      // wordless lament: three detuned glottal saws through vowel formants
      const ch = this.chant = {}; ch.vca = G(0); ch.osc = [];
      const src = G(0.33);
      [-9, 0, 8].forEach((d, i) => {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.detune.value = d; o.frequency.value = 220;
        const v = ctx.createOscillator(), vg = G(9 + i * 3, o.detune); v.frequency.value = 4.9 + i * 0.35; v.connect(vg); v.start();
        o.connect(src); o.start(); ch.osc.push(o);
      });
      ch.form = [[720, 9, 1], [1150, 11, 0.55], [2600, 13, 0.22], [3500, 12, 0.1]].map(([f, q, g]) => {
        const b = F('bandpass', f, q, G(g * 4, ch.vca)); src.connect(b); return b;
      });
      src.connect(F('lowpass', 420, 0.7, G(0.35, ch.vca)));
      ch.vca.connect(G(0.52, this.duck)); ch.vca.connect(G(0.85, this.verb)); ch.vca.connect(G(0.28, this.echo));

      // the singer: dry and close, with a long tail behind her
      this.singer = G(0.58, this.muffle); this.singer.connect(G(1.25, this.verb)); this.singer.connect(G(0.3, this.echo)); this.singing = [];
      this.voiceIn = F('highpass', 190, 0.6, F('peaking', 3000, 0.9, this.singer));
      this.oudF = F('peaking', 420, 1.1, G(0.5, this.duck)); this.oudF.gain.value = 5; this.oudF.connect(G(0.3, this.verb)); this.oudF.connect(G(0.12, this.echo));

      // buses
      this.arpF = F('lowpass', 1800, 3, G(0.25, this.duck)); this.arpF.connect(G(0.14, this.echo)); this.arpF.connect(G(0.1, this.verb));
      this.padF = F('lowpass', 500, 1.2, G(0.24, this.duck)); this.padF.connect(G(0.25, this.verb));

      // world: wind + sand hiss, driven by speed and drift
      const noise = ctx.createBufferSource(); noise.buffer = this.s.noise; noise.loop = true; noise.start();
      this.wind = G(0, this.sfx); this.windF = F('bandpass', 420, 0.8, this.wind); noise.connect(this.windF);
      this.hiss = G(0, this.sfx); this.hissF = F('bandpass', 2600, 0.7, this.hiss); noise.connect(this.hissF);
    }

    makeSamples(sr) {
      const buf = (sec, fn) => {
        const n = sec * sr | 0, b = this.ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
        fn(d, n); for (let i = 0; i < Math.min(200, n); i++) d[n - 1 - i] *= i / 200; return b;
      };
      const N = () => Math.random() * 2 - 1;
      const hp = (d, k) => { let l = 0; for (let i = 0; i < d.length; i++) { l += (d[i] - l) * k; d[i] -= l; } };
      this.s = {
        kick: buf(0.42, (d, n) => {
          let p = 0; for (let i = 0; i < n; i++) {
            const t = i / sr, f = 46 + 210 * Math.exp(-t * 48) + 55 * Math.exp(-t * 13);
            p += 2 * Math.PI * f / sr;
            const body = Math.sin(p) * Math.exp(-t * 6.2) * Math.min(1, t * 900);
            d[i] = Math.tanh(body * 3.4 + N() * 0.5 * Math.exp(-t * 420)) * 0.95 * Math.min(1, (0.42 - t) * 14);
          }
        }),
        rumble: buf(BEAT * 1.02, (d, n) => {   // three sub hits answering the kick
          let p = 0, l1 = 0, l2 = 0; for (let i = 0; i < n; i++) {
            const t = i / sr, st = Math.floor(t / S16), u = t - st * S16;
            const e = st < 1 ? 0 : Math.min(1, u * 260) * Math.exp(-u * (st === 2 ? 11 : 15)) * [0, .72, 1, .8][Math.min(3, st)] * Math.min(1, Math.max(0, (S16 - u) * 220));
            p += 2 * Math.PI * 43.65 / sr;
            l1 += (N() - l1) * 0.022; l2 += (l1 - l2) * 0.03;
            d[i] = Math.tanh((Math.sin(p) * 1.25 + Math.sin(p * 2) * 0.35 + l2 * 7) * e * 1.7) * 0.8;
          }
        }),
        hat: buf(0.06, (d, n) => { for (let i = 0; i < n; i++) d[i] = N() * Math.exp(-i / sr * 75); hp(d, 0.75); hp(d, 0.7); }),
        openHat: buf(0.24, (d, n) => {
          for (let i = 0; i < n; i++) { const t = i / sr; let m = 0; for (const f of [3170, 4211, 5333, 6473, 7919]) m += Math.sign(Math.sin(2 * Math.PI * f * t)); d[i] = (N() * 0.7 + m * 0.12) * Math.exp(-t * 15); }
          hp(d, 0.7); hp(d, 0.6);
        }),
        ride: buf(0.5, (d, n) => {
          for (let i = 0; i < n; i++) { const t = i / sr; let m = 0; for (const f of [2843, 3617, 4549, 5557, 8311]) m += Math.sin(2 * Math.PI * f * t + 2 * Math.sin(f * t)); d[i] = (N() * 0.3 + m * 0.17) * (Math.exp(-t * 8) * 0.7 + Math.exp(-t * 60) * 0.5); }
          hp(d, 0.6);
        }),
        clap: buf(0.32, (d, n) => {
          let l = 0, b = 0; for (let i = 0; i < n; i++) {
            const t = i / sr; let e = Math.exp(-Math.max(0, t - 0.028) * 19) * (t > 0.028 ? 1 : 0);
            for (const o of [0, 0.011, 0.02]) if (t >= o) e += Math.exp(-(t - o) * 230) * 0.8;
            const x = N(); l += (x - l) * 0.32; b += (l - b) * 0.09; d[i] = (l - b) * e * 1.3;
          }
        }),
        perc: buf(0.2, (d, n) => {   // hand-drum: skin tone + slap
          let p = 0; for (let i = 0; i < n; i++) { const t = i / sr; p += 2 * Math.PI * (175 + 130 * Math.exp(-t * 60)) / sr; d[i] = Math.tanh((Math.sin(p) + 0.5 * Math.sin(p * 1.59)) * Math.exp(-t * 24) * 1.6 + N() * 0.4 * Math.exp(-t * 160)) * 0.8; }
        }),
        dum: buf(0.5, (d, n) => {   // darbuka, centre of the skin
          let p = 0; for (let i = 0; i < n; i++) { const t = i / sr; p += 2 * Math.PI * (92 + 60 * Math.exp(-t * 45)) / sr; d[i] = Math.tanh((Math.sin(p) + 0.35 * Math.sin(p * 2.3) * Math.exp(-t * 30)) * Math.exp(-t * 11) * 1.5 + N() * 0.25 * Math.exp(-t * 300)) * 0.85; }
        }),
        tek: buf(0.16, (d, n) => {  // the rim: bright, ringing
          for (let i = 0; i < n; i++) { const t = i / sr; let m = 0; for (const [f, g, k] of [[620, .5, 42], [1290, .8, 50], [2140, .6, 65], [3350, .4, 90]]) m += Math.sin(2 * Math.PI * f * t) * g * Math.exp(-t * k); d[i] = Math.tanh(m * 0.8 + N() * 0.55 * Math.exp(-t * 210)) * 0.8; }
        }),
        oud: buf(1.5, (d, n) => {   // a double course, plucked near the bridge (A3)
          for (const f of [220, 220.9]) { const L = Math.round(sr / f), b = new Float32Array(L); let l = 0; for (let i = 0; i < L; i++) { l += (N() - l) * 0.55; b[i] = l; } const c = b.slice(); for (let i = 0; i < L; i++) b[i] = c[i] - c[(i + L - (L * 0.17 | 0)) % L]; for (let i = 0, k = 0; i < n; i++) { const o = b[k], q = (k + 1) % L; b[k] = (o * 0.52 + b[q] * 0.48) * 0.9935; k = q; d[i] += o * 0.7 * Math.min(1, i / 60); } }
        }),
        noise: buf(4, (d, n) => { for (let i = 0; i < n; i++) d[i] = N(); }),
        roar: buf(3, (d, n) => {
          let p = 0, l = 0, b = 0; for (let i = 0; i < n; i++) {
            const t = i / sr, e = Math.min(1, t * 5) * Math.exp(-Math.max(0, t - .7) * 1.5), f = 62 - 9 * t + 7 * Math.sin(t * 23) + 5 * Math.sin(t * 61);
            p += f / sr; l += (N() - l) * (.05 + .16 * e); const saw = (p % 1) * 2 - 1, x = saw * (.6 + .4 * Math.sin(t * 190)) + l * 2.4; b += (x - b) * (.09 + .16 * e); d[i] = Math.tanh(b * 2.6 * e) * .8;
          }
        }),
        impact: buf(3.2, (d, n) => {
          let p = 0, l = 0; for (let i = 0; i < n; i++) { const t = i / sr; p += 2 * Math.PI * (28 + 90 * Math.exp(-t * 5)) / sr; l += (N() - l) * (0.02 + 0.5 * Math.exp(-t * 5)); d[i] = Math.tanh(Math.sin(p) * Math.exp(-t * 1.5) * 2.2 + l * Math.exp(-t * 2.2) * 1.5) * 0.9; }
        }),
      };
    }

    hit(name, t, g, to, rate) {
      const s = this.ctx.createBufferSource(); s.buffer = this.s[name]; if (rate) s.playbackRate.value = rate;
      const v = this.G(g, to || this.drums); s.connect(v); s.start(Math.max(0, t)); return v;
    }

    voice(type, f, t, dur, g, to, det) {
      const o = this.ctx.createOscillator(), v = this.G(0, to); o.type = type; o.frequency.value = f; o.detune.value = det || 0;
      v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + 0.004); v.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      o.connect(v); o.start(t); o.stop(t + dur + 0.02);
    }

    sing(name, t, g, slow) {
      const K = window.KumVoice; if (!K) return; const d = K.sing(name, slow), b = this.ctx.createBuffer(1, d.length, K.SR); b.copyToChannel(d, 0);
      const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.G(g, this.voiceIn)); s.start(Math.max(0, t)); this.singing.push(s); s.onended = () => { this.singing = this.singing.filter(q => q !== s); };
      const w = this.ctx.createBufferSource(); w.buffer = b; w.playbackRate.value = 0.997; w.connect(this.G(g * 0.45, this.verb)); w.start(Math.max(0, t) + 0.045); this.singing.push(w); w.onended = () => { this.singing = this.singing.filter(q => q !== w); };   // a second, distant voice
    }

    start(at, bar = 0) {
      for (const s of this.singing) { try { s.stop(); } catch { } } this.singing = [];
      if (bar < 0) for (const [b, name, g, k] of window.KumVoice?.CUES || []) if (b < 0 && b >= bar) this.sing(name, at + (b - bar) * BAR, g, k);
      this.t0 = at - bar * BAR; this.next = bar * 16;
      this.kickLP.frequency.setValueAtTime(bar < 4 ? 130 : 20000, at);
      if (bar < 4) { this.kickLP.frequency.exponentialRampToValueAtTime(900, at + (3.5 - bar) * BAR); this.kickLP.frequency.exponentialRampToValueAtTime(20000, at + (4 - bar) * BAR); }
    }
    // schedule everything up to `ahead` seconds from now
    pump(ahead = 0.25, now = this.ctx.currentTime) {
      while ((this.quiet || this.next < BARS * 16) && this.t0 + this.next * S16 < now + ahead) {
        this.step(this.next, Math.max(now, this.t0 + this.next * S16)); this.next++;
      }
    }

    /* the quiet music behind the menus and the score: a drone, a slow frame drum, a few oud notes, the singer far away */
    ambient(at) {
      this.quiet = true; this.t0 = at; this.next = 0; this.muffle.frequency.value = 5200; this.wind.gain.value = 0.035; this.windF.frequency.value = 330; this.padF.frequency.value = 480; this.acid.out.disconnect();
      const v = this.volume.gain; v.cancelScheduledValues(0); v.setValueAtTime(0, at); return this;
    }
    fade(to, sec) { const t = this.ctx.currentTime, v = this.volume.gain; v.cancelScheduledValues(t); v.setTargetAtTime(to, t, sec / 3); }
    end(sec) { this.fade(0, sec); this.done = true; setTimeout(() => { for (const s of this.singing) { try { s.stop(); } catch { } } for (const n of [this.acid.osc, ...this.chant.osc]) { try { n.stop(); } catch { } } this.volume.disconnect(); }, sec * 1400 + 200); }
    quietStep(n, t) {
      const bar = (n / 16 | 0) % 16, s = n % 16;
      if (s === 0 && bar % 4 === 0) {
        const len = BAR * 4; for (const m of [[29, 41, 48, 53], [29, 41, 46, 54], [29, 41, 48, 57], [27, 39, 46, 54]][bar / 4]) for (const d of [-7, 6]) {
          const o = this.ctx.createOscillator(), v = this.G(0, this.padF); o.type = m < 40 ? 'triangle' : 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = d; const g = m < 40 ? 0.34 : 0.10;
          v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + 2.4); v.gain.setValueAtTime(g, t + len - 1); v.gain.linearRampToValueAtTime(0, t + len + 2.2); o.connect(v); o.start(t); o.stop(t + len + 2.4);
        }
      }
      const drum = (name, g, rate) => this.hit(name, t, g, this.drums, rate).connect(this.G(0.7, this.verb));
      if (s === 0) drum('dum', bar % 2 ? 0.14 : 0.24, 0.8); if (s === 10 && bar % 2 === 0) drum('dum', 0.10, 0.86); if (s === 6 && bar % 2) drum('tek', 0.045, 0.7); if (s === 12) drum('tek', 0.06, 0.78);
      const oud = { 2: [65, , , , 66, , 69, , 70, , , , 69, , 66, ], 3: [69, , , , 66, , , , 65], 7: [72, , , , 70, , 69, , 66, , 69, , 65], 10: [, , , , 65, , 69, , 70, , 72, , 73, , 72, ], 11: [70, , , , 69, , , , 66, , , , 65], 15: [60, , , , 61, , 64, , 65] }[bar];
      if (oud?.[s]) this.hit('oud', t, s ? 0.24 : 0.32, this.oudF, Math.pow(2, (oud[s] - 12 - 57) / 12));
      if (s === 0 && bar === 4) this.sing('open', t, 0.42, 1.6); if (s === 0 && bar === 12) this.sing('aman', t, 0.36, 1.6);
    }

    step(n, t) {
      if (this.quiet) return this.quietStep(n, t);
      if (n < 0) return;   // the opening scene plays before bar 0
      const bar = n / 16 | 0, s = n % 16, beat = s / 4 | 0, on = s % 4 === 0, b8 = bar % 8;
      const beforeDrop = DROPS.includes(bar + 1), fill = b8 === 7 && !beforeDrop;

      if (has.kick(bar) && on && !(fill && beat === 3)) {
        this.hit('kick', t, 1, this.kickLP);
        const d = this.duck.gain; d.cancelScheduledValues(t); d.setValueAtTime(0.22, t); d.linearRampToValueAtTime(1, t + BEAT * 0.62);
      }
      if (fill && has.kick(bar) && s >= 13) this.hit('kick', t, 0.6, this.kickLP);
      if (has.rumble(bar) && on) this.hit('rumble', t, 0.5, this.drums, bar % 8 >= 6 && beat > 1 ? 1.0595 : 1);
      if (has.openHat(bar) && s % 4 === 2) this.hit('openHat', t, 0.34);
      if (has.hat(bar)) this.hit('hat', t, [0.2, 0.09, 0.05, 0.13][s % 4]);
      if (has.ride(bar) && s % 2 === 0) this.hit('ride', t, on ? 0.2 : 0.13);
      if (has.clap(bar) && s % 8 === 4) this.hit('clap', t, 0.42).connect(this.G(0.35, this.verb));
      if (has.perc(bar)) {
        const p = [0, 0, 0, .5, 0, 0, .8, 0, 0, .35, 0, .6, 0, 0, .9, .3][s];
        if (p) this.hit('perc', t, p * 0.3, this.drums, s === 14 ? 0.75 : s === 6 ? 1 : 1.32).connect(this.G(0.3, this.verb));
      }

      if (s === 0) for (const [b, name, g, k] of window.KumVoice?.CUES || []) if (b === bar) this.sing(name, t, g, k);
      if (has.darbuka(bar)) {   // maqsum: dum tek . tek dum . tek .
        const soft = bar >= 64 && bar < 76, roll = b8 === 7, g = soft ? 0.34 : 0.27;
        if (s === 0 || s === 8) this.hit('dum', t, g * 1.25).connect(this.G(0.18, this.verb));
        const k = roll && s > 9 ? 0.75 : [0, 0, 1, .22, 0, .25, 1, 0, 0, .3, .2, .3, 1, .2, .35, .45][s];
        if (k && !(soft && k < .5)) this.hit('tek', t + (s % 2 ? 0.008 : 0), g * k, this.drums, k < .5 ? 1.12 : 1).connect(this.G(0.22, this.verb));
      }
      if (has.oud(bar)) {
        const R = [[65, , 65, 66, 69, , 70, 69, 66, , 69, 66, 65, , , 60], [72, , 70, 69, 70, , 69, 66, 69, 66, 65, , 66, 65, 63, ], [65, , 69, 70, 72, , 73, 72, 70, , 72, 70, 69, , 66, 69], [70, 69, 66, , 69, 66, 65, , 66, 65, 63, , 65, , , ]];
        const m = R[bar % 4][s]; if (m) this.hit('oud', t, s % 4 ? 0.26 : 0.36, this.oudF, Math.pow(2, (m - 12 - 57) / 12));
      }

      if (has.acid(bar)) {
        const line = [0, 0, 12, 0, 1, null, 0, 13, 0, 12, null, 1, 0, 4, 1, null];
        const alt = [0, 12, 0, 1, 0, null, 13, 12, 0, 0, 7, null, 8, 7, 4, 1];
        const v = (bar % 4 === 3 ? alt : line)[s], a = this.acid;
        const rise = bar < 40 ? (bar - 16) / 20 : bar < 64 ? 0.45 + (bar - 40) / 40 : bar < 76 ? (bar - 70) / 6 : 0.6 + (bar - 76) / 50;
        if (v !== null) {
          const acc = s % 3 === 0, base = 180 + 900 * rise + 1500 * a.drive;
          a.osc.frequency.setTargetAtTime(mtof(41 + v), t, s % 5 === 2 ? 0.03 : 0.003);
          a.f1.Q.setTargetAtTime(11 + a.drive * 7, t, 0.02);
          a.f1.frequency.cancelScheduledValues(t); a.f1.frequency.setValueAtTime(Math.min(9000, base * (acc ? 4.6 : 2.6)), t);
          a.f1.frequency.setTargetAtTime(base * 0.7, t + 0.004, acc ? 0.075 : 0.045);
          a.f2.frequency.setTargetAtTime(1200 + 5200 * rise + 3000 * a.drive, t, 0.05);
          a.vca.gain.cancelScheduledValues(t); a.vca.gain.setTargetAtTime(acc ? 0.5 : 0.33, t, 0.002); a.vca.gain.setTargetAtTime(0, t + S16 * 0.75, 0.018);
        }
      }

      if (has.stab(bar) && [3, 6, 11].includes(s)) {
        const root = bar % 4 === 3 ? 54 : 53;
        for (const i of [0, 3, 7, 10]) this.voice('sawtooth', mtof(root + i), t, 0.2, 0.05, this.arpF, i);
      }

      if (has.arp(bar)) {
        const deg = [0, 4, 7, 12, 8, 7, 4, 1], root = [65, 65, 66, 63][(bar / 2 | 0) % 4];
        const rise = bar < 64 ? (bar - 48) / 12 : bar < 76 ? (bar - 68) / 8 : 0.55 + (bar - 84) / 30;
        if (s === 0) this.arpF.frequency.setTargetAtTime(700 + 5200 * rise, t, 0.4);
        const m = root + deg[(n * 3) % 8] - (root === 63 && (n * 3) % 8 === 1 ? 1 : 0), ac = [1, .5, .5, 1, .5, .5, 1, .5][s % 8];
        this.voice('sawtooth', mtof(m), t, 0.24, 0.2 * ac, this.arpF, -9);
        this.voice('sawtooth', mtof(m), t, 0.24, 0.2 * ac, this.arpF, 10);
        if (ac === 1) this.voice('square', mtof(m + 12), t, 0.16, 0.05, this.arpF, 0);
      }

      if (has.pad(bar) && s === 0 && bar % 2 === 0) {
        const ch = [[41, 48, 53, 60, 65], [42, 49, 54, 58, 61], [41, 48, 53, 57, 60], [39, 46, 51, 54, 58]][(bar / 2 | 0) % 4], len = BAR * 2;
        const rise = bar < 40 ? (bar - 32) / 8 : bar < 76 ? (bar - 64) / 12 : 0.6;
        this.padF.frequency.setTargetAtTime(380 + 2600 * rise * rise, t, 1);
        for (const m of ch) for (const d of [-11, 7]) {
          const o = this.ctx.createOscillator(), v = this.G(0, this.padF); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = d;
          v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(0.1, t + 0.7); v.gain.setValueAtTime(0.1, t + len - 0.3); v.gain.linearRampToValueAtTime(0, t + len + 0.5);
          o.connect(v); o.start(t); o.stop(t + len + 0.6);
        }
      }

      // lament: [step in a 4-bar phrase, midi, vowel openness]
      if (has.chant(bar)) {
        const ph = (bar % 4) * 16 + s, c = this.chant;
        const A = { 0: [60, 1], 14: [61, .8], 16: [60, 1], 24: [58, .5], 28: [57, .7], 32: [58, 1], 36: [57, .8], 40: [54, .3], 46: [57, .6], 48: [53, 1], 60: null };
        const B = { 0: [65, 1], 10: [66, .7], 12: [65, 1], 22: [61, .6], 26: [60, .9], 32: [61, .5], 35: [60, .8], 38: [58, .6], 42: [57, 1], 50: [54, .4], 54: [53, .9], 62: null };
        const p = bar % 8 < 4 ? A : B;
        if (ph in p) {
          const e = p[ph];
          if (e) {
            c.osc.forEach((o, i) => o.frequency.setTargetAtTime(mtof(e[0] - (i === 0 && bar >= 64 ? 12 : 0)), t, 0.045));
            c.vca.gain.setTargetAtTime((bar < 8 ? 0.5 : 0.8) * (window.KumVoice?.singing(bar + s / 16) ? 0.22 : 1), t, 0.09);
            const v = e[1]; [[430, 760], [820, 1200], [2350, 2650], [3300, 3500]].forEach(([a, z], i) => c.form[i].frequency.setTargetAtTime(a + (z - a) * v, t, 0.12));
          } else c.vca.gain.setTargetAtTime(0, t, 0.14);
        }
      }
      if (s === 0 && !has.chant(bar) && has.chant(bar - 1)) this.chant.vca.gain.setTargetAtTime(0, t, 0.12);

      // tension: riser, roll, one beat of silence… impact
      for (const d of DROPS) {
        if (n === (d - 4) * 16) {
          const L = BAR * 4 - BEAT, r = this.ctx.createBufferSource(); r.buffer = this.s.noise; r.loop = true;
          const v = this.G(0, this.duck), f = this.F('bandpass', 300, 1.6, v); r.connect(f); v.connect(this.G(0.4, this.verb));
          f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(8500, t + L);
          v.gain.setValueAtTime(0.001, t); v.gain.exponentialRampToValueAtTime(0.4, t + L); v.gain.linearRampToValueAtTime(0, t + L + 0.03);
          r.start(t); r.stop(t + L + 0.1);
        }
        if (bar >= d - 2 && bar < d && !(bar === d - 1 && s >= 12) && (bar === d - 1 || s % 2 === 0)) {
          const k = ((bar - d + 2) * 16 + s) / 32; this.hit('clap', t, 0.08 + 0.26 * k, this.drums, 0.9 + k * 0.7); this.hit('kick', t, 0.1 + 0.2 * k, this.drums, 1.6 + k);
        }
        if (n === d * 16) { this.hit('impact', t, 0.8).connect(this.G(0.4, this.verb)); this.hit('openHat', t, 0.6, this.verb, 0.6); }
      }
      if (n === 32 * 16 || n === 64 * 16) this.hit('impact', t, 0.5, this.drums, 0.8).connect(this.G(0.5, this.verb));
      if (n === 102 * 16) this.hit('impact', t, 0.8).connect(this.G(0.8, this.verb));
    }

    // live controls from the ride: dive = music heard through sand, drift = the acid opens up
    ride(speed01, drift01, dive01) {
      const t = this.ctx.currentTime; if (t - (this.lastRide || 0) < 0.03) return; this.lastRide = t;   // no need to queue automation on every frame
      for (const p of [this.muffle.frequency, this.wind.gain, this.windF.frequency, this.hiss.gain]) p.cancelScheduledValues(t);
      this.muffle.frequency.setTargetAtTime(20000 * Math.pow(0.014, dive01), t, 0.05);
      this.acid.drive += (drift01 - this.acid.drive) * 0.22;
      this.wind.gain.setTargetAtTime(0.03 + speed01 * 0.09, t, 0.1); this.windF.frequency.setTargetAtTime(260 + speed01 * 700, t, 0.1);
      this.hiss.gain.setTargetAtTime(drift01 * 0.13, t, 0.05);
    }
    fork() { const t = this.ctx.currentTime; [[523, .3], [1318, .16], [2217, .1], [65.4, .5]].forEach(([f, g]) => { this.voice('sine', f, t, 2.8, g, this.sfx, 0); this.voice('sine', f * 1.004, t, 2.4, g * .5, this.verb, 0); }); }
    roar() { const t = this.ctx.currentTime; this.hit('roar', t, .95, this.sfx).connect(this.G(.6, this.verb)); this.hit('impact', t, .8, this.sfx, .8); }
    whip() { const t = this.ctx.currentTime; this.hit('openHat', t, .5, this.sfx, .55); this.hit('perc', t + .16, .7, this.sfx, .6); }
    wave() { const t = this.ctx.currentTime, o = this.ctx.createOscillator(), v = this.G(0, this.sfx); o.type = 'sine'; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(29, t + .7); v.gain.setValueAtTime(.9, t); v.gain.exponentialRampToValueAtTime(.001, t + 1.3); o.connect(v); o.start(t); o.stop(t + 1.35); this.hit('impact', t, .7, this.sfx, 1.1).connect(this.G(.5, this.verb)); }
    hook() { const t = this.ctx.currentTime; this.hit('openHat', t, .3, this.sfx, .8); this.hit('perc', t + .2, .5, this.sfx, 1.6); [698, 1397].forEach(f => this.voice('sine', f, t + .2, .9, .1, this.verb, 0)); }
    orb(n) { const s = [0, 1, 4, 5, 7, 8, 10], k = Math.min(n, 20), t = this.ctx.currentTime; this.voice('triangle', mtof(65 + s[k % 7] + 12 * (k / 7 | 0)), t, .22, .085, this.echo, 0); this.voice('sine', mtof(77 + s[k % 7] + 12 * (k / 7 | 0)), t, .16, .05, this.sfx, 0); }
    alarm() { const t = this.ctx.currentTime; for (let i = 0; i < 4; i++) this.voice('square', i % 2 ? 311 : 330, t + i * .11, .1, .05, this.echo, 0); }
    thump(g = 0.6) { this.hit('impact', this.ctx.currentTime, g, this.sfx, 1.5); }
    pose(i, good) {
      const t = this.ctx.currentTime;
      if (good) [0, 7, 12].forEach((k, j) => this.voice('triangle', mtof(77 + [0, 1, 4, 7][i] + k), t + j * 0.035, 0.45, 0.16, this.echo, 0));
      else this.hit('perc', t, 0.35, this.sfx, 0.5);
    }
    gate(k) { const t = this.ctx.currentTime;[0, 4, 7, 12, 16].forEach((d, j) => this.voice('sawtooth', mtof(65 + d + Math.min(k, 7)), t + j * 0.03, 0.4, 0.05, this.verb, 0)); }
  }

  window.Kumkiran = { Track, BPM, BEAT, BAR, BARS, DROPS, has };
})();
