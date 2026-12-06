/* 잠실 포크: combat — 가상 권총, 피격·119 구급·병원 결과, 도보 추격, 특공대 투입, 체포·형량.
   원본 엔진: ai-game-battle/ep08 (wonjangcloud9). 이 파일은 포크에서 새로 쓴 모듈이며 전부 게임 속 가상 설정이다.
   결과 확률·형량은 게임 규칙일 뿐 실제 의료 통계나 법원 판단과 무관하다. */
(function () {
  'use strict';
  const SG = window.SG, G = SG.gfx, C = SG.city, V = SG.veh, T = SG.tex;
  const clamp = SG.clamp, damp = SG.damp, wrapPi = SG.wrapPi, hyp = Math.hypot;
  const $ = id => document.getElementById(id);
  const newRec = () => ({ shots: 0, hits: 0, red: 0, speed: 0, crash: 0, cop: 0, copShot: 0, v: [] });
  const Cb = SG.combat = {
    armed: false, ammo: 12, mag: 12, aimK: 0, reload: 0, cool: 0, lastShot: -9, victims: [], ems: [], cops: [], vans: [], fx: [],
    chaseT: 0, swatOn: false, rec: newRec(), screen: false, wave: 0
  };
  // ---------- 무기 3종: 권총(기본 지급) · 샷건 · 소총 (총기점에서 구매) ----------
  const WP = {
    pistol: { name: '권총', mag: 12, cool: 0.17, pel: 1, sp: 0.035, spA: 0.004, range: 140, auto: false, rl: 1.3, price: 0, box: 12, resMax: 60, resStart: 36, ammoCost: 6000, mesh: 'mGun', sc: 1.8, fwd: 0.55, kick: 1, noise: 45 },
    shotgun: { name: '샷건', mag: 6, cool: 0.85, pel: 8, sp: 0.13, spA: 0.085, range: 34, auto: false, rl: 2.1, price: 120000, box: 6, resMax: 30, resStart: 12, ammoCost: 9000, mesh: 'mShot', sc: 1.35, fwd: 0.5, kick: 2.4, noise: 70 },
    rifle: { name: '소총', mag: 30, cool: 0.095, pel: 1, sp: 0.06, spA: 0.012, range: 170, auto: true, rl: 1.9, price: 300000, box: 30, resMax: 150, resStart: 60, ammoCost: 15000, mesh: 'mRifle', sc: 1.35, fwd: 0.42, kick: 0.7, noise: 70 }
  };
  const WORDER = ['pistol', 'shotgun', 'rifle'];
  Cb.WP = WP; Cb.WORDER = WORDER;
  Cb.W = { pistol: { own: true, ammo: 12, reserve: 36 }, shotgun: { own: false, ammo: 0, reserve: 0 }, rifle: { own: false, ammo: 0, reserve: 0 } };
  Cb.cur = 'pistol'; Cb.drawn = false; Cb.swapT = 0;
  Cb.setWeapon = function (id, quiet) {
    if (!WP[id] || !Cb.W[id].own || id === Cb.cur) return;
    Cb.W[Cb.cur].ammo = Cb.ammo; Cb.W[Cb.cur].reserve = Cb.reserve;
    Cb.cur = id; const w = Cb.W[id]; Cb.mag = WP[id].mag; Cb.ammo = w.ammo; Cb.reserve = w.reserve; Cb.reload = 0; Cb.swapT = SG.app.t + 2.2;
    sfx('reload'); if (!quiet && H) H.tip(WP[id].name + ' · 우클릭 조준 · 좌클릭 발사 · R 장전 · Q 무기 교체', 2.6);
  };
  Cb.cycleWeapon = function () { const own = WORDER.filter(k => Cb.W[k].own); if (own.length < 2) return; Cb.setWeapon(own[(own.indexOf(Cb.cur) + 1) % own.length]); };
  Cb.syncW = function () { Cb.W[Cb.cur].ammo = Cb.ammo; Cb.W[Cb.cur].reserve = Cb.reserve; };
  Cb.giveWeapon = function (id) { const w = Cb.W[id]; if (!w) return; w.own = true; if (!w.ammo && !w.reserve) { w.ammo = WP[id].mag; w.reserve = WP[id].resStart; } Cb.setWeapon(id, true); };
  Cb.saveW = function () { Cb.syncW(); return { cur: Cb.cur, w: Cb.W }; };
  Cb.loadW = function (o) {
    if (!o || !o.w) return;
    for (const k of WORDER) if (o.w[k]) Object.assign(Cb.W[k], { own: !!o.w[k].own, ammo: o.w[k].ammo | 0, reserve: o.w[k].reserve | 0 });
    Cb.W.pistol.own = true; const id = WP[o.cur] && Cb.W[o.cur].own ? o.cur : 'pistol';
    Cb.cur = id; Cb.mag = WP[id].mag; Cb.ammo = Cb.W[id].ammo; Cb.reserve = Cb.W[id].reserve;
  };
  const HOSP = { x: 11480, z: 4343, name: '서울아산병원' };   // 병원 건물은 economy.js 가 근처 도로변에 세운다   // 올림픽로43길 88 (풍납동) — 좌표는 위치 근사
  const VM_SIDE = 1, VM_PITCH = -1;
  const FIRE_AT = 20;                                          // 총을 쓴 수배자를 이 시간(초) 안에 못 잡으면 경찰이 발포
  const SWAT_AT = 60, SWAT_AT2 = 105;                          // 수배 후 경과 초: 특공대 1차/2차 투입
  let Pl, P, Po, H, I, el = {}, nid = 0, copT = 0, medT = 0;

  const sfx = (n, x, z, k) => { if (SG.audio && SG.audio.sfx) SG.audio.sfx(n, x, z, k); };
  const won = v => '₩' + Math.round(v).toLocaleString('ko-KR');

  Cb.init = function () {
    Pl = SG.player; P = SG.people; Po = SG.police; H = SG.hud; I = SG.input;
    for (const id of ['xhair', 'gunhud', 'chasehud', 'medcards', 'arrest', 'arrestList', 'arrestSum']) el[id] = $(id);
    let g = new SG.GB(256);   // 권총 (+z 가 총구, 원점 = 쥐는 손)
    g.lay(0, 0, 0).c(0x3a3f47, 0).box(-0.022, 0.0, -0.07, 0.022, 0.058, 0.2, 63);                   // 슬라이드
    g.c(0x23262c, 0).box(-0.019, -0.026, -0.05, 0.019, 0.0, 0.17, 63);                               // 프레임
    g.c(0x16181c, 0).beam(0, -0.02, -0.03, 0, -0.15, -0.07, 0.027);                                  // 기울어진 손잡이
    g.c(0x0b0c0e, 0).box(-0.009, 0.018, 0.2, 0.009, 0.044, 0.225, 63);                               // 총구
    g.c(0x101113, 0).box(-0.004, 0.058, 0.17, 0.004, 0.07, 0.185, 63).box(-0.008, 0.058, -0.07, 0.008, 0.07, -0.055, 63);
    Cb.mGun = G.mesh('c_gun', g.bake(), { cap: 48 });
    g = new SG.GB(192);
    g.lay(0, 0, 0).c(0x16181c, 0).box(-0.035, -0.06, -0.15, 0.035, 0.06, 0.62, 63).box(-0.03, -0.2, 0.1, 0.03, -0.06, 0.2, 63).box(-0.04, -0.02, -0.3, 0.04, 0.07, -0.15, 63);
    Cb.mRifle = G.mesh('c_rifle', g.bake(), { cap: 24 });
    g = new SG.GB(192);   // 샷건 (+z 가 총구)
    g.lay(0, 0, 0).c(0x2b2d31, 0).box(-0.02, -0.015, -0.05, 0.02, 0.03, 0.62, 63).c(0x1d1f22, 0).box(-0.03, -0.035, 0.22, 0.03, 0.0, 0.42, 63)
      .c(0x3a3f47, 0).box(-0.032, -0.03, -0.08, 0.032, 0.06, 0.2, 63).c(0x5a3b24, 0).box(-0.03, -0.065, -0.34, 0.03, 0.035, -0.05, 63).c(0x0b0c0e, 0).box(-0.012, 0.0, 0.62, 0.012, 0.025, 0.66, 63);
    Cb.mShot = G.mesh('c_shot', g.bake(), { cap: 24 });
    const css = document.createElement('style');
    css.textContent = '#hurt{position:fixed;inset:0;pointer-events:none;z-index:29;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 45%,rgba(190,20,20,.55) 100%);opacity:0;transition:opacity .35s}#hpbar{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);width:240px;height:9px;border-radius:5px;background:rgba(0,0,0,.55);z-index:30;overflow:hidden;pointer-events:none}#hpbar i{display:block;height:100%;background:linear-gradient(90deg,#e5484d,#f0b23c,#7ad07a)}#hitm{position:fixed;left:50%;top:50%;width:30px;height:30px;margin:-15px 0 0 -15px;z-index:31;pointer-events:none;opacity:0;transition:opacity .15s}#hitm:before,#hitm:after{content:"";position:absolute;left:14px;top:2px;width:2px;height:26px;background:#fff;transform:rotate(45deg);box-shadow:0 0 3px #000}#hitm:after{transform:rotate(-45deg)}#hitm.on{opacity:1;transition:none}#arrestBtns{display:grid;grid-template-columns:1fr 1fr;gap:8px}@media(max-width:560px){#arrestBtns{grid-template-columns:1fr}}#arrestBtns button{padding:11px 13px;border:0;border-radius:10px;background:#2b3444;color:#fff;font:600 14px system-ui,sans-serif;cursor:pointer;text-align:left}#arrestBtns button:hover{background:#3b82f6}#arrestBtns button small{display:block;font-weight:400;opacity:.65;font-size:11px;margin-top:2px}#arrestBtns kbd{display:inline-block;min-width:22px;margin-right:9px;padding:1px 6px;border-radius:5px;background:#0d1117;color:#8fb7ff;font:700 13px system-ui;text-align:center}#arrestBtns button[disabled]{opacity:.35;cursor:default}#arrestBtns button[disabled]:hover{background:#2b3444}';
    document.head.appendChild(css);
    document.body.insertAdjacentHTML('beforeend', '<div id="hurt"></div><div id="hpbar" class="hide"><i></i></div><div id="hitm"></div>');
    const rows = [['W A S D', '이동'], ['Shift', '달리기'], ['Space', '점프 / 차량 핸드브레이크'], ['F', '차량 타기 · 내리기'], ['H', '경적'], ['C', '시점 전환'], ['마우스', '시점 (화면 클릭하면 마우스 잠금)'], ['M', '지도'], ['N', '라디오 채널'], ['P · Esc', '일시정지'], ['Q · 1 2 3', '무기 교체 (권총·샷건·소총)'], ['우클릭', '조준'], ['좌클릭', '발사'], ['R', '장전 (차량에서는 도로 복귀)'], ['G', '응급 키트 (체력 +50)'], ['E', 'ATM · 편의점 강도 · 카센터 · 장물 판매'], ['J', '알바 (택배·택시, 차 탄 채로)'], ['Y', '옷 갈아입기 (경찰 눈 피하기)'], ['K', '이 창 열기 · 닫기']];
    document.body.insertAdjacentHTML('beforeend', '<div id="khint" class="hide">K 조작키</div><div id="keyhelp" class="hide"><b>조작키</b><table>' + rows.map(r => '<tr><td><kbd>' + r[0] + '</kbd></td><td>' + r[1] + '</td></tr>').join('') + '</table><small>체포되면 1~4 숫자키로 선택 · K 로 닫기</small></div>');
    const css2 = document.createElement('style');
    css2.textContent = '#khint{position:fixed;left:16px;top:16px;z-index:30;padding:4px 10px;border-radius:999px;background:rgba(10,12,18,.62);color:#cfd8e6;font:600 12px system-ui;pointer-events:none}#keyhelp{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:55;width:min(420px,90vw);padding:18px 22px;border-radius:14px;background:rgba(12,16,24,.94);color:#eee;font:14px system-ui;box-shadow:0 18px 60px #000;pointer-events:none}#keyhelp b{font-size:17px;display:block;margin-bottom:8px}#keyhelp table{width:100%;border-collapse:collapse}#keyhelp td{padding:4px 0}#keyhelp td:first-child{width:38%}#keyhelp kbd{padding:2px 8px;border-radius:5px;background:#252c3a;color:#8fb7ff;font:700 12px system-ui}#keyhelp small{display:block;margin-top:10px;opacity:.55;font-size:11px}';
    document.head.appendChild(css2);
    for (const id of ['hurt', 'hpbar', 'hitm', 'arrestBtns', 'keyhelp', 'khint']) el[id] = $(id);
    g = new SG.GB(256);   // 1인칭 뷰모델 (+z 가 총구)
    g.lay(0, 0, 0).c(0x15171b, 0).box(-0.02, -0.17, -0.1, 0.02, -0.01, 0.0, 63);                   // 손잡이
    g.c(0x4a505b, 0).box(-0.024, -0.02, -0.12, 0.024, 0.04, 0.34, 63);                              // 슬라이드
    g.c(0x3b4048, 0).box(-0.012, 0.04, -0.1, 0.012, 0.055, 0.32, 63);                               // 윗면 리브
    g.c(0x0c0d0f, 0).box(-0.008, 0.02, 0.34, 0.008, 0.034, 0.37, 63);                               // 총구
    g.c(0x111214, 0).box(-0.004, 0.055, 0.28, 0.004, 0.07, 0.3, 63).box(-0.012, 0.055, -0.1, -0.004, 0.07, -0.085, 63).box(0.004, 0.055, -0.1, 0.012, 0.07, -0.085, 63);
    g.c(0x1e2127, 0).box(-0.02, -0.03, 0.0, 0.02, -0.01, 0.12, 63);                                // 트리거 가드
    g.c(0xc9966a, 0).box(-0.03, -0.17, -0.12, 0.03, -0.02, -0.07, 63).box(-0.034, -0.1, -0.1, -0.02, -0.02, 0.1, 63);   // 손
    Cb.mView = G.mesh('c_view', g.bake(), { cap: 4, cast: false });
    Cb.priors = 0; Cb.reserve = 36; Cb.kits = 2; Cb.pick = []; Cb.useT = 0; Cb.hp = 100; Cb.hpT = 0; Cb.kick = 0; Cb.hitT = 0; Cb.hurtT = 0;
  };

  // ---------- 기록 (혐의 계산용) ----------
  Cb.log = function (kind) {
    const r = Cb.rec;
    if (kind === 'red') r.red++; else if (kind === 'speed' || kind === 'cam') r.speed++; else if (kind === 'crash') r.crash++; else if (kind === 'cop') r.cop++;
  };

  // ---------- 사격 ----------
  function rayCap(o, ox, oy, oz, dx, dy, dz, r, h, tmin, tmax) {
    const hx = dx, hz = dz, l2 = hx * hx + hz * hz; if (l2 < 1e-6) return null;
    const px = o.x - ox, pz = o.z - oz, t = (px * hx + pz * hz) / l2; if (t < tmin || t > tmax) return null;
    const cx = ox + dx * t, cz = oz + dz * t, d = hyp(cx - o.x, cz - o.z); if (d > r) return null;
    const y = oy + dy * t, rel = y - o.y; if (rel < -0.05 || rel > h) return null;
    return { t, rel };
  }
  function partOf(rel, h) { const q = rel / h; return q > 0.82 ? 'head' : q > 0.45 ? 'torso' : 'limb'; }
  function addFx(f) { Cb.fx.push(f); }
  function shoot(t) {
    const w = WP[Cb.cur], c = G.cam; let bx = c.tx - c.x, by = c.ty - c.y, bz = c.tz - c.z, bl = hyp(bx, by, bz) || 1; bx /= bl; by /= bl; bz /= bl;
    const sp = Cb.aimK > 0.5 ? w.spA : w.sp, ox = c.x, oy = c.y, oz = c.z, R = w.range, tmin = Math.max(0, hyp(Pl.x - ox, Pl.z - oz) - 0.6);
    const fx = Math.sin(Pl.yaw), fz = Math.cos(Pl.yaw), mx = Pl.x + fx * 0.6, my = Pl.y + 1.24, mz = Pl.z + fz * 0.6;
    let anyHit = false;
    for (let n = 0; n < w.pel; n++) {
      let dx = bx + (Math.random() - 0.5) * sp * 2, dy = by + (Math.random() - 0.5) * sp * 2, dz = bz + (Math.random() - 0.5) * sp * 2, l = hyp(dx, dy, dz); dx /= l; dy /= l; dz /= l;
      const wf = C.rayHit(ox, oy, oz, ox + dx * R, oy + dy * R, oz + dz * R), tw = wf < 1 ? wf * R : R;
      let best = null, bt = tw;
      for (const p of P.list) { const h = 1.72 * p.h, r = rayCap(p, ox, oy, oz, dx, dy, dz, 0.3, h, tmin, bt); if (r && r.t < bt) { bt = r.t; best = { kind: 'ped', o: p, part: partOf(r.rel, h) }; } }
      for (const k of Cb.cops) { if (k.down > 0) continue; const r = rayCap(k, ox, oy, oz, dx, dy, dz, 0.32, 1.75, tmin, bt); if (r && r.t < bt) { bt = r.t; best = { kind: 'cop', o: k, part: partOf(r.rel, 1.75) }; } }
      const hp = [ox + dx * bt, oy + dy * bt, oz + dz * bt];
      addFx({ k: 'tracer', a: [mx, my, mz], b: hp, t: 0.07 }); if (n < 3) addFx({ k: 'spark', a: hp, t: 0.18 });
      if (best) { anyHit = true; if (best.kind === 'ped') hurtPed(best.o, best.part); else hurtCop(best.o, best.part); }
    }
    addFx({ k: 'flash', a: [mx, my, mz], t: 0.06 });
    Cb.ammo--; Cb.cool = w.cool; Cb.lastShot = t; Cb.rec.shots++;
    Pl.camPitch = Math.max(-0.3, Pl.camPitch - 0.05 * w.kick); Pl.camYaw += (Math.random() - 0.5) * 0.012 * w.kick; Pl.shake = Math.min(1, Pl.shake + 0.16 * w.kick); Cb.kick = Math.min(1.6, w.kick > 1 ? 1.4 : 1);
    sfx('shot'); panic(Pl.x, Pl.z, w.noise, 8);   // 총을 쏘는 것만으로는 수배가 오르지 않는다. 사람이 맞아야 수배.
    if (anyHit) { Cb.hitT = 0.15; if (el.hitm) { el.hitm.classList.add('on'); setTimeout(() => el.hitm.classList.remove('on'), 120); } }
  }

  function playerGun(dt, t) {
    const can = !Pl.veh && !Pl.tp && !Pl.frozen && !(H && H.modal());
    Cb.kick = Math.max(0, Cb.kick - dt * 7);
    if (!can) { Cb.armed = false; Cb.drawn = false; Cb.aimK = damp(Cb.aimK, 0, 10, dt); return; }
    Cb.armed = !Cb.screen;                                   // 걸어 다닐 땐 항상 무기를 갖고 있다 (차에 타면 자동으로 넣는다)
    if (I.hit('KeyQ')) Cb.cycleWeapon();
    for (let k = 0; k < 3; k++) if (I.hit('Digit' + (k + 1)) && !Cb.screen) Cb.setWeapon(WORDER[k]);
    const w = WP[Cb.cur], aim = I.down('Mouse2');
    Cb.aimK = damp(Cb.aimK, aim ? 1 : 0, 9, dt);
    Cb.drawn = Cb.aimK > 0.05 || t - Cb.lastShot < 4 || t < Cb.swapT;   // 겨누거나 쏜 직후에만 손에 든 모습
    if (aim) Pl.spd = Math.min(Pl.spd, 2.3);
    if (aim || t - Cb.lastShot < 0.9) Pl.yaw += wrapPi(Pl.camYaw - Pl.yaw) * Math.min(1, dt * 18);
    Cb.cool = Math.max(0, Cb.cool - dt);
    if (Cb.reload > 0) { Cb.reload -= dt; if (Cb.reload <= 0) { const take = Math.min(Cb.mag - Cb.ammo, Cb.reserve); Cb.ammo += take; Cb.reserve -= take; Cb.syncW(); } return; }
    if (I.hit('KeyR') && Cb.ammo < Cb.mag && Cb.reserve > 0) { Cb.reload = w.rl; sfx('reload'); return; }
    if (I.locked && (w.auto ? I.down('Mouse0') : I.hit('Mouse0')) && Cb.cool <= 0) {
      if (Cb.ammo <= 0) { sfx('dry'); Cb.cool = 0.3; if (Cb.reserve > 0) { Cb.reload = w.rl; sfx('reload'); } else if (H) H.tip('탄이 없다 · 총기점에서 탄약을 사거나 경찰이 떨어뜨린 탄창을 주워', 2.5); } else { shoot(t); Cb.syncW(); }
    }
  }

  Cb.camAdjust = function (c) {   // 조준하면 눈높이 1인칭으로 부드럽게 전환 (몸과 총이 따로 놀지 않게 몸은 숨긴다)
    const k = Cb.aimK; if (k < 0.01 || Pl.veh) return;
    const cp = Math.cos(Pl.camPitch), sp = Math.sin(Pl.camPitch), fx = Math.sin(Pl.camYaw) * cp, fy = -sp, fz = Math.cos(Pl.camYaw) * cp, e = k * k * (3 - 2 * k);
    const ex = Pl.x + fx * 0.18, ey = Pl.y + 1.62 + fy * 0.18, ez = Pl.z + fz * 0.18;
    c.x += (ex - c.x) * e; c.y += (ey - c.y) * e; c.z += (ez - c.z) * e;
    c.tx += (ex + fx * 10 - c.tx) * e; c.ty += (ey + fy * 10 - c.ty) * e; c.tz += (ez + fz * 10 - c.tz) * e;
    c.fov = c.fov - 12 * k;
  };

  // ---------- 보행자 소동 ----------
  function panic(x, z, r, dur) {
    const t = SG.app.t;
    for (const p of P.list) if (hyp(p.x - x, p.z - z) < r) { if (!p.panic) p.spd0 = p.spd; p.panic = t + dur + Math.random() * 3; p.fx = x; p.fz = z; }
  }
  function panicTick(t) {
    for (const p of P.list) {
      if (!p.panic) continue;
      if (t > p.panic) { p.panic = 0; p.spd = p.spd0 || 1.2; continue; }
      p.spd = 3.8; p.st = 0; p.t = 20;
      const sgn = p.dir * (p.s <= p.L.per / 2 ? 1 : -1), mvx = p.L.dx * sgn, mvz = p.L.dz * sgn;
      if (mvx * (p.x - p.fx) + mvz * (p.z - p.fz) < 0) p.dir = -p.dir;
    }
  }

  // ---------- 피격 ----------
  function hurtPed(p, part) {
    const i = P.list.indexOf(p); if (i >= 0) { P.list[i] = P.list[P.list.length - 1]; P.list.pop(); }
    const t = SG.app.t;
    const vc = { id: ++nid, x: p.x, y: p.y, z: p.z, yaw: p.yaw, h: p.h, cs: p.cs, cp: p.cp, ch: p.ch, part, fall: 0, dir: Math.random() < 0.5 ? 1 : -1, t0: t, call: t + 2.5 + Math.random() * 2, called: false, ems: null, outcome: null, hide: false };
    Cb.victims.push(vc); Cb.rec.hits++; Cb.rec.v.push(vc);
    if (H) H.bubble(p.x, p.y + 2.0, p.z, '악!', 1.4);
    sfx('thud', p.x, p.z); panic(p.x, p.z, 40, 10);
    Po.report('injure', part === 'limb' ? 55 : 70);
  }
  function drop(k) {
    const t = SG.app.t; Cb.pick.push({ x: k.x + 0.8, z: k.z, y: k.y, type: 'ammo', t });
    if (Math.random() < 0.6) Cb.pick.push({ x: k.x - 0.8, z: k.z + 0.4, y: k.y, type: 'kit', t });
  }
  Cb.hurtPed = hurtPed;
  function hurtCop(k, part) {
    k.hp = (k.hp === undefined ? (k.kind === 'swat' ? 6 : 3) : k.hp) - (part === 'head' ? 3 : part === 'torso' ? 2 : 1);
    sfx('thud', k.x, k.z); k.flinch = 0.35;
    if (k.hp <= 0) { k.down = 8; k.fall = 0; k.hp = k.kind === 'swat' ? 6 : 3; if (k.car) k.car.officerDown = true; Cb.rec.copShot++; Po.report('copshot', 150); drop(k); } else Po.report('gun', 20);
  }

  // ---------- 119 구급 ----------
  const okSeg = s => s.component === C.mainComponent && !s.tunnel && !s.road.bridge;
  function roadSpawn(type, paint, tx, tz, dmin, dmax, amb) {
    const base = C.nearestRoadPoint(tx, tz, okSeg); if (!base) return null;
    for (let tries = 0; tries < 16; tries++) {
      const a = Math.random() * 6.283, d = dmin + Math.random() * (dmax - dmin);
      const rp = C.nearestRoadPoint(tx + Math.sin(a) * d, tz + Math.cos(a) * d, s => okSeg(s) && s.component === base.seg.component); if (!rp) continue;
      const sign = rp.seg.oneWay || (tx - rp.x) * rp.dx + (tz - rp.z) * rp.dz >= 0 ? 1 : -1, ddx = rp.dx * sign, ddz = rp.dz * sign, off = Math.max(0.9, rp.hw * 0.48);
      const x = rp.x - ddz * off, z = rp.z + ddx * off;
      if (hyp(x - tx, z - tz) < dmin * 0.6 || C.pushOut(x, z, 1.3, rp.y + 0.2, rp.y + 1.9) || V.list.some(o => hyp(o.x - x, o.z - z) < 9)) continue;
      const v = V.spawn(type, x, z, Math.atan2(ddx, ddz), { ctrl: 'police', y: rp.y, paint, amb });
      if (!v) continue;
      v.vx = ddx * 10; v.vz = ddz * 10; v.spd = 10; v.siren = true; v.keep = true; return v;
    }
    return null;
  }
  function planWP(u, tx, tz) {
    const v = u.v, pts = C.routePoints(v.x, v.z, tx, tz, v.y, undefined, true); u.wp = [];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], len = hyp(b[0] - a[0], b[1] - a[1]); if (len < 1) continue;
      const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len, rd = C.roadAt((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5), off = rd ? Math.min(3.3, rd.hw * 0.45) : 1.25;
      const x = b[0] - dz * off, z = b[1] + dx * off; if (hyp(x - v.x, z - v.z) > 5) u.wp.push({ x, z });
    }
    u.wp.push({ x: tx, z: tz });
  }
  function driveUnit(u, dt, tx, tz, vmax) {
    const v = u.v, sp = Math.abs(v.spd), fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
    if (u.rev > 0) { u.rev -= dt; v.in.thr = -0.85; v.in.brk = 0; v.in.hand = false; v.in.steer = u.revS; return; }
    u.rpT = (u.rpT || 0) - dt;
    if (u.rpT <= 0 || !u.wp || !u.wp.length) { u.rpT = 1.5 + Math.random() * 0.4; planWP(u, tx, tz); }
    while (u.wp.length > 1 && hyp(u.wp[0].x - v.x, u.wp[0].z - v.z) < 8) u.wp.shift();
    const w = u.wp[0], gx = w.x, gz = w.z, dw = hyp(gx - v.x, gz - v.z); let vt = vmax;
    if (u.wp.length === 1) vt = Math.min(vt, 4 + dw * 0.5);
    else if (dw < 26) { const q = u.wp[1], ang = Math.abs(wrapPi(Math.atan2(q.x - w.x, q.z - w.z) - Math.atan2(gx - v.x, gz - v.z))); if (ang > 0.45) vt = Math.min(vt, 7 + dw * 0.45); }
    for (const o of V.list) {
      if (o === v || Math.abs(o.x - v.x) > 34 || Math.abs(o.z - v.z) > 34 || Math.abs(o.y - v.y) > 3) continue;
      const rx = o.x - v.x, rz = o.z - v.z, al = rx * fx + rz * fz, la = -rx * fz + rz * fx;
      if (al < 1.5 || al > 8 + sp * 0.85 || Math.abs(la) > 1.9 + (o.spec.wid - 1.8) * 0.5) continue;
      const os = Math.max(0, o.spd * Math.cos(wrapPi(o.yaw - v.yaw))); if (os > sp - 1) continue;
      vt = Math.min(vt, os + Math.max(0, al - 6.5) * 0.9);
    }
    if (sp < 1.0 && vt > 3) { u.stuck = (u.stuck || 0) + dt; if (u.stuck > 1.7) { u.stuck = 0; u.rev = 1.25; u.revS = clamp(-wrapPi(Math.atan2(gx - v.x, gz - v.z) - v.yaw) * 2, -1, 1) || 1; u.rpT = 0; u.nrev = (u.nrev || 0) + 1; } }
    else { u.stuck = Math.max(0, (u.stuck || 0) - dt); if (sp > 9) u.nrev = 0; }
    V.driveTo(v, gx, gz, vt);
  }
  function dispatch(vc) {
    vc.called = true;
    for (const e of Cb.ems) if (e.st !== 'leave' && e.st !== 'gone' && hyp(e.tx - vc.x, e.tz - vc.z) < 35) { e.list.push(vc); vc.ems = e; if (H) H.toast('119 · 구급대가 이미 현장으로 가는 중', 'ok'); return; }
    const home = C.nearestRoadPoint(vc.x, vc.z, okSeg);
    if (!home) { resolve(vc, 150); return; }
    const Ec = SG.economy, dr = Ec && Ec.takeUnit && Ec.takeUnit('ems', home.x, home.z);
    let v = null, extra = 0, from = '행인이 119에 신고했습니다 · 구급차 출동', depot = null;
    if (dr) {
      v = dr.v; extra = dr.extra; depot = dr.depot; v.ems = true; v.name = '119 구급차';
      from = depot.name + ' 구급차 출동 · 도착까지 약 ' + (dr.eta < 60 ? Math.round(dr.eta) + '초' : (Math.round(dr.eta / 6) / 10) + '분');
    } else v = roadSpawn('truck', 0xf6f7f9, vc.x, vc.z, 190, 320, true);
    if (!v) { resolve(vc, 150); return; }
    if (H) H.toast(from, 'ok');
    v.ems = true; v.name = '119 구급차';
    const e = { v, list: [vc], st: 'drive', tx: home.x, tz: home.z, t0: SG.app.t, wp: [], medics: [], idx: 0, tt: 0, extra, depot };
    vc.ems = e; Cb.ems.push(e);
  }
  function medic(e, k) {
    const v = e.v, fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), rx = -fz, rz = fx;
    return P.addActor({ x: v.x - fx * (v.spec.len / 2 + 0.6) + rx * (k ? 0.8 : -0.8), z: v.z - fz * (v.spec.len / 2 + 0.6) + rz * (k ? 0.8 : -0.8), y: v.y, cs: P.col(0xe8e8e4), cp: P.col(0x2c3e66), ch: P.col(0x17140f), pose: 0, spd: 3.1, h: 1.0 });
  }
  function emsTick(dt, t) {
    for (let i = Cb.ems.length - 1; i >= 0; i--) {
      const e = Cb.ems[i], v = e.v;
      if (v.dead) { for (const a of e.medics) P.removeActor(a); Cb.ems.splice(i, 1); continue; }
      const vc = e.list[e.idx];
      if (e.st === 'drive') {
        const d = hyp(e.tx - v.x, e.tz - v.z);
        if (d < 11) { e.st = 'treat'; e.tt = 0; v.in.thr = 0; v.in.brk = 1; v.in.hand = true; e.medics = [medic(e, 0), medic(e, 1)]; e.arrive = t; e.eta = t - e.t0; goVictim(e); }
        else {
          driveUnit(e, dt, e.tx, e.tz, Math.min(v.spec.maxSpd, 17));
          if (t - e.t0 > 110 && !e.warped) { e.warped = true; const rp = C.nearestRoadPoint(e.tx + 30, e.tz, okSeg); if (rp) { v.x = rp.x; v.z = rp.z; v.y = rp.y; v.yaw = Math.atan2(rp.dx, rp.dz); v.spd = 6; } }
        }
      } else if (e.st === 'treat') {
        v.in.thr = 0; v.in.brk = 1; v.in.hand = true;
        if (!vc) { e.st = 'leave'; continue; }
        const near = e.medics.every(a => a.tx === undefined);
        if (near) {
          e.tt += dt; for (const a of e.medics) { a.pose = 1; a.yaw = Math.atan2(vc.x - a.x, vc.z - a.z); }
          if (e.tt > 6.5) {
            vc.hide = true; for (const a of e.medics) a.pose = 0; e.idx++;
            if (e.idx < e.list.length) { e.tt = 0; goVictim(e); } else { e.st = 'load'; for (const a of e.medics) P.walkTo(a, v.x - Math.sin(v.yaw) * (v.spec.len / 2 + 0.7), v.z - Math.cos(v.yaw) * (v.spec.len / 2 + 0.7), null, 3.4); }
          }
        }
      } else if (e.st === 'load') {
        if (e.medics.every(a => a.tx === undefined)) {
          for (const a of e.medics) P.removeActor(a); e.medics = []; e.st = 'leave'; e.lt = t; e.leaveT = t;
          for (const x of e.list) { const eta = (e.arrive || t) - e.t0 + (e.extra || 0); if (x.isPlayer) { setTimeout(() => { Cb.downed = null; if (!Cb.screen) Cb.arrest('제압'); }, 2500); continue; } setTimeout(() => resolve(x, eta), 7000); }
          if (H) H.toast('환자 이송 중 · ' + HOSP.name + '으로', 'ok');
        }
      } else if (e.st === 'leave') {
        const dp = e.depot; if (dp && !e.gx) { e.gx = dp.gate.x; e.gz = dp.gate.z; e.rpT = 0; e.home = true; }
        if (e.home && !e.bay && hyp(e.gx - v.x, e.gz - v.z) < 22) { e.bay = true; e.bayT = t; e.wp = []; }
        if (e.bay && !e.enter && dp && hyp(e.gx - v.x, e.gz - v.z) < 7) { e.enter = true; e.bayT = t; e.gx = dp.inside.x; e.gz = dp.inside.z; }
        if (e.bay && (hyp(e.gx - v.x, e.gz - v.z) < 3.2 || t - e.bayT > 22)) { V.remove(v); for (const a of e.medics) P.removeActor(a); if (SG.economy) SG.economy.returnUnit(dp); Cb.ems.splice(i, 1); continue; }
        if (!e.home && (!e.gx || hyp(e.gx - v.x, e.gz - v.z) < 25)) { const a = Math.random() * 6.283, rp = C.nearestRoadPoint(v.x + Math.sin(a) * 280, v.z + Math.cos(a) * 280, okSeg); e.gx = rp ? rp.x : v.x + 200; e.gz = rp ? rp.z : v.z; e.rpT = 0; }
        if (e.bay) V.driveTo(v, e.gx, e.gz, 5); else driveUnit(e, dt, e.gx, e.gz, 17);
        const d = hyp(v.x - Pl.x, v.z - Pl.z);
        if ((!e.home && t - e.leaveT > 40) || (t - e.leaveT > 6 && d > 120 && !G.sphereVisible(v.x, 1, v.z, 6)) || d > 360 || t - e.leaveT > 150) { V.remove(v); if (dp && SG.economy) SG.economy.returnUnit(dp); Cb.ems.splice(i, 1); }
      }
    }
  }
  function goVictim(e) {
    const vc = e.list[e.idx]; if (!vc) return;
    e.medics.forEach((a, k) => P.walkTo(a, vc.x + (k ? 0.7 : -0.7), vc.z + 0.5, null, 3.4));
  }

  // 결과 확률: 부위(머리/몸통/팔다리), 구급차 도착 시간, 병원까지 거리로 정한 게임용 수치
  const BASE = { head: { d: 0.45, s: 0.45 }, torso: { d: 0.22, s: 0.55 }, limb: { d: 0.02, s: 0.35 } };
  const PARTK = { head: '머리', torso: '몸통', limb: '팔다리' };
  function resolve(vc, eta) {
    if (vc.outcome) return;
    const B = BASE[vc.part], km = hyp(vc.x - HOSP.x, vc.z - HOSP.z) * 1.3 / 1000;
    const pd = clamp(B.d + clamp((eta - 60) / 60, 0, 2.5) * 0.05 + km * 0.015, 0, 0.92), ps = (1 - pd) * B.s, pl = 1 - pd - ps, r = Math.random();
    vc.outcome = r < pd ? 'death' : r < pd + ps ? 'severe' : 'light'; vc.probs = { light: pl, severe: ps, death: pd }; vc.eta = eta; vc.km = km;
    card(vc);
    if (vc.outcome === 'severe') Po.report('severe', 40); else if (vc.outcome === 'death') Po.report('kill', 140);
  }
  Cb._resolve = resolve;
  const OUT = { light: ['경상', '응급처치 후 귀가'], severe: ['중상', '수술 후 입원 치료'], death: ['사망', '병원에서 사망 판정'] };
  function card(vc) {
    if (!el.medcards) return;
    const pct = x => Math.round(x * 100), d = document.createElement('div'); d.className = 'mc ' + vc.outcome;
    d.innerHTML = '<b>119 이송 결과</b><span>부위 ' + PARTK[vc.part] + ' · 구급차 도착 ' + Math.round(vc.eta) + '초 · ' + HOSP.name + ' ' + vc.km.toFixed(1) + 'km</span>' +
      '<div class="bar"><i class="l" style="width:' + pct(vc.probs.light) + '%"></i><i class="s" style="width:' + pct(vc.probs.severe) + '%"></i><i class="d" style="width:' + pct(vc.probs.death) + '%"></i></div>' +
      '<span class="pr">경상 ' + pct(vc.probs.light) + '% · 중상 ' + pct(vc.probs.severe) + '% · 사망 ' + pct(vc.probs.death) + '%</span>' +
      '<strong>결과: ' + OUT[vc.outcome][0] + ' — ' + OUT[vc.outcome][1] + '</strong><em>게임용 확률 · 실제 의료 통계 아님</em>';
    el.medcards.appendChild(d); setTimeout(() => d.classList.add('out'), 13000); setTimeout(() => d.remove(), 14000);
    sfx(vc.outcome === 'death' ? 'wanted' : 'alert');
  }

  // ---------- 경찰: 도보 추격 · 특공대 ----------
  function footSpawn(kind) {
    let x, z, y;
    const car = Po.cars.find(c => hyp(c.x - Pl.x, c.z - Pl.z) < 95 && hyp(c.x - Pl.x, c.z - Pl.z) > 14);
    if (car) { x = car.x + Math.cos(car.yaw) * 2.2; z = car.z - Math.sin(car.yaw) * 2.2; y = car.y; }
    else {
      const a = Math.random() * 6.283, d = 55 + Math.random() * 45, rp = C.nearestRoadPoint(Pl.x + Math.sin(a) * d, Pl.z + Math.cos(a) * d, okSeg); if (!rp) return null;
      x = rp.x; z = rp.z; y = rp.y; if (hyp(x - Pl.x, z - Pl.z) < 30) return null;
    }
    const k = mkCop(kind, x, z, y); if (k && car) k.car = car; return k;
  }
  function mkCop(kind, x, z, y) {
    const sw = kind === 'swat', k = { kind, x, z, y: y !== undefined ? y : C.groundY(x, z), yaw: 0, ph: Math.random() * 6, amp: 1, spd: sw ? 5.7 : 5.0, down: 0, fall: 0, hold: 0, stuck: 0, mvT: 0, mx: x, mz: z, side: 0, sideT: 0, yelled: false,
      cs: P.col(sw ? 0x1e2329 : 0x2a4a9a), cp: P.col(sw ? 0x1e2329 : 0x1b2238), ch: P.col(0x17140f), helm: P.col(sw ? 0x14171b : 0x1b2238) };
    Cb.cops.push(k); return k;
  }
  const allow = new Set();
  function pickShooters(t) {   // 동시에 쏠 수 있는 경찰은 가장 가까운 2명뿐, 나머지는 접근
    allow.clear();
    const danger = (Cb.rec.shots > 0) && !Cb.screen && Po.level >= 3; if (!danger) return;
    const L = [];
    for (const k of Cb.cops) {
      if (k.leave || k.down > 0 || !(k.kind === 'swat' || Cb.chaseT >= FIRE_AT)) continue;
      const d = hyp(Pl.x - k.x, Pl.z - k.z); if (d > 42 || d < 3.5) continue;
      if (C.rayHit(k.x, k.y + 1.5, k.z, Pl.x, Pl.y + 1.4, Pl.z) < 1) continue;
      L.push([d, k]);
    }
    L.sort((a, b) => a[0] - b[0]); for (let i = 0; i < Math.min(2, L.length); i++) allow.add(L[i][1]);
  }
  function copTick(dt, t) {
    pickShooters(t);
    for (let i = Cb.cops.length - 1; i >= 0; i--) {
      const k = Cb.cops[i];
      if (k.leave) { k.leave -= dt; const a = Math.atan2(k.x - Pl.x, k.z - Pl.z); k.x += Math.sin(a) * 2.4 * dt; k.z += Math.cos(a) * 2.4 * dt; k.yaw = a; k.ph += dt * 8; k.y = C.groundY(k.x, k.z, k.y + 0.6); if (k.leave <= 0) Cb.cops.splice(i, 1); continue; }
      if (k.down > 0) { k.down -= dt; k.fall = Math.min(1, k.fall + dt * 2.5); if (k.down <= 0) k.fall = 0; continue; }
      const dx = Pl.x - k.x, dz = Pl.z - k.z, d = hyp(dx, dz) || 1;
      if (d > 140) { // 너무 멀면 가까운 길에서 다시 합류
        const a = Math.random() * 6.283, rp = C.nearestRoadPoint(Pl.x + Math.sin(a) * 70, Pl.z + Math.cos(a) * 70, okSeg); if (rp && hyp(rp.x - Pl.x, rp.z - Pl.z) > 35) { k.x = rp.x; k.z = rp.z; k.y = rp.y; } continue;
      }
      let hx = dx / d, hz = dz / d;
      if (k.sideT > t) { const c = Math.cos(k.side * 1.4), s = Math.sin(k.side * 1.4); const rx = hx * c - hz * s, rz = hx * s + hz * c; hx = rx; hz = rz; }
      const t2 = SG.app.t, danger = (Cb.rec.shots > 0) && !Cb.screen, fireOn = danger && (k.kind === 'swat' || Cb.chaseT >= FIRE_AT);
      let shooting = false;
      if (allow.has(k)) shooting = true;
      k.laser = shooting && k.kind === 'swat' && !!k.warnT && t2 > k.warnT;
      if (k.flinch > 0) k.flinch -= dt;
      const run = k.flinch > 0 ? 0 : shooting ? k.spd * 0.28 : d > (Pl.veh ? 4 : 1.1) ? k.spd : 0;
      if (shooting) {
        if (!k.warnT) { k.warnT = t2 + (k.kind === 'swat' ? 1.0 : 2.4); if (H) H.bubble(k.x, k.y + 2.1, k.z, k.kind === 'swat' ? '총 버려! 쏜다!' : '총 내려놔! 발포한다!', 2.4); }
        else if (t2 > k.warnT) { k.fireT = (k.fireT || 0) - dt; if (k.fireT <= 0) { k.fireT = k.kind === 'swat' ? 1.3 + Math.random() * 0.5 : 1.5 + Math.random() * 0.7; copFire(k, d, t2); } }
      }
      let nx = k.x + hx * run * dt, nz = k.z + hz * run * dt;
      if (C.pushOut(nx, nz, 0.3, k.y + 0.4, k.y + 1.7)) { nx += C.push[0]; nz += C.push[1]; }
      const gy = C.groundY(nx, nz, k.y + 0.7);
      if (gy - k.y > 0.8 || C.isWater(nx, nz)) { nx = k.x; nz = k.z; }
      k.x = nx; k.z = nz; k.y = damp(k.y, gy, 15, dt); k.yaw += wrapPi(Math.atan2(hx, hz) - k.yaw) * Math.min(1, dt * 10); k.ph += run * dt * 3.9; k.amp = run > 0 ? 1 : 0;
      k.mvT += dt; if (k.mvT > 1.0) { if (hyp(k.x - k.mx, k.z - k.mz) < 0.35 * run && run > 0) { k.side = Math.random() < 0.5 ? 1 : -1; k.sideT = t + 1.4; k.stuck++; if (k.stuck > 5) { k.stuck = 0; const a = Math.random() * 6.283, rp = C.nearestRoadPoint(Pl.x + Math.sin(a) * 45, Pl.z + Math.cos(a) * 45, okSeg); if (rp) { k.x = rp.x; k.z = rp.z; k.y = rp.y; } } } k.mvT = 0; k.mx = k.x; k.mz = k.z; }
      k.aim = d < 18 || shooting;
      if (!k.yelled && d < 16) { k.yelled = true; if (H) H.bubble(k.x, k.y + 2.1, k.z, k.kind === 'swat' ? '움직이지 마! 손 들어!' : '멈춰! 경찰이다!', 2.2); }
      if (d < 1.3 && !Pl.veh) { k.hold += dt; if (k.hold > 0.45) { Cb.arrest('도보 검거'); return; } } else k.hold = Math.max(0, k.hold - dt);
    }
  }
  function hurtPlayer(dmg, t) {
    if (Cb.downed) return;
    Cb.hp = Math.max(0, Cb.hp - dmg); Cb.hpT = t; Cb.hurtT = 0.55; Pl.shake = Math.min(1, Pl.shake + 0.35); sfx('thud');
    if (Cb.hp <= 0 && !Cb.screen) {
      const hs = SG.economy && SG.economy.hospital;
      if (!hs) { Cb.arrest('제압'); return; }
      // 총상으로 쓰러짐 → 119 구급차가 병원에서 출동해 응급처치한 뒤 제압·송치
      const vc = { isPlayer: true, id: ++nid, x: Pl.x, y: Pl.y, z: Pl.z, yaw: Pl.yaw, part: 'torso', called: true, hide: false, outcome: 'x' };
      Cb.downed = vc; Pl.frozen = true; Pl.spd = 0; Cb.armed = false;
      if (H) { H.banner('쓰러졌다', '총상 · 119 구급차를 기다리는 중', 3.2, '#ff6b7a'); }
      dispatch(vc);
      if (!vc.ems) { Cb.downed = null; Cb.arrest('제압'); }
    }
  }
  Cb._hurtPlayer = hurtPlayer;
  function copFire(k, d, t) {
    const sw = k.kind === 'swat', fx = Math.sin(k.yaw), fz = Math.cos(k.yaw), mx = k.x + fx * 0.7, my = k.y + 1.25, mz = k.z + fz * 0.7;
    const p = clamp((sw ? 0.62 : 0.5) - d * 0.009 - (Pl.spd > 4.5 ? 0.2 : 0) - (Cb.aimK > 0.5 ? 0.05 : 0) - (Pl.veh ? 0.1 : 0), 0.08, 0.7), hit = Math.random() < p;
    const bx = hit ? Pl.x : Pl.x + (Math.random() - 0.5) * 3.4, bz = hit ? Pl.z : Pl.z + (Math.random() - 0.5) * 3.4, by = Pl.y + (hit ? 1.1 : 0.2 + Math.random() * 1.2);
    addFx({ k: 'tracer', a: [mx, my, mz], b: [bx, by, bz], t: 0.07 }); addFx({ k: 'flash', a: [mx, my, mz], t: 0.06 }); if (!hit) addFx({ k: 'spark', a: [bx, by, bz], t: 0.18 });
    sfx('shot', k.x, k.z, 0.9); panic(k.x, k.z, 40, 6);
    if (hit) hurtPlayer((sw ? 14 : 9) * (Pl.veh ? 0.5 : 1), t);
  }
  function swatVan() {
    const Ec = SG.economy, dr = Ec && Ec.takeUnit && Ec.takeUnit('swat', Pl.x, Pl.z);
    const v = dr ? dr.v : roadSpawn('suv', 0x181b20, Pl.x, Pl.z, 140, 220); if (!v) return false;
    v.name = '특공대 차량'; v.swat = true; v.siren = true; v.keep = true; v.sleep = false; v.ctrl = 'police';
    Cb.vans.push({ v, st: 'drive', wp: [], t0: SG.app.t, deployed: false, depot: dr ? dr.depot : null, tmax: 28 + (dr ? Math.min(90, dr.eta || 0) : 0) }); return true;
  }
  function vanTick(dt, t) {
    for (let i = Cb.vans.length - 1; i >= 0; i--) {
      const u = Cb.vans[i], v = u.v;
      if (v.dead) { Cb.vans.splice(i, 1); continue; }
      const d = hyp(v.x - Pl.x, v.z - Pl.z);
      if (u.st === 'drive') {
        if (!u.deployed && !Pl.veh && (d < 45 || t - u.t0 > (u.tmax || 28))) {
          u.deployed = true; for (let k = 0; k < 4; k++) mkCop('swat', v.x + Math.cos(v.yaw) * (k % 2 ? 2.4 : -2.4) + Math.sin(v.yaw) * (k > 1 ? -2.5 : -1.5), v.z - Math.sin(v.yaw) * (k % 2 ? 2.4 : -2.4) + Math.cos(v.yaw) * (k > 1 ? -2.5 : -1.5), v.y);
          if (H) H.banner('특공대 하차', '무장 대원이 포위합니다', 2.4, '#ff8a5a'); sfx('alert');
        }
        if (u.deployed && !Pl.veh) { v.in.thr = 0; v.in.brk = 1; v.in.hand = true; }
        else driveUnit(u, dt, Pl.x, Pl.z, Math.min(v.spec.maxSpd, 24));
        if (Pl.veh && d < 20 && Math.abs(Pl.veh.spd) < 3 && Po.level > 0) { /* 정차한 차량 포위 */ }
      } else {
        v.siren = false;
        if (u.depot && !u.gx) { u.gx = u.depot.gate.x; u.gz = u.depot.gate.z; u.rpT = 0; u.home = true; }
        if (u.home && !u.enter && hyp(u.gx - v.x, u.gz - v.z) < 7) { u.enter = true; u.et = t; u.gx = u.depot.inside.x; u.gz = u.depot.inside.z; }
        if (u.enter && (hyp(u.gx - v.x, u.gz - v.z) < 3.2 || t - u.et > 9)) { V.remove(v); if (SG.economy) SG.economy.returnUnit(u.depot); Cb.vans.splice(i, 1); continue; }
        if (!u.home && (!u.gx || hyp(u.gx - v.x, u.gz - v.z) < 25)) { const a = Math.random() * 6.283, rp = C.nearestRoadPoint(v.x + Math.sin(a) * 260, v.z + Math.cos(a) * 260, okSeg); u.gx = rp ? rp.x : v.x + 200; u.gz = rp ? rp.z : v.z; u.rpT = 0; }
        if (u.enter) V.driveTo(v, u.gx, u.gz, 5); else driveUnit(u, dt, u.gx, u.gz, 16);
        u.lt = (u.lt || 0) + dt; if ((!u.home && u.lt > 40) || (u.lt > 5 && d > 110 && !G.sphereVisible(v.x, 1, v.z, 6)) || u.lt > 150) { V.remove(v); if (u.depot && SG.economy) SG.economy.returnUnit(u.depot); Cb.vans.splice(i, 1); }
      }
    }
  }
  function policeTick(dt, t) {
    const lvl = Po.level;
    if (lvl > 0 && !Po.off) {
      Cb.chaseT += dt;
      // 도보 추격 경찰
      const foot = !Pl.veh && !Pl.tp; copT -= dt;
      const want = foot ? clamp(1 + lvl, 2, 6) : 0, have = Cb.cops.filter(k => k.kind === 'cop' && !k.leave).length;
      if (foot && have < want && copT <= 0) { copT = 2.4; footSpawn('cop'); }
      // 경찰특공대: 수배 후 일정 시간이 지나도 못 잡으면 투입
      if (!Cb.swatOn && Cb.chaseT >= SWAT_AT && lvl >= 4) {
        Cb.swatOn = true; Cb.wave = 1; swatVan(); Po.report('swat', 170);
        if (H) H.banner('경찰특공대 출동!', '추격 ' + SWAT_AT + '초 경과 · 무장 병력이 투입됩니다', 3.6, '#ff5a4a'); sfx('wanted');
      } else if (Cb.swatOn && Cb.wave === 1 && Cb.chaseT >= SWAT_AT2) { Cb.wave = 2; swatVan(); if (H) H.banner('특공대 증원', '2차 병력이 합류합니다', 2.6, '#ff5a4a'); sfx('alert'); }
      // 경찰관이 보고 있으면 따돌림 시간이 흐르지 않는다
      if (!Po.busting) for (const k of Cb.cops) { if (k.leave || k.down > 0) continue; const d = hyp(k.x - Pl.x, k.z - Pl.z); if (d < 55 && (d < 16 || C.rayHit(k.x, k.y + 1.5, k.z, Pl.x, Pl.y + 1.5, Pl.z) >= 1)) { Po.seen = true; Po.evade = 0; Po.lastX = Pl.x; Po.lastZ = Pl.z; break; } }
    } else {
      Cb.chaseT = 0;
      if (Cb.swatOn || Cb.cops.length || Cb.vans.length) {
        Cb.swatOn = false; Cb.wave = 0;
        for (const k of Cb.cops) if (!k.leave) k.leave = 6;
        for (const u of Cb.vans) u.st = 'leave';
      }
    }
    copTick(dt, t); vanTick(dt, t);
  }

  // ---------- 체포 · 혐의 · 형량 (게임 속 가상 판결) ----------
  Cb.onBust = function () {
    const r = Cb.rec; if (!(r.shots || r.v.length || r.copShot)) return false;   // 교통 위반만이면 기존 범칙금 처리
    Cb.arrest('단속'); return true;
  };
  function charges() {
    const r = Cb.rec, L = []; let years = 0, fine = 0;
    for (const vc of r.v) if (!vc.outcome) resolve(vc, 120);
    const cnt = { death: 0, att: 0, sev: 0, hurt: 0 };
    for (const vc of r.v) { if (vc.outcome === 'death') cnt.death++; else if (vc.part !== 'limb') cnt.att++; else if (vc.outcome === 'severe') cnt.sev++; else cnt.hurt++; }
    const add = (n, law, y, f, c) => { if (c > 0) { L.push([n + (c > 1 ? ' ×' + c : ''), law, y * c, f * c]); years += y * c; fine += f * c; } };
    add('살인', '형법 제250조', 20, 0, cnt.death); add('살인미수', '형법 제254조', 8, 0, cnt.att); add('중상해', '형법 제258조', 4, 0, cnt.sev); add('상해', '형법 제257조', 1, 0, cnt.hurt);
    if (r.copShot) add('공무집행방해·경찰관 상해', '형법 제136조', 2, 0, r.copShot);
    if (r.shots) add('총기 불법 발사 (가상 총포법)', '게임 속 가상 법령', 0.5, 0, 1);
    add('신호 위반', '도로교통법 제5조', 0, 70000, r.red); add('과속', '도로교통법 제17조', 0, 60000, r.speed > 0 ? 1 : 0); add('교통사고 야기', '도로교통법 제54조', 0, 300000, r.crash > 0 ? 1 : 0);
    if (r.cop) add('공무집행방해 (순찰차 충격)', '형법 제136조', 1, 0, 1);
    if (!L.length) { L.push(['도주·소란 (경범죄)', '경범죄 처벌법', 0, 50000]); fine += 50000; }
    const rk = SG.economy ? SG.economy.rankIdx() : 0; if (rk > 0 && years > 0) { years *= 1 + 0.15 * rk; L.push(['범죄 프로필 가중 · ' + SG.economy.rank(), '게임 속 가상 양형 기준', 0, 0]); }
    return { L, years: Math.min(30, years), fine, death: cnt.death };
  }
  const fmtYears = y => { if (y <= 0) return '징역 없음'; const yr = Math.floor(y), mo = Math.round((y - yr) * 12); return '징역 ' + (yr ? yr + '년' : '') + (mo ? (yr ? ' ' : '') + mo + '개월' : ''); };
  Cb.arrest = function (src) {
    if (Cb.screen || !Pl) return; Cb.screen = true;
    { const v = Pl.veh; Cb.pre = { x: v ? v.x : Pl.x, z: v ? v.z : Pl.z, yaw: v ? v.yaw : Pl.yaw, v: v || null, keep: v ? !!v.keep : false, drove: !!v }; if (v) v.keep = true; }   // 체포 직전 위치·차량 기억
    const res = charges(); Cb.last = res; Cb.A = { years: res.years, fine: res.fine, appealed: false, escTried: false, busy: false, wounded: Cb.hp <= 0, note: '' };
    Po.suspend(true); Pl.frozen = true; Pl.spd = 0; Cb.armed = false;
    for (const k of Cb.cops) k.leave = 4;
    SG.app.autoPause = false; try { if (document.exitPointerLock && I.locked) document.exitPointerLock(); } catch (e) { }
    el.hpbar.classList.add('hide'); el.hurt.style.opacity = 0; el.xhair.classList.add('hide'); el.gunhud.classList.add('hide'); el.chasehud.classList.add('hide');
    renderArrest(); el.arrest.classList.remove('hide'); sfx('bust'); Cb.arrestSrc = src;
  };
  function renderArrest() {
    const A = Cb.A, res = Cb.last, M = SG.missions; let html = '';
    for (const [n, law, y, f] of res.L) html += '<li><b>' + n + '</b><span>' + law + '</span><em>' + (y > 0 ? fmtYears(y) : '') + (y > 0 && f > 0 ? ' · ' : '') + (f > 0 ? '범칙금 ' + won(f) : '') + '</em></li>';
    el.arrestList.innerHTML = html;
    el.arrestSum.innerHTML = (A.wounded ? '<small style="opacity:.8;margin:0 0 8px">총상으로 쓰러져 제압되었습니다 · 병원 치료 후 송치</small>' : '') + '<b>선고</b> ' + fmtYears(A.years) + (A.fine ? ' · 벌금·범칙금 ' + won(A.fine) : '') + (Cb.priors ? ' <small style="display:inline">· 전과 ' + Cb.priors + '범</small>' : '') + (A.note ? '<small style="opacity:.9;color:#ffb36b">' + A.note + '</small>' : '') + '<small>' + (A.years >= 30 ? '병합 가중 상한 30년 · ' : '') + '게임 속 가상 판결이며 실제 법과 형량은 다를 수 있음</small>';
    const money = M ? (SG.economy ? SG.economy.total() : M.money) : 0, bail = Math.floor(money * 0.8 / 100) * 100, bt = [];
    const KEYN = { serve: 1, bail: 2, appeal: 3, escape: 4 };
    const btn = (id, t1, t2, dis) => '<button data-a="' + id + '"' + (dis ? ' disabled' : '') + '><kbd>' + KEYN[id] + '</kbd>' + t1 + '<small>' + t2 + '</small></button>';
    bt.push(btn('serve', A.years > 0 ? '수감 · ' + fmtYears(A.years) : '훈방 · 벌금 납부 후 석방', A.years > 0 ? '교도소에서 형 집행 · 모범수는 가석방으로 감형될 수 있음 (Enter 또는 1)' : '전과 기록이 남음 (Enter 또는 1)'));
    if (A.years > 0) bt.push(btn('bail', '보석 신청 · ' + won(bail), res.death || A.years > 8 || (SG.economy && SG.economy.irr) ? (SG.economy && SG.economy.irr ? '구제불능 등급은 보석이 허가되지 않음' : '중대 범죄는 보석이 허가되지 않음') : '보증금을 내고 재판 전 즉시 석방 · 전과 기록', res.death || A.years > 8 || bail <= 0 || (SG.economy && SG.economy.irr)));
    if (A.years > 0) bt.push(btn('appeal', '항소', A.appealed ? '이미 항소함' : '감형 40% · 기각 40% · 가중 20%', A.appealed));
    if (A.years >= 3) bt.push(btn('escape', '탈옥 시도', A.escTried ? '이미 시도함' : '성공 25% · 실패하면 형량 +2년 · 성공해도 수배 상태로 시작', A.escTried));
    el.arrestBtns.innerHTML = bt.join('');
    for (const b of el.arrestBtns.querySelectorAll('button')) b.onclick = () => arrestAct(b.dataset.a);
  }
  function arrestAct(a) {
    const A = Cb.A; if (!A || A.busy) return;
    if (a === 'appeal') { A.appealed = true; const r = Math.random(); if (r < 0.4) { A.years = Math.round(A.years * 0.7 * 12) / 12; A.note = '항소 인용 — 형량이 줄었습니다'; } else if (r < 0.8) A.note = '항소 기각 — 원심 유지'; else { A.years = Math.min(30, Math.round(A.years * 1.25 * 12) / 12); A.note = '항소 기각 + 형량 가중'; } renderArrest(); return; }
    if (a === 'escape') { A.escTried = true; if (Math.random() < 0.25) { release('escape'); } else { A.years = Math.min(30, A.years + 2); A.note = '탈옥 실패! 형량 +2년'; renderArrest(); } return; }
    if (a === 'bail') { release('bail'); return; }
    if (a === 'serve') serve();
  }
  function serve() {
    const A = Cb.A; A.busy = true; el.arrestBtns.innerHTML = ''; const total = A.years, t0 = performance.now(), dur = total > 0 ? 3600 : 600;
    if (total > 0 && SG.prison && SG.prison.ready && SG.prison.begin({ years: total, fmt: fmtYears }, () => release('served'))) { el.arrest.classList.add('hide'); return; }   // 교도소 연출(호송→입소→감방→출소)
    const tick = setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / dur);
      el.arrestSum.innerHTML = '<b>' + (total > 0 ? '수감 중…' : '석방 절차…') + '</b> ' + (total > 0 ? fmtYears(total * k).replace('징역 ', '') + ' 경과' : '') + '<small>교도소 · 시간이 빠르게 흐릅니다</small>';
      if (k >= 1) { clearInterval(tick); release('served'); }
    }, 70);
  }
  function release(mode) {
    if (!Cb.screen) return;
    Cb.downed = null;
    const A = Cb.A || { years: 0 }, res = Cb.last || { fine: 0 }, M = SG.missions; let yrs = A.years, note = '';
    if (mode === 'served' && yrs >= 1 && Math.random() < 0.4) { const cut = yrs / 3; yrs -= cut; note = '모범수 가석방 · ' + fmtYears(cut).replace('징역 ', '') + ' 감형'; }
    el.arrest.classList.add('hide'); Cb.screen = false; SG.app.autoPause = undefined; Cb.A = null;
    for (const vc of Cb.rec.v) vc.hide = true;
    Cb.victims.length = 0; Cb.rec = newRec(); Cb.cops.length = 0; Cb.hp = 100; Cb.kits = 2; Cb.pick.length = 0;
    for (const k of WORDER) { const q = Cb.W[k]; if (!q.own) continue; q.ammo = WP[k].mag; q.reserve = Math.max(q.reserve, WP[k].resStart); }
    { const q = Cb.W[Cb.cur]; Cb.mag = WP[Cb.cur].mag; Cb.ammo = q.ammo; Cb.reserve = q.reserve; }
    for (const u of Cb.vans) u.st = 'leave';
    Po.suspend(false); Po.stats.busted++;
    if (M) {
      const Ec = SG.economy, tot = Ec ? Ec.total() : M.money, seized = Ec ? Ec.seize() : 0;
      const fine = mode === 'bail' ? Math.floor(tot * 0.8 / 100) * 100 : Math.min(A.fine || 0, Math.floor(tot * 0.6 / 100) * 100);
      if (fine > 0) { if (Ec) Ec.charge(fine); else M.pay(-fine, mode === 'bail' ? '보석금' : '벌금'); }
      if (seized > 0 && H) setTimeout(() => H.toast('소지 현금 ' + won(seized) + ' 압수 (은행 잔액은 안전)', 'bad'), 1200);
    }
    Cb.priors += mode === 'escape' ? 2 : 1;
    if (Pl.veh) Pl.exit(true);
    const pre = Cb.pre; Cb.pre = null;
    const s = pre ? { x: pre.x, z: pre.z, yaw: pre.yaw } : ((SG.economy && SG.economy.spawnPoint()) || SG.world.starter || { x: Pl.x, z: Pl.z, yaw: 0 });
    if (pre && pre.v) pre.v.keep = pre.keep;
    Pl.frozen = false;
    const msg = mode === 'escape' ? ['탈옥 성공!', '수배 상태로 풀려났습니다 · 전과 ' + Cb.priors + '범'] : mode === 'bail' ? ['보석으로 석방', '재판은 계속됩니다 · 전과 ' + Cb.priors + '범'] : [yrs > 0 ? '석방되었습니다' : '훈방', (yrs > 0 ? '게임 속 ' + fmtYears(yrs).replace('징역 ', '') + ' 복역' : '벌금 납부') + (note ? ' · ' + note : '') + ' · 전과 ' + Cb.priors + '범'];
    const ride = !!(pre && pre.drove && pre.v && !pre.v.dead && SG.veh.list.includes(pre.v));   // 타고 있던 차가 남아 있으면 그대로 타고 돌아간다
    if (ride) Pl.enter(pre.v);
    Pl.teleport(s.x, s.z, s.yaw || 0, () => { if (H) H.banner(msg[0], msg[1], 4, mode === 'escape' ? '#ff8a5a' : '#8fb7ff'); if (mode === 'escape') Po.report('gun', 70); }, ride);
  }
  Cb.keyArrest = function () {
    if (!Cb.screen || !Cb.A || Cb.A.busy) return;
    const map = { Digit1: 'serve', Numpad1: 'serve', Enter: 'serve', NumpadEnter: 'serve', Digit2: 'bail', Numpad2: 'bail', Digit3: 'appeal', Numpad3: 'appeal', Digit4: 'escape', Numpad4: 'escape' };
    for (const k in map) if (I.hit(k)) { const b = el.arrestBtns.querySelector('button[data-a=' + map[k] + ']'); if (b && !b.disabled) { arrestAct(map[k]); return; } }
  };

  // ---------- 매 프레임 ----------
  Cb.update = function (dt, last) {
    if (!last) { Cb.acc = (Cb.acc || 0) + dt; return; } dt += Cb.acc || 0; Cb.acc = 0;
    if (SG.app.state !== 'play' || !Pl) return;
    const t = SG.app.t;
    el.khint.classList.remove('hide');
    if (I.hit('KeyK') && !(H && H.modal())) el.keyhelp.classList.toggle('hide');
    if (Cb.screen) { Cb.keyArrest(); return; }
    if (Cb.hp < 100 && t - Cb.hpT > 6) Cb.hp = Math.min(100, Cb.hp + 8 * dt);
    if (I.hit('KeyG') && Cb.kits > 0 && Cb.hp < 100 && !Pl.veh && !(H && H.modal())) { Cb.kits--; Cb.hp = Math.min(100, Cb.hp + 50); sfx('reload'); if (H) H.toast('응급 키트 사용 · 체력 +50', 'ok'); }
    for (let i = Cb.pick.length - 1; i >= 0; i--) {
      const o = Cb.pick[i];
      if (t - o.t > 60) { Cb.pick.splice(i, 1); continue; }
      if (hyp(o.x - Pl.x, o.z - Pl.z) < 1.6 && Math.abs(o.y - Pl.y) < 2.5) {
        if (o.type === 'ammo') { const w = WP[Cb.cur]; Cb.reserve = Math.min(w.resMax, Cb.reserve + w.box); Cb.syncW(); if (H) H.toast(w.name + ' 탄약 +' + w.box, 'ok'); } else { Cb.kits = Math.min(4, Cb.kits + 1); if (H) H.toast('응급 키트 +1', 'ok'); }
        sfx('reload'); Cb.pick.splice(i, 1);
      }
    }
    Cb.hurtT = Math.max(0, Cb.hurtT - dt);
    playerGun(dt, t); panicTick(t);
    for (const vc of Cb.victims) { vc.fall = Math.min(1, vc.fall + dt * 2.2); if (!vc.called && t > vc.call) dispatch(vc); }
    for (let i = Cb.victims.length - 1; i >= 0; i--) if (Cb.victims[i].hide && Cb.victims[i].outcome) Cb.victims.splice(i, 1);
    emsTick(dt, t); policeTick(dt, t);
    for (let i = Cb.fx.length - 1; i >= 0; i--) { Cb.fx[i].t -= dt; if (Cb.fx[i].t <= 0) Cb.fx.splice(i, 1); }
    ui();
  };
  function ui() {
    if (!el.xhair) return;
    const show = Cb.armed && !Pl.veh && !Cb.screen;
    el.xhair.classList.toggle('hide', !(show && Cb.drawn)); el.xhair.classList.toggle('aim', Cb.aimK > 0.5);
    el.gunhud.classList.toggle('hide', !show);
    if (show) el.gunhud.innerHTML = '<b>' + WP[Cb.cur].name + '</b> ' + (Cb.reload > 0 ? '장전 중…' : Cb.ammo + ' / ' + Cb.reserve) + ' · 키트 ' + Cb.kits + (Cb.priors ? ' · 전과 ' + Cb.priors + '범' : '') + '<small>우클릭 조준 · 좌클릭 발사 · R 장전 · Q·1·2·3 무기 · G 응급키트</small>';
    el.hpbar.classList.toggle('hide', Cb.hp >= 100 || Cb.screen); el.hpbar.firstChild.style.width = Cb.hp + '%';
    el.hurt.style.opacity = Cb.hurtT > 0 ? Math.min(1, Cb.hurtT * 2) : (Cb.hp < 35 && !Cb.screen ? 0.5 : 0);
    const lvl = Po.level > 0 && !Cb.screen;
    el.chasehud.classList.toggle('hide', !lvl);
    if (lvl) {
      const m = Math.floor(Cb.chaseT / 60), s = Math.floor(Cb.chaseT % 60), sw = Cb.swatOn ? '<i>경찰특공대 투입됨</i>' : Po.level < 4 ? '수배 4단계부터 특공대' : '특공대 투입까지 ' + Math.max(0, Math.ceil(SWAT_AT - Cb.chaseT)) + '초';
      el.chasehud.innerHTML = '추격 ' + m + ':' + String(s).padStart(2, '0') + ' · ' + sw;
    }
  }

  // ---------- 그리기 ----------
  const L = () => T.L.glow;
  Cb.draw = function () {
    if (SG.app.state !== 'play' || !Pl) return;
    const cam = G.cam;
    // 쓰러진 사람
    for (const vc of Cb.victims) {
      if (vc.hide) continue; const dx = vc.x - cam.x, dz = vc.z - cam.z; if (dx * dx + dz * dz > 22500 || !G.sphereVisible(vc.x, vc.y + 0.5, vc.z, 2)) continue;
      const f = 1 - Math.pow(1 - vc.fall, 2);
      P.figure(vc.x, vc.y + 0.12 * f, vc.z, vc.yaw, 0, 0, vc.fall > 0.95 ? 0 : 3, vc.cs, vc.cp, vc.ch, vc.h, -1.45 * f * vc.dir, 0);
    }
    // 경찰관·특공대
    for (const k of Cb.cops) {
      const dx = k.x - cam.x, dz = k.z - cam.z; if (dx * dx + dz * dz > 25600 || !G.sphereVisible(k.x, k.y + 0.9, k.z, 1.6)) continue;
      const f = k.down > 0 ? 1 - Math.pow(1 - k.fall, 2) : 0;
      P.figure(k.x, k.y + 0.12 * f, k.z, k.yaw, k.ph, k.amp, k.aim && !k.leave && k.down <= 0 ? 9 : 0, k.cs, k.cp, k.ch, 1.0, -1.45 * f, 0, k.helm);
      if (k.aim && !k.leave && k.down <= 0) heldGun(k.x, k.y, k.z, k.yaw, k.kind === 'swat');
    }
    // 플레이어 총
    const vm = Cb.armed && Cb.drawn && !Pl.veh && !Pl.tp && !Cb.screen, wd = WP[Cb.cur];
    if (vm && Cb.aimK < 0.85) {   // 뻗은 오른손 끝에 쥔 무기
      const cy = Math.cos(Pl.yaw), sy2 = Math.sin(Pl.yaw), kb = Cb.kick * 0.06;
      G.draw(Cb[wd.mesh], Pl.x + cy * 0.245 + sy2 * (wd.fwd - kb), Pl.y + 1.36, Pl.z - sy2 * 0.245 + cy * (wd.fwd - kb), Pl.yaw, 0.05 * Cb.kick, 0, wd.sc, wd.sc, wd.sc, 1, 1, 1, 1);
    }
    if (vm && Cb.aimK > 0.3) {   // 조준하면 화면에 큼직한 1인칭 총이 보인다
      let fx = cam.tx - cam.x, fy = cam.ty - cam.y, fz = cam.tz - cam.z; const fl = hyp(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
      const rx = -fz, rz = fx, rl = hyp(rx, rz) || 1, r0 = rx / rl, r1 = rz / rl, ux = -fx * fy / rl, uy = rl, uz = -fz * fy / rl, k = Cb.aimK, kk = Cb.kick, rl2 = Cb.reload > 0 ? 0.12 : 0;
      const d = 0.55 - 0.06 * kk, sx = 0.13 * k * VM_SIDE, sy = -0.13 - 0.025 * kk - rl2;
      const x = cam.x + fx * d + r0 * sx + ux * sy, y = cam.y + fy * d + uy * sy, z = cam.z + fz * d + r1 * sx + uz * sy;
      const yaw = Math.atan2(fx, fz) + 0.02 * k, pitch = VM_PITCH * Math.asin(fy) + 0.09 * kk;
      if (Cb.cur === 'pistol') G.draw(Cb.mView, x, y, z, yaw, pitch, 0, 0.85, 0.85, 0.85, 1, 1, 1, 1); else G.draw(Cb[wd.mesh], x, y, z, yaw, pitch, 0, 1.0, 1.0, 1.0, 1, 1, 1, 1);
      if (kk > 0.55) { const tx = x + fx * 0.4, ty = y + fy * 0.4 + 0.03, tz = z + fz * 0.4; G.glow(tx, ty, tz, 2.6, 255, 214, 120, 0); }
    }
    for (const o of Cb.pick) { const dx = o.x - cam.x, dz = o.z - cam.z; if (dx * dx + dz * dz > 6400) continue; const b = 0.25 + 0.08 * Math.sin(SG.app.t * 4); if (o.type === 'ammo') G.glow(o.x, o.y + 0.35, o.z, 1.5 + b, 255, 214, 90, 2); else G.glow(o.x, o.y + 0.35, o.z, 1.5 + b, 90, 255, 150, 2); }
    for (const k of Cb.cops) if (k.laser && k.down <= 0 && !k.leave) {   // 특공대 조준 레이저 (발사 직전 예고)
      const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw), a = [k.x + fx * 0.8, k.y + 1.25, k.z + fz * 0.8], b = [Pl.x, Pl.y + 1.1, Pl.z], w = 0.012, al = k.fireT < 0.6 ? 230 : 110, l = hyp(b[0] - a[0], b[2] - a[2]) || 1, px = -(b[2] - a[2]) / l * w, pz = (b[0] - a[0]) / l * w;
      G.quad(0, a[0], a[1] + w, a[2], b[0], b[1] + w, b[2], b[0], b[1] - w, b[2], a[0], a[1] - w, a[2], L(), 255, 40, 40, al);
      G.quad(0, a[0] + px, a[1], a[2] + pz, b[0] + px, b[1], b[2] + pz, b[0] - px, b[1], b[2] - pz, a[0] - px, a[1], a[2] - pz, L(), 255, 40, 40, al);
    }
    // 이펙트
    for (const f of Cb.fx) {
      if (f.k === 'flash') G.glow(f.a[0], f.a[1], f.a[2], 4.5, 255, 214, 120, 0);
      else if (f.k === 'spark') G.glow(f.a[0], f.a[1], f.a[2], 1.4, 255, 190, 110, 0);
      else if (f.k === 'tracer') {
        const a = f.a, b = f.b, w = 0.018, al = Math.round(200 * clamp(f.t / 0.07, 0, 1));
        G.quad(0, a[0], a[1] + w, a[2], b[0], b[1] + w, b[2], b[0], b[1] - w, b[2], a[0], a[1] - w, a[2], L(), 255, 224, 150, al);
        const l = hyp(b[0] - a[0], b[2] - a[2]) || 1, px = -(b[2] - a[2]) / l * w, pz = (b[0] - a[0]) / l * w;
        G.quad(0, a[0] + px, a[1], a[2] + pz, b[0] + px, b[1], b[2] + pz, b[0] - px, b[1], b[2] - pz, a[0] - px, a[1], a[2] - pz, L(), 255, 224, 150, al);
      }
    }
  };
  function heldGun(x, y, z, yaw, rifle) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const sc = rifle ? 1.5 : 2.2; G.draw(rifle ? Cb.mRifle : Cb.mGun, x + fx * (rifle ? 0.5 : 0.55), y + 1.22, z + fz * (rifle ? 0.5 : 0.55), yaw, 0, 0, sc, sc, sc, 1, 1, 1, 1);
  }
})();
