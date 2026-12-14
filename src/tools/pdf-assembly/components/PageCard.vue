<template>
  <article
      ref="cardRef"
      :class="{'is-selected': selected, 'is-disabled': disabled}"
      class="page-card"
      @click="$emit('select', page.id)"
  >
    <div class="card-top">
      <button
          :disabled="disabled"
          class="drag-handle"
          title="拖拽排序"
          type="button"
      >
        <v-icon size="16">mdi-drag-vertical</v-icon>
      </button>

      <span class="page-number">{{ index + 1 }}</span>

      <v-spacer></v-spacer>

      <v-btn
          v-if="!disabled"
          class="insert-btn"
          density="comfortable"
          icon="mdi-plus"
          size="x-small"
          title="在此页之后插入"
          variant="tonal"
          @click.stop="$emit('insert-after', page.id)"
      />

      <v-menu location="bottom end">
        <template #activator="{props: menuProps}">
          <v-btn
              v-bind="menuProps"
              density="comfortable"
              icon="mdi-dots-vertical"
              size="x-small"
              title="更多操作"
              variant="text"
              @click.stop
          />
        </template>
        <v-list density="compact" min-width="190">
          <v-list-item
              :disabled="disabled"
              prepend-icon="mdi-rotate-right"
              title="顺时针旋转 90°"
              @click="$emit('rotate', page.id)"
          />
          <v-list-item
              :disabled="disabled"
              prepend-icon="mdi-content-copy"
              title="复制此页"
              @click="$emit('duplicate', page.id)"
          />
          <v-list-item
              :disabled="disabled"
              prepend-icon="mdi-plus-box-outline"
              title="在此页之后插入"
              @click="$emit('insert-after', page.id)"
          />
          <v-divider class="my-1"/>
          <v-list-item
              :disabled="disabled || index === 0"
              prepend-icon="mdi-arrow-up"
              title="向前移动"
              @click="$emit('move-up', page.id)"
          />
          <v-list-item
              :disabled="disabled || index >= total - 1"
              prepend-icon="mdi-arrow-down"
              title="向后移动"
              @click="$emit('move-down', page.id)"
          />
          <v-divider class="my-1"/>
          <v-list-item
              :disabled="disabled"
              base-color="error"
              prepend-icon="mdi-delete-outline"
              title="删除此页"
              @click="$emit('remove', page.id)"
          />
        </v-list>
      </v-menu>
    </div>

    <div class="page-frame" :style="frameStyle">
      <div class="page-rotator" :style="rotatorStyle">
        <div class="page-surface" :style="surfaceStyle">
          <template v-if="page.type === 'pdf'">
            <img
                v-if="thumbUrl"
                :alt="`第 ${index + 1} 页`"
                :src="thumbUrl"
                class="pdf-thumb"
                decoding="async"
            >
            <div v-else class="thumb-placeholder">
              <v-progress-circular
                  v-if="loadingThumb"
                  color="teal"
                  indeterminate
                  size="22"
              />
              <v-icon v-else size="26">mdi-file-pdf-box</v-icon>
            </div>
          </template>

          <template v-else-if="page.type === 'image'">
            <div class="image-page">
              <img
                  v-if="source?.image?.url"
                  :alt="source.name"
                  :src="source.image.url"
                  class="image-content"
                  decoding="async"
                  loading="lazy"
                  :style="imageStyle"
              >
              <div v-else class="thumb-placeholder">
                <v-icon size="26">mdi-image-off-outline</v-icon>
              </div>
            </div>
          </template>

          <template v-else>
            <div class="blank-page">
              <v-icon size="22" color="grey-lighten-1">mdi-file-outline</v-icon>
            </div>
          </template>
        </div>
      </div>

      <div v-if="totalRotation" class="rotation-badge">
        {{ totalRotation }}°
      </div>
    </div>

    <div class="card-meta">
      <div class="meta-row">
        <v-chip
            class="type-chip"
            density="comfortable"
            size="x-small"
            variant="tonal"
        >
          {{ typeLabel }}
        </v-chip>
        <span class="size-label">{{ sizeLabel }}</span>
      </div>
      <div :title="sourceLabel" class="source-label">{{ sourceLabel }}</div>
    </div>
  </article>
</template>

<script setup>
import {computed, inject, onBeforeUnmount, onMounted, ref, watch} from 'vue'
import {THUMBNAIL_WIDTH} from '../constants.js'
import {getPageDisplaySize, ptToMm, rotateSize} from '../utils/page-sizes.js'

const props = defineProps({
  page: {type: Object, required: true},
  source: {type: Object, default: null},
  index: {type: Number, required: true},
  total: {type: Number, required: true},
  selected: {type: Boolean, default: false},
  disabled: {type: Boolean, default: false}
})

defineEmits([
  'select',
  'insert-after',
  'rotate',
  'duplicate',
  'remove',
  'move-up',
  'move-down'
])

const thumbnails = inject('pdfAssemblyThumbnails', null)
const cardRef = ref(null)
const thumbUrl = ref('')
const loadingThumb = ref(false)
const visible = ref(false)
let observer = null

const source = computed(() => props.source)
const pageMeta = computed(() => {
  if (props.page.type !== 'pdf') return null
  return source.value?.pages?.[props.page.pageIndex] || null
})

const totalRotation = computed(() => {
  const pageRotation = Number(props.page.rotation || 0)
  if (props.page.type === 'pdf') {
    return ((pageMeta.value?.rotation || 0) + pageRotation) % 360
  }
  return ((pageRotation % 360) + 360) % 360
})

const unrotatedSize = computed(() => {
  if (props.page.type === 'pdf') {
    return {
      width: pageMeta.value?.rawWidth || pageMeta.value?.width || 595.28,
      height: pageMeta.value?.rawHeight || pageMeta.value?.height || 841.89
    }
  }
  return props.page.options?.resolvedSize || {width: 595.28, height: 841.89}
})

const displaySize = computed(() => rotateSize(unrotatedSize.value, totalRotation.value))

const frameStyle = computed(() => ({
  aspectRatio: `${displaySize.value.width} / ${displaySize.value.height}`
}))

const rotatorStyle = computed(() => ({
  width: `${(unrotatedSize.value.width / displaySize.value.width) * 100}%`,
  height: `${(unrotatedSize.value.height / displaySize.value.height) * 100}%`,
  transform: `translate(-50%, -50%) rotate(${totalRotation.value}deg)`
}))

const surfaceStyle = computed(() => ({
  backgroundColor: props.page.options?.background === 'transparent' ? 'transparent' : '#ffffff'
}))

const imageStyle = computed(() => {
  const marginMm = Math.max(0, Number(props.page.options?.marginMm) || 0)
  const marginX = (marginMm / ptToMm(unrotatedSize.value.width)) * 100
  const marginY = (marginMm / ptToMm(unrotatedSize.value.height)) * 100
  const safeX = Math.min(45, marginX)
  const safeY = Math.min(45, marginY)
  const fit = props.page.options?.fit || 'contain'
  return {
    top: `${safeY}%`,
    left: `${safeX}%`,
    width: `${100 - safeX * 2}%`,
    height: `${100 - safeY * 2}%`,
    objectFit: fit === 'stretch' ? 'fill' : fit
  }
})

const typeLabel = computed(() => {
  if (props.page.type === 'pdf') return 'PDF'
  if (props.page.type === 'image') return '图片'
  return '空白'
})

const sizeLabel = computed(() => {
  const width = Math.round(ptToMm(displaySize.value.width))
  const height = Math.round(ptToMm(displaySize.value.height))
  return `${width} × ${height} mm`
})

const sourceLabel = computed(() => {
  if (props.page.type === 'blank') return '空白页'
  if (props.page.type === 'image') return source.value?.name || '图片'
  const name = source.value?.name || 'PDF'
  return `${name} · 第 ${props.page.pageIndex + 1} 页`
})

async function loadThumbnail() {
  if (props.page.type !== 'pdf' || !source.value || !thumbnails) return
  if (loadingThumb.value || thumbUrl.value) return

  loadingThumb.value = true
  try {
    const result = await thumbnails.getThumbnail(
        source.value,
        props.page.pageIndex,
        THUMBNAIL_WIDTH,
        0
    )
    if (result?.url) thumbUrl.value = result.url
  } finally {
    loadingThumb.value = false
  }
}

function setupObserver() {
  if (!cardRef.value || props.page.type !== 'pdf') return
  if (typeof IntersectionObserver === 'undefined') {
    visible.value = true
    loadThumbnail()
    return
  }

  observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          visible.value = true
          loadThumbnail()
          observer?.disconnect()
          observer = null
        }
      },
      {rootMargin: '240px 0px'}
  )
  observer.observe(cardRef.value)
}

onMounted(setupObserver)

onBeforeUnmount(() => {
  observer?.disconnect()
  observer = null
})

watch(
    () => [props.page.sourceId, props.page.pageIndex],
    () => {
      thumbUrl.value = ''
      if (visible.value) loadThumbnail()
    }
)
</script>

<style scoped lang="scss">
.page-card {
  position: relative;
  display: flex;
  flex-direction: column;
  padding: 8px;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 14px;
  background: rgb(var(--v-theme-surface));
  transition: border-color 0.2s ease, box-shadow 0.2s ease, transform 0.2s ease;
  cursor: pointer;
  min-width: 0;

  &:hover {
    border-color: rgba(var(--v-theme-primary), 0.55);
    box-shadow: 0 8px 22px rgba(0, 0, 0, 0.08);
  }

  &.is-selected {
    border-color: rgb(var(--v-theme-primary));
    box-shadow: 0 0 0 2px rgba(var(--v-theme-primary), 0.18);
  }

  &.is-disabled {
    opacity: 0.65;
    cursor: default;
  }
}

.card-top {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 28px;
  margin-bottom: 6px;
}

.drag-handle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: rgba(var(--v-theme-on-surface), 0.45);
  cursor: grab;

  &:active {
    cursor: grabbing;
  }
}

.page-number {
  font-size: 12px;
  font-weight: 700;
  color: rgba(var(--v-theme-on-surface), 0.72);
}

.insert-btn {
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s ease;
}

.page-card:hover .insert-btn,
.page-card.is-selected .insert-btn {
  opacity: 1;
  pointer-events: auto;
}

.page-frame {
  position: relative;
  width: 100%;
  overflow: hidden;
  border-radius: 8px;
  background: #f2f2f2;
  border: 1px solid rgba(0, 0, 0, 0.06);
}

.page-rotator {
  position: absolute;
  top: 50%;
  left: 50%;
  transform-origin: center center;
}

.page-surface {
  width: 100%;
  height: 100%;
  overflow: hidden;
  position: relative;
}

.pdf-thumb {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: fill;
}

.thumb-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  color: rgba(var(--v-theme-on-surface), 0.32);
  background: #fafafa;
}

.image-page {
  position: relative;
  width: 100%;
  height: 100%;
  background: #ffffff;
}

.image-content {
  position: absolute;
  display: block;
}

.blank-page {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  background: #ffffff;
}

.rotation-badge {
  position: absolute;
  right: 6px;
  bottom: 6px;
  padding: 1px 5px;
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
  font-size: 10px;
  line-height: 1.5;
}

.card-meta {
  margin-top: 8px;
  min-width: 0;
}

.meta-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.type-chip {
  flex: 0 0 auto;
}

.size-label {
  font-size: 11px;
  color: rgba(var(--v-theme-on-surface), 0.55);
  white-space: nowrap;
}

.source-label {
  margin-top: 4px;
  overflow: hidden;
  color: rgba(var(--v-theme-on-surface), 0.6);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.v-theme--dark .page-frame {
  background: #2a2a2a;
  border-color: rgba(255, 255, 255, 0.08);
}

.v-theme--dark .thumb-placeholder {
  background: #242424;
}
</style>
