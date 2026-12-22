<template>
  <v-toolbar class="split-toolbar" density="comfortable" flat>
    <v-icon class="ml-2 mr-2" color="teal" size="22">mdi-content-cut</v-icon>
    <v-toolbar-title class="toolbar-title">PDF拆分工具</v-toolbar-title>

    <v-chip
        v-if="pageCount > 0"
        class="ml-3 page-chip"
        color="teal"
        size="small"
        variant="tonal"
    >
      {{ pageCount }} 页
    </v-chip>

    <v-chip
        v-if="fileName"
        class="ml-2 toolbar-file"
        size="small"
        variant="text"
    >
      {{ fileName }}
    </v-chip>

    <v-spacer/>

    <v-btn
        v-if="pageCount > 0"
        :disabled="disabled"
        class="mr-2"
        prepend-icon="mdi-swap-horizontal"
        size="small"
        title="更换 PDF 文件"
        variant="text"
        @click="$emit('change-file')"
    >
      <span class="toolbar-btn-label">更换文件</span>
    </v-btn>

    <v-btn
        :disabled="!canExport"
        :loading="exporting"
        class="mr-2"
        color="teal"
        elevation="2"
        prepend-icon="mdi-download"
        size="small"
        title="导出选中的页面"
        variant="flat"
        @click="$emit('export')"
    >
      <span class="toolbar-btn-label">{{ exportLabel }}</span>
    </v-btn>
  </v-toolbar>
</template>

<script setup>
import {computed} from 'vue'

const props = defineProps({
  fileName: {type: String, default: ''},
  pageCount: {type: Number, default: 0},
  selectedCount: {type: Number, default: 0},
  exporting: {type: Boolean, default: false},
  disabled: {type: Boolean, default: false},
  canExport: {type: Boolean, default: false}
})

defineEmits(['change-file', 'export'])

const exportLabel = computed(() =>
  props.selectedCount > 0 ? `导出选中页 (${props.selectedCount})` : '导出选中页'
)
</script>

<style scoped lang="scss">
.split-toolbar {
  background: rgba(var(--v-theme-surface), 0.86);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

.toolbar-title {
  color: rgb(var(--v-theme-on-surface));
  font-size: 16px;
  font-weight: 800;
  letter-spacing: -0.01em;
}

.toolbar-file {
  max-width: 220px;
  overflow: hidden;
  color: rgba(var(--v-theme-on-surface), 0.55);
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 760px) {
  .toolbar-title,
  .toolbar-file,
  .page-chip {
    display: none;
  }

  .toolbar-btn-label {
    display: none;
  }

  .split-toolbar {
    padding-inline: 4px;
  }

  .split-toolbar :deep(.v-btn) {
    min-width: 40px;
    padding-inline: 8px;
  }
}
</style>
