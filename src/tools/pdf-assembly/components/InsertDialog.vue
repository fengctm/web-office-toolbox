<template>
  <v-dialog
      :model-value="modelValue"
      max-width="920"
      scrollable
      @update:model-value="handleDialogChange"
  >
    <v-card class="insert-card">
      <v-toolbar density="comfortable" flat>
        <v-toolbar-title class="text-subtitle-1 font-weight-bold">
          插入内容
        </v-toolbar-title>
        <v-chip class="mr-3" size="small" variant="tonal">
          {{ anchorLabel || '文档末尾' }}
        </v-chip>
        <v-btn icon="mdi-close" variant="text" @click="close"/>
      </v-toolbar>

      <v-divider/>

      <v-card-text class="insert-body">
        <FileDropzone
            compact
            hint="可一次选择多个 PDF / 图片，按列表顺序插入"
            label="添加 PDF 或图片"
            :disabled="loadingInsert"
            @files="handleFiles"
        />

        <div class="queue-header">
          <span>待插入内容</span>
          <span class="queue-count">{{ queue.length }} 项 · {{ totalPagesToInsert }} 页</span>
        </div>

        <div v-if="queue.length === 0" class="queue-empty">
          还没有待插入内容，先添加 PDF、图片或空白页。
        </div>

        <div v-else class="queue-list">
          <div v-for="(item, index) in queue" :key="item.key" class="queue-item">
            <div class="queue-thumb">
              <img
                  v-if="item.kind === 'image' && item.preview?.url"
                  :alt="item.name"
                  :src="item.preview.url"
              >
              <v-icon v-else :size="24">
                {{ item.kind === 'pdf' ? 'mdi-file-pdf-box' : item.kind === 'image' ? 'mdi-image-outline' : 'mdi-file-outline' }}
              </v-icon>
            </div>

            <div class="queue-main">
              <div class="queue-title">
                <span class="queue-name">{{ item.kind === 'blank' ? '空白页' : item.name }}</span>
                <v-chip
                    v-if="item.kind === 'pdf' && item.status === 'ready'"
                    size="x-small"
                    variant="tonal"
                >
                  共 {{ item.pageCount }} 页
                </v-chip>
                <v-chip
                    v-if="item.kind === 'image' && item.preview"
                    size="x-small"
                    variant="tonal"
                >
                  {{ item.preview.width }} × {{ item.preview.height }}
                </v-chip>
              </div>

              <div class="queue-sub">
                <template v-if="item.kind === 'pdf'">
                  <template v-if="item.status === 'parsing'">
                    {{ item.progress === 'decrypt' ? '正在解密 PDF...' : `正在解析 ${item.progress || ''}` }}
                  </template>
                  <template v-else-if="item.status === 'error'">
                    <span class="error-text">{{ item.error }}</span>
                  </template>
                  <template v-else-if="item.status === 'locked'">
                    <div class="field-hint">该 PDF 已加密，请输入密码解锁</div>
                    <div class="unlock-row">
                      <v-text-field
                          v-model="item.password"
                          density="compact"
                          hide-details
                          placeholder="输入 PDF 密码"
                          style="max-width: 190px"
                          type="password"
                          variant="outlined"
                          @keyup.enter="unlockPdfItem(item)"
                      />
                      <v-btn
                          :loading="item.unlocking"
                          color="teal"
                          size="small"
                          variant="tonal"
                          @click="unlockPdfItem(item)"
                      >
                        解锁
                      </v-btn>
                    </div>
                    <div v-if="item.passwordError" class="error-text mt-1">
                      {{ item.passwordError }}
                    </div>
                  </template>
                  <template v-else>
                    已选 {{ item.selectedIndices.length }} 页
                    <span class="range-text">{{ formatPageRanges(item.selectedIndices) }}</span>
                  </template>
                </template>

                <template v-else-if="item.kind === 'image'">
                  <span v-if="item.error" class="error-text">{{ item.error }}</span>
                  <span v-else>图片将生成一页</span>
                </template>

                <template v-else>
                  <v-text-field
                      v-model.number="item.count"
                      density="compact"
                      hide-details
                      label="页数"
                      max="20"
                      min="1"
                      style="max-width: 110px"
                      type="number"
                      variant="outlined"
                  />
                </template>
              </div>
            </div>

            <div class="queue-actions">
              <v-btn
                  v-if="item.kind === 'pdf' && item.status === 'ready'"
                  size="small"
                  variant="tonal"
                  @click="openPicker(item)"
              >
                选择页码
              </v-btn>

              <v-btn
                  :disabled="index === 0 || loadingInsert"
                  density="comfortable"
                  icon="mdi-arrow-up"
                  size="x-small"
                  variant="text"
                  @click="moveItem(index, -1)"
              />
              <v-btn
                  :disabled="index === queue.length - 1 || loadingInsert"
                  density="comfortable"
                  icon="mdi-arrow-down"
                  size="x-small"
                  variant="text"
                  @click="moveItem(index, 1)"
              />
              <v-btn
                  :disabled="loadingInsert"
                  density="comfortable"
                  icon="mdi-close"
                  size="x-small"
                  variant="text"
                  @click="removeItem(index)"
              />
            </div>
          </div>
        </div>

        <div class="add-blank-row">
          <v-btn
              :disabled="loadingInsert"
              prepend-icon="mdi-file-plus-outline"
              size="small"
              variant="tonal"
              @click="addBlankItem"
          >
            添加空白页
          </v-btn>
        </div>

        <v-divider class="my-4"/>

        <div v-if="hasImages" class="settings-block">
          <div class="settings-title">图片页面设置</div>
          <ImageLayoutSettings
              v-model="imageOptions"
              :allow-neighbor="true"
              :allow-original="true"
          />
        </div>

        <div v-if="hasBlanks" class="settings-block">
          <div class="settings-title">空白页设置</div>
          <PageSizeSelector
              v-model="blankOptions"
              :allow-auto="false"
              :allow-neighbor="true"
              :allow-original="false"
          />
        </div>

        <v-alert
            v-if="queueError"
            class="mt-4"
            density="compact"
            type="error"
            variant="tonal"
        >
          {{ queueError }}
        </v-alert>
      </v-card-text>

      <v-divider/>

      <v-card-actions class="px-4 py-3">
        <span class="insert-hint">
          PDF 页面保持原始尺寸，不会转成图片。
        </span>
        <v-spacer/>
        <v-btn :disabled="loadingInsert" variant="text" @click="close">取消</v-btn>
        <v-btn
            :disabled="loadingInsert || queue.length === 0 || totalPagesToInsert === 0"
            :loading="loadingInsert"
            color="teal"
            variant="flat"
            @click="confirmInsert"
        >
          插入 {{ totalPagesToInsert }} 页
        </v-btn>
      </v-card-actions>
    </v-card>

    <PdfPagePicker
        v-model="showPicker"
        :file="pickerItem?.file"
        :initial-indices="pickerItem?.selectedIndices || []"
        :page-count="pickerItem?.pageCount || 0"
        :title="pickerItem ? `选择 ${pickerItem.name} 的页码` : ''"
        @confirm="handlePickerConfirm"
    />
  </v-dialog>
</template>

<script setup>
import {computed, onBeforeUnmount, ref, watch} from 'vue'
import {isPdfFile, parsePdfSource} from '../composables/usePdfSources.js'
import {formatPageRanges} from '../utils/page-ranges.js'
import {isImageFile, readImagePreview} from '../utils/image-processor.js'
import {createDecryptedPdfFile, decryptPdf} from '../utils/qpdf-decryptor.js'
import {
    DEFAULT_BLANK_OPTIONS,
    DEFAULT_IMAGE_OPTIONS
} from '../constants.js'
import FileDropzone from './FileDropzone.vue'
import ImageLayoutSettings from './ImageLayoutSettings.vue'
import PageSizeSelector from './PageSizeSelector.vue'
import PdfPagePicker from './PdfPagePicker.vue'

const props = defineProps({
  modelValue: {type: Boolean, default: false},
  anchorPageId: {type: String, default: ''},
  anchorLabel: {type: String, default: ''},
  referenceSize: {type: Object, default: null},
  onInsert: {type: Function, required: true}
})

const emit = defineEmits(['update:modelValue'])

const queue = ref([])
const imageOptions = ref({...DEFAULT_IMAGE_OPTIONS, customMm: {...DEFAULT_IMAGE_OPTIONS.customMm}})
const blankOptions = ref({...DEFAULT_BLANK_OPTIONS, customMm: {...DEFAULT_BLANK_OPTIONS.customMm}})
const queueError = ref('')
const loadingInsert = ref(false)
const showPicker = ref(false)
const pickerItem = ref(null)
let keySeed = 0

const hasImages = computed(() => queue.value.some((item) => item.kind === 'image'))
const hasBlanks = computed(() => queue.value.some((item) => item.kind === 'blank'))

const totalPagesToInsert = computed(() =>
    queue.value.reduce((total, item) => {
        if (item.kind === 'pdf') return total + (item.selectedIndices?.length || 0)
        if (item.kind === 'image') return total + 1
        return total + Math.min(20, Math.max(1, Number(item.count) || 1))
    }, 0)
)

function nextKey() {
    keySeed += 1
    return `queue-${keySeed}`
}

function releaseItem(item) {
    if (item.kind === 'image' && item.preview?.release) {
        item.preview.release()
    }
}

function reset() {
    for (const item of queue.value) releaseItem(item)
    queue.value = []
    queueError.value = ''
    loadingInsert.value = false
    showPicker.value = false
    pickerItem.value = null
    const referenceSize = props.referenceSize || {width: 595.28, height: 841.89}
    imageOptions.value = {
        ...DEFAULT_IMAGE_OPTIONS,
        customMm: {...DEFAULT_IMAGE_OPTIONS.customMm},
        referenceSize
    }
    blankOptions.value = {
        ...DEFAULT_BLANK_OPTIONS,
        customMm: {...DEFAULT_BLANK_OPTIONS.customMm},
        referenceSize
    }
}

watch(
    () => props.modelValue,
    (visible) => {
        if (visible) reset()
    }
)

onBeforeUnmount(() => {
    for (const item of queue.value) releaseItem(item)
})

function handleDialogChange(value) {
    if (!value) close()
    else emit('update:modelValue', true)
}

function close() {
    if (loadingInsert.value) return
    emit('update:modelValue', false)
}

async function handleFiles(files) {
    queueError.value = ''
    const items = []

    for (const file of files) {
        if (isPdfFile(file)) {
            const item = {
                key: nextKey(),
                kind: 'pdf',
                file,
                name: file.name,
                status: 'parsing',
                progress: '',
                error: '',
                pageCount: 0,
                source: null,
                selectedIndices: [],
                password: '',
                passwordError: '',
                unlocking: false
            }
            queue.value.push(item)
            items.push(queue.value[queue.value.length - 1])
        } else if (isImageFile(file)) {
            const item = {
                key: nextKey(),
                kind: 'image',
                file,
                name: file.name,
                status: 'ready',
                error: '',
                preview: null
            }
            queue.value.push(item)
            items.push(queue.value[queue.value.length - 1])
        } else {
            queue.value.push({
                key: nextKey(),
                kind: 'image',
                file,
                name: file.name,
                status: 'error',
                error: '不支持的文件类型'
            })
        }
    }

    for (const item of items) {
        if (item.kind === 'pdf') {
            try {
                const source = await parsePdfSource(item.file, {
                    onProgress: (current, total) => {
                        item.progress = `${current}/${total}`
                    }
                })

                // 统一用 qpdf 处理一次：未加密 PDF 是复制，
                // owner-password-only 的 PDF 会被真正解密，避免 pdf-lib 导出失败。
                item.progress = 'decrypt'
                const bytes = new Uint8Array(await item.file.arrayBuffer())
                const decryptedFile = createDecryptedPdfFile(
                    await decryptPdf(bytes, ''),
                    item.name
                )
                source.file = decryptedFile
                source.size = decryptedFile.size

                item.source = source
                item.pageCount = source.pageCount
                item.selectedIndices = Array.from(
                    {length: source.pageCount},
                    (_, index) => index
                )
                item.status = 'ready'
            } catch (error) {
                if (error?.code === 'PDF_PASSWORD_REQUIRED') {
                    item.status = 'locked'
                    item.error = ''
                    item.passwordError = ''
                } else {
                    console.error('[pdf-assembly] 插入列表解析 PDF 失败:', item.name, error)
                    item.status = 'error'
                    item.error = error.message
                }
            }
        } else if (item.kind === 'image' && item.status !== 'error') {
            try {
                item.preview = await readImagePreview(item.file)
            } catch (error) {
                item.status = 'error'
                item.error = error.message
            }
        }
    }
}

async function unlockPdfItem(item) {
    if (item.unlocking) return
    if (!item.password) {
        item.passwordError = '请输入 PDF 密码'
        return
    }

    item.unlocking = true
    item.passwordError = ''

    try {
        const bytes = new Uint8Array(await item.file.arrayBuffer())
        const decryptedFile = createDecryptedPdfFile(
            await decryptPdf(bytes, item.password),
            item.name
        )
        const source = await parsePdfSource(decryptedFile)

        item.source = source
        item.pageCount = source.pageCount
        item.selectedIndices = Array.from(
            {length: source.pageCount},
            (_, index) => index
        )
        item.status = 'ready'
        item.password = ''
    } catch (error) {
        console.error('[pdf-assembly] 解锁插入 PDF 失败:', item.name, error)
        item.passwordError = error?.message || 'PDF 解锁失败'
    } finally {
        item.unlocking = false
    }
}

function moveItem(index, delta) {
    const target = index + delta
    if (target < 0 || target >= queue.value.length) return
    const list = queue.value
    const [item] = list.splice(index, 1)
    list.splice(target, 0, item)
}

function removeItem(index) {
    const [item] = queue.value.splice(index, 1)
    if (item) releaseItem(item)
}

function addBlankItem() {
    queue.value.push({
        key: nextKey(),
        kind: 'blank',
        count: 1
    })
}

function openPicker(item) {
    pickerItem.value = item
    showPicker.value = true
}

function handlePickerConfirm(indices) {
    if (!pickerItem.value) return
    pickerItem.value.selectedIndices = indices
}

async function confirmInsert() {
    queueError.value = ''

    if (queue.value.length === 0) {
        queueError.value = '请先添加要插入的内容'
        return
    }

    const invalid = queue.value.find(
        (item) =>
            (item.kind === 'pdf' && (item.status !== 'ready' || item.selectedIndices.length === 0)) ||
            (item.kind === 'image' && item.status === 'error') ||
            (item.kind === 'blank' && (Number(item.count) || 0) < 1)
    )

    if (invalid) {
        if (invalid.kind === 'pdf') {
            if (invalid.status === 'error') {
                queueError.value = `${invalid.name}：${invalid.error || 'PDF 解析失败'}`
            } else if (invalid.status === 'locked') {
                queueError.value = `${invalid.name} 已加密，请先输入密码解锁`
            } else {
                queueError.value = `${invalid.name} 还在解析，或还没有选择页码`
            }
        } else if (invalid.kind === 'image') {
            queueError.value = `${invalid.name}：${invalid.error || '图片不可用'}`
        } else {
            queueError.value = '空白页数量至少为 1'
        }
        return
    }

    const referenceSize = props.referenceSize || {width: 595.28, height: 841.89}
    const items = queue.value.map((item) => {
        if (item.kind === 'pdf') {
            return {
                kind: 'pdf',
                source: item.source,
                selectedIndices: [...item.selectedIndices]
            }
        }
        if (item.kind === 'image') {
            return {
                kind: 'image',
                file: item.file,
                options: {...imageOptions.value, referenceSize}
            }
        }
        return {
            kind: 'blank',
            count: Math.max(1, Math.min(20, Number(item.count) || 1)),
            options: {...blankOptions.value, referenceSize}
        }
    })

    loadingInsert.value = true
    try {
        await props.onInsert({items})
        emit('update:modelValue', false)
        for (const item of queue.value) releaseItem(item)
        queue.value = []
    } catch (error) {
        console.error('[pdf-assembly] 确认插入失败:', error)
        queueError.value = error?.message || '插入失败'
    } finally {
        loadingInsert.value = false
    }
}
</script>

<style scoped lang="scss">
.insert-card {
  display: flex;
  flex-direction: column;
  max-height: 88vh;
}

.insert-body {
  flex: 1;
  overflow-y: auto;
}

.queue-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 18px 0 8px;
  font-size: 13px;
  font-weight: 700;
}

.queue-count {
  color: rgba(var(--v-theme-on-surface), 0.55);
  font-size: 12px;
  font-weight: 500;
}

.queue-empty {
  padding: 22px;
  border: 1px dashed rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 12px;
  color: rgba(var(--v-theme-on-surface), 0.5);
  font-size: 12px;
  text-align: center;
}

.queue-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.queue-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 10px;
  background: rgba(var(--v-theme-surface), 0.7);
}

.queue-thumb {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 42px;
  width: 42px;
  height: 42px;
  overflow: hidden;
  border-radius: 8px;
  background: #f3f3f3;
  color: rgba(var(--v-theme-on-surface), 0.5);

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}

.queue-main {
  flex: 1;
  min-width: 0;
}

.queue-title {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.queue-name {
  overflow: hidden;
  font-size: 13px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.queue-sub {
  margin-top: 4px;
  color: rgba(var(--v-theme-on-surface), 0.6);
  font-size: 11px;
  line-height: 1.6;
}

.range-text {
  margin-left: 6px;
  color: rgba(var(--v-theme-on-surface), 0.45);
}

.unlock-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
}

.field-hint {
  color: rgba(var(--v-theme-on-surface), 0.55);
  font-size: 11px;
  line-height: 1.6;
}

.error-text {
  color: rgb(var(--v-theme-error));
}

.queue-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex: 0 0 auto;
}

.add-blank-row {
  margin-top: 10px;
}

.settings-block {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 14px;
  padding: 14px;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 12px;
}

.settings-title {
  font-size: 13px;
  font-weight: 700;
}

.insert-hint {
  color: rgba(var(--v-theme-on-surface), 0.55);
  font-size: 11px;
}

@media (max-width: 600px) {
  .insert-card {
    max-height: 94vh;
  }

  .queue-item {
    align-items: flex-start;
    flex-wrap: wrap;
  }

  .queue-actions {
    width: 100%;
    justify-content: flex-end;
  }

  .insert-hint {
    display: none;
  }
}
</style>
