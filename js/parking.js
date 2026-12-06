/* 램프형 주차타워: 차로 경사로(램프)를 타고 층을 올라가 주차한다.
   층 높이를 따라 달리도록 C.groundY가 SG.parking.surfaceY를 먼저 본다. 프레임은 economy.js의 축 정렬 프레임이다. */
(function () {
  'use strict';
  const SG = window.SG, C = SG.city, W = SG.world;
  const P = SG.parking = { structs: [], towers: [] };
  const H = 4.6, HW = 14, HD = 22, BX0 = 7.6, BX1 = 13.2, RZ0 = -15, RZ1 = 15;   // 층고·반폭·반깊이·램프 폭 범위·램프 시작/끝(z)

  P.surfaceY = function (x, z, yRef) {
    if (yRef === undefined || !P.structs.length) return null;
    let best = null;
    for (const st of P.structs) {
      if (x < st.x0 || x > st.x1 || z < st.z0 || z > st.z1) continue;
      const s = st.s, dx = x - s.cx, dz = z - s.cz, lx = dx * s.rx + dz * s.rz, lz = dx * s.fx + dz * s.fz;
      for (const f of st.surf) {
        if (lx < f.lx0 || lx > f.lx1 || lz < f.lz0 || lz > f.lz1) continue;
        const t = f.lz1 === f.lz0 ? 0 : (lz - f.lz0) / (f.lz1 - f.lz0), y = s.y + f.y0 + (f.y1 - f.y0) * t;
        if (y <= yRef + 0.9 && (best === null || y > best)) best = y;
      }
    }
    return best;
  };

  // 주차타워를 s 프레임(economy 축 정렬 프레임, 도로 쪽이 +lz)의 중심 (lx,lz) 자리에 짓는다.
  P.build = function (kit, s0, lx, lz, tex) {
    const { wp, box, sign, bb, frame } = kit;
    const c = wp(s0, lx, lz), s = { cx: c[0], cz: c[1], fx: s0.fx, fz: s0.fz, rx: s0.rx, rz: s0.rz, y: s0.y };
    const g = W.chunk(s.cx, s.cz, 'street');
    const corner = (a, b) => [wp(s, a, b)], surf = [];
    const poly = (lx0, lz0, lx1, lz1, y0, y1) => { const a = wp(s, lx0, lz0), b = wp(s, lx1, lz1); return C.addBox(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), s.y + y0, s.y + y1); };
    const floors = 4, STONE = 0xa7adb5, SLAB = 0x8a9099, DARK = 0x2a2d33, ROOF = 0xd9a21b;
    // 슬래브: f층 바닥. 홀수 층은 동쪽 램프(A), 짝수 층은 서쪽 램프(B)가 뚫고 올라온다 (그 구멍은 비워 둔다).
    const slab = (f, holeEast) => {
      const y = f * H, parts = holeEast
        ? [[-HW, -HD, BX0 - 0.2, HD], [BX0 - 0.2, -HD, HW, RZ0], [BX0 - 0.2, RZ1, HW, HD]]
        : [[-BX0 + 0.2, -HD, HW, HD], [-HW, -HD, -BX0 + 0.2, RZ0], [-HW, RZ1, -BX0 + 0.2, HD]];
      for (const [a, b, c2, d] of parts) { g.solid(SLAB); box(g, s, a, y - 0.35, b, c2, y, d, 63); surf.push({ lx0: a, lx1: c2, lz0: b, lz1: d, y0: y, y1: y }); }
      g.solid(STONE); box(g, s, -HW, y - 0.35, HD - 0.15, HW, y + 1.05, HD, 63);                    // 앞 난간
      box(g, s, -HW, y - 0.35, -HD, HW, y + 1.05, -HD + 0.15, 63);                                   // 뒷 난간
      box(g, s, -HW, y - 0.35, -HD, -HW + 0.15, y + 1.05, HD, 63); box(g, s, HW - 0.15, y - 0.35, -HD, HW, y + 1.05, HD, 63);
      poly(-HW, HD - 0.15, HW, HD, y, y + 1.1); poly(-HW, -HD, HW, -HD + 0.15, y, y + 1.1); poly(-HW, -HD, -HW + 0.15, HD, y, y + 1.1); poly(HW - 0.15, -HD, HW, HD, y, y + 1.1);
    };
    // 램프: 폭 [x0,x1], 거리 zFrom→zTo, 높이 yFrom→yTo. 0.6m 계단 조각으로 올리고 양옆에 낮은 벽.
    const ramp = (x0, x1, zFrom, zTo, yFrom, yTo) => {
      const n = Math.ceil(Math.abs(zTo - zFrom) / 0.6), dir = Math.sign(zTo - zFrom);
      for (let i = 0; i < n; i++) {
        const za = zFrom + dir * (Math.abs(zTo - zFrom) * i / n), zb = zFrom + dir * (Math.abs(zTo - zFrom) * (i + 1) / n), ym = yFrom + (yTo - yFrom) * (i + 0.5) / n;
        g.solid(i % 2 ? 0x6b717a : 0x5f656d); box(g, s, x0, ym - 0.3, Math.min(za, zb), x1, ym, Math.max(za, zb), 63);
      }
      surf.push({ lx0: x0, lx1: x1, lz0: Math.min(zFrom, zTo), lz1: Math.max(zFrom, zTo), y0: dir > 0 ? yFrom : yTo, y1: dir > 0 ? yTo : yFrom });
      const zl = Math.min(zFrom, zTo), zh = Math.max(zFrom, zTo), steps = Math.ceil((zh - zl) / 3);
      for (let i = 0; i < steps; i++) {
        const a = zl + (zh - zl) * i / steps, b = zl + (zh - zl) * (i + 1) / steps, ya = yFrom + (yTo - yFrom) * (Math.abs(a - zFrom) / Math.abs(zTo - zFrom)), yb = yFrom + (yTo - yFrom) * (Math.abs(b - zFrom) / Math.abs(zTo - zFrom));
        const lo = Math.min(ya, yb), hi = Math.max(ya, yb);
        g.solid(STONE); box(g, s, x0 - 0.2, lo - 0.3, a, x0, hi + 0.9, b, 63); box(g, s, x1, lo - 0.3, a, x1 + 0.2, hi + 0.9, b, 63);
        poly(x0 - 0.2, a, x0, b, lo - 0.1, hi + 1.0); poly(x1, a, x1 + 0.2, b, lo - 0.1, hi + 1.0);
      }
    };
    // 1층: 포장 바닥 + 기둥 + 뒷벽·옆벽(전면은 개방)
    g.solid(0x5a5f66); box(g, s, -HW, -0.05, -HD, HW, 0.1, HD, 63);
    g.solid(DARK); box(g, s, -HW, 0.1, -HD, HW, floors * H + 1.05, -HD + 0.3, 63); box(g, s, -HW, 0.1, -HD, -HW + 0.3, floors * H + 1.05, HD, 63); box(g, s, HW - 0.3, 0.1, -HD, HW, floors * H + 1.05, HD, 63);
    poly(-HW, -HD, HW, -HD + 0.3, 0, H); poly(-HW, -HD, -HW + 0.3, HD, 0, H); poly(HW - 0.3, -HD, HW, HD, 0, H);
    g.solid(0xc3c8ce); for (const x of [-HW + 0.3, -BX0 - 0.2, BX0 + 0.2, HW - 0.3, -3.5, 3.5]) { box(g, s, x - 0.3, 0.1, HD - 0.6, x + 0.3, floors * H, HD - 0.1, 63); poly(x - 0.3, HD - 0.6, x + 0.3, HD - 0.1, 0, H); }
    slab(1, true); slab(2, false); slab(3, true); slab(4, false);
    ramp(BX0, BX1, RZ1, RZ0, 0, H);            // A: 1층 → 2층(=H), 앞→뒤
    ramp(-BX1, -BX0, RZ0, RZ1, H, 2 * H);      // B: H → 2H, 뒤→앞
    ramp(BX0, BX1, RZ1, RZ0, 2 * H, 3 * H);    // A': 2H → 3H, 앞→뒤
    ramp(-BX1, -BX0, RZ0, RZ1, 3 * H, 4 * H);  // B': 3H → 4H, 뒤→앞
    g.solid(ROOF); box(g, s, -HW - 0.2, floors * H + 1.05, -HD - 0.2, HW + 0.2, floors * H + 1.4, HD + 0.2, 63);   // 옥상 가장자리 띠
    sign(g, s, tex, 0, (floors - 1) * H + 2.4, HD + 0.06, 13, 1.5);
    // 주차칸: 층마다 2열 x 5칸. 1층은 문 쪽(앞) 4칸x2열만 쓰고 바로 나갈 수 있게 전부 도로 쪽을 본다.
    const stalls = [], rows = [-10.5, -6, -1.5, 3, 7.5, 12], fwd = Math.atan2(s.fx, s.fz);
    for (let f = 0; f <= floors; f++) for (const sx of [-4.4, 4.4]) for (const sz of (f === 0 ? rows.slice(2) : rows.slice(0, 5))) { const p = wp(s, sx, sz); stalls.push({ x: p[0], z: p[1], y: s.y + f * H, yaw: f === 0 ? fwd : fwd + (sx > 0 ? 0 : Math.PI), floor: f, lz: sz, car: null }); }
    for (let f = 0; f <= floors; f++) { g.solid(0xe8e4d6); const z0 = f === 0 ? -3.7 : -12.8, z1 = f === 0 ? 14.3 : 9.8; for (const x of [-6.9, -5.8, -3.0, 3.0, 5.8, 6.9]) box(g, s, x - 0.05, f * H + (f ? 0 : 0.1), z0, x + 0.05, f * H + (f ? 0.02 : 0.12), z1, 63); }
    const a = wp(s, -HW, -HD), b = wp(s, HW, HD), x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), z0 = Math.min(a[1], b[1]), z1 = Math.max(a[1], b[1]);
    P.structs.push({ s, x0, x1, z0, z1, surf });
    bb.push([x0 - 5, x1 + 5, z0 - 5, z1 + 5]);
    const gate = wp(s, 0, HD + 5), inside = wp(s, 0, 0), ramp0 = wp(s, (BX0 + BX1) / 2, RZ1);
    const T = { s, gate, inside, ramp0, stalls, x0, x1, z0, z1 }; P.towers.push(T); return T;
  };

  // 건물 프레임 s0 옆(좌우)에 들어갈 자리를 찾는다. 타워 영역에 충돌체·도로·물이 없어야 한다.
  P.findBeside = function (kit, s0) {
    const { wp, blocked } = kit, R = SG.city;
    P.why = P.why || [];
    for (const [off, lz] of [[36, -2], [-36, -2], [36, -14], [-36, -14], [36, 10], [-36, 10], [44, -2], [-44, -2], [44, -14], [-44, -14], [44, 10], [-44, 10], [52, -2], [-52, -2], [52, -14], [-52, -14], [52, 10], [-52, 10], [62, -2], [-62, -2], [62, -14], [-62, -14], [62, 10], [-62, 10], [72, -2], [-72, -2], [72, -14], [-72, -14], [72, 10], [-72, 10], [0, -48], [0, -58], [0, -70]]) {
      const c = wp(s0, off, lz); let ok = true;
      for (let gx = -HW - 2; gx <= HW + 2 && ok; gx += 3) for (let gz = -HD - 2; gz <= HD + 4 && ok; gz += 3) {
        const p = wp({ cx: c[0], cz: c[1], fx: s0.fx, fz: s0.fz, rx: s0.rx, rz: s0.rz }, gx, gz);
        if (R.isWater(p[0], p[1]) || R.pushOut(p[0], p[1], 0.8, s0.y + 0.3, s0.y + 2.2) || R.roadAt(p[0], p[1], s0.y) || kit.onRoad && kit.onRoad(p[0], p[1])) ok = false;
        else if (Math.abs(R.terrainY(p[0], p[1]) - s0.y) > 2.2) ok = false;
      }
      if (ok) return [off, lz];
    }
    return null;
  };

  // ---------- 노상 공영주차장 ----------
  // 도로 옆 포장 부지에 8칸. 지나가던 봇 차가 실제로 들어와 서고, 무작위로 시간이 지나면 후진해 나와 차로로 합류한다.
  // 주차 중인 차는 삭제하지 않는다(keep). 플레이어가 타거나 파손돼 빈 칸이 되면 다시 지나가는 차가 들어와 채운다.
  P.lots = []; P.moving = [];
  const hyp = Math.hypot, rnd = Math.random;
  const OKTYPE = ['sedan', 'sedan', 'compact', 'suv', 'taxi', 'sports', 'van', 'hatch', 'hatch', 'ev', 'luxury', 'coupe'];
  P.buildLots = function (kit, SIGNS) {
    const { wp, box, sign, bb, frame, findSite } = kit, L = SG.city;
    const lm = SG.data && SG.data.map && SG.data.map.landmarks ? SG.data.map.landmarks[0] : (window.SEOUL_MAP && window.SEOUL_MAP.landmarks[0]);
    const ox = lm ? lm.p[0] : 0, oz = lm ? -lm.p[1] : 0;
    const centers = [[0, 0]]; for (let r = 350; r <= 2200; r += 450) for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + r * 0.001; centers.push([Math.sin(a) * r, Math.cos(a) * r]); }
    for (const [dx0, dz0] of centers) {
      if (P.lots.length >= 8) break;
      for (const off of [14, 16, 19, 23]) {
        const site = findSite(ox + dx0, oz + dz0, 0, 420, 15, [off]); if (!site) continue;
        const sg = site.c.sg, s = site.s;
        if (sg.len < 44 || sg.hw + 7.5 > off || Math.max(Math.abs(sg.dx), Math.abs(sg.dz)) < 0.93) continue;
        if (P.lots.some(l => hyp(l.x - s.cx, l.z - s.cz) < 140)) continue;
        if (L.pois.parking.some(q => hyp(q.x - s.cx, q.z - s.cz) < 24) || (P.towers || []).some(t => hyp(t.s.cx - s.cx, t.s.cz - s.cz) < 36)) continue;
        // 부지 전체가 비어 있고 평평한지 확인
        let ok = true;
        for (let gx = -13; gx <= 13 && ok; gx += 3) for (let gz = -7; gz <= 7 && ok; gz += 3) {
          const q = wp(s, gx, gz);
          if (L.isWater(q[0], q[1]) || L.pushOut(q[0], q[1], 0.8, s.y + 0.3, s.y + 2.2) || (gz < 5 && L.roadAt(q[0], q[1], s.y)) || Math.abs(L.terrainY(q[0], q[1]) - s.y) > 1.2) ok = false;
        }
        if (!ok) continue;
        const sd = ((s.cx - site.c.px) * -sg.dz + (s.cz - site.c.pz) * sg.dx) >= 0 ? 1 : -1;
        const g = W.chunk(s.cx, s.cz, 'street');
        g.solid(0x34373d); box(g, s, -13, 0, -7, 13, 0.07, 6.5, 63);
        g.solid(0xe9e9e4); for (let i = 0; i <= 8; i++) box(g, s, (i - 4) * 2.9 - 0.06, 0.07, -6.2, (i - 4) * 2.9 + 0.06, 0.1, -0.8, 63);
        box(g, s, -11.7, 0.07, -0.86, 11.7, 0.1, -0.74, 63);
        g.solid(0x2f5d9a); box(g, s, 13, 0, -7, 13.25, 0.5, 6.5, 63); box(g, s, -13.25, 0, -7, -13, 0.5, 6.5, 63); box(g, s, -13, 0, -7.25, 13, 0.5, -7, 63);
        g.solid(0x555b63); box(g, s, 11.6, 0, 5.5, 11.85, 4.6, 5.75, 63);
        if (SIGNS.lot) sign(g, s, SIGNS.lot, 11.0, 3.2, 5.8, 3.4, 0.9);
        const a = wp(s, -14, -8), b = wp(s, 14, 7); bb.push([Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1])]);
        const lot = { s, x: s.cx, z: s.cz, seg: sg, sd, dl: sg.len / 2, y: s.y, init: false, stalls: [] };
        for (let i = 0; i < 8; i++) {
          const lx = (i - 3.5) * 2.9, c = wp(s, lx, -3.4), a1 = wp(s, lx, 2.8);
          lot.stalls.push({ x: c[0], z: c[1], ax: a1[0], az: a1[1], yaw: Math.atan2(-s.fx, -s.fz), occ: null, mv: null, leaveT: 0 });
        }
        P.lots.push(lot); break;
      }
    }
    if (window.console) console.log('parking lots', P.lots.length);
  };
  const lanePt = (lot, d) => {   // 구간 위 d(= ai.dist 좌표)의 차로 위 점
    const sg = lot.seg, sgn = lot.sd, o = SG.city.nodes[sgn > 0 ? sg.a : sg.b], dx = sg.dx * sgn, dz = sg.dz * sgn;
    const off = sg.road.w >= 13 ? sg.hw * 0.755 : Math.max(0.9, Math.min(sg.hw - 1.15, sg.hw * 0.52));
    return { x: o.x + dx * d - dz * off, z: o.z + dz * d + dx * off };
  };
  function startMove(lot, st, v, kind) {
    const A = SG.app;
    const pts = [];
    if (kind === 'in') { pts.push({ x: st.ax, z: st.az, spd: 5 }, { x: st.x, z: st.z, spd: 2.6, yaw: st.yaw }); }
    else { pts.push({ x: st.ax, z: st.az, spd: 2.6, rev: true, yaw: st.yaw }); const e = lanePt(lot, lot.dl + 5); pts.push({ x: e.x, z: e.z, spd: 5.5, end: true }); }
    const mv = { v, lot, st, pts, i: 0, kind }; st.occ = v; st.mv = mv; v.lotMv = mv; v.keep = true;
    if (kind === 'out') { v.ctrl = 'ai'; v.kin = true; v.sleep = false; v.spd = 0; v.in.brk = 0; }
    P.moving.push(mv);
  }
  function dropMv(mv) { const i = P.moving.indexOf(mv); if (i >= 0) P.moving.splice(i, 1); mv.st.mv = null; mv.v.lotMv = null; }
  function stepMv(mv, dt) {
    const v = mv.v, st = mv.st, lot = mv.lot, p = mv.pts[mv.i], A = SG.app;
    if (v.dead || v.used || v.ctrl === 'player' || !SG.veh.list.includes(v)) { st.occ = null; v.keep = false; dropMv(mv); return; }
    if (!v.kin) {   // 접촉으로 멈춘 차: 그 자리에 남는 일반 차가 된다
      v.in.thr = 0; v.in.brk = 1; mv.rec = (mv.rec || 0) + dt;
      if (mv.rec > 2 && Math.abs(v.spd) < 1.5) { v.ctrl = 'parked'; v.keep = false; st.occ = null; dropMv(mv); }
      return;
    }
    const dx = p.x - v.x, dz = p.z - v.z, d = hyp(dx, dz);
    const target = p.spd * Math.min(1, 0.35 + d / 4);
    const sp = (v.spdAbs || 0) + (target - (v.spdAbs || 0)) * Math.min(1, dt * 3); v.spdAbs = sp;
    v.spd = p.rev ? -sp : sp;
    const m = Math.min(d, sp * dt + 0.002);
    if (d > 1e-3) { v.x += dx / d * m; v.z += dz / d * m; }
    if (!p.rev) { const ty = (p.yaw !== undefined && d < 3.2) ? p.yaw : Math.atan2(dx, dz); v.yaw += SG.wrapPi(ty - v.yaw) * (1 - Math.exp(-dt * 4.5)); }
    v.y = SG.city.groundY(v.x, v.z, lot.y + 0.5);
    SG.veh.place(v, v.y + 0.6);
    v.vx = Math.sin(v.yaw) * v.spd; v.vz = Math.cos(v.yaw) * v.spd;
    if (d < 0.35 || (p.end && d < 1.6)) {
      mv.i++;
      if (mv.i >= mv.pts.length) {
        dropMv(mv); v.spdAbs = 0;
        if (mv.kind === 'in') { v.ctrl = 'parked'; v.kin = false; v.sleep = true; v.spd = 0; v.vx = v.vz = 0; v.keep = true; st.leaveT = A.t + 30 + rnd() * 130; }
        else { st.occ = null; v.keep = false; v.spdAbs = 0; SG.traffic.adopt(v, lot.seg, lot.sd, lot.dl + 5); }
      }
    }
  }
  // ---------- 타워 위층 차 출동: 램프를 따라 내려와 게이트 앞에서 일반 주행으로 넘긴다 ----------
  P.desc = [];
  const HX = (BX0 + BX1) / 2, STRIP = HD - 3.5;
  P.descend = function (v, T, stall) {
    const s = T.s, wp = (lx, lz) => [s.cx + s.rx * lx + s.fx * lz, s.cz + s.rz * lx + s.fz * lz];
    const pts = [], add = (lx, lz, f) => { const q = wp(lx, lz); pts.push({ x: q[0], z: q[1], y: s.y + f * H, spd: 5.5 }); };
    let f = stall.floor; const sz = stall.lz;
    add(0, sz, f);
    let first = true;
    while (f >= 1) {
      const side = f % 2 ? 1 : -1, ztop = f % 2 ? RZ0 : RZ1, zs = ztop < 0 ? -STRIP : STRIP;
      if (first) { add(0, zs, f); first = false; } else add(-side * HX, zs, f);   // 이전 램프 끝에서 반대편 램프로 띠 구간 횡단
      add(side * HX, zs, f); add(side * HX, ztop, f);
      add(side * HX, -ztop, f - 1);
      pts[pts.length - 1].spd = 5;
      f--;
    }
    add(HX, STRIP, 0); add(0, HD + 6, 0); pts[pts.length - 1].spd = 6; pts[pts.length - 1].end = true;
    // 첫 점은 차가 이미 있는 자리이므로 건너뛴다
    pts.shift();
    const mv = { v, pts, i: 0, y0: v.y, x0: v.x, z0: v.z, T }; v.descMv = mv; v.kin = true; v.sleep = false; v.keep = true; v.in.thr = 0; v.in.brk = 0;
    P.desc.push(mv); return mv;
  };
  function stepDesc(mv, dt) {
    const v = mv.v, p = mv.pts[mv.i], V = SG.veh;
    if (v.dead || v.used || v.ctrl === 'player' || !V.list.includes(v)) { v.descMv = null; return true; }
    if (!v.kin) { v.descMv = null; return true; }
    const dx = p.x - v.x, dz = p.z - v.z, d = hyp(dx, dz), sp = Math.min(p.spd, (v.spdAbs || 0) + dt * 5);
    v.spdAbs = sp; v.spd = sp;
    const m = Math.min(d, sp * dt + 0.002);
    if (d > 1e-3) { v.x += dx / d * m; v.z += dz / d * m; }
    const tot = hyp(p.x - mv.x0, p.z - mv.z0) || 1, fr = SG.clamp(1 - d / tot, 0, 1);
    v.y = mv.y0 + (p.y - mv.y0) * fr;
    v.yaw += SG.wrapPi(Math.atan2(dx, dz) - v.yaw) * (1 - Math.exp(-dt * 5));
    V.place(v, v.y + 0.6);
    v.vx = Math.sin(v.yaw) * v.spd; v.vz = Math.cos(v.yaw) * v.spd;
    if (d < 0.6) {
      mv.x0 = p.x; mv.z0 = p.z; mv.y0 = p.y; mv.i++;
      if (mv.i >= mv.pts.length) { v.kin = false; v.descMv = null; v.spdAbs = 0; v.vx = Math.sin(v.yaw) * 6; v.vz = Math.cos(v.yaw) * 6; v.spd = 6; return true; }
    }
    return false;
  }
  P.update = function (dt, px, pz) {
    for (let i = P.desc.length - 1; i >= 0; i--) if (stepDesc(P.desc[i], dt)) P.desc.splice(i, 1);
    if (!P.lots.length) return;
    const A = SG.app, TR = SG.traffic, V = SG.veh, t = A.t;
    for (const lot of P.lots) {
      const d = hyp(px - lot.x, pz - lot.z);
      if (!lot.init && d < 240) {
        lot.init = true;
        for (const st of lot.stalls) if (rnd() < 0.55 && !V.list.some(o => hyp(o.x - st.x, o.z - st.z) < 3)) {
          const v = V.spawn(OKTYPE[(rnd() * OKTYPE.length) | 0], st.x, st.z, st.yaw, { y: lot.y });
          if (v) { v.keep = true; st.occ = v; st.leaveT = t + 20 + rnd() * 140; }
        }
      }
      if (!lot.init || d > 450) continue;
      for (const st of lot.stalls) {
        const v = st.occ;
        if (v && !st.mv && (v.dead || v.used || v.ctrl !== 'parked' || !V.list.includes(v))) { if (v.keep) v.keep = false; st.occ = null; continue; }
        if (v && !st.mv && t > st.leaveT) {
          const clear = !TR.cars.some(c => c.ai && c.ai.seg === lot.seg && c.ai.sign === lot.sd && c.ai.dist > lot.dl - 24 && c.ai.dist < lot.dl + 4) &&
            !P.moving.some(m => m.lot === lot && m.kind === 'out');
          if (clear) startMove(lot, st, v, 'out'); else st.leaveT = t + 4;
        }
      }
      if (d < 330 && lot.stalls.some(q => !q.occ)) {
        for (const c of TR.cars) {
          const ai = c.ai; if (!ai || !c.kin || ai.seg !== lot.seg || ai.sign !== lot.sd || c.lotChk === lot) continue;
          if (ai.dist < lot.dl - 11 || ai.dist > lot.dl - 4) continue;
          c.lotChk = lot;
          if (!OKTYPE.includes(ai.type) || rnd() > 0.45 || P.moving.some(m => m.lot === lot && m.kind === 'in')) continue;
          const free = lot.stalls.filter(q => !q.occ); if (!free.length) break;
          const st = free[(rnd() * free.length) | 0], i = TR.cars.indexOf(c);
          if (i >= 0) TR.cars.splice(i, 1);
          c.ai = null; c.spdAbs = Math.abs(c.spd); startMove(lot, st, c, 'in');
        }
      }
    }
    for (let i = P.moving.length - 1; i >= 0; i--) if (P.moving[i]) stepMv(P.moving[i], dt);
  };
})();
