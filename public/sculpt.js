/* SAND DRIFTER — original models, sculpted from distance fields at load time (no downloaded assets). */
(function () {
  const { abs, max, min, sin, cos, sqrt, hypot, exp } = Math;
  const cl = (x, a, b) => x < a ? a : x > b ? b : x, ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; };
  const smax = (a, b, k) => -smin(-a, -b, k);
  const ell = (x, y, z, a, b, c) => { const k = hypot(x / a, y / b, z / c), m = hypot(x / (a * a), y / (b * b), z / (c * c)); return m < 1e-6 ? -min(a, b, c) : k * (k - 1) / m; };
  const box = (x, y, z, a, b, c, r) => { const X = abs(x) - a + r, Y = abs(y) - b + r, Z = abs(z) - c + r; return hypot(max(X, 0), max(Y, 0), max(Z, 0)) + min(max(X, Y, Z), 0) - r; };
  const cap = (x, y, z, ax, ay, az, bx, by, bz, r1, r2) => { const dx = bx - ax, dy = by - ay, dz = bz - az, t = cl(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1); return hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - r1 - (r2 - r1) * t; };
  const tor = (x, y, z, R, r) => hypot(hypot(x, y) - R, z) - r;                 // axis z
  const cyl = (x, y, z, R, h, r) => { const a = hypot(x, y) - R + r, b = abs(z) - h + r; return min(max(a, b), 0) + hypot(max(a, 0), max(b, 0)) - r; };

  // materials: colour, [roughness, metalness, glow]
  const MAT = [
    [[.055, .050, .058], [.95, 0, 0]],   // 0 coat cloth
    [[.105, .055, .032], [.62, .05, 0]], // 1 leather
    [[.085, .085, .092], [.34, .85, 0]], // 2 dark metal
    [[.50, .42, .33], [.46, .05, 0]],    // 3 ceramic plate
    [[.33, .018, .012], [.92, 0, 0]],    // 4 crimson cloth
    [[.9, .8, .7], [.4, 0, 1]],          // 5 light
    [[.24, .185, .135], [.96, 0, 0]],    // 6 linen wraps
    [[.015, .014, .016], [.18, .5, 0]],  // 7 black glass
    [[.085, .050, .034], [.55, .1, 0]],  // 8 creature shell
    [[.30, .21, .14], [.5, .05, 0]],     // 9 creature horn
    [[.40, .215, .125], [.56, 0, 0]],    // 10 skin
    [[.62, .51, .37], [.95, 0, 0]],      // 11 cream wool
    [[.030, .050, .150], [.95, 0, 0]],   // 12 indigo
    [[.80, .47, .13], [.30, .92, 0]],    // 13 gold
    [[.62, .57, .50], [.25, 0, 0]],      // 14 eye
    [[.012, .008, .007], [.35, 0, 0]],   // 15 kohl, iris, hair
    [[.44, .028, .020], [.95, 0, 0]],    // 16 madder red
    [[.150, .070, .032], [.95, 0, 0]],   // 17 brown camel hair
    [[.02, .36, .34], [.25, .1, 0]],     // 18 turquoise
    [[.052, .050, .044], [.58, .15, 0]], // 19 suit, groove
    [[.125, .112, .090], [.62, .10, 0]], // 20 suit, rib
    [[.31, .145, .062], [.36, 0, 0]],  // 21 roach shell
    [[.52, .33, .185], [.42, 0, 0]],    // 22 roach belly
    [[.23, .055, .018], [.22, 0, 0]],  // 23 roach wing
    [[1.0, .99, .97], [.12, 0, 0]],      // 24 big eye
    [[.34, .115, .025], [.15, 0, 0]],     // 25 its iris
    [[.80, .66, .38], [.35, 0, 0]],      // 26 tooth
    [[.095, .038, .018], [.5, 0, 0]],    // 27 roach spots
    [[.42, .15, .11], [.45, 0, 0]],      // 28 lips
    // the colossus: third number says what it is (0 cloth, 1 skin, 2 steel, 3 hair, 5 light, 6 leather)
    [[.075, .042, .066], [.50, 0, 6]],   // 29 suit leather
    [[.52, .295, .200], [.48, 0, 1]],    // 30 skin
    [[.50, .53, .62], [.26, 1, 2]],      // 31 steel
    [[.008, .130, .86], [.38, 0, 3]],    // 32 blue hair
    [[.10, .42, 1.0], [.2, 0, 5]],       // 33 light
    [[.112, .086, .050], [.95, 0, 0]],   // 34 hood cloth
    [[.036, .022, .026], [.60, 0, 6]],   // 35 straps, hoses
    [[.135, .125, .150], [.36, 1, 2]],   // 36 gunmetal
  ];
  let D = 0, M = 0; const U = (d, m) => { if (d < D) { D = d; M = m; } };

  // surface nets over a sparse grid
  function mesh(f, lo, hi, h) {
    const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / h) + 1), [X, Y, Z] = n, V = new Float32Array(X * Y * Z), B = 5, rad = B * h * .87 * 1.35;
    for (let c = 0; c < Z; c += B) for (let b = 0; b < Y; b += B) for (let a = 0; a < X; a += B) {
      const d = f(lo[0] + (a + 2) * h, lo[1] + (b + 2) * h, lo[2] + (c + 2) * h), far = abs(d) > rad;
      for (let k = c; k < min(c + B, Z); k++) for (let j = b; j < min(b + B, Y); j++) for (let i = a; i < min(a + B, X); i++) V[i + X * (j + Y * k)] = far ? d : f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
    }
    const id = new Int32Array(V.length).fill(-1), pos = [], idx = [], nor = [], col = [], prop = [];
    const at = (i, j, k) => i + X * (j + Y * k), C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], e = h * .6;
    for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) {
      let mask = 0; const v = C.map((c, q) => { const d = V[at(i + c[0], j + c[1], k + c[2])]; if (d < 0) mask |= 1 << q; return d; }); if (mask === 0 || mask === 255) continue;
      let x = 0, y = 0, z = 0, m = 0; for (const [a, b] of E) if ((v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]); x += C[a][0] + (C[b][0] - C[a][0]) * t; y += C[a][1] + (C[b][1] - C[a][1]) * t; z += C[a][2] + (C[b][2] - C[a][2]) * t; m++; }
      id[at(i, j, k)] = pos.length / 3; x = lo[0] + (i + x / m) * h; y = lo[1] + (j + y / m) * h; z = lo[2] + (k + z / m) * h; pos.push(x, y, z);
      let a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e); const l = hypot(a, b, c) || 1; nor.push(a / l, b / l, c / l);
      f(x, y, z); const q = MAT[M]; col.push(...q[0]); prop.push(...q[1]);
    }
    const quad = (a, b, c, d, fl) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; fl ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); };
    for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) {
      const s = V[at(i, j, k)] < 0;
      if (s !== V[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j - 1, k)], id[at(i, j, k)], !s);
      if (s !== V[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], s);
      if (s !== V[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i - 1, j, k)], id[at(i, j, k)], !s);
    }
    return { pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(col), prop: new Float32Array(prop), idx: new Uint32Array(idx) };
  }

  // merge what shares a grid cell: a third of the triangles, averaged so that it stays smooth
  function thin(m, h) {
    const n = m.pos.length / 3, map = new Map(), rep = new Uint32Array(n), cnt = [], pos = [], nor = [], col = [], prop = [], idx = []; for (let i = 0; i < n; i++) { const a = m.prop[i * 3 + 2], k = Math.floor(m.pos[i * 3] / h + 200) + 512 * (Math.floor(m.pos[i * 3 + 1] / h + 200) + 512 * (Math.floor(m.pos[i * 3 + 2] / h + 100) + 256 * (a | 0) + 2048 * ((m.nor[i * 3 + 2] > 0 ? 1 : 0) + (m.nor[i * 3] > 0 ? 2 : 0)))); let q = map.get(k); if (q === undefined) { q = cnt.length; map.set(k, q); cnt.push(0); for (const [A, B] of [[pos, m.pos], [nor, m.nor], [col, m.col]]) A.push(0, 0, 0); prop.push(m.prop[i * 3], m.prop[i * 3 + 1], a); } rep[i] = q; cnt[q]++; for (let c = 0; c < 3; c++) { pos[q * 3 + c] += m.pos[i * 3 + c]; nor[q * 3 + c] += m.nor[i * 3 + c]; col[q * 3 + c] += m.col[i * 3 + c]; } }
    for (let q = 0; q < cnt.length; q++) { const l = hypot(nor[q * 3], nor[q * 3 + 1], nor[q * 3 + 2]) || 1; for (let c = 0; c < 3; c++) { pos[q * 3 + c] /= cnt[q]; col[q * 3 + c] /= cnt[q]; nor[q * 3 + c] /= l; } }
    for (let i = 0; i < m.idx.length; i += 3) { const a = rep[m.idx[i]], b = rep[m.idx[i + 1]], c = rep[m.idx[i + 2]]; if (a !== b && b !== c && a !== c) idx.push(a, b, c); }
    return { pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(col), prop: new Float32Array(prop), idx: new Uint32Array(idx) }; }

  const fold = (a, b) => .55 * sin(a + 1.7 * sin(b)) + .3 * sin(a * 1.9 + b * 1.3 + 2) + .15 * sin(a * 4.3 - b * 2.1);

  // ── rider torso, hips at the origin
  const body = (fem, ax, x, y, z) => {
    let b = fem ? ell(x, y - .37, z, .158, .195, .108) : ell(x, y - .37, z, .185, .205, .122); b = smin(b, fem ? ell(x, y - .15, z, .112, .2, .088) : ell(x, y - .14, z, .145, .2, .1), .08); b = smin(b, fem ? ell(x, y + .015, z, .168, .125, .122) : ell(x, y + .01, z, .165, .12, .118), .07);
    b = smin(b, cap(ax, y, z, 0, .5, -.012, fem ? .16 : .185, .475, -.008, fem ? .058 : .07, fem ? .054 : .066), .06); return fem ? smin(b, ell(ax - .068, y - .365, z - .072, .068, .066, .056), .05) : b;
  };
  const torso = fem => (x, y, z) => {
    const ax = abs(x), b = body(fem, ax, x, y, z);
    const cloth = b - .012 - .0075 * fold(y * 46 + x * 9, x * 14 + z * 9) * (.35 + ss(.3, .1, y)); D = cloth; M = 0;
    // layered chest plates with a resonator set in the sternum
    const sh = abs(b - .03) - .008; const pec = max(sh, -(z - .01), y - .505 + ax * .25, .265 - y + ax * .28, .013 - ax); U(smax(pec, -(abs(y - .385 - ax * .18) - .003), .006), 3);
    U(max(abs(b - .026) - .007, -(z - .03), y - .25 + ax * .3, .165 - y + ax * .2, abs(ax) - .1), 3);
    U(cyl(x, y - .385, z - .147, .052, .02, .006), 2); U(tor(x, y - .385, z - .168, .036, .006), 5); U(tor(x, y - .385, z - .168, .018, .005), 5);
    // back: spine plates and a twin-driver resonator pack
    for (let i = 0; i < 4; i++) U(box(x, y - .06 - i * .052, z + .118 + i * .004, .042 - i * .003, .021, .016, .008), 3);
    let pk = box(x, y - .385, z + .165, .135 - abs(y - .385) * .22, .125, .05, .022); pk = smax(pk, -(abs(x) - .006), .01); U(pk, 2);
    for (const s of [1, -1]) {
      const X = x - s * .066, Y = y - .405, Z = z + .215; let c = cyl(X, Y, Z, .058, .02, .008); c = smax(c, -(hypot(X, Y) * .8 - .042 - (Z + .02) * .6 > 0 ? 1 : ell(X, Y, Z + .03, .046, .046, .03)), .004); U(c, 3); U(ell(X, Y, Z + .004, .018, .018, .012), 2); U(tor(X, Y, Z + .014, .05, .0042), 5);
      U(cap(ax, y, z, .11, .47, -.15, .15, .60, -.17, .013, .007), 2); U(cap(ax, y, z, .15, .60, -.17, .15, .615, -.171, .011, .011), 5);
    }
    for (let i = 0; i < 3; i++) U(box(x, y - .305 + i * .017, z + .214, .07, .004, .008, .003), i === 1 ? 5 : 2);
    // straps, belt, pouches
    U(max(abs(b - .031) - .006, abs(y - .38 - x * .95) - .017), 1); U(max(abs(b - .026) - .006, abs(ax - .118) - .015, .28 - y), 1);
    U(max(abs(b - .026) - .009, abs(y - .035 + .02 * sin(x * 9)) - .026), 1); U(box(x, y - .035, z - .143, .034, .026, .012, .006), 2); U(tor(x, y - .035, z - .155, .014, .004), 5);
    U(max(abs(b - .034) - .006, abs(y + .02 - x * .35) - .013), 1);
    U(box(x - .165, y + .012, z - .03, .022, .042, .036, .012), 1); U(box(x + .168, y + .01, z + .01, .024, .05, .042, .012), 1); U(box(x + .172, y - .005 , z + .01, .024, .006, .044, .004), 2);
    // draped cowl
    const r = hypot(x, z + .005), a = Math.atan2(z, x), dy = y - .555 - .018 * sin(a * 2 + .6) - .022 * cos(a + 1.57);
    let cw = hypot(r - .112, dy * .82) - .052 - .012 * fold(dy * 62 + a * 2.2, a * 3); cw = smin(cw, hypot(r - .142, (dy + .05) * .9) - .034 - .008 * fold(dy * 70 - a * 3, a * 2 + 1), .02); U(cw, 4);
    return D * .8;
  };
  // ── the bedouin: thobe, waistcoat, woven belt; a khanjar in it
  const check = (a, b) => sin(a) * sin(b) > .12;
  const robe = (x, y, z) => {
    const ax = abs(x), b = body(false, ax, x, y, z); D = b - .018 - .010 * fold(y * 24 + x * 11, x * 17 + z * 11) * (.5 + ss(.3, .05, y)); M = 11;
    const front = z > .02;
    {
      const vest = max(abs(b - .036) - .010, .075 - y, front ? .062 + max(0, .42 - y) * .10 - ax : -1); U(vest, 17); if (front) U(max(abs(b - .045) - .004, abs(ax - .070 - max(0, .42 - y) * .10) - .008, .078 - y), 13);
      U(max(abs(b - .050) - .006, abs(y - .33 - x * .95) - .021), 1); for (let i = -3; i < 4; i++) if (front) U(max(abs(b - .058) - .010, hypot((x - i * .034) * 1.3, y - .33 - i * .0323) - .013), i % 2 ? 13 : 1);
      U(max(abs(b - .044) - .011, abs(y - .04) - .046), sin(y * 210) > .35 ? 11 : sin(ax * 120) * sin(y * 105) > .3 ? 17 : 16);
      U(cap(x, y, z, .0, .055, .178, .035, -.045, .178, .024, .020), 13); U(cap(x, y, z, .035, -.045, .178, .092, -.066, .160, .020, .007), 13); U(cap(x, y, z, -.004, .075, .178, -.022, .150, .172, .013, .016), 1); U(cap(x, y, z, .004, .052, .180, -.002, .072, .180, .028, .024), 18);
    }
    U(box(x - .172, y + .03, z - .02, .028, .055, .042, .014), 1); U(box(x - .186, y + .012, z - .02, .018, .03, .046, .006), 17);
    // the head cloth falls in a drape around the neck and down the chest
    const r = hypot(x, z + .005), a = Math.atan2(z, x), dy = y - .555 - .018 * sin(a * 2 + .6) - .026 * cos(a + 1.57); let cw = hypot(r - .108, dy * .8) - .050 - .012 * fold(dy * 50 + a * 2.2, a * 3); cw = smin(cw, hypot(r - .146, (dy + .055) * .8) - .036 - .009 * fold(dy * 56 - a * 3, a * 2 + 1), .025);
    cw = smin(cw, max(abs(b - .058 - .006 * fold(y * 30, x * 30)) - .008, .30 + ax * 1.1 - y, y - .55, -z), .02);
    U(cw, check(a * 13, y * 125) ? 16 : 11); return D * .72;
  };
  // ── head, neck joint at the origin
  function head(x, y, z) {
    const ax = abs(x), Y = y - .155; D = ell(x, Y, z - .012, .088, .122, .1); M = 7;                          // glass face
    let hood = ell(x, Y - .012, z + .012, .121, .15, .138); hood = smin(hood, cap(x, y, z, 0, .06, -.045, 0, .2, -.085, .1, .085), .05); hood = smin(hood, ell(x, y - .275, z - .045, .05, .035, .075), .05);
    hood += -.006 * fold(y * 34 + z * 30, ax * 26 + z * 12); const open = ell(x, Y - .008, z - .115, .083 + .01 * Y, .118, .1); hood = smax(hood, -open, .018); U(hood, 0);
    U(max(abs(hood + .001) - .006, abs(open) - .008), 4);
    // mask: brow, visor slit, respirator jaw
    const f = ell(x, Y, z - .012, .092, .126, .106); U(max(abs(f) - .006, -(z - .03), Math.max(.035 - (Y), -1) , ax - .08), 3); U(max(abs(f - .002) - .008, -(z - .04), Y + .006 + ax * .25, -(Y + .115), ax - .066), 3);
    U(smax(cap(x, y, z, 0, .195, .108, 0, .262, .085, .012, .008), 0 * x - 1, .01), 2); U(max(abs(f - .003) - .004, -(z - .05), abs(Y - .016 - ax * .12) - .0065, ax - .072), 5);
    U(box(x, Y + .075, z - .112, .026, .026, .018, .008), 2); for (let i = -1; i < 2; i++) U(box(x - i * .015, Y + .075, z - .13, .0035, .018, .004, .002), 1);
    U(cyl(ax - .05, Y + .083, z - .092, .017, .02, .005), 2);
    // speaker cans over the hood
    const cx = ax - .132, R = hypot(y - .165, z + .008); const can = Math.max(R - .05, abs(cx) - .02); U(can - .006, 2); U(hypot(R - .036, cx - .026) - .0045, 5); U(max(R - .024, abs(cx - .02) - .01) - .003, 3);
    U(max(abs(hypot(x, y - .165) - .15) - .007, abs(z + .008) - .014, .165 - y), 2); U(cap(ax, y, z, .14, .21, -.02, .15, .33, -.075, .009, .003), 2);
    return D * .8;
  }
  // ── robot woman: the same mask, slimmer, with a plaited cable down the back
  const headF = (x, y, z) => { const k = 1.07; let d = head(x * k, (y - .155) * k + .155, z * k) / k; D = d; for (let i = 0; i < 9; i++) { const t = i / 8, sw = .012 * (i % 2 ? 1 : -1); U(ell(x - sw, y - .275 + t * .36, z + .125 + .045 * sin(t * 3), .030 - t * .010, .030, .026 - t * .008), i % 4 === 3 ? 4 : 0); } U(cyl(x, y - .285, (z + .118), .036, .012, .005), 2); return D; };
  // ── bedouin head: skin, kohl and a wrapped cloth that leaves only the eyes
  const headB = (x, y, z) => {
    const ax = abs(x), Y = y - .155, w = .086;
    let f = ell(x, Y, z - .008, w, .120, .098); f = smin(f, cap(x, y, z, 0, .186, .096, 0, .146, .116, .009, .015), .022); f = smin(f, cap(ax, y, z, .012, .205, .096, .054, .203, .080, .011, .008), .018); f = smax(f, -ell(ax - .034, y - .181, z - .106, .021, .013, .017), .012);
    D = f; M = 10;
    const bw = abs(y - .205 + abs(ax - .036) * .16) - .0058; if (ax > .014 && ax < .060 && bw < 0) { D -= .0015; M = 15; }
    const lid = hypot((ax - .034) / .0235, (y - .1805 + (ax - .034) * -.12) / .0105); if (z > .05 && lid < 1.30) M = 15;            // kohl
    U(ell(ax - .034, y - .180, z - .084, .021, .0125, .0165), hypot(ax - .034, y - .1815) < .0098 || y > .1868 ? 15 : 14); if (y > .1855) U(ell(ax - .034, y - .1835, z - .083, .0235, .0125, .0190), y < .1885 ? 15 : 10);   // iris, heavy lid
    // veil across the nose
    const vf = ell(x, Y + .005, z - .012, w + .010, .124, .112), top = .166 - ax * .12; let veil = max(abs(vf - .005 - .004 * fold(y * 44 + ax * 20, x * 26)) - .006, y - top, -(z - .01)); veil = smin(veil, max(abs(ell(x, y - .01, z - .03, .098, .12, .10)) - .010, y - .09, -(z - .02)), .03);
    U(veil, check(x * 125, y * 125) ? 16 : 11);
    // the cloth over the head and down the neck
    let h = ell(x, Y - .016, z + .014, w + .032, .142, .134); h = smin(h, cap(x, y, z, 0, .13, -.055, 0, -.035, -.085, .108, .125), .06); h -= .006 * fold(y * 30 + z * 24, ax * 24 + z * 14);
    const open = ell(x, Y - .012, z - .122, w + .001, .078, .105); h = smax(h, -open, .012); h = smax(h, -(f - .004), .004);
    U(h, check(Math.atan2(x, z + .02) * 13, y * 125 + z * 60) ? 16 : 11);
    for (const o of [0, .021]) { const Q = y - .247 - o + (z + .014) * -.16; U(hypot(abs(h - .003), Q) - .0105 - .0015 * sin(Math.atan2(x, z) * 60), 15); }   // agal
    return D * .7;
  };
  const armB = s => (x, y, z) => {
    x *= s; const k = 1; let c = cap(x, y, z, 0, 0, 0, 0, -.3, 0, .066 * k, .048 * k); c = smin(c, cap(x, y, z, 0, -.3, 0, 0, -.57, .004, .049 * k, .031 * k), .03); D = c; M = 10;
    // wide sleeve, open at the forearm
    let sl = cap(x, y, z, 0, 0, 0, 0, -.28, -.004, .084 * k, .080 * k); sl = smin(sl, cap(x, y, z, 0, -.28, -.004, 0, -.44, -.022, .078 * k, .108 * k), .04); sl -= .010 * fold(y * 34 + x * 16, z * 22 + x * 10); sl = max(sl, -.43 - y + z * .25, -(sl + .016) - 3 * max(0, y + .34)); const hem = y - z * .25 < -.398;
    U(sl, hem ? 17 : 11);
    { U(max(abs(c - .008) - .007, abs(y + .50) - .058), 1); for (const q of [-.455, -.545]) U(max(abs(c - .015) - .004, abs(y - q) - .007), 13); }
    U(max(abs(ell(x, y - .012, z, .108, .095, .104)) - .008, .010 - y - max(0, x) * .5), 17);
    let g = box(x, y + .625, z - .004, .019 * k, .038, .034 * k, .016); for (let i = 0; i < 4; i++) { const Y = -.597 - i * .0185, r = (.0102 - abs(i - 1.3) * .0007); g = smin(g, cap(x, y, z, .018, Y, .03, -.012, Y - .002, .052, r, r), .006); g = smin(g, cap(x, y, z, -.012, Y - .002, .052, -.034, Y, .028, r, r * .9), .006); }
    g = smin(g, cap(x, y, z, .004, -.592, -.01, -.03, -.585, .022, .012, .010), .01); U(g, 10); return D * .72;
  };
  const legB = s => (x, y, z) => {
    x *= s; let c = cap(x, y, z, 0, .02, 0, 0, -.42, .006, .118, .102); c = smin(c, cap(x, y, z, 0, -.44, 0, 0, -.60, -.004, .100, .078), .05); D = c - .012 * fold(y * 26 + x * 12, z * 15 + x * 10); M = 6;   // sirwal
    const bt = cap(x, y, z, 0, -.60, -.004, 0, -.86, -.008, .070, .056); U(max(bt, y + .575) - .003 * abs(sin(y * 60)), 1); for (const q of [-.60, -.70, -.80]) U(max(abs(bt - .006) - .005, abs(y - q + z * .25) - .013), 6); U(max(abs(bt - .008) - .005, abs(y + .585) - .010), 13);
    let ft = box(x, y + .895, z - .045, .050 - .12 * max(0, z - .1), .036, .135, .03); ft = smin(ft, cap(x, y, z, 0, -.85, -.01, 0, -.885, .08, .055, .036), .04); ft = smin(ft, cap(x, y, z, 0, -.895, .150, 0, -.855, .198, .024, .009), .03); U(ft, 1); U(box(x, y + .935, z - .035, .054, .010, .138, .008), 17); return D * .72;
  };
  // ── desert walker, woman: a ribbed water-saving suit, cream hood and short mantle, canisters on the belt
  const suit = (d, w, k, h = .004) => { const q = Math.sin(w * k); D = d - h * abs(q); M = abs(q) > .55 ? 20 : 19; };
  const walkT = (x, y, z) => {
    const ax = abs(x), b = body(true, ax, x, y, z), a = Math.atan2(x, z + .02);
    if (y > .27 + ax * .5 || z < -.02 && y > .3) suit(b - .010, y - ax * .55, 62, .003); else suit(b - .008, a + (y - .1) * sin(a) * .8, 9);
    if (z > 0) U(max(abs(b - .018) - .006, abs(y - .272 - ax * .5) - .008), 1);
    for (const o of [.055, -.055]) U(max(abs(b - .017) - .005, abs(ax - .098 - o * .3 - (y - .2) * .12) - .006, .08 - y, y - .27), 1);
    const nk = cap(x, y, z, 0, .48, -.01, 0, .63, .004, .066, .057); U(nk - .005 * abs(sin(y * 135)), abs(sin(y * 135)) > .5 ? 20 : 19); U(cyl(x, y - .455, z - .112, .018, .010, .004), 13);
    // belts, buckles, canisters, a rolled cloth
    U(max(abs(b - .022) - .008, abs(y - .055) - .017), 1); U(max(abs(b - .026) - .008, abs(y - .005 + x * .22) - .015), 1); U(box(x, y - .055, z - .137, .026, .022, .008, .005), 13); U(box(x - .01, y - .003, z - .150, .022, .018, .008, .005), 2);
    for (let i = 0; i < 3; i++) { const t = .55 + i * .50, X = sin(t) * .185, Z = cos(t) * .150, q = cap(x, y, z, X, .010 - i * .012, Z, X * 1.05, -.070 - i * .012, Z * 1.05, .027, .024); U(q, abs(y + .03 + i * .012) < .008 ? 2 : 3); }
    let roll = ell(x + .165, y + .010, z - .045, .060, .075, .085) - .008 * fold(y * 50, z * 40); roll = smin(roll, ell(x + .190, y + .085, z - .03, .034, .080, .050) - .006 * fold(y * 20, z * 70), .03); U(roll, 11);
    // hood gathered round the neck, short mantle open over the breast
    const r = hypot(x, z + .005), A = Math.atan2(z, x), dy = y - .550 - .020 * sin(A * 2 + .6) - .040 * cos(A + 1.57); let cw = hypot(r - .112, dy * .75) - .034 - .010 * fold(dy * 46 + A * 2, A * 3);
    const vee = z > 0 ? .030 + (.56 - y) * .62 - ax : -1, hem = .385 + .05 * ss(.10, .2, ax) - .012 * sin(A * 5); let mt = max(abs(b - .036 - .007 * fold(y * 22 + x * 8, A * 5)) - .008, hem - y, y - .56, vee); const edge = min(y - hem, z > 0 ? -vee : 1) < .013; cw = smin(cw, mt, .018); U(cw, edge && mt < .01 && y < .52 ? 17 : 11);
    U(cap(x, y, z, -.055, .49, .125, -.035, .40, .140, .0045, .0045), 13);
    return D * .72; };
  const walkH = (x, y, z) => {
    const ax = abs(x), Y = y - .155, w = .080;
    let f = ell(x, Y, z - .008, w, .118, .097); f = smin(f, ell(x, y - .075, z - .045, .045, .038, .050), .035); f = smin(f, ell(ax - .042, y - .150, z - .058, .026, .022, .026), .04); f = smin(f, cap(x, y, z, 0, .186, .096, 0, .146, .117, .008, .0125), .020); f = smax(f, -ell(ax - .033, y - .181, z - .107, .021, .013, .017), .012);
    f = smin(f, ell(x, y - .116, z - .096, .022, .0075, .012), .008); f = smin(f, ell(x, y - .105, z - .095, .019, .0075, .012), .008); D = f; M = 10; if (z > .06 && hypot(x / .027, (y - .1105) / .0125) < 1) { M = abs(y - .1110 - ax * .05) < .0016 ? 15 : 28; }
    if (z > .05 && hypot((ax - .033) / .0235, (y - .1805) / .0115) < 1.25) M = 15;
    U(ell(ax - .033, y - .180, z - .083, .021, .0125, .0165), hypot(ax - .033, y - .1815) < .0098 || y > .1868 ? 15 : 14); if (y > .1855) U(ell(ax - .033, y - .1835, z - .082, .0235, .0125, .0190), y < .1885 ? 15 : 10);
    // half mask: brow, bridge of the nose, cheek straps
    const sh = abs(f - .0035) - .0036, brow = max(sh, .2075 + ax * .06 - y, y - .236, .02 - z), nose = max(sh, ax - .0095 - max(0, .172 - y) * .42, .133 - y, y - .225, .05 - z), chk = max(sh, abs(y - .143 - ax * .10) - .0060, .014 - ax, -z); U(min(brow, nose, chk), 11); U(max(abs(f - .009) - .003, abs(y - .216 - ax * .10) - .003, .04 - z), 13); U(ell(ax - .062, y - .150, z - .070, .010, .010, .010), 13);
    U(max(abs(ell(x, Y - .012, z + .004, w + .010, .128, .108)) - .008, z > .02 ? .232 - y + ax * -.1 : -1, .05 - y), 19);                       // close cap
    let h = ell(x, Y - .022, z + .020, w + .050, .152, .146); h = smin(h, cap(x, y, z, 0, .20, -.07, 0, .245, -.135, .10, .055), .06); h = smin(h, cap(x, y, z, 0, .12, -.055, 0, -.030, -.080, .118, .120), .06); h -= .008 * fold(y * 24 + z * 20, ax * 20 + z * 12);
    const open = ell(x, Y - .008, z - .135, w + .026, .120, .150); h = smax(h, -open, .014); h = smax(h, -(f - .016), .006); U(h, open < .012 && z > .02 ? 17 : 11);
    return D * .7; };
  const walkA = s => (x, y, z) => {
    x *= s; let c = cap(x, y, z, 0, 0, 0, 0, -.3, 0, .060, .044); c = smin(c, cap(x, y, z, 0, -.3, 0, 0, -.57, .004, .046, .031), .03); const a = Math.atan2(x, z);
    if (y > -.27) suit(c - .008, a, 5); else suit(c - .009, y, 74, .004); U(max(abs(ell(x - .004, y + .300, z + .014, .056, .060, .058)) - .006, z + .008), 2); U(max(c - .016, abs(y + .345) - .010), 1); U(max(c - .016, abs(y + .555) - .014), 1); U(cap(x, y, z, .047, -.02, .02, .042, -.33, .022, .006, .006), 13);
    // the mantle over the shoulder
    const e = ell(x - .002, y + .012, z, .085, .128, .088) - .005 * fold(y * 24 + x * 8, z * 20); U(max(abs(e) - .008, -.085 - y - max(0, x) * .4, -(x + .055)), y < -.072 - max(0, x) * .4 ? 17 : 11);
    let g = box(x, y + .625, z - .004, .0165, .038, .030, .015); for (let i = 0; i < 4; i++) { const Y = -.597 - i * .0185, q = .0089 - abs(i - 1.3) * .0007; g = smin(g, cap(x, y, z, .018, Y, .03, -.012, Y - .002, .052, q, q), .006); g = smin(g, cap(x, y, z, -.012, Y - .002, .052, -.034, Y, .028, q, q * .9), .006); } g = smin(g, cap(x, y, z, .004, -.592, -.01, -.03, -.585, .022, .012, .010), .01); U(g, 10); return D * .72; };
  const walkL = s => (x, y, z) => {
    x *= s; let c = cap(x, y, z, 0, .02, 0, 0, -.42, .006, .098, .060); c = smin(c, ell(x, y + .16, z, .092, .20, .095), .05); c = smin(c, cap(x, y, z, 0, -.44, 0, 0, -.82, -.012, .058, .042), .04); c = smin(c, ell(x, y + .565, z + .022, .056, .12, .056), .04); const a = Math.atan2(x, z);
    if (y > -.40) suit(c - .006, a + y * .5, 7); else suit(c - .006, a - y * 1.2, 4, .003); for (const q of [-.10, -.335]) U(max(abs(c - .010) - .006, abs(y - q - z * .3) - .009), 1);
    U(max(abs(ell(x, y + .445, z - .014, .066, .076, .072)) - .008, .016 - z), 2); U(max(abs(ell(x, y + .445, z - .020, .044, .046, .076)) - .007, .036 - z), 3); U(max(abs(c - .016) - .005, abs(ax_(x) - .012) - .004, abs(y + .66) - .13, -z), 1);
    let ft = box(x, y + .893, z - .045, .046 - .1 * max(0, z - .1), .032, .128, .028); ft = smin(ft, cap(x, y, z, 0, -.83, -.01, 0, -.882, .075, .048, .032), .04); U(ft, 19); for (const q of [.035, .095]) U(max(abs(ft - .006) - .006, abs(z - q) - .012, -.915 - y), 1); U(max(abs(c - .010) - .007, abs(y + .825) - .012), 1); U(box(x, y + .935, z - .040, .056, .012, .144, .010), 1); return D * .72; };
  const ax_ = abs;
  // ── the cockroach suit: goggle eyes, two teeth, belly plates, wing cases and a spare pair of arms
  const spots = (x, y, z, q) => sin(x * 41 + 2 * sin(y * 23)) * sin(y * 47 + 2 * sin(z * 31 + x * 19)) * sin(z * 37 + 1.7 * sin(x * 29) + y * 11) > q;
  const roachT = (x, y, z) => {
    const ax = abs(x); let b = ell(x, y - .23, z, .200, .37, .135); b = smin(b, ell(x, y - .02, z, .175, .16, .125), .08); D = b; M = 21;
    const t = (y + .125) / .128, i = Math.floor(t), v = (t - i - .5) * .128; if (i >= 0 && i < 5) { let p = smax(abs(b - .010) - .017, abs(ax - .086) - .078, .020); p = smax(p, abs(v) - .056, .020); p = smax(p, -(z - .005), .02); U(p, spots(x * .9, y, z, .34) ? 27 : 22); }
    for (let k = 0; k < 3; k++) U(tor(x, (z + .0) * 1.05, y - .540 - k * .022, .088 - k * .006, .017), 21);
    const wx = ax - .105 - (.5 - y) * .06, w = max(ell(wx, y - .045, z + .165 + abs(wx) * .25, .135, .56, .042), -ax + .004); U(w - .0025 * sin(wx * 150) * ss(.5, .2, y), 23);
    U(smin(cap(ax, y, z, .175, .27, .055, .295, .165, .115, .026, .019), cap(ax, y, z, .295, .165, .115, .225, .055, .215, .021, .010), .012), 21); U(ell(ax - .295, y - .165, z - .115, .024, .024, .024), 27);
    U(ell(ax - .180, y - .28, z - .05, .036, .036, .036), 27); return D * .72; };
  const roachH = (x, y, z) => {
    const ax = abs(x); let h = ell(x, y - .205, z, .158, .172, .142); h = smin(h, ell(x, y - .105, z - .012, .152, .105, .135), .07); h = smin(h, ell(x, y - .150, z - .080, .095, .070, .085), .06); h = smin(h, ell(ax - .062, y - .325, z - .055, .05, .022, .05), .03);
    const my = .098 + ax * ax * 3.6, mw = .0150 * (1 - (ax / .118) * (ax / .118)), mouth = z > .02 && ax < .118 && abs(y - my) < mw; D = h; M = spots(x * 1.3, y * 1.3, z, .30) ? 27 : ax * 1.2 + (y - .2) > .11 || z < 0 ? 21 : 22;
    if (mouth) { D = h + .012 * (1 - abs(y - my) / mw); M = 15; } U(max(abs(h - .003) - .003, abs(abs(y - my + .003) - .0185) - .004, ax - .112, -(z - .03)), 21);
    for (const [X, w, l] of [[-.030, .0150, .0100], [.026, .0180, .0115]]) U(max(abs(h - .001) - .007, abs(x - X) - w, abs(y - my - mw + l * .8) - l * .8, -z), 26);
    const E = hypot(ax - .070, y - .252, z - .098), px = hypot(ax - .064, y - .250); U(E - .066, z > .10 && px < .0140 ? 15 : z > .10 && px < .0250 ? 25 : 24);
    U(max(abs(E - .069) - .006, .289 - y - (z - .1) * .10 - (ax - .07) * .22), 21); U(max(abs(E - .068) - .006, y - .206 + (z - .1) * .1), 21); U(max(abs(E - .073) - .005, y - .190), 27);
    return D * .72; };
  const roachA = s => (x, y, z) => {
    x *= s; D = cap(x, y, z, 0, .01, 0, 0, -.265, 0, .062, .046); M = 21; U(ell(x, y + .295, z, .046, .046, .046), 27); U(cap(x, y, z, 0, -.325, 0, 0, -.545, .004, .046, .032), 21); U(ell(x, y - .010, z, .078, .068, .078), 21); U(ell(x, y + .565, z, .034, .026, .034), 27);
    let g = box(x, y + .625, z - .004, .021, .038, .036, .017); for (let i = 0; i < 4; i++) { const Y = -.597 - i * .0185; g = smin(g, cap(x, y, z, .018, Y, .03, -.012, Y - .002, .052, .0108, .0108), .006); g = smin(g, cap(x, y, z, -.012, Y - .002, .052, -.034, Y, .028, .0108, .0098), .006); } U(smin(g, cap(x, y, z, .004, -.592, -.01, -.03, -.585, .022, .013, .011), .01), 22); return D * .78; };
  const roachL = s => (x, y, z) => {
    x *= s; D = cap(x, y, z, 0, .02, 0, 0, -.40, .006, .098, .060); M = 21; U(ell(x, y + .445, z, .060, .056, .060), 27); U(cap(x, y, z, 0, -.485, 0, 0, -.82, -.010, .060, .040), 21); for (const q of [-.56, -.66, -.76]) U(max(abs(D - .002) - .004, abs(y - q) - .006), 27);
    let ft = box(x, y + .898, z - .055, .062, .040, .145, .034); ft = smin(ft, cap(x, y, z, 0, -.83, -.01, 0, -.885, .08, .052, .044), .04); U(ft, 23); U(box(x, y + .938, z - .055, .064, .010, .150, .008), 27); return D * .78; };
  // hairs and feelers: bent, tapering tubes in the same vertex format → [root, bend, tip, radius, material]
  function tubes(list) {
    const pos = [], nor = [], col = [], prop = [], idx = []; for (const [a, b, c, R, m] of list) { const n = 10, K = 6, o = pos.length / 3; let u = [0, 0, 1]; for (let i = 0; i <= n; i++) {
      const t = i / n, p = [0, 1, 2].map(k => (1 - t) * (1 - t) * a[k] + 2 * t * (1 - t) * b[k] + t * t * c[k]), d = [0, 1, 2].map(k => 2 * (1 - t) * (b[k] - a[k]) + 2 * t * (c[k] - b[k])), l = hypot(...d) || 1, T = d.map(q => q / l); if (abs(T[2]) > .9) u = [1, 0, 0]; else u = [0, 0, 1];
      let A = [T[1] * u[2] - T[2] * u[1], T[2] * u[0] - T[0] * u[2], T[0] * u[1] - T[1] * u[0]]; const q = hypot(...A); A = A.map(e => e / q); const B = [T[1] * A[2] - T[2] * A[1], T[2] * A[0] - T[0] * A[2], T[0] * A[1] - T[1] * A[0]], r = R * (1 - t * .85) * (i === 1 && R > .006 ? 1.35 : 1);
      for (let j = 0; j < K; j++) { const w = j / K * 6.2832, N = [0, 1, 2].map(k => A[k] * cos(w) + B[k] * sin(w)); pos.push(...p.map((e, k) => e + N[k] * r)); nor.push(...N); col.push(...MAT[m][0]); prop.push(...MAT[m][1]); if (i < n) { const a0 = o + i * K + j, a1 = o + i * K + (j + 1) % K; idx.push(a0, a1, a0 + K, a1, a1 + K, a0 + K); } } } }
    return { pos, nor, col, prop, idx }; }
  const join = (m, t) => { const n = m.pos.length / 3, cat = (a, b) => { const o = new Float32Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; }, ix = new Uint32Array(m.idx.length + t.idx.length); ix.set(m.idx); t.idx.forEach((v, i) => ix[m.idx.length + i] = v + n); return { pos: cat(m.pos, t.pos), nor: cat(m.nor, t.nor), col: cat(m.col, t.col), prop: cat(m.prop, t.prop), idx: ix }; };
  const feelers = () => { const L = []; for (const s of [1, -1]) { L.push([[s * .058, .340, .02], [s * .085, .60, .06], [s * .235, .78, -.10], .0095, 23]);
      for (let i = 0; i < 9; i++) { const a = .25 + i * .15, y = .045 + i * .009 + (i % 2) * .014, X = s * sin(a) * .148, Z = .012 + cos(a) * .135; L.push([[X * .93, y, Z * .93], [X * 1.10, y - .006, Z * 1.10], [X * 1.22, y - .022, Z * 1.20], .0026, 15]); }
      for (let i = 0; i < 5; i++) { const X = s * (.02 + i * .032), y = .372 - i * i * .0045; L.push([[X, y - .012, .01 - i * .008], [X * 1.08, y + .020, .01], [X * 1.3, y + .040, -.01], .0028, 15]); } } return tubes(L); };
  const limbHair = (n, y0, y1, r) => tubes(Array.from({ length: n }, (_, i) => { const a = i * 2.4, y = y0 + (y1 - y0) * i / n, X = sin(a), Z = cos(a); return [[X * r * .8, y, Z * r * .8], [X * r * 1.6, y - .004, Z * r * 1.6], [X * r * 2.1, y - .022, Z * r * 2.1], .0030, 15]; }));
  // ── arm, shoulder at the origin; s = +1 left, −1 right
  const arm = s => (x, y, z) => {
    x *= s; const t = cl(-y / .62, 0, 1); let c = cap(x, y, z, 0, .0, 0, 0, -.3, 0, .073, .052); c = smin(c, cap(x, y, z, 0, -.3, 0, 0, -.56, .004, .054, .036), .03);
    D = c - .006 - .006 * fold(y * 52 + x * 14, z * 24 + x * 11) * ss(-.02, -.12, y) * (1 - .4 * ss(-.1, -.2, y)); M = 0;
    U(max(c - .004 - .004 * abs(sin(y * 105 + x * 16 + z * 9)), y + .355, -.60 - y), 6);                                 // wraps
    U(max(abs(c - .017) - .006, y + .385, -.545 - y, .012 - x + abs(z) * .35), 3); U(max(abs(c - .022) - .004, abs(y + .46) - .05, abs(z) - .004, -x), 5);                              // bracer
    for (const q of [-.4, -.53]) U(max(abs(c - .02) - .005, abs(y - q) - .009), 1);
    U(max(abs(ell(x - .008, y + .305, z + .018, .064, .07, .066)) - .007, z + .012), 3);                               // elbow
    // layered pauldron, heavier on the left
    const k = s > 0 ? 1.16 : .92; for (let i = 0; i < (s > 0 ? 4 : 3); i++) { const Y = y - .035 + i * .047, X = x - .018 - i * .006; U(max(abs(ell(X, Y, z, (.105 + i * .004) * k, .085 * k, (.105 - i * .004) * k)) - .006, -(Y - .004 + (x < 0 ? -x * .8 : 0)), -(x + .035)), i === 1 ? 2 : 3); }
    if (s > 0) for (let i = 0; i < 3; i++) U(cap(x, y, z, .07 + i * .012, .1 - i * .035, -.03 - i * .012, .12 + i * .025, .155 - i * .04, -.085 - i * .02, .018, .003), 9);
    // glove, closed on a handle
    let g = box(x, y + .625, z - .004, .021, .04, .036, .016); for (let i = 0; i < 4; i++) { const Y = -.597 - i * .0185, r = .0105 - abs(i - 1.3) * .0007; g = smin(g, cap(x, y, z, .018, Y, .03, -.012, Y - .002, .052, r, r), .008); g = smin(g, cap(x, y, z, -.012, Y - .002, .052, -.034, Y, .028, r, r * .9), .008); }
    g = smin(g, cap(x, y, z, .004, -.592, -.01, -.03, -.585, .022, .013, .011), .01); U(g, 1); U(box(x - .022, y + .622, z - .008, .006, .026, .026, .004), 2); U(max(c - .016, abs(y + .575) - .012), 1);
    return D * .8;
  };
  // ── leg, hip at the origin
  const leg = s => (x, y, z) => {
    x *= s; let c = cap(x, y, z, 0, .02, 0, 0, -.42, .006, .1, .066); c = smin(c, cap(x, y, z, 0, -.44, 0, 0, -.8, -.012, .068, .05), .04);
    D = c - .012 * ss(-.05, -.3, y) - .009 * fold(y * 40 + x * 12, z * 17 + x * 9) * (.5 + ss(-.3, -.42, y) * ss(-.66, -.5, y)); M = 0;
    U(max(abs(c - .022) - .007, y + .1 , -.31 - y, .02 - x + abs(z) * .3), 3); U(max(abs(c - .03) - .005, abs(y + .2) - .012), 1); U(max(abs(c - .03) - .005, abs(y + .285) - .010), 1); // thigh plate
    U(max(abs(ell(x, y + .45, z - .02, .074, .082, .078)) - .008, .018 - z), 3); U(max(abs(ell(x, y + .45, z - .024, .05, .054, .084)) - .008, .04 - z), 2);
    const bt = min(cap(x, y, z, 0, -.62, -.004, 0, -.86, -.008, .07, .056), 9); U(max(bt, y + .6) - .004 * abs(sin(y * 60)), 1);
    U(max(abs(bt - .014) - .007, y + .555, -.83 - y, .012 - z), 3); U(max(abs(bt - .022) - .004, abs(y + .69) - .075, abs(x) - .004, -z), 5); for (const q of [-.655, -.735, -.81]) { U(max(bt - .014, abs(y - q) - .011), 1); U(box(x - .068, y - q, z, .012, .014, .016, .004), 2); }
    let ft = box(x, y + .895, z - .045, .052 - .1 * max(0, z - .1), .036, .135, .03); ft = smin(ft, cap(x, y, z, 0, -.85, -.01, 0, -.885, .08, .055, .036), .04); U(ft, 1);
    U(max(abs(ft - .008) - .006, .085 - z, -(y + .905)), 2); U(box(x, y + .935, z - .045, .058, .014, .148, .01) - .003 * abs(sin(z * 90)), 2);
    return D * .8;
  };
  // ── creature skull, nose at the origin, facing +z
  const n3 = (x, y, z) => sin(x * 1.7 + 1.3 * sin(z * 1.1)) * sin(y * 1.9 + 1.1 * sin(x * 1.3)) * .5 + sin(z * 3.1 + x * 2.3 + sin(y * 2.7)) * .28 + sin(x * 6.1 + z * 5.3) * sin(y * 5.7) * .16;
  function skull(x, y, z) {
    const ax = abs(x), r = hypot(x / 1.07, y), s = -z, th = Math.atan2(ax, y); const R = 3.12 + .28 * ss(0, 2.2, s) - .1 * ss(4, 7.4, s);
    let sh = abs(r - R) - .2; sh = max(sh, .35 + .25 * cos(th * 5) - s, s - 6.6 - .8 * cos(th * 7) + .35 * th, th - 2.15 + .1 * s); D = sh; M = 8;
    const sm = (d, k) => { D = smin(D, d, k); };
    sm(cap(ax, y, z, .0, 3.35, -.7, 0, 4.15, -4.2, .34, .5), .5); sm(cap(ax, y, z, 0, 4.15, -4.2, 0, 4.7, -7.6, .46, .06), .3);
    sm(cap(ax, y, z, .75, 3.15, -.5, 2.55, 2.35, -4.6, .3, .42), .4); sm(cap(ax, y, z, 2.55, 2.35, -4.6, 3.1, 3.0, -7.4, .36, .05), .25);
    sm(cap(ax, y, z, 2.75, .55, -.4, 3.45, -.35, -4.6, .36, .52), .5); sm(cap(ax, y, z, 3.45, -.35, -4.6, 4.05, -.5, -7.3, .42, .05), .25);
    sm(ell(ax - 2.6, y - 1.25, z + 3, 1.05, .95, 1.15), .55); sm(ell(ax - 3, y - .15, z + 3.7, .75, .65, .85), .4);
    for (let i = 0; i < 4; i++) { const a = .42 + i * .26, X = sin(a) * 3.36, Y = cos(a) * 3.12, Z = -1.35 - i * .75; const d = hypot(ax - X, y - Y, z - Z); D = smin(D, d - .4 + i * .03, .2); D = smax(D, -(hypot(ax - X * 1.06, (y - Y * 1.06) * 1.5, (z - Z) * .75) - .27 + i * .02), .08); }
    for (let i = 0; i < 6; i++) { const a = .28 + i * .33; sm(cap(ax, y, z, sin(a) * 3.3, cos(a) * 3.2, -.75, sin(a) * 3.25, cos(a) * 3.1, .35 + .2 * (i % 2), .22, .04), .15); }
    D += .07 * n3(x, y, z) + .035 * n3(x * 2.7, y * 2.7, z * 2.7) - .05 * max(0, sin(s * 3.4 + ax * .8)) * ss(1, 3, s);
    D = max(D, 2.86 + .1 * s - r); return D * .75;
  }
  // ── the crowd: hooded, wrapped, arms in the air
  const dancer = v => (x, y, z) => {
    const f = .02 * fold(y * 9 + x * 3, x * 7 + z * 5), sw = .06 * (v - 1); let b = cap(x, y, z, .11, .02, .02, .08, .8, 0, .075, .10); b = min(b, cap(x, y, z, -.12, .02, -.04 + sw, -.08, .8, 0, .075, .10)); D = b; M = 1;
    let c = cap(x, y, z, 0, .55 + .1 * v, 0, sw, 1.32, 0, .25 - .03 * v, .17); c = smin(c, cap(x, y, z, -.17, 1.36, 0, .17, 1.36, 0, .085, .085), .08); U(c + f, v === 1 ? 6 : v === 2 ? 4 : 0);
    const h = ell(x - sw, y - 1.62, z + .01, .125, .155, .14); U(smax(h + f * .3, -ell(x - sw, y - 1.61, z - .12, .08, .10, .09), .02), v === 1 ? 0 : 6); U(ell(x - sw, y - 1.61, z - .02, .09, .12, .09), 7); U(tor(x, (y - 1.44) * .9, z, .11, .06) * .9 + f * .4 + abs(z) * 0, 4);
    const A = v === 2 ? [[1, .36, 1.72, .06, .30, 2.06, .10], [-1, .38, 1.12, .10, .22, .98, .26]] : v === 1 ? [[1, .30, 1.74, .0, .10, 2.04, .06], [-1, .30, 1.74, .0, .12, 2.02, .06]] : [[1, .34, 1.70, .05, .36, 2.10, .02], [-1, .36, 1.66, .05, .42, 2.02, .06]];
    for (const [s, ex, ey, ez, hx, hy, hz] of A) { U(cap(x, y, z, s * .19, 1.37, 0, s * ex, ey, ez, .062, .05) + f * .3, v === 1 ? 6 : 0); U(cap(x, y, z, s * ex, ey, ez, s * hx, hy, hz, .046, .036), 1); U(ell(x - s * hx, y - hy - .06, z - hz, .035, .07, .03), 1); }
    return D * .8; };
  // ── the colossus: a storm walker, metres at human scale; x to her left, z towards us
  const hose = (x, y, z, P, r) => { let d = 9; for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = hypot(dx, dy, dz), t = cl(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (L * L), 0, 1); d = smin(d, hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - r - r * .16 * sin((t * L + a[3]) * 6.283 / (r * 1.15)), r * .5); } return d; };
  const path = P => { let l = 0; return P.map((p, i) => { if (i) l += hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1], p[2] - P[i - 1][2]); return [...p, l]; }); };
  const HO1 = path([[.085, .455, .085], [.150, .425, .092], [.205, .360, .055], [.195, .250, .010], [.130, .150, -.060]]), HO2 = path([[-.020, .300, .100], [-.085, .235, .112], [-.150, .150, .070], [-.135, .030, .040]]), HO3 = path([[.0360, .0800, .0820], [.0560, .0400, .0900], [.0600, -.0200, .0850], [.0480, -.0850, .0600]]);
  const lady = (x, y, z) => {
    const ax = abs(x); let b = ell(x, y - .30, z + .005, .138, .175, .088); b = smin(b, ell(x, y - .04, z, .100, .17, .078), .09); b = smin(b, ell(x, y + .16, z + .005, .165, .16, .115), .10);
    b = smin(b, ell(ax - .066, y - .262, z - .062, .057, .059, .052), .040); b = smin(b, cap(ax, y, z, .03, .432, -.018, .158, .405, -.010, .040, .040), .05); b -= .006;
    D = b - .0018 * abs(sin(y * 105 + ax * ax * 60)) * ss(.21, .17, y); M = 29; U(cap(x, y, z, 0, .40, -.022, 0, .62, -.012, .056, .048) - .0022 * abs(sin(y * 170)), 35);
    // harness: straps, corset lines, clasps
    const st = abs(b - .003) - .0052, Z = z > -.02 ? 0 : 1; U(max(st, abs(ax - .080 + (y - .36) * .30) - .0085, .10 - y, Z), 35); U(max(st, abs(y - .196 + ax * ax * 1.6) - .0085), 35); U(max(st, abs(y - .146 - ax * .25) - .0055, Z), 35); U(max(abs(b - .007) - .008, abs(y - .030 + .02 * cos(x * 9)) - .018), 35);
    U(max(st - .003, abs(ax - .1290) - .010, abs(y - .182) - .0125, Z), 31); U(max(st - .003, abs(ax - .0875) - .0105, abs(y - .330) - .009, Z), 31); U(max(abs(b - .010) - .010, ax + abs(y - .030) * .5 - .030, abs(y - .030) - .024, -z), 36);
    U(max(abs(b - .006) - .008, abs(ax) * 1.1 + abs(y - .345) - .036, -z), 36); U(max(abs(b - .012) - .008, hypot(x, y - .345) - .0125, -z), 33); U(max(abs(b - .010) - .006, abs(hypot(x, y - .345) - .0165) - .0030, -z), 31);
    for (let i = 0; i < 3; i++) U(max(abs(b - .006) - .006, abs(ax - .012) - .008, abs(y - .125 + i * .030) - .0045, -z), 31);
    U(hose(x, y, z, HO1, .0125), 35); U(hose(x, y, z, HO2, .0105), 35); U(ell(x + .020, y - .300, z - .100, .017, .017, .012), 36);
    // one steel shoulder of three lames
    if (x < 0) for (let i = 0; i < 3; i++) { const q = ell(x + .176 + i * .010, y - .410 + i * .026, z + .008, .066 - i * .002, .060, .072); U(max(abs(q) - .0042, .392 - i * .030 - y - (x + .15) * -.25, x + .112 + i * .014), i === 1 ? 36 : 31); }
    // cowl: heavy folds round the neck, a torn mantle
    const r = hypot(x, z + .012), A = Math.atan2(z, x), dy = y - .478 + .020 * sin(A) - .010 * sin(A * 3 + 1); let cw = smin(hypot(r - .088 - .010 * sin(A * 2), dy * .85) - .032, hypot(r - .108, (dy + .040) * .9) - .030, .022) - .0065 * fold(dy * 70 + A * 2.2, A * 3.1);
    const mt = max(abs(b - .022 - .006 * fold(y * 38 + x * 14, A * 5)) - .005, .372 + .030 * sin(A * 4 + 1) + .014 * sin(A * 11) - y + ss(.05, .19, ax) * .035, y - .47); cw = smin(cw, mt, .02); U(cw, 34);
    return D * .72; };
  const LOCK = [[1, [[.050, .232, .046], [.0700, .165, .058], [.0730, .080, .066], [.0880, -.010, .078], [.0820, -.110, .104]], [.013, .0170, .0185, .0170, .004]], [1, [[.060, .215, .020], [.0810, .130, .038], [.0880, .030, .050], [.1080, -.070, .064], [.1120, -.150, .075]], [.014, .0175, .0190, .0150, .003]], [-1, [[.046, .234, .048], [.0690, .165, .056], [.0745, .080, .062], [.0820, -.005, .080], [.0980, -.090, .098]], [.013, .0165, .0180, .0160, .004]], [-1, [[.060, .215, .020], [.0800, .130, .036], [.0900, .030, .046], [.1000, -.060, .070], [.0860, -.140, .090]], [.014, .0170, .0180, .0150, .003]]];
  const ladyH = (x, y, z) => {
    const ax = abs(x); let f = ell(x, y - .188, z + .012, .072, .090, .090); f = smin(f, ell(x, y - .137, z - .018, .0560, .088, .067), .045);
    f = smin(f, cap(ax, y, z, .044, .114, -.004, .010, .058, .052, .014, .0105), .040); f = smin(f, ell(x, y - .0555, z - .0655, .0105, .0095, .0115), .028); f = smin(f, ell(ax - .0405, y - .1345, z - .0500, .017, .0135, .019), .032);
    f = smin(f, cap(ax, y, z, .018, .1830, .0800, .046, .1835, .060, .0040, .0036), .026); f = smax(f, -ell(ax - .0325, y - .1615, z - .103, .0200, .0128, .0215), .016);
    f = smin(f, ell(ax - .0322, y - .1595, z - .0650, .0178, .0146, .0165), .0045); f = smin(f, cap(x, y, z, 0, .176, .0820, 0, .1310, .0970, .0040, .0048), .014);
    f = smin(f, cap(x, y, z, 0, .07, -.018, 0, -.03, -.012, .044, .046), .03); D = f; M = y < .052 ? 35 : 30;
    // breathing mask: a clear steel bridge over the nose, a jaw piece with slots that light up when she sings
    if (z > -.02) { const top = .1385 - ax * .55 - ax * ax * 5, low = ell(x, y - .0800, z - .0540, .0475, .0500, .0520), noz = smin(low, ell(x, y - .118, z - .0800, .0205, .0290, .0235), .016); const sh = smin(noz, f - .0045, .006);
      U(max(sh, y - top, .0400 + ax * .30 - y, .012 - z), 31); U(max(sh - .0030, y - .1080 + ax * .45, .0300 + ax * .30 - y, .012 - z), 36); U(smax(abs(sh - .0010) - .0042, abs(y - top + .0010) - .0036, .003), 36);
      const jaw = box(x, y - .0790, z - .1010, .0185 - (y - .079) * .15, .0175, .0110, .006); U(jaw, 36); for (const o of [-.0095, 0, .0095]) { const sl = box(x, y - .0790 - o, z - .1118, .0125 - o * .12, .0021, .0030, .0015); U(sl - .0016, 31); if (sl < .0004 && z > .1105) { D = min(D, sl); M = 33; } U(sl, 33); }
      // round filters on both cheeks
      const nx = .80, nz = .60, px = ax - .0455, py = y - .0750, pz = z - .0720, al = px * nx + pz * nz, rr = hypot(px - al * nx, py, pz - al * nz); U(max(rr - .0150, abs(al) - .0105), 36); U(max(abs(rr - .0125) - .0024, abs(al - .0085) - .0040), 31); U(max(rr - .0066, abs(al - .0085) - .0036), 33);
      U(hose(x, y, z, HO3, .0088), 35); }
    U(max(abs(f - .003) - .0030, abs(y - .098 - (.06 - z) * .35) - .0070, z - .060, -.02 - z), 35);
    // hair, parted a little to one side, long locks over the cowl
    const pt = x + .012, line = .229 - pt * pt * 7.5, hr = ell(x, y - .190, z + .008, .0785, .0965, .0955) - .0006 * sin(Math.atan2(pt, y - .06) * 46) + .003 * exp(-pt * pt * 60000); if (y > line - .012) U(max(hr, line - y), 32);
    let hl = 9; for (const [s, P, R] of LOCK) { if (x * s < .02) continue; let q = 9; for (let i = 0; i < 4; i++) q = smin(q, cap(x * s, y, z * .82 + .012, ...P[i], ...P[i + 1], R[i], R[i + 1]), .020); q -= .0011 * sin((x * s + y * .16 + z * .2) * 420); hl = smin(hl, q, .008); } U(smin(hl, max(hr, line - .035 - y, .058 - ax), .022), 32);
    // a deep, pointed hood: it frames the locks and falls onto the shoulders
    const X = ax * (1 + 2.6 * max(0, y - .19)), Yk = y - .012 * ss(.05, 0, ax); let h = ell(X, Yk - .196, z + .020, .112, .136, .130); h = smin(h, cap(ax, y, z, .086, .175, .000, .118, .010, .008, .030, .036), .05); h = smin(h, cap(ax, y, z, .118, .010, .008, .128, -.13, .000, .036, .052), .04); h = smin(h, cap(x, y, z, 0, .15, -.065, 0, -.06, -.080, .092, .112), .06); h = smin(h, cap(x, y, z, 0, .270, -.060, 0, .262, -.165, .048, .014), .06);
    h -= .0040 * fold(y * 26 + z * 20, ax * 22 + z * 13) * ss(.0, .05, ax) + .0022 * sin((y * .5 - z) * 110 + ax * 60) * ss(.25, .12, y);
    const op = ell(X, y - .122, z - .120, .0960, .1560, .128), op2 = max(ax - .104 - max(0, -y) * .12, .02 - z, y - .10); h = smax(h, -min(op, op2), .010); h = smax(h, -(f - .012), .004); U(h, 34); if (z > -.01) U(smax(abs(op - .0075) - .0075, h - .0050, .004), 34);
    return D * .7; };
  const ladyA = g => (x, y, z) => {   // arm hanging down, shoulder at the origin; g: the steel one
    let c = cap(x, y, z, 0, 0, 0, 0, -.285, 0, .045, .033); c = smin(c, ell(x, y - .002, z, .053, .056, .054), .03); c = smin(c, cap(x, y, z, 0, -.285, 0, 0, -.53, 0, .033, .0225), .02); c = smin(c, ell(x, y + .345, z, .035, .07, .034), .03);
    D = c - .004 - .0016 * abs(sin(y * 120)); M = 29; const a = Math.atan2(x, z); for (const q of [-.115, -.205]) U(max(abs(c - .005) - .006, abs(y - q - .010 * sin(a + 1)) - .009), 35); U(max(abs(c - .009) - .006, abs(y + .115) - .010, abs(a - .9) - .30), 31);
    if (g) { const v = c - .008 - .010 * ss(-.42, -.33, y) - .0035 * ss(-.47, -.52, y); U(max(v, abs(y + .420) - .110), 31); U(max(v - .003, abs(y + .325 + .018 * cos(a)) - .0055), 36); U(max(v - .0035, abs(y + .515) - .0075), 36); U(max(v - .0030, abs(y + .400 - .03 * cos(a * 2)) - .0040), 36); const el = ell(x, y + .285, z + .022, .043, .050, .036); U(el, 36); U(ell(x, y + .285, z + .050, .016, .020, .016), 31);
      for (const S of [1, -1]) { U(ell(x, y + .455, z - S * .034, .0165, .0220, .0080), 36); U(ell(x, y + .455, z - S * .038, .0105, .0155, .0080), 33); } }
    else { for (let i = 0; i < 6; i++) U(max(abs(c - .005) - .0045, abs(y + .350 + i * .030 + .007 * sin(a + i * 2.1)) - .0125), i % 2 ? 29 : 35); U(max(abs(c - .010) - .006, abs(y + .395) - .036, abs(abs(a) - 1.57) - .55), 36); U(max(abs(c - .015) - .004, abs(y + .395) - .024, abs(abs(a) - 1.57) - .10), 33); U(max(abs(c - .006) - .006, abs(y + .515) - .009), 36); }
    return D * .8; };
  const FING = [[[.0290, -.090, .001], [.0345, -.1285, .002], [.0375, -.1545, .002], [.0390, -.1750, .002], .0083, .0056], [[.0095, -.0955, .001], [.0115, -.1385, .002], [.0125, -.1680, .002], [.0130, -.1905, .002], .0085, .0057], [[-.0105, -.0915, .001], [-.0125, -.1315, .002], [-.0138, -.1595, .002], [-.0145, -.1810, .002], .0081, .0054], [[-.0290, -.0815, .001], [-.0355, -.1130, .002], [-.0390, -.1345, .002], [-.0415, -.1530, .002], .0070, .0047], [[.0300, -.0300, .010], [.0475, -.0590, .015], [.0585, -.0850, .017], [.0660, -.1080, .017], .0112, .0066]];
  const ladyF = G => (x, y, z) => {   // hand: wrist at the origin, palm towards +z
    let p = box(x - .001, y + .052, z, .0370 - .12 * max(0, y + .07), .046, .0125, .012); p = smin(p, cap(x, y, z, 0, .03, 0, 0, -.02, 0, .0215, .021), .022); p = smin(p, cap(x, y, z, .020, -.020, .010, .038, -.052, .012, .014, .011), .016); p = smin(p, ell(x + .022, y + .045, z - .008, .013, .032, .010), .012); p = smax(p, -ell(x - .002, y + .062, z - .022, .018, .024, .011), .012);
    let g = 9, bi = 0, bt = 0; FING.forEach(([a, b, c, d, r0, r1], i) => { const m = (r0 + r1) / 2; let q = smin(cap(x, y, z, ...a, ...b, r0, m + .0003), smin(cap(x, y, z, ...b, ...c, m + .0003, m - .0006), cap(x, y, z, ...c, ...d, m - .0006, r1), .003), .003); if (i < 4) q = smin(q, cap(x, y, z, a[0] * .82, a[1] + .040, -.004, a[0], a[1], -.001, .006, r0), .006); if (q < g) { g = q; bi = i; } });
    const F = FING[bi], L = hypot(F[3][0] - F[0][0], F[3][1] - F[0][1]); bt = ((x - F[0][0]) * (F[3][0] - F[0][0]) + (y - F[0][1]) * (F[3][1] - F[0][1])) / L; const f = smin(p, g, .010), js = [0, hypot(F[1][0] - F[0][0], F[1][1] - F[0][1]), 0]; js[2] = js[1] + hypot(F[2][0] - F[1][0], F[2][1] - F[1][1]);
    if (G) { let near = 9; for (const j of js) near = min(near, abs(bt - j)); const plate = bt > -.004; D = f - (plate ? .0006 + .0011 * ss(.0015, .0045, near) : .0012); M = plate ? near < .0030 ? 35 : 31 : 36; if (bt > L - .012) { D -= .0006; M = 36; }
      U(max(f - .0042, box(x - .001, y + .052, z + .012, .031, .036, .012, .008)), 31); for (const S of [1, -1]) { const zz = S > 0 ? .0085 : -.0165; U(max(hypot(x - .001, y + .056) - .0170, abs(z - zz) - .0040), 31); U(ell(x - .001, y + .056, z - zz - S * .0035, .0125, .0125, .0040), 33); } }
    else { const cut = bi === 4 ? .030 : .017; D = f; M = 30; if (bt < cut) { D = f - .0016; M = 35; } U(max(abs(f - .0020) - .0014, abs(bt - cut) - .0022), 29); if (y > -.02) U(max(abs(f - .003) - .0028, abs(y + .008) - .0070), 29); U(max(f - .0050, box(x - .001, y + .056, z + .013, .026, .022, .010, .006)), 36); U(max(hypot(x - .001, y + .056) - .0062, abs(z + .0190) - .0035), 33);
      FING.forEach(([, , c, d, , r1], i) => U(ell(x - (c[0] * .22 + d[0] * .78), y - (c[1] * .22 + d[1] * .78) + .001, z - d[2] + r1 * .70, r1 * .78, .0082, .0030), 35)); }
    return D * .85; };
  const Sculpt = {
    dancer: v => mesh(dancer(v), [-.55, -.08, -.42], [.55, 2.3, .46], .042),
    // kind: 'robot' | 'bedevi' | 'bocek'
    rider: (kind, fem) => {
      const side = s => [s > 0 ? [-.14, -.7, -.16] : [-.17, -.7, -.15], s > 0 ? [.2, .2, .15] : [.14, .15, .15]], LO = [-.15, -.97, -.15], HI = [.15, .15, .23], HL = [-.17, -.18, -.24], HH = [.17, .36, .18];
      if (kind === 'bocek') return { torso: mesh(roachT, [-.34, -.54, -.26], [.34, .64, .25], .0105), head: join(mesh(roachH, [-.19, -.03, -.17], [.19, .41, .20], .0066), feelers()), arm: s => { const [lo, hi] = side(s); return join(mesh(roachA(s), lo, hi, .0085), limbHair(14, -.08, -.52, .046)); }, leg: s => join(mesh(roachL(s), LO, HI, .0098), limbHair(16, -.12, -.78, .056)) };
      if (kind === 'bedevi' && fem) return { torso: mesh(walkT, [-.27, -.21, -.24], [.27, .70, .24], .0082), head: mesh(walkH, HL, HH, .0060), arm: s => { const [lo, hi] = side(s); return mesh(walkA(s), lo, hi, .0080); }, leg: s => mesh(walkL(s), LO, HI, .0088) };
      const B = kind === 'bedevi';
      return {
        torso: B ? mesh(robe, [-.30, -.19, -.25], [.30, .68, .24], .0092) : mesh(torso(fem), [-.27, -.17, -.29], [.27, .68, .2], .0092),
        head: B ? mesh(headB, HL, HH, .0060) : fem ? mesh(headF, [-.18, -.13, -.22], [.18, .36, .17], .0078) : mesh(head, [-.19, -.07, -.18], [.19, .37, .18], .0078),
        arm: s => { const [lo, hi] = side(s); return mesh(B ? armB(s) : arm(s), lo, hi, .0085); }, leg: s => mesh(B ? legB(s) : leg(s), LO, HI, .0098),
      };
    },
    colossus: () => ({ torso: thin(mesh(lady, [-.27, -.34, -.18], [.27, .64, .18], .0066), 0.0115), head: thin(mesh(ladyH, [-.19, -.19, -.215], [.19, .36, .140], .0034), 0.0052), armL: thin(mesh(ladyA(0), [-.08, -.55, -.08], [.08, .075, .08], .0052), 0.0092), armR: thin(mesh(ladyA(1), [-.08, -.55, -.08], [.08, .075, .08], .0050), 0.0085), handL: thin(mesh(ladyF(0), [-.055, -.205, -.035], [.085, .035, .035], .0021), 0.0036), handR: thin(mesh(ladyF(1), [-.055, -.205, -.035], [.085, .035, .035], .0021), 0.0036) }), FING,
    skull: () => mesh(skull, [-5, -4.1, -8.4], [5, 5.4, 1.3], .125),
  };
  if (typeof window !== 'undefined') window.Sculpt = Sculpt;
  else onmessage = e => {   // the same file doubles as a worker, so that riders are sculpted off the main thread
    const [kind, fem] = e.data; let out; if (kind === 'dev') out = Sculpt.colossus(); else { const q = Sculpt.rider(kind, fem); out = { torso: q.torso, head: q.head, armL: q.arm(1), armR: q.arm(-1), legL: q.leg(1), legR: q.leg(-1) }; }
    postMessage({ kind, fem, out }, Object.values(out).flatMap(m => [m.pos.buffer, m.nor.buffer, m.col.buffer, m.prop.buffer, m.idx.buffer]));
  };
})();
