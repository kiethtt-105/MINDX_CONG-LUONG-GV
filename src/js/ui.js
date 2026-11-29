const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const DAYS = ['CN', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
const parseYmd = iso => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const fmtDate = iso => {
  const d = parseYmd(iso);
  return DAYS[d.getDay()] + ', ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1);
};
const fmtFull = iso => (iso ? iso.split('-').reverse().join('/') : '');
const addDays = (iso, n) => {
  const d = parseYmd(iso);
  d.setDate(d.getDate() + n);
  return ymd(d);
};
const daysBetween = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 864e5);
const monthLabel = ym => 'Tháng ' + Number(ym.slice(5, 7)) + '/' + ym.slice(0, 4);

let tPend = null;
function toast(m, o = {}) {
  const t = $('toast');
  clearTimeout(toast.h);
  if (tPend) {
    const p = tPend;
    tPend = null;
    p();
  }
  t.textContent = m;
  if (o.label) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toast-act';
    b.textContent = o.label;
    b.onclick = () => {
      if (!tPend) return;
      tPend = null;
      clearTimeout(toast.h);
      t.classList.remove('on', 'act');
      if (o.onAction) o.onAction();
    };
    t.appendChild(b);
  }
  t.classList.toggle('act', !!o.label);
  t.classList.add('on');
  tPend = o.onEnd || (o.label ? () => {} : null);
  toast.h = setTimeout(() => {
    t.classList.remove('on', 'act');
    if (tPend) {
      const p = tPend;
      tPend = null;
      p();
    }
  }, o.ms || 2600);
}

function showConfirm(msg, title = 'Xác nhận') {
  return new Promise(resolve => {
    $('confirmTitle').textContent = title;
    $('confirmMsg').textContent = msg;
    $('confirmDlg').showModal();
    $('confirmOk').focus();
    const done = v => {
      $('confirmDlg').close();
      $('confirmOk').onclick = null;
      $('confirmCancel').onclick = null;
      resolve(v);
    };
    $('confirmOk').onclick = () => done(true);
    $('confirmCancel').onclick = () => done(false);
  });
}

const floats = new Set();
const closeFloats = () => floats.forEach(f => f.close());

function Float(root, anchor, pop, { sameWidth = false } = {}) {
  const f = {
    pop,
    root,
    place() {
      const r = anchor.getBoundingClientRect();
      pop.style.width = sameWidth ? r.width + 'px' : '';
      const pw = pop.offsetWidth;
      const below = innerHeight - r.bottom - 12;
      const above = r.top - 12;
      pop.style.left = Math.max(8, Math.min(r.left, innerWidth - pw - 8)) + 'px';
      if (below >= Math.min(pop.scrollHeight, 300) || below >= above) {
        pop.style.top = r.bottom + 4 + 'px';
        pop.style.bottom = 'auto';
        pop.style.maxHeight = Math.max(160, Math.min(440, below)) + 'px';
      } else {
        pop.style.bottom = innerHeight - r.top + 4 + 'px';
        pop.style.top = 'auto';
        pop.style.maxHeight = Math.max(160, Math.min(440, above)) + 'px';
      }
    },
    open() {
      floats.forEach(x => x !== f && x.close());
      pop.hidden = false;
      root.classList.add('open');
      f.place();
    },
    close() {
      pop.hidden = true;
      root.classList.remove('open');
    }
  };
  floats.add(f);
  return f;
}

document.addEventListener('pointerdown', e => {
  floats.forEach(f => {
    if (!f.pop.hidden && !f.root.contains(e.target)) f.close();
  });
});
window.addEventListener('resize', () => floats.forEach(f => { if (!f.pop.hidden) f.place(); }));
window.addEventListener('scroll', e => {
  if (e.target.nodeType === 1 && e.target.closest('.pop')) return;
  closeFloats();
}, true);

function Combo(el, { placeholder = 'Chọn...', searchable = false, onChange = () => {} } = {}) {
  let opts = [], val = '', hl = -1, shown = [];
  el.classList.add('combo');
  el.innerHTML = '<button type="button" class="combo-btn"><span class="combo-label"></span><span class="combo-caret">▾</span></button>';
  const btn = el.firstElementChild;
  const label = btn.querySelector('.combo-label');
  const pop = document.createElement('div');
  pop.className = 'pop combo-pop';
  pop.hidden = true;
  pop.innerHTML = (searchable ? '<input class="combo-search" placeholder="Tìm..." autocomplete="off">' : '') + '<ul class="combo-list"></ul>';
  el.appendChild(pop);
  const list = pop.querySelector('.combo-list');
  const search = pop.querySelector('.combo-search');
  const fl = Float(el, btn, pop, { sameWidth: true });

  function paintLabel() {
    const o = opts.find(x => x.value === val);
    if (o && val !== '') {
      label.classList.remove('ph');
      label.innerHTML = esc(o.label) + (o.sub ? `<small>${esc(o.sub)}</small>` : '');
    } else {
      label.classList.add('ph');
      label.textContent = placeholder;
    }
  }

  function paint() {
    const q = search ? search.value.trim().toLowerCase() : '';
    shown = opts.filter(o => !q || (o.label + ' ' + (o.sub || '')).toLowerCase().includes(q));
    list.innerHTML = shown.length
      ? shown.map((o, i) => `<li data-i="${i}" class="${o.value === val ? 'sel' : ''}${i === hl ? ' hl' : ''}">${esc(o.label)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</li>`).join('')
      : '<li class="none">Không có kết quả</li>';
  }

  function open() {
    if (search) search.value = '';
    shown = opts;
    hl = Math.max(0, opts.findIndex(o => o.value === val));
    paint();
    fl.open();
    const s = list.querySelector('.sel');
    if (s) s.scrollIntoView({ block: 'nearest' });
    if (search && matchMedia('(pointer:fine)').matches) search.focus();
  }

  function pick(i) {
    const o = shown[i];
    if (!o) return;
    val = o.value;
    paintLabel();
    fl.close();
    btn.focus();
    onChange(val);
  }

  function move(d) {
    if (!shown.length) return;
    hl = (hl + d + shown.length) % shown.length;
    paint();
    const h = list.querySelector('.hl');
    if (h) h.scrollIntoView({ block: 'nearest' });
  }

  const key = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (pop.hidden) open();
      else move(e.key === 'ArrowDown' ? 1 : -1);
    } else if (e.key === 'Enter' && !pop.hidden) {
      e.preventDefault();
      pick(hl);
    } else if (e.key === 'Escape' && !pop.hidden) {
      e.preventDefault();
      e.stopPropagation();
      fl.close();
      btn.focus();
    }
  };

  btn.onclick = () => (pop.hidden ? open() : fl.close());
  btn.onkeydown = key;
  if (search) {
    search.onkeydown = key;
    search.oninput = () => {
      hl = 0;
      paint();
    };
  }
  list.onmousedown = e => {
    e.preventDefault();
    const li = e.target.closest('li[data-i]');
    if (li) pick(Number(li.dataset.i));
  };
  list.onmousemove = e => {
    const li = e.target.closest('li[data-i]');
    if (li && Number(li.dataset.i) !== hl) {
      hl = Number(li.dataset.i);
      list.querySelectorAll('li').forEach(x => x.classList.toggle('hl', x === li));
    }
  };

  paintLabel();
  return {
    setOptions(o) {
      opts = o;
      paintLabel();
      if (!pop.hidden) paint();
    },
    setValue(v) {
      val = v == null ? '' : v;
      paintLabel();
    },
    getValue: () => val,
    close: fl.close,
    reposition: fl.place
  };
}

const MONTHS = ['Th1', 'Th2', 'Th3', 'Th4', 'Th5', 'Th6', 'Th7', 'Th8', 'Th9', 'Th10', 'Th11', 'Th12'];
const WD = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const ICO_CAL = '<svg class="pick-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';
const ICO_CLOCK = '<svg class="pick-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';

function Pick(el, { mode = 'date', placeholder = '', clearable = false, onChange = () => {} } = {}) {
  const P = { onChange };
  const ph = placeholder || (mode === 'time' ? '--:--' : mode === 'month' ? 'Chọn tháng' : 'Chọn ngày');
  el.classList.add('pick');
  el.innerHTML = `<button type="button" class="combo-btn pick-btn"><span class="pick-label"></span>${mode === 'time' ? ICO_CLOCK : ICO_CAL}</button>`;
  const btn = el.firstElementChild;
  const label = btn.firstElementChild;
  const pop = document.createElement('div');
  pop.className = 'pop pick-pop pick-' + mode;
  pop.hidden = true;
  el.appendChild(pop);
  const fl = Float(el, btn, pop);
  let val = '', cur = new Date(), sub = 'days';

  const text = () => {
    if (!val) return '';
    if (mode === 'month') return 'Tháng ' + Number(val.slice(5)) + '/' + val.slice(0, 4);
    return mode === 'date' ? fmtFull(val) : val;
  };
  const paintLabel = () => {
    const t = text();
    label.textContent = t || ph;
    label.classList.toggle('ph', !t);
  };
  const commit = v => {
    val = v;
    paintLabel();
    P.onChange(val);
  };

  function renderDays() {
    const y = cur.getFullYear(), m = cur.getMonth();
    const lead = (new Date(y, m, 1).getDay() + 6) % 7;
    const t = ymd(new Date());
    let cells = '';
    for (let i = 0; i < 42; i++) {
      const d = new Date(y, m, i - lead + 1);
      const iso = ymd(d);
      cells += `<button type="button" data-d="${iso}" class="pk-d${d.getMonth() !== m ? ' out' : ''}${iso === t ? ' today' : ''}${iso === val ? ' sel' : ''}">${d.getDate()}</button>`;
    }
    pop.innerHTML = `<div class="pk-head"><button type="button" data-nav="-1" aria-label="Tháng trước">‹</button><button type="button" class="pk-title" data-sub="months">Tháng ${m + 1}, ${y}</button><button type="button" data-nav="1" aria-label="Tháng sau">›</button></div>`
      + `<div class="pk-wd">${WD.map(x => `<span>${x}</span>`).join('')}</div><div class="pk-days">${cells}</div>`
      + `<div class="pk-foot"><button type="button" data-today>Hôm nay</button>${clearable ? '<button type="button" data-clear>Xóa</button>' : ''}</div>`;
  }

  function renderMonths() {
    const y = cur.getFullYear(), m = cur.getMonth();
    const selY = val ? Number(val.slice(0, 4)) : 0, selM = val ? Number(val.slice(5, 7)) - 1 : -1;
    const nowM = new Date();
    pop.innerHTML = `<div class="pk-head"><button type="button" data-nav="-12" aria-label="Năm trước">‹</button><b class="pk-title static">${y}</b><button type="button" data-nav="12" aria-label="Năm sau">›</button></div>`
      + `<div class="pk-months">${MONTHS.map((n, i) => `<button type="button" data-m="${i}" class="${(mode === 'month' ? selY === y && selM === i : i === m) ? 'sel' : ''}${nowM.getFullYear() === y && nowM.getMonth() === i ? ' today' : ''}">${n}</button>`).join('')}</div>`
      + (mode === 'month' ? '<div class="pk-foot"><button type="button" data-today>Tháng này</button></div>' : '');
  }

  function renderTime() {
    const [h, m] = val ? val.split(':') : ['', ''];
    const hs = Array.from({ length: 24 }, (_, i) => pad(i));
    const ms = Array.from({ length: 12 }, (_, i) => pad(i * 5));
    if (m && !ms.includes(m)) {
      ms.push(m);
      ms.sort();
    }
    pop.innerHTML = `<input class="pk-ti" value="${esc(val)}" placeholder="HH:mm" maxlength="5" inputmode="numeric" autocomplete="off">`
      + `<div class="pk-cols"><div class="pk-col">${hs.map(x => `<button type="button" data-h="${x}" class="${x === h ? 'sel' : ''}">${x}</button>`).join('')}</div>`
      + `<div class="pk-col">${ms.map(x => `<button type="button" data-mi="${x}" class="${x === m ? 'sel' : ''}">${x}</button>`).join('')}</div></div>`;
    scrollCols();
  }

  function scrollCols() {
    pop.querySelectorAll('.pk-col').forEach((c, i) => {
      const s = c.querySelector('.sel');
      if (s) c.scrollTop = s.offsetTop - c.clientHeight / 2 + s.offsetHeight / 2;
      else if (i === 0) c.scrollTop = 7 * 36;
    });
  }

  const render = () => (mode === 'time' ? renderTime() : mode === 'month' || sub === 'months' ? renderMonths() : renderDays());

  pop.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.nav) {
      cur = new Date(cur.getFullYear(), cur.getMonth() + Number(d.nav), 1);
      render();
    } else if (d.sub) {
      sub = d.sub;
      render();
    } else if (d.d) {
      commit(d.d);
      fl.close();
    } else if (d.m !== undefined) {
      if (mode === 'month') {
        commit(cur.getFullYear() + '-' + pad(Number(d.m) + 1));
        fl.close();
      } else {
        cur = new Date(cur.getFullYear(), Number(d.m), 1);
        sub = 'days';
        render();
      }
    } else if (d.today !== undefined) {
      const n = new Date();
      commit(mode === 'month' ? n.getFullYear() + '-' + pad(n.getMonth() + 1) : ymd(n));
      fl.close();
    } else if (d.clear !== undefined) {
      commit('');
      fl.close();
    } else if (d.h !== undefined) {
      commit(d.h + ':' + (val ? val.slice(3) : '00'));
      renderTime();
    } else if (d.mi !== undefined) {
      commit((val ? val.slice(0, 2) : '08') + ':' + d.mi);
      fl.close();
    }
  };

  pop.onkeydown = e => {
    if (!e.target.matches('.pk-ti')) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      const m = e.target.value.trim().match(/^(\d{1,2}):?(\d{2})$/);
      if (m && Number(m[1]) < 24 && Number(m[2]) < 60) {
        commit(pad(m[1]) + ':' + m[2]);
        fl.close();
        btn.focus();
      } else e.target.select();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      fl.close();
      btn.focus();
    }
  };

  btn.onclick = () => {
    if (!pop.hidden) return fl.close();
    sub = 'days';
    cur = val && mode !== 'time' ? (mode === 'month' ? new Date(Number(val.slice(0, 4)), Number(val.slice(5, 7)) - 1, 1) : parseYmd(val)) : new Date();
    render();
    fl.open();
    if (mode === 'time') {
      scrollCols();
      if (matchMedia('(pointer:fine)').matches) pop.querySelector('.pk-ti').focus();
    }
  };
  btn.onkeydown = e => {
    if (e.key === 'Escape' && !pop.hidden) {
      e.preventDefault();
      e.stopPropagation();
      fl.close();
    }
  };

  P.setValue = v => {
    val = v || '';
    paintLabel();
  };
  P.getValue = () => val;
  P.close = fl.close;
  P.focus = () => btn.focus();
  el._p = P;
  paintLabel();
  return P;
}
