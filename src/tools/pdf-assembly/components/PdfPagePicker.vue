<template>
  <v-dialog
      :model-value="modelValue"
      max-width="960"
      scrollable
      @update:model-value="$emit('update:modelValue', $event)"
  >
    <v-card class="picker-card">
      <v-toolbar density="comfortable" flat>
        <v-toolbar-title class="text-subtitle-1 font-weight-bold">
          {{ title || '选择要插入的页码' }}
        </v-toolbar-title>
        <v-spacer/>
        <v-chip class="mr-3" size="small" variant="tonal">
          已选 {{ selected.size }} / {{ pageCount }} 页
        </v-chip>
        <v-btn icon="mdi-close" variant="text" @click="close"/>
      </v-toolbar>

      <v-divider/>

      <v-card-text class="picker-body">
        <div class="picker-tools">
          <v-text-field
              v-model="rangeText"
              :error-messages="rangeError"
              clearable
              density="compact"
              hide-details="auto"
              label="页码范围，例如 1-3,5"
              variant="outlined"
              @keyup.enter="applyRange"
          >
            <template #append-inner>
              <v-btn size="small" variant="text" @click="applyRange">应用</v-btn>
            </template>
          </v-text-field>

          <div class="tool-buttons">
            <v-btn size="small" variant="tonal" @click="selectAll">全选</v-btn>
            <v-btn size="small" variant="tonal" @click="clearAll">清空</v-btn>
            <v-btn size="small" variant="tonal" @click="invert">反选</v-btn>
          </div>
        </div>

        <v-alert
            v-if="error"
            class="mt-3"
            density="compact"
            type="error"
            variant="tonal"
        >
          {{ error }}
        </v-alert>

        <div v-if="loading" class="picker-loading">
          <v-progress-circular color="teal" indeterminate size="28"/>
          <span>正在读取 PDF 页面...</span>
        </div>

        <div v-else class="picker-grid">
          <PdfPickerPage
              v-for="index in pageCount"
              :key="index - 1"
              :pdf-doc="pdfDoc"
              :page-index="index - 1"
              :selected="selected.has(index - 1)"
              @toggle="toggle"
          />
        </div>
      </v-card-text>

      <v-divider/>

      <v-card-actions class="px-4 py-3">
        <span class="selection-hint">
          {{ selectionHint }}
        </span>
        <v-spacer/>
        <v-btn variant="text" @click="close">取消</v-btn>
        <v-btn
            :disabled="selected.size === 0 || loading || !!error"
            color="teal"
            variant="flat"
            @click="confirm"
        >
          确认选择
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup>
import {computed, onBeforeUnmount, ref, shallowRef, watch} from 'vue'
import {isPasswordError, openPdfDocument} from '@/utils-scripts/pdfjs.js'
import {formatPageRanges, parsePageRanges} from '../utils/page-ranges.js'
import PdfPickerPage from './PdfPickerPage.vue'

const props = defineProps({
  modelValue: {type: Boolean, default: false},
  file: {type: Object, default: null},
  pageCount: {type: Number, default: 0},
  initialIndices: {type: Array, default: () => []},
  title: {type: String, default: ''}
})

const emit = defineEmits(['update:modelValue', 'confirm'])

// pdf.js 对象内部使用私有字段，不能被 Vue 深度代理
const pdfDoc = shallowRef(null)
const loading = ref(false)
const error = ref('')
const selected = ref(new Set())
const rangeText = ref('')
const rangeError = ref('')
let loadToken = 0

const selectionHint = computed(() => {
  if (selected.value.size === 0) return '至少选择 1 页'
  return formatPageRanges([...selected.value])
})

function resetSelection() {
  const initial = props.initialIndices?.length
      ? props.initialIndices
      : Array.from({length: props.pageCount}, (_, index) => index)
  selected.value = new Set(initial)
  rangeText.value = formatPageRanges(initial)
  rangeError.value = ''
}

async function loadDocument() {
  if (!props.file || props.pageCount === 0) return

  const token = ++loadToken
  await destroyDocument()
  if (token !== loadToken) return

  loading.value = true
  error.value = ''
  try {
    const bytes = new Uint8Array(await props.file.arrayBuffer())
    const doc = await openPdfDocument({data: bytes})

    if (token !== loadToken || !props.modelValue) {
      await doc.destroy().catch(() => {})
      return
    }

    pdfDoc.value = doc
    resetSelection()
  } catch (e) {
    if (isPasswordError(e)) {
      error.value = '暂不支持加密 PDF，请先移除密码后再试'
    } else {
      error.value = 'PDF 页面读取失败，文件可能已损坏'
    }
  } finally {
    if (token === loadToken) loading.value = false
  }
}

async function destroyDocument() {
  const doc = pdfDoc.value
  pdfDoc.value = null
  if (!doc) return
  try {
    await doc.destroy()
  } catch (e) {
    console.warn('[pdf-assembly] 释放页码预览失败:', e)
  }
}

watch(
    () => props.modelValue,
    (visible) => {
      if (visible) {
        loadDocument()
      } else {
        loadToken += 1
        destroyDocument()
      }
    }
)

onBeforeUnmount(() => {
  loadToken += 1
  destroyDocument()
})

function toggle(index) {
  const next = new Set(selected.value)
  if (next.has(index)) next.delete(index)
  else next.add(index)
  selected.value = next
  rangeText.value = formatPageRanges([...next])
}

function selectAll() {
  selected.value = new Set(Array.from({length: props.pageCount}, (_, index) => index))
  rangeText.value = formatPageRanges([...selected.value])
}

function clearAll() {
  selected.value = new Set()
  rangeText.value = ''
}

function invert() {
  const next = new Set()
  for (let index = 0; index < props.pageCount; index += 1) {
    if (!selected.value.has(index)) next.add(index)
  }
  selected.value = next
  rangeText.value = formatPageRanges([...next])
}

function applyRange() {
  try {
    const indices = parsePageRanges(rangeText.value, props.pageCount)
    selected.value = new Set(indices)
    rangeError.value = ''
  } catch (e) {
    rangeError.value = e.message
  }
}

function close() {
  emit('update:modelValue', false)
}

function confirm() {
  emit('confirm', [...selected.value].sort((a, b) => a - b))
  close()
}
</script>

<style scoped lang="scss">
.picker-card {
  display: flex;
  flex-direction: column;
  max-height: 86vh;
}

.picker-body {
  flex: 1;
  overflow-y: auto;
}

.picker-tools {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
}

.picker-tools .v-text-field {
  flex: 1;
  min-width: 240px;
}

.tool-buttons {
  display: flex;
  gap: 6px;
  padding-top: 2px;
}

.picker-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 220px;
  color: rgba(var(--v-theme-on-surface), 0.6);
  font-size: 13px;
}

.picker-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
  gap: 8px;
  margin-top: 14px;
}

.selection-hint {
  overflow: hidden;
  max-width: 60%;
  color: rgba(var(--v-theme-on-surface), 0.55);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
