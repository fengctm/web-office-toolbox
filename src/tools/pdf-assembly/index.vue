<template>
  <v-card class="pdf-assembly-tool" elevation="2">
    <AssemblyToolbar
        :can-export="canExport"
        :disabled="pageCount === 0 || loading || exporting"
        :exporting="exporting"
        :original-name="originalName"
        :page-count="pageCount"
        @add="openInsertForSelection"
        @clear="showClear = true"
        @export="handleExport"
    />

    <div class="assembly-body">
      <EmptyState
          v-if="pageCount === 0"
          :loading="loading"
          :loading-text="loadingText"
          @reset="selectedPageId = ''"
          @success="handleMainPdf"
      />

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

        <PageGrid
            :disabled="loading || exporting"
            :pages="pages"
            :selected-id="selectedPageId"
            :sources="sources"
            @duplicate="handleDuplicate"
            @insert="openInsertForSelection"
            @insert-after="openInsert"
            @move-down="handleMoveDown"
            @move-up="handleMoveUp"
            @remove="handleRemove"
            @reorder="handleReorder"
            @rotate="handleRotate"
            @select="selectedPageId = $event"
        />
      </template>
    </div>

    <InsertDialog
        v-model="showInsert"
        :anchor-label="anchorLabel"
        :anchor-page-id="insertAnchorId"
        :on-insert="handleInsert"
        :reference-size="insertReferenceSize"
    />

    <ExportDialog
        v-model="showExport"
        :current="progressCurrent"
        :error="exportError"
        :exporting="exporting"
        :phase="progressPhase"
        :progress="progress"
        :total="progressTotal"
        @cancel="cancelExport"
    />

    <v-dialog v-model="showClear" max-width="400">
      <v-card class="clear-card">
        <v-card-title class="text-subtitle-1 font-weight-bold">清空所有页面？</v-card-title>
        <v-card-text class="text-body-2">
          当前编排的 {{ pageCount }} 页会被移除，已加载的文件也会释放。此操作不可撤销。
        </v-card-text>
        <v-card-actions>
          <v-spacer/>
          <v-btn variant="text" @click="showClear = false">取消</v-btn>
          <v-btn color="error" variant="flat" @click="handleClear">清空</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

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
import {usePdfAssembly} from './composables/usePdfAssembly.js'
import {downloadPdf} from './utils/download.js'
import {MAX_FILE_MB_WARN, MAX_PAGES_WARN} from './constants.js'
import AssemblyToolbar from './components/AssemblyToolbar.vue'
import EmptyState from './components/EmptyState.vue'
import PageGrid from './components/PageGrid.vue'
import InsertDialog from './components/InsertDialog.vue'
import ExportDialog from './components/ExportDialog.vue'
import NotificationSnackbar from '@/components/NotificationSnackbar.vue'

const {
  pages,
  sources,
  originalName,
  loading,
  loadingText,
  exporting,
  progress,
  progressPhase,
  progressCurrent,
  progressTotal,
  pageCount,
  canExport,
  thumbnails,
  getReferenceSize,
  loadMainPdf,
  insertContents,
  removePage,
  duplicatePage,
  rotatePage,
  movePage,
  reorder,
  clearAll,
  exportPdf,
  cancelExport,
  dispose
} = usePdfAssembly()

provide('pdfAssemblyThumbnails', thumbnails)

const selectedPageId = ref('')
const showInsert = ref(false)
const insertAnchorId = ref('')
const showExport = ref(false)
const exportError = ref('')
const showClear = ref(false)

const snackbar = ref({
  show: false,
  message: '',
  color: 'info',
  timeout: 4000
})

const anchorLabel = computed(() => {
  if (!insertAnchorId.value) return '文档末尾'
  const index = pages.value.findIndex((page) => page.id === insertAnchorId.value)
  return index >= 0 ? `第 ${index + 1} 页之后` : '文档末尾'
})

const insertReferenceSize = computed(() => getReferenceSize(insertAnchorId.value))

function notify(message, color = 'info', timeout = 4000) {
  snackbar.value = {show: true, message, color, timeout}
}

function openInsert(anchorPageId = '') {
  if (loading.value || exporting.value) return
  insertAnchorId.value = anchorPageId || ''
  showInsert.value = true
}

function openInsertForSelection() {
  const selectedExists = pages.value.some((page) => page.id === selectedPageId.value)
  openInsert(selectedExists ? selectedPageId.value : '')
}

async function handleMainPdf(result) {
  const {file, password} = result || {}
  if (!file) return

  if (file.size > MAX_FILE_MB_WARN * 1024 * 1024) {
    notify(`文件较大（${Math.round(file.size / 1024 / 1024)} MB），解析和导出可能较慢`, 'warning', 6000)
  }

  try {
    await loadMainPdf(file, password || '')
    selectedPageId.value = ''
    if (pageCount.value > MAX_PAGES_WARN) {
      notify(`当前文档共 ${pageCount.value} 页，缩略图会按需加载`, 'warning', 6000)
    } else {
      notify(password ? 'PDF 已解密并加载' : 'PDF 已加载', 'success')
    }
  } catch (error) {
    console.error('[pdf-assembly] 主 PDF 加载失败:', error)
    notify(error?.message || 'PDF 加载失败', 'error', 6000)
  }
}

async function handleInsert(payload) {
  try {
    const count = await insertContents(payload, insertAnchorId.value)
    notify(`已插入 ${count} 页`, 'success')
    return count
  } catch (error) {
    console.error('[pdf-assembly] 插入内容失败:', error)
    notify(error?.message || '插入失败', 'error', 6000)
    throw error
  }
}

function handleReorder(nextPages) {
  reorder(nextPages)
}

function handleRemove(pageId) {
  removePage(pageId)
  if (selectedPageId.value === pageId) selectedPageId.value = ''
  notify('已删除 1 页', 'info')
}

function handleDuplicate(pageId) {
  duplicatePage(pageId)
  notify('已复制 1 页', 'success')
}

function handleRotate(pageId) {
  rotatePage(pageId)
}

function handleMoveUp(pageId) {
  movePage(pageId, -1)
}

function handleMoveDown(pageId) {
  movePage(pageId, 1)
}

function handleClear() {
  clearAll()
  selectedPageId.value = ''
  showClear.value = false
  notify('已清空所有页面', 'info')
}

async function handleExport() {
  if (!canExport.value) return

  showExport.value = true
  exportError.value = ''

  try {
    const bytes = await exportPdf()
    const baseName = (originalName.value || 'document').replace(/\.pdf$/i, '')
    downloadPdf(bytes, `${baseName}_编排.pdf`)
    showExport.value = false
    notify('导出成功，文件已开始下载', 'success', 5000)
  } catch (error) {
    showExport.value = false
    if (error?.name === 'AbortError') {
      notify('已取消导出', 'info')
      return
    }
    console.error('[pdf-assembly] 导出 PDF 失败:', error)
    exportError.value = error?.message || '导出失败'
    notify(error?.message || '导出失败', 'error', 6000)
  }
}

onBeforeUnmount(() => {
  cancelExport()
  dispose()
})
</script>

<style scoped lang="scss">
.pdf-assembly-tool {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 520px;
  overflow: hidden;
  border-radius: 20px;
  background: rgb(var(--v-theme-background));
}

.assembly-body {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
}

.structure-alert {
  margin-bottom: 14px;
  font-size: 12px;
  line-height: 1.7;
}

.clear-card,
.loading-card {
  border-radius: 16px;
}

@media (max-width: 600px) {
  .assembly-body {
    padding: 10px;
  }

  .structure-alert {
    margin-bottom: 10px;
  }
}
</style>
