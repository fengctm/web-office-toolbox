<template>
  <v-card class="pdf-split-tool" elevation="2">
    <SplitToolbar
        :can-export="canExport"
        :disabled="loading || exporting"
        :exporting="exporting"
        :file-name="originalName"
        :page-count="pageCount"
        :selected-count="selectedCount"
        @change-file="handleChangeFile"
        @export="handleExport"
    />

    <div class="split-body">
      <div v-if="pageCount === 0" class="empty-state">
        <div class="empty-copy">
          <div class="empty-icon">
            <v-icon size="42">mdi-content-cut</v-icon>
          </div>
          <h2>拆分你的 PDF</h2>
          <p>
            上传 PDF 后勾选需要的页面，导出为一份新的 PDF。原始文件不会被修改。
          </p>
          <div class="feature-list">
            <span><v-icon size="16">mdi-check</v-icon> 勾选任意页面</span>
            <span><v-icon size="16">mdi-check</v-icon> 保留文字与矢量</span>
            <span><v-icon size="16">mdi-check</v-icon> 纯前端本地处理</span>
          </div>
        </div>

        <div class="empty-drop">
          <PDFSecureUpload
              label="选择或拖拽 PDF"
              @reset="handleUploadReset"
              @success="handleUpload"
          />
          <div class="secure-hint">
            加密 PDF 会在本地解密后处理，密码不会上传。
          </div>
        </div>
      </div>

      <template v-else>
        <v-alert
            class="structure-alert"
            density="compact"
            icon="mdi-information-outline"
            type="info"
            variant="tonal"
        >
          导出时会重建为新 PDF，原文档的书签、表单、附件和数字签名不会保留；
          页面文字、矢量与清晰度会保留。
        </v-alert>

        <div class="selection-bar">
          <div class="selection-summary">
            <v-chip color="teal" size="small" variant="tonal">
              已选 {{ selectedCount }} / {{ pageCount }} 页
            </v-chip>
            <span :class="{'is-empty': selectedCount === 0}" class="range-preview">
              {{ selectedCount ? rangePreview : '勾选页面或输入页码范围后导出' }}
            </span>
          </div>

          <div class="selection-tools">
            <v-text-field
                v-model="rangeText"
                :disabled="loading || exporting"
                :error-messages="rangeError"
                class="range-field"
                density="compact"
                hide-details="auto"
                label="页码范围，例如 1-3,5"
                variant="outlined"
                @keyup.enter="handleApplyRange"
            >
              <template #append-inner>
                <v-btn size="small" variant="text" @click="handleApplyRange">应用</v-btn>
              </template>
            </v-text-field>

            <v-btn
                :disabled="loading || exporting"
                size="small"
                variant="tonal"
                @click="handleSelectAll"
            >
              全选
            </v-btn>
            <v-btn
                :disabled="loading || exporting"
                size="small"
                variant="tonal"
                @click="handleClearSelection"
            >
              清空
            </v-btn>
            <v-btn
                :disabled="loading || exporting"
                size="small"
                variant="tonal"
                @click="handleInvert"
            >
              反选
            </v-btn>
          </div>
        </div>

        <div
            class="page-grid"
            @click.capture="handleGridClickCapture"
            @pointercancel="endDrag"
            @pointerdown="handleGridPointerDown"
            @pointerover="handleGridPointerOver"
        >
          <PageSelectCard
              v-for="index in pageCount"
              :key="index - 1"
              :disabled="loading || exporting"
              :page-index="index - 1"
              :selected="selected.has(index - 1)"
              :source="source"
              @activate="handleActivate"
              @preview="handlePreview"
          />
        </div>
      </template>
    </div>

    <ExportDialog
        v-model="showExport"
        :current="progressCurrent"
        :exporting="exporting"
        :phase="progressPhase"
        :progress="progress"
        :total="progressTotal"
        @cancel="cancelExport"
    />

    <PagePreviewDialog
        v-model="showPreview"
        v-model:page-index="previewIndex"
        :page-count="pageCount"
        :selected="selected.has(previewIndex)"
        :source="source"
        @toggle="handlePreviewToggle"
    />

    <v-overlay
        :model-value="loading"
        class="align-center justify-center"
        persistent
    >
      <v-card class="pa-6 text-center loading-card">
        <v-progress-circular color="teal" indeterminate size="42"/>
        <div class="mt-4 text-body-2">{{ loadingText || '正在处理...' }}</div>
      </v-card>
    </v-overlay>

    <NotificationSnackbar
        v-model="snackbar.show"
        :color="snackbar.color"
        :message="snackbar.message"
        :timeout="snackbar.timeout"
    />
  </v-card>
</template>

<script setup>
import {computed, onBeforeUnmount, provide, ref} from 'vue'
import PDFSecureUpload from '@/components/PDFSecureUpload.vue'
import NotificationSnackbar from '@/components/NotificationSnackbar.vue'
import ExportDialog from '@/tools/pdf-assembly/components/ExportDialog.vue'
import {downloadPdf} from '@/tools/pdf-assembly/utils/download.js'
import {formatPageRanges} from '@/tools/pdf-assembly/utils/page-ranges.js'
import {MAX_PAGES_WARN} from '@/tools/pdf-assembly/constants.js'
import {DRAG_THRESHOLD} from './constants.js'
import {usePdfSplit} from './composables/usePdfSplit.js'
import SplitToolbar from './components/SplitToolbar.vue'
import PageSelectCard from './components/PageSelectCard.vue'
import PagePreviewDialog from './components/PagePreviewDialog.vue'

const {
  source,
  originalName,
  pageCount,
  selected,
  selectedCount,
  selectedIndices,
  loading,
  loadingText,
  exporting,
  progress,
  progressPhase,
  progressCurrent,
  progressTotal,
  canExport,
  thumbnails,
  loadPdf,
  togglePage,
  setPageSelected,
  toggleRange,
  selectAll,
  clearSelection,
  invertSelection,
  applyRange,
  exportSelected,
  cancelExport,
  resetAll,
  dispose
} = usePdfSplit()

provide('pdfSplitThumbnails', thumbnails)

const rangeText = ref('')
const rangeError = ref('')
const showExport = ref(false)
const showPreview = ref(false)
const previewIndex = ref(0)
const snackbar = ref({show: false, message: '', color: 'info', timeout: 4000})
let lastClickedIndex = -1
let drag = null
let suppressClick = false

const rangePreview = computed(() =>
  selectedCount.value ? formatPageRanges(selectedIndices.value) : ''
)

function notify(message, color = 'info', timeout = 4000) {
  snackbar.value = {show: true, message, color, timeout}
}

function syncRange() {
  rangeText.value = formatPageRanges(selectedIndices.value)
  rangeError.value = ''
}

function clearRangeState() {
  rangeText.value = ''
  rangeError.value = ''
}

async function handleUpload({file, password} = {}) {
  if (!file) return

  try {
    await loadPdf(file, password || '')
    lastClickedIndex = -1
    syncRange()
    if (pageCount.value > MAX_PAGES_WARN) {
      notify(`PDF 已加载，共 ${pageCount.value} 页，缩略图会按需加载`, 'warning', 6000)
    } else {
      notify('PDF 已加载，请勾选需要导出的页面', 'success')
    }
  } catch (error) {
    console.error('[pdf-split] PDF 加载失败:', error)
    notify(error?.message || 'PDF 加载失败', 'error', 6000)
  }
}

function handleUploadReset() {
  resetAll()
  clearRangeState()
  lastClickedIndex = -1
  showPreview.value = false
  drag = null
  suppressClick = false
}

function handleActivate({pageIndex, shift}) {
  if (shift && lastClickedIndex >= 0) {
    toggleRange(lastClickedIndex, pageIndex)
  } else {
    togglePage(pageIndex)
    lastClickedIndex = pageIndex
  }
  syncRange()
}

function handlePreview(index) {
  previewIndex.value = index
  showPreview.value = true
}

function handlePreviewToggle(index) {
  togglePage(index)
  syncRange()
}

function endDrag() {
  if (!drag) return
  suppressClick = drag.moved
  if (drag.moved) lastClickedIndex = drag.startIndex
  drag = null
  window.removeEventListener('pointerup', endDrag)
}

function handleGridPointerDown(event) {
  if (event.button !== 0 || event.pointerType !== 'mouse') return
  if (loading.value || exporting.value) return
  if (event.target.closest('.preview-btn')) return

  const card = event.target.closest('[data-page-index]')
  if (!card) return

  const index = Number(card.dataset.pageIndex)
  if (!Number.isInteger(index)) return

  drag = {
    startIndex: index,
    startX: event.clientX,
    startY: event.clientY,
    moved: false,
    paint: !selected.value.has(index)
  }
  window.addEventListener('pointerup', endDrag)
}

function handleGridPointerOver(event) {
  if (!drag) return
  if (!drag.moved) {
    const dx = Math.abs(event.clientX - drag.startX)
    const dy = Math.abs(event.clientY - drag.startY)
    if (dx < DRAG_THRESHOLD && dy < DRAG_THRESHOLD) return
    drag.moved = true
    setPageSelected(drag.startIndex, drag.paint)
  }

  const card = event.target.closest('[data-page-index]')
  if (!card) return

  const index = Number(card.dataset.pageIndex)
  if (!Number.isInteger(index)) return

  setPageSelected(index, drag.paint)
  syncRange()
}

function handleGridClickCapture(event) {
  if (!suppressClick) return
  suppressClick = false
  event.stopPropagation()
  event.preventDefault()
}

function handleSelectAll() {
  selectAll()
  syncRange()
}

function handleClearSelection() {
  clearSelection()
  syncRange()
}

function handleInvert() {
  invertSelection()
  syncRange()
}

function handleApplyRange() {
  try {
    applyRange(rangeText.value)
    rangeText.value = formatPageRanges(selectedIndices.value)
    rangeError.value = ''
  } catch (error) {
    rangeError.value = error.message
  }
}

function handleChangeFile() {
  resetAll()
  clearRangeState()
  lastClickedIndex = -1
  showPreview.value = false
  drag = null
  suppressClick = false
}

async function handleExport() {
  if (!canExport.value) return

  showExport.value = true
  try {
    const count = selectedCount.value
    const bytes = await exportSelected()
    const baseName = (originalName.value || 'document').replace(/\.pdf$/i, '')
    downloadPdf(bytes, `${baseName}_拆分.pdf`)
    showExport.value = false
    notify(`已导出 ${count} 页`, 'success', 5000)
  } catch (error) {
    showExport.value = false
    if (error?.name === 'AbortError') {
      notify('已取消导出', 'info')
      return
    }
    console.error('[pdf-split] 导出 PDF 失败:', error)
    notify(error?.message || '导出失败', 'error', 6000)
  }
}

onBeforeUnmount(dispose)
</script>

<style scoped lang="scss">
.pdf-split-tool {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 520px;
  overflow: hidden;
  border-radius: 20px;
  background: rgb(var(--v-theme-background));
}

.split-body {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
}

.empty-state {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(280px, 420px);
  gap: 40px;
  align-items: center;
  padding: 36px 28px;
}

.empty-copy {
  min-width: 0;

  h2 {
    margin: 18px 0 10px;
    font-size: 26px;
    font-weight: 800;
    letter-spacing: -0.02em;
  }

  p {
    max-width: 520px;
    color: rgba(var(--v-theme-on-surface), 0.62);
    font-size: 13px;
    line-height: 1.8;
  }
}

.empty-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 72px;
  height: 72px;
  border-radius: 22px;
  background: linear-gradient(135deg, rgba(var(--v-theme-primary), 0.18), rgba(var(--v-theme-primary), 0.04));
  color: rgb(var(--v-theme-primary));
}

.feature-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
  margin-top: 18px;

  span {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: rgba(var(--v-theme-on-surface), 0.6);
    font-size: 12px;
  }

  .v-icon {
    color: rgb(var(--v-theme-primary));
  }
}

.empty-drop {
  min-width: 0;
}

.secure-hint {
  margin-top: 10px;
  color: rgba(var(--v-theme-on-surface), 0.5);
  font-size: 11px;
  line-height: 1.6;
  text-align: center;
}

.structure-alert {
  margin-bottom: 14px;
  font-size: 12px;
  line-height: 1.7;
}

.selection-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px 16px;
  margin-bottom: 14px;
  padding: 12px;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 14px;
  background: rgba(var(--v-theme-surface), 0.6);
}

.selection-summary {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}

.range-preview {
  min-width: 0;
  overflow: hidden;
  color: rgba(var(--v-theme-on-surface), 0.55);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;

  &.is-empty {
    color: rgba(var(--v-theme-on-surface), 0.45);
  }
}

.selection-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 6px;
}

.range-field {
  min-width: 200px;
  max-width: 240px;
}

.page-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 14px;
  align-items: start;
  user-select: none;
}

.loading-card {
  border-radius: 16px;
}

@media (max-width: 900px) {
  .empty-state {
    grid-template-columns: 1fr;
    gap: 24px;
    padding: 24px 16px;
  }
}

@media (max-width: 600px) {
  .split-body {
    padding: 10px;
  }

  .selection-bar {
    padding: 10px;
  }

  .range-field {
    width: 100%;
    max-width: none;
  }

  .page-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
}
</style>
