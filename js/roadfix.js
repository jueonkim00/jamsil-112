/* 도로 원자료 보정: 교차점에 공유 꼭짓점이 없어 끊어진 도로 조각을 메인 도로망에 이어 붙인다.
   (도로망·포장 메시·지도가 같은 map.roads를 쓰므로 데이터 단계에서 고치면 모두 일치한다.) */
(function () {
  'use strict';
  const map = window.SEOUL_MAP, MAXGAP = 60;
  const key = p => p[0] + ',' + p[1];
  function analyze() {
    const ids = new Map(), N = [], E = [];
    const nid = p => { const k = key(p); if (!ids.has(k)) { ids.set(k, N.length); N.push({ x: p[0], y: p[1], deg: 0, adj: [] }); } return ids.get(k); };
    map.roads.forEach((r, ri) => { for (let i = 1; i < r.p.length; i++) { const a = nid(r.p[i - 1]), b = nid(r.p[i]); if (a === b) continue; E.push({ a, b, ri, i, r }); N[a].deg++; N[b].deg++; N[a].adj.push(b); N[b].adj.push(a); } });
    const comp = new Array(N.length).fill(-1), sizes = []; let c = 0;
    for (let i = 0; i < N.length; i++) if (comp[i] < 0) { const st = [i]; comp[i] = c; let n = 0; while (st.length) { const u = st.pop(); n++; for (const v of N[u].adj) if (comp[v] < 0) { comp[v] = c; st.push(v); } } sizes.push(n); c++; }
    return { N, E, comp, sizes, main: sizes.indexOf(Math.max(...sizes)), count: c };
  }
  function dseg(px, py, a, b) { const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy; let t = l2 ? ((px - a.x) * dx + (py - a.y) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t)); return { d: Math.hypot(px - a.x - dx * t, py - a.y - dy * t), t, x: a.x + dx * t, y: a.y + dy * t }; }
  const stats = { before: 0, joined: 0, tjunction: 0, connector: 0, left: 0 };
  let g = analyze(); stats.before = g.count;
  for (let guard = 0; guard < 60; guard++) {
    let best = null;
    for (let k = 0; k < g.count; k++) {
      if (k === g.main) continue;
      for (let i = 0; i < g.N.length; i++) {
        if (g.comp[i] !== k || g.N[i].deg !== 1) continue;
        const n = g.N[i];
        for (const e of g.E) {
          if (g.comp[e.a] === k || e.r.bridge) continue;
          const q = dseg(n.x, n.y, g.N[e.a], g.N[e.b]);
          if (q.d <= MAXGAP && (!best || q.d < best.q.d)) best = { n, e, q, k };
        }
      }
    }
    if (!best) break;
    const { n, e, q } = best, road = e.r, A = g.N[e.a], B = g.N[e.b];
    // 대상 선분의 양 끝점에 거의 닿으면 그 노드로, 아니면 선분 중간에 꼭짓점을 넣는다.
    let target;
    if (Math.hypot(q.x - A.x, q.y - A.y) < 2.5) target = [A.x, A.y];
    else if (Math.hypot(q.x - B.x, q.y - B.y) < 2.5) target = [B.x, B.y];
    else { target = q.d < 0.05 ? [n.x, n.y] : [Math.round(q.x * 10) / 10, Math.round(q.y * 10) / 10]; road.p.splice(e.i, 0, target); stats.tjunction++; }
    if (key(target) !== key([n.x, n.y])) {
      const owner = map.roads.find(r => r.p.length && key(r.p[0]) === key([n.x, n.y]) || key(r.p[r.p.length - 1]) === key([n.x, n.y]));
      map.roads.push({ t: road.t, w: Math.min(road.w, owner ? owner.w : road.w), p: [[n.x, n.y], target], n: '', bridge: false, fix: true }); stats.connector++;
    }
    stats.joined++; g = analyze();
  }
  stats.after = g.count; stats.left = g.count - 1; stats.main = g.main;
  map._stitch = stats;
})();
