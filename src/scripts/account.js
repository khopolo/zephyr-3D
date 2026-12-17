// My account dashboard. Everything is read/written with the customer's own session; the database (RLS + the
// self-service functions in the accounts migration) decides what they may see and change.
// Subscriptions are read-only: every app takes payment inside the app, and the my-subscriptions function asks each app.
import { sb, requireUser, displayName, esc, callJson, emailNotice, NOTICES } from './sb.js';
import { renderSubscriptions } from './subscriptions-view.js';
import { gateNotLive, date, statusLabel } from './account-ui.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const say = (form, text, kind = 'err') => { const m = $('.auth-msg', form); m.textContent = text; m.dataset.kind = kind; };
const pill = (s) => `<em class="pill s-${esc(s)}">${esc(statusLabel(s))}</em>`;
const empty = (text) => `<p class="fine">${text}</p>`;
const failed = (what, err) => `<p class="auth-msg" data-kind="err">Couldn't load your ${what}: ${esc(err.message)}</p>`;

let user = null;
const data = { tickets: [] };

// ---------- tabs (hash based, so links like /account/#support work) ----------
const TABS = ['overview', 'subscriptions', 'support', 'profile', 'security'];
function showTab() {
  const id = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
  $$('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== id; });
  $$('[data-tab]').forEach((a) => a.toggleAttribute('aria-current', a.dataset.tab === id));
  if (id !== 'support') closeTicket();
}
addEventListener('hashchange', showTab);

// ---------- loading ----------
async function load() {
  const k = await sb.from('support_tickets').select('id,ref,subject,category,product,status,message,created_at,updated_at').order('updated_at', { ascending: false });
  renderTickets(k); renderOverview();
}

async function loadSubscriptions() {
  const el = $('[data-list="subs"]'), stat = $('[data-stat="subs"]'), label = $('[data-stat-label="subs"]');
  el.innerHTML = empty('Checking your apps…');
  try {
    const { html, current, complete } = renderSubscriptions(await callJson('my-subscriptions'));
    el.innerHTML = html;
    // Never show a bare "0" when an app couldn't be checked.
    stat.textContent = complete || current ? current : '–';
    label.textContent = complete ? 'Current subscriptions' : 'Current subscriptions (some apps not checked)';
  } catch (err) {
    console.error(err);
    stat.textContent = '–';
    el.innerHTML = `<p class="auth-msg" data-kind="err">We couldn't load your subscriptions just now. <button type="button" class="linkish" data-subs-retry>Try again</button></p>`;
  }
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
  $('[data-stat="tickets"]').textContent = data.tickets.filter((t) => !['resolved', 'closed'].includes(t.status)).length;
  const items = data.tickets.map((t) => ({ at: t.updated_at, text: `Ticket ${t.ref}: ${t.subject}`, s: t.status, href: '#support' })).slice(0, 6);
  $('[data-list="recent"]').innerHTML = items.length
    ? items.map((i) => `<a class="acct-row" href="${i.href}"><div><b>${esc(i.text)}</b><span>${date(i.at)}</span></div>${pill(i.s)}</a>`).join('')
    : empty('Nothing yet. When you log a support ticket, it shows up here.');
}

// ---------- actions on lists ----------
document.addEventListener('click', async (e) => {
  const tk = e.target.closest('[data-ticket]');
  if (tk) return openTicket(tk.dataset.ticket);
  if (e.target.closest('[data-subs-retry]')) return loadSubscriptions();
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
  if (pw.password.value.length < 12) { pw.password.focus(); return say(pw, 'Your new password must be at least 12 characters.'); }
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
  em.reset(); say(em, `We’ve sent a link to ${email} and one to ${user.email}. Your email changes once you’ve opened both.`, 'ok');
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
  // The server cancels any PayFast debit first; if that fails, nothing is deleted.
  try { await callJson('delete-account'); }
  catch (error) { btn.disabled = false; return say(del, `Couldn't delete your account: ${error.message}`); }
  await sb.auth.signOut({ scope: 'local' }).catch(() => {});
  document.querySelector('[data-gate]').hidden = false;
  document.querySelector('[data-gate]').innerHTML = 'Your account has been deleted. Thank you for being a Zephyr customer. <a href="/">Back to the home page</a>.';
  $('#acct').hidden = true; $('#hello').hidden = true;
});

// ---------- start ----------
function greet() {
  const h = $('#hello'); h.textContent = `Welcome back, ${displayName(user).split(' ')[0]}.`; h.hidden = false;
  $$('[data-email]').forEach((el) => { el.textContent = user.email; });
}

requireUser().then((u) => {
  if (!u) return gateNotLive();
  user = u;
  $('[data-gate]').hidden = true;
  $('#acct').hidden = false;
  greet(); fillProfile();
  if (!hasPassword()) { $('[data-current]').hidden = true; $('h2', pw).textContent = 'Set a password'; }
  if (emailNotice) showEmailNotice();
  showTab();
  load(); loadSubscriptions();
});

/** Signed in and just followed a change-of-email link: say what happened, next to the email form. */
async function showEmailNotice() {
  history.replaceState(null, '', '/account/#security');
  if (emailNotice !== 'email-done') return say(em, NOTICES[emailNotice], emailNotice === 'email-half' ? 'ok' : 'err');
  const { data: fresh } = await sb.auth.refreshSession();
  if (fresh?.user) { user = fresh.user; greet(); }
  say(em, `Link accepted. Your email address is now ${user.email}.`, 'ok');
}
