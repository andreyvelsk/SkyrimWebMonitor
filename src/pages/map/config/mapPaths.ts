import { isDroidDeckBuild } from '@/shared/lib/droiddeck';

/**
 * Game-folder directory where companion.json's install.downloads unpacks
 * map-dzi.zip. Keep in sync with packages/skyrim-web-monitor/companion.json.
 */
export const DROIDDECK_MAP_GAME_DIR = 'Data/SkyrimWebMonitor/map-dzi';

/**
 * URL of a DZI manifest/tile pyramid.
 *
 * Browser/Android/Electron builds serve map tiles from the app's public
 * directory (`<base>map-dzi/...`). DroidDeck companion builds download the
 * map archive into the game folder at install time; DroidDeck exposes that
 * folder read-only under the page origin at `/game/...`.
 */
export function getMapDziUrl(fileName: string): string {
  if (isDroidDeckBuild()) {
    return `/game/${DROIDDECK_MAP_GAME_DIR}/${fileName}`;
  }
  return `${import.meta.env.BASE_URL}map-dzi/${fileName}`;
}
