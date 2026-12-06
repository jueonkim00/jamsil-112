/* 잠실 112 — law: 교통 단속. 신호위반·과속·단속카메라·중앙선 침범 → 범칙금 + 벌점, 미납은 경찰서에서 납부.
   경찰이 현장에서 보면(근처 순찰차) 기존대로 수배 열기가 오르고, 아무도 못 봤으면 딱지만 끊긴다.
   벌점이 100점이 되면 면허 정지: 이후 위반은 목격 여부와 상관없이 경찰이 바로 알아본다. */
(function () {
  'use strict';
  const SG = window.SG, C = SG.city, V = SG.veh;
  const L = SG.law = { pts: 0, due: 0, tix: 0, susp: false, last: {}, lastDay: null };
  const KEY = 'jamsil112-law-v1', SUSPEND = 100;
  let Pl, H, I, Po, Ec, E, dirty = false, saveT = 0, centerT = 0, warned = 0;
  const won = n => '₩' + Math.round(n).toLocaleString('ko-KR');

  // 위반 종류 → [이름, 같은 위반 재부과 대기(초)]
  const KIND = { red: ['신호 위반', 4], speed: ['과속', 12], cam: ['단속 카메라 과속', 3], center: ['중앙선 침범', 10] };
  // 초과 속도(km/h)별 범칙금·벌점
  function speedTier(over) {
    return over >= 60 ? [14000, 6] : over >= 40 ? [10000, 4] : over >= 20 ? [6000, 2] : [3000, 1];
  }

  function save() { try { localStorage.setItem(KEY, JSON.stringify({ pts: L.pts, due: L.due, tix: L.tix, day: L.lastDay })); dirty = false; } catch (e) { /* 저장 불가 */ } }
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (!s) return;
      L.pts = Math.max(0, +s.pts || 0); L.due = Math.max(0, +s.due || 0); L.tix = Math.max(0, +s.tix || 0); L.lastDay = s.day == null ? null : +s.day;
    } catch (e) { /* 손상된 저장은 무시 */ }
    L.susp = L.pts >= SUSPEND;
  }

  // 근처에 출동 가능한 순찰차가 있는가 (police.js의 목격 판정과 같은 기준)
  function witnessed() {
    for (const o of V.list) { if (o.type !== 'police' || o.ctrl === 'parked' || Math.abs(o.x - Pl.x) > 75 || Math.abs(o.z - Pl.z) > 75) continue; return true; }
    return false;
  }

  function ticket(kind, over) {
    const t = SG.app.t, k = KIND[kind]; if (!k) return false;
    if (t - (L.last[kind] || -99) < k[1]) return false;
    L.last[kind] = t;
    let fine, pts;
    if (kind === 'red') { fine = 7000; pts = 3; }
    else if (kind === 'center') { fine = 6000; pts = 3; }
    else { [fine, pts] = speedTier(Math.max(0, over || 0)); }
    L.tix++; L.pts += pts;
    let paid = true;
    if (Ec && Ec.total() >= fine) Ec.charge(fine); else { L.due += fine; paid = false; }
    dirty = true;
    const title = k[0] + ' 단속', sub = '범칙금 ' + won(fine) + ' · 벌점 +' + pts + (paid ? '' : ' · 미납(경찰서에서 납부)');
    if (H) H.banner(title, sub, 3, '#ffb84a');
    if (!L.susp && L.pts >= SUSPEND) {
      L.susp = true;
      if (H) setTimeout(() => H.banner('운전면허 정지', '벌점 ' + L.pts + '점 · 이제 위반하면 경찰이 바로 알아봅니다', 4, '#ff6b7a'), 3200);
    } else if (!L.susp && L.pts >= 50 && warned < 50) { warned = 50; if (H) H.toast('벌점 ' + L.pts + '점 · ' + SUSPEND + '점이면 면허 정지', 'bad'); }
    return true;
  }
  L.ticket = ticket;

  // police.js의 위반 신고를 가로채 딱지를 끊는다. 목격자가 없으면 수배 열기는 낮춘다.
  function wrap() {
    if (!Po || Po._lawWrapped) return; Po._lawWrapped = true;
    const orig = Po.report;
    Po.report = function (kind, amount, x, z) {
      if (KIND[kind] && Pl && Pl.veh && !Po.off && !Po.busting && SG.app.state === 'play') {
        const pv = Pl.veh, rd = C.roadAt(pv.x, pv.z, pv.y), limit = rd && rd.limit ? rd.limit : (H && H.limit) || 50;
        ticket(kind, Math.abs(pv.spd) * 3.6 - limit);
        if (kind === 'speed' || kind === 'cam') return;   // 과속은 딱지(범칙금·벌점)만. 경찰이 출동하지 않는다
        if (!L.susp && !witnessed()) amount = (amount || 0) * 0.3;
        else if (L.susp) amount = (amount || 0) * 1.4;
      }
      return orig.call(Po, kind, amount, x, z);
    };
  }

  // 오른쪽 통행 기준: 진행 방향 오른쪽이 정상 차선. 부호는 실제 AI 차량으로 맞춘다 (L.debug.side)
  let RIGHT = 1;
  function centerCheck(dt, pv, rd) {
    const sp = Math.abs(pv.spd), kmh = sp * 3.6;
    if (!rd || rd.seg.oneWay || rd.hw < 4.5 || kmh < 30 || Po.level > 0 && Po.seen) { centerT = Math.max(0, centerT - dt * 2); return; }
    const n = C.nodes[rd.a], nb = C.nodes[rd.b];
    // 교차로 안쪽·진입 직전은 좌회전·유턴이 있으니 제외
    if ((n.signal && Math.hypot(pv.x - n.x, pv.z - n.z) < 28) || (nb.signal && Math.hypot(pv.x - nb.x, pv.z - nb.z) < 28)) { centerT = 0; return; }
    const sgn = pv.spd >= 0 ? 1 : -1, hx = pv.vx / (Math.hypot(pv.vx, pv.vz) || 1) * sgn, hz = pv.vz / (Math.hypot(pv.vx, pv.vz) || 1) * sgn;
    if (Math.abs(hx * rd.dx + hz * rd.dz) < 0.9) { centerT = 0; return; }   // 도로와 나란히 달릴 때만 (회전 중 제외)
    const lx = pv.x - rd.x, lz = pv.z - rd.z, side = (hx * lz - hz * lx) * RIGHT;   // + : 오른쪽(정상), − : 왼쪽
    if (side < -0.9 && Math.hypot(lx, lz) < rd.hw + 0.3) centerT += dt; else centerT = Math.max(0, centerT - dt * 2);
    if (centerT > 2.2) { centerT = 0; Po.report('center', 8); }
  }
  L.debug = { setRight: v => { RIGHT = v; }, get right() { return RIGHT; }, centerT: () => centerT };

  L.hud = () => (L.pts > 0 || L.due > 0) ? '벌점 ' + L.pts + (L.susp ? ' · 면허 정지' : '') + (L.due > 0 ? ' · 미납 ' + won(L.due) : '') : '';

  L.init = function () {
    Pl = SG.player; H = SG.hud; I = SG.input; Po = SG.police; Ec = SG.economy; E = SG.env;
    load(); wrap();
    if (E && L.lastDay == null) L.lastDay = E.day;
  };

  L.update = function (dt, last) {
    if (!Pl || SG.app.state !== 'play') return;
    if (!last) return;
    const pv = Pl.veh;
    if (pv && pv.ctrl === 'player' && !Po.off && !Po.busting && !Pl.tp) centerCheck(dt, pv, C.roadAt(pv.x, pv.z, pv.y)); else centerT = 0;
    // 하루가 지나면 벌점이 줄어든다
    if (E && L.lastDay != null && E.day > L.lastDay) {
      const days = E.day - L.lastDay; L.lastDay = E.day;
      if (L.pts > 0) { L.pts = Math.max(0, L.pts - 15 * days); if (L.susp && L.pts < SUSPEND) { L.susp = false; if (H) H.toast('면허 정지가 풀렸습니다', 'ok'); } if (L.pts < 50) warned = 0; dirty = true; }
    }
    // 미납 범칙금은 송파경찰서 앞에서 걸어서 납부
    const st = Ec && Ec.station;
    if (!pv && L.due > 0 && st && Math.hypot(Pl.x - st.door.x, Pl.z - st.door.z) < 6) {
      if (H) H.tip('E · 범칙금 납부 ' + won(L.due) + (Ec.total() < L.due ? ' (돈이 모자라 일부만 납부)' : ''), 0.15);
      if (I && I.hit('KeyE')) {
        const pay = Math.min(L.due, Ec.total());
        if (pay <= 0) { if (H) H.toast('낼 돈이 없어요', 'bad'); } else { Ec.charge(pay); L.due -= pay; dirty = true; if (H) H.banner('범칙금 납부', won(pay) + (L.due > 0 ? ' · 남은 미납 ' + won(L.due) : ' · 모두 납부했습니다'), 2.6, '#3fe0b5'); }
      }
    }
    saveT -= dt; if (dirty && saveT <= 0) { saveT = 4; save(); }
  };
})();
