/* Âm thanh nút bấm (chỉnh trong Cài đặt), hiệu ứng gợn sóng, thông tin bản quyền */
(() => {
  const B = CONFIG.BRAND;

  /* ── Bản quyền / thông tin app ── */
  const credit = '© ' + B.year + ' <b>' + esc(B.full || B.name) + '</b> · Design by <b>' + esc(B.author) + '</b> · v' + esc(B.version);
  const foot = $('appCredit');
  if (foot) foot.innerHTML = credit;
  const about = $('aboutLine');
  if (about) about.innerHTML = esc(B.tagline) + '<br>Thiết kế &amp; phát triển bởi <b>' + esc(B.author) + '</b><br>© ' + B.year + ' — phiên bản ' + esc(B.version) + '. Mọi quyền được bảo lưu.';
  const aName = $('aboutName');
  if (aName) aName.textContent = (B.full || B.name) + ' (' + B.name + ')';

  /* ── Âm thanh: tổng hợp bằng WebAudio, mọi lựa chọn nằm ở trang Cài đặt ── */
  const SKEY = 'gv_snd_cfg';
  const GROUPS = [['tap', 'Bấm nút'], ['nav', 'Chuyển trang, đổi kiểu xem'], ['ok', 'Lưu, xác nhận'], ['check', 'Tick ô check'], ['del', 'Xóa']];
  /* mỗi nốt: [tần số Hz, độ dài giây, dạng sóng, độ to 0-1] */
  const STYLES = {
    soft: { label: 'Nhẹ', s: {
      tap: [[880, 0.05, 'sine', 1]], nav: [[740, 0.06, 'sine', 1]], check: [[660, 0.05, 'sine', 1], [990, 0.06, 'sine', 0.9]],
      ok: [[660, 0.07, 'sine', 1], [880, 0.07, 'sine', 1], [1320, 0.1, 'sine', 0.9]], del: [[320, 0.09, 'triangle', 1], [220, 0.12, 'triangle', 1]] } },
    wood: { label: 'Gõ gỗ', s: {
      tap: [[420, 0.03, 'triangle', 1.2]], nav: [[520, 0.03, 'triangle', 1.2]], check: [[460, 0.03, 'triangle', 1.2], [620, 0.04, 'triangle', 1.2]],
      ok: [[520, 0.04, 'triangle', 1.2], [700, 0.05, 'triangle', 1.2]], del: [[260, 0.06, 'triangle', 1.3], [190, 0.08, 'triangle', 1.3]] } },
    bell: { label: 'Chuông', s: {
      tap: [[1320, 0.1, 'sine', 0.9], [1980, 0.08, 'sine', 0.35]], nav: [[1175, 0.1, 'sine', 0.9]], check: [[1047, 0.08, 'sine', 0.9], [1568, 0.12, 'sine', 0.8]],
      ok: [[1047, 0.09, 'sine', 0.9], [1319, 0.09, 'sine', 0.9], [1760, 0.16, 'sine', 0.8]], del: [[523, 0.14, 'sine', 1], [392, 0.18, 'sine', 1]] } },
    retro: { label: 'Điện tử', s: {
      tap: [[1000, 0.04, 'square', 0.45]], nav: [[800, 0.04, 'square', 0.45]], check: [[800, 0.04, 'square', 0.45], [1200, 0.05, 'square', 0.45]],
      ok: [[600, 0.05, 'square', 0.45], [900, 0.05, 'square', 0.45], [1400, 0.08, 'square', 0.45]], del: [[300, 0.07, 'square', 0.5], [150, 0.1, 'square', 0.5]] } }
  };
  const GROUP_OF = { tap: 'tap', nav: 'nav', ok: 'ok', del: 'del', toggle: 'check' };
  const PEAK = 0.5; /* đỉnh âm lượng ở mức 100% — chỉnh bằng thanh trượt */

  const DEF = { on: true, vol: 60, style: 'soft', groups: { tap: true, nav: true, ok: true, check: true, del: true } };
  function load() {
    const cfg = { ...DEF, groups: { ...DEF.groups } };
    try {
      const saved = JSON.parse(localStorage.getItem(SKEY) || 'null');
      if (saved) {
        if (typeof saved.on === 'boolean') cfg.on = saved.on;
        if (Number.isFinite(saved.vol)) cfg.vol = Math.min(100, Math.max(0, saved.vol));
        if (STYLES[saved.style]) cfg.style = saved.style;
        Object.keys(cfg.groups).forEach(k => { if (saved.groups && typeof saved.groups[k] === 'boolean') cfg.groups[k] = saved.groups[k]; });
      }
    } catch {}
    return cfg;
  }
  const cfg = load();
  const save = () => { try { localStorage.setItem(SKEY, JSON.stringify(cfg)); } catch {} };

  let ctx = null, last = 0;
  function schedule(kind) {
    const notes = (STYLES[cfg.style].s[kind]) || STYLES[cfg.style].s.tap;
    const master = (cfg.vol / 100) * PEAK;
    let t = ctx.currentTime + 0.01;
    notes.forEach(([f, d, type, g]) => {
      const o = ctx.createOscillator(), a = ctx.createGain();
      o.type = type;
      o.frequency.value = f;
      a.gain.setValueAtTime(0.0001, t);
      a.gain.exponentialRampToValueAtTime(Math.max(0.0002, master * g), t + 0.006);
      a.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.06);
      o.connect(a).connect(ctx.destination);
      o.start(t);
      o.stop(t + d + 0.09);
      t += d * 0.85;
    });
  }
  function play(kind, force) {
    const grp = GROUP_OF[kind] || 'tap';
    if (!force && (!cfg.on || cfg.vol <= 0 || !cfg.groups[grp])) return;
    const now = performance.now();
    if (!force && now - last < 35) return;
    last = now;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      (ctx.state === 'suspended' ? ctx.resume() : Promise.resolve()).then(() => schedule(kind)).catch(() => {});
    } catch {}
  }
  window.playSound = play;

  const kindOf = el => {
    if (el.closest('.danger,#selDel,#fDel')) return 'del';
    if (el.closest('.btn.primary,#cfgSave,#rkApply')) return 'ok';
    if (el.closest('.bnav,.more-menu,.seg,.view-toggle,.pill,.chip')) return 'nav';
    return 'tap';
  };
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest && e.target.closest('button:not(:disabled),.pill,.chip,.cal-chip,.pk-d,.combo-list li');
    if (!b || e.target.closest('.ck,.switch')) return;
    play(kindOf(b));
  }, { passive: true });
  document.addEventListener('change', e => {
    if (e.target.matches && e.target.matches('input[type=checkbox]') && !e.target.closest('#sndCard')) play(e.target.checked ? 'toggle' : 'tap');
  });

  /* ── Điều khiển trong Cài đặt › Âm thanh ── */
  const sw = $('sndOn'), rg = $('sndVol'), sv = $('sndVal'), stylesBox = $('sndStyle'), groupsBox = $('sndGroups'), testBtn = $('sndTest'), hint = $('sndHint');
  if (sw && rg) {
    const paint = () => {
      sw.checked = cfg.on;
      rg.value = cfg.vol;
      sv.textContent = (cfg.on ? cfg.vol : 0) + '%';
      [rg, testBtn].forEach(x => { x.disabled = !cfg.on; });
      stylesBox.querySelectorAll('button').forEach(b => { b.disabled = !cfg.on; });
      groupsBox.querySelectorAll('input').forEach(i => { i.disabled = !cfg.on; });
      stylesBox.querySelectorAll('button').forEach(b => {
        const on = b.dataset.s === cfg.style;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on);
      });
      hint.textContent = cfg.on && cfg.vol === 0 ? 'Âm lượng đang là 0%' : '';
    };
    stylesBox.innerHTML = Object.entries(STYLES).map(([k, v]) => '<button type="button" class="pill" data-s="' + k + '">' + esc(v.label) + '</button>').join('');
    groupsBox.innerHTML = GROUPS.map(([k, l]) => '<label class="switch"><input type="checkbox" data-g="' + k + '"' + (cfg.groups[k] ? ' checked' : '') + '><span class="slider"></span><span>' + esc(l) + '</span></label>').join('');
    paint();
    sw.onchange = () => { cfg.on = sw.checked; save(); paint(); if (cfg.on) play('ok'); };
    rg.oninput = () => { cfg.vol = Number(rg.value); sv.textContent = cfg.vol + '%'; };
    rg.onchange = () => { save(); paint(); play('nav'); };
    stylesBox.onclick = e => {
      const b = e.target.closest('[data-s]');
      if (!b) return;
      cfg.style = b.dataset.s;
      save();
      paint();
      play('ok');
    };
    groupsBox.onchange = e => {
      const g = e.target.dataset.g;
      if (!g) return;
      cfg.groups[g] = e.target.checked;
      save();
      if (e.target.checked) play(g === 'check' ? 'toggle' : g);
    };
    /* nghe thử lần lượt từng nhóm */
    testBtn.onclick = () => {
      ['tap', 'nav', 'toggle', 'ok', 'del'].forEach((k, i) => setTimeout(() => play(k, true), i * 380));
    };
  }

  /* ── Gợn sóng khi bấm ── */
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  document.addEventListener('pointerdown', e => {
    if (calm.matches) return;
    const el = e.target.closest && e.target.closest('.btn,.btn-sm,.btn-icon,.chip,.pill,.seg button,.keys-edit');
    if (!el) return;
    const r = el.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2;
    const s = document.createElement('span');
    s.className = 'fx-ripple';
    s.style.cssText = 'width:' + d + 'px;height:' + d + 'px;left:' + (e.clientX - r.left - d / 2) + 'px;top:' + (e.clientY - r.top - d / 2) + 'px';
    el.appendChild(s);
    setTimeout(() => s.remove(), 600);
  }, { passive: true });
})();
