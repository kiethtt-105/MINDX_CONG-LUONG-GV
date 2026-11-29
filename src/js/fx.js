/* Nhịp Ca — âm thanh nút bấm, hiệu ứng gợn sóng, thông tin bản quyền */
(() => {
  const B = CONFIG.BRAND;

  /* ── Bản quyền / thông tin app ── */
  const credit = '© ' + B.year + ' <b>' + esc(B.name) + '</b> · Design by <b>' + esc(B.author) + '</b> · v' + esc(B.version);
  const foot = $('appCredit');
  if (foot) foot.innerHTML = credit;
  const about = $('aboutLine');
  if (about) about.innerHTML = esc(B.tagline) + '<br>Thiết kế &amp; phát triển bởi <b>' + esc(B.author) + '</b><br>© ' + B.year + ' — phiên bản ' + esc(B.version) + '. Mọi quyền được bảo lưu.';
  const aName = $('aboutName');
  if (aName) aName.textContent = B.name;
  console.info('%c' + B.name + '%c  by ' + B.author, 'font-weight:700;color:#5b5bd6', 'color:#888');

  /* ── Âm thanh (tổng hợp bằng WebAudio, không cần file) ── */
  const KEY_ON = 'gv_snd', KEY_VOL = 'gv_snd_vol';
  const read = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } };
  let on = read(KEY_ON, '1') === '1';
  let vol = Math.min(100, Math.max(0, Number(read(KEY_VOL, '40')) || 0));
  let ctx = null, last = 0;

  const PEAK = 0.09; /* đỉnh âm lượng tối đa ở mức 100% — giữ nhỏ để không chói tai */
  const SOUNDS = {
    tap: [[880, 0.045, 'sine', 1]],
    toggle: [[660, 0.04, 'sine', 1], [990, 0.05, 'sine', 0.8]],
    ok: [[660, 0.06, 'sine', 1], [880, 0.06, 'sine', 0.9], [1320, 0.09, 'sine', 0.7]],
    del: [[320, 0.08, 'triangle', 1], [220, 0.1, 'triangle', 0.8]],
    nav: [[740, 0.05, 'sine', 0.9]]
  };

  function play(kind) {
    if (!on || vol <= 0) return;
    const now = performance.now();
    if (now - last < 35) return;
    last = now;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
      const master = (vol / 100) * PEAK;
      let t = ctx.currentTime;
      (SOUNDS[kind] || SOUNDS.tap).forEach(([f, d, type, g]) => {
        const o = ctx.createOscillator(), a = ctx.createGain();
        o.type = type;
        o.frequency.value = f;
        a.gain.setValueAtTime(0.0001, t);
        a.gain.exponentialRampToValueAtTime(master * g, t + 0.008);
        a.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.05);
        o.connect(a).connect(ctx.destination);
        o.start(t);
        o.stop(t + d + 0.08);
        t += d * 0.8;
      });
    } catch {}
  }
  window.playSound = play;

  const kindOf = el => {
    if (el.closest('.danger,#selDel,#fDel')) return 'del';
    if (el.closest('.btn.primary,#cfgSave,#rkApply')) return 'ok';
    if (el.closest('.bnav,.seg,.view-toggle,.pill,.chip')) return 'nav';
    return 'tap';
  };
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest && e.target.closest('button:not(:disabled),.pill,.chip,.cal-chip,.pk-d,.combo-list li');
    if (!b || e.target.closest('.ck,.switch')) return;
    play(kindOf(b));
  }, { passive: true });
  document.addEventListener('change', e => {
    if (e.target.matches && e.target.matches('input[type=checkbox]') && e.target.id !== 'sndOn') play(e.target.checked ? 'toggle' : 'tap');
  });

  /* Điều khiển trong Hồ sơ */
  const sw = $('sndOn'), rg = $('sndVol'), sv = $('sndVal');
  const showVol = () => { if (sv) sv.textContent = (on ? vol : 0) + '%'; };
  if (sw && rg) {
    sw.checked = on;
    rg.value = vol;
    rg.disabled = !on;
    showVol();
    sw.onchange = () => {
      on = sw.checked;
      rg.disabled = !on;
      showVol();
      try { localStorage.setItem(KEY_ON, on ? '1' : '0'); } catch {}
      if (on) play('ok');
    };
    rg.oninput = () => {
      vol = Number(rg.value);
      showVol();
      try { localStorage.setItem(KEY_VOL, String(vol)); } catch {}
    };
    rg.onchange = () => play('toggle');
  }

  /* ── Gợn sóng khi bấm ── */
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  document.addEventListener('pointerdown', e => {
    if (calm.matches) return;
    const el = e.target.closest && e.target.closest('.btn,.btn-sm,.btn-icon,.chip,.pill,.seg button,.bnav button,.ex-menu button,.keys-edit');
    if (!el) return;
    const r = el.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2;
    const s = document.createElement('span');
    s.className = 'fx-ripple';
    s.style.cssText = 'width:' + d + 'px;height:' + d + 'px;left:' + (e.clientX - r.left - d / 2) + 'px;top:' + (e.clientY - r.top - d / 2) + 'px';
    el.appendChild(s);
    setTimeout(() => s.remove(), 600);
  }, { passive: true });
})();
