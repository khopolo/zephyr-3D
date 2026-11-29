// My account dashboard. Everything is read/written with the customer's own session; the database (RLS + the
// self-service functions in the accounts migration) decides what they may see and change.
import { sb, requireUser, displayName, esc, callFunction, callJson, payOrder } from './sb.js';
import { gateNotLive, date, statusLabel } from './account-ui.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const say = (form, text, kind = 'err') => { const m = $('.auth-msg', form); m.textContent = text; m.dataset.kind = kind; };
const money = (n, cur = 'ZAR') => new Intl.NumberFormat('en-ZA', { style: 'currency', currency: cur || 'ZAR' }).format(Number(n));
const pill = (s) => `<em class="pill s-${esc(s)}">${esc(statusLabel(s))}</em>`;
const empty = (text) => `<p class="fine">${text}</p>`;
const failed = (what, err) => `<p class="auth-msg" data-kind="err">Couldn't load your ${what}: ${esc(err.message)}</p>`;

let user = null;
const data = { orders: [], transactions: [], subscriptions: [], tickets: [] };

// ---------- tabs (hash based, so links like /account/#support work) ----------
const TABS = ['overview', 'orders', 'subscriptions', 'support', 'profile', 'security'];
function showTab() {
  const id = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
  $$('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== id; });
  $$('[data-tab]').forEach((a) => a.toggleAttribute('aria-current', a.dataset.tab === id));
  if (id !== 'support') closeTicket();
}
addEventListener('hashchange', showTab);

// ---------- loading ----------
async function load() {
  const [o, t, s, k] = await Promise.all([
    sb.from('orders').select('id,ref,item_name,price_label,amount,status,note,created_at').order('created_at', { ascending: false }),
    sb.from('transactions').select('id,ref,document_no,kind,amount,currency,status,method,description,created_at').order('created_at', { ascending: false }),
    sb.from('subscriptions').select('id,ref,item_name,plan,price_label,status,current_period_end,cancel_at_period_end,started_at,provider').order('created_at', { ascending: false }),
    sb.from('support_tickets').select('id,ref,subject,category,product,status,message,created_at,updated_at').order('updated_at', { ascending: false }),
  ]);
  renderOrders(o); renderTransactions(t); renderSubs(s); renderTickets(k); renderOverview();
}

function renderOrders({ data: rows, error }) {
  const el = $('[data-list="orders"]');
  if (error) return (el.innerHTML = failed('orders', error));
  data.orders = rows;
  el.innerHTML = rows.length ? rows.map((o) => `
    <div class="acct-row">
      <div><b>${esc(o.item_name)}</b><span>${esc(o.ref)} · ${date(o.created_at)}${o.price_label ? ' · ' + esc(o.price_label) : ''}</span></div>
      <div class="row-end">${pill(o.status)}${['pending', 'awaiting_payment'].includes(o.status) ? `${o.amount ? `<button type="button" class="btn p sm" data-pay-order="${esc(o.id)}">Pay now</button>` : ''}<button type="button" class="linkish" data-cancel-order="${esc(o.id)}">Cancel</button>` : ''}</div>
    </div>`).join('') : empty('No orders yet. <a href="/products/">Browse products</a>.');
}

function renderTransactions({ data: rows, error }) {
  const el = $('[data-list="transactions"]');
  if (error) return (el.innerHTML = failed('payments', error));
  data.transactions = rows;
  el.innerHTML = rows.length ? rows.map((p) => `
    <div class="acct-row">
      <div><b>${esc(p.description || (p.kind === 'refund' ? 'Refund' : 'Payment'))}</b><span>${esc(p.document_no || p.ref)} · ${date(p.created_at)}${p.method ? ' · ' + esc(p.method) : ''}</span></div>
      <div class="row-end"><b class="amt ${p.kind === 'refund' ? 'refund' : ''}">${p.kind === 'refund' ? '−' : ''}${money(p.amount, p.currency)}</b>${p.status !== 'succeeded' ? pill(p.status) : `<button type="button" class="btn sm" data-invoice="${esc(p.id)}" data-name="${esc(p.document_no || p.ref)}">${p.kind === 'refund' ? 'Credit note' : 'Invoice'} PDF</button>`}</div>
    </div>`).join('') : empty('No payments yet. Payments and refunds show here once they’re processed.');
}

function renderSubs({ data: rows, error }) {
  const el = $('[data-list="subscriptions"]');
  if (error) return (el.innerHTML = failed('subscriptions', error));
  data.subscriptions = rows;
  el.innerHTML = rows.length ? rows.map((s) => {
    const live = ['trialing', 'active', 'past_due'].includes(s.status);
    const when = s.current_period_end ? date(s.current_period_end) : null;
    const line = !live ? `Started ${date(s.started_at)}`
      : s.cancel_at_period_end ? `Ends ${when ?? 'at the end of this period'} · auto-renew off`
      : when ? `Renews ${when}` : 'Auto-renews';
    return `
    <div class="acct-row sub">
      <div><b>${esc(s.item_name)} — ${esc(s.plan)}</b><span>${esc(s.ref)}${s.price_label ? ' · ' + esc(s.price_label) : ''} · ${esc(line)}</span></div>
      <div class="row-end">${pill(s.status === 'active' && s.cancel_at_period_end ? 'ending' : s.status)}
        ${!live ? '' : s.provider === 'payfast'
          ? (s.cancel_at_period_end ? '' : `<button type="button" class="btn sm" data-cancel-sub="${esc(s.id)}">Turn auto-renew off</button>`)
          : `<button type="button" class="btn sm" data-renew="${esc(s.id)}" data-on="${s.cancel_at_period_end ? '1' : '0'}">${s.cancel_at_period_end ? 'Turn auto-renew on' : 'Turn auto-renew off'}</button>`}</div>
    </div>`;
  }).join('') : empty('No subscriptions. Plans like ShiftMate Pro show here once they’re active.');
}

function renderTickets({ data: rows, error }) {
  const el = $('[data-list="tickets"]');
  if (error) return (el.innerHTML = failed('tickets', error));
  data.tickets = rows;
  el.innerHTML = rows.length ? rows.map((t) => `
    <button type="button" class="acct-row as-btn" data-ticket="${esc(t.id)}">
      <div><b>${esc(t.subject)}</b><span>${esc(t.ref)} · updated ${date(t.updated_at)}${t.product ? ' · ' + esc(t.product) : ''}</span></div>
      <div class="row-end">${pill(t.status)}<span aria-hidden="true">›</span></div>
    </button>`).join('') : empty('No tickets. Everything working? Great. If not, <a href="/support/ticket/">log a ticket</a>.');
}

function renderOverview() {
  $('[data-stat="subs"]').textContent = data.subscriptions.filter((s) => ['trialing', 'active', 'past_due'].includes(s.status)).length;
  $('[data-stat="orders"]').textContent = data.orders.length;
  $('[data-stat="tickets"]').textContent = data.tickets.filter((t) => !['resolved', 'closed'].includes(t.status)).length;
  const items = [
    ...data.orders.map((o) => ({ at: o.created_at, text: `Order ${o.ref}: ${o.item_name}`, s: o.status, href: '#orders' })),
    ...data.transactions.map((p) => ({ at: p.created_at, text: `${p.kind === 'refund' ? 'Refund' : 'Payment'} ${money(p.amount, p.currency)}${p.description ? ' · ' + p.description : ''}`, s: p.status, href: '#orders' })),
    ...data.tickets.map((t) => ({ at: t.updated_at, text: `Ticket ${t.ref}: ${t.subject}`, s: t.status, href: '#support' })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);
  $('[data-list="recent"]').innerHTML = items.length
    ? items.map((i) => `<a class="acct-row" href="${i.href}"><div><b>${esc(i.text)}</b><span>${date(i.at)}</span></div>${pill(i.s)}</a>`).join('')
    : empty('Nothing yet. When you buy a product or log a ticket, it shows up here.');
}

// ---------- actions on lists ----------
document.addEventListener('click', async (e) => {
  const cancel = e.target.closest('[data-cancel-order]');
  if (cancel) {
    if (!confirm('Cancel this order?')) return;
    cancel.disabled = true;
    const { error } = await sb.rpc('cancel_my_order', { p_order: cancel.dataset.cancelOrder });
    if (error) { alert(error.message); cancel.disabled = false; return; }
    return load();
  }
  const pay = e.target.closest('[data-pay-order]');
  if (pay) {
    pay.disabled = true; pay.textContent = 'Opening PayFast…';
    try { await payOrder(pay.dataset.payOrder); } catch (err) { alert(err.message); pay.disabled = false; pay.textContent = 'Pay now'; }
    return;
  }
  const inv = e.target.closest('[data-invoice]');
  if (inv) return download(inv, { type: 'invoice', id: inv.dataset.invoice }, `Zephyr-${inv.dataset.name}.pdf`);
  const csub = e.target.closest('[data-cancel-sub]');
  if (csub) {
    if (!confirm('Turn auto-renew off? Your card won\u2019t be charged again, and your plan stays active until the end of the current period.')) return;
    csub.disabled = true;
    try { await callJson('subscription-cancel', { subscription_id: csub.dataset.cancelSub }); } catch (err) { alert(err.message); csub.disabled = false; return; }
    return load();
  }
  const renew = e.target.closest('[data-renew]');
  if (renew) {
    const turnOn = renew.dataset.on === '1';
    if (!turnOn && !confirm('Turn auto-renew off? Your plan stays active until the end of the current period, then stops.')) return;
    renew.disabled = true;
    const { error } = await sb.rpc('set_subscription_renewal', { p_subscription: renew.dataset.renew, p_renew: turnOn });
    if (error) { alert(error.message); renew.disabled = false; return; }
    return load();
  }
  const tk = e.target.closest('[data-ticket]');
  if (tk) return openTicket(tk.dataset.ticket);
  if (e.target.closest('[data-ticket-back]')) return closeTicket();
  if (e.target.closest('[data-signout]')) { await sb.auth.signOut(); location.assign('/'); }
});

// ---------- ticket thread ----------
let openId = null;
const view = $('#ticket-view'), replyForm = $('#reply-form');
const tv = (k) => $(`[data-tv="${k}"]`, view);

async function openTicket(id) {
  const t = data.tickets.find((x) => x.id === id);
  if (!t) return;
  openId = id;
  $('[data-list="tickets"]').closest('.panel').hidden = true;
  view.hidden = false;
  tv('ref').textContent = t.ref;
  tv('subject').textContent = t.subject;
  tv('status').className = `pill s-${t.status}`; tv('status').textContent = statusLabel(t.status);
  tv('meta').textContent = `Logged ${date(t.created_at)}${t.product ? ' · ' + t.product : ''} · ${statusLabel(t.category)}`;
  const closed = t.status === 'closed';
  replyForm.hidden = closed; tv('closed').hidden = !closed;
  say(replyForm, '');
  tv('thread').innerHTML = msgHtml('customer', t.message, t.created_at) + '<p class="fine">Loading replies…</p>';
  const { data: msgs, error } = await sb.from('ticket_messages').select('author,body,created_at').eq('ticket_id', id).order('created_at');
  if (openId !== id) return;
  tv('thread').innerHTML = msgHtml('customer', t.message, t.created_at)
    + (error ? failed('replies', error) : msgs.map((m) => msgHtml(m.author, m.body, m.created_at)).join(''));
  view.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
const msgHtml = (author, body, at) => `
  <div class="msg ${author}"><div class="msg-who">${author === 'staff' ? 'Zephyr support' : 'You'} · ${date(at)}</div><p>${esc(body).replace(/\n/g, '<br>')}</p></div>`;

function closeTicket() {
  openId = null;
  if (!view) return;
  view.hidden = true;
  const list = $('[data-list="tickets"]')?.closest('.panel'); if (list) list.hidden = false;
}

replyForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = replyForm.body.value.trim();
  if (!body) { replyForm.body.focus(); return say(replyForm, 'Write a reply first.'); }
  const btn = $('button[type=submit]', replyForm); btn.disabled = true;
  const { error } = await sb.from('ticket_messages').insert({ ticket_id: openId, body });
  btn.disabled = false;
  if (error) return say(replyForm, `Couldn't send your reply: ${error.message}`);
  replyForm.reset();
  const id = openId; await load(); openTicket(id);
});
$('[data-close-ticket]').addEventListener('click', async () => {
  if (!confirm('Close this ticket? You can log a new one any time.')) return;
  const { error } = await sb.rpc('close_my_ticket', { p_ticket: openId });
  if (error) return say(replyForm, error.message);
  const id = openId; await load(); openTicket(id);
});

// ---------- PDF downloads (invoices, credit notes, statements) ----------
async function download(btn, query, filename, msgEl) {
  const label = btn.textContent; btn.disabled = true; btn.textContent = 'Preparing…';
  try {
    const res = await callFunction('documents', { method: 'GET', query });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Download failed (${res.status})`);
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    if (msgEl) msgEl.textContent = '';
  } catch (err) {
    if (msgEl) { msgEl.dataset.kind = 'err'; msgEl.textContent = err.message; } else alert(err.message);
  } finally { btn.disabled = false; btn.textContent = label; }
}
const st = $('#statement-form');
const isoDay = (d) => d.toLocaleDateString('en-CA', { timeZone: 'Africa/Johannesburg' });
st.to.value = isoDay(new Date());
st.from.value = isoDay(new Date(Date.now() - 365 * 864e5));
st.addEventListener('submit', (e) => {
  e.preventDefault();
  const msgEl = $('#statement-msg');
  if (!st.from.value || !st.to.value || st.from.value > st.to.value) { msgEl.dataset.kind = 'err'; msgEl.textContent = 'Choose a start date before the end date.'; return; }
  download($('button', st), { type: 'statement', from: st.from.value, to: st.to.value }, `Zephyr-statement-${st.from.value}-to-${st.to.value}.pdf`, msgEl);
});

// ---------- profile ----------
const profile = $('#profile-form');
function fillProfile() {
  const m = user.user_metadata || {};
  profile.full_name.value = m.full_name || m.name || '';
  profile.phone.value = m.phone || '';
  profile.company.value = m.company || '';
  profile.marketing.checked = !!m.marketing;
}
profile.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!profile.full_name.value.trim()) { profile.full_name.focus(); return say(profile, 'Please enter your name.'); }
  const btn = $('button[type=submit]', profile); btn.disabled = true;
  const { data: res, error } = await sb.auth.updateUser({ data: {
    full_name: profile.full_name.value.trim(), phone: profile.phone.value.trim(),
    company: profile.company.value.trim(), marketing: profile.marketing.checked,
  } });
  btn.disabled = false;
  if (error) return say(profile, error.message);
  user = res.user; greet();
  say(profile, 'Profile saved.', 'ok');
});

// ---------- security ----------
const pw = $('#password-form'), em = $('#email-form'), del = $('#delete-form');
// Customers who signed up with Google etc. have no password yet, so they can set one without a current password.
const hasPassword = () => (user.identities || []).some((i) => i.provider === 'email') || user.app_metadata?.provider === 'email';

pw.addEventListener('submit', async (e) => {
  e.preventDefault();
  const need = hasPassword();
  if (need && !pw.current.value) { pw.current.focus(); return say(pw, 'Enter your current password.'); }
  if (pw.password.value.length < 8) { pw.password.focus(); return say(pw, 'Your new password must be at least 8 characters.'); }
  if (pw.password.value !== pw.confirm.value) { pw.confirm.focus(); return say(pw, 'The new passwords don’t match.'); }
  const btn = $('button[type=submit]', pw); btn.disabled = true;
  if (need) {
    const { error } = await sb.auth.signInWithPassword({ email: user.email, password: pw.current.value });
    if (error) { btn.disabled = false; pw.current.focus(); return say(pw, 'Your current password isn’t right.'); }
  }
  const { error } = await sb.auth.updateUser({ password: pw.password.value });
  btn.disabled = false;
  if (error) return say(pw, error.message);
  pw.reset(); say(pw, 'Password updated.', 'ok');
});

em.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = em.email.value.trim();
  if (!em.email.checkValidity() || !email) { em.email.focus(); return say(em, 'Please enter a valid email address.'); }
  if (email.toLowerCase() === user.email?.toLowerCase()) return say(em, 'That’s already your email address.');
  const btn = $('button[type=submit]', em); btn.disabled = true;
  const { error } = await sb.auth.updateUser({ email }, { emailRedirectTo: new URL('/account/#security', location.origin).href });
  btn.disabled = false;
  if (error) return say(em, error.message);
  em.reset(); say(em, `Check ${email} for a confirmation link. Your email changes once you click it.`, 'ok');
});

$('#signout-all').addEventListener('click', async () => {
  if (!confirm('Sign out on every device, including this one?')) return;
  await sb.auth.signOut({ scope: 'global' });
  location.assign('/login/');
});

del.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (del.confirm.value.trim() !== 'DELETE') { del.confirm.focus(); return say(del, 'Type DELETE (in capitals) to confirm.'); }
  if (!confirm('Last check: permanently delete your Zephyr account?')) return;
  const btn = $('button[type=submit]', del); btn.disabled = true;
  const { error } = await sb.rpc('delete_my_account');
  if (error) { btn.disabled = false; return say(del, `Couldn't delete your account: ${error.message}`); }
  await sb.auth.signOut({ scope: 'local' }).catch(() => {});
  document.querySelector('[data-gate]').hidden = false;
  document.querySelector('[data-gate]').innerHTML = 'Your account has been deleted. Thank you for being a Zephyr customer. <a href="/">Back to the home page</a>.';
  $('#acct').hidden = true; $('#hello').hidden = true;
});

// ---------- start ----------
function greet() {
  const h = $('#hello'); h.textContent = `Welcome back, ${displayName(user).split(' ')[0]}.`; h.hidden = false;
  $('[data-email]').textContent = user.email;
}

requireUser().then((u) => {
  if (!u) return gateNotLive();
  user = u;
  $('[data-gate]').hidden = true;
  $('#acct').hidden = false;
  greet(); fillProfile();
  if (!hasPassword()) { $('[data-current]').hidden = true; $('h2', pw).textContent = 'Set a password'; }
  showTab();
  load();
});
