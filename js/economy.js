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
  const HOMES = [{ name: '잠실 원룸', price: 3000000, cd: 600, col: 0x6d7f8f }, { name: '리센츠 아파트', price: 6000000, cd: 300, col: 0x8a6f4d }, { name: '잠실 엘스 펜트하우스', price: 9000000, cd: 120, col: 0x2f4f6f }];
  const GARAGE_FEE = 30000, GPS_TYPES = { sports: 1, suv: 1, racer: 1 };
  const SELL = { compact: 1200000, sedan: 2200000, suv: 3600000, sports: 7500000, racer: 6500000, taxi: 1600000, evTaxi: 2800000, truck: 1500000, bus: 4000000, scooter: 700000, van: 3800000, hatch: 1800000, luxury: 7000000, ev: 4200000, coupe: 3000000 };
  const OUTFITS = [[0xd9a21c, 0x27324c], [0x1b1c21, 0x1f2026], [0xb02a2a, 0x2a3a5a], [0xe8e8e4, 0x555a66], [0x2f6a4a, 0x2b2b2b], [0x2b4a9a, 0x1a1a22]];
  let outfit = 0, coolHot = 0, gpsT = 0, noteT = 0, dirty = false, saveT = 0, tipK = '';

  // ---------- 등급 ----------
  const rankOf = () => Ec.irr ? 4 : RT.reduce((r, t, i) => Ec.pts >= t ? i : r, 0);
  Ec.spawnPoint = () => {   // 석방 후 시작 위치: 가장 비싼 보유 주택
    let b = null; for (const h of Ec.homes) if (Ec.owned[h.hi] && (!b || h.hi > b.hi)) b = h;
    if (!b) return null; const p = wp(b, 0, 3.4); return { x: p[0], z: p[1], yaw: Math.atan2(b.fx, b.fz) };
  };
  Ec.rank = () => RANKS[rankOf()];
  Ec.rankFor = (pts, irr) => RANKS[irr ? 4 : RT.reduce((r, t, i) => pts >= t ? i : r, 0)];
  Ec.outfits = OUTFITS;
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
  const payIn = Ec.pay = n => { M.money += n; dirty = true; };

  // ---------- 저장 ----------
  Ec.hasSave = () => { try { return !!localStorage.getItem(KEY); } catch (e) { return false; } };
  Ec.save = () => {
    if (!Ec.started || SG.app.state !== 'play') return;
    try {
      const v = Pl.veh, o = { v: 1, money: M.money, bank: Ec.bank, priors: Cb ? Cb.priors : 0, pts: Ec.pts, irr: Ec.irr, outfit, homes: Ec.owned, wp: Cb && Cb.saveW ? Cb.saveW() : null, tod: SG.env ? SG.env.tod : null, day: SG.env ? SG.env.day : 0, pos: { x: v ? v.x : Pl.x, z: v ? v.z : Pl.z, yaw: v ? v.yaw : Pl.yaw } };
      if (v && !v.dead) o.veh = { type: v.type, gps: !!v.gps, stolen: !!v.stolen };
      localStorage.setItem(KEY, JSON.stringify(o)); dirty = false;
    } catch (e) { }
  };
  Ec.load = () => {
    try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (!s) return false; M.money = Math.max(0, +s.money || 0); Ec.bank = Math.max(0, +s.bank || 0); Ec.pts = +s.pts || 0; Ec.irr = !!s.irr; if (Cb) Cb.priors = s.priors | 0; setOutfit((s.outfit | 0) % OUTFITS.length, true); Ec.owned = s.homes || {}; if (Cb && Cb.loadW) Cb.loadW(s.wp); if (SG.env && typeof s.tod === 'number') { SG.env.tod = clamp(s.tod, 0, 23.99); SG.env.day = s.day | 0; if (SG.env.apply) SG.env.apply(); } Ec.pos = s.pos || null; Ec.posVeh = s.veh || null; return true; } catch (e) { return false; }
  };
  Ec.reset = () => { try { localStorage.removeItem(KEY); } catch (e) { } };

  // ---------- 월드 배치 ----------
  const bb = [];
  const onRoad = (x, z) => { try { return !!C.roadAt(x, z, C.groundY(x, z)); } catch (er) { return false; } };
  function blocked(x, z, r) {
    if (window.OLYMPIC && window.OLYMPIC.blocks(x, z, r)) return true;   // 올림픽공원 조경·능선·호수 위에는 시설을 짓지 않는다
    for (const b of bb) if (x > b[0] - r && x < b[1] + r && z > b[2] - r && z < b[3] + r) return true;
    if (r < 2) return onRoad(x, z);
    const q = r * 0.9; if (onRoad(x, z)) return true;   // 건물 자리가 다른 도로를 덮으면 안 된다
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; if (onRoad(x + Math.cos(a) * q, z + Math.sin(a) * q)) return true; }
    return false;
  }
  function frame(x, z, nx, nz, y) {   // 도로 쪽(n)을 바라보는 축 정렬 프레임
    let fx = 0, fz = 0; if (Math.abs(nx) > Math.abs(nz)) fx = Math.sign(nx) || 1; else fz = Math.sign(nz) || 1;
    return { cx: x, cz: z, fx, fz, rx: -fz, rz: fx, y };
  }
  const wp = (s, lx, lz) => [s.cx + s.rx * lx + s.fx * lz, s.cz + s.rz * lx + s.fz * lz];
  function box(g, s, lx0, y0, lz0, lx1, y1, lz1, faces) {
    const a = wp(s, lx0, lz0), b = wp(s, lx1, lz1);
    g.box(Math.min(a[0], b[0]), s.y + y0, Math.min(a[1], b[1]), Math.max(a[0], b[0]), s.y + y1, Math.max(a[1], b[1]), faces);
  }
  function sign(g, s, rec, lx, y, lz, w, h) { const p = wp(s, lx, lz); W.sign(g, rec, p[0], s.y + y, p[1], w, h, s.fx, s.fz); }
  function colS(s, lx0, lz0, lx1, lz1, y0, y1) { const a = wp(s, lx0, lz0), b = wp(s, lx1, lz1); C.addBox(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), s.y + y0, s.y + y1); }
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
    colS(s, -3, -2.6, 3, -2.45, 0, 3.4); colS(s, -3.1, -2.6, -2.95, 2.4, 0, 3.4); colS(s, 2.95, -2.6, 3.1, 2.4, 0, 3.4); colS(s, -2.9, 0.3, 2.9, 1.0, 0, 1.1);   // 편의점 벽·계산대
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
  Ec.kit = { findSite, frame, wp, box, sign, bb, blocked };   // 교도소(prison.js)가 같은 도구로 건물을 짓는다
  function placeHospital() { const f = findSite(HOSP0.x, HOSP0.z, 0, 1800, 17, [27, 33, 40]); if (f) buildHospital(f.s, f.c); }
  function placeStation() { const L = map.landmarks[0], f = findSite(L.p[0], -L.p[1], 380, 1500, 14, [22, 28, 35]); if (f) buildStation(f.s, f.c); }

  // ---------- 출동 거점(경찰서·파출소·병원·119) ----------
  Ec.depots = [];
  const okMain = sg => sg.component === C.mainComponent && !sg.tunnel && !sg.road.bridge;
  function addDepot(kind, name, s, c, o) {
    const door = wp(s, 0, o.doorLz), gate = o.gate || wp(s, 0, o.doorLz);
    const d = { kind, name, s, x: s.cx, z: s.cz, y: s.y, road: { x: c.px, z: c.pz }, door: { x: door[0], z: door[1] }, gate: { x: gate[0], z: gate[1] }, bays: o.bays, stock: o.stock, cap: o.stock, cars: [], rt: 0, tower: !!o.tower, icon: o.icon, tw: Ec._tw || null }; Ec._tw = null;
    { const ins = o.inside || gate; d.inside = { x: ins[0], z: ins[1] }; } Ec.depots.push(d); return d;
  }
  function rampTower(s) {   // 건물 옆에 차로 올라가 주차하는 램프형 주차타워를 짓는다 (자리가 없으면 null → 옛 장식 타워)
    const PK = SG.parking; if (!PK || !SIGNS.tower) return null;
    Ec._tw = null; const off = PK.findBeside(Ec.kit, s); if (off === null) return null;
    const T2 = PK.build(Ec.kit, s, off[0], off[1], SIGNS.tower); Ec._tw = T2;
    return { gate: T2.gate, inside: T2.inside, T: T2 };
  }
  function tower(g, s, lx0, lz0, lx1, lz1, floors) {   // 주차타워: 층 슬래브·기둥·난간, 차는 앞 게이트로 들어가 보관된다
    const h = 3.5, cx = (lx0 + lx1) / 2;
    g.solid(0x2a2d33); box(g, s, lx0 + 0.3, 0.1, lz0 + 0.3, lx1 - 0.3, floors * h, lz0 + 0.7);
    for (let f = 0; f <= floors; f++) { g.solid(0x8a9099); box(g, s, lx0, f * h, lz0, lx1, f * h + 0.35, lz1); if (f < floors) { g.solid(0xa7adb5); box(g, s, lx0, f * h + 0.35, lz1 - 0.2, lx1, f * h + 1.25, lz1); box(g, s, lx0, f * h + 0.35, lz0, lx0 + 0.2, f * h + 1.25, lz1); box(g, s, lx1 - 0.2, f * h + 0.35, lz0, lx1, f * h + 1.25, lz1); } }
    g.solid(0xc3c8ce); const pil = [lx0 + 0.3, cx - 3.4, cx + 3.4, lx1 - 0.3]; for (const x of pil) box(g, s, x - 0.3, 0.1, lz1 - 0.6, x + 0.3, floors * h, lz1 - 0.1);
    g.solid(0xd9a21b); box(g, s, lx0, floors * h + 0.35, lz0, lx1, floors * h + 0.7, lz1);
    sign(g, s, SIGNS.tower, cx, (floors - 1) * h + 2.2, lz1 + 0.06, Math.min(8, lx1 - lx0 - 1), 0.95);
    const wb = (a0, b0, a1, b1, y0, y1, cam) => { const a = wp(s, a0, b0), b = wp(s, a1, b1); C.addBox(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), s.y + y0, s.y + y1, cam); };
    wb(lx0, lz0, lx1, lz1, h, floors * h + 0.7, true);                    // 2층부터는 통째로
    wb(lx0, lz0, lx1, lz0 + 0.8, 0, h, false); wb(lx0, lz0, lx0 + 0.5, lz1, 0, h, false); wb(lx1 - 0.5, lz0, lx1, lz1, 0, h, false);   // 1층 뒷벽·옆벽
    for (const x of pil) wb(x - 0.3, lz1 - 0.6, x + 0.3, lz1 - 0.1, 0, h, false);
    const a = wp(s, lx0, lz0), b = wp(s, lx1, lz1), pad = 12; bb.push([Math.min(a[0], b[0]) - pad, Math.max(a[0], b[0]) + pad, Math.min(a[1], b[1]) - pad, Math.max(a[1], b[1]) + pad]);
    tower.inside = wp(s, cx, lz1 - 5.5);
    return wp(s, cx, lz1 + 4);
  }
  function laneSpawn(type, px, pz, tx, tz, o) {
    const rp = C.nearestRoadPoint(px, pz, okMain); if (!rp) return null;
    for (let k = 0; k < 8; k++) {
      const sh = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 11, bx = rp.x + rp.dx * sh, bz = rp.z + rp.dz * sh;
      const sign = rp.seg.oneWay || (tx - bx) * rp.dx + (tz - bz) * rp.dz >= 0 ? 1 : -1, ddx = rp.dx * sign, ddz = rp.dz * sign, off = Math.max(0.9, rp.hw * 0.48);
      const x = bx - ddz * off, z = bz + ddx * off;
      if (C.pushOut(x, z, 1.3, rp.y + 0.2, rp.y + 1.9) || V.list.some(q => hyp(q.x - x, q.z - z) < 8)) continue;
      const v = V.spawn(type, x, z, Math.atan2(ddx, ddz), Object.assign({ ctrl: 'police', y: rp.y }, o));
      if (!v) continue; v.vx = ddx * 8; v.vz = ddz * 8; v.spd = 8; v.keep = true; return v;
    }
    return null;
  }
  // 거점에서 차를 꺼낸다: 가까우면 실제 주행, 멀면 경로 중간에서 이어서(남은 시간은 extra 초)
  Ec.takeUnit = (kind, tx, tz) => {
    const list = Ec.depots.filter(d => d.kind === kind && d.stock > 0).sort((a, b) => hyp(a.x - tx, a.z - tz) - hyp(b.x - tx, b.z - tz));
    for (const d of list.slice(0, 3)) {
      const pts = C.routePoints(d.road.x, d.road.z, tx, tz, undefined, undefined, true) || [];
      let len = 0; for (let i = 1; i < pts.length; i++) len += hyp(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (len < 30) len = hyp(d.road.x - tx, d.road.z - tz) * 1.3;
      const spd = kind === 'ems' ? 15 : 20; let v = null, extra = 0;
      if (len <= 900) { let k = -1, bz = -1e9; d.cars.forEach((c, i) => { if (c && !c.dead && c.ctrl === 'parked' && (!c.stall || c.stall.floor === 0)) { const q = c.stall ? c.stall.lz : 0; if (q > bz) { bz = q; k = i; } } });
        if (k < 0) { let bf = 99; d.cars.forEach((c, i) => { if (c && !c.dead && c.ctrl === 'parked' && c.stall && c.stall.floor < bf) { bf = c.stall.floor; k = i; } }); }   // 1층이 비면 위층 차가 램프로 내려온다
        if (k >= 0) { v = d.cars.splice(k, 1)[0]; v.ctrl = 'police'; v.sleep = false; v.keep = true; if (v.stall) { const st = v.stall; st.car = null; v.stall = null; if (st.floor > 0 && d.tw && SG.parking) SG.parking.descend(v, d.tw, st); } } }
      if (!v) {
        let sx = d.road.x, sz = d.road.z;
        if (len > 900 && pts.length > 1) { let acc = 0, i = pts.length - 1; for (; i > 0; i--) { acc += hyp(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (acc > 600) break; } sx = pts[i][0]; sz = pts[i][1]; extra = (len - 600) / spd; }
        v = kind === 'police' ? laneSpawn('police', sx, sz, tx, tz, {}) : kind === 'swat' ? laneSpawn('suv', sx, sz, tx, tz, { paint: 0x181b20 }) : laneSpawn('truck', sx, sz, tx, tz, { paint: 0xf6f7f9, amb: true });
        if (v && kind === 'ems') v.name = '119 구급차';
      }
      if (!v) continue;
      v.siren = true; d.stock--; v.depot = d;
      return { v, depot: d, extra, len, eta: len / spd };
    }
    return null;
  };
  Ec.returnUnit = d => { if (d) d.stock = Math.min(d.cap, d.stock + 1); };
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
    const rt = rampTower(s), gate = rt ? rt.gate : tower(g, s, 19, -9, 31, 3, 4), insideP = rt ? rt.inside : tower.inside;
    Ec.hospital = addDepot('ems', '서울아산병원', s, c, { doorLz: 11, gate, inside: insideP, bays: [wp(s, -10, 10.5), wp(s, 10, 10.5), wp(s, 13, 10.5)], stock: 4, tower: true });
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
    const rt = rampTower(s), gate = rt ? rt.gate : tower(g, s, 14, -8, 25, 2, 4), insideP = rt ? rt.inside : tower.inside;
    Ec.station = addDepot('police', '송파경찰서', s, c, { doorLz: 4.4, gate, inside: insideP, bays: [wp(s, -9, 8.5), wp(s, 9, 8.5), wp(s, 6, 8.5)], stock: 7, tower: true });
  }

  function buildPost(s, c, name) {   // 파출소: 작은 2층 + 차고
    const g = W.chunk(s.cx, s.cz, 'street');
    g.solid(0x8d939a); box(g, s, -9, -0.05, -7, 9, 0.1, 9);
    g.solid(0xdfe3e8); box(g, s, -6.5, 0.1, -6, 6.5, 6.8, 1);
    g.solid(0x1c3d7a); box(g, s, -6.8, 6.8, -6.3, 6.8, 7.3, 1.3); box(g, s, -6.6, 4.2, 1, 6.6, 4.8, 1.12);
    g.solid(0x4a6a96); box(g, s, -5.5, 1.3, 1, -1.5, 3, 1.1); box(g, s, 1.5, 1.3, 1, 5.5, 3, 1.1);
    g.solid(0x14233f); box(g, s, -1, 0.1, 0.95, 1, 2.6, 1.1);
    sign(g, s, makeSign('post:' + name, name, '#1c3d7a', '#ffffff', '112 · 경찰'), 0, 5.2, 1.16, 8.6, 1.2);
    const p0 = wp(s, -6.5, -6), p1 = wp(s, 6.5, 1);
    C.addBox(Math.min(p0[0], p1[0]), Math.min(p0[1], p1[1]), Math.max(p0[0], p1[0]), Math.max(p0[1], p1[1]), s.y, s.y + 7.3, true);
    bb.push([Math.min(p0[0], p1[0]) - 10, Math.max(p0[0], p1[0]) + 10, Math.min(p0[1], p1[1]) - 10, Math.max(p0[1], p1[1]) + 10]);
    const gate = wp(s, 0, 6.5);
    addDepot('police', name, s, c, { doorLz: 3, gate, bays: [wp(s, -4, 5.5), wp(s, 4, 5.5)], stock: 3 });
  }
  function buildFire(s, c, name) {   // 119안전센터: 차고 2칸(적색) + 주차타워
    const g = W.chunk(s.cx, s.cz, 'street');
    g.solid(0x8d939a); box(g, s, -11, -0.05, -8, 11, 0.1, 10);
    g.solid(0xe9e6df); box(g, s, -8, 0.1, -7, 8, 7.6, 1);
    g.solid(0xc62828); box(g, s, -8.3, 7.6, -7.3, 8.3, 8.1, 1.3); box(g, s, -8.1, 4.4, 1, 8.1, 5, 1.12);
    g.solid(0x4f5a66); box(g, s, -6.5, 0.1, 0.95, -1.5, 4.2, 1.1); box(g, s, 1.5, 0.1, 0.95, 6.5, 4.2, 1.1);
    sign(g, s, makeSign('fire:' + name, name, '#c62828', '#ffffff', '119 · 구급 · 소방'), 0, 5.5, 1.16, 10, 1.3);
    const p0 = wp(s, -8, -7), p1 = wp(s, 8, 1);
    C.addBox(Math.min(p0[0], p1[0]), Math.min(p0[1], p1[1]), Math.max(p0[0], p1[0]), Math.max(p0[1], p1[1]), s.y, s.y + 8.1, true);
    bb.push([Math.min(p0[0], p1[0]) - 10, Math.max(p0[0], p1[0]) + 10, Math.min(p0[1], p1[1]) - 10, Math.max(p0[1], p1[1]) + 10]);
    const rt = rampTower(s), gate = rt ? rt.gate : tower(g, s, 12, -6, 22, 1, 3), insideP = rt ? rt.inside : tower.inside;
    addDepot('ems', name, s, c, { doorLz: 3, gate, inside: insideP, bays: [wp(s, -4, 5.5), wp(s, 4, 5.5)], stock: 3, tower: true });
  }
  const signCache = {};
  function makeSign(key, title, bg, fg, sub) { return signCache[key] || (signCache[key] = T.plain('wide', 'ec_' + key, title, bg, fg, sub)); }
  function placeNetwork() {   // 파출소·119안전센터를 곳곳에 (플레이어가 많이 오가는 잠실 일대)
    const L = map.landmarks[0], lx = L.p[0], lz = -L.p[1];
    const pts = []; for (const [r, a0] of [[950, 0.5], [1300, 2.1], [1000, 3.6], [1350, 5.0], [650, 1.3], [700, 4.3], [1700, 0.2], [1700, 3.0]]) pts.push([lx + Math.sin(a0) * r, lz + Math.cos(a0) * r]);
    let np = 0, nf = 0;
    for (const [cx, cz] of pts) {
      if (np >= 4 && nf >= 3) break;
      if (Ec.depots.some(d => hyp(d.x - cx, d.z - cz) < 420)) continue;
      const f = findSite(cx, cz, 0, 380, 13, [20, 26, 33]); if (!f) continue;
      if (Ec.depots.some(d => hyp(d.x - f.s.cx, d.z - f.s.cz) < 480)) continue;
      if (np <= nf && np < 4) buildPost(f.s, f.c, '잠실 ' + (++np) + '파출소'); else if (nf < 3) buildFire(f.s, f.c, '119안전센터 ' + (++nf) + '호'); else if (np < 4) buildPost(f.s, f.c, '잠실 ' + (++np) + '파출소');
    }
  }

  function buildSwat(s, c, name) {   // 경찰특공대 본부: 어두운 철제 외관의 2층 + 차고 + 주차타워
    const g = W.chunk(s.cx, s.cz, 'street');
    g.solid(0x7d8389); box(g, s, -14, -0.05, -9, 14, 0.1, 11);
    g.solid(0x4b5058); box(g, s, -11, 0.1, -8, 11, 8.6, 1);
    g.solid(0x20242a); box(g, s, -11.3, 8.6, -8.3, 11.3, 9.2, 1.3); box(g, s, -11.1, 4.6, 1, 11.1, 5.2, 1.14);
    g.solid(0x2d333b); for (const x of [-8.5, -3, 3, 8.5]) box(g, s, x - 1.7, 0.1, 0.95, x + 1.7, 3.9, 1.12);
    g.solid(0xc62828); box(g, s, -11, 7.6, 1, 11, 7.9, 1.14);
    sign(g, s, makeSign('swat:' + name, name, '#20242a', '#ffffff', 'SWAT · 112'), 0, 6.1, 1.2, 10, 1.3);
    const p0 = wp(s, -11, -8), p1 = wp(s, 11, 1);
    C.addBox(Math.min(p0[0], p1[0]), Math.min(p0[1], p1[1]), Math.max(p0[0], p1[0]), Math.max(p0[1], p1[1]), s.y, s.y + 9.2, true);
    bb.push([Math.min(p0[0], p1[0]) - 10, Math.max(p0[0], p1[0]) + 10, Math.min(p0[1], p1[1]) - 10, Math.max(p0[1], p1[1]) + 10]);
    const rt = rampTower(s), gate = rt ? rt.gate : tower(g, s, 15, -7, 27, 2, 3), insideP = rt ? rt.inside : tower.inside;
    addDepot('swat', name, s, c, { doorLz: 4, gate, inside: insideP, bays: [wp(s, -7, 7), wp(s, 7, 7)], stock: 3, tower: true });
  }
  function placeSwat() {   // 한쪽 외곽에 둔다: 출동에 시간이 걸리는 대신 특공대답게 중무장
    const L = map.landmarks[0], lx = L.p[0], lz = -L.p[1];
    for (const [r, a0] of [[1500, 1.57], [1700, 0.9], [1600, 2.3], [1300, 1.2], [1400, 4.8]]) {
      const cx = lx + Math.sin(a0) * r, cz = lz + Math.cos(a0) * r;
      if (Ec.depots.some(d => hyp(d.x - cx, d.z - cz) < 500)) continue;
      const f = findSite(cx, cz, 0, 450, 16, [24, 30, 37]); if (!f) continue;
      buildSwat(f.s, f.c, '경찰특공대'); return;
    }
  }
  // ---------- 카센터 · 중고차 매입소: 차를 몰고 들어가는 실내 정비소 ----------
  const BAY = { x: 3.5, z0: -3.3, z1: 2.9 };   // 차가 서야 하는 영역 (로컬 좌표)
  function inBay(s, x, z) {
    const dx = x - s.cx, dz = z - s.cz, lx = dx * s.rx + dz * s.rz, lz = dx * s.fx + dz * s.fz;
    return Math.abs(lx) < BAY.x && lz > BAY.z0 && lz < BAY.z1;
  }
  function buildBay(type, s, site, c) {
    const garage = type === 'garage', rec = garage ? SIGNS.garage : SIGNS.fence, g = W.chunk(site.x, site.z, 'street');
    const wall = garage ? 0xd7dde3 : 0xcdb98a, trim = garage ? 0xd32f2f : 0x35506b, W0 = 4.6, ZB = -4.2, ZF = 3.4, H0 = 4.3;
    const col = (x0, z0, x1, z1, y0, y1) => { const a = wp(s, x0, z0), b = wp(s, x1, z1); C.addBox(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), s.y + y0, s.y + y1); };
    g.solid(0x7d838b); box(g, s, -W0, -0.05, ZB, W0, 0.1, ZF);                       // 바닥
    g.solid(0x8d939a); box(g, s, -3.2, -0.05, ZF, 3.2, 0.08, 14.4);                   // 진입로
    g.solid(0xf2c12e); box(g, s, -3.2, 0.08, ZF + 0.6, -3.05, 0.1, 14.0); box(g, s, 3.05, 0.08, ZF + 0.6, 3.2, 0.1, 14.0);
    g.solid(wall); box(g, s, -W0, 0.1, ZB, W0, H0, ZB + 0.25, 63); box(g, s, -W0, 0.1, ZB, -W0 + 0.25, H0, ZF, 63); box(g, s, W0 - 0.25, 0.1, ZB, W0, H0, ZF, 63);   // 뒷벽·옆벽
    g.solid(trim); box(g, s, -W0 - 0.2, H0, ZB - 0.2, W0 + 0.2, H0 + 0.35, ZF + 0.25, 63);   // 지붕
    g.solid(0x2f343b); box(g, s, -W0, 3.35, ZF - 0.2, W0, H0, ZF, 63);                       // 입구 상인방 (셔터 말아 올림)
    g.solid(trim); box(g, s, -W0, 0.1, ZF - 0.2, -W0 + 0.35, 3.35, ZF, 63); box(g, s, W0 - 0.35, 0.1, ZF - 0.2, W0, 3.35, ZF, 63);   // 입구 기둥
    g.solid(0xfff4cf); box(g, s, -2.6, H0 - 0.08, -2.4, -0.6, H0, -2.0, 63); box(g, s, 0.6, H0 - 0.08, -2.4, 2.6, H0, -2.0, 63);   // 형광등
    g.solid(0xfff4cf); box(g, s, -2.6, H0 - 0.08, 0.6, -0.6, H0, 1.0, 63); box(g, s, 0.6, H0 - 0.08, 0.6, 2.6, H0, 1.0, 63);
    if (garage) {
      g.solid(0x3b4047); box(g, s, -1.9, 0.1, -3.0, -1.6, 3.2, -2.7); box(g, s, 1.6, 0.1, -3.0, 1.9, 3.2, -2.7);                     // 리프트 기둥
      g.solid(0xf2c12e); box(g, s, -1.95, 0.1, -3.05, -1.55, 0.35, -2.65); box(g, s, 1.55, 0.1, -3.05, 1.95, 0.35, -2.65);
      g.solid(0x5b636d); box(g, s, -3.9, 0.1, -3.9, -2.4, 1.1, -2.9); g.solid(0xd32f2f); box(g, s, -3.9, 1.1, -3.9, -2.4, 1.2, -2.9);   // 공구함
      g.solid(0x20242a); box(g, s, 2.9, 0.1, -3.7, 3.9, 0.45, -2.9); box(g, s, 2.9, 0.45, -3.7, 3.9, 0.8, -2.9); box(g, s, 3.0, 0.8, -3.6, 3.8, 1.15, -3.0);   // 타이어 더미
      g.solid(0xf4f4f4); box(g, s, -W0 + 0.25, 2.3, -1.2, -W0 + 0.3, 3.1, 1.0);                                              // 안내판
    } else {
      g.solid(0x6e5a44); box(g, s, -4.0, 0.1, -3.9, -1.8, 0.95, -3.0); g.solid(0xcdb98a); box(g, s, -4.05, 0.95, -3.95, -1.75, 1.03, -2.95);   // 접수 책상
      g.solid(0x20242a); box(g, s, -3.2, 1.03, -3.6, -2.6, 1.55, -3.55);                                                       // 모니터
      g.solid(0xf2c12e); box(g, s, 2.6, 0.1, -3.9, 4.0, 0.14, -2.6);                                                           // 평가 구역 표시
      g.solid(0xffffff); box(g, s, -W0 + 0.25, 2.3, -1.6, -W0 + 0.3, 3.2, 1.6);
    }
    sign(g, s, rec, 0, 3.55, ZF + 0.04, 7.4, 0.62);                                                                            // 입구 간판 (전면 상인방)
    col(-W0, ZB, W0, ZB + 0.25, 0, H0); col(-W0, ZB, -W0 + 0.25, ZF, 0, H0); col(W0 - 0.25, ZB, W0, ZF, 0, H0);
    col(-W0, ZF - 0.2, -W0 + 0.35, ZF, 0, H0); col(W0 - 0.35, ZF - 0.2, W0, ZF, 0, H0);
    if (garage) { col(-1.9, -3.0, -1.6, -2.7, 0, 3.2); col(1.6, -3.0, 1.9, -2.7, 0, 3.2); }
    const z = wp(s, 0, -0.2), gt = wp(s, 0, 8);
    s.zone = { x: z[0], z: z[1] }; s.gate = { x: gt[0], z: gt[1] }; s.road = { x: c.px, z: c.pz }; Ec[type] = s;
    const a = wp(s, -9, -8), b = wp(s, 9, 14); bb.push([Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1])]);
  }
  // ---------- 총기점: 걸어 들어가는 가게 ----------
  const GZ = { x: 4.0, z0: -3.6, z1: 2.8 };
  function inShop(s, x, z) { const dx = x - s.cx, dz = z - s.cz, lx = dx * s.rx + dz * s.rz, lz = dx * s.fx + dz * s.fz; return Math.abs(lx) < GZ.x && lz > GZ.z0 && lz < GZ.z1 + 1.2; }
  function buildGun(s, site, c) {
    const g = W.chunk(site.x, site.z, 'street'), W0 = 4.2, ZB = -3.9, ZF = 3.0, H0 = 3.6, DW = 1.4;
    g.solid(0x555b63); box(g, s, -W0, -0.05, ZB, W0, 0.1, ZF);
    g.solid(0x8d939a); box(g, s, -DW - 0.4, -0.05, ZF, DW + 0.4, 0.08, 6.2);
    g.solid(0x5a626d); box(g, s, -W0, 0.1, ZB, W0, H0, ZB + 0.25, 63); box(g, s, -W0, 0.1, ZB, -W0 + 0.25, H0, ZF, 63); box(g, s, W0 - 0.25, 0.1, ZB, W0, H0, ZF, 63);
    g.solid(0x5a626d); box(g, s, -W0, 0.1, ZF - 0.25, -DW, H0, ZF, 63); box(g, s, DW, 0.1, ZF - 0.25, W0, H0, ZF, 63);
    g.solid(0x5a626d); box(g, s, -DW, 2.5, ZF - 0.25, DW, H0, ZF, 63);
    g.solid(0xffd25a); box(g, s, -W0 - 0.2, H0, ZB - 0.2, W0 + 0.2, H0 + 0.3, ZF + 0.25, 63);
    g.solid(0xfff4cf); box(g, s, -2.6, H0 - 0.08, -2.2, -0.6, H0, -1.8, 63); box(g, s, 0.6, H0 - 0.08, -2.2, 2.6, H0, -1.8, 63);
    g.solid(0x7a5a3a); box(g, s, -3.9, 0.1, -3.65, 3.9, 0.12, -3.6); box(g, s, -3.9, 1.0, -3.65, 3.9, 1.04, -3.5); box(g, s, -3.9, 1.8, -3.65, 3.9, 1.84, -3.5);
    g.solid(0x20242a);
    for (let i = 0; i < 6; i++) { const x = -3.4 + i * 1.36; box(g, s, x, 1.04, -3.58, x + 0.8, 1.2, -3.52); box(g, s, x + 0.55, 0.9, -3.58, x + 0.7, 1.04, -3.52); box(g, s, x, 1.84, -3.58, x + 1.0, 1.98, -3.52); }
    g.solid(0x6e5a44); box(g, s, -3.0, 0.1, -1.4, 3.0, 1.05, -0.8); g.solid(0x2a2e34); box(g, s, -3.05, 1.05, -1.45, 3.05, 1.12, -0.75);
    g.solid(0x20242a); box(g, s, 1.8, 1.12, -1.3, 2.6, 1.55, -1.25);
    sign(g, s, SIGNS.gun, 0, 2.95, ZF + 0.04, 3.4, 0.6);
    colS(s, -W0, ZB, W0, ZB + 0.25, 0, H0); colS(s, -W0, ZB, -W0 + 0.25, ZF, 0, H0); colS(s, W0 - 0.25, ZB, W0, ZF, 0, H0);
    colS(s, -W0, ZF - 0.25, -DW, ZF, 0, H0); colS(s, DW, ZF - 0.25, W0, ZF, 0, H0); colS(s, -3.0, -1.4, 3.0, -0.8, 0, 1.15);
    const cz = wp(s, 0, 0.6), gt = wp(s, 0, 5.2), ck = wp(s, 0, -2.2);
    s.zone = { x: cz[0], z: cz[1] }; s.gate = { x: gt[0], z: gt[1] }; s.road = { x: c.px, z: c.pz }; s.type = 'gun'; Ec.gun = s; s.clerkPos = { x: ck[0], z: ck[1] };
    const a = wp(s, -9, -6), b = wp(s, 9, 9); bb.push([Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1])]);
  }
  function placeStatic() {
    const L = map.landmarks[0], lx = L.p[0], lz = -L.p[1];
    for (const b of map.buildings) { let a = 1e9, c = -1e9, d = 1e9, e = -1e9; for (const p of b.p) { if (p[0] < a) a = p[0]; if (p[0] > c) c = p[0]; if (-p[1] < d) d = -p[1]; if (-p[1] > e) e = -p[1]; } bb.push([a, c, d, e]); }
    try { placeHospital(); } catch (e) { console.error('hospital', e); }
    try { placeStation(); } catch (e) { console.error('station', e); }
    try { placeNetwork(); } catch (e) { console.error('network', e); }
    try { placeSwat(); } catch (e) { console.error('swat', e); }
    const cand = [];
    for (const s of C.segments) {
      if (s.component !== C.mainComponent || s.road.bridge || s.tunnel || s.road.t === 'trunk' || s.len < 36) continue;
      const a = C.nodes[s.a], u = s.len / 2, px = a.x + s.dx * u, pz = a.z + s.dz * u, d = hyp(px - lx, pz - lz);
      if (d < 2300) cand.push({ s, px, pz, d });
    }
    cand.sort((a, b) => a.d - b.d);
    const plan = ['store', 'store', 'atm', 'store', 'garage', 'home', 'store', 'fence', 'home', 'store', 'atm', 'home', 'gun'], used = [];
    let pi = 0;
    for (const c of cand) {
      if (pi >= plan.length) break;
      if (used.some(u => hyp(u[0] - c.px, u[1] - c.pz) < 230)) continue;
      const type = plan[pi], nxr = -c.s.dz, nzr = c.s.dx, off = type === 'atm' ? 6.8 : (type === 'store' ? 12.5 : type === 'home' ? 13.5 : type === 'gun' ? 14 : 18);
      let site = null;
      for (const sd of [1, -1]) {
        const x = c.px + nxr * off * sd, z = c.pz + nzr * off * sd;
        if (!blocked(x, z, type === 'atm' ? 1.2 : (type === 'garage' || type === 'fence') ? 8 : type === 'gun' ? 7 : 5.2)) { site = { x, z, nx: -nxr * sd, nz: -nzr * sd }; break; }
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
        colS(s, 3.35, 0.0, 4.45, 0.9, 0, 2.2);
        Ec.stores.push(s);
      } else if (type === 'home') {
        const hi = Ec.homes.length, H0 = HOMES[hi], g = W.chunk(site.x, site.z, 'street');
        g.solid(0x9ea4ab); box(g, s, -3.2, -0.05, -2.2, 3.2, 0.1, 3.0);
        g.solid(H0.col); box(g, s, -3.0, 0.1, -2.2, 3.0, 5.2 + hi * 2.4, -1.9); box(g, s, -3.0, 0.1, -2.2, -2.7, 5.2 + hi * 2.4, 1.2); box(g, s, 2.7, 0.1, -2.2, 3.0, 5.2 + hi * 2.4, 1.2);
        g.solid(0xe8e2d0); box(g, s, -3.2, 3.0, -2.2, 3.2, 3.25, 3.0);
        g.solid(0x2b2f36); box(g, s, -1.0, 0.1, -1.9, 1.0, 2.5, -1.7);
        sign(g, s, SIGNS['home' + hi], 0, 3.3, 3.04, 5.6, 0.9);
        colS(s, -3.0, -2.2, 3.0, -1.9, 0, 5.2 + hi * 2.4); colS(s, -3.0, -2.2, -2.7, 1.2, 0, 5.2 + hi * 2.4); colS(s, 2.7, -2.2, 3.0, 1.2, 0, 5.2 + hi * 2.4);
        s.hi = hi; s.door = { x: wp(s, 0, 1.6)[0], z: wp(s, 0, 1.6)[1] }; s.cool = 0; Ec.homes.push(s);
      } else if (type === 'atm') {
        const g = W.chunk(site.x, site.z, 'street'); g.solid(0x2c3036); box(g, s, -0.55, 0.0, -0.45, 0.55, 2.1, 0.45); g.solid(0x4fe0a0); box(g, s, -0.4, 1.35, 0.45, 0.4, 1.75, 0.49);
        sign(g, s, SIGNS.atm, 0, 2.15, 0.5, 1.1, 0.4); colS(s, -0.55, -0.45, 0.55, 0.45, 0, 2.2); Ec.atms.push({ x: site.x, z: site.z, y, s });
      } else if (type === 'gun') {
        buildGun(s, site, c);
      } else {
        buildBay(type, s, site, c);
      }
    }
    // 길가 ATM 추가: 기존 시설과 130m 이상 떨어진 곳에, 가까운 순서로 8대
    const placedA = used.slice(); let extraA = 0;
    for (const c of cand) {
      if (extraA >= 8) break;
      if (placedA.some(u => hyp(u[0] - c.px, u[1] - c.pz) < 130)) continue;
      const nxr = -c.s.dz, nzr = c.s.dx; let site = null;
      for (const sd of [1, -1]) { const x = c.px + nxr * 6.8 * sd, z = c.pz + nzr * 6.8 * sd; if (!blocked(x, z, 1.2)) { site = { x, z, nx: -nxr * sd, nz: -nzr * sd }; break; } }
      if (!site) continue;
      placedA.push([c.px, c.pz]); extraA++;
      const y = C.groundY(site.x, site.z), s = frame(site.x, site.z, site.nx, site.nz, y); s.type = 'atm'; s.road = { x: c.px, z: c.pz };
      const g = W.chunk(site.x, site.z, 'street'); g.solid(0x2c3036); box(g, s, -0.55, 0.0, -0.45, 0.55, 2.1, 0.45); g.solid(0x4fe0a0); box(g, s, -0.4, 1.35, 0.45, 0.4, 1.75, 0.49);
      sign(g, s, SIGNS.atm, 0, 2.15, 0.5, 1.1, 0.4); colS(s, -0.55, -0.45, 0.55, 0.45, 0, 2.2); Ec.atms.push({ x: site.x, z: site.z, y, s });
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
    SIGNS.tower = T.plain('wide', 'ec_tower', 'P 주차타워', '#2b3441', '#ffd25a');
    SIGNS.gun = T.plain('wide', 'ec_gun', '잠실 건샵', '#2b2f36', '#ffd25a', '무기 · 탄약');
    SIGNS.fence = T.plain('wide', 'ec_fence', '중고차 매입', '#35506b', '#ffe9a8', '현금 즉시 지급');
    for (const b of BRANDS) T.storeBand(b);
    try { placeStatic(); } catch (e) { console.error('economy placeStatic', e); }
    SIGNS.lot = T.plain('wide', 'ec_lot', '공영주차장', '#1f4f8f', '#ffffff', 'P · 무료');
    try { if (SG.parking) SG.parking.buildLots(Ec.kit, SIGNS); } catch (e) { console.error('parking lots', e); }
  };

  // ---------- 초기화·훅 ----------
  function registerMapPois() {   // 지도(M)·미니맵 아이콘: 건물 전부
    const L = H.mapPois; if (!L) return; L.length = 0;
    for (const d of Ec.depots) L.push({ t: d.kind === 'ems' ? (d === Ec.hospital ? 'hosp' : 'fire') : 'pstn', x: d.door.x, z: d.door.z });
    for (const s of Ec.stores) { const p = wp(s, 0, 3.4); L.push({ t: 'store', x: p[0], z: p[1] }); }
    for (const a of Ec.atms) L.push({ t: 'atm', x: a.x, z: a.z });
    for (const h of Ec.homes) L.push({ t: 'home', x: h.door.x, z: h.door.z, own: h });
    if (Ec.garage) L.push({ t: 'garage', x: Ec.garage.gate.x, z: Ec.garage.gate.z });
    if (Ec.fence) L.push({ t: 'fence', x: Ec.fence.gate.x, z: Ec.fence.gate.z });
    if (Ec.gun) L.push({ t: 'gun', x: Ec.gun.gate.x, z: Ec.gun.gate.z });
    const pd = SG.prison && SG.prison.door && SG.prison.door(); if (pd) L.push({ t: 'prison', x: pd.x, z: pd.z });
  }
  Ec.registerMapPois = registerMapPois;
  Ec.init = function () {
    Pl = SG.player; H = SG.hud; I = SG.input; M = SG.missions; Po = SG.police; Cb = SG.combat; P = SG.people;
    M.bank = 0;
    M.hasSave = Ec.hasSave;
    M.begin = cont => {
      Ec.started = true; registerMapPois();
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
    if (Ec.gun) { const s = Ec.gun, col = P.col || (h => h); s.clk = P.addActor({ x: s.clerkPos.x, z: s.clerkPos.z, y: s.y, yaw: Math.atan2(s.fx, s.fz), pose: 0, spd: 0, cs: col(0x2f343b), cp: col(0x2a2a30) }); }
    for (const s of Ec.stores) {   // 점원
      const col = P.col || (h => h);
      s.clk = P.addActor({ x: s.clerk.x, z: s.clerk.z, y: s.y, yaw: Math.atan2(s.fx, s.fz), pose: 0, spd: 0, cs: col(s.brand === 'GS25' ? 0x1f4fa8 : s.brand === 'CU' ? 0x7b3fb0 : 0xe8681c), cp: col(0x2a2a30) });
    }
    const el = document.createElement('div'); el.id = 'econ'; el.style.cssText = 'position:fixed;right:36px;bottom:128px;z-index:6;font:500 13px "Inter","Noto Sans KR",system-ui,sans-serif;color:#ffb84a;text-align:right;text-shadow:0 1px 8px rgba(0,0,0,.6);pointer-events:none;line-height:1.5;display:none';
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
    for (const d of Ec.depots) L.push({ g: '병원·경찰서', n: d.name + (d === Ec.hospital ? ' (응급실)' : d.kind === 'police' ? (d === Ec.station ? ' (경찰서)' : '') : d.kind === 'swat' ? ' (특공대)' : d === Ec.hospital ? '' : ''), x: d.door.x, z: d.door.z });
    if (Ec.gun) L.push({ g: '무기', n: '잠실 건샵 (무기·탄약)', x: Ec.gun.zone.x, z: Ec.gun.zone.z });
    if (Ec.fence) L.push({ g: '차량 서비스', n: '중고차 매입소', x: Ec.fence.zone.x, z: Ec.fence.zone.z });
    { const pd = SG.prison && SG.prison.door && SG.prison.door(); if (pd) L.push({ g: '병원·경찰서', n: '송파교도소', x: pd.x, z: pd.z }); }
    if (SG.circuit && SG.circuit.facility) L.push(SG.circuit.facility());
    L.forEach((f, i) => { f.id = i; f.d = dist2(f.x, f.z); });
    return L;
  }
  // ---------- 지도 화면: 검색 · 분류 · 시설 목록 · 길안내 카드 ----------
  const MG = [['병원·경찰서', '병원·경찰서'], ['편의점', '편의점'], ['ATM', 'ATM'], ['집', '집'], ['차량 서비스', '차량'], ['무기', '무기'], ['레저', '레저'], ['명소', '명소']];
  const BADGE = { '병원·경찰서': ['#2f6fe4', '112'], '편의점': ['#f08a3c', '24'], 'ATM': ['#1d9a6c', 'ATM'], '집': ['#8a6f4d', '집'], '차량 서비스': ['#7a5cff', '차'], '무기': ['#d9a21b', '총'], '레저': ['#ffd25a', '🏁'], '명소': ['#59667a', '명'] };
  const ui = { q: '', cat: '', list: [], shown: false };
  const $m = id => document.getElementById(id);
  function allPlaces() {
    const L = facilities().sort((a, b) => a.d - b.d); Ec.fac = L;
    if (H && H.destinations) for (const l of H.destinations.values()) { const x = l.p[0], z = -l.p[1]; L.push({ g: '명소', n: l.n, x, z, d: dist2(x, z), radius: l.radius, zoom: l.zoom }); }
    const out = L.slice(); out.forEach((f, i) => f.id = i); return out;
  }
  function badge(f) {
    const b = BADGE[f.g] || BADGE['명소'], i = document.createElement('i'); i.style.background = b[0]; i.textContent = f.g === '병원·경찰서' ? (/병원/.test(f.n) ? '+' : /119/.test(f.n) ? '119' : '112') : b[1];
    if (f.g === '병원·경찰서') i.style.background = /병원/.test(f.n) ? '#2fb67c' : /119/.test(f.n) ? '#e5484d' : '#2f6fe4';
    if (/교도소/.test(f.n)) { i.textContent = '감'; i.style.background = '#7b8494'; }
    if (f.g === '레저') i.style.color = '#1a1a1a';
    return i;
  }
  function renderList() {
    const box = $m('maplistbody'); if (!box) return;
    const q = ui.q.trim().toLowerCase(), L = allPlaces(); ui.list = L; box.textContent = '';
    const picked = Ec.picked, tg = Ec.target;
    for (const [g] of MG) {
      if (ui.cat && ui.cat !== g) continue;
      const items = L.filter(f => f.g === g && (!q || f.n.toLowerCase().includes(q)));
      if (!items.length) continue;
      if (g === '명소' && !q && !ui.cat) items.sort((a, b) => a.d - b.d);
      const h = document.createElement('div'); h.className = 'mgrp'; h.textContent = g; box.appendChild(h);
      for (const f of (g === '명소' ? items.slice(0, q || ui.cat ? 80 : 12) : items)) {
        const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'mitem'; bt.dataset.id = f.id;
        const name = f.n.replace(/ · ₩.*$/, ''), isPick = (picked && Math.hypot(picked.x - f.x, picked.z - f.z) < 1 && picked.name === name) || (tg && tg.name === name);
        if (isPick) bt.classList.add('on');
        const sp = document.createElement('span'); sp.textContent = f.n.replace(/ · (₩[\d,]+)$/, ' · $1'); const em = document.createElement('em'); em.textContent = dtxt(f.d); em.dataset.x = f.x; em.dataset.z = f.z;
        bt.append(badge(f), sp, em); bt.onclick = () => choose(f); box.appendChild(bt);
      }
    }
    if (!box.children.length) { const n = document.createElement('div'); n.className = 'mgrp'; n.textContent = '검색 결과가 없습니다'; box.appendChild(n); }
  }
  function choose(f) {
    const name = f.n.replace(/ · ₩.*$/, '');
    Ec.pick(f.x, f.z, name, f.radius || 7); sfx('ui');
    if (H.mapFocus) H.mapFocus(f.x, f.z, f.zoom || 3.4);
    for (const b of document.querySelectorAll('#maplistbody .mitem')) b.classList.toggle('on', b.dataset.id === String(f.id));
    syncCard();
  }
  function syncCard() {
    const card = $m('mapcard'); if (!card) return;
    const t = Ec.target || Ec.picked; card.classList.toggle('show', !!t);
    if (t) { $m('mapcardname').textContent = t.name; $m('mapcarddist').textContent = dtxt(dist2(t.x, t.z)); }
    if (Ec.goBtn) Ec.goBtn.textContent = Ec.target ? '길안내 해제' : '길안내 시작';
  }
  function initFacilityUI() {
    const chips = $m('mapchips'); if (!chips) return;
    const mk = (label, cat) => { const c = document.createElement('button'); c.type = 'button'; c.className = 'mchip' + (ui.cat === cat ? ' on' : ''); c.textContent = label; c.onclick = () => { ui.cat = cat; for (const x of chips.children) x.classList.toggle('on', x === c); renderList(); }; chips.appendChild(c); };
    mk('전체', ''); for (const [g, label] of MG) mk(label, g);
    const qi = $m('mapsearch'); qi.addEventListener('input', () => { ui.q = qi.value; renderList(); });
    qi.addEventListener('keydown', e => { if (e.code === 'Escape') { e.stopPropagation(); qi.blur(); } });
    $m('mapme').onclick = () => { if (H.mapFocus) H.mapFocus(Pl.x, Pl.z, 3.2); sfx('ui'); };
    const go = Ec.goBtn = $m('mapnavgo');
    go.addEventListener('click', () => {
      if (Ec.target) { Ec.setTarget(null); Ec.picked = null; H.toast('길안내를 해제했습니다', 'ok'); renderList(); syncCard(); return; }
      if (!Ec.picked) { H.toast('목적지를 먼저 고르세요', 'bad'); sfx('deny'); return; }
      const p = Ec.picked; Ec.setTarget(p.x, p.z, p.name, p.radius); H.toast('길안내 시작 · ' + p.name, 'ok'); sfx('ui'); if (H.toggleMap) H.toggleMap(false);
    });
    setInterval(() => {
      const bm = $m('bigmap'), on = !!(bm && bm.classList.contains('show') && SG.app.state === 'play');
      if (on && !ui.shown) { ui.q = ''; qi.value = ''; renderList(); syncCard(); }
      ui.shown = on; if (!on) return;
      for (const em of document.querySelectorAll('#maplistbody em[data-x]')) em.textContent = dtxt(dist2(+em.dataset.x, +em.dataset.z));
      syncCard();
    }, 900);
  }
  Ec.pick = (x, z, name, radius) => { Ec.picked = { x, z, name, radius: radius || 7 }; syncCard(); };
  let routeT = -9, lastDrive = null;
  Ec.setTarget = (x, z, name, radius) => {
    if (x == null) { Ec.target = null; M.way = null; M.target = null; M.gps = []; M.gpsGuide = null; const s = document.getElementById('mapfac'); if (s) s.value = ''; if (Ec.chip) Ec.chip.style.display = 'none'; syncCard(); return; }
    Ec.target = { x, z, name: name || '목적지', radius: radius || 7 };
    M.way = { x, z, name: Ec.target.name, radius: Ec.target.radius }; M.target = M.way; M.gpsCol = '#22d3ee'; routeT = -9; syncCard();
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

  // 일시정지 화면에 보여줄 현황 (은행·가까운 ATM·내 집·범죄 프로필)
  Ec.statsHtml = function () {
    let nr = null, nd = 1e9; for (const a of Ec.atms) { const d = hyp(a.x - Pl.x, a.z - Pl.z); if (d < nd) { nd = d; nr = a; } }
    const row = (a, b) => '<div><span>' + a + '</span><b>' + b + '</b></div>';
    return row('은행', won(Ec.bank)) + (nr ? row('가까운 ATM', nd < 12 ? '바로 앞' : Math.round(nd) + 'm') : '') + row('내 집', Object.keys(Ec.owned).length + ' / ' + Ec.homes.length)
      + row('범죄 프로필', Ec.rank() + (Cb && Cb.priors ? ' · 전과 ' + Cb.priors + '범' : '')) + (SG.jobs ? SG.jobs.statsRows().map(r => row(r[0], r[1])).join('') : '');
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
  function gunMenu() {
    const WPN = Cb.WP, o = { title: '잠실 건샵', get desc() { const w = WPN[Cb.cur]; return '보유 ' + won(Ec.total()) + ' (현금 + 은행)\n현재 무기 ' + w.name + ' · 탄 ' + Cb.ammo + ' / 예비 ' + Cb.reserve + ' (최대 ' + w.resMax + ')'; }, items: [] };
    for (const id of Cb.WORDER) {
      const w = WPN[id];
      if (!w.price) continue;
      o.items.push({ label: w.name, get right() { return Cb.W[id].own ? '보유 중' : won(w.price); }, sub: '장탄 ' + w.mag + ' · ' + (w.auto ? '연사' : id === 'shotgun' ? '산탄 ' + w.pel + '발' : '단발'),
        get off() { return Cb.W[id].own || Ec.total() < w.price; },
        fn: () => { if (Cb.W[id].own || Ec.total() < w.price) { sfx('deny'); return true; } Ec.charge(w.price); Cb.giveWeapon(id); dirty = true; sfx('ui'); H.toast(w.name + ' 구매 완료', 'ok'); return true; } });
    }
    o.items.push({ label: '탄약 보충', get right() { return won(WPN[Cb.cur].ammoCost); }, sub: '현재 무기 · 한 상자',
      get off() { const w = WPN[Cb.cur]; return Cb.reserve >= w.resMax || Ec.total() < w.ammoCost; },
      fn: () => { const w = WPN[Cb.cur]; if (Cb.reserve >= w.resMax || Ec.total() < w.ammoCost) { sfx('deny'); return true; } Ec.charge(w.ammoCost); Cb.reserve = Math.min(w.resMax, Cb.reserve + w.box); Cb.syncW(); dirty = true; sfx('ui'); return true; } });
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
    const fail = (!Cb.drawn || Pl.veh || !near(s.clerk.x, s.clerk.z, 6.5) || Cb.screen);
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
    if ((Ec.depT = (Ec.depT || 0) - dt) <= 0) {   // 거점 앞 대기 차량: 가까이 갔을 때만 실제 차를 세운다
      Ec.depT = 1.4;
      for (const d of Ec.depots) {
        const dd = hyp(d.x - Pl.x, d.z - Pl.z); d.rt += 1.4; if (d.rt > 90 && d.stock < d.cap) { d.stock++; d.rt = 0; }
        d.cars = d.cars.filter(c => { const ok = c && !c.dead && c.ctrl === 'parked'; if (!ok && c && c.stall) c.stall.car = null; return ok; });
        if (dd < 170) {
          if (d.tw && !d.fill) {   // 위층에는 일반 승용차도 실제로 올라가 서 있다
            d.fill = true; d.civ = d.civ || [];
            const kinds = ['sedan', 'sedan', 'compact', 'suv', 'hatch', 'ev', 'van', 'luxury', 'coupe', 'taxi'];
            for (const q of d.tw.stalls) if (q.floor > 0 && !q.car && Math.random() < 0.5) { const v = V.spawn(kinds[(Math.random() * kinds.length) | 0], q.x, q.z, q.yaw, { ctrl: 'parked', y: q.y }); if (v) { v.keep = true; q.car = v; v.stall = q; d.civ.push(v); } }
          }
          const slots = d.tw ? d.tw.stalls : null, want = Math.min(d.stock, slots ? slots.length : d.bays.length);
          if (slots && d.cars.length > want) {   // 출동으로 재고가 줄었으면 보이지 않을 때 위층 차부터 치운다
            const top = d.cars.filter(c => c.stall && c.stall.floor > 0).sort((a, b) => b.stall.floor - a.stall.floor)[0];
            if (top && !G.sphereVisible(top.x, top.y, top.z, 6)) { top.stall.car = null; V.remove(top); d.cars.splice(d.cars.indexOf(top), 1); }
          }
          if (d.cars.length < want) {
            if (slots) {
              const st = slots.find(q => !q.car && !V.list.some(o => hyp(o.x - q.x, o.z - q.z) < 3.2 && Math.abs(o.y - q.y) < 2));
              if (st) {
                const spec = d.kind === 'police' ? ['police', {}] : d.kind === 'swat' ? ['suv', { paint: 0x181b20 }] : ['truck', { paint: 0xf6f7f9, amb: true }];
                const v = V.spawn(spec[0], st.x, st.z, st.yaw, Object.assign({ ctrl: 'parked', y: st.y }, spec[1]));
                if (v) { v.keep = true; v.stall = st; st.car = v; v.depot = d; if (d.kind === 'ems') v.name = '119 구급차'; d.cars.push(v); }
              }
            } else {
            const used = new Set(d.cars.map(c => c.bay)); const bi = d.bays.findIndex((b, i) => !used.has(i) && !V.list.some(o => hyp(o.x - b[0], o.z - b[1]) < 5));
            if (bi >= 0) { const b = d.bays[bi], yaw = Math.atan2(d.s.fx, d.s.fz);
              const v = d.kind === 'police' ? V.spawn('police', b[0], b[1], yaw, { ctrl: 'parked', y: d.y }) : d.kind === 'swat' ? V.spawn('suv', b[0], b[1], yaw, { ctrl: 'parked', y: d.y, paint: 0x181b20 }) : V.spawn('truck', b[0], b[1], yaw, { ctrl: 'parked', y: d.y, paint: 0xf6f7f9, amb: true });
              if (v) { v.keep = true; v.bay = bi; v.depot = d; if (d.kind === 'ems') v.name = '119 구급차'; d.cars.push(v); } }
            }
          }
        } else if (dd > 340 && d.civ && d.civ.length) { for (const v of d.civ) { if (v.stall) v.stall.car = null; if (!v.dead && !v.used) V.remove(v); } d.civ = []; d.fill = false; }
        if (dd > 340 && d.cars.length) { for (const v of d.cars) { if (v.stall) v.stall.car = null; if (!v.dead) V.remove(v); } d.cars = []; }
      }
    }
    if (Ec.el) Ec.el.style.display = 'none';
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
        if (!act && Ec.gun && inShop(Ec.gun, Pl.x, Pl.z) && near(Ec.gun.zone.x, Ec.gun.zone.z, 3.4)) { tip = 'E · 잠실 건샵 · 무기·탄약 구매'; act = gunMenu; }
        if (!act) for (const h of Ec.homes) if (near(h.door.x, h.door.z, 3)) { tip = 'E · ' + HOMES[h.hi].name + (Ec.owned[h.hi] ? ' (내 집)' : ' · ' + won(HOMES[h.hi].price)); act = () => homeMenu(h); break; }
        if (!act) for (const s of Ec.stores) {
          if (s.rob || !near(s.clerk.x, s.clerk.z, 4.2)) continue;
          if (t < s.cool) { tip = s.brand + ' · 문을 닫았다'; break; }
          if (Cb.drawn) { tip = 'E · 강도 (총을 겨눈 채로 4초 버티기)'; act = () => startRob(s); } else tip = '우클릭으로 총을 겨누면 강도를 할 수 있어요';
          break;
        }
      }
      for (const [s, nm] of [[Ec.fence, '중고차 매입소'], [Ec.garage, '스피드 카센터']]) {
        if (!s || !near(s.gate.x, s.gate.z, 22)) continue;
        if (!Pl.veh) tip = nm + ' · 차를 타고 건물 안으로 들어와야 해요';
        else if (!inBay(s, Pl.veh.x, Pl.veh.z)) tip = nm + ' · 차를 건물 안으로 몰고 들어가세요';
        else if (Math.abs(Pl.veh.spd) >= 3) tip = nm + ' · 천천히 세워 주세요';
      }
      if (Pl.veh && Math.abs(Pl.veh.spd) < 3) {
        const v = Pl.veh;
        if (Ec.garage && inBay(Ec.garage, v.x, v.z)) { tip = 'E · 카센터 입고 · GPS 제거·도색·수배 정보 초기화 ' + won(GARAGE_FEE); act = garageIn; }
        else if (Ec.fence && inBay(Ec.fence, v.x, v.z)) { tip = 'E · ' + (v.stolen ? '장물 판매 ' : '중고차 매각 ') + won(price(v)) + (v.stolen && v.gps ? ' (GPS 제거 필요)' : ''); act = fenceSell; }
      }
    }
    if (tip && H && !(Ec.stores.some(s => s.rob))) H.tip(tip, 0.15);
    if (act && I.hit('KeyE')) act();
    for (const s of Ec.stores) robTick(s, t, dt);
    if (Cb && Cb.priors !== Ec.lastPriors) { Ec.lastPriors = Cb.priors; dirty = true; }
    // 저장
    saveT -= dt; if (dirty && saveT <= 0) { saveT = 5; Ec.save(); }
  };
  const price = v => Math.max(1000, Math.round((SELL[v.type] || 1500000) / 7500000 * 200000 * (v.stolen ? 0.7 : 1) / 1000) * 1000);   // 가장 비싼 차가 ₩200,000 (장물은 70%)   // 장물은 35%, 정상 차량은 50%
  function garageIn() {
    const v = Pl.veh;
    if (Po.level > 0 && Po.seen) { H.toast('경찰이 보고 있어서 입고할 수 없다', 'bad'); sfx('deny'); return; }
    if (Ec.total() < GARAGE_FEE) { H.toast('돈이 부족해요 (' + won(GARAGE_FEE) + ')', 'bad'); sfx('deny'); return; }
    Ec.charge(GARAGE_FEE); v.gps = false; Ec.mark = null; if (Po.level > 0) Po.clear();
    { const D0 = SG.data.paints, cur = v.paint; let np = D0[Math.floor(Math.random() * D0.length)]; if (np === cur) np = D0[(D0.indexOf(np) + 1) % D0.length]; const rgb = SG.rgb(np); v.paint = np; v.pr = rgb[0] / 255; v.pg = rgb[1] / 255; v.pb = rgb[2] / 255; }   // 도색: 경찰이 기억한 차 색이 바뀐다
    H.banner('카센터 입고 완료', 'GPS 제거 · 도색 · 수배 정보가 초기화됐습니다', 3, '#3fe0b5'); sfx('ui');
  }
  function fenceSell() {
    const v = Pl.veh;
    if (v.stolen && v.gps) { H.toast('GPS가 달린 차는 안 받는다 · 카센터에서 먼저 떼고 와', 'bad'); sfx('deny'); return; }
    const p = price(v);
    if (SG.jobs && SG.jobs.job) SG.jobs.cancel(); Pl.exit(true); V.remove(v); payIn(p); sfx('cash');
    H.banner(v.stolen ? '장물 판매' : '중고차 매각', '+' + won(p), 3, '#ffcb80');
  }

  // ---------- 월드 표시 ----------
  Ec.draw = function () {
    if (SG.app.state !== 'play' || !Pl) return;
    const cam = G.cam, t = SG.app.t, b = 0.25 + 0.1 * Math.sin(t * 4);
    const zones = [[Ec.garage, 255, 90, 90], [Ec.fence, 255, 214, 90]];
    for (const [s, r, g, bl] of zones) if (s && s.zone && hyp(s.zone.x - cam.x, s.zone.z - cam.z) < 160) { G.glow(s.zone.x, s.y + 0.3, s.zone.z, 3.2 + b, r, g, bl, 2); G.glow(s.zone.x, s.y + 3.9, s.zone.z, 6, 255, 244, 207, 2); G.glow(s.gate.x, s.y + 1.2, s.gate.z, 2.4 + b, r, g, bl, 2); }
    for (const h of Ec.homes) if (hyp(h.door.x - cam.x, h.door.z - cam.z) < 200) G.glow(h.door.x, h.y + 1.2, h.door.z, 2.2 + b, Ec.owned[h.hi] ? 90 : 255, Ec.owned[h.hi] ? 200 : 214, Ec.owned[h.hi] ? 255 : 90, 2);
    for (const d of Ec.depots) if (hyp(d.x - cam.x, d.z - cam.z) < 320) { const r = d.kind === 'ems' || d.kind === 'swat'; G.glow(d.door.x, d.y + 3.4, d.door.z, 3.2 + b, r ? 255 : 80, d.kind === 'swat' ? 120 : r ? 70 : 130, d.kind === 'swat' ? 40 : r ? 70 : 255, 2); G.glow(d.gate.x, d.y + 2.4, d.gate.z, 2 + b, 255, 214, 90, 2); }
    for (const a of Ec.atms) if (hyp(a.x - cam.x, a.z - cam.z) < 260) G.glow(a.x, a.y + 2.2, a.z, 2.6 + b * 2, 90, 255, 170, 2);
    for (const s of Ec.stores) if (hyp(s.cx - cam.x, s.cz - cam.z) < 130) { const p = wp(s, 0, 1.6); G.glow(p[0], s.y + 1.3, p[1], 1.6 + b, 255, 140, 90, 2); }
  };
})();
