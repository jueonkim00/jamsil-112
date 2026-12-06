/* 잠실 포크: 서울 전용 임무·지하철·엽서 시스템을 걷어낸 자리. 돈·위치·스폰만 최소로 제공한다.
   원본: ai-game-battle/ep08 (wonjangcloud9). 지도: OpenStreetMap contributors (ODbL) */
(function () {
  'use strict';
  const SG = window.SG, C = SG.city, W = SG.world, map = window.SEOUL_MAP;
  const M = SG.missions = {
    job: null, money: 100000, way: null, gps: [], gpsGuide: null, pois: [], tut: {},
    stats: { gateprint: { completed: 0 }, fountain: {}, bus: {}, hotteok: {} },
    nav() {   // 가까운 명소 표시는 없앴다 (화면 위 칩)
      const el0 = document.getElementById('jamsilNav'); if (el0) el0.style.display = 'none'; return;
      const el = document.getElementById('jamsilNav'), P = SG.player, cam = SG.gfx.cam;
      if (!el || !P || SG.app.state !== 'play') { if (el) el.style.display = 'none'; return; }
      let best = null, bd = 1e18;
      for (const l of map.landmarks) { const d = (l.p[0] - P.x) ** 2 + (-l.p[1] - P.z) ** 2; if (d < bd) { bd = d; best = l; } }
      const dx = best.p[0] - P.x, dz = -best.p[1] - P.z, fx = cam.tx - cam.x, fz = cam.tz - cam.z;
      const ang = Math.atan2(dx * fz - dz * fx, dx * fx + dz * fz);         // 화면 기준 목표 방향(+ = 오른쪽)
      const arrows = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
      const k = ((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8;
      el.textContent = (Math.sqrt(bd) < 60 ? '📍 ' : arrows[k] + ' ') + best.n + ' · ' + Math.round(Math.sqrt(bd)) + 'm';
      el.style.display = 'block';
    },
    pay(v) { M.money = Math.max(0, M.money + v); },
    onEnter() {}, onExit() {}, setWaypoint() {}, save() {}, hasSave() { return false; }, reset() {}, begin() {}, update() { M.nav(); },
    planCity() {
      const L = map.landmarks[0], lx = L.p[0], lz = -L.p[1];
      const ok = s => s.component === C.mainComponent && !s.road.bridge && !s.tunnel && s.road.t !== 'trunk' && s.len >= 40;
      let best = null, bd = 1e18;
      for (const s of C.segments) {
        if (!ok(s)) continue;
        const a = C.nodes[s.a], u = Math.min(Math.max((lx - a.x) * s.dx + (lz - a.z) * s.dz, 8), s.len - 8);
        const px = a.x + s.dx * u, pz = a.z + s.dz * u, d = (px - lx) ** 2 + (pz - lz) ** 2;
        if (d < bd) { bd = d; best = { s, u, px, pz }; }
      }
      const s = best.s, rx = -s.dz, rz = s.dx;
      W.starter = { x: best.px + rx * 4.2, z: best.pz + rz * 4.2, yaw: Math.atan2(s.dx, s.dz) };
      C.pois.parking.push({ x: best.px + rx * 4.2 + s.dx * 7, z: best.pz + rz * 4.2 + s.dz * 7, yaw: Math.atan2(s.dx, s.dz), type: 'sports' });
    },
  };
  // 서울 전용 장소 시스템(청계천·노들섬·남산·남대문시장 등)은 잠실에 없으므로 빈 껍데기만 둔다
  const none = () => false, nil = () => null;
  SG.gatePrint = { active: false, view: null };
  SG.gateWalk = { view: null, destination: nil, camera: none, toggleVault() {} };
  SG.busDuty = { inCab: none, camera() {} };
  SG.banpo = { performing: false, draw() {}, camera() {} };
  SG.stream = { contains: none, deckY: nil, spots: [], paths: [] };
  SG.nodeul = { stage: { x: 1e9, z: 1e9, name: '' }, contains: none, surfaceY: (x, z, g) => g, draw() {}, paths: [] };
  SG.namsan = { surfaceY: (x, z, g) => g, paths: [] };
  SG.market = { stalls: [], draw() {}, paths: [] };
  SG.hotteokStall = { draw() {}, camera() {} };
  SG.heungin = { underArch: none };
  SG.metro = { update() {} };
  SG.postcards = { active: false, albumOpen: false, albumInput() {}, update() {}, afterRender() {} };
  SG.metroScene = { pre() {}, init() {}, draw() {} };
  SG.busCab = { init() {}, draw() {}, camera() {} };
})();
