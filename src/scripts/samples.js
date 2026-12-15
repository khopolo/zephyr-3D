// The sample websites (pages/samples/). Nothing typed here is sent or stored.
// Without JavaScript every menu and every tip simply shows.
function switcher(kind) {
  const buttons = [...document.querySelectorAll(`[data-${kind}]`)];
  const panels = [...document.querySelectorAll(`[data-${kind}-panel]`)];
  if (!buttons.length) return;
  const show = (id) => {
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[kind] === id)));
    panels.forEach((p) => { p.hidden = p.getAttribute(`data-${kind}-panel`) !== id; });
  };
  buttons.forEach((b) => b.addEventListener('click', () => show(b.dataset[kind])));
  buttons[0].parentElement.hidden = false;
  show(buttons[0].dataset[kind]);
}
switcher('menu');
switcher('help');

const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const book = document.querySelector('[data-book]');
if (book) {
  const { date, people, name } = book.elements;
  const msg = book.querySelector('[data-msg]');
  const next = new Date();
  while (next.getDay() === 1 || next.getDay() === 2) next.setDate(next.getDate() + 1); // closed on Monday and Tuesday
  date.min = isoDay(new Date());
  date.value = isoDay(next);
  book.addEventListener('submit', (e) => {
    e.preventDefault();
    const day = date.value ? new Date(`${date.value}T12:00`) : null;
    if (!day || date.value < date.min) { msg.textContent = 'Please choose a date from today onwards.'; return date.focus(); }
    if (day.getDay() === 1 || day.getDay() === 2) { msg.textContent = 'We’re closed on Mondays and Tuesdays. Please choose another day.'; return date.focus(); }
    if (!name.value.trim()) { msg.textContent = 'Please add your name, so we know who to expect.'; return name.focus(); }
    const when = day.toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long' });
    msg.textContent = `Thank you, ${name.value.trim()}. A table for ${people.value} on ${when}${day.getDay() === 0 ? ' at 12:30' : ''}. This is a sample website, so no booking was made.`;
  });
}

const call = document.querySelector('[data-call]');
if (call) {
  const { name, suburb, problem } = call.elements;
  const msg = call.querySelector('[data-msg]');
  // The problem picked at the top carries down to the form.
  document.querySelectorAll('[data-help]').forEach((b) => b.addEventListener('click', () => { problem.value = b.dataset.help; }));
  call.addEventListener('submit', (e) => {
    e.preventDefault();
    const missing = [[name, 'Please add your name.'], [suburb, 'Please add your suburb, so we know how far away we are.']].find(([f]) => !f.value.trim());
    if (missing) { msg.textContent = missing[1]; return missing[0].focus(); }
    msg.textContent = `Thanks, ${name.value.trim()}. On a real website we’d now have your details and call you. This is a sample, so nothing was sent.`;
  });
}
