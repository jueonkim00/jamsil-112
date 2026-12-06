/* 잠실 112 — economy: 현금/은행(ATM), 저장, 편의점 강도, 장물(GPS·카센터·장물소), 범죄 프로필, 경찰의 수배 기억(차량·옷·핫존)
   게임 속 금액·수치는 전부 가상이다. 상호는 글자만 사용한다. */
(function () {
  'use strict';
  const SG = window.SG, G = SG.gfx, C = SG.city, W = SG.world, T = SG.tex, V = SG.veh, map = window.SEOUL_MAP;
  const clamp = SG.clamp, hyp = Math.hypot;
  const Ec = SG.economy = { homes: [], owned: {}, stores: [], atms: [], garage: null, fence: null, hot: [], pts: 0, irr: false, bank: 0, mark: null };
  let Pl, H, I, M, Po, Cb, P;
  const KEY = 'jamsil112-save-v1';
  const won = v => '₩' + Math.round(v).toLocaleString('ko-KR');
  const sfx = (n, x, z, k) => { if (SG.audio && SG.audio.sfx) SG.audio.sfx(n, x, z, k); };
  const BRANDS = ['GS25', 'CU', '세븐일레븐'];
  const RANKS = ['프로', '공격적', '폭력적', '사이코', '구제불능'], RT = [0, 12, 35, 80, 160];
  const HOMES = [{ name: '잠실 원룸', price: 30000000, cd: 600, col: 0x6d7f8f }, { name: '리센츠 아파트', price: 300000000, cd: 300, col: 0x8a6f4d }, { name: '잠실 엘스 펜트하우스', price: 1000000000, cd: 120, col: 0x2f4f6f }];
  const GARAGE_FEE = 30000, GPS_TYPES = { sports: 1, suv: 1, racer: 1 };
  const SELL = { compact: 1200000, sedan: 2200000, suv: 3600000, sports: 7500000, racer: 6500000, taxi: 1600000, evTaxi: 2800000, truck: 1500000, bus: 4000000, scooter: 700000 };
  const OUTFITS = [[0xd9a21c, 0x27324c], [0x1b1c21, 0x1f2026], [0xb02a2a, 0x2a3a5a], [0xe8e8e4, 0x555a66], [0x2f6a4a, 0x2b2b2b], [0x2b4a9a, 0x1a1a22]];
  let outfit = 0, coolHot = 0, gpsT = 0, noteT = 0, dirty = false, saveT = 0, tipK = '';

  // ---------- 등급 ----------
  const rankOf = () => Ec.irr ? 4 : RT.reduce((r, t, i) => Ec.pts >= t ? i : r, 0);
  Ec.spawnPoint = () => {   // 석방 후 시작 위치: 가장 비싼 보유 주택
    let b = null; for (const h of Ec.homes) if (Ec.owned[h.hi] && (!b || h.hi > b.hi)) b = h;
    if (!b) return null; const p = wp(b, 0, 3.4); return { x: p[0], z: p[1], yaw: Math.atan2(b.fx, b.fz) };
  };
  Ec.rank = () => RANKS[rankOf()];
  Ec.rankIdx = rankOf;
  function addPts(n) {
    const r0 = rankOf(); Ec.pts += n; if (Ec.pts >= RT[4]) Ec.irr = true; dirty = true;
    const r1 = rankOf(); if (r1 > r0 && H) H.banner('범죄 프로필: ' + RANKS[r1], r1 === 4 ? '영구 등급 · 보석 불가, 형량 가중' : '형량이 무거워지고 경찰이 더 빨리 알아봅니다', 3.2, '#ff6b7a');
  }
  const PTS = { injure: 2, severe: 3, kill: 6, copshot: 8, carjack: 1.5, robbery: 4, gun: 0.3 };

  // ---------- 돈 ----------
  Ec.total = () => (M.money || 0) + (Ec.bank || 0);
  Ec.charge = amt => { amt = Math.max(0, Math.floor(amt)); const c = Math.min(M.money, amt); M.money -= c; Ec.bank = Math.max(0, Ec.bank - (amt - c)); dirty = true; return amt; };
  Ec.seize = () => { const s = Math.floor(M.money * 0.5 / 100) * 100; if (s > 0) { M.money -= s; dirty = true; } return s; };   // 체포 시 소지 현금의 절반 압수 (은행은 안전)
  const payIn = n => { M.money += n; dirty = true; };

  // ---------- 저장 ----------
  Ec.hasSave = () => { try { return !!localStorage.getItem(KEY); } catch (e) { return false; } };
  Ec.save = () => {
    if (!Ec.started || SG.app.state !== 'play') return;
    try {
      const v = Pl.veh, o = { v: 1, money: M.money, bank: Ec.bank, priors: Cb ? Cb.priors : 0, pts: Ec.pts, irr: Ec.irr, outfit, homes: Ec.owned, pos: { x: v ? v.x : Pl.x, z: v ? v.z : Pl.z, yaw: v ? v.yaw : Pl.yaw } };
      if (v && !v.dead) o.veh = { type: v.type, gps: !!v.gps, stolen: !!v.stolen };
      localStorage.setItem(KEY, JSON.stringify(o)); dirty = false;
    } catch (e) { }
  };
  Ec.load = () => {
    try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (!s) return false; M.money = Math.max(0, +s.money || 0); Ec.bank = Math.max(0, +s.bank || 0); Ec.pts = +s.pts || 0; Ec.irr = !!s.irr; if (Cb) Cb.priors = s.priors | 0; setOutfit((s.outfit | 0) % OUTFITS.length, true); Ec.owned = s.homes || {}; Ec.pos = s.pos || null; Ec.posVeh = s.veh || null; return true; } catch (e) { return false; }
  };
  Ec.reset = () => { try { localStorage.removeItem(KEY); } catch (e) { } };

  // ---------- 월드 배치 ----------
  const bb = [];
  function blocked(x, z, r) { for (const b of bb) if (x > b[0] - r && x < b[1] + r && z > b[2] - r && z < b[3] + r) return true; return false; }
  function frame(x, z, nx, nz, y) {   // 도로 쪽(n)을 바라보는 축 정렬 프레임
    let fx = 0, fz = 0; if (Math.abs(nx) > Math.abs(nz)) fx = Math.sign(nx) || 1; else fz = Math.sign(nz) || 1;
    return { cx: x, cz: z, fx, fz, rx: -fz, rz: fx, y };
  }
  const wp = (s, lx, lz) => [s.cx + s.rx * lx + s.fx * lz, s.cz + s.rz * lx + s.fz * lz];
  function box(g, s, lx0, y0, lz0, lx1, y1, lz1) {
    const a = wp(s, lx0, lz0), b = wp(s, lx1, lz1);
    g.box(Math.min(a[0], b[0]), s.y + y0, Math.min(a[1], b[1]), Math.max(a[0], b[0]), s.y + y1, Math.max(a[1], b[1]));
  }
  function sign(g, s, rec, lx, y, lz, w, h) { const p = wp(s, lx, lz); W.sign(g, rec, p[0], s.y + y, p[1], w, h, s.fx, s.fz); }
  const SIGNS = {};
  function booth(s, rec, accent, depthBack) {
    const g = W.chunk(s.cx, s.cz, 'street');
    g.solid(0x9ea4ab); box(g, s, -3.1, -0.05, -2.6, 3.1, 0.1, 2.6);
    g.solid(0xe9ecef); box(g, s, -3, 0.1, -2.6, 3, 3.1, -2.45); box(g, s, -3.1, 0.1, -2.6, -2.95, 3.1, 2.4); box(g, s, 2.95, 0.1, -2.6, 3.1, 3.1, 2.4);
    g.solid(accent); box(g, s, -3.2, 3.1, -2.7, 3.2, 3.35, 2.7);
    g.solid(0x3b4047); box(g, s, -2.9, 0.1, 0.3, 2.9, 1.0, 1.0);
    g.solid(0xcfd4d9); box(g, s, -2.8, 1.0, 0.3, 2.8, 1.06, 1.0);
    g.solid(0x58616b); box(g, s, -2.8, 0.1, -2.4, -0.4, 2.3, -1.9); box(g, s, 0.4, 0.1, -2.4, 2.8, 2.3, -1.9);
    sign(g, s, rec, 0, 2.5, 2.74, 6.2, 0.78);
  }

  // ---------- 병원 (서울아산병원 근처 도로변) ----------
  const HOSP0 = { x: 11480, z: 4343 };
  function findSite(cx, cz, dmin, dmax, r, offs) {
    const cand = [];
    for (const sg of C.segments) {
      if (sg.component !== C.mainComponent || sg.road.bridge || sg.tunnel || sg.len < 30) continue;
      const a = C.nodes[sg.a], u = sg.len / 2, px = a.x + sg.dx * u, pz = a.z + sg.dz * u, d = hyp(px - cx, pz - cz);
      if (d >= dmin && d <= dmax) cand.push({ sg, px, pz, d });
    }
    cand.sort((a, b) => a.d - b.d);
    for (const c of cand) {
      const nxr = -c.sg.dz, nzr = c.sg.dx;
      for (const off of offs) for (const sd of [1, -1]) {
        const x = c.px + nxr * off * sd, z = c.pz + nzr * off * sd;
        if (blocked(x, z, r)) continue;
        return { s: frame(x, z, -nxr * sd, -nzr * sd, C.groundY(x, z)), c };
      }
    }
    return null;
  }
  function placeHospital() { const f = findSite(HOSP0.x, HOSP0.z, 0, 1800, 17, [27, 33, 40]); if (f) buildHospital(f.s, f.c); }
  function placeStation() { const L = map.landmarks[0], f = findSite(L.p[0], -L.p[1], 380, 1500, 14, [22, 28, 35]); if (f) buildStation(f.s, f.c); }
  function buildHospital(s, c) {
    const g = W.chunk(s.cx, s.cz, 'street');
    g.solid(0x9ea4ab); box(g, s, -17, -0.05, -13, 17, 0.1, 13.5);
    g.solid(0xe9ecef); box(g, s, -14, 0.1, -12, 14, 17.5, 2);
    g.solid(0xdfe4ea); box(g, s, -5, 17.5, -10, 9, 22.5, -1);
    g.solid(0xc9ced4); box(g, s, -14.3, 17.5, -12.3, 14.3, 17.9, 2.3);
    g.solid(0x5d7a99);
    for (let f = 0; f < 4; f++) { const y0 = 3.2 + f * 3.9; box(g, s, -13, y0, 2, 13, y0 + 1.5, 2.1); box(g, s, 14, y0, -11, 14.1, y0 + 1.5, 1); box(g, s, -14.1, y0, -11, -14, y0 + 1.5, 1); }
    g.solid(0xffffff); box(g, s, 8, 9, 2, 12, 13, 2.08);
    g.solid(0xd32f2f); box(g, s, 9.6, 9.4, 2.08, 10.4, 12.6, 2.16); box(g, s, 8.4, 10.6, 2.08, 11.6, 11.4, 2.16);
    g.solid(0xf4f6f8); box(g, s, -8.5, 0.1, 8.2, -8.0, 4.4, 8.7); box(g, s, 8.0, 0.1, 8.2, 8.5, 4.4, 8.7);
    g.solid(0xd32f2f); box(g, s, -9, 4.4, 2, 9, 4.9, 9.2);
    g.solid(0xf4f6f8); box(g, s, -9, 4.9, 2, 9, 5.1, 9.2);
    g.solid(0x2b3a4a); box(g, s, -4, 0.1, 1.9, 4, 3.3, 2.05);
    sign(g, s, SIGNS.hosp, 0, 15.2, 2.12, 14, 1.7);
    sign(g, s, SIGNS.er, 0, 3.55, 9.24, 7.6, 0.85);
    const p0 = wp(s, -14, -12), p1 = wp(s, 14, 2);
    C.addBox(Math.min(p0[0], p1[0]), Math.min(p0[1], p1[1]), Math.max(p0[0], p1[0]), Math.max(p0[1], p1[1]), s.y, s.y + 22, true);
    const hx0 = Math.min(p0[0], p1[0]) - 17, hx1 = Math.max(p0[0], p1[0]) + 17, hz0 = Math.min(p0[1], p1[1]) - 17, hz1 = Math.max(p0[1], p1[1]) + 17;
    bb.push([hx0, hx1, hz0, hz1]);
    const door = wp(s, 0, 11);
    Ec.hospital = { s, x: s.cx, z: s.cz, y: s.y, road: { x: c.px, z: c.pz }, door: { x: door[0], z: door[1] }, name: '서울아산병원', bays: [wp(s, -10, 10.5), wp(s, 10, 10.5)] };
  }
  function buildStation(s, c) {
    const g = W.chunk(s.cx, s.cz, 'street');
    g.solid(0x8d939a); box(g, s, -15, -0.05, -10, 15, 0.1, 12);
    g.solid(0xdfe3e8); box(g, s, -11, 0.1, -9, 11, 10.5, 2);
    g.solid(0x1c3d7a); box(g, s, -11.3, 10.5, -9.3, 11.3, 11.1, 2.3); box(g, s, -11.1, 6.2, 2, 11.1, 6.9, 2.14);
    g.solid(0x4a6a96);
    for (let f = 0; f < 2; f++) { const y0 = 1.2 + f * 4.6 + (f ? 0.6 : 0); box(g, s, -10, y0, 2, -2, y0 + 1.7, 2.1); box(g, s, 2, y0, 2, 10, y0 + 1.7, 2.1); }
    g.solid(0x14233f); box(g, s, -1.6, 0.1, 1.95, 1.6, 2.7, 2.1);
    g.solid(0x1c3d7a); box(g, s, -2.4, 3.0, 2, 2.4, 3.3, 3.2);
    g.solid(0xe9ecef); box(g, s, -9, 0.1, 6, -4, 0.14, 11.5);
    sign(g, s, SIGNS.police, 0, 7.15, 2.18, 11, 1.5);
    sign(g, s, SIGNS.p112, 0, 3.35, 3.24, 4.4, 0.6);
    const p0 = wp(s, -11, -9), p1 = wp(s, 11, 2);
    C.addBox(Math.min(p0[0], p1[0]), Math.min(p0[1], p1[1]), Math.max(p0[0], p1[0]), Math.max(p0[1], p1[1]), s.y, s.y + 11.5, true);
    bb.push([Math.min(p0[0], p1[0]) - 14, Math.max(p0[0], p1[0]) + 14, Math.min(p0[1], p1[1]) - 14, Math.max(p0[1], p1[1]) + 14]);
    const door = wp(s, 0, 4.4);
    Ec.station = { s, x: s.cx, z: s.cz, y: s.y, road: { x: c.px, z: c.pz }, door: { x: door[0], z: door[1] }, name: '송파경찰서', bays: [wp(s, -9, 8.5), wp(s, 9, 8.5)] };
  }
  function placeStatic() {
    const L = map.landmarks[0], lx = L.p[0], lz = -L.p[1];
    for (const b of map.buildings) { let a = 1e9, c = -1e9, d = 1e9, e = -1e9; for (const p of b.p) { if (p[0] < a) a = p[0]; if (p[0] > c) c = p[0]; if (-p[1] < d) d = -p[1]; if (-p[1] > e) e = -p[1]; } bb.push([a, c, d, e]); }
    try { placeHospital(); } catch (e) { console.error('hospital', e); }
    try { placeStation(); } catch (e) { console.error('station', e); }
    const cand = [];
    for (const s of C.segments) {
      if (s.component !== C.mainComponent || s.road.bridge || s.tunnel || s.road.t === 'trunk' || s.len < 36) continue;
      const a = C.nodes[s.a], u = s.len / 2, px = a.x + s.dx * u, pz = a.z + s.dz * u, d = hyp(px - lx, pz - lz);
      if (d < 2300) cand.push({ s, px, pz, d });
    }
    cand.sort((a, b) => a.d - b.d);
    const plan = ['store', 'store', 'atm', 'store', 'garage', 'home', 'store', 'fence', 'home', 'store', 'atm', 'home'], used = [];
    let pi = 0;
    for (const c of cand) {
      if (pi >= plan.length) break;
      if (used.some(u => hyp(u[0] - c.px, u[1] - c.pz) < 230)) continue;
      const type = plan[pi], nxr = -c.s.dz, nzr = c.s.dx, off = type === 'atm' ? 6.8 : (type === 'store' ? 12.5 : type === 'home' ? 13.5 : 14.5);
      let site = null;
      for (const sd of [1, -1]) {
        const x = c.px + nxr * off * sd, z = c.pz + nzr * off * sd;
        if (!blocked(x, z, type === 'atm' ? 1.2 : 5.2)) { site = { x, z, nx: -nxr * sd, nz: -nzr * sd }; break; }
      }
      if (!site) continue;
      used.push([c.px, c.pz]); pi++;
      const y = C.groundY(site.x, site.z), s = frame(site.x, site.z, site.nx, site.nz, y);
      s.type = type; s.road = { x: c.px, z: c.pz };
      if (type === 'store') {
        const brand = BRANDS[Ec.stores.length % 3], rec = T.storeBand(brand);
        booth(s, rec, brand === 'GS25' ? 0x1f4fa8 : brand === 'CU' ? 0x5a2d82 : 0xe8681c);
        s.brand = brand; s.cool = 0; s.rob = null;
        const cp = wp(s, 0, -0.7); s.clerk = { x: cp[0], z: cp[1] };
        const ap = wp(s, 3.9, 0.45); Ec.atms.push({ x: ap[0], z: ap[1], y, s });
        const g = W.chunk(ap[0], ap[1], 'street'); g.solid(0x2c3036); box(g, s, 3.35, 0.0, 0.0, 4.45, 2.1, 0.9); g.solid(0x4fe0a0); box(g, s, 3.5, 1.35, 0.9, 4.3, 1.75, 0.94);
        sign(g, s, SIGNS.atm, 3.9, 2.15, 0.95, 1.1, 0.4);
        Ec.stores.push(s);
      } else if (type === 'home') {
        const hi = Ec.homes.length, H0 = HOMES[hi], g = W.chunk(site.x, site.z, 'street');
        g.solid(0x9ea4ab); box(g, s, -3.2, -0.05, -2.2, 3.2, 0.1, 3.0);
        g.solid(H0.col); box(g, s, -3.0, 0.1, -2.2, 3.0, 5.2 + hi * 2.4, -1.9); box(g, s, -3.0, 0.1, -2.2, -2.7, 5.2 + hi * 2.4, 1.2); box(g, s, 2.7, 0.1, -2.2, 3.0, 5.2 + hi * 2.4, 1.2);
        g.solid(0xe8e2d0); box(g, s, -3.2, 3.0, -2.2, 3.2, 3.25, 3.0);
        g.solid(0x2b2f36); box(g, s, -1.0, 0.1, -1.9, 1.0, 2.5, -1.7);
        sign(g, s, SIGNS['home' + hi], 0, 3.3, 3.04, 5.6, 0.9);
        s.hi = hi; s.door = { x: wp(s, 0, 1.6)[0], z: wp(s, 0, 1.6)[1] }; s.cool = 0; Ec.homes.push(s);
      } else if (type === 'atm') {
        const g = W.chunk(site.x, site.z, 'street'); g.solid(0x2c3036); box(g, s, -0.55, 0.0, -0.45, 0.55, 2.1, 0.45); g.solid(0x4fe0a0); box(g, s, -0.4, 1.35, 0.45, 0.4, 1.75, 0.49);
        sign(g, s, SIGNS.atm, 0, 2.15, 0.5, 1.1, 0.4); Ec.atms.push({ x: site.x, z: site.z, y, s });
      } else {
        const rec = type === 'garage' ? SIGNS.garage : SIGNS.fence, g = W.chunk(site.x, site.z, 'street');
        g.solid(0x8d939a); box(g, s, -4.2, -0.05, -3.2, 4.2, 0.1, 3.0);
        g.solid(type === 'garage' ? 0xd7dde3 : 0xcdb98a); box(g, s, -4.1, 0.1, -3.2, 4.1, 4.2, -3.0); box(g, s, -4.2, 0.1, -3.2, -4.0, 4.2, 3.0); box(g, s, 4.0, 0.1, -3.2, 4.2, 4.2, 3.0);
        g.solid(type === 'garage' ? 0xd32f2f : 0x35506b); box(g, s, -4.4, 4.2, -3.4, 4.4, 4.5, 3.2);
        sign(g, s, rec, 0, 3.4, 3.24, 7.4, 0.95);
        s.zone = { x: c.px, z: c.pz }; Ec[type] = s;
      }
    }
  }
  Ec.pre = function () {
    if (!C.segments || !T.plain) return;
    SIGNS.atm = T.plain('h', 'ec_atm', 'ATM', '#1d4fa8', '#ffffff');
    HOMES.forEach((h, i) => { SIGNS['home' + i] = T.plain('wide', 'ec_home' + i, h.name, i === 2 ? '#1c2f45' : '#4a3f33', '#ffe9c0', won(h.price)); });
    SIGNS.garage = T.plain('wide', 'ec_garage', '스피드 카센터', '#d32f2f', '#ffffff', 'GPS 제거 · 도색 · 수리');
    SIGNS.hosp = T.plain('wide', 'ec_hosp', '서울아산병원', '#0f6b4f', '#ffffff', '응급의료센터 · 24시간');
    SIGNS.er = T.plain('wide', 'ec_er', '응급실', '#b71c1c', '#ffffff', '119 구급차 전용');
    SIGNS.police = T.plain('wide', 'ec_police', '송파경찰서', '#1c3d7a', '#ffffff', '112 · 경찰');
    SIGNS.p112 = T.plain('wide', 'ec_p112', '112 신고', '#0d2147', '#8fb7ff');
    SIGNS.fence = T.plain('wide', 'ec_fence', '중고차 매입', '#35506b', '#ffe9a8', '현금 즉시 지급');
    for (const b of BRANDS) T.storeBand(b);
    try { placeStatic(); } catch (e) { console.error('economy placeStatic', e); }
  };

  // ---------- 초기화·훅 ----------
  Ec.init = function () {
    Pl = SG.player; H = SG.hud; I = SG.input; M = SG.missions; Po = SG.police; Cb = SG.combat; P = SG.people;
    M.bank = 0;
    M.hasSave = Ec.hasSave;
    M.begin = cont => {
      Ec.started = true;
      if (cont) Ec.load(); else { Ec.bank = 0; Ec.pts = 0; Ec.irr = false; Ec.pos = null; Ec.owned = {}; }
      const p = Ec.pos, pv = Ec.posVeh; Ec.pos = Ec.posVeh = null;
      if (cont && p && isFinite(p.x) && isFinite(p.z)) Pl.teleport(p.x, p.z, p.yaw || 0, () => {
        if (!pv || !V.spawn) return;
        const v = V.spawn(pv.type, p.x, p.z, p.yaw || 0, {}); if (!v) return; v.gps = pv.gps; v.stolen = pv.stolen; Pl.enter(v);
      });
    };
    const rep = Po.report;
    Po.report = function (kind, amount, x, z) {
      const lv = Po.level; rep.call(this, kind, amount, x, z);
      if (SG.app.state !== 'play') return;
      if (PTS[kind]) addPts(PTS[kind] * (kind === 'gun' ? 1 : 1));
      if (PTS[kind] && kind !== 'gun' && Pl) { Ec.hot.push({ x: Pl.x, z: Pl.z, t: SG.app.t }); if (Ec.hot.length > 8) Ec.hot.shift(); }
    };
    for (const s of Ec.stores) {   // 점원
      const col = P.col || (h => h);
      s.clk = P.addActor({ x: s.clerk.x, z: s.clerk.z, y: s.y, yaw: Math.atan2(s.fx, s.fz), pose: 0, spd: 0, cs: col(s.brand === 'GS25' ? 0x1f4fa8 : s.brand === 'CU' ? 0x7b3fb0 : 0xe8681c), cp: col(0x2a2a30) });
    }
    const el = document.createElement('div'); el.id = 'econ'; el.style.cssText = 'position:fixed;right:24px;bottom:104px;z-index:6;font:700 12.5px system-ui,sans-serif;color:#e8eef5;text-align:right;text-shadow:0 1px 3px #000;pointer-events:none;line-height:1.5;display:none';
    document.body.appendChild(el); Ec.el = el;
    window.addEventListener('beforeunload', () => { if (Ec.started) Ec.save(); });
    const rs = document.getElementById('pResume');
    if (rs) { const b = document.createElement('button'); b.className = 'btn'; b.id = 'pSave'; b.textContent = '저장하고 메뉴로'; rs.after(b); b.onclick = () => { Ec.save(); b.textContent = '저장 중…'; setTimeout(() => location.reload(), 150); }; }
    setOutfit(0, true);
    M.setWaypoint = (x, z, name, r) => Ec.setTarget(x, z, name, r);
    const nav0 = M.nav; M.nav = function () { if (Ec.target) { const e = document.getElementById('jamsilNav'); if (e) e.style.display = 'none'; return; } nav0.call(M); };
    const chip = document.createElement('div'); chip.id = 'navchip'; chip.style.cssText = 'position:fixed;left:24px;bottom:236px;z-index:6;display:none;padding:8px 14px;border-radius:10px;background:rgba(10,16,26,.72);color:#fff;font:700 14px system-ui,sans-serif;text-shadow:0 1px 3px #000;pointer-events:none;max-width:260px;line-height:1.4';
    document.body.appendChild(chip); Ec.chip = chip;
    initFacilityUI();
  };

  // ---------- 시설 찾기 · 길안내 ----------
  const dist2 = (x, z) => hyp(x - Pl.x, z - Pl.z);
  const dtxt = d => d >= 1000 ? (d / 1000).toFixed(1) + 'km' : Math.round(d) + 'm';
  function facilities() {
    const L = [];
    for (const s of Ec.stores) { const p = wp(s, 0, 3.4); L.push({ g: '편의점', n: s.brand + ' 편의점', x: p[0], z: p[1] }); }
    for (const a of Ec.atms) { const p = [a.x + a.s.fx * 1.4, a.z + a.s.fz * 1.4], st = a.s.brand; L.push({ g: 'ATM', n: 'ATM · ' + (st ? st + ' 옆' : '길가'), x: p[0], z: p[1] }); }
    for (const h of Ec.homes) L.push({ g: '집', n: HOMES[h.hi].name + (Ec.owned[h.hi] ? ' (내 집)' : ' · ' + won(HOMES[h.hi].price)), x: h.door.x, z: h.door.z });
    if (Ec.garage) L.push({ g: '차량 서비스', n: '스피드 카센터 (GPS 제거)', x: Ec.garage.zone.x, z: Ec.garage.zone.z });
    if (Ec.hospital) L.push({ g: '병원·경찰서', n: Ec.hospital.name + ' (응급실)', x: Ec.hospital.door.x, z: Ec.hospital.door.z });
    if (Ec.station) L.push({ g: '병원·경찰서', n: Ec.station.name + ' (경찰서)', x: Ec.station.door.x, z: Ec.station.door.z });
    if (Ec.fence) L.push({ g: '차량 서비스', n: '중고차 매입소 (장물)', x: Ec.fence.zone.x, z: Ec.fence.zone.z });
    L.forEach((f, i) => { f.id = i; f.d = dist2(f.x, f.z); });
    return L;
  }
  function fillFac(sel) {
    const keep = sel.value, L = facilities().sort((a, b) => a.d - b.d); Ec.fac = L;
    sel.textContent = ''; const o0 = document.createElement('option'); o0.value = ''; o0.textContent = '시설 찾기'; sel.appendChild(o0);
    for (const g of ['ATM', '편의점', '집', '병원·경찰서', '차량 서비스']) {
      const og = document.createElement('optgroup'); og.label = g;
      for (const f of L) if (f.g === g) { const o = document.createElement('option'); o.value = String(f.id); o.textContent = f.n + ' · ' + dtxt(f.d); og.appendChild(o); }
      sel.appendChild(og);
    }
    sel.value = keep;
  }
  function initFacilityUI() {
    const pl = document.getElementById('mapplace'); if (!pl) return;
    const sel = document.createElement('select'); sel.id = 'mapfac'; sel.setAttribute('aria-label', '시설 찾기');
    sel.style.cssText = 'border:1px solid #59667a;background:#1b2738;color:#fff;padding:6px 10px;border-radius:5px;cursor:pointer';
    pl.after(sel); fillFac(sel);
    sel.addEventListener('mousedown', () => fillFac(sel)); sel.addEventListener('focus', () => fillFac(sel));
    sel.onchange = () => { const f = (Ec.fac || []).find(q => String(q.id) === sel.value); if (!f) return; pl.value = ''; Ec.pick(f.x, f.z, f.n.replace(/ · ₩.*$/, ''), 7); sfx('ui'); };
    const go = document.createElement('button'); go.id = 'mapnavgo'; go.textContent = '길안내 시작';
    go.style.cssText = 'border:1px solid #59667a;background:#2a5fd0;color:#fff;padding:6px 14px;border-radius:5px;cursor:pointer;font-weight:750';
    sel.after(go); Ec.goBtn = go;
    go.addEventListener('click', () => {
      if (Ec.target) { Ec.setTarget(null); Ec.picked = null; sel.value = ''; pl.value = ''; go.textContent = '길안내 시작'; H.toast('길안내를 해제했습니다', 'ok'); return; }
      if (!Ec.picked) { H.toast('목적지를 먼저 고르세요', 'bad'); sfx('deny'); return; }
      const p = Ec.picked; Ec.setTarget(p.x, p.z, p.name, p.radius); H.toast('길안내 시작 · ' + p.name, 'ok'); sfx('ui');
    });
    setInterval(() => { const bm = document.getElementById('bigmap'); if (bm && bm.classList.contains('show') && document.activeElement !== sel && SG.app.state === 'play') fillFac(sel); }, 900);
  }
  Ec.pick = (x, z, name, radius) => { Ec.picked = { x, z, name, radius: radius || 7 }; if (Ec.goBtn && !Ec.target) Ec.goBtn.textContent = '길안내 시작 · ' + name; };
  let routeT = -9, lastDrive = null;
  Ec.setTarget = (x, z, name, radius) => {
    if (x == null) { Ec.target = null; M.way = null; M.target = null; M.gps = []; M.gpsGuide = null; const s = document.getElementById('mapfac'); if (s) s.value = ''; if (Ec.chip) Ec.chip.style.display = 'none'; if (Ec.goBtn) Ec.goBtn.textContent = Ec.picked ? '길안내 시작 · ' + Ec.picked.name : '길안내 시작'; return; }
    Ec.target = { x, z, name: name || '목적지', radius: radius || 7 };
    M.way = { x, z, name: Ec.target.name, radius: Ec.target.radius }; M.target = M.way; M.gpsCol = '#ffffff'; routeT = -9; if (Ec.goBtn) Ec.goBtn.textContent = '길안내 해제';
  };
  function routeTo(tx, tz) {
    const start = [Pl.x, Pl.z], end = [tx, tz];
    try {
      if (dist2(tx, tz) < 25) return [start, end];
      if (Pl.veh) { const r = C.drivingDirections(Pl.x, Pl.z, tx, tz, Pl.y); const last = r.points[r.points.length - 1]; return r.kind === 'complete' ? [start, ...r.points, end] : (last ? [start, ...r.points] : [start, end]); }
      const p = C.routePoints(Pl.x, Pl.z, tx, tz, Pl.y); return p.length ? [start, ...p, end] : [start, end];
    } catch (e) { return [start, end]; }
  }
  function navTick(t) {
    const tg = Ec.target, chip = Ec.chip; if (!tg) return;
    const d = dist2(tg.x, tg.z);
    if (d < tg.radius) { H.banner('도착', tg.name, 2.4, '#3fe0b5'); Ec.setTarget(null); return; }
    if (t - routeT > (Pl.veh ? 0.6 : 1.0) || lastDrive !== !!Pl.veh) { routeT = t; lastDrive = !!Pl.veh; M.gps = routeTo(tg.x, tg.z); }
    let nx = tg.x, nz = tg.z; const g = M.gps; if (g && g.length > 1) for (let i = 1; i < g.length; i++) if (hyp(g[i][0] - Pl.x, g[i][1] - Pl.z) > 14) { nx = g[i][0]; nz = g[i][1]; break; }
    const cam = G.cam, dx = nx - Pl.x, dz = nz - Pl.z, fx = cam.tx - cam.x, fz = cam.tz - cam.z, ang = Math.atan2(dx * fz - dz * fx, dx * fx + dz * fz), ar = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8];
    chip.style.display = 'block'; chip.innerHTML = '<span style="font-size:22px;margin-right:8px">' + ar + '</span><span style="font-weight:500;font-size:12.5px;color:#cfd8e3">길안내 중 · 지도(M)에서 해제</span>';
  }
  function setOutfit(i, quiet) {
    outfit = i; const col = P && P.col, o = OUTFITS[i]; if (!Pl || !col) return;
    Pl.cs = col(o[0]); Pl.cp = col(o[1]); if (!quiet) { sfx('door'); if (H) H.toast('옷을 갈아입었다', 'ok'); }
  }
  Ec.onJack = function (v) {   // player.js 차량 탈취에서 호출 (수배 가산 없음)
    v.stolen = true; v.gps = !!GPS_TYPES[v.type] || Math.random() < 0.22;
    if (H) H.toast('차량 탈취', 'bad');
    addPts(PTS.carjack);
    if (v.gps) setTimeout(() => { if (Pl.veh === v && H) H.toast('GPS 추적 장치 작동 중 · 카센터에서 제거하세요', 'bad'); }, 1800);
  };
  Ec.evadeMul = function () {   // 경찰이 알아보는 정도: >1 이면 따돌리기 어렵고 <1 이면 쉽다
    const m = Ec.mark; if (!m) return 1; let k = 1;
    if (Pl.veh) k *= Pl.veh === m.veh ? 1.35 : (m.veh ? 0.55 : 0.75);
    else { k *= m.veh ? 0.7 : 1; k *= (Pl.cs === m.cs && Pl.cp === m.cp) ? 1.15 : 0.6; }
    return k;
  };

  // ---------- 매 프레임 ----------
  function near(x, z, r) { return hyp(Pl.x - x, Pl.z - z) < r; }
  function atmMenu() {
    const o = { title: 'ATM', get desc() { return '소지 현금 ' + won(M.money) + '\n은행 잔액 ' + won(Ec.bank) + '\n체포되면 소지 현금의 절반이 압수됩니다. 은행에 넣어두면 안전해요.'; }, items: [] };
    const tx = (dep, amt) => () => { const a = dep ? Math.min(amt, M.money) : Math.min(amt, Ec.bank); if (a <= 0) { sfx('deny'); return true; } if (dep) { M.money -= a; Ec.bank += a; } else { Ec.bank -= a; M.money += a; } dirty = true; sfx('ui'); return true; };
    o.items.push({ label: '전액 입금', get right() { return won(M.money); }, get off() { return M.money <= 0; }, fn: tx(true, 1e12) });
    o.items.push({ label: '₩100,000 입금', get off() { return M.money < 100000; }, fn: tx(true, 100000) });
    o.items.push({ label: '₩100,000 출금', get off() { return Ec.bank < 100000; }, fn: tx(false, 100000) });
    o.items.push({ label: '전액 출금', get right() { return won(Ec.bank); }, get off() { return Ec.bank <= 0; }, fn: tx(false, 1e12) });
    o.items.push({ label: '닫기', fn: () => false });
    H.menu(o);
  }
  function homeMenu(h) {
    const D0 = HOMES[h.hi], own = !!Ec.owned[h.hi], o = { title: D0.name, get desc() { return own ? '내 집입니다.\n여기서 진행도를 저장하고, 수배를 피해 숨을 수 있어요.' : '가격 ' + won(D0.price) + '\n보유 ' + won(Ec.total()) + ' (현금 + 은행)'; }, items: [] };
    if (!own) {
      o.items.push({ label: '구매하기', right: won(D0.price), get off() { return Ec.total() < D0.price; }, fn: () => { Ec.charge(D0.price); Ec.owned[h.hi] = true; dirty = true; Ec.save(); H.banner('내 집 마련', D0.name + ' · 이제 이곳에서 저장하고 숨을 수 있어요', 3.2, '#3fe0b5'); return false; } });
    } else {
      o.items.push({ label: '저장하기', sub: '지금 위치에서 이어서 시작', fn: () => { dirty = true; Ec.save(); H.toast('저장했습니다', 'ok'); return false; } });
      o.items.push({ label: '은닉처에서 숨기', sub: '경찰이 못 보는 곳에서만 · 수배 해제 · 재사용 ' + Math.round(D0.cd / 60) + '분', get off() { return Po.level === 0 || SG.app.t < h.cool; }, fn: () => {
        if (Po.seen) { H.toast('경찰이 보고 있어서 들어갈 수 없다', 'bad'); sfx('deny'); return true; }
        Po.clear(); Ec.mark = null; h.cool = SG.app.t + D0.cd; H.banner('은닉 성공', '수배가 해제됐습니다', 3, '#3fe0b5'); return false; } });
    }
    o.items.push({ label: '닫기', fn: () => false });
    H.menu(o);
  }
  function startRob(s) {
    const t = SG.app.t; s.rob = { t0: t, x: Pl.x, z: Pl.z }; s.clk.pose = 9;
    H.bubble(s.clk.x, s.y + 2.1, s.clk.z, '제발… 다 가져가세요!', 3); Po.report('robbery', 38);
    H.toast('편의점 강도 · ' + s.brand, 'bad');
  }
  function robTick(s, t, dt) {
    const r = s.rob; if (!r) return;
    const fail = (!Cb.armed || Pl.veh || !near(s.clerk.x, s.clerk.z, 6.5) || Cb.screen);
    if (fail) { s.rob = null; s.clk.pose = 0; s.cool = t + 40; if (H) H.toast('강도 실패 · 점원이 금고를 잠갔다', 'bad'); return; }
    const k = clamp((t - r.t0) / 4, 0, 1);
    if (H) H.tip('강도 진행 중… ' + Math.round(k * 100) + '%', 0.2);
    if (k >= 1) {
      const take = Math.round((60000 + Math.random() * 220000) / 1000) * 1000; payIn(take); s.rob = null; s.clk.pose = 0; s.cool = t + 300;
      addPts(PTS.robbery); H.banner('강도 성공', won(take) + ' 확보 · 경찰이 출동했습니다', 3, '#ff8a5a'); sfx('cash');
      H.bubble(s.clk.x, s.y + 2.1, s.clk.z, '살려주세요…', 3);
    }
  }
  Ec.update = function (dt, last) {
    if (!last) return;
    if (SG.app.state !== 'play' || !Pl || !M) return;
    const t = SG.app.t, modal = H && H.modal();
    const hs = Ec.hospital;   // 병원 앞 대기 구급차: 가까이 갔을 때만 세운다
    if (hs && (hs.chkT = (hs.chkT || 0) - dt) <= 0) {
      hs.chkT = 1.2; const d = hyp(hs.x - Pl.x, hs.z - Pl.z);
      if (d < 170 && !hs.cars) {
        hs.cars = []; const yaw = Math.atan2(hs.s.fx, hs.s.fz);
        for (const b of hs.bays) { const v = V.spawn('truck', b[0], b[1], yaw, { ctrl: 'parked', y: hs.y, paint: 0xf6f7f9, amb: true }); if (v) { v.keep = true; v.name = '119 구급차'; hs.cars.push(v); } }
      } else if (d > 340 && hs.cars) { for (const v of hs.cars) if (!v.dead) V.remove(v); hs.cars = null; }
    }
    const ps = Ec.station;
    if (ps && (ps.chkT = (ps.chkT || 0) - dt) <= 0) {
      ps.chkT = 1.4; const d = hyp(ps.x - Pl.x, ps.z - Pl.z);
      if (d < 170 && !ps.cars) {
        ps.cars = []; const yaw = Math.atan2(ps.s.fx, ps.s.fz);
        for (const b of ps.bays) { const v = V.spawn('police', b[0], b[1], yaw, { ctrl: 'parked', y: ps.y }); if (v) { v.keep = true; ps.cars.push(v); } }
      } else if (d > 340 && ps.cars) { for (const v of ps.cars) if (!v.dead) V.remove(v); ps.cars = null; }
    }
    // 상단 표시
    if (Ec.el) {
      let nr = null, nd = 1e9; for (const a of Ec.atms) { const d = hyp(a.x - Pl.x, a.z - Pl.z); if (d < nd) { nd = d; nr = a; } }
      let at = ''; if (nr) { const cam = G.cam, dx = nr.x - Pl.x, dz = nr.z - Pl.z, fx = cam.tx - cam.x, fz = cam.tz - cam.z, ang = Math.atan2(dx * fz - dz * fx, dx * fx + dz * fz), ar = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8]; at = '<br>가까운 ATM ' + (nd < 12 ? '· 바로 앞' : ar + ' ' + Math.round(nd) + 'm'); }
      Ec.el.style.display = ''; Ec.el.innerHTML = '은행 ' + won(Ec.bank) + at + (Ec.homes.length ? '<br>내 집 ' + Object.keys(Ec.owned).length + '/' + Ec.homes.length : '') + '<br>범죄 프로필 · ' + Ec.rank() + (Cb && Cb.priors ? ' · 전과 ' + Cb.priors + '범' : '');
    }
    // 경찰 기억 갱신 (경찰이 보고 있을 때의 차량·옷을 기억한다)
    if (Po.level > 0) {
      if (Po.seen || !Ec.mark) Ec.mark = { veh: Pl.veh || null, cs: Pl.cs, cp: Pl.cp };
      else if (t - noteT > 12 && Ec.evadeMulNow !== undefined && Ec.evadeMulNow !== Ec.evadeMul()) { const k = Ec.evadeMul(); if (k < 0.99) { noteT = t; H.toast('수배 정보와 달라 보인다 · 경찰이 알아보기 어렵다', 'ok'); } }
      Ec.evadeMulNow = Ec.evadeMul();
    } else { Ec.mark = null; Ec.evadeMulNow = undefined; }
    // 핫존
    for (let i = Ec.hot.length - 1; i >= 0; i--) if (t - Ec.hot[i].t > 420) Ec.hot.splice(i, 1);
    if (Po.level === 0 && t > coolHot && !Po.busting) for (const h of Ec.hot) if (t - h.t > 25 && near(h.x, h.z, 130)) { coolHot = t + 90; Po.report('hot', 14); break; }
    // GPS
    const v = Pl.veh;
    if (v && v.gps) { if (Po.level > 0) Po.knowT = t + 3; else if (t > gpsT) { gpsT = t + 22; Po.report('gps', 14); } } else gpsT = Math.max(gpsT, t + 4);
    // 옷 갈아입기
    if (!modal && !Pl.veh && !(Cb && Cb.screen) && I.hit('KeyY')) setOutfit((outfit + 1) % OUTFITS.length);
    navTick(t);
    // 상호작용
    let tip = '', act = null;
    if (!modal && !(Cb && Cb.screen) && !Pl.tp) {
      if (!Pl.veh) {
        for (const a of Ec.atms) if (near(a.x, a.z, 2.3)) { tip = 'E · ATM (입금·출금)'; act = atmMenu; break; }
        if (!act) for (const h of Ec.homes) if (near(h.door.x, h.door.z, 3)) { tip = 'E · ' + HOMES[h.hi].name + (Ec.owned[h.hi] ? ' (내 집)' : ' · ' + won(HOMES[h.hi].price)); act = () => homeMenu(h); break; }
        if (!act) for (const s of Ec.stores) {
          if (s.rob || !near(s.clerk.x, s.clerk.z, 4.2)) continue;
          if (t < s.cool) { tip = s.brand + ' · 문을 닫았다'; break; }
          if (Cb.armed) { tip = 'E · 강도 (총을 든 채로 4초 버티기)'; act = () => startRob(s); } else tip = 'Q로 권총을 꺼내면 강도를 할 수 있어요';
          break;
        }
      } else if (Math.abs(v.spd) < 3) {
        const gz = Ec.garage && Ec.garage.zone, fz = Ec.fence && Ec.fence.zone;
        if (gz && near(gz.x, gz.z, 7)) { tip = 'E · 카센터 입고 · GPS 제거·도색·수배 정보 초기화 ' + won(GARAGE_FEE); act = garageIn; }
        else if (fz && near(fz.x, fz.z, 7) && v.stolen) { tip = 'E · 장물 판매 ' + won(price(v)) + (v.gps ? ' (GPS 제거 필요)' : ''); act = fenceSell; }
      }
    }
    if (tip && H && !(Ec.stores.some(s => s.rob))) H.tip(tip, 0.15);
    if (act && I.hit('KeyE')) act();
    for (const s of Ec.stores) robTick(s, t, dt);
    if (Cb && Cb.priors !== Ec.lastPriors) { Ec.lastPriors = Cb.priors; dirty = true; }
    // 저장
    saveT -= dt; if (dirty && saveT <= 0) { saveT = 5; Ec.save(); }
  };
  const price = v => Math.round((SELL[v.type] || 1500000) * 0.35 / 10000) * 10000;
  function garageIn() {
    const v = Pl.veh;
    if (Po.level > 0 && Po.seen) { H.toast('경찰이 보고 있어서 입고할 수 없다', 'bad'); sfx('deny'); return; }
    if (Ec.total() < GARAGE_FEE) { H.toast('돈이 부족해요 (' + won(GARAGE_FEE) + ')', 'bad'); sfx('deny'); return; }
    Ec.charge(GARAGE_FEE); v.gps = false; Ec.mark = null; if (Po.level > 0) Po.clear();
    H.banner('카센터 입고 완료', 'GPS 제거 · 도색 · 수배 정보가 초기화됐습니다', 3, '#3fe0b5'); sfx('ui');
  }
  function fenceSell() {
    const v = Pl.veh;
    if (v.gps) { H.toast('GPS가 달린 차는 안 받는다 · 카센터에서 먼저 떼고 와', 'bad'); sfx('deny'); return; }
    if (Po.level > 0) { H.toast('수배 중엔 거래 안 한다', 'bad'); sfx('deny'); return; }
    const p = price(v); Pl.exit(true); V.remove(v); payIn(p); sfx('cash');
    H.banner('장물 판매', '+' + won(p), 3, '#ffcb80');
  }

  // ---------- 월드 표시 ----------
  Ec.draw = function () {
    if (SG.app.state !== 'play' || !Pl) return;
    const cam = G.cam, t = SG.app.t, b = 0.25 + 0.1 * Math.sin(t * 4);
    const zones = [[Ec.garage, 255, 90, 90], [Ec.fence, 255, 214, 90]];
    for (const [s, r, g, bl] of zones) if (s && s.zone && hyp(s.zone.x - cam.x, s.zone.z - cam.z) < 160) G.glow(s.zone.x, C.groundY(s.zone.x, s.zone.z) + 0.4, s.zone.z, 3.2 + b, r, g, bl, 2);
    for (const h of Ec.homes) if (hyp(h.door.x - cam.x, h.door.z - cam.z) < 200) G.glow(h.door.x, h.y + 1.2, h.door.z, 2.2 + b, Ec.owned[h.hi] ? 90 : 255, Ec.owned[h.hi] ? 200 : 214, Ec.owned[h.hi] ? 255 : 90, 2);
    if (Ec.hospital && hyp(Ec.hospital.x - cam.x, Ec.hospital.z - cam.z) < 320) { const hh = Ec.hospital; G.glow(hh.door.x, hh.y + 3.4, hh.door.z, 3.4 + b, 255, 70, 70, 2); const q = hh.s; G.glow(hh.x + q.rx * 10 + q.fx * 2.2, hh.y + 11, hh.z + q.rz * 10 + q.fz * 2.2, 5 + b, 255, 60, 60, 2); }
    if (Ec.station && hyp(Ec.station.x - cam.x, Ec.station.z - cam.z) < 320) { const q = Ec.station; G.glow(q.door.x, q.y + 3.4, q.door.z, 3 + b, 80, 130, 255, 2); }
    for (const a of Ec.atms) if (hyp(a.x - cam.x, a.z - cam.z) < 260) G.glow(a.x, a.y + 2.2, a.z, 2.6 + b * 2, 90, 255, 170, 2);
    for (const s of Ec.stores) if (hyp(s.cx - cam.x, s.cz - cam.z) < 130) { const p = wp(s, 0, 1.6); G.glow(p[0], s.y + 1.3, p[1], 1.6 + b, 255, 140, 90, 2); }
  };
})();
