// Site-wide interactions (ported from v0): dropdown nav, mobile menu, product modal,
// search, portal stub, contact form, active-section highlighting.
import { products, services, productIcon } from '../data/site.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---- dialogs ----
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

const showP = (id) => {
  const p = products.find((x) => x.id === id);
  if (!p) return;
  $('#pbody').innerHTML = `${productIcon(p, '-m')}<h3 id="pt">${p.n}</h3><p style="color:var(--cyan);margin:0 0 10px">${p.t}</p><p>${p.d}</p><ul>${p.f.map((x) => `<li>${x}</li>`).join('')}</ul><a class="btn p" href="/#contact" data-close data-topic="${p.n}">Get ${p.n} <svg aria-hidden="true"><use href="#arr"/></svg></a>`;
  open($('#pov'));
};

const setTopic = (t) => {
  const s = $('#topic');
  if (!s) return;
  if (![...s.options].some((o) => o.text === t)) s.add(new Option(t));
  s.value = t;
};

// ---- menu ----
const menu = $('#menu'), bg = $('#burger');
function closeMenu() { menu?.classList.remove('open'); bg?.setAttribute('aria-expanded', 'false'); }
bg?.addEventListener('click', () => { const on = menu.classList.toggle('open'); bg.setAttribute('aria-expanded', on); });

document.addEventListener('click', (e) => {
  const pb = e.target.closest('[data-p]');
  if (pb) { e.preventDefault(); closeMenu(); showP(pb.dataset.p); return; }
  const c = e.target.closest('[data-close]');
  if (c) { const t = c.dataset.topic; close(); if (t) setTopic(t); return; }
  if (e.target.classList.contains('ov')) close();
  const dd = e.target.closest('.menu>li>button');
  document.querySelectorAll('.menu>li.open').forEach((li) => {
    if (!dd || li !== dd.parentElement) { li.classList.remove('open'); li.firstElementChild.setAttribute('aria-expanded', 'false'); }
  });
  if (dd) { const li = dd.parentElement; const on = li.classList.toggle('open'); dd.setAttribute('aria-expanded', on); }
  if (e.target.closest('.menu a:not([data-p])')) closeMenu();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { close(); closeMenu(); } });

// ---- search ----
const IDX = [
  ...products.map((p) => ({ n: p.n, s: p.t, p: p.id })),
  ...services.map((s) => ({ n: s, s: 'Service', h: '/#services' })),
  { n: 'Game Studio', s: 'ECHOLOCK and more', h: '/#studio' },
  { n: 'Support Centre', s: 'Get help', h: '/#help' },
  { n: 'Contact', s: 'Talk to us', h: '/#contact' },
];
function render(q) {
  q = q.trim().toLowerCase();
  const r = IDX.filter((i) => !q || (i.n + ' ' + i.s).toLowerCase().includes(q));
  $('#res').innerHTML = r.length
    ? r.map((i) => (i.p
      ? `<a href="/#products" data-p="${i.p}"><b>${i.n}</b> <span style="color:var(--mut)">— ${i.s}</span></a>`
      : `<a href="${i.h}" data-close><b>${i.n}</b> <span style="color:var(--mut)">— ${i.s}</span></a>`)).join('')
    : `<p style="color:var(--mut)">No results for “${esc(q)}”.</p>`;
}
$('#sbtn')?.addEventListener('click', () => { open($('#sov')); render(''); });
$('#q')?.addEventListener('input', (e) => render(e.target.value));

// ---- portal + contact (stubs until Phase 3) ----
$('#abtn')?.addEventListener('click', () => open($('#aov')));
$('#lform')?.addEventListener('submit', (e) => { e.preventDefault(); $('#lok').style.display = 'block'; });
$('#cform')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const n = e.target.n.value.trim().split(' ')[0];
  const ok = $('#ok');
  ok.textContent = `Thanks, ${n}. This demo form isn't connected to an inbox yet — once it's live, messages will go to info@zephyrconsulting.co.za.`;
  ok.style.display = 'block';
  e.target.reset();
});

// ---- product card tilt (fine pointer + motion allowed) ----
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

// ---- active nav link ----
const links = [...document.querySelectorAll('.menu>li>a')];
const secs = ['home', 'products', 'services', 'studio', 'why', 'contact'].map((id) => document.getElementById(id)).filter(Boolean);
if (secs.length) {
  const io = new IntersectionObserver((es) => {
    es.forEach((en) => {
      if (en.isIntersecting) links.forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '/#' + en.target.id));
    });
  }, { rootMargin: '-40% 0px -55% 0px' });
  secs.forEach((s) => io.observe(s));
}
