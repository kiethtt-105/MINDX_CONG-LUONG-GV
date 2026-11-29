/* Lịch sử ca + Đối soát bảng công HR (chỉ dùng khi HR gửi bảng công). Cấu hình ở config.js */
(() => {
  const C = CONFIG.RECON;
  const norm = s => String(s ?? '').normalize('NFC').trim().toLowerCase();
  const toMin = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); };
  const hm = (h, m) => pad(h) + ':' + pad(m || 0);
  const parseTime = s => { const m = String(s).match(/(\d{1,2})\s*[:h]\s*(\d{0,2})\s*(?:-|–|đến|to)\s*(\d{1,2})\s*[:h]?\s*(\d{0,2})/i); return m ? { start: hm(m[1], m[2]), end: hm(m[3], m[4]) } : null; };
  const parseOne = s => { const m = String(s).match(/(\d{1,2})\s*[:h]\s*(\d{0,2})/); return m ? hm(m[1], m[2]) : ''; };
  const parseDate = (s, y) => {
    s = String(s);
    let m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) return m[3] + '-' + pad(m[2]) + '-' + pad(m[1]);
    m = s.match(/(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0];
    m = s.match(/(\d{1,2})\/(\d{1,2})(?![\d/])/); return m ? y + '-' + pad(m[2]) + '-' + pad(m[1]) : '';
  };
  const num = v => Number(String(v ?? '').replace(/[^\d]/g, '')) || 0;

  function parseHr(text, y) {
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    if (lines.length < 2) throw new Error('Cần dán cả dòng tiêu đề + ít nhất 1 dòng dữ liệu');
    const sep = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ',';
    const cells = l => l.split(sep).map(x => x.trim().replace(/^"|"$/g, ''));
    const head = cells(lines[0]).map(norm), used = new Set(), idx = {};
    ['date', 'start', 'end', 'time', 'bu', 'type', 'salary'].forEach(k => {
      idx[k] = head.findIndex((h, i) => !used.has(i) && C.aliases[k].some(a => h === a || h.includes(a)));
      if (idx[k] >= 0) used.add(idx[k]);
    });
    if (idx.date < 0) throw new Error('Không thấy cột ngày — sửa tên cột trong config.js › RECON.aliases.date');
    return lines.slice(1).map(l => {
      const c = cells(l), date = parseDate(c[idx.date], y);
      if (!date) return null;
      const t = idx.start >= 0 ? { start: parseOne(c[idx.start]), end: idx.end >= 0 ? parseOne(c[idx.end]) : '' } : idx.time >= 0 ? parseTime(c[idx.time]) : null;
      return { date, start: t ? t.start : '', end: t ? t.end : '', bu: idx.bu >= 0 ? c[idx.bu] : '', type: idx.type >= 0 ? c[idx.type] : '', salary: idx.salary >= 0 ? num(c[idx.salary]) : 0 };
    }).filter(Boolean);
  }

  function compare(hr) {
    if (!hr.length) return [];
    const dates = hr.map(h => h.date).sort(), lo = dates[0], hi = dates[dates.length - 1];
    const pool = rows.filter(r => r.date >= lo && r.date <= hi), used = new Set(), out = [];
    hr.forEach(h => {
      const cand = pool.filter(r => !used.has(r.id) && r.date === h.date);
      let m = h.start ? cand.find(r => r.start === h.start) || cand.find(r => r.start && Math.abs(toMin(r.start) - toMin(h.start)) <= C.timeToleranceMin) : (cand.length === 1 ? cand[0] : null);
      if (!m) return out.push({ s: 'hr', h, why: ['HR có, sổ của bạn chưa có'] });
      used.add(m.id);
      const why = [];
      if (h.end && m.end && h.end !== m.end) why.push('Giờ kết thúc: HR ' + h.end + ' ≠ ' + m.end);
      if (h.bu && m.bu && !norm(h.bu).includes(norm(m.bu)) && !norm(m.bu).includes(norm(h.bu))) why.push('Cơ sở: HR ' + h.bu + ' ≠ ' + m.bu);
      if (h.salary && Math.abs(h.salary - m.salary) > C.salaryTolerance) why.push('Lương: HR ' + h.salary.toLocaleString('vi-VN') + ' ≠ ' + m.salary.toLocaleString('vi-VN') + ' (lệch ' + (h.salary - m.salary).toLocaleString('vi-VN') + ')');
      out.push({ s: why.length ? 'diff' : 'ok', h, m, why });
    });
    pool.filter(r => !used.has(r.id)).forEach(m => out.push({ s: 'mine', h: { date: m.date, start: m.start, end: m.end, bu: m.bu }, m, why: [m.cancel ? 'Ca cancel — HR không tính' : 'Sổ có, HR chưa tính'] }));
    return out.sort((a, b) => a.h.date.localeCompare(b.h.date) || (a.h.start || '').localeCompare(b.h.start || ''));
  }

  const dlg = document.createElement('dialog');
  dlg.className = 'rc';
  dlg.innerHTML = '<div class="rc-h"><h2>📒 Lịch sử & Đối soát công</h2><div class="seg" id="rcTabs"><button data-t="hist" class="on">Lịch sử ca</button><button data-t="recon">Đối soát HR</button></div><button class="btn-sm" id="rcSal"></button><button class="btn-sm" id="rcX">✕</button></div><div class="rc-b" id="rcBody"></div>';
  document.body.appendChild(dlg);
  const btn = document.createElement('button');
  btn.className = 'btn-icon'; btn.id = 'btnRecon'; btn.title = 'Lịch sử & Đối soát công'; btn.textContent = '📒';
  $('refresh').before(btn);

  let tab = 'hist', ym = '', result = [], hrText = '';
  const badge = { ok: ['s-ok', '✓ Khớp'], diff: ['s-diff', '⚠ Lệch'], hr: ['s-hr', '✗ Thiếu ở sổ'], mine: ['s-mine', '? Thừa ở sổ'] };

  function histView() {
    const list = rows.filter(r => r.date.startsWith(ym)).sort((a, b) => a.date.localeCompare(b.date) || (a.start || '').localeCompare(b.start || ''));
    const total = list.filter(r => !r.cancel || r.salary).reduce((s, r) => s + r.salary, 0), un = list.filter(r => !r.check).length;
    return `<div class="rc-row"><input type="month" id="rcMonth" value="${ym}"><div class="rc-sum"><b class="s-all">${list.length} ca</b><b class="s-ok">Lương ${mny(total)}</b><b class="s-diff">${un} chưa check</b></div></div>`
      + `<div class="scroll-x"><table><tr><th></th><th>Ngày</th><th>Giờ</th><th>Cơ sở</th><th>Loại</th><th>HV</th><th>Lương</th></tr>${list.map(r => `<tr data-s="${r.check ? 'ok' : ''}"><td><input type="checkbox" data-c="${esc(r.id)}" ${r.check ? 'checked' : ''}></td><td>${fmtDate(r.date)}</td><td>${esc(r.start)}–${esc(r.end)}</td><td>${esc(r.bu)}</td><td>${esc(r.type)}${r.cancel ? ' (cancel)' : ''}</td><td>${r.students || ''}</td><td>${mny(r.salary)}</td></tr>`).join('') || '<tr><td colspan="7">Chưa có ca trong tháng này</td></tr>'}</table></div>`;
  }

  function reconView() {
    const cnt = k => result.filter(x => x.s === k).length;
    const mineSum = result.filter(x => x.m && x.s !== 'mine').reduce((s, x) => s + x.m.salary, 0), hrSum = result.reduce((s, x) => s + (x.h.salary || 0), 0);
    return `<p>Dán bảng công HR gửi (copy từ Excel/Sheets, gồm dòng tiêu đề). Tên cột đọc theo <code>config.js › RECON.aliases</code>.</p><textarea id="rcText" placeholder="Ngày&#9;Giờ&#9;Cơ sở&#9;Lương">${esc(hrText)}</textarea><div class="rc-row"><button class="btn primary" id="rcRun">So sánh</button>${cnt('ok') ? '<button class="btn" id="rcCheck">✓ Check ' + cnt('ok') + ' ca khớp</button>' : ''}</div>`
      + (result.length ? `<div class="rc-sum"><b class="s-ok">Khớp ${cnt('ok')}</b><b class="s-diff">Lệch ${cnt('diff')}</b><b class="s-hr">Thiếu ở sổ ${cnt('hr')}</b><b class="s-mine">Thừa ở sổ ${cnt('mine')}</b>${hrSum ? `<b class="s-all">HR ${money(hrSum)} · Sổ ${money(mineSum)}</b>` : ''}</div>`
        + `<div class="scroll-x"><table><tr><th>Ngày</th><th>Giờ</th><th>Cơ sở</th><th>Kết quả</th><th>Chi tiết</th></tr>${result.map(x => `<tr data-s="${x.s}"><td>${fmtDate(x.h.date)}</td><td>${esc(x.h.start)}–${esc(x.h.end)}</td><td>${esc(x.h.bu)}</td><td><b class="${badge[x.s][0]}" style="padding:2px 9px;border-radius:99px">${badge[x.s][1]}</b></td><td>${x.why.map(esc).join('<br>')}</td></tr>`).join('')}</table></div>` : '');
  }

  function render() {
    document.querySelectorAll('#rcTabs button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
    $('rcSal').textContent = showSal ? '🙈 Ẩn lương' : '👁 Hiện lương';
    $('rcBody').innerHTML = tab === 'hist' ? histView() : reconView();
  }

  btn.onclick = () => { ym = ym || month; render(); dlg.showModal(); };
  $('rcX').onclick = () => dlg.close();
  $('rcSal').onclick = () => { toggleSal(); render(); };
  $('rcTabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) { tab = b.dataset.t; render(); } };
  dlg.onchange = e => {
    if (e.target.id === 'rcMonth' && e.target.value) { ym = e.target.value; render(); }
    else if (e.target.dataset.c) { setChecked([e.target.dataset.c], e.target.checked); render(); }
  };
  dlg.onclick = e => {
    if (e.target === dlg) return dlg.close();
    if (e.target.id === 'rcRun') {
      hrText = $('rcText').value;
      try { result = compare(parseHr(hrText, (ym || month).slice(0, 4))); if (!result.length) toast('Không đọc được dòng dữ liệu nào'); }
      catch (er) { result = []; toast(er.message, { ms: 4500 }); }
      render();
    } else if (e.target.id === 'rcCheck') {
      setChecked(result.filter(x => x.s === 'ok').map(x => x.m.id), true);
      toast('Đã check các ca khớp');
      render();
    }
  };
})();
