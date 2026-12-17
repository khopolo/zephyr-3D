import { sb, displayName } from './sb.js';
import { track } from './analytics.js';

export function initAppDownloads() {
  document.querySelectorAll('[data-app-download]').forEach((btn) => {
    const acct = btn.closest('.side')?.querySelector('[data-download-account]');
    if (!acct) return;
    if (!sb) {
      btn.removeAttribute('href');
      btn.setAttribute('aria-disabled', 'true');
      btn.querySelector('span').textContent = 'Downloads opening soon';
      acct.textContent = 'Customer accounts aren’t switched on yet. Please email info@zephyrconsulting.co.za for help.';
      return;
    }

    sb.auth.getSession().then(({ data, error }) => {
      if (error) throw error;
      if (data.session?.user) {
        btn.querySelector('span').textContent = 'Download app';
        acct.textContent = `Signed in as ${displayName(data.session.user)}. Tap the button to download.`;
      }
    }).catch((error) => {
      console.error('Could not check the download session:', error);
      acct.textContent = 'Could not check your account. Please try again or email info@zephyrconsulting.co.za.';
    });

    btn.addEventListener('click', async (event) => {
      event.preventDefault();
      if (btn.getAttribute('aria-disabled') === 'true') return;
      btn.setAttribute('aria-disabled', 'true');
      try {
        const { data: session, error: sessionError } = await sb.auth.getSession();
        if (sessionError) throw sessionError;
        if (!session.session?.user) {
          window.location.assign(btn.href);
          return;
        }
        const { data, error } = await sb.storage.from('zephyr-app-downloads')
          .createSignedUrl(btn.dataset.file, 60, { download: btn.dataset.file });
        if (error) throw error;
        track('app_download');
        window.location.assign(data.signedUrl);
      } catch (error) {
        console.error('App download failed:', error);
        acct.textContent = 'Could not start the download. Please try again or email info@zephyrconsulting.co.za.';
      } finally {
        btn.removeAttribute('aria-disabled');
      }
    });
  });
}
