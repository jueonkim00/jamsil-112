/* 롯데월드타워(555m). 형상 수식은 ai-game-battle/seoul/assets/engine.js의 절차 생성(hwAt, prof)을 이식했다.
   원본: wonjangcloud9/ai-game-battle. 위치: OpenStreetMap contributors (ODbL) */
(function () {
  'use strict';
  const SG = window.SG, W = SG.world, C = SG.city, map = window.SEOUL_MAP;
  const HT = 497, NA = 56, NL = 70;
  const hwAt = (y) => 41 * (1 - 0.70 * Math.pow(y / HT, 1.25));
  const prof = (th, hw) => { const c = Math.cos(th), s = Math.sin(th), p = 5.0;
    const r = hw / Math.pow(Math.pow(Math.abs(c), p) + Math.pow(Math.abs(s), p), 1 / p); return [c * r, s * r]; };
  SG.lotte = {
    build() {
      const L = map.landmarks[0], X = L.p[0], Z = -L.p[1], G0 = C.terrainY(X, Z) - 2;
      const g = W.chunk(X, Z, 'landmark');
      const ring = [];
      for (let l = 0; l <= NL; l++) {
        const y = HT * l / NL, hw = hwAt(y), row = [];
        for (let a = 0; a <= NA; a++) { const xy = prof(a / NA * Math.PI * 2 + Math.PI / 4, hw); row.push([X + xy[0], G0 + y, Z + xy[1]]); }
        ring.push(row);
      }
      for (let l = 0; l < NL; l++) {
        const k = l % 6 < 5 ? 0x8fb4c4 : 0xb9ced6;                  // 층 띠로 유리 느낌
        g.solid(k, 70);
        for (let a = 0; a < NA; a++) {
          const A = ring[l][a], B = ring[l][a + 1], Cc = ring[l + 1][a + 1], D = ring[l + 1][a];
          g.quad(B[0], B[1], B[2], A[0], A[1], A[2], D[0], D[1], D[2], Cc[0], Cc[1], Cc[2]);
        }
      }
      const top = ring[NL], cx = X, cz = Z, ty = G0 + HT;
      g.solid(0xcfd6da, 40);
      for (let a = 0; a < NA; a++) { const A = top[a], B = top[a + 1]; g.tri(cx, ty, cz, B[0], B[1], B[2], A[0], A[1], A[2]); }
      g.solid(0xdfe3e5, 30).cyl(X, ty, Z, 1.6, 52, 8, .5, 0);
      C.addBox(X - 36, Z - 36, X + 36, Z + 36, G0, G0 + HT);     // 충돌: 아래쪽 밑동만 정확히 막으면 충분
    },
  };
})();
