<template>
  <div class="image-layout-settings">
    <PageSizeSelector
        :allow-auto="true"
        :allow-neighbor="allowNeighbor"
        :allow-original="allowOriginal"
        :model-value="modelValue"
        @update:model-value="update"
    />

    <v-select
        :items="fitOptions"
        :model-value="modelValue.fit || 'contain'"
        density="comfortable"
        item-title="title"
        item-value="value"
        label="图片适配方式"
        variant="outlined"
        @update:model-value="update({fit: $event})"
    />

    <v-text-field
        :model-value="modelValue.marginMm ?? 0"
        density="comfortable"
        label="页面边距"
        min="0"
        suffix="mm"
        type="number"
        variant="outlined"
        @update:model-value="update({marginMm: Number($event) || 0})"
    />
  </div>
</template>

<script setup>
import PageSizeSelector from './PageSizeSelector.vue'
import {IMAGE_FIT_OPTIONS} from '../constants.js'

const props = defineProps({
  modelValue: {type: Object, default: () => ({})},
  allowOriginal: {type: Boolean, default: true},
  allowNeighbor: {type: Boolean, default: true}
})

const emit = defineEmits(['update:modelValue'])
const fitOptions = IMAGE_FIT_OPTIONS

function update(patch) {
  emit('update:modelValue', {...props.modelValue, ...patch})
}
</script>

<style scoped lang="scss">
.image-layout-settings {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
</style>
