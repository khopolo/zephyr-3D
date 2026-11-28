# Zephyr 3D

The **Zephyr Consulting** website (zephyrconsulting.co.za), *"A gentle breeze of Wealth"*. It is built with Astro, and the hero is a real-time Three.js scene: the golden wasp from the Zephyr logo hovers over a lit pedestal while ants walk the orbit ring.

See **[PLAN.md](PLAN.md)** for the full build plan and roadmap.

## Run it

```bash
npm install
npm run dev       # http://localhost:4321
npm run build     # static output in dist/
npm run preview
```

## Structure

```
src/
  pages/index.astro          Home page (all v0 sections)
  layouts/Base.astro         <head>, SVG symbols, header/footer/dialogs
  components/
    Header.astro  Footer.astro  Overlays.astro
    HeroScene.astro          3D stage: SVG fallback + lazy WebGL boot
    Logo.astro               Wasp mark + script wordmark
  assets/zephyr-logo.png     Official logo (optimised to WebP/JPEG at build)
  scripts/
    hero3d.js                Three.js scene (wasp, ants, pedestal, panels, bloom)
    ui.js                    Nav, modals, search, forms
  data/site.js               Products, services, features (one source of truth)
  styles/global.css          Design tokens + styles from v0
reference/                   Original single-file prototype + mockup
```

## 3D hero notes
- Three.js loads **after first paint**, only if WebGL is available and Save-Data is off.
- The original SVG scene shows until then and stays as the fallback.
- `prefers-reduced-motion` gets a single static frame. The render loop pauses when the hero is off-screen or the tab is hidden.
