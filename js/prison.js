/* 잠실 112 — prison: 송파교도소. 체포 후 "수감"을 고르면 순찰차에 실려 교도소로 가서
   입소 → 감방 → 약 30초 수감 → 출소까지 이어지는 연출. 건물(외벽·운동장·망루·입소실·복도·감방 8칸)은 월드에 실제로 지어진다.
   게임 속 이름·절차는 전부 가상이다. */
(function () {
  'use strict';
  const SG = window.SG, C = SG.city, G = SG.gfx, W = SG.world, T = SG.tex, V = SG.veh;
  const Pr = SG.prison = { ready: false, active: false, hidePlayer: false, site: null };
  const hyp = Math.hypot, clamp = SG.clamp;
  let Pl, H, E, kit, S = null, run = null, hud = null, lampsL = [];
  const sfx = (n) => { if (SG.audio && SG.audio.sfx) SG.audio.sfx(n); };
  const SIGNS = {};

  // 로컬 좌표: lx = 가로(오른쪽 +), lz = 도로 쪽 +. 건물 본체는 lx ±18, lz -14.6 ~ 3
  const X0 = -18, X1 = 18, Z0 = -14.6, Z1 = 3, HT = 3.4, CELLS = 8, CW = (X1 - X0 - 0.8) / CELLS, MY = 4;   // MY: 우리가 들어갈 감방 번호
  const cellX0 = k => X0 + 0.4 + CW * k;

  // ---------- 건물 ----------
  function build(s) {
    const { box, sign } = kit, wp = kit.wp;
    const g = W.chunk(s.cx, s.cz, 'street');
    const B = (col, a, b, c, d, e, f, faces) => { g.solid(col); box(g, s, a, b, c, d, e, f, faces); };   // faces 63 = 아래 면까지(천장·상인방)
    const col = (x0, z0, x1, z1, y0, y1, cam) => { const a = wp(s, x0, z0), b = wp(s, x1, z1); C.addBox(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), s.y + y0, s.y + y1, cam); };
    const CON = 0x9ea4ab, WALL = 0xc9ccd0, DARK = 0x3a3f47, FLOOR = 0x6c7177, CEIL = 0xe4e6e8, STEEL = 0x8b939c;

    // 마당·외곽 담장 (lx ±26, lz -20 ~ 12), 정문은 lx ±3.5
    B(CON, -26, -0.05, -20, 26, 0.1, 12);
    const PW = 0x7d8288;
    B(PW, -26, 0.1, -20.6, 26, 4.2, -20); B(PW, -26.6, 0.1, -20.6, -26, 4.2, 12.6); B(PW, 26, 0.1, -20.6, 26.6, 4.2, 12.6);
    B(PW, -26, 0.1, 12, -3.5, 4.2, 12.6); B(PW, 3.5, 0.1, 12, 26, 4.2, 12.6);
    B(DARK, -26.8, 4.2, -20.8, 26.8, 4.5, -19.8); B(DARK, -26.8, 4.2, -20.8, -25.8, 4.5, 12.8); B(DARK, 25.8, 4.2, -20.8, 26.8, 4.5, 12.8);
    B(DARK, -26.8, 4.2, 11.8, -3.5, 4.5, 12.8); B(DARK, 3.5, 4.2, 11.8, 26.8, 4.5, 12.8);
    for (let x = -25; x <= 25; x += 1.2) { if (x > -3.8 && x < 3.8) continue; B(STEEL, x, 4.5, 12.1, x + 0.06, 5.3, 12.3); }   // 철조망 기둥
    // 정문 문기둥·상단 간판
    B(WALL, -4.2, 0.1, 11.8, -3.5, 6.2, 12.8); B(WALL, 3.5, 0.1, 11.8, 4.2, 6.2, 12.8); B(0x2b3441, -4.2, 5.2, 11.7, 4.2, 6.2, 12.9);
    sign(g, s, SIGNS.name, 0, 5.7, 12.94, 7.6, 0.95);
    // 망루 네 곳
    for (const [tx, tz] of [[-25, -19], [25, -19], [-25, 11], [25, 11]]) {
      B(0x8d9298, tx - 1.1, 0.1, tz - 1.1, tx + 1.1, 7.2, tz + 1.1); B(0x2b3441, tx - 1.9, 7.2, tz - 1.9, tx + 1.9, 7.5, tz + 1.9);
      B(0x9fd4ff, tx - 1.5, 7.5, tz - 1.5, tx + 1.5, 8.9, tz + 1.5); B(0x2b3441, tx - 1.9, 8.9, tz - 1.9, tx + 1.9, 9.3, tz + 1.9);
      col(tx - 1.1, tz - 1.1, tx + 1.1, tz + 1.1, 0, 9.3, true);
    }
    // 외곽 담 충돌 (정문은 열려 있어 마당까지는 들어갈 수 있다)
    col(-26.6, -20.6, 26.6, -20, 0, 4.5, true); col(-26.6, -20.6, -26, 12.6, 0, 4.5, true); col(26, -20.6, 26.6, 12.6, 0, 4.5, true);
    col(-26, 12, -3.5, 12.6, 0, 4.5, true); col(3.5, 12, 26, 12.6, 0, 4.5, true);

    // 본체: 바닥·외벽·지붕
    B(FLOOR, X0, -0.02, Z0, X1, 0.12, Z1);
    B(WALL, X0, 0.12, Z0, X1, HT, Z0 + 0.4); B(WALL, X0, 0.12, Z0, X0 + 0.4, HT, Z1); B(WALL, X1 - 0.4, 0.12, Z0, X1, HT, Z1);
    B(WALL, X0, 0.12, Z1 - 0.4, -1.6, HT, Z1); B(WALL, 1.6, 0.12, Z1 - 0.4, X1, HT, Z1); B(WALL, -1.6, 2.7, Z1 - 0.4, 1.6, HT, Z1, 63);   // 정면 + 출입구 위
    B(0x2b4a6e, -1.5, 0.12, Z1 - 0.3, 1.5, 2.7, Z1 - 0.2);      // 출입문(유리문)
    B(0xd5d9de, X0 - 0.4, HT, Z0 - 0.4, X1 + 0.4, HT + 0.5, Z1 + 0.4, 63);   // 지붕 슬래브
    B(0x5b6169, X0 - 0.4, HT + 0.5, Z0 - 0.4, X1 + 0.4, HT + 1.0, Z0 - 0.1);   // 후면 난간
    B(0x5b6169, X0 - 0.4, HT + 0.5, Z1 + 0.1, X1 + 0.4, HT + 1.0, Z1 + 0.4);
    B(0x5b6169, X0 - 0.4, HT + 0.5, Z0 - 0.4, X0 - 0.1, HT + 1.0, Z1 + 0.4); B(0x5b6169, X1 + 0.1, HT + 0.5, Z0 - 0.4, X1 + 0.4, HT + 1.0, Z1 + 0.4);
    sign(g, s, SIGNS.name, 0, 3.0, Z1 + 0.05, 7.0, 0.8);
    // 정면 창(철창)
    for (const wx of [-13, -8, 8, 13]) { B(0x9fd4ff, wx - 1.2, 1.2, Z1 - 0.32, wx + 1.2, 2.5, Z1 - 0.28); for (let b = -1.1; b <= 1.1; b += 0.4) B(DARK, wx + b, 1.2, Z1 - 0.34, wx + b + 0.07, 2.5, Z1 - 0.3); }
    // 본체 충돌: 외벽만 (안은 비워 둔다)
    col(X0, Z0, X1, Z0 + 0.4, 0, HT, true); col(X0, Z0, X0 + 0.4, Z1, 0, HT, true); col(X1 - 0.4, Z0, X1, Z1, 0, HT, true);
    col(X0, Z1 - 0.4, X1, Z1, 0, HT, true);

    // --- 내부 ---
    B(CEIL, X0 + 0.4, HT - 0.12, Z0 + 0.4, X1 - 0.4, HT, Z1 - 0.4, 63);   // 천장
    // 입소 로비(앞) | 복도(중간) | 감방(뒤)
    const ZC = -5.9;   // 복도 앞벽
    // 로비-복도 벽: 가운데 철문(lx ±1.2)
    B(WALL, X0 + 0.4, 0.12, ZC - 0.15, -1.2, HT - 0.12, ZC + 0.15); B(WALL, 1.2, 0.12, ZC - 0.15, X1 - 0.4, HT - 0.12, ZC + 0.15); B(WALL, -1.2, 2.5, ZC - 0.15, 1.2, HT - 0.12, ZC + 0.15, 63);
    B(0x4b5560, -1.2, 0.12, ZC - 0.1, -1.0, 2.5, ZC + 0.1); B(0x4b5560, 1.0, 0.12, ZC - 0.1, 1.2, 2.5, ZC + 0.1);   // 철문틀
    B(0xd9a21b, -1.0, 0.12, ZC + 0.05, 1.0, 2.5, ZC + 0.12);   // 열린 철문(노란색 문짝)
    // 로비 가운데 홀 (lx -2..2) 칸막이: 왼쪽 입소실, 오른쪽 접견실, 문틈 lz -3.2..-1.2
    for (const lx of [-2.3, 2.0]) { B(WALL, lx, 0.12, 0.4, lx + 0.3, HT - 0.12, Z1 - 0.4); B(WALL, lx, 0.12, ZC + 0.15, lx + 0.3, HT - 0.12, -1.6); B(WALL, lx, 2.5, -1.6, lx + 0.3, HT - 0.12, 0.4, 63); }
    // 입소실(왼쪽): 접수대, 책상, 지문 채취대, 벤치, 시계
    B(0x6e5a44, -14, 0.12, -2.8, -4.5, 1.1, -2.1); B(0xd7c7a8, -14.2, 1.1, -3.0, -4.3, 1.18, -1.9);       // 접수대
    B(0x23272d, -11, 1.18, -2.7, -9.5, 1.75, -2.6); B(0x4f9fe8, -10.95, 1.22, -2.62, -9.55, 1.72, -2.58);      // 모니터
    B(0x6e5a44, -9.0, 0.12, -5.4, -5.0, 0.9, -4.5);                                                              // 지문 채취대
    B(0x2c2f35, -8.6, 0.9, -5.2, -7.0, 1.0, -4.8); B(0xffffff, -6.8, 0.9, -5.2, -6.0, 0.93, -4.7);
    B(0x8f959c, -17.3, 0.12, -2.0, -17.0, 1.6, 2.0);   // 벽걸이 안내판
    B(0x4a5058, -16.6, 0.12, -1.6, -15.9, 0.55, 1.8);   // 벤치
    B(0xf2f2f0, -7.0, 2.4, ZC + 0.15, -5.9, 3.0, ZC + 0.2);   // 시계판
    // 접견실(오른쪽): 유리 칸막이 + 의자 + 책상
    B(0x6e5a44, 6, 0.12, -3.2, 14, 0.9, -2.5); B(0xa8dcff, 6, 0.9, -2.95, 14, 2.3, -2.85); B(0x3e434a, 7.5, 0.12, -1.6, 8.3, 0.55, -0.9); B(0x3e434a, 11.5, 0.12, -1.6, 12.3, 0.55, -0.9);
    B(0x3e434a, 7.5, 0.12, -4.9, 8.3, 0.55, -4.2); B(0x3e434a, 11.5, 0.12, -4.9, 12.3, 0.55, -4.2);
    B(0xffe9c0, 10, 2.9, -0.5, 11.5, 3.1, 0.4);
    // 복도 (lz -8.9 ~ -5.9) 조명·표지
    for (let x = -14; x <= 14; x += 7) { B(0xfff6d8, x - 1.2, HT - 0.2, -7.6, x + 1.2, HT - 0.12, -7.2, 63); lampsL.push([x, HT - 0.4, -7.4]); }
    B(0xd9a21b, X0 + 0.4, 0.12, -7.55, X1 - 0.4, 0.14, -7.45);   // 복도 바닥 안내선
    // 감방 8칸: 앞 창살(lz -8.9), 칸막이, 뒷벽 높은 창, 침대·변기·세면대
    const FZ = -8.9;
    for (let k = 0; k <= CELLS; k++) { const x = cellX0(k) - 0.15; B(WALL, x, 0.12, Z0 + 0.4, x + 0.3, HT - 0.12, FZ + 0.02); }
    for (let k = 0; k < CELLS; k++) {
      const x0 = cellX0(k), x1 = x0 + CW, mid = (x0 + x1) / 2, mine = k === MY;
      B(DARK, x0, 2.7, FZ - 0.05, x1, 2.9, FZ + 0.05); B(DARK, x0, 0.12, FZ - 0.05, x1, 0.3, FZ + 0.05);          // 창살 상·하 가로대
      for (let b = x0 + 0.12; b < x1 - 0.05; b += 0.17) { if (b > mid - 0.45 && b < mid + 0.45) continue; B(0x5a626c, b, 0.3, FZ - 0.025, b + 0.05, 2.7, FZ + 0.025); }
      B(0x2f343b, mid - 0.5, 0.3, FZ - 0.07, mid - 0.43, 2.7, FZ + 0.07); B(0x2f343b, mid + 0.43, 0.3, FZ - 0.07, mid + 0.5, 2.7, FZ + 0.07);   // 문틀
      for (let b = mid - 0.38; b < mid + 0.4; b += 0.16) B(0x7a828c, b, 0.3, FZ - 0.025, b + 0.04, 2.7, FZ + 0.025);                               // 문짝 창살
      B(mine ? 0xd9a21b : 0xdedede, mid - 0.3, 2.95, FZ + 0.08, mid + 0.3, 3.25, FZ + 0.1);                                                      // 호실 표지
      // 이층 침대 (뒷벽 왼쪽)
      B(0x4b5560, x0 + 0.25, 0.12, Z0 + 0.45, x0 + 1.35, 0.5, Z0 + 2.45); B(0x6d86a8, x0 + 0.28, 0.5, Z0 + 0.48, x0 + 1.32, 0.68, Z0 + 2.42);
      B(0x4b5560, x0 + 0.25, 1.5, Z0 + 0.45, x0 + 1.35, 1.65, Z0 + 2.45, 63); B(0x6d86a8, x0 + 0.28, 1.65, Z0 + 0.48, x0 + 1.32, 1.83, Z0 + 2.42);
      for (const [px, pz] of [[0.25, 0.45], [1.25, 0.45], [0.25, 2.35], [1.25, 2.35]]) B(0x4b5560, x0 + px, 0.12, Z0 + pz, x0 + px + 0.1, 2.0, Z0 + pz + 0.1);
      // 변기·세면대 (뒷벽 오른쪽)
      B(0xe9ecef, x1 - 1.0, 0.12, Z0 + 0.45, x1 - 0.45, 0.55, Z0 + 1.0); B(0xcfd4d9, x1 - 0.95, 0.55, Z0 + 0.45, x1 - 0.5, 0.95, Z0 + 0.6);
      B(0xe9ecef, x1 - 1.0, 0.8, Z0 + 1.35, x1 - 0.5, 0.95, Z0 + 1.85); B(0x3b4047, x1 - 0.75, 0.95, Z0 + 1.55, x1 - 0.7, 1.3, Z0 + 1.6);
      // 작은 책상·거울, 뒷벽 높은 창
      B(0x6e5a44, x0 + 1.9, 0.12, Z0 + 0.45, x0 + 2.7, 0.85, Z0 + 1.05);
      B(0xa8dcff, mid - 0.5, 2.0, Z0 + 0.36, mid + 0.5, 2.9, Z0 + 0.42); for (let b = -0.4; b <= 0.4; b += 0.2) B(DARK, mid + b, 2.0, Z0 + 0.34, mid + b + 0.04, 2.9, Z0 + 0.4);
      if (mine) { B(0x8a6d2a, x0 + 0.9, 0.12, FZ - 0.9, x1 - 0.9, 0.14, FZ + 0.9); B(0xe8e2d0, x0 + 1.0, 0.12, Z0 + 3.0, x0 + 1.3, 0.2, Z0 + 3.3); lampsL.push([mid, HT - 0.4, -11.7]); }
      B(0xfff6d8, mid - 0.4, HT - 0.2, -11.9, mid + 0.4, HT - 0.12, -11.5, 63);                                                                 // 감방 등
    }
    // 입구 앞 차양과 계단, 마당 주차선
    B(0x2b3441, -3, 3.2, Z1 + 0.05, 3, 3.4, Z1 + 3.2, 63); B(0x8d939a, -2.8, 0.1, Z1 + 0.05, 2.8, 0.2, Z1 + 1.0);
    B(0xffffff, -2.2, 0.1, 6.0, -2.0, 0.14, 11.0); B(0xffffff, 2.0, 0.1, 6.0, 2.2, 0.14, 11.0);
    // 영역 차단 (다른 시설이 겹치지 않게)
    const a = wp(s, -30, -24), b = wp(s, 30, 16);
    kit.bb.push([Math.min(a[0], b[0]) - 6, Math.max(a[0], b[0]) + 6, Math.min(a[1], b[1]) - 6, Math.max(a[1], b[1]) + 6]);
  }

  // ---------- 월드 위치 도우미 ----------
  const P = (lx, lz) => kit.wp(S, lx, lz);
  const dirYaw = (dx, dz) => Math.atan2(dx, dz);
  const FLOOR_Y = () => S.y + 0.12;

  Pr.pre = function () {
    kit = SG.economy && SG.economy.kit; if (!kit || !C.segments || !T.plain) return;
    SIGNS.name = T.plain('wide', 'pr_name', '송파교도소', '#2b3441', '#e8e2d0', '법무부 · 가상 시설');
    try {
      const st = SG.economy.station, base = st ? { x: st.x, z: st.z } : { x: 10400, z: 5800 };
      let f = kit.findSite(base.x, base.z, 500, 3500, 33, [34, 42, 52]);
      if (!f) f = kit.findSite(base.x, base.z, 300, 5000, 28, [30, 38, 48, 60]);
      if (!f) { console.warn('prison: site not found'); return; }
      S = f.s; Pr.site = { x: S.cx, z: S.cz, road: f.c };
      build(S); Pr.ready = true;
    } catch (e) { console.error('prison', e); }
  };
  Pr.door = () => { if (!Pr.ready || !S) return null; const q = kit.wp(S, 0, Z1 + 3.4); return { x: q[0], z: q[1] }; };
  Pr.init = function () {
    Pl = SG.player; H = SG.hud; E = SG.env;
    const d = document.createElement('div'); d.id = 'prisonhud'; d.innerHTML = '<div class="pbar t"></div><div class="pbar b"></div><div class="pbox"><small id="pphase"></small><strong id="ptitle"></strong><em id="psub"></em><div class="ptrack"><i id="pfill"></i></div></div>';
    document.body.appendChild(d); hud = { root: d, phase: d.querySelector('#pphase'), title: d.querySelector('#ptitle'), sub: d.querySelector('#psub'), fill: d.querySelector('#pfill') };
  };

  // ---------- 연출 ----------
  function routeTo() {
    // 도로 쪽 정문 바깥 → 마당 안 주차 위치
    const out = P(0, 22), gate = P(0, 12), stop = P(0, 6.6);
    let pts = [];
    try {
      const r = C.drivingDirections(Pl.x, Pl.z, out[0], out[1], Pl.y);
      if (r && r.points && r.points.length) pts = r.points.slice();
    } catch (e) { }
    if (!pts.length) { const a = P(0, 260); pts = [[a[0], a[1]]]; }
    pts.push(out, gate, stop);
    // 앞쪽은 건너뛰고 마지막 ~230m만 보여준다
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + hyp(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = cum[cum.length - 1], want = Math.min(total, 230), start = total - want;
    const out2 = []; let started = false;
    for (let i = 0; i < pts.length; i++) {
      if (!started && cum[i] >= start) { started = true; if (i > 0) { const k = (start - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1); out2.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k]); } }
      if (started) out2.push(pts[i]);
    }
    return out2.length > 1 ? out2 : pts;
  }
  function polyAt(pl, d) {
    let acc = 0;
    for (let i = 1; i < pl.length; i++) {
      const L = hyp(pl[i][0] - pl[i - 1][0], pl[i][1] - pl[i - 1][1]);
      if (acc + L >= d || i === pl.length - 1) { const k = clamp((d - acc) / (L || 1), 0, 1); return { x: pl[i - 1][0] + (pl[i][0] - pl[i - 1][0]) * k, z: pl[i - 1][1] + (pl[i][1] - pl[i - 1][1]) * k, yaw: dirYaw(pl[i][0] - pl[i - 1][0], pl[i][1] - pl[i - 1][1]) }; }
      acc += L;
    }
    const l = pl[pl.length - 1]; return { x: l[0], z: l[1], yaw: 0 };
  }
  const plen = pl => { let a = 0; for (let i = 1; i < pl.length; i++) a += hyp(pl[i][0] - pl[i - 1][0], pl[i][1] - pl[i - 1][1]); return a; };

  // 입소실에서 감방까지 걷는 경로(로컬 좌표)
  const CX = () => cellX0(MY) + CW / 2;
  const WALK = () => [[0, 1.5], [0, -0.6], [-9.2, -0.6], [-9.2, -1.0]];            // 접수대 앞까지
  const WALK2 = () => [[-9.2, -1.0], [-9.2, -0.2], [0, -0.2], [0, -7.4], [CX(), -7.4], [CX(), -9.8], [CX(), -11.6]];   // 감방까지
  const PACE = () => [[CX() - 0.7, -11.8], [CX() + 0.9, -11.8], [CX() + 0.9, -10.2], [CX() - 0.7, -10.2]];

  Pr.begin = function (opt, done) {
    if (!Pr.ready || run) return false;
    const total = Math.max(0.05, opt.years || 1), fmt = opt.fmt || (y => y.toFixed(1) + '년');
    if (Pl.veh) Pl.exit(true);
    Pl.frozen = true; Pl.spd = 0;
    const route = routeTo(), car = V.spawn('police', route[0][0], route[0][1], 0, { ctrl: 'parked', kin: true, y: C.groundY(route[0][0], route[0][1]) });
    if (car) { car.siren = true; car.lights = true; car.keep = true; }
    run = { t: 0, ph: 'ride', pt: 0, years: total, fmt, done, route, car, rlen: plen(route), pos: 0, walkI: 0, walkT: 0, pace: 0, paceT: 0, ang: 0 };
    Pr.active = true; Pr.hidePlayer = true; document.body.classList.add('inprison');
    Pl.fadeTo = 0; text('호송', '송파교도소로 이송 중', '순찰차 뒷좌석 · 안전벨트를 매 주세요', 0); sfx('door');
    return true;
  };
  function text(phase, title, sub, k) {
    if (!hud) return; hud.phase.textContent = phase; hud.title.textContent = title; hud.sub.textContent = sub; hud.fill.style.width = Math.round(clamp(k, 0, 1) * 100) + '%';
  }
  function finish() {
    const r = run; run = null; Pr.active = false; Pr.hidePlayer = false; document.body.classList.remove('inprison');
    if (r && r.car && !r.car.dead) V.remove(r.car);
    if (r && r.done) r.done();
  }
  function walkAlong(r, path, speed, dt) {   // 로컬 경로를 따라 걷는다. 끝나면 true
    if (r.walkI >= path.length - 1) return true;
    const a = P(...path[r.walkI]), b = P(...path[r.walkI + 1]), L = hyp(b[0] - a[0], b[1] - a[1]) || 1;
    r.walkT += speed * dt; if (r.walkT >= L) { r.walkT -= L; r.walkI++; if (r.walkI >= path.length - 1) { const e = P(...path[path.length - 1]); Pl.x = e[0]; Pl.z = e[1]; Pl.amp = 0; return true; } return false; }
    const k = r.walkT / L; Pl.x = a[0] + (b[0] - a[0]) * k; Pl.z = a[1] + (b[1] - a[1]) * k; Pl.yaw = dirYaw(b[0] - a[0], b[1] - a[1]); Pl.amp = 1; Pl.ph += dt * 8.5;
    return false;
  }
  const secs = { ride: 8, intake: 5, walk: 6, cell: 9, out: 2.4 };
  Pr.update = function (dt, last) {
    if (!run) return; if (!last) { run.acc = (run.acc || 0) + dt; return; } dt += run.acc || 0; run.acc = 0;
    const r = run; r.t += dt; r.pt += dt;
    Pl.vy = 0; Pl.ground = true; Pl.spd = 0; Pr.hidePlayer = r.ph === 'ride';
    if (r.ph === 'ride') {
      const sp = r.rlen / secs.ride; r.pos = Math.min(r.rlen, r.pos + sp * dt * (r.pos > r.rlen - 14 ? 0.5 : 1));
      const p = polyAt(r.route, r.pos);
      if (r.car && !r.car.dead) { const c = r.car; c.x = p.x; c.z = p.z; c.y = C.groundY(p.x, p.z, c.y + 1); let dy = p.yaw - c.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); c.yaw += dy * Math.min(1, dt * 8); c.spd = r.pos >= r.rlen ? 0 : sp; c.wrot += c.spd / c.spec.wheelR * dt; c.vx = Math.sin(c.yaw) * c.spd; c.vz = Math.cos(c.yaw) * c.spd; }
      Pl.x = p.x; Pl.z = p.z; Pl.y = C.groundY(p.x, p.z);
      r.cam = { type: 'chase', x: p.x, z: p.z, yaw: r.car ? r.car.yaw : p.yaw };
      text('호송', '송파교도소로 이송 중', '남은 거리 ' + Math.max(0, Math.round(r.rlen - r.pos)) + 'm', r.t / (secs.ride + secs.intake + secs.walk + secs.cell + secs.out));
      if (r.pos >= r.rlen - 0.5 && r.pt > secs.ride) { sfx('door'); Pl.fadeTo = 1; r.ph = 'toIntake'; r.pt = 0; }
    } else if (r.ph === 'toIntake') {
      if (r.pt > 0.55) { const p0 = P(0, 1.5); Pl.x = p0[0]; Pl.z = p0[1]; Pl.y = FLOOR_Y(); Pl.yaw = dirYaw(-S.fx, -S.fz); Pl.amp = 0; r.walkI = 0; r.walkT = 0; r.ph = 'intake'; r.pt = 0; Pl.fadeTo = 0; sfx('door'); }
    } else if (r.ph === 'intake') {
      Pl.y = FLOOR_Y();
      const done = walkAlong(r, WALK(), 3.2, dt);
      const k = r.pt / secs.intake;
      text('입소', '신원 확인 · 소지품 보관', k < 0.5 ? '접수대에서 인적 사항을 확인합니다' : '지문 채취 · 수의 지급', (r.t) / (secs.ride + secs.intake + secs.walk + secs.cell + secs.out));
      r.cam = { type: 'intake' };
      if (done && r.pt > secs.intake) { r.ph = 'walk'; r.pt = 0; r.walkI = 0; r.walkT = 0; sfx('door'); }
    } else if (r.ph === 'walk') {
      Pl.y = FLOOR_Y();
      const done = walkAlong(r, WALK2(), 4.2, dt);
      text('이동', '감방으로 이동', '복도를 따라 ' + (MY + 1) + '호실로 이동합니다', (r.t) / (secs.ride + secs.intake + secs.walk + secs.cell + secs.out));
      r.cam = { type: 'follow' };
      if (done) { r.ph = 'cell'; r.pt = 0; r.pace = 0; r.paceT = 0; Pl.yaw = dirYaw(-S.rx * 0 + 0, 0) + 0; sfx('door'); }
    } else if (r.ph === 'cell') {
      Pl.y = FLOOR_Y();
      const k = clamp(r.pt / secs.cell, 0, 1), yrs = r.years * k;
      // 감방 안을 천천히 오간다
      const pace = PACE(); r.paceT += 1.1 * dt; let i = r.pace, a = P(...pace[i % 4]), b = P(...pace[(i + 1) % 4]), L = hyp(b[0] - a[0], b[1] - a[1]) || 1;
      if (r.paceT >= L) { r.paceT -= L; r.pace++; i = r.pace; a = P(...pace[i % 4]); b = P(...pace[(i + 1) % 4]); L = hyp(b[0] - a[0], b[1] - a[1]) || 1; }
      const kk = r.paceT / L; Pl.x = a[0] + (b[0] - a[0]) * kk; Pl.z = a[1] + (b[1] - a[1]) * kk; Pl.yaw = dirYaw(b[0] - a[0], b[1] - a[1]); Pl.amp = 0.5; Pl.ph += dt * 4.5;
      text('수감', '수감 중 · ' + (MY + 1) + '호실', r.fmt(yrs).replace('징역 ', '') + ' 경과 / ' + r.fmt(r.years).replace('징역 ', '') + '  ·  시간이 빠르게 흐릅니다', (r.t) / (secs.ride + secs.intake + secs.walk + secs.cell + secs.out));
      if (E && E.apply) { /* 감방 창으로 낮밤이 바뀌는 느낌: 환경 시간을 빠르게 */ E.tod = (E.tod + dt * 3.2) % 24; E.apply(); }
      r.cam = { type: 'cell', k };
      if (r.pt >= secs.cell) { r.ph = 'out'; r.pt = 0; Pl.fadeTo = 1; }
    } else if (r.ph === 'out') {
      Pl.y = FLOOR_Y(); Pl.amp = 0;
      text('출소', '형기를 마쳤습니다', '석방 절차를 진행합니다', 1);
      if (r.pt > secs.out) finish();
    }
  };

  // ---------- 카메라 ----------
  Pr.camera = function (c) {
    const r = run; if (!r || !r.cam) return false;
    const m = r.cam, set = (x, y, z, tx, ty, tz, fov) => { c.x = x; c.y = y; c.z = z; c.tx = tx; c.ty = ty; c.tz = tz; c.fov = Pl.fov = fov || 58; c.focus = [Pl.x, Pl.y, Pl.z]; return true; };
    if (m.type === 'chase') {
      const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw), rx = -fz, rz = fx, gy = C.groundY(m.x, m.z);
      return set(m.x - fx * 9.5 + rx * 2.6, gy + 3.1, m.z - fz * 9.5 + rz * 2.6, m.x + fx * 4, gy + 1.0, m.z + fz * 4, 64);
    }
    if (m.type === 'intake') { const a = P(-5.5, 2.0), t = P(-9.2, -1.2); return set(a[0], S.y + 1.9, a[1], t[0], S.y + 1.2, t[1], 62); }
    if (m.type === 'follow') {
      const fx = Math.sin(Pl.yaw), fz = Math.cos(Pl.yaw);
      return set(Pl.x - fx * 3.4, S.y + 1.9, Pl.z - fz * 3.4, Pl.x + fx * 1.5, S.y + 1.3, Pl.z + fz * 1.5, 62);
    }
    if (m.type === 'cell') {
      const a = P(CX() - 1.4, -9.5), t = P(CX() + 0.4, -12.6), sway = Math.sin(r.t * 0.35) * 0.25;
      return set(a[0] + S.rx * sway, S.y + 2.35, a[1] + S.rz * sway, t[0], S.y + 1.0, t[1], 66);
    }
    return false;
  };

  Pr.draw = function () {
    if (!run) return;
    // 실내 조명 느낌
    if (run.ph === 'intake' || run.ph === 'walk' || run.ph === 'cell') for (const l of lampsL) { const p = P(l[0], l[2]); G.glow(p[0], S.y + l[1], p[1], 5.5, 255, 236, 190, 2); }
  };
})();
