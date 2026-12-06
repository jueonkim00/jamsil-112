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
  const OP = { rose: [12690, 5110], sculpt: [12500, 5170], thumb: [13090, 5170], lone: [12700, 5440], pavilion: [12795, 5232], stage: [12945, 5310] };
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
    // 잠실 아파트 단지. 위치는 올림픽로 번지와 역 위치로 잡은 근사값(건물 높이 분포와 대조), 색은 [근거] 표시 외에는 내 추정.
    { n: '잠실엘스', rect: [9250, 9700, 5350, 6000], hmin: 30, typ: 'f_apt', body: [0xb4cfe8, 0xa5c4e2, 0xc3d9ee], roof: 0x7d97b3 },          // [근거] 2021년 상반기 푸른 계열로 재도색
    { n: '리센츠', rect: [9700, 10200, 5350, 6000], hmin: 30, typ: 'f_apt', body: [0xe3d9c3, 0xd8cdb4, 0xece3cf], roof: 0x9a8f7c },
    { n: '트리지움', rect: [9500, 10150, 6050, 6500], hmin: 30, typ: 'f_apt', body: [0xe8e0cf, 0xdcd2bd, 0xd2c7b0], roof: 0x8f8472 },
    { n: '레이크팰리스', rect: [10150, 10650, 6000, 6500], hmin: 30, typ: 'f_apt', body: [0xe2d0b0, 0xd7c29d, 0xeadcc0], roof: 0x8d7b60 },
    { n: '잠실주공5단지', rect: [10330, 10880, 5100, 5900], hmin: 30, hmax: 60, typ: 'f_apt', body: [0xcfc8b8, 0xc5bdac, 0xd3cdbf], roof: 0x8d8a82 },   // [근거] 1978년 준공 15층 30개동, 외벽 노후·부식(기사). 색은 추정
    { n: '장미아파트', rect: [10800, 11250, 4950, 5300], hmin: 30, hmax: 60, typ: 'f_apt', body: [0xd2d6c6, 0xc8cdbb, 0xd8d9cb], roof: 0x8d9290 },
    { x: 11450, z: 4950, r: 430, hmin: 20, typ: 'f_apt', body: [0xdcc9a8, 0xd3c0a0, 0xe3d4b6], roof: 0x9b8f7e },   // 파크리오: 베이지 계열
    { x: 11480, z: 4343, r: 150, hmin: 8, typ: 'f_office', body: [0xeceff1, 0xe4e8ea], roof: 0x9aa5ae },           // 서울아산병원: 흰색
    { x: 12700, z: 5150, r: 520, hmin: 0, hmax: 25, typ: 'f_concrete', body: [0xe6e8ea, 0xd9dcdf, 0xcfd4d8], roof: 0x9aa5ae }, // 올림픽공원 체육시설
  ];
  SG.landmarks_zones = ZONES;
  SG.landmarks = {
    style(b, cx, cz) {
      if (b.n === '장미아파트') return { typ: 'f_apt', body: 0xd2d6c6, roof: 0x8d9290 };
      for (const z of ZONES) {
        if (z.rect ? !(cx > z.rect[0] && cx < z.rect[1] && cz > z.rect[2] && cz < z.rect[3]) : hyp(cx - z.x, cz - z.z) > z.r) continue;
        if (b.h < z.hmin || (z.hmax && b.h > z.hmax)) continue;
        const i = Math.abs(Math.floor(cx * 0.37 + cz * 0.61)) % z.body.length;
        return { typ: z.typ, body: z.body[i], roof: z.roof };
      }
      return null;
    },
    castle: () => planCastle(),
    places() {
      const out = [{ n: '세계평화의 문', p: [GATE.x, -GATE.z], radius: 14, zoom: 4 }, { n: '평화의 광장', p: [GATE.x + 70, -GATE.z], radius: 20, zoom: 3.6 }];
      const cp = planCastle(); if (cp) { out.push({ n: '매직아일랜드 성', p: [cp.X, -cp.Z], radius: 10, zoom: 4.2 }, { n: '자이로드롭 (매직아일랜드)', p: [cp.X + 27, -(cp.Z - 16)], radius: 6, zoom: 5 }); }
      for (const z of ZONES) if (z.n && z.rect && z.n !== '장미아파트') out.push({ n: z.n, p: [(z.rect[0] + z.rect[1]) / 2, -(z.rect[2] + z.rect[3]) / 2], radius: 40, zoom: 2.6 });
      const O = window.OLYMPIC;
      if (O) {
        const ap = O.ringPoint(0.6), rg = OP.rose, th = OP.thumb, lt = OP.lone, ob = OP.pavilion;
        out.push({ n: '몽촌토성', p: [O.ring.cx, -O.ring.cz], radius: 40, zoom: 2.4 }, { n: '88호수', p: [O.lake.cx, -O.lake.cz], radius: 30, zoom: 3.4 }, { n: '오륜정 (88호수 팔각정)', p: [ob[0], -ob[1]], radius: 10, zoom: 5 }, { n: '88호수 수변무대', p: [OP.stage[0], -OP.stage[1]], radius: 14, zoom: 5 }, { n: '나홀로나무', p: [lt[0], -lt[1]], radius: 6, zoom: 5 }, { n: '장미광장', p: [rg[0], -rg[1]], radius: 22, zoom: 4.5 }, { n: '올림픽 조각공원', p: [OP.sculpt[0], -OP.sculpt[1]], radius: 22, zoom: 4.2 }, { n: '엄지손가락 (조각)', p: [th[0], -th[1]], radius: 6, zoom: 5 }, { n: '몽촌토성 망루', p: [ap[0], -ap[1]], radius: 8, zoom: 5 });
      }
      return out;
    },
    pre() {
      const W = SG.world, C = SG.city, T = SG.tex, Ec = SG.economy, bb = Ec && Ec.kit ? Ec.kit.bb : [];
      try { buildGate(W, C, T, bb); } catch (e) { console.error('peace gate', e); }
      try { buildCastle(W, C, T, bb); } catch (e) { console.error('magic castle', e); }
      try { buildOlympic(W, C, T, bb); } catch (e) { console.error('olympic park', e); }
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

  // ---------- 올림픽공원 안쪽: 몽촌토성(능선·목책·망루), 88호수와 오륜정·수변무대, 장미광장, 조각공원, 나홀로나무, 오솔길과 숲 ----------
  function buildOlympic(W, C, T, bb) {
    const O = window.OLYMPIC; if (!O) return;
    const gy = (x, z) => C.terrainY(x, z), R = O.ring, Lk = O.lake, wrapA = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
    const avoid = [];                                       // 나무를 심지 않는 원 [x, z, r]
    const keep = (x, z, r) => avoid.push([x, z, r]);
    const gs = (x, z) => W.chunk(x, z, 'street');
    const topQuad = (g, p0, p1, p2, p3) => {                // 위를 보도록 감기 순서를 맞춘다
      const ux = p1[0] - p0[0], uz = p1[2] - p0[2], vx = p3[0] - p0[0], vz = p3[2] - p0[2];
      if (ux * vz - uz * vx < 0) g.quad(...p0, ...p3, ...p2, ...p1); else g.quad(...p0, ...p1, ...p2, ...p3);
    };
    // 길: 지형을 따라 3 m 간격으로 이어 붙인다
    const paths = [];
    const path = (pts, w, col) => {
      paths.push({ pts, w });
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i], b = pts[i + 1], len = hyp(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(len / 3));
        const nx = -(b[1] - a[1]) / len * w / 2, nz = (b[0] - a[0]) / len * w / 2;
        for (let k = 0; k < n; k++) {
          const t0 = k / n, t1 = (k + 1) / n, x0 = a[0] + (b[0] - a[0]) * t0, z0 = a[1] + (b[1] - a[1]) * t0, x1 = a[0] + (b[0] - a[0]) * t1, z1 = a[1] + (b[1] - a[1]) * t1;
          const g = gs(x0, z0); g.solid(col);
          topQuad(g, [x0 - nx, gy(x0 - nx, z0 - nz) + 0.13, z0 - nz], [x0 + nx, gy(x0 + nx, z0 + nz) + 0.13, z0 + nz], [x1 + nx, gy(x1 + nx, z1 + nz) + 0.13, z1 + nz], [x1 - nx, gy(x1 - nx, z1 - nz) + 0.13, z1 - nz]);
        }
      }
    };
    const nearPath = (x, z, m) => {
      for (const p of paths) for (let i = 0; i + 1 < p.pts.length; i++) {
        const a = p.pts[i], b = p.pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
        if (hyp(x - a[0] - dx * t, z - a[1] - dz * t) < p.w / 2 + m) return true;
      }
      return false;
    };
    // 1) 몽촌토성 목책과 망루 (서쪽 입구 구간은 비워 둔다)
    const wood = 0x6b4f33, towers = [0.6, 2.35, -1.9, -0.55];
    for (let ang = -Math.PI; ang < Math.PI; ang += 0.0215) {
      if (Math.abs(wrapA(ang - Math.PI)) < 0.5) continue;
      if (Math.floor((ang + Math.PI) / 0.5) % 5 === 2) continue;       // 목책이 이어지다 끊기는 구간(실제도 일부만 복원)
      const a = O.ringPoint(ang), b = O.ringPoint(ang + 0.0215);
      const ya = gy(a[0], a[1]), yb = gy(b[0], b[1]), g = gs(a[0], a[1]);
      g.solid(wood); g.box(a[0] - 0.16, ya - 0.4, a[1] - 0.16, a[0] + 0.16, ya + 2.4, a[1] + 0.16);
      g.beam(a[0], ya + 1.95, a[1], b[0], yb + 1.95, b[1], 0.16, 0.14); g.beam(a[0], ya + 1.05, a[1], b[0], yb + 1.05, b[1], 0.16, 0.14);
    }
    for (const ang of towers) {
      const [x, z] = O.ringPoint(ang), y = gy(x, z), g = gs(x, z);
      g.solid(0x5d4430); for (const [ox, oz] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]]) g.box(x + ox - 0.25, y - 0.5, z + oz - 0.25, x + ox + 0.25, y + 7, z + oz + 0.25);
      g.solid(0x7a5c3d); g.box(x - 2.3, y + 5.6, z - 2.3, x + 2.3, y + 6.0, z + 2.3);
      g.solid(0x8a6a48); g.box(x - 2.3, y + 6.0, z - 2.3, x + 2.3, y + 6.9, z - 2.0); g.box(x - 2.3, y + 6.0, z + 2.0, x + 2.3, y + 6.9, z + 2.3); g.box(x - 2.3, y + 6.0, z - 2.0, x - 2.0, y + 6.9, z + 2.0); g.box(x + 2.0, y + 6.0, z - 2.0, x + 2.3, y + 6.9, z + 2.0);
      g.solid(0x4a3a2c); for (let i = 0; i < 4; i++) { const k = 3.2 * (1 - i / 4); g.box(x - k, y + 7 + i * 0.6, z - k, x + k, y + 7.6 + i * 0.6, z + k); }
      C.addBox(x - 2.0, z - 2.0, x + 2.0, z + 2.0, y - 1, y + 7); keep(x, z, 9); bb.push([x - 8, x + 8, z - 8, z + 8]);
    }
    // 2) 88호수: 오륜정(팔각정)과 수변무대
    {
      const [x, z] = OP.pavilion, y = gy(x, z) + 0.15, g = gs(x, z);
      g.solid(0xb8b2a4); g.box(x - 6, y - 1.2, z - 6, x + 6, y + 0.45, z + 6); g.solid(0x9d978a); g.box(x - 6.4, y - 1.2, z - 6.4, x + 6.4, y, z + 6.4);
      g.solid(0xa63d2f); for (const [ox, oz] of [[-4, -4], [4, -4], [-4, 4], [4, 4], [0, -4.6], [0, 4.6], [-4.6, 0], [4.6, 0]]) g.box(x + ox - 0.28, y + 0.45, z + oz - 0.28, x + ox + 0.28, y + 5.4, z + oz + 0.28);
      g.solid(0xb94a3a); g.box(x - 5.2, y + 5.1, z - 5.2, x + 5.2, y + 5.6, z + 5.2);
      g.solid(0x2f6f5a); for (let i = 0; i < 6; i++) { const k = 6.4 * (1 - i / 6.2); g.box(x - k, y + 5.6 + i * 0.75, z - k, x + k, y + 6.35 + i * 0.75, z + k); }
      g.solid(0xe7c46a); g.box(x - 0.2, y + 10.0, z - 0.2, x + 0.2, y + 11.6, z + 0.2);
      C.addBox(x - 6.4, z - 6.4, x + 6.4, z + 6.4, y - 2, y + 0.4); keep(x, z, 14); bb.push([x - 12, x + 12, z - 12, z + 12]);
      const [sx, sz] = OP.stage, sy = gy(sx, sz) + 0.1, g2 = gs(sx, sz);
      g2.solid(0xc3beb2); g2.box(sx - 13, sy - 1.5, sz - 5, sx + 13, sy + 1.0, sz + 5); g2.solid(0x8d8a80); g2.box(sx - 13, sy + 0.95, sz - 5, sx + 13, sy + 1.05, sz + 5);
      g2.solid(0xd9d4c6); for (let i = 0; i < 3; i++) g2.box(sx - 13 - i * 0.7, sy - 1.5, sz - 5 - i * 0.7, sx + 13 + i * 0.7, sy + 1.0 - (i + 1) * 0.3, sz - 5 - i * 0.7 + 0.7);
      g2.solid(0x39465a); g2.box(sx - 13, sy + 1.0, sz + 4.2, sx + 13, sy + 7.5, sz + 5); g2.solid(0x2b3546); g2.box(sx - 13.4, sy + 7.5, sz + 3.2, sx + 13.4, sy + 8.1, sz + 5.2);
      g2.solid(0xf2c230); g2.box(sx - 11, sy + 2.4, sz + 4.1, sx - 9.2, sy + 6.4, sz + 4.2); g2.solid(0xd23b2f); g2.box(sx - 8.2, sy + 2.4, sz + 4.1, sx - 6.4, sy + 6.4, sz + 4.2); g2.solid(0x2f9a5a); g2.box(sx - 5.4, sy + 2.4, sz + 4.1, sx - 3.6, sy + 6.4, sz + 4.2);
      C.addBox(sx - 13, sz - 5, sx + 13, sz + 5, sy - 2, sy + 1); C.addBox(sx - 13.4, sz + 3.2, sx + 13.4, sz + 5.2, sy - 2, sy + 8.1); keep(sx, sz, 24); bb.push([sx - 20, sx + 20, sz - 12, sz + 12]);
      if (T.plain) W.sign(g2, T.plain('wide', 'lm_88lake', '88호수 수변무대', '#2b3546', '#f2f2ee', '올림픽공원'), sx, sy + 8.9, sz + 3.0, 10, 1.1, 0, -1);
    }
    // 3) 나홀로나무, 장미광장, 조각공원, 엄지손가락
    {
      const [x, z] = OP.lone, y = gy(x, z), g = gs(x, z);
      g.solid(0x5e4630); g.cyl(x, y - 0.3, z, 0.35, 2.4, 6, 0.3, 0);
      g.lay(0, M_FLAT()).c(0x3b5a38); g.cyl(x, y + 2.0, z, 2.1, 11, 8, 0.12, 1);
      C.addCyl(x, z, 0.7, y - 1, y + 4); keep(x, z, 7); bb.push([x - 5, x + 5, z - 5, z + 5]);
    }
    {
      const [x, z] = OP.rose, y = gy(x, z) + 0.12, g = gs(x, z);
      g.solid(0xd3cdbd); g.box(x - 27, y - 1, z - 27, x + 27, y + 0.08, z + 27);
      g.solid(0x8c9a6e); g.box(x - 25, y + 0.08, z - 25, x + 25, y + 0.14, z + 25);
      const cols = [0xd23a4a, 0xf08aa4, 0xf2f0e8, 0xe84a3a, 0xf6a34a, 0xc9356b];
      let n = 0;
      for (const [ox, oz] of [[-13, -13], [13, -13], [-13, 13], [13, 13], [0, -17], [0, 17], [-17, 0], [17, 0]]) {
        g.solid(0x5d8a45); g.box(x + ox - 5, y + 0.14, z + oz - 5, x + ox + 5, y + 0.7, z + oz + 5);
        for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { g.solid(cols[(n + i * 3 + j) % cols.length]); g.box(x + ox - 4.6 + i * 2 - 0.45, y + 0.7, z + oz - 4.6 + j * 2 - 0.45, x + ox - 4.6 + i * 2 + 0.45, y + 1.15, z + oz - 4.6 + j * 2 + 0.45); }
        n++;
      }
      g.solid(0xbfc4c8); g.box(x - 4, y + 0.08, z - 4, x + 4, y + 0.9, z + 4); g.solid(0x6fb0d8); g.box(x - 3.4, y + 0.9, z - 3.4, x + 3.4, y + 0.97, z + 3.4);
      g.solid(0xe9edf0); g.box(x - 0.3, y + 0.9, z - 0.3, x + 0.3, y + 3.4, z + 0.3);
      keep(x, z, 36); bb.push([x - 30, x + 30, z - 30, z + 30]);
    }
    {
      const [x, z] = OP.sculpt, y0 = gy(x, z), g = gs(x, z);
      const items = [[-14, -6, 0xd23b2f, 'arch'], [0, 4, 0xf2c230, 'tower'], [14, -5, 0x2f5fc8, 'cube'], [-4, 14, 0x2f9a5a, 'tower'], [10, 13, 0xe0822a, 'arch']];
      for (const [ox, oz, col, kind] of items) {
        const px = x + ox, pz = z + oz, y = gy(px, pz); g.solid(0xc8c3b6); g.box(px - 2.4, y - 0.3, pz - 2.4, px + 2.4, y + 0.5, pz + 2.4); g.solid(col);
        if (kind === 'arch') { g.box(px - 2, y + 0.5, pz - 0.7, px - 1, y + 5.5, pz + 0.7); g.box(px + 1, y + 0.5, pz - 0.7, px + 2, y + 5.5, pz + 0.7); g.box(px - 2, y + 5.5, pz - 0.7, px + 2, y + 6.5, pz + 0.7); }
        else if (kind === 'tower') { g.box(px - 0.8, y + 0.5, pz - 0.8, px + 0.8, y + 4, pz + 0.8); g.box(px - 0.5, y + 4, pz - 0.5, px + 0.5, y + 7, pz + 0.5); g.box(px - 1.5, y + 7, pz - 0.3, px + 1.5, y + 7.6, pz + 0.3); }
        else { g.box(px - 1.6, y + 0.5, pz - 1.6, px + 1.6, y + 3.7, pz + 1.6); g.box(px - 1, y + 3.7, pz - 1, px + 1, y + 5, pz + 1); }
        C.addBox(px - 2.4, pz - 2.4, px + 2.4, pz + 2.4, y - 1, y + 5); keep(px, pz, 6);
      }
      bb.push([x - 24, x + 24, z - 14, z + 24]);
      const [tx, tz] = OP.thumb, ty = gy(tx, tz), g2 = gs(tx, tz);
      g2.solid(0x9b9486); g2.box(tx - 3.2, ty - 0.4, tz - 3.2, tx + 3.2, ty + 0.9, tz + 3.2); g2.solid(0xc99a74);
      g2.box(tx - 1.7, ty + 0.9, tz - 1.5, tx + 1.7, ty + 4.6, tz + 1.5); g2.box(tx - 1.5, ty + 4.6, tz - 1.4, tx + 1.9, ty + 7.0, tz + 1.4); g2.box(tx - 1.2, ty + 7.0, tz - 1.2, tx + 2.2, ty + 8.0, tz + 1.2); g2.solid(0xe3c4a2); g2.box(tx + 0.6, ty + 6.2, tz - 0.4, tx + 1.9, ty + 7.6, tz + 0.4);
      C.addBox(tx - 3.2, tz - 3.2, tx + 3.2, tz + 3.2, ty - 1, ty + 8); keep(tx, tz, 9); bb.push([tx - 8, tx + 8, tz - 8, tz + 8]);
    }
    // 4) 오솔길: 평화의 광장 끝 → 조각공원 → 장미광장 → 88호수, 토성 입구 → 토성 안, 호숫가 둘레
    const GXe = GATE.x + 170, gapPt = O.ringPoint(Math.PI);
    path([[GXe, GATE.z], [12360, 5250], [OP.sculpt[0], OP.sculpt[1] + 28], [OP.rose[0] - 30, OP.rose[1] + 24], [OP.pavilion[0] - 10, OP.pavilion[1] - 2]], 3.4, 0xcfc6b0);
    path([[12360, 5250], [gapPt[0], gapPt[1]], [OP.lone[0] - 20, OP.lone[1] - 4], [OP.lone[0], OP.lone[1] + 3]], 3.0, 0xbfae8c);
    path([[OP.rose[0] + 28, OP.rose[1]], [OP.pavilion[0] + 40, OP.pavilion[1] - 40], [Lk.cx + 20, Lk.cz - 80], [Lk.cx + 140, Lk.cz - 60]], 3.0, 0xcfc6b0);
    {
      const ring = []; for (let k = 0; k <= 36; k++) { const a = k / 36 * Math.PI * 2, c = Math.cos(Lk.rot), s = Math.sin(Lk.rot), lx = Lk.rx * 1.42 * Math.cos(a), lz = Lk.rz * 1.55 * Math.sin(a); ring.push([Lk.cx + lx * c - lz * s, Lk.cz + lx * s + lz * c]); }
      path(ring, 2.6, 0xd8cfb8);
    }
    path([[OP.pavilion[0] + 8, OP.pavilion[1]], [OP.stage[0] - 8, OP.stage[1] - 8]], 2.6, 0xd8cfb8);
    // 5) 숲과 풀밭: 구조물·길·호수·능선·도로를 피해 군데군데 심는다
    let planted = 0;
    const X0 = 12060, X1 = 13170, Z0 = 4720, Z1 = 5760;
    for (let x = X0; x < X1; x += 13) for (let z = Z0; z < Z1; z += 13) {
      const jx = x + (SG.hash(x * 0.13, z) - 0.5) * 9, jz = z + (SG.hash(z * 0.11, x) - 0.5) * 9;
      const dens = SG.clamp((SG.vnoise(jx * 0.0055, jz * 0.0055) - 0.38) * 1.7, 0, 0.82);
      if (SG.hash(jx * 7.1, jz * 3.3) > dens) continue;
      if (jx > PL.x0 - 8 && jx < PL.x1 + 8 && jz > PL.z0 - 8 && jz < PL.z1 + 8) continue;
      if (O.lakeQ(jx, jz) < 1.42 || C.isWater(jx, jz)) continue;
      const q = O.ringPos(jx, jz); if (Math.abs(q.d) < 9 && Math.abs(wrapA(q.ang - Math.PI)) > 0.4) continue;
      const y = gy(jx, jz); if (y < 14.8) continue;
      let bad = false; for (const [ax, az, r] of avoid) if (hyp(jx - ax, jz - az) < r) { bad = true; break; }
      if (bad || nearPath(jx, jz, 4) || C.coveredByRoad(jx, jz, 6)) continue;
      W.tree(jx, y, jz, 1.7 + SG.hash(jx, jz) * 1.1, 4000 + planted); planted++;
    }
    bb.push([X0, X1, Z0, Z1]);                               // 자동 가로수가 공원 안으로 들어오지 않게
    console.log('olympic park trees', planted);
  }
  const M_FLAT = () => SG.MODE.FLAT;
})();
