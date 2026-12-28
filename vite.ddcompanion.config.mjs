import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import path from 'node:path';
import fs from 'node:fs';
import { collectUsedIcons } from './scripts/collect-used-icons.js';

// Build profile for the DroidDeck `.ddcompanion` package page.
//
// Differences from the default PWA profile (vite.config.js):
//  - base './' — the page is served from the host's /page/… space;
//  - Chromium 109 target (the WebView shipped on the device);
//  - output goes to packages/skyrim-web-monitor/page (companion.json and
//    other package files live next to it and are wiped-safe);
//  - no vite-plugin-pwa / service worker / workbox / Capacitor code;
//  - publicDir is disabled and only allowlisted assets (fonts, used icons)
//    are copied — no map PNGs, SWFs or fixtures. Map DZI tiles are downloaded
//    by DroidDeck at install time via companion.json install.downloads and
//    served from the game folder under /game/…;
//  - /droiddeck/bridge.js is injected into <head> before the app bundle;
//  - absolute /fonts/… URLs in the compiled CSS are rewritten to ../fonts/
//    so fonts resolve inside /page/….
//
// Run via: npm run build:ddcompanion (wraps this config + packaging).

const ROOT = path.resolve(__dirname);
const OUT_DIR = path.resolve(__dirname, 'packages/skyrim-web-monitor/page');
const SRC_DIR = path.resolve(__dirname, 'src');
const PUBLIC_ICONS_DIR = path.resolve(__dirname, 'public/icons');

const USED_ICONS = collectUsedIcons(SRC_DIR, PUBLIC_ICONS_DIR);

function getAppVersion() {
  try {
    const packageJson = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8'));
    return packageJson.version || 'dev';
  } catch {
    return 'dev';
  }
}

// Copy only the assets the companion page is allowed to ship.
function copyAllowlistedAssets() {
  return {
    name: 'ddcompanion-copy-assets',
    apply: 'build',
    generateBundle() {
      // Local WOFF2 fonts (OFL-licensed; notices are added by the pack script).
      const fontsDir = path.join(ROOT, 'public/fonts');
      for (const file of fs.readdirSync(fontsDir)) {
        if (file.endsWith('.woff2')) {
          this.emitFile({
            type: 'asset',
            fileName: path.join('fonts', file),
            source: fs.readFileSync(path.join(fontsDir, file)),
          });
        }
      }
    },
  };
}

// Remove every SVG under outDir/icons that is not in USED_ICONS (the public
// dir is not copied wholesale, so this prunes what the emit below produced).
function emitUsedIcons() {
  return {
    name: 'ddcompanion-emit-used-icons',
    apply: 'build',
    generateBundle() {
      for (const iconPath of USED_ICONS) {
        this.emitFile({
          type: 'asset',
          fileName: path.join('icons', iconPath),
          source: fs.readFileSync(path.join(PUBLIC_ICONS_DIR, iconPath)),
        });
      }
    },
  };
}

// fonts.scss references the public fonts with root-absolute url('/fonts/…'),
// which the default profile serves from its deploy root. Inside the
// companion's /page/… space that must become relative to the emitted CSS
// (page/assets/*.css → page/fonts/…).
function rewriteAbsoluteCssUrls() {
  return {
    name: 'ddcompanion-css-urls',
    apply: 'build',
    generateBundle(_options, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type === 'asset' && file.fileName.endsWith('.css')) {
          const source = typeof file.source === 'string' ? file.source : file.source.toString('utf8');
          file.source = source.replace(/url\((['"]?)\/fonts\//g, 'url($1../fonts/');
        }
      }
    },
  };
}

// Inject the DroidDeck bridge before the app bundle and drop the PWA favicon
// link (the favicon is not shipped in the package).
function transformCompanionHtml() {
  return {
    name: 'ddcompanion-html',
    apply: 'build',
    transformIndexHtml(html) {
      let out = html.replace(
        /\s*<link rel="icon"[^>]*pwa-svg\.svg[^>]*>/,
        ''
      );
      out = out.replace(
        '</head>',
        '  <!-- DroidDeck bridge: must load before the app bundle -->\n'
          + '  <script src="/droiddeck/bridge.js"></script>\n'
          + '</head>'
      );
      return out;
    },
  };
}

export default defineConfig(() => {
  // Compile-time flag selecting the DroidDeck bridge transport (see
  // src/api/websocket/client.ts) and the companion UI tweaks.
  process.env.VITE_DROIDDECK = 'true';

  return {
    base: './',
    // The public dir is NOT copied wholesale: it contains map PNGs, SWFs and
    // fixtures that must not ship. Allowlisted assets are emitted by plugins.
    publicDir: false,
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    define: {
      'import.meta.env.VITE_APP_VERSION': JSON.stringify(getAppVersion()),
      __USED_ICON_PATHS__: JSON.stringify(USED_ICONS),
      __USED_ICON_DATA_URLS__: JSON.stringify({}),
    },
    plugins: [
      vue(),
      copyAllowlistedAssets(),
      emitUsedIcons(),
      rewriteAbsoluteCssUrls(),
      transformCompanionHtml(),
    ],
    build: {
      outDir: OUT_DIR,
      emptyOutDir: true,
      target: 'chrome109',
      cssTarget: 'chrome109',
      sourcemap: false,
    },
  };
});
