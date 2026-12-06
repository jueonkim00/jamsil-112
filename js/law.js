/* 잠실 112 — law: 미니멀 GTA답게 교통 단속은 없다.
   신호위반·과속·단속카메라·중앙선 침범은 아무 일도 일어나지 않는다 (벌점·면허정지·미납금·수배 없음).
   수배는 강도·총기·폭행·차량 탈취·사고 같은 진짜 범죄에서만 오른다. */
(function () {
  'use strict';
  const SG = window.SG;
  const L = SG.law = { pts: 0, due: 0, tix: 0, susp: false, ticket: () => false, hud: () => '' };
  const TRAFFIC = { red: 1, speed: 1, cam: 1, center: 1 };
  L.init = function () {
    try { localStorage.removeItem('jamsil112-law-v1'); } catch (e) { /* 예전 저장 정리 */ }
    const Po = SG.police; if (!Po || Po._lawWrapped) return; Po._lawWrapped = true;
    const orig = Po.report;
    Po.report = function (kind, amount, x, z) { if (TRAFFIC[kind]) return; return orig.call(Po, kind, amount, x, z); };
  };
})();
