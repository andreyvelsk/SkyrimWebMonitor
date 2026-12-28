import { createApp } from 'vue';
import { createPinia } from 'pinia';
import '@/shared/lib/styles/skyrim-theme.scss';
import './style.css';
import App from './app/App.vue';
import i18n from './i18n';
import { initThemeGamut } from '@/shared/lib';

// Apply the persisted theme gamut before mounting so the app never flashes
// with the default gamut when a different one was saved.
initThemeGamut();

const ICON_CACHE_NAME = 'app-icons';
const USED_ICON_PATHS = __USED_ICON_PATHS__;
const IS_CAPACITOR_BUILD = import.meta.env.VITE_CAPACITOR === 'true';
const IS_DROIDDECK_BUILD = import.meta.env.VITE_DROIDDECK === 'true';

async function warmUsedIcons() {
  if (!('caches' in window) || !navigator.onLine || !USED_ICON_PATHS.length) {
    return;
  }

  try {
    const cache = await caches.open(ICON_CACHE_NAME);
    const iconUrls = USED_ICON_PATHS.map(
      (iconPath) => `${import.meta.env.BASE_URL}icons/${iconPath}`
    );

    await Promise.all(
      iconUrls.map(async (iconUrl) => {
        const absoluteUrl = new URL(iconUrl, window.location.origin).toString();
        if (await cache.match(absoluteUrl)) {
          return;
        }

        const response = await fetch(absoluteUrl, { cache: 'reload' });
        if (response.ok) {
          await cache.put(absoluteUrl, response.clone());
        }
      })
    );
  } catch {
    /* cache warm-up is best-effort */
  }
}

// Push a guard entry immediately so the Android back gesture is intercepted
// even before Vue mounts (prevents instant app close on first back swipe).
// Skipped in the DroidDeck companion build: the host owns navigation there.
if (!IS_CAPACITOR_BUILD && !IS_DROIDDECK_BUILD && !history.state?.pwaBackGuard) {
  history.pushState({ pwaBackGuard: true }, '');
}

// Register service worker for PWA only in production (avoid dev caching).
// Skipped in the DroidDeck companion build: the package is served from the
// host's local companion origin, has no service worker and must not pull
// workbox-window into the bundle.
if (import.meta.env.PROD && !IS_CAPACITOR_BUILD && !IS_DROIDDECK_BUILD) {
  const intervalMs = 60 * 60 * 1000; // periodic re-check while app is open
  const swUrl = `${import.meta.env.BASE_URL}sw.js`;
  const swScope = import.meta.env.BASE_URL;

  void warmUsedIcons();

  void import('workbox-window').then(({ Workbox }) => {
    const workbox = new Workbox(swUrl, {
      scope: swScope,
      type: 'classic',
      updateViaCache: 'none',
    });

    workbox.addEventListener('activated', (event) => {
      if (event.isUpdate || event.isExternal) {
        window.location.reload();
      }
    });

    const update = () => {
      workbox.update().catch(() => {
        /* offline / network error — ignore */
      });
    };

    workbox
      .register({ immediate: true })
      .then((registration) => {
        if (!registration) return;

        // Check right after registration.
        update();

        // Periodic check while the tab/PWA stays open.
        setInterval(update, intervalMs);

        // And — most importantly — whenever the user comes back to the
        // app (PWA resumed from background, tab regains focus, bfcache).
        const onVisible = () => {
          if (document.visibilityState === 'visible') update();
        };

        document.addEventListener('visibilitychange', onVisible);
        window.addEventListener('focus', update);
        window.addEventListener('pageshow', update);
      })
      .catch(() => {
        /* registration error — ignore */
      });
  });
}

const app = createApp(App);

app.use(createPinia());
app.use(i18n);
app.mount('#app');
