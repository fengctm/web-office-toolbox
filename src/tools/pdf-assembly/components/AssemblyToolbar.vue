<template>
  <v-toolbar class="assembly-toolbar" density="comfortable" flat>
    <v-icon class="ml-2 mr-2" color="teal" size="22">mdi-file-document-multiple-outline</v-icon>
    <v-toolbar-title class="toolbar-title">
      PDF智能组装台
    </v-toolbar-title>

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
        v-if="originalName"
        class="ml-2 toolbar-file"
        size="small"
        variant="text"
    >
      {{ originalName }}
    </v-chip>

    <v-spacer/>

    <v-btn
        :disabled="disabled"
        class="mr-2"
        prepend-icon="mdi-plus"
        size="small"
        title="添加内容"
        variant="tonal"
        @click="$emit('add')"
    >
      <span class="toolbar-btn-label">添加内容</span>
    </v-btn>

    <v-btn
        v-if="pageCount > 0"
        :disabled="disabled"
        class="mr-2"
        prepend-icon="mdi-delete-sweep-outline"
        size="small"
        title="清空"
        variant="text"
        @click="$emit('clear')"
    >
      <span class="toolbar-btn-label">清空</span>
    </v-btn>

    <v-btn
        :disabled="!canExport"
        :loading="exporting"
        color="teal"
        elevation="2"
        prepend-icon="mdi-download"
        size="small"
        title="导出 PDF"
        variant="flat"
        @click="$emit('export')"
    >
      <span class="toolbar-btn-label">导出 PDF</span>
    </v-btn>
  </v-toolbar>
</template>

<script setup>
defineProps({
  pageCount: {type: Number, default: 0},
  canExport: {type: Boolean, default: false},
  exporting: {type: Boolean, default: false},
  disabled: {type: Boolean, default: false},
  originalName: {type: String, default: ''}
})

defineEmits(['add', 'export', 'clear'])
</script>

<style scoped lang="scss">
.assembly-toolbar {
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

  .assembly-toolbar {
    padding-inline: 4px;
  }

  .assembly-toolbar :deep(.v-btn) {
    min-width: 40px;
    padding-inline: 8px;
  }
}
</style>
