<template>
  <div class="page-size-selector">
    <v-select
        :items="pageSizeOptions"
        :model-value="pageSize"
        density="comfortable"
        item-title="title"
        item-value="value"
        label="页面尺寸"
        variant="outlined"
        @update:model-value="update({pageSize: $event})"
    />

    <div v-if="pageSize === 'custom'" class="custom-size">
      <v-text-field
          :model-value="customWidth"
          density="comfortable"
          label="宽度"
          min="1"
          suffix="mm"
          type="number"
          variant="outlined"
          @update:model-value="updateCustom('width', $event)"
      />
      <v-text-field
          :model-value="customHeight"
          density="comfortable"
          label="高度"
          min="1"
          suffix="mm"
          type="number"
          variant="outlined"
          @update:model-value="updateCustom('height', $event)"
      />
    </div>

    <div v-if="pageSize === 'original'" class="inline-field">
      <v-select
          :items="dpiOptions"
          :model-value="dpi"
          density="comfortable"
          item-title="title"
          item-value="value"
          label="图片 DPI"
          variant="outlined"
          @update:model-value="update({dpi: Number($event)})"
      />
      <div class="field-hint">DPI 只决定页面的物理尺寸，不会改变图片像素。</div>
    </div>

    <div v-if="pageSize === 'neighbor'" class="field-hint">
      使用插入位置相邻页面的尺寸；插入后即使重排也不会改变。
    </div>

    <div v-if="showOrientation" class="orientation-block">
      <div class="field-label">页面方向</div>
      <v-btn-toggle
          :model-value="orientation"
          class="orientation-toggle"
          divided
          density="comfortable"
          mandatory
          variant="outlined"
          @update:model-value="update({orientation: $event})"
      >
        <v-btn
            v-for="item in orientationOptions"
            :key="item.value"
            :value="item.value"
            size="small"
        >
          {{ item.title }}
        </v-btn>
      </v-btn-toggle>
    </div>
  </div>
</template>

<script setup>
import {computed} from 'vue'
import {
    DPI_OPTIONS,
    ORIENTATION_OPTIONS,
    PAGE_SIZE_OPTIONS,
    STANDARD_PAGE_SIZES
} from '../utils/page-sizes.js'

const props = defineProps({
    modelValue: {type: Object, default: () => ({})},
    allowOriginal: {type: Boolean, default: true},
    allowNeighbor: {type: Boolean, default: true},
    allowAuto: {type: Boolean, default: true}
})

const emit = defineEmits(['update:modelValue'])

const pageSize = computed(() => props.modelValue.pageSize || 'A4')
const orientation = computed(() => props.modelValue.orientation || 'auto')
const dpi = computed(() => Number(props.modelValue.dpi) || 96)
const customWidth = computed(() => props.modelValue.customMm?.width ?? 210)
const customHeight = computed(() => props.modelValue.customMm?.height ?? 297)

const pageSizeOptions = computed(() =>
    PAGE_SIZE_OPTIONS.filter((item) => {
        if (item.value === 'original' && !props.allowOriginal) return false
        if (item.value === 'neighbor' && !props.allowNeighbor) return false
        return true
    })
)

const orientationOptions = computed(() =>
    ORIENTATION_OPTIONS.filter((item) => props.allowAuto || item.value !== 'auto')
)

const isStandard = computed(() =>
    STANDARD_PAGE_SIZES.some((item) => item.value === pageSize.value)
)

const showOrientation = computed(() => isStandard.value)

function update(patch) {
    emit('update:modelValue', {...props.modelValue, ...patch})
}

function updateCustom(key, value) {
    update({
        customMm: {
            ...(props.modelValue.customMm || {}),
            [key]: Number(value) || 0
        }
    })
}
</script>

<style scoped lang="scss">
.page-size-selector {
    display: flex;
    flex-direction: column;
    gap: 10px;
}

.custom-size {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
}

.inline-field {
    display: flex;
    flex-direction: column;
    gap: 4px;
}

.field-label {
    margin-bottom: 4px;
    color: rgba(var(--v-theme-on-surface), 0.7);
    font-size: 12px;
    font-weight: 600;
}

.field-hint {
    color: rgba(var(--v-theme-on-surface), 0.55);
    font-size: 11px;
    line-height: 1.6;
}

.orientation-toggle {
    width: 100%;
}

.orientation-toggle :deep(.v-btn) {
    flex: 1;
}
</style>
