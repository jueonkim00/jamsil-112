/* 잠실 112 — circuit: 지도 동쪽 밖에 확장한 F1 서킷(잠실 서킷).
   입구 게이트, 트랙·벽·관람석, 대여 레이싱카, 경찰 입구 대기, 출발 안내, AI 레이서, 3랩 레이스와 상금.
   게임 속 이름·금액은 전부 가상이다. */
(function () {
  'use strict';
  const SG = window.SG, G = SG.gfx, C = SG.city, W = SG.world, T = SG.tex, V = SG.veh, D = SG.data, MODE = SG.MODE;
  const clamp = SG.clamp, hyp = Math.hypot, wrapPi = SG.wrapPi;
  const Ci = SG.circuit = { st: 'out', inside: false };
  let Pl, H, I, M, Po, Cb, Ec;

  // ---------- 좌표 ----------
  const MAPX = 13190;                       // 지도 동쪽 끝
  const GZ = 4620;                          // 입구 게이트 중심 z (올림픽로 상·하행이 잘리는 지점의 가운데)
  const X0 = MAPX, X1 = 14450, Z0 = 4110, Z1 = 4770;   // 확장 구역 바닥
  const OX = 13330, OZ = 4120;              // 트랙 좌표 (u,w) 원점
  const wx = u => OX + u, wz = w => OZ + w;
  const CTRL = [[150, 500], [520, 500], [760, 500], [900, 470], [1000, 390], [1040, 290], [1000, 190], [900, 120], [780, 110], [690, 170], [640, 250], [560, 300], [470, 260], [430, 170], [340, 100], [220, 90], [120, 150], [80, 260], [90, 380], [110, 450]];
  const STEP = 8, HW = 9, LAPS = 3, TOP = 56, ALAT = 9.5, DEC = 13;
  const LINE_U = 300;                       // 출발선(체커 라인)
  const PRIZE = [3000000, 1200000, 500000];
  const BRIEF_T = 90;
  const KEY = 'jamsil112-circuit-v1';
  Ci.gate = { x: MAPX, z: GZ };
  let CY = 15.8;                            // 확장 구역 바닥 높이 (게이트 앞 지형 높이에 맞춘다)
  const SIGNS = {};
  let pts = [], N = 0, vmax = [], startIdx = 0, built = false;
  const won = v => '₩' + Math.round(v).toLocaleString('ko-KR');
  const inPad = (x, z) => x > X0 + 0.5 && x < X1 && z > Z0 && z < Z1;

  // ---------- 트랙 샘플 ----------
  function buildTrack() {
    const P = CTRL, n = P.length, raw = [];
    for (let i = 0; i < n; i++) {
      const p0 = P[(i + n - 1) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
      for (let k = 0; k < 24; k++) {
        const t = k / 24, t2 = t * t, t3 = t2 * t;
        raw.push([0, 1].map(c => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3)));
      }
    }
    const cum = [0]; for (let i = 0; i < raw.length; i++) { const a = raw[i], b = raw[(i + 1) % raw.length]; cum.push(cum[i] + hyp(b[0] - a[0], b[1] - a[1])); }
    const L = cum[raw.length]; N = Math.round(L / STEP); const ds = L / N;
    let j = 0;
    for (let i = 0; i < N; i++) {
      const s = i * ds; while (cum[j + 1] < s) j++;
      const a = raw[j], b = raw[(j + 1) % raw.length], t = (s - cum[j]) / ((cum[j + 1] - cum[j]) || 1);
      pts.push({ x: wx(a[0] + (b[0] - a[0]) * t), z: wz(a[1] + (b[1] - a[1]) * t), s });
    }
    for (let i = 0; i < N; i++) {
      const a = pts[(i + N - 1) % N], b = pts[(i + 1) % N], l = hyp(b.x - a.x, b.z - a.z) || 1;
      pts[i].tx = (b.x - a.x) / l; pts[i].tz = (b.z - a.z) / l;
    }
    // 곡률 반경과 회전 방향(+ = 오른쪽)
    for (let i = 0; i < N; i++) {
      const a = pts[(i + N - 3) % N], b = pts[i], c = pts[(i + 3) % N];
      const ab = hyp(b.x - a.x, b.z - a.z), bc = hyp(c.x - b.x, c.z - b.z), ca = hyp(a.x - c.x, a.z - c.z);
      const cr = (b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x);
      b.R = Math.min(2500, ab * bc * ca / (2 * Math.abs(cr) + 1e-6)); b.turn = cr > 0 ? 1 : -1;
    }
    vmax = pts.map(p => Math.min(TOP, Math.sqrt(ALAT * p.R)));
    for (let pass = 0; pass < 3; pass++) for (let k = N * 2 - 1; k >= 0; k--) { const i = k % N, nx = (i + 1) % N; vmax[i] = Math.min(vmax[i], Math.sqrt(vmax[nx] * vmax[nx] + 2 * DEC * STEP)); }
    let bi = 0, bd = 1e18; for (let i = 0; i < N; i++) { const d = Math.abs(pts[i].x - wx(LINE_U)) + Math.abs(pts[i].z - wz(500)); if (d < bd) { bd = d; bi = i; } }
    startIdx = bi; Ci.pts = pts; Ci.length = L;
  }

  // ---------- 지오메트리 ----------
  // 위를 향한 사각형 (노멀이 아래면 정점 순서를 뒤집는다)
  function flat(g, a, b, c, d, y) {
    const ny = (b[1] - a[1]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[1] - a[1]);
    if (ny > 0) g.quad(a[0], y, a[1], b[0], y, b[1], c[0], y, c[1], d[0], y, d[1]);
    else g.quad(a[0], y, a[1], d[0], y, d[1], c[0], y, c[1], b[0], y, b[1]);
  }
  function strip(p, q, o0, o1, y, hex) {   // 중심선 p→q, 오프셋 o0..o1(오른쪽 +) 띠
    const g = W.chunk(p.x, p.z, 'street').solid(hex);
    flat(g, [p.x - p.tz * o0, p.z + p.tx * o0], [q.x - q.tz * o0, q.z + q.tx * o0], [q.x - q.tz * o1, q.z + q.tx * o1], [p.x - p.tz * o1, p.z + p.tx * o1], y);
  }
  const bx = (x0, z0, x1, z1, y0, y1, hex, col) => { const g = W.chunk((x0 + x1) / 2, (z0 + z1) / 2, 'street').solid(hex); g.box(x0, y0, z0, x1, y1, z1); if (col) C.addBox(x0, z0, x1, z1, y0 - 1, y1 + 1); };
  function sign(rec, x, y, z, w, h, nx, nz) { const g = W.chunk(x, z, 'street'); W.sign(g, rec, x, y, z, w, h, nx, nz); }

  Ci.pre = function () {
    if (!C.segments || !T.plain || built) return;
    built = true;
    CY = C.terrainY(MAPX - 1, GZ);
    // 바닥·경계 처리: 확장 구역을 같은 지면 규칙으로 쓰고, 지도 쪽 경계는 올림픽로 끝에서만 연다
    const bound = C.BOUND; bound.x1 = X1 + 200;
    const gY = C.groundY, tY = C.terrainY;
    C.groundY = function (x, z, yRef) { return inPad(x, z) ? CY + 0.1 : gY(x, z, yRef); };
    C.terrainY = function (x, z) { return inPad(x, z) ? CY : tY(x, z); };
    SIGNS.gate = T.plain('wide', 'ci_gate', 'F1 잠실 서킷', '#0d0f14', '#ffd21f', 'CIRCUIT ENTRANCE · 입장 무료');
    SIGNS.start = T.plain('wide', 'ci_start', 'START · FINISH', '#101418', '#ffffff', '잠실 서킷 3랩 레이스');
    SIGNS.rental = T.plain('wide', 'ci_rent', '서킷 대여 레이싱카', '#c8102e', '#ffffff', '무료 대여 · 반납 불필요');
    SIGNS.pit = T.plain('wide', 'ci_pit', 'PIT · PADDOCK', '#1b232f', '#ffd21f', '잠실 서킷');
    SIGNS.stand = T.plain('wide', 'ci_stand', 'JAMSIL CIRCUIT', '#13294b', '#ffffff', '메인 스탠드');
    buildTrack();
    try { place(); } catch (e) { console.error('circuit place', e); }
  };

  function place() {
    const grass = 0x4f7a3c, soil = 0x4a3b2c, asphalt = 0x383b41, concrete = 0xb9bcc0;
    // 바닥 타일 (440m 청크 경계에 걸리지 않게 잘라서 깐다)
    for (let x = X0; x < X1; x += 210) for (let z = Z0; z < Z1; z += 220) {
      const x1 = Math.min(X1, x + 210), z1 = Math.min(Z1, z + 220), g = W.chunk((x + x1) / 2, (z + z1) / 2, 'street').solid(grass);
      g.top(x, z, x1, z1, CY);
      if (z1 >= Z1) g.solid(soil).wall(x, Z1, x1, Z1, CY - 14, CY);
      if (z <= Z0) g.solid(soil).wall(x1, Z0, x, Z0, CY - 14, CY);
      if (x1 >= X1) g.solid(soil).wall(X1, z1, X1, z, CY - 14, CY);
    }
    // 외곽 콘크리트 벽 + 충돌 (지도 쪽은 게이트만 연다)
    const wallH = 2.4, th = 1.8, gap = 24;
    for (let x = X0; x < X1; x += 210) { const e = Math.min(X1, x + 210); bx(x, Z0, e, Z0 + th, CY, CY + wallH, concrete, false); bx(x, Z1 - th, e, Z1, CY, CY + wallH, concrete, false); }
    C.addBox(X0, Z0, X1, Z0 + th, CY - 1, CY + 30); C.addBox(X0, Z1 - th, X1, Z1, CY - 1, CY + 30);
    for (let z = Z0; z < Z1; z += 220) { const e = Math.min(Z1, z + 220); bx(X1 - th, z, X1, e, CY, CY + wallH, concrete, false); }
    C.addBox(X1 - th, Z0, X1, Z1, CY - 1, CY + 30);
    // 서쪽(지도 경계): 지도 전체 동쪽 끝을 막고, 게이트 구간만 비워 둔다
    C.addBox(MAPX - 0.4, 2400, MAPX + 1.6, GZ - gap, -50, 1000);
    C.addBox(MAPX - 0.4, GZ + gap, MAPX + 1.6, 8200, -50, 1000);
    for (let z = Z0; z < GZ - gap; z += 200) bx(MAPX, z, MAPX + 1.6, Math.min(GZ - gap, z + 200), CY, CY + wallH, concrete, false);
    for (let z = GZ + gap; z < Z1; z += 200) bx(MAPX, z, MAPX + 1.6, Math.min(Z1, z + 200), CY, CY + wallH, concrete, false);
    // 게이트 아치
    const pil = (z0, z1) => { bx(MAPX + 2, z0, MAPX + 7, z1, CY, CY + 9, 0x20242c, false); C.addBox(MAPX + 2, z0, MAPX + 7, z1, CY - 1, CY + 9); };
    pil(GZ - gap - 4, GZ - gap); pil(GZ + gap, GZ + gap + 4);
    bx(MAPX + 2, GZ - gap - 4, MAPX + 7, GZ + gap + 4, CY + 6.2, CY + 9, 0x20242c, false);
    sign(SIGNS.gate, MAPX + 1.95, CY + 6.4, GZ, 44, 2.6, -1, 0);
    sign(SIGNS.gate, MAPX + 7.05, CY + 6.4, GZ, 44, 2.6, 1, 0);
    // 진입로(올림픽로 끝 → 출발 직선)
    const pre = pts[0];
    { const hw = x => x > MAPX + 120 ? HW : 22 - 13 * (x - MAPX) / 120;   // 입구 앞은 넓게 열고 트랙 폭으로 좁힌다
      for (let x = MAPX - 1; x < wx(150); x += 40) { const e = Math.min(wx(150), x + 40), a = hw(x), b = hw(e), g = W.chunk((x + e) / 2, GZ, 'street').solid(asphalt); flat(g, [x, GZ - a], [e, GZ - b], [e, GZ + b], [x, GZ + a], CY + 0.12); g.solid(0xe8e8e8); flat(g, [x, GZ - a + 0.4], [e, GZ - b + 0.4], [e, GZ - b + 0.8], [x, GZ - a + 0.8], CY + 0.16); flat(g, [x, GZ + a - 0.8], [e, GZ + b - 0.8], [e, GZ + b - 0.4], [x, GZ + a - 0.4], CY + 0.16); } }
    // 트랙: 아스팔트, 가장자리 흰 선, 급커브 안쪽 연석
    for (let i = 0; i < N; i++) {
      const p = pts[i], q = pts[(i + 1) % N];
      strip(p, q, -HW, HW, CY + 0.12, asphalt);
      strip(p, q, -HW + 0.4, -HW + 0.8, CY + 0.16, 0xe8e8e8);
      strip(p, q, HW - 0.8, HW - 0.4, CY + 0.16, 0xe8e8e8);
      if (p.R < 120) { const o0 = p.turn > 0 ? HW : -HW - 1.6, o1 = p.turn > 0 ? HW + 1.6 : -HW; strip(p, q, o0, o1, CY + 0.2, i & 1 ? 0xd32f2f : 0xf2f2f2); }
    }
    // 출발선(체커)과 게이트리
    const sl = pts[startIdx], lx = wx(LINE_U);
    for (let k = 0; k < 18; k++) for (let r = 0; r < 2; r++) { const g = W.chunk(lx, GZ, 'street').solid((k + r) & 1 ? 0xf4f4f4 : 0x15171a); flat(g, [lx - 1 + r, GZ - 9 + k], [lx + r, GZ - 9 + k], [lx + r, GZ - 8 + k], [lx - 1 + r, GZ - 8 + k], CY + 0.22); }
    bx(lx - 0.7, GZ - 12.4, lx + 0.7, GZ - 11.2, CY, CY + 8, 0x20242c, false); bx(lx - 0.7, GZ + 11.2, lx + 0.7, GZ + 12.4, CY, CY + 8, 0x20242c, false);
    C.addBox(lx - 0.7, GZ - 12.4, lx + 0.7, GZ - 11.2, CY - 1, CY + 8); C.addBox(lx - 0.7, GZ + 11.2, lx + 0.7, GZ + 12.4, CY - 1, CY + 8);
    bx(lx - 0.9, GZ - 12.4, lx + 0.9, GZ + 12.4, CY + 6.2, CY + 8.2, 0x20242c, false);
    sign(SIGNS.start, lx - 0.95, CY + 6.3, GZ, 22, 1.8, -1, 0);
    // 출발 위치(그리드) 표시: 노란 사각형
    const gu = wx(262), gw = GZ, yel = 0xffd21f;
    { const g = W.chunk(gu, gw, 'street').solid(yel); const R = (x0, z0, x1, z1) => flat(g, [x0, z0], [x1, z0], [x1, z1], [x0, z1], CY + 0.2); R(gu - 6, gw - 4.2, gu + 6, gw - 3.8); R(gu - 6, gw + 3.8, gu + 6, gw + 4.2); R(gu - 6, gw - 4.2, gu - 5.6, gw + 4.2); R(gu + 5.6, gw - 4.2, gu + 6, gw + 4.2); }
    // 메인 스탠드(트랙 북쪽)와 피트 건물(남쪽)
    for (let t = 0; t < 3; t++) { const z1 = GZ - 31 - t * 5, z0 = z1 - 5, h = 2.2 + t * 2.4; bx(wx(180), z0, wx(380), z1, CY, CY + h, t & 1 ? 0xc43c3c : 0x2f4f9a, false); }
    C.addBox(wx(180), GZ - 46, wx(380), GZ - 31, CY - 1, CY + 12);
    sign(SIGNS.stand, wx(280), CY + 0.1, GZ - 30.95, 40, 2.1, 0, 1);
    bx(wx(220), GZ + 30, wx(380), GZ + 44, CY, CY + 7, 0xd8dade, true);
    bx(wx(218), GZ + 29, wx(382), GZ + 45, CY + 7, CY + 7.6, 0x20242c, false);
    sign(SIGNS.pit, wx(300), CY + 5.2, GZ + 29.9, 36, 2.2, 0, -1);
    // 대여 레이싱카 주차장
    for (const [za, zb] of [[GZ - 36, GZ - 12], [GZ + 12, GZ + 36]]) { const g = W.chunk(wx(35), (za + zb) / 2, 'street').solid(0x4a4e55); flat(g, [wx(0), za], [wx(70), za], [wx(70), zb], [wx(0), zb], CY + 0.12); }
    bx(wx(26), GZ - 40.4, wx(44), GZ - 40, CY + 1, CY + 4.6, 0x22262d, false);
    sign(SIGNS.rental, wx(35), CY + 1.1, GZ - 39.9, 17.6, 3.4, 0, 1);
    C.addBox(wx(26), GZ - 40.6, wx(44), GZ - 39.6, CY - 1, CY + 5);
  }

  // ---------- 대여 레이싱카 · AI ----------
  const RENT = [[12, -24, 0xffd21f], [30, -24, 0xff3d6e], [48, -24, 0x2ee6c8], [12, 24, 0x7a5cff], [30, 24, 0xff8a1f]];
  const GRID = [[294, -4], [294, 4], [284, -4], [284, 4], [274, -4], [274, 4]];
  const pole = { x: wx(262), z: GZ, r: 7.5 };
  let rentals = [], ais = [], me = null, bestLap = 0, wins = 0;
  const ensureRentals = () => {
    for (let k = 0; k < RENT.length; k++) {
      const [du, dw, col] = RENT[k], x = wx(du), z = GZ + dw, r = rentals[k];
      if (r && !r.dead && (r === V.playerV || hyp(r.x - x, r.z - z) < 40)) continue;
      if (r && !r.dead && hyp(r.x - Pl.x, r.z - Pl.z) < 60) continue;
      if (r && !r.dead) V.remove(r);
      const v = V.spawn('racer', x, z, Math.PI / 2, { ctrl: 'parked', paint: col, y: C.groundY(x, z) });
      if (v) { v.keep = true; v.circuitRental = true; v.sleep = false; }
      rentals[k] = v;
    }
  };
  const spawnAI = () => {
    removeAI(); const paints = D.racerPaints, names = D.racerNames;
    for (let k = 0; k < GRID.length; k++) {
      const [du, dw] = GRID[k], x = wx(du), z = GZ + dw;
      const v = V.spawn('racer', x, z, Math.PI / 2, { ctrl: 'circuit', paint: paints[k % paints.length], y: C.groundY(x, z) }); if (!v) continue;
      v.keep = true; v.sleep = false; v.circuitAI = true;
      ais.push({ v, name: names[k % names.length], base: 0.95 + (k % 3) * 0.035 + Math.sin(k * 7.3) * 0.02, off: dw, offT: dw, d: initD(x, z), rb: 1, stuck: 0, fin: 0, lap: 0, t0: 0 });
    }
  };
  const removeAI = () => { for (const a of ais) if (a.v && !a.v.dead) V.remove(a.v); ais = []; };
  const initD = (x, z) => { let bi = 0, bd = 1e18; for (let i = 0; i < N; i++) { const d = (x - pts[i].x) ** 2 + (z - pts[i].z) ** 2; if (d < bd) { bd = d; bi = i; } } let dl = ((bi - startIdx) % N + N) % N; if (dl > N / 2) dl -= N; return { idx: bi, cum: dl, dist: Math.sqrt(bd), along: 0, prog: dl * STEP }; };
  function trackAt(d, x, z) {
    let bi = d.idx, bd = 1e18;
    for (let k = -6; k <= 26; k++) { const j = (d.idx + k + N) % N, p = pts[j], q = (x - p.x) ** 2 + (z - p.z) ** 2; if (q < bd) { bd = q; bi = j; } }
    d.dist = Math.sqrt(bd);
    if (d.dist < 60) { let dl = ((bi - d.idx) % N + N) % N; if (dl > N / 2) dl -= N; d.cum += dl; d.idx = bi; }
    const p = pts[d.idx]; d.along = (x - p.x) * p.tx + (z - p.z) * p.tz; d.lat = -(x - p.x) * p.tz + (z - p.z) * p.tx; d.prog = d.cum * STEP + d.along;
    return d;
  }
  function driveAI(a, dt, run, myProg, raceT) {
    const v = a.v, In = v.in; if (v.dead) return;
    trackAt(a.d, v.x, v.z);
    if (!run) { In.thr = 0; In.brk = 1; In.hand = true; In.steer = 0; return; }
    In.hand = false;
    const sp = Math.abs(v.spd), bi = a.d.idx, look = Math.max(2, Math.round((9 + sp * 0.5) / STEP)), tp = pts[(bi + look) % N];
    a.off += clamp(a.offT - a.off, -2.4 * dt, 2.4 * dt);
    const off = clamp(a.off, -5.5, 5.5), tx = tp.x - tp.tz * off, tz = tp.z + tp.tx * off;
    const gap = a.d.prog - myProg;
    a.rb += (clamp(1 - gap * 0.0007, 0.86, 1.08) - a.rb) * Math.min(1, dt * 0.8);
    let vt = vmax[(bi + 2) % N] * a.base * a.rb;
    if (a.fin) vt = Math.min(vt, 24);
    // 앞차 피하기
    let near = null;
    for (const o of ais) { if (o === a || o.v.dead) continue; const al = o.d.prog - a.d.prog; if (al > 0.5 && al < 18 && Math.abs(o.d.lat - a.d.lat) < 3.2 && (!near || al < near.al)) near = { al, lat: o.d.lat, spd: o.v.spd }; }
    if (me && me.d && Pl.veh) { const al = me.d.prog - a.d.prog; if (al > 0.5 && al < 18 && Math.abs(me.d.lat - a.d.lat) < 3.2 && (!near || al < near.al)) near = { al, lat: me.d.lat, spd: Pl.veh.spd }; }
    if (near) { a.offT = clamp(a.d.lat + (near.lat >= a.d.lat ? -4.4 : 4.4), -5.5, 5.5); vt = Math.min(vt, Math.max(near.spd - 0.5, 9) + near.al * 0.5); }
    else if (Math.abs(a.offT) > 0.1 && sp > 5) a.offT *= 1 - Math.min(1, dt * 0.35);
    V.driveTo(v, tx, tz, vt); In.thr = Math.min(In.thr, 1);
    // 끼임: 트랙 위로 되돌린다
    if (sp < 1.2) { a.stuck += dt; if (a.stuck > 2.4) { a.stuck = 0; const p = pts[bi]; v.x = p.x; v.z = p.z; v.yaw = Math.atan2(p.tx, p.tz); v.vx = v.vz = 0; v.spd = 0; v.yawV = 0; v.y = C.groundY(v.x, v.z, v.y + 2); } } else a.stuck = 0;
    // 랩·완주
    while (a.d.cum >= (a.lap + 1) * N) { a.lap++; if (a.lap >= LAPS && !a.fin) a.fin = ++Ci.finCount, a.ft = raceT; }
  }

  // ---------- 상태 ----------
  let inside = false, timer = 0, cd = 0, doneT = 0, raceT = 0, poleT = 0, hintT = 0, lapT0 = 0, lapNo = 0, myBest = 0, offTrackT = 0, myTarget = null;
  Ci.finCount = 0;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ best: bestLap, wins })); } catch (e) { } };
  const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) { bestLap = +s.best || 0; wins = +s.wins || 0; } } catch (e) { } };
  const atPole = () => { const v = Pl.veh; if (!v) return false; return hyp(v.x - pole.x, v.z - pole.z) < pole.r && Math.abs(v.spd) < 3; };
  function cancelRace(msg) {
    removeAI(); me = null; Ci.st = inside ? 'idle' : 'out'; H.racePos(null); H.obj(null); M.blips = []; if (myTarget && M.target === myTarget) M.target = null; myTarget = null;
    if (msg) H.toast(msg);
  }
  function beginBrief() {
    spawnAI(); Ci.st = 'brief'; timer = BRIEF_T; poleT = 0;
    H.banner('F1 잠실 서킷', BRIEF_T + '초 안에 출발 위치(노란 사각형)에 차를 세우세요', 4.2, '#ffe27a');
    myTarget = { x: pole.x, z: pole.z, name: '출발 위치' }; if (!Ec.target) M.target = myTarget;
  }
  function onEnter() {
    inside = true; ensureRentals();
    if (Po && Po.level > 0) H.toast('경찰이 서킷 입구에서 대기 중이다 · 서킷 안에는 들어오지 못한다');
    beginBrief();
  }
  function onExit() {
    inside = false; if (Ci.st === 'run' || Ci.st === 'count') H.toast('서킷을 떠나 레이스가 취소됐다');
    cancelRace(); Ci.st = 'out';
  }
  function startRace() {
    Ci.st = 'count'; cd = 4; Ci.finCount = 0; me = { d: initD((Pl.veh || Pl).x, (Pl.veh || Pl).z), lap: 0 };
    lapNo = 0; raceT = 0; lapT0 = 0; myTarget = null; if (M.target && M.target.name === '출발 위치') M.target = null;
    for (const a of ais) a.d = initD(a.v.x, a.v.z);
  }
  function finishMe() {
    Ci.st = 'done'; doneT = 12; const rank = 1 + ais.filter(a => a.fin).length, prize = PRIZE[rank - 1] || 0;
    if (rank === 1) wins++; save();
    if (prize) Ec.pay(prize);
    H.banner(rank + '위!', '기록 ' + H.fmtTime(raceT) + (prize ? ' · 상금 ' + won(prize) : ' · 순위 상금 없음') + (rank === 1 ? ' · 통산 ' + wins + '승' : ''), 5, rank === 1 ? '#ffe27a' : '#ffffff');
    if (SG.audio) SG.audio.sfx('ui');
  }

  // ---------- 경찰은 입구에서 대기 ----------
  function holdPolice() {
    const lim = MAPX - 4;
    for (const u of Po.units) { const v = u.v; if (v && !v.dead && v.x > lim) { v.x = lim; v.vx = Math.min(0, v.vx); v.spd = 0; v.in.thr = 0; } }
    for (const w of Cb.vans) { const v = w.v; if (v && !v.dead && v.x > lim) { v.x = lim; v.vx = Math.min(0, v.vx); v.spd = 0; } }
    for (const k of Cb.cops) if (k.x > MAPX - 1.5) k.x = MAPX - 1.5;
    if (Po.heli && Po.heli.x > MAPX - 60) Po.heli.x = MAPX - 60;
  }

  Ci.init = function () { Pl = SG.player; H = SG.hud; I = SG.input; M = SG.missions; Po = SG.police; Cb = SG.combat; Ec = SG.economy; load(); M.blips = M.blips || []; if (M.pois) M.pois.push({ t: 'circuit', x: MAPX - 70, z: GZ }); };

  let acc = 0;
  Ci.update = function (dt, last) {
    if (!built) return; acc += dt; if (!last) return; dt = acc; acc = 0;
    if (SG.app.state !== 'play' || !Pl) return;
    if (Po && Cb) holdPolice();
    // 서킷 안에 들어온 일반 교통은 치운다
    for (let k = V.list.length - 1; k >= 0; k--) { const v = V.list[k]; if (v.x > MAPX + 2 && v.ctrl === 'ai') V.remove(v); }
    const px = Pl.veh ? Pl.veh.x : Pl.x, pz = Pl.veh ? Pl.veh.z : Pl.z, now = inPad(px, pz) && px > MAPX + 3;
    if (now && !inside) onEnter(); else if (inside && px < MAPX - 2) onExit();
    if (!inside) return;
    if (Po && Po.level > 0) { Po.evade = 0; }   // 안에 숨어도 수배는 풀리지 않는다
    // 서킷 안 차량은 트랙 위에서 오프로드 감속을 받지 않는다
    for (const v of V.list) if (v.x > MAPX && v.offroad) { const p = pts[initIdx(v)]; if (p && hyp(v.x - p.x, v.z - p.z) < HW + 1) v.offroad = false; }
    const st = Ci.st;
    if (st === 'brief' || st === 'idle') {
      if (atPole()) { poleT += dt; if (poleT > 0.9) { if (st === 'idle') spawnAI(); startRace(); } } else poleT = 0;
      if (!Pl.veh && hyp(Pl.x - pole.x, Pl.z - pole.z) < pole.r) { hintT -= dt; if (hintT <= 0) { hintT = 4; H.toast('차에 타고 출발 위치에 서세요 · 입구 쪽 대여 레이싱카 이용'); } }
      for (const a of ais) driveAI(a, dt, false, 0, 0);
      if (st === 'brief') {
        timer -= dt; H.obj('🏁 F1 잠실 서킷', '출발 위치(노란 사각형)에 차를 세우세요\n상대 레이서 ' + ais.length + '대 · ' + LAPS + '랩 · 1위 상금 ' + won(PRIZE[0]) + (Pl.veh ? '' : '\n차가 필요하면 입구 쪽 대여 레이싱카(무료)'), Math.max(0, timer), timer < 20);
        if (timer <= 0) cancelRace('출발 시간 초과 · 출발 위치에 다시 서면 레이스를 시작할 수 있다');
      } else H.obj(null);
    } else if (st === 'count') {
      const pt = cd; cd -= dt;
      for (const n of [3, 2, 1]) if (pt > n && cd <= n) H.big('' + n, 0.8);
      for (const a of ais) driveAI(a, dt, false, 0, 0);
      H.obj('🏁 F1 잠실 서킷', '출발 신호를 기다리세요', null);
      if (!atPole() && hyp((Pl.veh || Pl).x - pole.x, (Pl.veh || Pl).z - pole.z) > pole.r + 6) { cancelRace('출발 위치를 벗어나 레이스가 취소됐다'); Ci.st = 'idle'; return; }
      if (cd <= 0) { Ci.st = 'run'; H.big('출발!', 1.0); raceT = 0; lapT0 = 0; }
    } else if (st === 'run' || st === 'done') {
      if (st === 'run') raceT += dt;
      const car = Pl.veh || Pl; trackAt(me.d, car.x, car.z);
      if (me.d.dist > 70 && st === 'run') { offTrackT += dt; if (offTrackT > 1.5) { offTrackT = -6; H.toast('코스 이탈 · 트랙으로 돌아오세요'); } } else if (offTrackT > 0) offTrackT = 0; else if (offTrackT < 0) offTrackT = Math.min(0, offTrackT + dt);
      const myProg = me.d.prog;
      for (const a of ais) driveAI(a, dt, true, myProg, raceT);
      if (st === 'run') {
        while (me.d.cum >= (me.lap + 1) * N) {
          me.lap++; const lt = raceT - lapT0; lapT0 = raceT;
          if (me.lap < LAPS) H.banner('랩 ' + me.lap + ' 완료', H.fmtTime(lt) + (!bestLap || lt < bestLap ? ' · 서킷 최고 랩 기록!' : ''), 2.6, '#ffffff');
          if (!bestLap || lt < bestLap) { bestLap = Math.round(lt * 10) / 10; save(); }
          if (me.lap >= LAPS) { finishMe(); break; }
        }
      }
      if (st === 'run') {
        let pos = 1; for (const a of ais) if (a.d.prog > myProg) pos++;
        H.racePos(pos, ais.length + 1, '랩 ' + Math.min(LAPS, me.lap + 1) + '/' + LAPS + (bestLap ? ' · 최고 ' + bestLap.toFixed(1) + '초' : ''));
        H.obj('🏁 F1 잠실 서킷', '랩 ' + Math.min(LAPS, me.lap + 1) + '/' + LAPS + ' · 트랙을 벗어나지 마세요', raceT, false);
      } else {
        H.racePos(null); H.obj(null); doneT -= dt;
        if (doneT <= 0) { removeAI(); me = null; Ci.st = 'idle'; }
      }
    }
  };
  const initIdx = v => { let bi = 0, bd = 1e18; const n = v._ci === undefined ? -1 : v._ci; if (n >= 0) { for (let k = -6; k <= 12; k++) { const j = (n + k + N) % N, d = (v.x - pts[j].x) ** 2 + (v.z - pts[j].z) ** 2; if (d < bd) { bd = d; bi = j; } } if (bd < 90 * 90) return v._ci = bi; } bd = 1e18; for (let i = 0; i < N; i += 2) { const d = (v.x - pts[i].x) ** 2 + (v.z - pts[i].z) ** 2; if (d < bd) { bd = d; bi = i; } } return v._ci = bi; };

  Ci.draw = function () {
    if (!built || SG.app.state !== 'play' || !Pl) return;
    const cam = G.cam, t = SG.app.t, b = 0.25 + 0.15 * Math.sin(t * 5);
    if (hyp(cam.x - Ci.gate.x, cam.z - Ci.gate.z) < 420) { G.glow(MAPX + 4, CY + 4, GZ - 10.5, 2.4 + b, 255, 210, 40, 2); G.glow(MAPX + 4, CY + 4, GZ + 10.5, 2.4 + b, 255, 210, 40, 2); }
    if (inside && (Ci.st === 'brief' || Ci.st === 'idle')) for (const [dx, dz] of [[-6, -4], [6, -4], [-6, 4], [6, 4], [0, 0]]) G.glow(pole.x + dx, CY + 0.6, pole.z + dz, 3 + b * 2, 255, 214, 60, 2);
  };
  Ci.debug = { timer: t => { timer = t; } };
  Ci.facility = () => ({ g: '레저', n: 'F1 잠실 서킷 입구', x: MAPX - 30, z: GZ });
})();
