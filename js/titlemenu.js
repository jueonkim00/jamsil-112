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
    if (mode === 'confirm') { p.innerHTML = '<h3>새 게임</h3><div>저장된 진행도(위치, 현금, 은행, 전과, 범죄 프로필)가 지워지고 처음부터 시작해요. 되돌릴 수 없어요.</div>'; const y = el('div', 'ti2' + (setSel === 0 ? ' sel' : ''), '지우고 새로 시작'); y.style.marginTop = '12px'; y.onclick = confirmYes; p.appendChild(y); }
    if (mode === 'keys') p.innerHTML = '<h3>조작법</h3>' + KEYS.map(k => '<div><kbd>' + k[0] + '</kbd>' + k[1] + '</div>').join('');
    if (mode === 'set') { p.innerHTML = '<h3>설정</h3>'; const box = el('div', 'srows'); p.appendChild(box); const draw = () => { SG.hud.renderSettings(box); const rows = box.children; if (rows[setSel]) rows[setSel].classList.add('sel'); }; draw(); box._draw = draw; }
    if (mode === 'credit') p.innerHTML = '<h3>크레딧</h3><div>제작: 김주언</div><div>원작: 「빨리빨리 서울」 ep08 · wonjangCoding (wonjangcloud9/ai-game-battle) — 수정·재배포 허락을 받아 만든 포크</div><div>지도: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> · ODbL</div><div>지형: AWS Terrarium</div><div style="margin-top:8px;color:#aab6c2;font-size:12px">게임 속 인물·판결·수치는 가상입니다. 상호는 실제 이름을 글자로만 사용했으며 해당 업체와 무관합니다.</div>';
    const back = el('div', 'ti2' + (setSel === subCount() - 1 ? ' sel' : ''), '돌아가기 <small style="opacity:.6;font-weight:500">Enter · Esc</small>'); back.style.marginTop = '10px'; back.onclick = goMain;
    root.appendChild(p); root.appendChild(back);
  }
  const subCount = () => mode === 'set' ? SG.hud.settings.length + 1 : mode === 'confirm' ? 2 : 1;   // 마지막 칸은 항상 '돌아가기'
  function goMain() { mode = 'main'; render(); }
  function confirmYes() { if (SG.economy) SG.economy.reset(); mode = 'main'; sel = 0; render(); play(); }
  function cycle() { const s = SG.hud.settings[setSel]; if (s) SG.hud.cycleSet(s.k); setTimeout(render, s && s.act ? 200 : 0); }
  function act(i) {
    const n = items()[i];
    if (n === '이어하기' || n === '시작하기') return play();
    mode = { '새로 시작': 'confirm', '조작법': 'keys', '설정': 'set', '크레딧': 'credit' }[n]; setSel = 0; render();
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
      const n = subCount(), isBack = setSel === n - 1;
      if (c === 'Escape' || c === 'Backspace' || (c === 'ArrowLeft' && mode !== 'set')) { goMain(); e.preventDefault(); }
      else if (c === 'ArrowDown') { setSel = (setSel + 1) % n; render(); e.preventDefault(); }
      else if (c === 'ArrowUp') { setSel = (setSel + n - 1) % n; render(); e.preventDefault(); }
      else if (c === 'Enter' || c === 'NumpadEnter' || c === 'Space') {
        if (isBack) goMain(); else if (mode === 'confirm') confirmYes(); else if (mode === 'set') cycle();
        e.preventDefault();
      }
      else if (mode === 'set' && !isBack && (c === 'ArrowRight' || c === 'ArrowLeft')) { cycle(); e.preventDefault(); }
    }
  });

  // ---------- 내 프로필 카드 (왼쪽): 캐릭터 + 현금·은행·벌점 등 ----------
  const won = n => '₩' + Math.round(n).toLocaleString('ko-KR');
  const rd = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const hex = n => '#' + ('000000' + n.toString(16)).slice(-6);
  const card = el('div', 'tprofile'); card.id = 'tprofile'; $('title').appendChild(card);
  function avatar(shirt, pants) {
    const c = document.createElement('canvas'); c.width = 96; c.height = 150; c.className = 'tavatar';
    const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
    const R = (col, a, b, w, h) => { x.fillStyle = col; x.fillRect(a, b, w, h); };
    const skin = '#e8b88f', hair = '#1a1512', shade = 'rgba(0,0,0,.16)';
    R('rgba(0,0,0,.28)', 20, 138, 56, 7);                       // 바닥 그림자
    R(pants, 28, 84, 17, 50); R(pants, 51, 84, 17, 50); R(shade, 45, 84, 6, 50);   // 다리
    R('#14161c', 26, 128, 20, 8); R('#14161c', 50, 128, 20, 8);   // 신발
    R(shirt, 24, 40, 48, 46); R(shade, 24, 76, 48, 10);          // 몸통
    R(shirt, 10, 42, 14, 40); R(shirt, 72, 42, 14, 40); R(shade, 10, 42, 3, 40); R(skin, 10, 80, 14, 10); R(skin, 72, 80, 14, 10);   // 팔·손
    R(skin, 30, 6, 36, 36); R(hair, 30, 4, 36, 12); R(hair, 28, 8, 4, 18); R(hair, 64, 8, 4, 18);   // 머리
    R('#1a1512', 38, 24, 5, 6); R('#1a1512', 54, 24, 5, 6); R('#b5735a', 43, 34, 10, 3);   // 눈·입
    return c;
  }
  function refreshProfile() {
    const s = rd('jamsil112-save-v1'), l = rd('jamsil112-law-v1'), j = rd('jamsil112-jobs-v1'), Ec = SG.economy;
    const out = Ec && Ec.outfits ? Ec.outfits[((s && s.outfit | 0) || 0) % Ec.outfits.length] : [0xd9a21c, 0x27324c];
    const money = s ? s.money | 0 : 100000, bank = s ? s.bank | 0 : 0, homes = s && s.homes ? Object.keys(s.homes).length : 0;
    const rank = Ec && Ec.rankFor ? Ec.rankFor(s ? +s.pts || 0 : 0, !!(s && s.irr)) : '';
    const day = s && typeof s.tod === 'number' ? (s.day | 0) + 1 : 1, hh = s && typeof s.tod === 'number' ? Math.floor(s.tod) : 17, mm = s && typeof s.tod === 'number' ? Math.floor((s.tod - hh) * 60) : 24;
    const key = [money, bank, homes, rank, out[0], l && l.pts, j && j.done, day, hh].join('|');
    if (card._key === key) return; card._key = key;
    const row = (a, b) => '<div><span>' + a + '</span><b>' + b + '</b></div>';
    card.textContent = '';
    const top = el('div', 'tp-top'); top.appendChild(avatar(hex(out[0]), hex(out[1])));
    top.appendChild(el('div', 'tp-id', '<small>플레이어</small><strong>김주언</strong><em>' + (s ? day + '일차 · ' + hh + ':' + (mm < 10 ? '0' : '') + mm : '새 게임') + '</em>'));
    card.appendChild(top);
    card.appendChild(el('div', 'tp-rows', row('현금', won(money)) + row('은행', won(bank)) + row('내 집', homes + ' / 3') + row('범죄 프로필', rank || '-') + row('벌점', (l && l.pts | 0) + '점') + (j && j.done ? row('알바', j.done + '회') : '')));
  }
  render(); refreshProfile();
  setInterval(() => { if (SG.app && SG.app.state === 'title') refreshProfile(); }, 700);
  setInterval(() => { if (mode === 'main' && !loading && root.children.length !== items().length) { sel = Math.min(sel, items().length - 1); render(); } }, 300);
})();
