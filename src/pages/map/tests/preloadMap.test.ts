import { afterEach, describe, expect, it, vi } from 'vitest';
import { mapTilesPrefetchActive, prefetchMapTiles } from '../preloadMap';

describe('prefetchMapTiles', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.stubEnv('VITE_DROIDDECK', '');
  });

  it('is a no-op in DroidDeck companion builds (tiles are bundled locally)', async () => {
    vi.stubEnv('VITE_DROIDDECK', 'true');
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    await prefetchMapTiles('./map-dzi/tamriel.dzi');

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(mapTilesPrefetchActive.value).toBe(false);
  });
});
