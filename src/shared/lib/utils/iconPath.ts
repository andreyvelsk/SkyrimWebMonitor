/**
 * Get the base path for icons based on Vite config
 * Uses import.meta.env.BASE_URL which comes from vite.config.js (base: '/SkyrimWebMonitor/')
 */
declare const __USED_ICON_DATA_URLS__: Record<string, string>;

const EMBEDDED_ICON_URLS = __USED_ICON_DATA_URLS__;

export function getIconBasePath(): string {
  return `${import.meta.env.BASE_URL}icons`;
}

/**
 * Build the full path to an icon
 * @param iconPath - relative icon path (e.g. 'lorc/piercing-sword.svg')
 */
export function buildIconPath(iconPath: string): string {
  const embeddedIconUrl = EMBEDDED_ICON_URLS[iconPath];
  if (embeddedIconUrl) {
    return embeddedIconUrl;
  }

  const path = `${getIconBasePath()}/${iconPath}`;

  // BaseIcon passes its icon URL through a CSS custom property and consumes it
  // in the stylesheet's `mask-image: var(--icon-src)`. Per CSS variables spec,
  // relative URLs are resolved against the stylesheet URL (page/assets/*.css),
  // not the document. With a relative Vite base (`./`, DroidDeck companion
  // build) that turns `./icons/...` into `/page/page/assets/icons/...` (404).
  // Resolve against the document at runtime so the URL is absolute before it
  // reaches CSS.
  if (/^[a-z][a-z0-9+.-]*:/i.test(path) || path.startsWith('/')) {
    return path;
  }

  if (typeof document !== 'undefined' && document.baseURI) {
    return new URL(path, document.baseURI).href;
  }

  return path;
}
