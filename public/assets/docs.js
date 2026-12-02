(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  /* ---------- toast ---------- */
  const host = $('#toastHost');
  let toastTimer;
  function toast(msg) {
    host.innerHTML = `<div class="pd-toast pd-rise">${esc(msg)}<button type="button">OK</button></div>`;
    $('button', host).onclick = () => (host.innerHTML = '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (host.innerHTML = ''), 2200);
  }
  async function copy(text, label = 'Copied') {
    try { await navigator.clipboard.writeText(text); toast(label); }
    catch { toast('Copy failed: select and copy by hand'); }
  }

  /* ---------- swatches ---------- */
  $$('[data-swatches]').forEach((el) => {
    el.innerHTML = el.dataset.swatches.split('|').map((item) => {
      const [name, hex, use] = item.split(':');
      return `<button class="swatch" type="button" data-var="--${name}" data-hex="${hex}">
        <div class="swatch__chip" style="background:${hex}"></div>
        <div class="swatch__meta"><span class="swatch__name">--${name}</span><span class="swatch__hex">${hex.toUpperCase()}</span><span class="swatch__use">${use}</span></div></button>`;
    }).join('');
  });
  document.addEventListener('click', (e) => {
    const sw = e.target.closest('.swatch');
    if (sw) copy(`var(${sw.dataset.var})`, `var(${sw.dataset.var}) copied`);
  });

  /* ---------- stat figures ---------- */
  const figs = [
    ['Volume traded', '$3.63M', 'Over 4 epochs', [30, 55, 70, 100], true],
    ['Total impressions', '330K', 'Every applied post', [100, 80, 62, 45]],
    ['Paid to creators', '$1,974.83', 'Over 4 finalized epochs', [100, 60, 55, 50]],
    ['Creators', '44', 'Took part, of 48', [88, 100, 77, 63]],
    ['Posts counted', '207', 'Passed their check', [100, 84, 62, 52]],
  ];
  $('#figs').innerHTML = figs.map(([l, v, s, bars, brand]) => `
    <div class="stats-figure">
      <span class="stats-figure__label">${l}</span>
      <span class="stats-figure__value${brand ? ' stats-figure__value--brand' : ''}">${v}</span>
      <span class="stats-spark">${bars.map((h, i) => `<span class="stats-spark__bar is-on${i === bars.length - 1 ? ' is-live' : ''}" style="--h:${h}%"></span>`).join('')}</span>
      <span class="stats-figure__sub">${s}</span>
    </div>`).join('');

  /* ---------- timing steps ---------- */
  const steps = [20,35,15,60,75,95,52,38,30,62,44,28,40,55,24,36,48,30,22,34,46,40,58,62,68,30,18,72];
  const band = (i) => (i < 9 ? 'early' : i < 18 ? 'normal' : i < 26 ? 'late' : 'urgent');
  $('#steps').innerHTML = steps.map((h, i) => `<span class="stats-step stats-step--${band(i)}" style="--h:${h}%" title="${band(i)}: ${Math.round(h / 4)} posts"></span>`).join('');

  /* ---------- tiers ---------- */
  const tiers = [['s', '#1 to #2', 2, '$22.50'], ['a', '#3 to #4', 2, '$18.00'], ['b', '#5 to #6', 2, '$13.50'], ['c', '#7 to #9', 3, '$6.00'], ['d', '#10 to #12', 3, '$3.00'], ['e', '#13 to #23', 11, '$0.27–$2.72']];
  $('#tiers').innerHTML = tiers.map(([t, r, n, v]) => `
    <div class="pd-row" style="grid-template-columns:auto 1fr auto auto">
      <span class="pd-tier pd-tier--${t}">${t.toUpperCase()}</span>
      <span class="pd-mono" style="font-size:12px;color:var(--muted)">${r}</span>
      <span style="display:flex;gap:3px">${'<span class="tier-seat tier-seat--' + t + '"></span>'.repeat(n)}</span>
      <b class="pd-mono" style="font-size:13px;min-width:90px;text-align:right">${v}</b>
    </div>`).join('');

  /* ---------- history ---------- */
  const hist = [
    ['#4', '16 Nov to 22 Nov', '$150.00', '$345.74', '19 / 6'],
    ['#3', '9 Nov to 15 Nov', '$150.00', '$295.09', '23 / 8'],
    ['#2', '2 Nov to 8 Nov', '$200.00', '$290.65', '34 / 6'],
    ['#1', '26 Oct to 1 Nov', '$500.00', '$66.16', '31 / 10'],
    ['#0', '19 Oct to 25 Oct', '$500.00', '$180.10', '5 / 2', true],
  ];
  $('#hist').innerHTML = hist.map(([e, w, m, v, r, test]) => `
    <a class="pd-row hist-grid" href="#p-epoch" style="text-decoration:none">
      <b class="pd-mono" style="font-size:13px">${e}</b>
      <span class="pd-mono" style="font-size:12px;color:var(--muted)">${w}</span>
      <span class="num hide-sm">${m}</span><span class="num">${v}</span><span class="num hide-sm">${r}</span>
      <span style="display:grid;justify-items:end;gap:4px">${test ? '<span class="pd-pill pd-pill--new">Test epoch</span>' : ''}<span class="pd-pill pd-pill--muted">Finalized</span></span>
    </a>`).join('');

  /* ---------- interactions ---------- */
  $$('[data-tabs]').forEach((g) => g.addEventListener('click', (e) => {
    const b = e.target.closest('button, a');
    if (!b || !g.contains(b)) return;
    if (b.tagName === 'A') { e.preventDefault(); $$('a', g).forEach((a) => a.removeAttribute('aria-current')); b.setAttribute('aria-current', 'page'); return; }
    $$('button', g).forEach((x) => x.classList.toggle('is-active', x === b));
  }));
  $$('[data-seg]').forEach((g) => g.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    $$('button', g).forEach((x) => x.classList.toggle('is-active', x === b));
  }));
  $$('[data-choice]').forEach((g) => g.addEventListener('click', (e) => {
    const b = e.target.closest('.pd-choice'); if (!b) return;
    $$('.pd-choice', g).forEach((x) => x.classList.toggle('is-selected', x === b));
  }));

  // Copy demo HTML
  $$('[data-copy-demo]').forEach((btn) => btn.addEventListener('click', () => {
    const clone = btn.parentElement.cloneNode(true);
    clone.querySelectorAll('[data-copy-demo], h3').forEach((n) => n.remove());
    const html = clone.innerHTML.replace(/\n\s*\n/g, '\n').trim();
    copy(html, 'HTML copied');
  }));
  $$('[data-copy-text]').forEach((b) => b.addEventListener('click', () => copy(b.dataset.copyText, 'Referral code copied')));
  $$('[data-copy-code]').forEach((b) => b.addEventListener('click', () => copy(b.nextElementSibling.textContent, 'Code copied')));

  // Motion replay
  $$('[data-replay]').forEach((p) => p.addEventListener('click', () => {
    const ball = $('.ball', p);
    ball.style.animation = 'none';
    if (p.dataset.origin) ball.style.transformOrigin = p.dataset.origin;
    void ball.offsetWidth;
    ball.style.animation = p.dataset.replay;
  }));
  $$('[data-replay]').forEach((p) => p.click());

  // Modal
  const modal = $('#modal');
  let lastFocus;
  const open = () => { lastFocus = document.activeElement; modal.hidden = false; $('#closeModal').focus(); };
  const close = () => { modal.hidden = true; lastFocus && lastFocus.focus(); };
  $('#openModal').onclick = open;
  $('#closeModal').onclick = close;
  $$('[data-close]', modal).forEach((b) => (b.onclick = close));
  modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) close(); });
  $('#showToast').onclick = () => toast('Referral code copied');

  // Formula tooltips
  let tip;
  $$('.tex-term[data-tip]').forEach((t) => {
    t.tabIndex = 0;
    const show = () => {
      tip = document.createElement('div');
      tip.className = 'pd-tip';
      tip.textContent = t.dataset.tip;
      document.body.appendChild(tip);
      const r = t.getBoundingClientRect();
      const w = tip.offsetWidth;
      tip.style.left = Math.max(12, Math.min(window.innerWidth - w - 12, r.left + r.width / 2 - w / 2)) + 'px';
      tip.style.top = (r.top + window.scrollY - tip.offsetHeight - 10) + 'px';
    };
    const hide = () => { tip && tip.remove(); tip = null; };
    t.addEventListener('mouseenter', show); t.addEventListener('focus', show);
    t.addEventListener('mouseleave', hide); t.addEventListener('blur', hide);
  });

  // Lock: drop the gate cookie and reload into the lock page
  $('#lockBtn').onclick = () => {
    document.cookie = 'pk_gate=; Path=/; Max-Age=0; SameSite=Strict' + (location.protocol === 'https:' ? '; Secure' : '');
    location.reload();
  };

  // Mobile nav
  $('#menuBtn').onclick = () => document.body.classList.toggle('nav-open');
  $$('#side a').forEach((a) => a.addEventListener('click', () => document.body.classList.remove('nav-open')));

  // Scroll spy
  const links = new Map($$('#side a').map((a) => [a.getAttribute('href').slice(1), a]));
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      links.forEach((a) => a.classList.remove('is-active'));
      const a = links.get(en.target.id);
      if (a) { a.classList.add('is-active'); a.scrollIntoView({ block: 'nearest' }); }
    });
  }, { rootMargin: '-30% 0px -65% 0px' });
  links.forEach((_, id) => { const s = document.getElementById(id); if (s) spy.observe(s); });

  /* ---------- code blocks ---------- */
  $('#installCode').textContent = `<!-- 1. Fonts -->
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700&family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet">

<!-- 2. Kit -->
<link rel="stylesheet" href="pinsider-kit.css">

<!-- 3. Page -->
<body>
  <div class="pd-backdrop" aria-hidden="true"></div>
  <main style="position:relative;z-index:1">
    <div class="pd-card pd-card--focus">
      <span class="pd-pill">Epoch 4</span>
      <h2 class="pd-title">Momentum</h2>
      <div class="pd-stat">$150.00</div>
      <button class="pd-btn">Apply as a creator</button>
    </div>
  </main>
</body>`;

  $('#tokenCode').textContent = `:root {
  /* Surfaces */   --bg:#0b0b0d; --panel:#141518; --panel-2:#1b1c20; --line:#26272c; --line-2:#34363c;
  /* Text */       --text:#f4f4f6; --muted:#a0a3a7; --dim:#6c6f75;
  /* Brand */      --brand:#4d42fc; --brand-hover:#645aff; --brand-soft:#8077ff; --brand-tint:#bdb9ff; --brand-deep:#201c5c;
  /* Semantic */   --success:#17a781; --success-light:#5fd1b3; --error:#f03277; --warning:#f5c46b;
  /* Effects */    --ring:0 0 0 3px rgba(128,119,255,.28); --ease:cubic-bezier(.22,1,.36,1);
  /* Radius */     --r-xs:6px; --r-sm:8px; --r-md:12px; --r-lg:16px; --r-xl:22px; --r-full:999px;
  /* Type */       --font-sans:"Manrope",system-ui,sans-serif; --font-mono:"JetBrains Mono",ui-monospace,monospace;
}

/* Tailwind (v3) theme extension */
colors: {
  bg: "#0b0b0d", panel: "#141518", "panel-2": "#1b1c20", line: "#26272c", "line-2": "#34363c",
  text: "#f4f4f6", muted: "#a0a3a7", dim: "#6c6f75",
  brand: { DEFAULT: "#4d42fc", hover: "#645aff", soft: "#8077ff", tint: "#bdb9ff", deep: "#201c5c" },
  success: { DEFAULT: "#17a781", light: "#5fd1b3" }, error: "#f03277", warning: "#f5c46b",
},
borderRadius: { control: "12px", card: "22px" },
fontFamily: { sans: ["Manrope", "system-ui"], mono: ["JetBrains Mono", "monospace"] },`;
})();
