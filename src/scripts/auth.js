// Login page behaviour: mode switching, password peek, and Supabase Auth (email + password, social, reset).
// "Remember me" keeps the session in localStorage; unticked, it lives in sessionStorage and ends with the tab.
import { sb, REMEMBER, displayName, recoveryLink, linkError, sendPasswordReset, NOTICES } from './sb.js';

const $ = (s, el = document) => el.querySelector(s);
const auth = $('#auth');
const fIn = $('#f-in'), fUp = $('#f-up'), fReset = $('#f-reset');

// ---- mode (in / up) ----
function setMode(m, focus = true) {
  if (auth.dataset.mode !== m) auth.dataset.mode = m; // the coin flips on every write, so only write changes
  $('#pane-in').inert = m !== 'in';
  $('#pane-up').inert = m !== 'up';
  document.querySelectorAll('.veil [data-for]').forEach((el) => { el.hidden = el.dataset.for !== m; });
  if (focus) (m === 'in' ? fIn : fUp).querySelector('input')?.focus({ preventScroll: true });
  history.replaceState(null, '', m === 'up' ? '#signup' : location.pathname + location.search);
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) setMode(b.dataset.go); });
setMode(location.hash === '#signup' ? 'up' : 'in', false);

// ---- password peek ----
document.querySelectorAll('.peek').forEach((b) => b.addEventListener('click', () => {
  const i = b.previousElementSibling, show = i.type === 'password';
  i.type = show ? 'text' : 'password';
  b.setAttribute('aria-pressed', show); b.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
}));

// ---- messages ----
const say = (form, text, kind = 'err') => { const m = $('.auth-msg', form); m.textContent = text; m.dataset.kind = kind; };
const busy = (form, on) => { const b = $('button[type=submit]', form); b.disabled = on; b.classList.toggle('busy', on); };

// Only same-site paths are allowed as a post-login destination.
const nextParam = new URLSearchParams(location.search).get('next');
// Only same-site paths. Reject "//x" and "/\x" (browsers read both as another site), and
// anything that resolves to another origin.
const safeNext = (p) => {
  if (!p || !/^\/(?![\/\\])/.test(p) || /[\\\u0000-\u001f]/.test(p)) return null;
  try { const u = new URL(p, location.origin); return u.origin === location.origin ? u.pathname + u.search + u.hash : null; } catch { return null; }
};
const next = safeNext(nextParam);
const notice = new URLSearchParams(location.search).get('notice');
if (notice && Object.hasOwn(NOTICES, notice)) $('#need-acct').textContent = NOTICES[notice];
if (next) $('#need-acct').hidden = false;

// Supabase client: see sb.js (null when accounts are not configured).
const notLive = (form) => say(form, "Customer accounts aren't switched on yet. Please use the contact form and we'll help you directly.", 'info');

function friendly(err) {
  const m = (err?.message || '').toLowerCase();
  if (m.includes('invalid login')) return 'That email and password don’t match. Try again, or reset your password.';
  if (m.includes('email not confirmed')) return 'Please confirm your email first. Check your inbox for the link we sent.';
  if (m.includes('already registered')) return 'There’s already an account with that email. Sign in instead.';
  if (m.includes('password')) return err.message;
  if (m.includes('rate limit')) return 'Too many attempts. Please wait a minute and try again.';
  return err?.message || 'Something went wrong. Please try again.';
}

function check(form) {
  for (const i of form.querySelectorAll('input[required]')) {
    if (!i.checkValidity()) {
      i.focus();
      const label = i.closest('label')?.firstChild?.textContent?.trim() || 'This field';
      say(form, i.validity.valueMissing ? `${label} is required.` : i.type === 'email' ? 'Please enter a valid email address.' : i.validity.tooShort ? `${label} must be at least ${i.minLength} characters.` : i.validationMessage);
      return false;
    }
  }
  return true;
}

// ---- signed-in view ----
function showSigned(user) {
  const name = displayName(user);
  $('#who').textContent = name.split(' ')[0];
  $('#who-mail').textContent = user.email ? ` as ${user.email}` : '';
  $('#continue').href = next || '/account/';
  auth.classList.add('done');
  $('#state-signed').hidden = false; $('#state-reset').hidden = true;
}
function showForms() { auth.classList.remove('done'); $('#state-signed').hidden = true; $('#state-reset').hidden = true; }

// Choosing a new password: stays on screen until it's saved, whatever the session does meanwhile.
let resetting = false;
function showReset() { resetting = true; auth.classList.add('done'); $('#state-signed').hidden = true; $('#state-reset').hidden = false; $('input', fReset).focus(); }
const linkExpired = () => say(fIn, 'That link has expired or was already used. To reset your password, enter your email and tap “Forgot password?” for a new link.', 'info');

if (sb) {
  const arrivedWithCode = new URLSearchParams(location.search).has('code');
  if (recoveryLink) {
    showReset(); busy(fReset, true);
    sb.auth.setSession(recoveryLink).then(({ error }) => {
      busy(fReset, false);
      if (error) { resetting = false; showForms(); linkExpired(); }
    });
  } else if (linkError) linkExpired();
  else if (arrivedWithCode) sb.auth.getSession().then(({ data }) => {
    if (!data.session) say(fIn, 'Please sign in to continue. If you were resetting your password, enter your email and tap “Forgot password?” for a new link.', 'info');
  });
  sb.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') return showReset();
    if (resetting) return;
    if (session?.user) {
      if (next && (event === 'SIGNED_IN')) { location.assign(next); return; }
      showSigned(session.user);
    } else if (!session) showForms();
  });
}

// Sign in
fIn.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!check(fIn)) return;
  if (!sb) return notLive(fIn);
  localStorage.setItem(REMEMBER, fIn.remember.checked ? '1' : '0');
  busy(fIn, true); say(fIn, '');
  const { error } = await sb.auth.signInWithPassword({ email: fIn.email.value.trim(), password: fIn.password.value });
  busy(fIn, false);
  if (error) say(fIn, friendly(error));
});

// Create account
fUp.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!check(fUp)) return;
  if (!sb) return notLive(fUp);
  localStorage.setItem(REMEMBER, '1');
  busy(fUp, true); say(fUp, '');
  const back = new URL('/login/', location.origin); if (next) back.searchParams.set('next', next);
  const { data, error } = await sb.auth.signUp({
    email: fUp.email.value.trim(),
    password: fUp.password.value,
    options: { data: { full_name: fUp.name.value.trim() }, emailRedirectTo: back.href },
  });
  busy(fUp, false);
  if (error) return say(fUp, friendly(error));
  // With email confirmation on, Supabase returns no session (and, for an existing address, a user with no identities).
  if (!data.session) {
    say(fUp, `Almost there. We've sent a confirmation link to ${fUp.email.value.trim()}. Open it to finish creating your account.`, 'ok');
    fUp.reset();
  }
});

// Social sign-in
document.querySelectorAll('[data-provider]').forEach((b) => b.addEventListener('click', async () => {
  const form = b.closest('form');
  if (!sb) return notLive(form);
  localStorage.setItem(REMEMBER, '1');
  const back = new URL('/login/', location.origin); if (next) back.searchParams.set('next', next);
  const { error } = await sb.auth.signInWithOAuth({ provider: b.dataset.provider, options: { redirectTo: back.href } });
  if (error) say(form, friendly(error));
}));

// Forgot password
$('#forgot').addEventListener('click', async () => {
  const email = fIn.email.value.trim();
  if (!email || !fIn.email.checkValidity()) { fIn.email.focus(); return say(fIn, 'Enter your email above, then tap “Forgot password?” again.', 'info'); }
  if (!sb) return notLive(fIn);
  // One email per tap: a second request would cancel the link in the first email.
  const b = $('#forgot'); if (b.disabled) return; b.disabled = true; say(fIn, 'Sending…', 'info');
  const { error } = await sendPasswordReset(email);
  b.disabled = false;
  say(fIn, error ? friendly(error) : `If there's an account for ${email}, a reset link is on its way.`, error ? 'err' : 'ok');
});

// New password (after following a reset link)
fReset.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!check(fReset)) return;
  busy(fReset, true);
  const { data, error } = await sb.auth.updateUser({ password: fReset.password.value });
  busy(fReset, false);
  if (error) return say(fReset, friendly(error));
  resetting = false; fReset.reset(); showSigned(data.user);
  $('#pw-saved').hidden = false;
});

// Sign out
$('#signout').addEventListener('click', async () => { await sb?.auth.signOut(); showForms(); setMode('in'); });
