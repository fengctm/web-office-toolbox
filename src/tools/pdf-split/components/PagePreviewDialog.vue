<template>
  <v-dialog
      :model-value="modelValue"
      max-width="880"
      scrollable
      @update:model-value="$emit('update:modelValue', $event)"
  >
    <v-card class="preview-card">
      <v-card-title class="preview-head">
        <span class="preview-title">第 {{ pageIndex + 1 }} / {{ pageCount }} 页</span>
        <v-chip v-if="sizeLabel" size="small" variant="tonal">{{ sizeLabel }}</v-chip>
        <v-spacer/>
        <v-btn
            icon="mdi-close"
            title="关闭预览"
            variant="text"
            @click="$emit('update:modelValue', false)"
        />
      </v-card-title>

      <v-card-text class="preview-stage">
        <img
            v-if="url"
            :alt="`第 ${pageIndex + 1} 页`"
            :class="{'is-loading': loading}"
            :src="url"
            class="preview-img"
        >
        <div v-else class="preview-placeholder">
          <v-progress-circular v-if="loading" color="teal" indeterminate size="36"/>
          <span v-else class="preview-error">{{ error || '暂无预览' }}</span>
        </div>
        <v-progress-circular
            v-if="loading && url"
            class="preview-loading"
            color="teal"
            indeterminate
            size="28"
        />
      </v-card-text>

      <v-card-actions class="preview-actions">
        <v-btn
            :disabled="pageIndex <= 0"
            prepend-icon="mdi-chevron-left"
            variant="text"
            @click="go(-1)"
        >
          上一页
        </v-btn>
        <v-spacer/>
        <v-btn
            :color="selected ? 'grey-darken-1' : 'teal'"
            :prepend-icon="selected ? 'mdi-checkbox-marked' : 'mdi-checkbox-blank-outline'"
            variant="tonal"
            @click="$emit('toggle', pageIndex)"
        >
          {{ selected ? '取消勾选此页' : '勾选此页' }}
        </v-btn>
        <v-spacer/>
        <v-btn
            :disabled="pageIndex >= pageCount - 1"
            append-icon="mdi-chevron-right"
            variant="text"
            @click="go(1)"
        >
          下一页
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup>
import {computed, inject, onBeforeUnmount, ref, watch} from 'vue'
import {ptToMm} from '@/tools/pdf-assembly/utils/page-sizes.js'
import {PREVIEW_WIDTH} from '../constants.js'

const props = defineProps({
  modelValue: {type: Boolean, default: false},
  source: {type: Object, default: null},
  pageIndex: {type: Number, default: 0},
  pageCount: {type: Number, default: 0},
  selected: {type: Boolean, default: false}
})

const emit = defineEmits(['update:modelValue', 'update:pageIndex', 'toggle'])

const thumbnails = inject('pdfSplitThumbnails', null)
const url = ref('')
const loading = ref(false)
const error = ref('')
let requestToken = 0

const pageMeta = computed(() => props.source?.pages?.[props.pageIndex] || null)

const sizeLabel = computed(() => {
  const meta = pageMeta.value
  if (!meta) return ''
  const width = Math.round(ptToMm(meta.width))
  const height = Math.round(ptToMm(meta.height))
  return `${width} × ${height} mm`
})

async function load() {
  if (!thumbnails || !props.source) return
  if (props.pageIndex < 0 || props.pageIndex >= props.pageCount) return

  const token = ++requestToken
  loading.value = true
  error.value = ''
  try {
    const rotation = Number(props.source.pages?.[props.pageIndex]?.rotation) || 0
    const result = await thumbnails.getThumbnail(
        props.source,
        props.pageIndex,
        PREVIEW_WIDTH,
        rotation
    )
    if (token !== requestToken || !result?.url) return
    // 先解码再换图，避免换页瞬间出现空白帧导致的闪烁
    const probe = new Image()
    probe.src = result.url
    await probe.decode().catch(() => {
    })
    if (token !== requestToken) return
    url.value = result.url
  } catch (loadError) {
    if (token !== requestToken) return
    error.value = '预览渲染失败，请重试'
    console.warn('[pdf-split] 预览渲染失败:', loadError)
  } finally {
    if (token === requestToken) loading.value = false
  }
}

// 换文档时才丢弃上一份预览图；同文档换页保留旧图，避免弹窗高度塌陷再回弹
watch(
    () => props.source?.id,
    () => {
      requestToken += 1
      url.value = ''
      error.value = ''
      loading.value = false
      if (props.modelValue) load()
    }
)

watch(
    () => [props.modelValue, props.pageIndex],
    () => {
      if (props.modelValue) load()
    },
    {immediate: true}
)

function go(delta) {
  const next = props.pageIndex + delta
  if (next < 0 || next >= props.pageCount) return
  emit('update:pageIndex', next)
}

function onKey(event) {
  if (event.key === 'ArrowLeft') {
    event.preventDefault()
    go(-1)
  } else if (event.key === 'ArrowRight') {
    event.preventDefault()
    go(1)
  } else if (event.key === 'Escape') {
    event.preventDefault()
    emit('update:modelValue', false)
  }
}

watch(
    () => props.modelValue,
    (open) => {
      if (open) window.addEventListener('keydown', onKey)
      else window.removeEventListener('keydown', onKey)
    }
)

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
})
</script>

<style scoped lang="scss">
.preview-card {
  border-radius: 18px;
}

.preview-head {
  display: flex;
  align-items: center;
  gap: 10px;
}

.preview-title {
  font-size: 15px;
  font-weight: 800;
}

.preview-stage {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 320px;
  background: rgba(var(--v-theme-on-surface), 0.04);
}

.preview-loading {
  position: absolute;
  top: 14px;
  right: 14px;
}

.preview-img {
  display: block;
  max-width: 100%;
  max-height: 68vh;
  object-fit: contain;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.14);
  background: #ffffff;
  transition: opacity 0.15s ease;

  &.is-loading {
    opacity: 0.45;
  }
}

.preview-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 280px;
  color: rgba(var(--v-theme-on-surface), 0.5);
}

.preview-error {
  font-size: 13px;
}

.preview-actions {
  padding: 10px 16px;
}
</style>
