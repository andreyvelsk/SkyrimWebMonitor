import { describe, it, expect, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import SkyrimNavigation from '../SkyrimNavigation.vue';

vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key }),
}));

vi.mock('@/shared/ui', () => ({
  BaseIcon: { name: 'BaseIcon', template: '<span class="base-icon-stub" />' },
}));

vi.mock('@/features/settings', () => ({
  SettingsModalContent: { name: 'SettingsModalContent', template: '<div />' },
}));

vi.mock('@/stores/use-navigation-store/useNavigationStore', () => ({
  useNavigationStore: () => ({
    tabs: [{ id: 'character', label: 'Character' }],
    activeTab: 'character',
    activeSubTab: 'stats',
    getVisibleSubTabs: () => [],
    setActiveTab: vi.fn(),
    setActiveSubTab: vi.fn(),
  }),
}));

function mountNavigation() {
  return mount(SkyrimNavigation, {
    global: {
      mocks: { $t: (key: string) => key },
    },
  });
}

describe('SkyrimNavigation', () => {
  it('docks the navigation at the top by default', () => {
    vi.stubEnv('VITE_DROIDDECK', '');
    const wrapper = mountNavigation();

    expect(wrapper.find('.navigation-header').classes()).not.toContain(
      'navigation-header--bottom',
    );
  });

  it('docks the navigation at the bottom in the DroidDeck build', () => {
    vi.stubEnv('VITE_DROIDDECK', 'true');
    const wrapper = mountNavigation();

    expect(wrapper.find('.navigation-header').classes()).toContain(
      'navigation-header--bottom',
    );
  });
});
