// 메인 메뉴: 플레이 / 조작법 / 설정 / 크레딧 (키보드 ↑↓ Enter Esc + 마우스)
(function () {
  const SG = window.SG, $ = id => document.getElementById(id), root = $('tmenu'); if (!root) return;
  const KEYS = [['W A S D', '이동'], ['Shift', '달리기'], ['Space', '점프 · 핸드브레이크'], ['F', '차량 타기·내리기·탈취'], ['H', '경적'], ['C', '시점 전환'], ['M', '지도'], ['N', '라디오'], ['Q', '권총 꺼내기'], ['우클릭 / 좌클릭', '조준 / 발사'], ['R', '장전 (차량에서는 도로 복귀)'], ['G', '응급 키트'], ['E', 'ATM·강도·카센터·장물'], ['Y', '옷 갈아입기'], ['K', '조작 도움말'], ['P · Esc', '일시정지']];
  const VN = ['끔', '보통', '크게'];
  let sel = 0, mode = 'main', loading = false, setSel = 0;
  const items = () => (SG.missions && SG.missions.hasSave && SG.missions.hasSave()) ? ['이어하기', '새로 시작', '조작법', '설정', '크레딧'] : ['시작하기', '조작법', '설정', '크레딧'];
  const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h !== undefined) e.innerHTML = h; return e; };
  function render() {
    root.textContent = '';
    if (mode === 'main') {
      items().forEach((n, i) => { const d = el('div', 'ti2' + (i === sel ? ' sel' : ''), n); d.onmouseenter = () => { sel = i; for (const x of root.children) x.classList.toggle('sel', x === d); }; d.onclick = () => act(i); root.appendChild(d); });
      return;
    }
    const p = el('div', 'tpanel');
    if (mode === 'confirm') { p.innerHTML = '<h3>새 게임</h3><div>저장된 진행도(위치, 현금, 은행, 전과, 범죄 프로필)가 지워지고 처음부터 시작해요. 되돌릴 수 없어요.</div>'; const y = el('div', 'ti2', '지우고 새로 시작'); y.style.marginTop = '12px'; y.onclick = () => { if (SG.economy) SG.economy.reset(); mode = 'main'; sel = 0; render(); play(); }; p.appendChild(y); }
    if (mode === 'keys') p.innerHTML = '<h3>조작법</h3>' + KEYS.map(k => '<div><kbd>' + k[0] + '</kbd>' + k[1] + '</div>').join('');
    if (mode === 'set') { p.innerHTML = '<h3>설정</h3>'; const box = el('div', 'srows'); p.appendChild(box); const draw = () => { SG.hud.renderSettings(box); const rows = box.children; if (rows[setSel]) rows[setSel].classList.add('sel'); }; draw(); box._draw = draw; }
    if (mode === 'credit') p.innerHTML = '<h3>크레딧</h3><div>제작: 김주언</div><div>원작: 「빨리빨리 서울」 ep08 · wonjangCoding (wonjangcloud9/ai-game-battle) — 수정·재배포 허락을 받아 만든 포크</div><div>지도: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> · ODbL</div><div>지형: AWS Terrarium</div><div style="margin-top:8px;color:#aab6c2;font-size:12px">게임 속 인물·판결·수치는 가상입니다. 상호는 실제 이름을 글자로만 사용했으며 해당 업체와 무관합니다.</div>';
    const back = el('div', 'ti2', '돌아가기'); back.style.marginTop = '10px'; back.onclick = () => { mode = 'main'; render(); };
    root.appendChild(p); root.appendChild(back);
  }
  function cycle() { const s = SG.hud.settings[setSel]; if (s) SG.hud.cycleSet(s.k); setTimeout(render, s && s.act ? 200 : 0); }
  function act(i) {
    const n = items()[i];
    if (n === '이어하기' || n === '시작하기') return play();
    mode = { '새로 시작': 'confirm', '조작법': 'keys', '설정': 'set', '크레딧': 'credit' }[n]; render();
  }
  function play() {
    if (loading || !SG.app || SG.app.state !== 'title') return; loading = true;
    const l = $('tload'); l.classList.add('on');
    setTimeout(() => { SG.app.start(!!(SG.missions && SG.missions.hasSave && SG.missions.hasSave())); loading = false; l.classList.remove('on'); mode = 'main'; render(); }, 850);
  }
  window.addEventListener('keydown', e => {
    if (!SG.app || SG.app.state !== 'title' || loading) return;
    const c = e.code;
    if (mode === 'main') {
      if (c === 'ArrowDown') { sel = (sel + 1) % items().length; render(); e.preventDefault(); }
      else if (c === 'ArrowUp') { sel = (sel + items().length - 1) % items().length; render(); e.preventDefault(); }
      else if (c === 'Enter' || c === 'NumpadEnter' || c === 'Space') { act(sel); e.preventDefault(); }
    } else {
      if (c === 'Escape' || c === 'Backspace') { mode = 'main'; render(); e.preventDefault(); }
      else if (mode === 'set' && c === 'ArrowDown') { setSel = (setSel + 1) % SG.hud.settings.length; render(); e.preventDefault(); }
      else if (mode === 'set' && c === 'ArrowUp') { setSel = (setSel + SG.hud.settings.length - 1) % SG.hud.settings.length; render(); e.preventDefault(); }
      else if (mode === 'set' && (c === 'Enter' || c === 'ArrowRight' || c === 'ArrowLeft' || c === 'Space')) { cycle(); e.preventDefault(); }
    }
  });
  render();
  setInterval(() => { if (mode === 'main' && !loading && root.children.length !== items().length) { sel = Math.min(sel, items().length - 1); render(); } }, 300);
})();
