<template>
  <div class="settings-modal-content modal-content">
    <theme-gamut-picker />
    <gfx-icons-settings />
    <gfx-fonts-settings />
    <item-thumbnails-settings />
    <display-controls :teleport="false" />
    <attribution-credits class="settings-modal-content__credits" />
  </div>
</template>

<script setup lang="ts">
import { DisplayControls, AttributionCredits } from '@/shared/ui';
import ThemeGamutPicker from '../theme-gamut-picker/ThemeGamutPicker.vue';
import GfxIconsSettings from '../gfx-icons-settings/GfxIconsSettings.vue';
import GfxFontsSettings from '../gfx-fonts-settings/GfxFontsSettings.vue';
import ItemThumbnailsSettings from '../item-thumbnails-settings/ItemThumbnailsSettings.vue';
</script>

<style scoped lang="scss">
.settings-modal-content__credits {
  margin-top: var(--spacing-md);
}
</style>
