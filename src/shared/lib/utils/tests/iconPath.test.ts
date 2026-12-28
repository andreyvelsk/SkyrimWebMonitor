import { describe, it, expect, afterEach, vi } from 'vitest';
import { buildIconPath, getIconBasePath } from '@/shared/lib/utils/iconPath';

// =============================================================
// iconPath tests
// =============================================================

describe('getIconBasePath', () => {
  it('returns a string ending with icons', () => {
    const result = getIconBasePath();
    expect(typeof result).toBe('string');
    expect(result).toContain('icons');
  });
});

describe('buildIconPath', () => {
  it('builds path for a simple icon', () => {
    const result = buildIconPath('lorc/sword.svg');
    expect(typeof result).toBe('string');
    expect(result).toContain('lorc/sword.svg');
  });

  it('builds path for nested icon', () => {
    const result = buildIconPath('delapouite/gauntlet.svg');
    expect(typeof result).toBe('string');
    expect(result).toContain('delapouite/gauntlet.svg');
  });

  it('returns a non-empty string', () => {
    const result = buildIconPath('test.svg');
    expect(result.length).toBeGreaterThan(0);
  });

  it('resolves a relative base against the document URL', () => {
    vi.stubEnv('BASE_URL', './');

    const result = buildIconPath('lorc/sword.svg');

    expect(result).toBe(
      new URL('./icons/lorc/sword.svg', document.baseURI).href
    );
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});