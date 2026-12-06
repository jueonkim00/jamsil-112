/* 잠실 112 — 지도 동쪽 끝(x=13190)을 넘어가는 도로를 경계에서 잘라낸다.
   경계 밖에는 F1 서킷 확장 구역(circuit.js)만 있고, 허공에 도로가 이어지지 않게 한다.
   seoul-city.js보다 먼저 실행되어야 한다. 도로 개수와 순서는 바꾸지 않는다. */
(function () {
  'use strict';
  const map = window.SEOUL_MAP;
  if (!map || !map.roads) return;
  const X = 13189.6;
  for (const r of map.roads) {
    const p = r.p;
    if (!p.some(q => q[0] > X)) continue;
    const out = [];
    for (let i = 0; i < p.length; i++) {
      const a = p[i], inA = a[0] <= X;
      if (inA) out.push(a);
      if (i + 1 < p.length) {
        const b = p[i + 1], inB = b[0] <= X;
        if (inA !== inB) {
          const t = (X - a[0]) / (b[0] - a[0]);
          out.push([X, a[1] + (b[1] - a[1]) * t]);
        }
      }
    }
    if (out.length >= 2) r.p = out;
  }
})();
