/* 잠실 112 — jobs: 알바. J 키로 시작한다. 차(또는 오토바이)를 탄 채로만 가능.
   · 택배 배달: 상자 3개를 정해진 시간 안에 차례로 전달
   · 택시 손님: 손님을 태워 목적지에 내려 주기 (딱지·급정거 없이 가면 팁)
   이동 중 신호위반·과속 딱지(SG.law)가 끊기면 수당이 깎인다. 경찰에 쫓기면 알바는 취소된다.
   게임 속 이름·금액은 전부 가상이다. */
(function () {
  'use strict';
  const SG = window.SG, C = SG.city, G = SG.gfx;
  const Jb = SG.jobs = { job: null, done: 0, earned: 0, best: 0 };
  const KEY = 'jamsil112-jobs-v1';
  let Pl, H, I, M, Po, Ec, L;
  const hyp = Math.hypot, won = n => '₩' + Math.round(n).toLocaleString('ko-KR');
  const ANGRY = ['어어, 살살 좀요!', '기사님 저 멀미해요…', '으악! 조심하세요!', '택시 맞죠, 범퍼카 아니죠?'];
  let hintT = 0, hinted = false, dirty = false, saveT = 0, offT = 0, hardT = 0, lastSpd = 0;

  // ---------- 저장 ----------
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ done: Jb.done, earned: Jb.earned, best: Jb.best })); dirty = false; } catch (e) { } }
  function load() { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) { Jb.done = s.done | 0; Jb.earned = +s.earned || 0; Jb.best = +s.best || 0; } } catch (e) { } }
  Jb.reset = () => { try { localStorage.removeItem(KEY); } catch (e) { } Jb.done = 0; Jb.earned = 0; Jb.best = 0; };
  Jb.statsRows = () => Jb.done ? [['알바', Jb.done + '회 · 누적 ' + won(Jb.earned)]] : [];

  // ---------- 목적지 고르기 ----------
  const okSeg = s => s.component === C.mainComponent && !s.road.bridge && !s.tunnel && s.road.t !== 'trunk' && s.len >= 40;
  let pool = null;
  function pick(minD, maxD, fromX, fromZ) {
    if (!pool) pool = C.segments.filter(okSeg);
    for (let tries = 0; tries < 120; tries++) {
      const s = pool[Math.floor(Math.random() * pool.length)], a = C.nodes[s.a];
      const u = 8 + Math.random() * Math.max(1, s.len - 16);
      let x = a.x + s.dx * u, z = a.z + s.dz * u;
      const d = hyp(x - fromX, z - fromZ); if (d < minD || d > maxD) continue;
      const side = (Math.random() < 0.5 ? 1 : -1) * Math.max(0, s.hw - 2.2);
      x += -s.dz * side; z += s.dx * side;
      return { x, z, d, name: (s.road && s.road.n) || '이면도로' };
    }
    return null;
  }

  // ---------- 시작 ----------
  function bonusMul(v) { return v.spec.taxi ? 1.2 : (v.spec.kind === 'bike' ? 1.1 : 1); }
  function begin(kind) {
    const v = Pl.veh;
    if (Jb.job) { H.toast('이미 알바 중이에요', 'bad'); return; }
    if (!v || v.dead) { H.toast('차를 탄 채로 시작해요', 'bad'); return; }
    if (Po.level > 0) { H.toast('경찰에 쫓기는 중엔 알바를 못 해요', 'bad'); return; }
    if (L && L.susp) { H.toast('면허 정지 중엔 알바를 못 해요', 'bad'); return; }
    const vx = v.x, vz = v.z, t0 = SG.app.t, tix0 = L ? L.tix : 0;
    if (kind === 'delivery') {
      const stops = []; let cx = vx, cz = vz;
      for (let i = 0; i < 3; i++) { const p = pick(250, 900, cx, cz); if (!p) break; stops.push(p); cx = p.x; cz = p.z; }
      if (stops.length < 2) { H.toast('주변에 배달할 곳이 없어요', 'bad'); return; }
      let total = 0; cx = vx; cz = vz; for (const s of stops) { total += hyp(s.x - cx, s.z - cz); cx = s.x; cz = s.z; }
      Jb.job = { kind, stops, i: 0, earned: 0, tix0, limit: total / 11 + 30 * stops.length, t0, from: [vx, vz] };
      H.banner('택배 배달 시작', '상자 ' + stops.length + '개 · 제한 ' + H.fmtTime(Jb.job.limit), 4, '#ffd21f');
    } else {
      const p = pick(180, 700, vx, vz); if (!p) { H.toast('주변에 손님이 없어요', 'bad'); return; }
      Jb.job = { kind, st: 'pickup', pickup: p, tix0, t0, hard: 0 };
      H.banner('택시 알바 시작', '손님이 ' + p.name + '에서 기다려요', 4, '#ffd21f');
    }
    goTo();
  }
  function cur() { const j = Jb.job; return j.kind === 'delivery' ? j.stops[j.i] : (j.st === 'pickup' ? j.pickup : j.drop); }
  function goTo() { const c = cur(); Ec.setTarget(c.x, c.z, Jb.job.kind === 'delivery' ? '배달 ' + (Jb.job.i + 1) + '/' + Jb.job.stops.length : (Jb.job.st === 'pickup' ? '택시 손님' : '목적지'), 2); }
  function end(msg, cls) {
    Jb.job = null; Ec.setTarget(null); H.obj(null);
    if (msg) H.toast(msg, cls || '');
    dirty = true;
  }
  Jb.cancel = () => { if (Jb.job) end('알바를 그만뒀습니다'); };

  // ---------- 메뉴 ----------
  function menu() {
    const o = { title: '알바', get desc() { return '소지 현금 ' + won(M.money) + (Jb.done ? '\n지금까지 ' + Jb.done + '회 · 누적 ' + won(Jb.earned) : '') + '\n차를 탄 채로만 시작해요. 신호·과속 딱지가 끊기면 수당이 깎입니다.'; }, items: [] };
    if (Jb.job) {
      o.items.push({ label: '알바 그만두기', sub: '지금까지 받은 돈은 그대로', fn: () => { Jb.cancel(); return false; } });
    } else {
      o.items.push({ label: '택배 배달', sub: '상자 3개 · 시간 안에 · 건당 약 ₩20,000~', fn: () => { H.closeMenu(); begin('delivery'); return false; } });
      o.items.push({ label: '택시 손님', sub: '태워서 내려 주기 · 요금 + 팁', fn: () => { H.closeMenu(); begin('taxi'); return false; } });
    }
    o.items.push({ label: '닫기', fn: () => false });
    H.menu(o);
  }

  // ---------- 매 프레임 ----------
  Jb.init = function () { Pl = SG.player; H = SG.hud; I = SG.input; M = SG.missions; Po = SG.police; Ec = SG.economy; L = SG.law; load();
    const oe = Ec.reset; Ec.reset = function () { if (oe) oe.apply(Ec, arguments); Jb.reset(); };
  };
  Jb.update = function (dt, last) {
    if (!Pl || SG.app.state !== 'play' || !last) return;
    const j = Jb.job, v = Pl.veh;
    if (!j) {
      hintT += dt; if (hintT > 25 && !hinted && Pl.veh) { hinted = true; H.toast('J 키로 알바를 시작할 수 있어요 (택배·택시)'); }
      if (I.hit('KeyJ') && !H.modal() && !SG.app.paused) menu();
      saveT -= dt; if (dirty && saveT <= 0) { saveT = 3; save(); }
      return;
    }
    if (I.hit('KeyJ') && !H.modal() && !SG.app.paused) { menu(); return; }
    if (!v || v.dead) { offT += dt; if (offT > 12) { end('차에서 오래 내려 있어서 알바가 취소됐어요', 'bad'); return; } } else offT = 0;
    if (Po.level > 0) { end('경찰에 쫓겨서 알바가 취소됐어요', 'bad'); return; }
    const c = cur(), d = hyp(Pl.x - c.x, Pl.z - c.z), t = SG.app.t, spd = v ? Math.abs(v.spd) : 99;
    const tix = L ? L.tix - j.tix0 : 0;
    // 급정거(손님 불만)
    if (j.kind === 'taxi' && j.st === 'ride' && v) {
      hardT -= dt; if (lastSpd - spd > 9 * dt && lastSpd > 8 && hardT <= 0) { j.hard++; hardT = 3; H.toast(ANGRY[Math.floor(Math.random() * ANGRY.length)], 'bad'); }
      lastSpd = spd;
    }
    // HUD
    if (j.kind === 'delivery') {
      const left = j.limit - (t - j.t0);
      H.obj('택배 배달', '남은 상자 ' + (j.stops.length - j.i) + '/' + j.stops.length + ' · ' + Math.round(d) + 'm' + (tix ? ' · 딱지 ' + tix : ''), left, left < 20);
      if (left <= 0) { end(j.earned ? '시간 초과 · 받은 돈 ' + won(j.earned) : '시간 초과로 알바가 끝났어요', 'bad'); return; }
    } else {
      H.obj(j.st === 'pickup' ? '택시 · 손님 태우러' : '택시 · 손님 이동 중', c.name + ' · ' + Math.round(d) + 'm' + (j.st === 'ride' && j.hard ? ' · 급정거 ' + j.hard : '') + (tix ? ' · 딱지 ' + tix : ''));
    }
    // 도착 판정: 가까이 가서 거의 멈춰야 한다
    if (d < 15 && spd < 4 && v) {
      if (j.kind === 'delivery') {
        const dist = hyp(c.x - (j.i ? j.stops[j.i - 1].x : j.from[0]), c.z - (j.i ? j.stops[j.i - 1].z : j.from[1]));
        let pay = (15000 + dist * 25) * bonusMul(v); j.combo = (j.combo || 0) + 1; pay *= 1 + 0.1 * (j.combo - 1);
        pay = Math.round(pay / 100) * 100; pay = Math.round(pay * Math.max(0.4, 1 - 0.2 * (tix))) ; pay = Math.round(pay / 100) * 100;
        Ec.pay(pay); j.earned += pay; j.i++;
        if (j.i >= j.stops.length) {
          const left = j.limit - (t - j.t0), bonus = left > 0 ? Math.round(Math.min(30000, left * 300) / 100) * 100 : 0;
          if (bonus) Ec.pay(bonus);
          const total = j.earned + bonus; Jb.done++; Jb.earned += total; Jb.best = Math.max(Jb.best, total);
          H.banner('배달 완료!', '총 ' + won(total) + (bonus ? ' (시간 보너스 ' + won(bonus) + ')' : ''), 4, '#ffd21f');
          end(); SG.audio && SG.audio.sfx && SG.audio.sfx('cash'); return;
        }
        H.toast('배달 완료 +' + won(pay) + ' · 다음 ' + (j.stops.length - j.i) + '곳', 'ok'); SG.audio && SG.audio.sfx && SG.audio.sfx('cash'); goTo();
      } else if (j.st === 'pickup') {
        const p = pick(350, 1400, Pl.x, Pl.z); if (!p) { end('목적지를 못 찾았어요'); return; }
        j.drop = p; j.st = 'ride'; j.rt0 = t; j.dist = hyp(p.x - Pl.x, p.z - Pl.z); j.expect = j.dist / 10 + 20; j.tix0 = L ? L.tix : 0; lastSpd = 0;
        H.banner('손님 탑승', p.name + '(으)로 가 주세요', 3, '#ffd21f'); goTo();
      } else {
        const el = t - j.rt0, fare = (12000 + j.dist * 30) * bonusMul(v), tx = L ? L.tix - j.tix0 : 0;
        let tip = 0; const bad = tx + j.hard;
        if (!bad) tip += fare * 0.25; if (el < j.expect) tip += fare * 0.15;
        let total = fare * Math.max(0.5, 1 - 0.2 * tx) + tip * (bad ? 0 : 1);
        total = Math.round(total / 100) * 100; Ec.pay(total); Jb.done++; Jb.earned += total; Jb.best = Math.max(Jb.best, total);
        H.banner('택시 요금 ' + won(total), (tip > 0 && !bad ? '팁 포함 · ' : '') + (tx ? '딱지 ' + tx + '건 감점' : j.hard ? '급정거 ' + j.hard + '회' : '안전 운행!'), 4, '#ffd21f');
        end(); SG.audio && SG.audio.sfx && SG.audio.sfx('cash');
      }
    }
  };

  // ---------- 월드 표시 ----------
  Jb.draw = function () {
    const j = Jb.job; if (!j || SG.app.state !== 'play') return;
    const c = cur(), b = 0.25 + 0.1 * Math.sin(SG.app.t * 4);
    G.glow(c.x, C.groundY(c.x, c.z) + 0.6, c.z, 4 + b, 255, 210, 40, 2);
    G.glow(c.x, C.groundY(c.x, c.z) + 6, c.z, 2.2 + b, 255, 235, 120, 2);
  };
})();
