/* 잠실 일대 주요 랜드마크: 세계평화의 문과 평화의 광장, 롯데월드 매직아일랜드의 성.
   좌표는 위경도를 롯데월드타워 기준으로 맞춘 근사값(수십~백 m 오차). 건물 색은 style()에서 구역별로 덮어쓴다. */
(function () {
  'use strict';
  const SG = window.SG, hyp = Math.hypot;
  // 위경도 → 게임 좌표 (서울시청 기준 등장방형 근사 + 롯데월드타워 기준 보정)
  const LAT0 = 37.5665, LON0 = 126.978;
  const ll = (lat, lon) => ({ x: (lon - LON0) * 111320 * Math.cos(37.53 * Math.PI / 180) - 35, z: -((lat - LAT0) * 110574 + 68) });
  const GATE = ll(37.51813, 127.11545);          // 세계평화의 문
  const K = SG.keepout = { rects: [] };
  const PL = { x0: GATE.x - 34, x1: GATE.x + 178, z0: GATE.z - 42, z1: GATE.z + 42 };
  K.rects.push([PL.x0, PL.x1, PL.z0, PL.z1]);
  const LAKE = [10790, 6335, 950];                 // 석촌호수: 이 안에서 물에 걸친 건물은 짓지 않는다
  let CP;
  // 매직아일랜드 위치와 다리 방향을 한 번만 정한다(건물 생성 전에 불러도 되도록 지연 계산)
  function planCastle() {
    if (CP !== undefined) return CP;
    CP = null; const C = SG.city; if (!C || !C.isWater) return null;
    let best = null;
    for (let dx = -90; dx <= 90; dx += 10) for (let dz = -90; dz <= 90; dz += 10) {
      const x = 10790 + dx, z = 6335 + dz; let ok = true;
      for (const [ax, az] of [[-34, -26], [34, -26], [-34, 26], [34, 26], [0, 0]]) if (!C.isWater(x + ax, z + az)) ok = false;
      if (ok) { const d = hyp(dx, dz); if (!best || d < best.d) best = { x, z, d }; }
    }
    if (!best) return null;
    const X = best.x, Z = best.z, y0 = C.terrainY(X, Z), top = y0 + 0.9;
    let bd = null;
    for (const [ax, az, edge] of [[1, 0, 36], [-1, 0, 36], [0, 1, 28], [0, -1, 28]]) {
      let L = 0; while (L < 140 && C.isWater(X + ax * (edge + L), Z + az * (edge + L))) L += 4;
      if (L < 140 && (!bd || L < bd.L)) bd = { ax, az, edge, L: L + 10 };      // 물가에서 10 m 더 육지로 걸친다
    }
    CP = { X, Z, y0, top, bd };
    K.rects.push([X - 42, X + 42, Z - 34, Z + 34]);
    if (bd) {                                           // 다리 끝 너머 28 m까지는 건물을 비워 길이 막히지 않게
      const e0 = bd.edge, e1 = bd.edge + bd.L + 28, hw = 9;
      const a = [X + bd.ax * e0, Z + bd.az * e0], b = [X + bd.ax * e1, Z + bd.az * e1];
      CP.corr = [Math.min(a[0], b[0]) - (bd.az ? hw : 0), Math.max(a[0], b[0]) + (bd.az ? hw : 0), Math.min(a[1], b[1]) - (bd.ax ? hw : 0), Math.max(a[1], b[1]) + (bd.ax ? hw : 0)];
      K.rects.push(CP.corr);
    }
    return CP;
  }
  K.hit = function (b) {
    planCastle();
    let sx = 0, sz = 0; for (const q of b.p) { sx += q[0]; sz -= q[1]; } sx /= b.p.length; sz /= b.p.length;
    for (const r of K.rects) if (sx > r[0] && sx < r[1] && sz > r[2] && sz < r[3]) return true;
    if (hyp(sx - LAKE[0], sz - LAKE[1]) < LAKE[2]) {   // 호수 위에 걸친 건물(OSM의 선착장·매점 등)은 지운다
      const C = SG.city; if (C && C.isWater) { if (C.isWater(sx, sz)) return true; for (const q of b.p) if (C.isWater(q[0], -q[1])) return true; }
    }
    return false;
  };

  // 구역별 외벽색: 근거가 있는 것(엘스 푸른 재도색 등)과 일반적 단지 색을 구분해 기록해 둔다.
  const ZONES = [
    { x: 11157, z: 5778, r: 105, hmin: 18, typ: 'f_stucco', body: [0xd9d1c1, 0xd2cab9], roof: 0xa9a59c },      // 롯데월드몰: 베이지 석재
    { x: 10605, z: 6095, r: 180, hmin: 0, typ: 'f_stucco', body: [0xe9bcc8, 0x9fc9ea, 0xf3d58a, 0xc9b6e8], roof: 0x7aa3d6 }, // 롯데월드 어드벤처: 파스텔
    { x: 11450, z: 4950, r: 430, hmin: 20, typ: 'f_apt', body: [0xdcc9a8, 0xd3c0a0, 0xe3d4b6], roof: 0x9b8f7e },   // 파크리오: 베이지 계열
    { x: 11480, z: 4343, r: 150, hmin: 8, typ: 'f_office', body: [0xeceff1, 0xe4e8ea], roof: 0x9aa5ae },           // 서울아산병원: 흰색
    { x: 12700, z: 5150, r: 520, hmin: 0, hmax: 25, typ: 'f_concrete', body: [0xe6e8ea, 0xd9dcdf, 0xcfd4d8], roof: 0x9aa5ae }, // 올림픽공원 체육시설
  ];
  SG.landmarks = {
    style(b, cx, cz) {
      if (b.n === '장미아파트') return { typ: 'f_apt', body: 0xd2d6c6, roof: 0x8d9290 };
      for (const z of ZONES) {
        if (hyp(cx - z.x, cz - z.z) > z.r || b.h < z.hmin || (z.hmax && b.h > z.hmax)) continue;
        const i = Math.abs(Math.floor(cx * 0.37 + cz * 0.61)) % z.body.length;
        return { typ: z.typ, body: z.body[i], roof: z.roof };
      }
      return null;
    },
    castle: () => planCastle(),
    places() {
      const out = [{ n: '세계평화의 문', p: [GATE.x, -GATE.z], radius: 14, zoom: 4 }, { n: '평화의 광장', p: [GATE.x + 70, -GATE.z], radius: 20, zoom: 3.6 }];
      const cp = planCastle(); if (cp) { out.push({ n: '매직아일랜드 성', p: [cp.X, -cp.Z], radius: 10, zoom: 4.2 }, { n: '자이로드롭 (매직아일랜드)', p: [cp.X + 27, -(cp.Z - 16)], radius: 6, zoom: 5 }); }
      return out;
    },
    pre() {
      const W = SG.world, C = SG.city, T = SG.tex, Ec = SG.economy, bb = Ec && Ec.kit ? Ec.kit.bb : [];
      try { buildGate(W, C, T, bb); } catch (e) { console.error('peace gate', e); }
      try { buildCastle(W, C, T, bb); } catch (e) { console.error('magic castle', e); }
    },
  };

  function buildGate(W, C, T, bb) {
    const GX = GATE.x, GZ = GATE.z, G = C.terrainY(GX, GZ);
    const g = W.chunk(GX, GZ, 'street');
    // 평화의 광장: 지형 높이 차이가 작은 길이까지만 포장한다
    let len = 170, mn, mx;
    for (; len >= 60; len -= 10) {
      mn = 1e9; mx = -1e9;
      for (let x = PL.x0; x <= GX + len; x += 12) for (let z = GZ - 34; z <= GZ + 34; z += 12) { const y = C.terrainY(x, z); mn = Math.min(mn, y); mx = Math.max(mx, y); }
      if (mx - mn <= 3.2) break;
    }
    const top = mx + 0.08, x0 = GX - 24, x1 = GX + len, z0 = GZ - 34, z1 = GZ + 34;
    g.solid(0xcfcbc1); g.box(x0, mn - 2.5, z0, x1, top, z1);
    g.solid(0xb9b5aa); for (let x = x0 + 8; x < x1; x += 8) g.box(x - 0.08, top, z0, x + 0.08, top + 0.02, z1);
    for (let z = z0 + 8; z < z1; z += 8) g.box(x0, top, z - 0.08, x1, top + 0.02, z + 0.08);
    g.solid(0xa7a498); g.box(x0 - 0.5, mn - 2.5, z0 - 0.5, x1 + 0.5, top - 0.02, z0); g.box(x0 - 0.5, mn - 2.5, z1, x1 + 0.5, top - 0.02, z1 + 0.5);
    bb.push([x0 - 12, x1 + 12, z0 - 12, z1 + 12]);
    // 문: 높이 24 m, 지붕 62 x 37 m, 끝으로 갈수록 날개처럼 치솟는 처마
    const Y = top, hAt = v => 17.5 + 6.5 * Math.pow(Math.abs(v) / 31, 2.2), wAt = v => 18.5 - 4.5 * Math.pow(Math.abs(v) / 31, 2);
    const MODE = SG.MODE, mural = [0x2f5fc8, 0xd23b2f, 0xf2c230, 0x2f9a5a, 0xf0f0ec, 0x7a5cc8];
    for (let v = -31; v < 31; v += 2) {
      const h = hAt(v + 1), w = wAt(v + 1), zA = GZ + v, zB = GZ + v + 2.02;
      g.solid(0xe3e7e9); g.box(GX - w, Y + h - 1.9, zA, GX + w, Y + h, zB);
      const band = Math.floor((v + 31) / 6) % mural.length;
      g.lay(0, MODE.NIGHT).c(mural[band]); g.box(GX - w, Y + h - 2.05, zA, GX, Y + h - 1.9, zB);
      g.lay(0, MODE.NIGHT).c(mural[(band + 2) % mural.length]); g.box(GX, Y + h - 2.05, zA, GX + w, Y + h - 1.9, zB);
      g.solid(0xc7ccd0); g.box(GX - w - 0.25, Y + h - 1.9, zA, GX - w, Y + h + 0.5, zB); g.box(GX + w, Y + h - 1.9, zA, GX + w + 0.25, Y + h + 0.5, zB);
    }
    g.solid(0xf1f1ee);
    for (const [pu, pv] of [[-8, -17], [8, -17], [-8, 17], [8, 17]]) {
      const hh = hAt(pv) - 2.0;
      g.box(GX + pu - 1.6, Y, GZ + pv - 1.6, GX + pu + 1.6, Y + hh, GZ + pv + 1.6);
      g.solid(0xd9dcdc); g.box(GX + pu - 2.1, Y, GZ + pv - 2.1, GX + pu + 2.1, Y + 0.7, GZ + pv + 2.1); g.solid(0xf1f1ee);
      C.addBox(GX + pu - 2.1, GZ + pv - 2.1, GX + pu + 2.1, GZ + pv + 2.1, Y - 1, Y + hh);
    }
    // 평화의 불: 화강암 받침 위의 영원히 꺼지지 않는 불꽃
    g.solid(0x4b4f55); g.box(GX - 2.4, Y, GZ - 2.4, GX + 2.4, Y + 1.2, GZ + 2.4); C.addBox(GX - 2.4, GZ - 2.4, GX + 2.4, GZ + 2.4, Y - 1, Y + 1.2);
    g.lay(0, MODE.LED).c(0xff7a1a); g.box(GX - 1, Y + 1.2, GZ - 1, GX + 1, Y + 2.2, GZ + 1); g.lay(0, MODE.LED).c(0xffb52e); g.box(GX - 0.6, Y + 2.2, GZ - 0.6, GX + 0.6, Y + 3.1, GZ + 0.6); g.lay(0, MODE.LED).c(0xffe27a); g.box(GX - 0.25, Y + 3.1, GZ - 0.25, GX + 0.25, Y + 3.8, GZ + 0.25);
    W.glow.push(GX, Y + 2.6, GZ, 7, 255, 150, 60, 1); W.glow.push(GX, Y + 2.6, GZ, 3.2, 255, 205, 120, 2);
    // 야간 조명: 지붕 밑면 투광, 기둥 아래 조명, 광장 가로등(밤에만 켜진다)
    for (let v = -30; v <= 30; v += 6) {
      const h = hAt(v), w = wAt(v);
      g.lay(0, MODE.NIGHT).c(0xfff0cf); g.box(GX - w + 0.6, Y + h - 2.2, GZ + v - 0.25, GX + w - 0.6, Y + h - 2.05, GZ + v + 0.25);
      if (v % 12 === 0) { W.glow.push(GX - w * 0.55, Y + h - 2.6, GZ + v, 3.4, 255, 226, 170, 0); W.glow.push(GX + w * 0.55, Y + h - 2.6, GZ + v, 3.4, 255, 226, 170, 0); }
    }
    for (const [pu, pv] of [[-8, -17], [8, -17], [-8, 17], [8, 17]]) {
      g.lay(0, MODE.NIGHT).c(0xfff2d6); g.box(GX + pu - 2.3, Y + 0.7, GZ + pv - 2.3, GX + pu + 2.3, Y + 0.95, GZ + pv + 2.3);
      W.glow.push(GX + pu, Y + 1.5, GZ + pv + (pv < 0 ? -2.6 : 2.6), 3.8, 255, 232, 190, 0);
    }
    for (let x = GX - 14; x < x1 - 6; x += 15) for (const z of [GZ - 31, GZ + 31]) {
      g.solid(0x3c4148); g.box(x - 0.1, top, z - 0.1, x + 0.1, top + 7.2, z + 0.1);
      g.lay(0, MODE.LAMP).c(0xfff0d0); g.box(x - 0.45, top + 7.2, z - 0.45, x + 0.45, top + 7.55, z + 0.45);
      W.glow.push(x, top + 7.3, z, 2.8, 255, 229, 186, 0);
    }
    if (T.plain) { const rec = T.plain('wide', 'lm_peacegate', '세계평화의 문', '#20262e', '#f2f2ee', '1988 서울올림픽 · 김중업'); W.sign(g, rec, GX - 20.5, Y + 3.2, GZ, 14, 1.6, -1, 0); W.sign(g, rec, GX + 20.5, Y + 3.2, GZ, 14, 1.6, 1, 0); }
    // 광장 가장자리: 만국기와 가로수
    const cols = [0xd23b2f, 0x2f5fc8, 0xf2c230, 0x2f9a5a, 0xf0f0ec, 0xe0822a, 0x7a5cc8, 0x1d2a44];
    let n = 0;
    for (let x = GX + 14; x < x1 - 6; x += 15) for (const z of [GZ - 27, GZ + 27]) {
      g.solid(0xd0d4d8); g.box(x - 0.12, top, z - 0.12, x + 0.12, top + 9, z + 0.12);
      g.solid(cols[n++ % cols.length]); g.box(x + 0.12, top + 6.7, z - 0.9, x + 0.2, top + 8.7, z + 0.9);
    }
    n = 0; for (let x = GX + 22; x < x1 - 8; x += 15) for (const z of [GZ - 20, GZ + 20]) W.tree(x, top, z, 2.1 + (n++ % 3) * 0.25, 9000 + n);
  }

  function buildCastle(W, C, T, bb) {
    // 석촌호수 서호 위 매직아일랜드: 인공섬과 성, 자이로드롭
    const cp = planCastle(); if (!cp) { console.warn('magic island: no lake spot'); return; }
    const X = cp.X, Z = cp.Z, y0 = cp.y0, top = cp.top, bd = cp.bd;
    const g = W.chunk(X, Z, 'street');
    g.solid(0xcfc7b8); g.box(X - 36, y0 - 4, Z - 28, X + 36, top, Z + 28);
    g.solid(0xa89f90); g.box(X - 36.4, y0 - 4, Z - 28.4, X + 36.4, top - 0.1, Z - 28); g.box(X - 36.4, y0 - 4, Z + 28, X + 36.4, top - 0.1, Z + 28.4); g.box(X - 36.4, y0 - 4, Z - 28, X - 36, top - 0.1, Z + 28); g.box(X + 36, y0 - 4, Z - 28, X + 36.4, top - 0.1, Z + 28);
    // 발 디딜 수 있는 바닥: 섬과 육지 쪽 다리 (C.groundY가 parking.surfaceY를 먼저 본다)
    const PK = SG.parking, WS = { cx: 0, cz: 0, fx: 0, fz: 1, rx: -1, rz: 0, y: 0 };
    const floor = (x0, x1, z0, z1, y) => { if (PK) PK.structs.push({ s: WS, x0, x1, z0, z1, surf: [{ lx0: -x1, lx1: -x0, lz0: z0, lz1: z1, y0: y, y1: y }] }); };
    floor(X - 36, X + 36, Z - 28, Z + 28, top);
    if (bd) {
      // 다리: 섬 상판 높이에서 육지 쪽 지면 높이까지 완만히 내려와 끝이 땅에 딱 붙는다(3 m 마디마다 높이를 맞춘다)
      const hx = bd.az ? 3.2 : 0, hz = bd.ax ? 3.2 : 0, ex = X + bd.ax * (bd.edge + bd.L), ez = Z + bd.az * (bd.edge + bd.L);
      const tEnd = Math.max(C.terrainY(ex, ez), C.terrainY(ex + bd.ax * 6, ez + bd.az * 6)), yEnd = Math.min(top, tEnd + 0.06);
      const nseg = Math.ceil(bd.L / 3), SEG = bd.L / nseg;
      for (let i = 0; i < nseg; i++) {
        const d0 = bd.edge + i * SEG, d1 = d0 + SEG, u = (i + 0.5) / nseg, yy = top + (yEnd - top) * u;
        const x0 = X + bd.ax * d0, z0 = Z + bd.az * d0, x1 = X + bd.ax * d1, z1 = Z + bd.az * d1;
        const sx0 = Math.min(x0, x1) - hx, sx1 = Math.max(x0, x1) + hx, sz0 = Math.min(z0, z1) - hz, sz1 = Math.max(z0, z1) + hz;
        g.solid(0xb9ae9b); g.box(sx0, yy - 0.5, sz0, sx1, yy, sz1); g.solid(0x8f8574);
        if (bd.ax) { g.box(sx0, yy, sz0, sx1, yy + 1.0, sz0 + 0.3); g.box(sx0, yy, sz1 - 0.3, sx1, yy + 1.0, sz1); } else { g.box(sx0, yy, sz0, sx0 + 0.3, yy + 1.0, sz1); g.box(sx1 - 0.3, yy, sz0, sx1, yy + 1.0, sz1); }
        floor(sx0, sx1, sz0, sz1, yy);
        const t = C.terrainY((x0 + x1) / 2, (z0 + z1) / 2);
        if (!C.isWater((x0 + x1) / 2, (z0 + z1) / 2) && t < yy - 0.5) { g.solid(0xa89d89); g.box(sx0, t - 0.5, sz0, sx1, yy - 0.5, sz1); }   // 육지 위 구간은 상판 밑을 땅까지 채워 뜨지 않게
        if (t < yy - 0.6 && (i % 3 === 1 || i === nseg - 1)) {                        // 교각: 상판 아래가 비는 곳만 땅까지 내린다
          const wx = bd.az ? 3.2 : 1.4, wz = bd.ax ? 3.2 : 1.4, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
          g.solid(0x9d9482); g.box(cx - wx, Math.min(t, y0) - 3, cz - wz, cx + wx, yy - 0.5, cz + wz);
        }
      }
      cp.end = { x: ex, z: ez, terr: tEnd, top, yEnd };
    }
    const wall = 0xf4e1e8, wall2 = 0xf9eef2, roofC = 0x4f86d9;
    const pyr = (cx, cz, half, y, steps, h, col) => { g.solid(col); for (let i = 0; i < steps; i++) { const k = half * (1 - i / steps); g.box(cx - k, y + i * h, cz - k, cx + k, y + (i + 1) * h, cz + k); } };
    g.solid(wall); g.box(X - 9, top, Z - 8, X + 9, top + 14, Z + 8); g.solid(wall2); g.box(X - 5.5, top + 14, Z - 5, X + 5.5, top + 22, Z + 5);
    pyr(X, Z, 6.4, top + 22, 5, 1.7, roofC);
    g.solid(0x8a5a3c); g.box(X - 2.2, top, Z + 8, X + 2.2, top + 5.2, Z + 8.25);
    C.addBox(X - 9, Z - 8, X + 9, Z + 8, top - 1, top + 14);
    for (const [tx, tz] of [[-15, -12], [15, -12], [-15, 12], [15, 12]]) {
      g.solid(wall); g.box(X + tx - 3.2, top, Z + tz - 3.2, X + tx + 3.2, top + 17, Z + tz + 3.2);
      pyr(X + tx, Z + tz, 4.1, top + 17, 4, 1.6, roofC);
      g.solid(0xd23b2f); g.box(X + tx - 0.08, top + 23.4, Z + tz - 0.08, X + tx + 0.08, top + 26, Z + tz + 0.08); g.box(X + tx + 0.08, top + 24.8, Z + tz - 0.6, X + tx + 0.12, top + 26, Z + tz + 0.6);
      C.addBox(X + tx - 3.2, Z + tz - 3.2, X + tx + 3.2, Z + tz + 3.2, top - 1, top + 17);
    }
    g.solid(wall); g.box(X - 15, top, Z - 12.4, X + 15, top + 7, Z - 11.6); g.box(X - 15, top, Z + 11.6, X + 15, top + 7, Z + 12.4);
    C.addBox(X - 15, Z - 12.4, X + 15, Z - 11.6, top - 1, top + 7); C.addBox(X - 15, Z + 11.6, X + 15, Z + 12.4, top - 1, top + 7);
    // 자이로드롭
    const gx = X + 27, gz = Z - 16;
    for (let i = 0; i < 12; i++) { g.solid(i % 2 ? 0xf2f4f6 : 0x2f6bd0); g.box(gx - 1.3, top + i * 4.2, gz - 1.3, gx + 1.3, top + (i + 1) * 4.2, gz + 1.3); }
    g.solid(0xd23b2f); g.box(gx - 4, top + 50.4, gz - 4, gx + 4, top + 52, gz + 4); C.addBox(gx - 1.4, gz - 1.4, gx + 1.4, gz + 1.4, top - 1, top + 50);
    if (T.plain) W.sign(g, T.plain('wide', 'lm_magic', '매직아일랜드', '#3d6fc4', '#ffffff', '롯데월드 어드벤처'), X, top + 3.4, Z + 8.4, 8, 1.2, 0, 1);
    bb.push([X - 38, X + 38, Z - 30, Z + 30]);
    console.log('magic island', Math.round(X), Math.round(Z));
  }
})();
