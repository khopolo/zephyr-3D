// Gold wasp coin on the login veil.
// Hover: the coin tilts toward the pointer. Drag: spin it (with inertia), then it settles on the face for the
// current mode (wasp = sign in, "Z" = create account). Switching mode flips the coin.
// With reduced motion the coin just shows the right face, no animation loop.

const stage = document.getElementById('coin-stage');
const coin = document.getElementById('coin');
const auth = document.getElementById('auth');

if (stage && coin && auth) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const faceFor = () => (auth.dataset.mode === 'up' ? 180 : 0);

  let spin = faceFor();      // Y rotation (deg), free-running
  let vel = 0;               // deg per frame
  let tiltX = 0, tiltY = 0;  // hover tilt targets
  let curX = 0, curY = 0;    // eased tilt
  let dragging = false, lastX = 0, lastT = 0;
  let raf = 0;

  const apply = () => { coin.style.transform = `rotateX(${curX}deg) rotateY(${spin + curY}deg)`; };

  // Nearest angle ≡ target (mod 360) to the current spin, so settling never spins the long way round.
  const nearest = (target) => target + Math.round((spin - target) / 360) * 360;

  function tick() {
    raf = 0;
    curX += (tiltX - curX) * 0.12;
    curY += (tiltY - curY) * 0.12;
    if (!dragging) {
      if (Math.abs(vel) > 0.4) { spin += vel; vel *= 0.95; }
      else { vel = 0; const goal = nearest(faceFor()); spin += (goal - spin) * 0.1; if (Math.abs(goal - spin) < 0.05) spin = goal; }
    }
    apply();
    const moving = dragging || vel !== 0 || Math.abs(nearest(faceFor()) - spin) > 0.05 || Math.abs(tiltX - curX) > 0.05 || Math.abs(tiltY - curY) > 0.05;
    if (moving) raf = requestAnimationFrame(tick);
  }
  const run = () => { if (!still && !raf) raf = requestAnimationFrame(tick); };

  if (still) {
    new MutationObserver(() => { spin = faceFor(); apply(); }).observe(auth, { attributes: true, attributeFilter: ['data-mode'] });
    apply();
  } else {
    stage.addEventListener('pointermove', (e) => {
      const r = stage.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      if (dragging) {
        const now = performance.now(), dx = e.clientX - lastX;
        spin += dx * 0.9;
        vel = (dx * 0.9) / Math.max(1, (now - lastT) / 16.7);
        lastX = e.clientX; lastT = now;
      } else {
        tiltX = -py * 36; tiltY = px * 36;
      }
      run();
    });
    stage.addEventListener('pointerdown', (e) => {
      dragging = true; lastX = e.clientX; lastT = performance.now(); vel = 0;
      stage.setPointerCapture(e.pointerId); stage.classList.add('grab'); run();
    });
    const release = () => { if (!dragging) return; dragging = false; stage.classList.remove('grab'); run(); };
    stage.addEventListener('pointerup', release);
    stage.addEventListener('pointercancel', release);
    stage.addEventListener('pointerleave', () => { tiltX = 0; tiltY = 0; run(); });

    // Mode change: flip with a little extra turn in the direction of travel.
    new MutationObserver(() => { vel = auth.dataset.mode === 'up' ? 14 : -14; run(); })
      .observe(auth, { attributes: true, attributeFilter: ['data-mode'] });
    apply();
  }
}
