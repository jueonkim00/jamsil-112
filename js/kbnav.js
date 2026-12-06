// 키보드 전용 UI 이동 (닌텐도식): 방향키로 버튼 사이를 옮기고, 선택된 버튼은 마우스를 올린 것처럼 강조된다.
// Enter / Space = 결정, Esc = 닫기(기존 처리). 마우스는 시점 조작에만 쓴다.
(function () {
  'use strict';
  const SG = window.SG, $ = id => document.getElementById(id);
  let cur = null, curScope = null, fresh = true, curKey = '';
  const vis = e => !!(e && e.offsetParent !== null && !e.disabled && !e.hasAttribute('hidden'));
  const SCOPES = [
    { id: 'arrest', root: () => $('arrest'), on: r => r && !r.classList.contains('hide'), items: r => r.querySelectorAll('#arrestBtns button') },
    { id: 'pause', root: () => $('pause'), on: r => r && r.classList.contains('show'), items: r => r.querySelectorAll('button') },
    { id: 'map', root: () => $('bigmap'), on: r => r && r.classList.contains('show'), items: r => r.querySelectorAll('#mapsearch, #mapme, #mapclose, #mapchips button, #mapnavgo, #mapzoom button, #maplistbody .mitem') }
  ];
  function active() {
    if (!SG.app || SG.app.state !== 'play') return null;
    if (SG.hud && SG.hud.menuOpen) return null;           // H.menu는 자체 방향키 처리
    for (const s of SCOPES) { const r = s.root(); if (s.on(r)) return { s, r }; }
    return null;
  }
  function list(a) { return [...a.s.items(a.r)].filter(vis); }
  function mark(e, keep) {
    if (cur && cur !== e) cur.classList.remove('kb');
    if (e && e.id === 'mapsearch') { try { e.focus(); } catch (x) { } }          // 검색창에 도착하면 바로 글자를 칠 수 있게
    cur = e; if (e) { e.classList.add('kb'); try { e.scrollIntoView({ block: 'nearest' }); } catch (x) { } }
  }
  function sound() { try { SG.audio && SG.audio.sfx && SG.audio.sfx('ui'); } catch (e) { } }
  const keyOf = e => e ? (e.dataset && (e.dataset.k || e.dataset.id) || e.id || '') : '';
  const pref = L => L.find(e => e.classList.contains('pri') || e.classList.contains('mitem')) || L[0] || null;
  function ensure(a) {
    const L = list(a);
    if (curScope !== a.s.id) { curScope = a.s.id; fresh = true; mark(pref(L)); }
    else if (fresh) { if (cur !== pref(L)) mark(pref(L)); }                 // 목록이 늦게 채워져도 첫 항목으로
    else if (!cur || !L.includes(cur)) { const same = curKey && L.find(e => keyOf(e) === curKey); mark(same || pref(L)); }   // 다시 그려진 줄은 같은 줄을 이어서 선택
    if (cur) curKey = keyOf(cur);
    return L;
  }
  function move(L, dir) {
    if (!cur) return;
    const c = cur.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2;
    let best = null, bs = 1e9;
    for (const e of L) {
      if (e === cur) continue; const r = e.getBoundingClientRect(), x = r.left + r.width / 2 - cx, y = r.top + r.height / 2 - cy;
      const along = dir === 'U' ? -y : dir === 'D' ? y : dir === 'L' ? -x : x, perp = dir === 'U' || dir === 'D' ? Math.abs(x) : Math.abs(y);
      if (along < 3) continue;
      const sc = along + perp * (dir === 'U' || dir === 'D' ? 1 : 2.5); if (sc < bs) { bs = sc; best = e; }
    }
    if (!best && (dir === 'U' || dir === 'D')) { const i = L.indexOf(cur); best = L[(i + (dir === 'D' ? 1 : L.length - 1)) % L.length]; }   // 끝에서 반대쪽으로
    if (best) { const ae = document.activeElement; if (ae && ae.id === 'mapsearch' && best.id !== 'mapsearch') ae.blur(); mark(best); sound(); }
  }
  const KEYS = { ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R' };
  window.addEventListener('keydown', e => {
    const a = active(); if (!a) return;
    const tag = document.activeElement && document.activeElement.tagName;
    const typing = tag === 'INPUT' || tag === 'TEXTAREA';
    if (typing) {
      const inp = document.activeElement, c0 = e.code;
      if (inp.id === 'mapsearch') {                       // 검색창: ↑↓로 결과 선택, Enter로 고르기, ←→는 글자 사이 이동
        const items = [...document.querySelectorAll('#maplistbody .mitem')].filter(vis);
        if (c0 === 'ArrowDown' || c0 === 'ArrowUp') {
          if (items.length) { let i = items.indexOf(cur); i = i < 0 ? 0 : (i + (c0 === 'ArrowDown' ? 1 : items.length - 1)) % items.length; fresh = false; mark(items[i], true); sound(); }
          e.preventDefault(); e.stopImmediatePropagation(); return;
        }
        if (c0 === 'Enter' || c0 === 'NumpadEnter') {
          const t = cur && cur.classList.contains('mitem') && items.includes(cur) ? cur : items[0];
          if (t) { sound(); t.click(); } inp.blur(); e.preventDefault(); e.stopImmediatePropagation(); return;
        }
        if ((c0 === 'ArrowRight' && inp.selectionStart === inp.value.length) || (c0 === 'ArrowLeft' && inp.selectionStart === 0)) {   // 글자 끝에서 한 번 더 누르면 옆 버튼으로
          const L2 = list(a); cur = inp; move(L2, c0 === 'ArrowRight' ? 'R' : 'L'); e.preventDefault(); e.stopImmediatePropagation(); return;
        }
        if (c0 !== 'ArrowLeft' && c0 !== 'ArrowRight' && c0 !== 'Escape' && c0 !== 'Home' && c0 !== 'End') fresh = true;   // 글자를 바꾸면 선택을 첫 결과로
        return;
      }
      if (c0 === 'ArrowDown' || c0 === 'Enter') { inp.blur(); e.preventDefault(); e.stopImmediatePropagation(); }
      return;
    }
    const L = ensure(a), c = e.code, H = SG.hud; if (KEYS[c] || c === 'Enter' || c === 'Space') fresh = false;
    if (a.s.id === 'map') {                              // 지도: WASD 이동, Q/E 확대·축소, X = 화면 중심을 목적지로, / = 검색
      const pan = { KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] }[c];
      if (pan) { H.mapPan(pan[0], pan[1]); e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (c === 'KeyE' || c === 'Equal' || c === 'NumpadAdd') { H.mapZoom(1.35); e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (c === 'KeyQ' || c === 'Minus' || c === 'NumpadSubtract') { H.mapZoom(1 / 1.35); e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (c === 'KeyX') { const w = H.mapCenterWorld(), Ec = SG.economy; if (Ec && Ec.pick) { Ec.pick(w.x, w.z, '지도에서 고른 곳', 7); sound(); H.toast('지도 중심을 목적지로 골랐어요 · 길안내 시작을 누르세요', 'ok'); } e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (c === 'Slash') { const q = $('mapsearch'); if (q) { q.focus(); } e.preventDefault(); e.stopImmediatePropagation(); return; }
    }
    if (KEYS[c]) {
      if ((c === 'ArrowLeft' || c === 'ArrowRight') && cur && cur.classList.contains('srow')) cur.click();   // 설정 줄: 좌우로 값 바꾸기
      else move(L, KEYS[c]);
      e.preventDefault(); e.stopImmediatePropagation(); return;
    }
    if ((c === 'Enter' || c === 'NumpadEnter' || c === 'Space') && cur) { sound(); const t = cur; e.preventDefault(); e.stopImmediatePropagation(); t.click(); }
  }, true);
  // 켜지는 순간 첫 버튼에 선택 표시
  setInterval(() => { const a = active(); if (!a) { if (cur) { cur.classList.remove('kb'); cur = null; curScope = null; } return; } ensure(a); }, 120);
})();
