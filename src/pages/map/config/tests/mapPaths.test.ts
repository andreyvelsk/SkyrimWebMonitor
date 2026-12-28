import { afterEach, describe, expect, it, vi } from 'vitest';
import { DROIDDECK_MAP_GAME_DIR, getMapDziUrl } from '../mapPaths';

describe('getMapDziUrl', () => {
  afterEach(() => {
    vi.stubEnv('VITE_DROIDDECK', '');
  });

  it('uses the app public directory in regular builds', () => {
    vi.stubEnv('VITE_DROIDDECK', '');
    expect(getMapDziUrl('tamriel.dzi')).toBe('/map-dzi/tamriel.dzi');
  });

  it('uses the DroidDeck /game/ file folder in companion builds', () => {
    vi.stubEnv('VITE_DROIDDECK', 'true');
    expect(getMapDziUrl('tamriel.dzi')).toBe(
      `/game/${DROIDDECK_MAP_GAME_DIR}/tamriel.dzi`
    );
  });
});
