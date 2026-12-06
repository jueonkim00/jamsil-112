/* 올림픽공원 지형: 원본 25 m DEM에는 몽촌토성과 88호수가 없어서, 지도 데이터가 읽히기 전에 격자를 고치고 호수를 등록한다.
   (seoul_map.js 바로 뒤, seoul-city.js 앞에서 실행되어야 지형 메시·충돌·물이 모두 같은 값을 쓴다.)
   위치와 크기는 위경도에서 잡은 근사값이며 실제 공원과 수십~백 m 어긋날 수 있다. */
(function () {
  'use strict';
  const M = window.SEOUL_MAP; if (!M || !M.terrain) return;
  const T = M.terrain, step = T.step, x0 = T.x0, y0 = T.y0;
  const P = window.OLYMPIC = {
    // 몽촌토성: 서쪽(평화의 광장 쪽)이 트인 타원 능선
    ring: { cx: 12665, cz: 5425, a: 282, b: 148, rot: -0.3, h: 6.2, w: 24 },
    lake: { cx: 12945, cz: 5215, rx: 95, rz: 52, rot: 0.15, drop: 0.55 },
  };
  const R = P.ring, L = P.lake;
  const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  // 능선까지의 정규화 반경 r(1이면 능선)과 각도
  P.ringPos = function (x, z) {
    const dx = x - R.cx, dz = z - R.cz, c = Math.cos(R.rot), s = Math.sin(R.rot);
    const u = dx * c + dz * s, v = -dx * s + dz * c, r = Math.hypot(u / R.a, v / R.b);
    return { r, ang: Math.atan2(v, u), u, v, d: (r - 1) * (r > 1e-6 ? Math.hypot(u, v) / r : R.b) };
  };
  P.ringPoint = function (ang) {      // 능선 위의 점
    const c = Math.cos(R.rot), s = Math.sin(R.rot), u = R.a * Math.cos(ang), v = R.b * Math.sin(ang);
    return [R.cx + u * c - v * s, R.cz + u * s + v * c];
  };
  P.ridgeAmp = function (ang) {        // 높이는 구간마다 조금씩 다르고, 서쪽 입구에서는 낮아진다
    const gap = Math.exp(-Math.pow(wrap(ang - Math.PI) / 0.34, 2));
    return R.h * (0.82 + 0.18 * Math.cos(ang * 3 + 0.7)) * (1 - 0.88 * gap);
  };
  P.lakeQ = function (x, z) {
    const dx = x - L.cx, dz = z - L.cz, c = Math.cos(L.rot), s = Math.sin(L.rot);
    return Math.hypot((dx * c + dz * s) / L.rx, (-dx * s + dz * c) / L.rz);
  };
  const smooth = (a, b, t) => { t = Math.min(1, Math.max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t); };
  // 격자 수정
  let lakeLevel = null;
  const rows = T.h;
  for (let j = 0; j < T.ny; j++) for (let i = 0; i < T.nx; i++) {
    const x = x0 + i * step, z = -y0 - j * step;
    if (x < 11950 || x > 13200 || z < 4650 || z > 5900) continue;
    const q = P.ringPos(x, z);
    let add = 0;
    if (q.r < 2.2) {
      add += P.ridgeAmp(q.ang) * Math.exp(-Math.pow(q.d / R.w, 2));
      add += 1.6 * Math.exp(-Math.pow(q.r / 0.62, 2));                 // 토성 안쪽의 완만한 언덕
    }
    rows[j][i] += add;
  }
  // 88호수: 호수 둘레를 평평하게 깎고 물 폴리곤 등록
  let cnt = 0, sum = 0;
  for (let j = 0; j < T.ny; j++) for (let i = 0; i < T.nx; i++) {
    const x = x0 + i * step, z = -y0 - j * step;
    if (P.lakeQ(x, z) < 1.2) { sum += rows[j][i]; cnt++; }
  }
  lakeLevel = (cnt ? sum / cnt : 17) - L.drop;
  P.lakeLevel = lakeLevel;
  for (let j = 0; j < T.ny; j++) for (let i = 0; i < T.nx; i++) {
    const x = x0 + i * step, z = -y0 - j * step, q = P.lakeQ(x, z);
    if (q > 2.7) continue;
    const w = 1 - smooth(1.45, 2.7, q);
    rows[j][i] += (lakeLevel - rows[j][i]) * w;
  }
  // 공원 조경물 자리: 경제 시설(병원·주유소 등)과 주차장이 여기에 지어지지 않게 한다 (landmarks.js의 OP 좌표와 맞춰 둘 것)
  P.spots = [[12690, 5110, 48], [12500, 5170, 34], [13090, 5170, 16], [12700, 5440, 14], [12795, 5232, 16], [12945, 5310, 28]];
  P.grass = (x, z) => x > 12080 && x < 13200 && z > 4700 && z < 5760 && z < 5420 + (x - 12150) * 0.529 - 45;   // 공원 안쪽 땅은 포장 대신 잔디
  P.blocks = function (x, z, m) {
    if (x < 12000 || x > 13200 || z < 4650 || z > 5800) return false;
    const q = P.ringPos(x, z);
    if (q.r < 1.0 + (R.w * 2.2 + m) / Math.min(R.a, R.b)) return true;        // 토성 능선과 안쪽, 능선 바깥 비탈
    if (P.lakeQ(x, z) < 2.7 + m / L.rz) return true;                            // 88호수와 호숫가
    for (const s of P.spots) if (Math.hypot(x - s[0], z - s[1]) < s[2] + m) return true;
    return x > 12060 && x < 12400 && z > 5200 && z < 5350;                      // 평화의 광장 쪽
  };
  const ring = [];
  for (let k = 0; k < 28; k++) {
    const a = k / 28 * Math.PI * 2, wob = 1 + 0.1 * Math.sin(a * 3 + 1) + 0.06 * Math.cos(a * 5);
    const lx = L.rx * Math.cos(a) * wob, lz = L.rz * Math.sin(a) * wob, c = Math.cos(L.rot), s = Math.sin(L.rot);
    const x = L.cx + lx * c - lz * s, z = L.cz + lx * s + lz * c;
    ring.push([x, -z]);                                    // 지도 좌표(p[1] = -z)
  }
  M.water.push({ n: '88호수', role: 'outer', p: ring });
  P.lakePoly = ring.map(p => [p[0], -p[1]]);
})();
