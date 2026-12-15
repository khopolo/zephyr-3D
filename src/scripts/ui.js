// Site-wide interactions: dropdown nav, mobile menu, search, contact form, card tilt.
// Pages are real routes now, so there's no product modal. Catalogue data for search is embedded by Base.astro.

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---- dialogs (search + portal) ----
let last = null;
const open = (o) => { last = document.activeElement; o.classList.add('show'); o.querySelector('input,button')?.focus(); };
const close = () => { document.querySelectorAll('.ov.show').forEach((o) => o.classList.remove('show')); last?.focus(); };

// Keep Tab focus inside an open dialog.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab') return;
  const ov = document.querySelector('.ov.show');
  if (!ov) return;
  const f = [...ov.querySelectorAll('a[href],button,input,select,textarea')].filter((el) => !el.disabled && el.offsetParent);
  if (!f.length) return;
  const first = f[0], lastEl = f[f.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); }
  else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
});

// ---- account icon: go to My account when a session is stored (no Supabase download needed for this) ----
const signedIn = [localStorage, sessionStorage].some((s) => Object.keys(s).some((k) => /^sb-.+-auth-token$/.test(k)));
const abtn = $('#abtn');
if (signedIn && abtn) { abtn.href = '/account/'; abtn.setAttribute('aria-label', 'My account'); abtn.classList.add('in'); }

// ---- menu ----
const menu = $('#menu'), bg = $('#burger');
function closeMenu() { menu?.classList.remove('open'); bg?.setAttribute('aria-expanded', 'false'); }
bg?.addEventListener('click', () => { const on = menu.classList.toggle('open'); bg.setAttribute('aria-expanded', on); });

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-close]')) { close(); return; }
  if (e.target.classList.contains('ov')) close();
  const dd = e.target.closest('.menu>li>button');
  document.querySelectorAll('.menu>li.open').forEach((li) => {
    if (!dd || li !== dd.parentElement) { li.classList.remove('open'); li.firstElementChild.setAttribute('aria-expanded', 'false'); }
  });
  if (dd) { const li = dd.parentElement; const on = li.classList.toggle('open'); dd.setAttribute('aria-expanded', on); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { close(); closeMenu(); } });

// ---- search ----
let IDX = [];
try { IDX = JSON.parse($('#search-index')?.textContent || '[]'); } catch { IDX = []; }
function render(q) {
  q = q.trim().toLowerCase();
  const r = IDX.filter((i) => !q || `${i.n} ${i.s} ${i.k}`.toLowerCase().includes(q)).slice(0, 12);
  $('#res').innerHTML = r.length
    ? r.map((i) => `<a href="${esc(i.h)}"><b>${esc(i.n)}</b> <span style="color:var(--mut)">— ${esc(i.s)}</span> <small class="kind">${esc(i.k)}</small></a>`).join('')
    : `<p style="color:var(--mut)">No results for “${esc(q)}”.</p>`;
}
$('#sbtn')?.addEventListener('click', () => { open($('#sov')); render(''); });
$('#q')?.addEventListener('input', (e) => render(e.target.value));
$('#q')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const a = $('#res a'); if (a) location.href = a.href; } });

// ---- contact form: ?topic= preselect; submitting opens the visitor's email app with the message filled in ----
const topic = new URLSearchParams(location.search).get('topic');
const sel = $('#topic');
if (sel && topic) {
  if (![...sel.options].some((o) => o.text === topic)) sel.add(new Option(topic));
  sel.value = topic;
}
$('#cform')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target, to = 'info@zephyrconsulting.co.za';
  const name = f.n.value.trim();
  const body = `${f.m.value.trim()}\n\nName: ${name}\nEmail: ${f.e.value.trim()}\nInterested in: ${f.t.value}`;
  const href = `mailto:${to}?subject=${encodeURIComponent(`Website request: ${f.t.value}`)}&body=${encodeURIComponent(body.replace(/\n/g, '\r\n'))}`;
  // The message isn't sent until the visitor sends the email, so say so and keep what they typed.
  const ok = $('#ok'), link = document.createElement('a');
  link.href = href; link.textContent = to; link.style.textDecoration = 'underline';
  ok.replaceChildren(`Thanks, ${name.split(' ')[0]}. Please press Send in your email app to finish. If it didn't open, email us at `, link, '.');
  ok.style.display = 'block';
  location.href = href;
});

// ---- card tilt (fine pointer + motion allowed) ----
if (matchMedia('(hover: hover) and (pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.querySelectorAll('.pc').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      card.style.setProperty('--ry', `${(px - 0.5) * 14}deg`);
      card.style.setProperty('--rx', `${(0.5 - py) * 12}deg`);
      card.style.setProperty('--gx', `${px * 100}%`);
      card.style.setProperty('--gy', `${py * 100}%`);
      card.classList.add('tilt');
    });
    card.addEventListener('pointerleave', () => card.classList.remove('tilt'));
  });
}
