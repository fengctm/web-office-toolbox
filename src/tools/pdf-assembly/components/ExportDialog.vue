<template>
  <v-dialog
      :model-value="modelValue"
      max-width="440"
      persistent
      @update:model-value="handleChange"
  >
    <v-card class="export-card">
      <v-card-text class="pa-6">
        <div class="export-head">
          <div class="export-icon">
            <v-icon color="teal" size="30">mdi-file-pdf-box</v-icon>
          </div>
          <div>
            <div class="export-title">
              {{ exporting ? '正在导出 PDF' : '导出完成' }}
            </div>
            <div class="export-sub">
              {{ phase || '准备中...' }}
              <span v-if="total > 0 && current > 0"> · {{ current }} / {{ total }}</span>
            </div>
          </div>
        </div>

        <v-progress-linear
            :model-value="progress"
            class="mt-5"
            color="teal"
            height="8"
            rounded
        />

        <div class="progress-row">
          <span>{{ Math.round(progress) }}%</span>
          <span v-if="exporting">请勿关闭页面</span>
        </div>

        <v-alert
            v-if="error"
            class="mt-4"
            density="compact"
            type="error"
            variant="tonal"
        >
          {{ error }}
        </v-alert>
      </v-card-text>

      <v-card-actions class="px-6 pb-5">
        <v-spacer/>
        <v-btn
            :disabled="!exporting"
            variant="text"
            @click="$emit('cancel')"
        >
          取消导出
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup>
const props = defineProps({
  modelValue: {type: Boolean, default: false},
  progress: {type: Number, default: 0},
  phase: {type: String, default: ''},
  current: {type: Number, default: 0},
  total: {type: Number, default: 0},
  exporting: {type: Boolean, default: false},
  error: {type: String, default: ''}
})

const emit = defineEmits(['update:modelValue', 'cancel'])

function handleChange(value) {
  if (!props.exporting) emit('update:modelValue', value)
}
</script>

<style scoped lang="scss">
.export-card {
  border-radius: 18px;
}

.export-head {
  display: flex;
  align-items: center;
  gap: 14px;
}

.export-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  border-radius: 16px;
  background: rgba(var(--v-theme-primary), 0.1);
}

.export-title {
  font-size: 16px;
  font-weight: 800;
}

.export-sub {
  margin-top: 2px;
  color: rgba(var(--v-theme-on-surface), 0.55);
  font-size: 12px;
}

.progress-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 6px;
  color: rgba(var(--v-theme-on-surface), 0.55);
  font-size: 11px;
}
</style>
