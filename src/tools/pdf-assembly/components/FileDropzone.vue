<template>
  <div
      :class="{'is-dragging': dragging, 'is-compact': compact, 'is-disabled': disabled}"
      class="file-dropzone"
      @click="openPicker"
      @dragleave.prevent="dragging = false"
      @dragover.prevent="dragging = true"
      @drop.prevent="handleDrop"
  >
    <input
        ref="inputRef"
        :accept="accept"
        :multiple="multiple"
        hidden
        type="file"
        @change="handleChange"
    >

    <div class="drop-icon">
      <v-icon :size="compact ? 26 : 40">mdi-cloud-upload-outline</v-icon>
    </div>
    <div class="drop-title">{{ label }}</div>
    <div class="drop-hint">{{ hint }}</div>
  </div>
</template>

<script setup>
import {ref} from 'vue'

const props = defineProps({
  accept: {
    type: String,
    default: '.pdf,image/jpeg,image/png,image/webp,image/bmp,image/gif,image/avif'
  },
  multiple: {type: Boolean, default: true},
  label: {type: String, default: '点击选择或拖拽文件到这里'},
  hint: {type: String, default: '支持 PDF 与常见图片格式，全部在本地处理'},
  compact: {type: Boolean, default: false},
  disabled: {type: Boolean, default: false}
})

const emit = defineEmits(['files'])
const inputRef = ref(null)
const dragging = ref(false)

function openPicker() {
  if (props.disabled) return
  inputRef.value?.click()
}

function emitFiles(fileList) {
  const files = Array.from(fileList || [])
  if (files.length === 0) return
  emit('files', props.multiple ? files : files.slice(0, 1))
}

function handleChange(event) {
  emitFiles(event.target.files)
  event.target.value = ''
}

function handleDrop(event) {
  dragging.value = false
  if (props.disabled) return
  emitFiles(event.dataTransfer?.files)
}
</script>

<style scoped lang="scss">
.file-dropzone {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  min-height: 240px;
  padding: 28px 20px;
  border: 1.5px dashed rgba(var(--v-theme-primary), 0.35);
  border-radius: 18px;
  background: rgba(var(--v-theme-primary), 0.03);
  color: rgb(var(--v-theme-on-surface));
  cursor: pointer;
  text-align: center;
  transition: border-color 0.2s ease, background 0.2s ease, transform 0.2s ease;

  &:hover:not(.is-disabled),
  &.is-dragging {
    border-color: rgb(var(--v-theme-primary));
    background: rgba(var(--v-theme-primary), 0.07);
  }

  &.is-dragging {
    transform: scale(0.995);
  }

  &.is-disabled {
    opacity: 0.55;
    cursor: default;
  }

  &.is-compact {
    min-height: 120px;
    padding: 16px;
    border-radius: 12px;
  }
}

.drop-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 58px;
  height: 58px;
  border-radius: 50%;
  background: rgba(var(--v-theme-primary), 0.1);
  color: rgb(var(--v-theme-primary));

  .is-compact & {
    width: 42px;
    height: 42px;
  }
}

.drop-title {
  font-size: 15px;
  font-weight: 700;
}

.drop-hint {
  max-width: 420px;
  color: rgba(var(--v-theme-on-surface), 0.58);
  font-size: 12px;
  line-height: 1.6;
}
</style>
