#!/usr/bin/env node
// Builds the DroidDeck `.ddcompanion` package:
//
//   packages/skyrim-web-monitor/   (companion.json, README.md, licenses-src/)
//   + vite page build             → page/
//   + generated licenses/attribution, preview sample
//   → dist-ddcompanion/skyrim-web-monitor-<version>.ddcompanion
//
// Map DZI tiles are NOT bundled into the package: DroidDeck downloads them
// at install time from companion.json install.downloads into the game folder
// and the page reads them from /game/… (see src/pages/map/config/mapPaths.ts).
//
// The package version is taken from the root package.json and written into
// companion.json so the companion package always matches the main app.
//
// Validates the DroidDeck package limits (64 MiB uncompressed, 4000 ZIP
// entries) and that no forbidden files (map PNGs, SWFs, fixtures, service
// worker, …) end up inside.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectUsedIcons } from './collect-used-icons.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PKG_DIR = path.join(ROOT, 'packages', 'skyrim-web-monitor');
const PAGE_DIR = path.join(PKG_DIR, 'page');
const LICENSES_SRC = path.join(PKG_DIR, 'licenses-src');
const MANIFEST_PATH = path.join(PKG_DIR, 'companion.json');
const OUT_DIR = path.join(ROOT, 'dist-ddcompanion');

function readAppVersion() {
  const packageJsonPath = path.join(ROOT, 'package.json');
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  const version = typeof packageJson.version === 'string' ? packageJson.version.trim() : '';
  if (!version) {
    fail('package.json has no version');
  }
  return version;
}

const APP_VERSION = readAppVersion();
const OUT_ZIP = path.join(OUT_DIR, `skyrim-web-monitor-${APP_VERSION}.ddcompanion`);

const MAX_PACKAGE_BYTES = 64 * 1024 * 1024; // 64 MiB uncompressed
const MAX_ZIP_ENTRIES = 4000;

// Real author names from https://game-icons.net/about.html (Authors table).
// The build fails if an icon appears from an author not listed here, so new
// icons cannot silently ship without attribution.
const GAME_ICONS_AUTHORS = {
  'carl-olsen': { name: 'Carl Olsen', url: 'https://twitter.com/unstoppableCarl' },
  'caro-asercion': { name: 'Caro Asercion', url: '' },
  'delapouite': { name: 'Delapouite', url: 'https://delapouite.com' },
  'lorc': { name: 'Lorc', url: 'https://lorcblog.blogspot.com' },
  'sbed': { name: 'sbed', url: 'http://opengameart.org/content/95-game-icons' },
  'skoll': { name: 'Skoll', url: '' },
};

const GAME_ICONS_LICENSE = {
  name: 'CC BY 3.0',
  url: 'https://creativecommons.org/licenses/by/3.0/',
  file: 'CC-BY-3.0.txt',
};

function fail(message) {
  console.error(`[build-ddcompanion] ERROR: ${message}`);
  process.exit(1);
}

function run(command, args, opts = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', cwd: ROOT, ...opts });
  if (result.status !== 0) {
    fail(`command failed (${command} ${args.join(' ')}) with exit code ${result.status}`);
  }
}

function walk(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, acc);
    } else if (entry.isFile()) {
      acc.push(full);
    }
  }
  return acc;
}

function humanTitle(fileName) {
  return fileName
    .replace(/\.svg$/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase());
}

function generateAttribution(usedIcons) {
  const gameIcons = [];
  const other = [];

  for (const iconPath of usedIcons) {
    const [authorSlug, fileName] = iconPath.split('/');
    if (authorSlug === 'map') {
      other.push({
        path: `icons/${iconPath}`,
        author: 'SkyrimWebMonitor project (map marker icons)',
        name: humanTitle(fileName),
        license: 'See repository README',
        source: 'https://github.com/andreyvelsk/SkyrimWebMonitor',
        changes: 'Project-made marker artwork; upstream origin not individually confirmed yet.',
      });
      continue;
    }

    const author = GAME_ICONS_AUTHORS[authorSlug];
    if (!author) {
      fail(
        `No attribution entry for game-icons author '${authorSlug}' (${iconPath}). ` +
        'Add the author to GAME_ICONS_AUTHORS in scripts/build-ddcompanion.mjs first.'
      );
    }

    gameIcons.push({
      path: `icons/${iconPath}`,
      author: author.name,
      authorUrl: author.url || undefined,
      name: humanTitle(fileName),
      source: `https://game-icons.net/1x1/${iconPath}`,
      license: `${GAME_ICONS_LICENSE.name} (${GAME_ICONS_LICENSE.url})`,
      changes: 'None — shipped as stored in the SkyrimWebMonitor repository.',
    });
  }

  const maps = [
    {
      worldspace: 'Tamriel',
      files: ['map-dzi/tamriel.dzi', 'map-dzi/tamriel_files/**/*.webp'],
      author: 'Ckw25',
      name: 'Immersive Paper Map (3rd Edition)',
      source: 'https://www.nexusmods.com/skyrimspecialedition/mods/54710',
    },
  ];

  const attribution = {
    license: {
      name: GAME_ICONS_LICENSE.name,
      url: GAME_ICONS_LICENSE.url,
      textFile: `licenses/${GAME_ICONS_LICENSE.file}`,
      notice:
        'Icons by the game-icons.net authors, licensed under CC BY 3.0. ' +
        'This does not imply that the authors endorse this project.',
    },
    gameIcons,
    other,
    maps,
  };

  const lines = [];
  lines.push('# Third-party notices');
  lines.push('');
  lines.push('## game-icons.net icons (CC BY 3.0)');
  lines.push('');
  lines.push(
    `The SVG icons under \`icons/\` are works by the game-icons.net authors, ` +
    `licensed under [CC BY 3.0](${GAME_ICONS_LICENSE.url}). ` +
    'The full license text is in `licenses/CC-BY-3.0.txt`. ' +
    'Credit does not imply the authors endorse this project.'
  );
  lines.push('');
  lines.push('| Icon | Author | Source | Changes |');
  lines.push('| ---- | ------ | ------ | ------- |');
  for (const icon of gameIcons) {
    const author = icon.authorUrl ? `[${icon.author}](${icon.authorUrl})` : icon.author;
    lines.push(`| \`${icon.path}\` (${icon.name}) | ${author} | [game-icons.net](${icon.source}) | ${icon.changes} |`);
  }
  lines.push('');
  lines.push('## Fonts (SIL Open Font License 1.1)');
  lines.push('');
  lines.push('- **Cinzel** — `fonts/Cinzel-*.woff2`, see `licenses/OFL-Cinzel.txt`');
  lines.push('- **Cormorant Garamond** — `fonts/CormorantGaramond-*.woff2`, see `licenses/OFL-CormorantGaramond.txt`');
  lines.push('');
  lines.push('## Other assets');
  lines.push('');
  for (const asset of other) {
    lines.push(`- \`${asset.path}\` (${asset.name}) — ${asset.author}. ${asset.changes}`);
  }
  lines.push('');
  lines.push('## Map tiles');
  lines.push('');
  lines.push('The pre-rendered WebP Deep Zoom pyramids are downloaded by DroidDeck at install time from the SkyrimWebMonitor map assets:');
  lines.push('');
  for (const map of maps) {
    lines.push(`- **${map.worldspace}** — ${map.name} by ${map.author} (${map.source})`);
  }
  lines.push('');
  lines.push('## Software');
  lines.push('');
  lines.push('- This page is built from [SkyrimWebMonitor](https://github.com/andreyvelsk/SkyrimWebMonitor) (MIT).');
  lines.push('- Talks to [SkyrimWebSocket](https://github.com/andreyvelsk/SkyrimWebSocket) v1.16.3 by Andrey Velsk (MIT).');
  lines.push(
    '- Bundled JS dependencies (Vue, Pinia, vue-i18n, OpenSeadragon, opentype.js, idb) ' +
    'are distributed under their own licenses via npm; see the SkyrimWebMonitor repository.'
  );
  lines.push('');

  return { json: attribution, markdown: lines.join('\n') };
}

function generatePreviewSample() {
  const fixturesPath = path.join(ROOT, 'public', 'fixtures.json');
  if (!fs.existsSync(fixturesPath)) {
    fail('public/fixtures.json not found — cannot generate preview/sample.txt');
  }

  const fixtures = JSON.parse(fs.readFileSync(fixturesPath, 'utf8'));
  // *.categories first so navigation subtabs exist before content data —
  // same ordering rule as the fixture loader.
  const entries = Object.entries(fixtures).sort(([a], [b]) => {
    return (a.endsWith('.categories') ? 0 : 1) - (b.endsWith('.categories') ? 0 : 1);
  });

  const ts = Date.now();
  return entries
    .map(([id, fields]) => JSON.stringify({ type: 'data', id, ts, fields }))
    .join('\n') + '\n';
}

function syncCompanionVersion(version) {
  const source = fs.readFileSync(MANIFEST_PATH, 'utf8');
  const versionPattern = /("version"\s*:\s*")[^"]*(")/;
  if (!versionPattern.test(source)) {
    fail('companion.json has no version field');
  }
  const updated = source.replace(
    versionPattern,
    (_match, prefix, suffix) => `${prefix}${version}${suffix}`
  );
  if (updated !== source) {
    fs.writeFileSync(MANIFEST_PATH, updated);
    console.log(`[build-ddcompanion] companion.json version → ${version}`);
  }
}

function validatePackage() {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  if (manifest.version !== APP_VERSION) {
    fail(`companion.json version ${manifest.version} does not match app version ${APP_VERSION}`);
  }

  const files = walk(PKG_DIR);

  const forbidden = [
    [/\/maps\/|\.png$/i, 'source map PNGs'],
    [/\.swf$/i, 'SWF game assets'],
    [/fixtures\.json$/, 'fixtures.json'],
    [/sw\.js$|workbox|registerSW/, 'service worker files'],
    [/manifest\.webmanifest$|pwa-svg\.svg$/, 'PWA manifest/icon'],
    [/\/map-dzi\//, 'map DZI tiles (downloaded at install time)'],
    [/node_modules/, 'node_modules'],
    [/\.env/, 'env files'],
  ];

  for (const file of files) {
    const rel = path.relative(PKG_DIR, file).split(path.sep).join('/');
    for (const [pattern, label] of forbidden) {
      if (pattern.test(rel)) {
        fail(`forbidden file in package: ${rel} (${label})`);
      }
    }
  }

  let totalSize = 0;
  for (const file of files) {
    totalSize += fs.statSync(file).size;
  }
  if (totalSize > MAX_PACKAGE_BYTES) {
    fail(`package exceeds 64 MiB uncompressed: ${(totalSize / 1024 / 1024).toFixed(2)} MiB`);
  }
  if (files.length > MAX_ZIP_ENTRIES) {
    fail(`package exceeds 4000 ZIP entries: ${files.length}`);
  }

  console.log(
    `[build-ddcompanion] package ok: ${files.length} entries, ` +
    `${(totalSize / 1024 / 1024).toFixed(2)} MiB uncompressed`
  );
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

console.log(`[build-ddcompanion] version ${APP_VERSION}`);
syncCompanionVersion(APP_VERSION);

console.log('[build-ddcompanion] building page with vite…');
run('npx', ['vite', 'build', '--config', 'vite.ddcompanion.config.mjs']);

// Licenses + attribution
console.log('[build-ddcompanion] generating licenses and attribution…');
const licensesDir = path.join(PAGE_DIR, 'licenses');
fs.rmSync(licensesDir, { recursive: true, force: true });
fs.mkdirSync(licensesDir, { recursive: true });
for (const file of fs.readdirSync(LICENSES_SRC)) {
  fs.copyFileSync(path.join(LICENSES_SRC, file), path.join(licensesDir, file));
}

const usedIcons = collectUsedIcons(
  path.join(ROOT, 'src'),
  path.join(ROOT, 'public', 'icons')
);
const { json: attributionJson, markdown: attributionMd } = generateAttribution(usedIcons);
fs.writeFileSync(path.join(licensesDir, 'icon-attribution.json'), JSON.stringify(attributionJson, null, 2) + '\n');
fs.writeFileSync(path.join(licensesDir, 'THIRD_PARTY_NOTICES.md'), attributionMd);

// Project license at the package root
fs.copyFileSync(path.join(ROOT, 'LICENSE'), path.join(PKG_DIR, 'LICENSE'));

// Preview sample from fixtures
console.log('[build-ddcompanion] generating preview/sample.txt…');
fs.mkdirSync(path.join(PKG_DIR, 'preview'), { recursive: true });
fs.writeFileSync(path.join(PKG_DIR, 'preview', 'sample.txt'), generatePreviewSample());

// Validate before zipping
validatePackage();

// Zip (companion.json at the zip root, as the format expects)
console.log('[build-ddcompanion] zipping…');
fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });
run('zip', ['-r', '-q', path.relative(PKG_DIR, OUT_ZIP), 'companion.json', 'README.md', 'LICENSE', 'page', 'preview'], {
  cwd: PKG_DIR,
});

const zipSize = fs.statSync(OUT_ZIP).size;
console.log(
  `[build-ddcompanion] done: ${OUT_ZIP} (${(zipSize / 1024 / 1024).toFixed(2)} MiB)`
);
