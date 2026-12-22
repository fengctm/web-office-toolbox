<template>
  <article
      ref="cardRef"
      :aria-checked="selected"
      :aria-label="`第 ${pageIndex + 1} 页`"
      :class="{'is-selected': selected, 'is-disabled': disabled}"
      :data-page-index="pageIndex"
      :tabindex="disabled ? -1 : 0"
      class="page-select-card"
      role="checkbox"
      @click="activatePage"
      @keydown.enter.prevent="activatePage"
      @keydown.space.prevent="activatePage"
  >
    <div class="thumb-frame">
      <img
          v-if="thumbUrl"
          :alt="`第 ${pageIndex + 1} 页`"
          :src="thumbUrl"
          class="thumb-img"
          :draggable="false"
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
      <span :class="{'is-checked': selected}" class="check-mark">
        <v-icon v-if="selected" size="16">mdi-check</v-icon>
      </span>
    </div>

    <div class="card-meta">
      <span class="page-label">第 {{ pageIndex + 1 }} 页</span>
      <v-spacer/>
      <span class="size-label">{{ sizeLabel }}</span>
      <v-btn
          :aria-label="`预览第 ${pageIndex + 1} 页`"
          :disabled="disabled"
          class="preview-btn"
          icon
          size="x-small"
          title="预览此页"
          variant="text"
          @click.stop="openPreview"
      >
        <v-icon size="18">mdi-eye-outline</v-icon>
      </v-btn>
    </div>
  </article>
</template>

<script setup>
import {computed, inject, onBeforeUnmount, onMounted, ref, watch} from 'vue'
import {THUMBNAIL_WIDTH} from '@/tools/pdf-assembly/constants.js'
import {ptToMm} from '@/tools/pdf-assembly/utils/page-sizes.js'

const props = defineProps({
  source: {type: Object, required: true},
  pageIndex: {type: Number, required: true},
  selected: {type: Boolean, default: false},
  disabled: {type: Boolean, default: false}
})

const emit = defineEmits(['activate', 'preview'])

const thumbnails = inject('pdfSplitThumbnails', null)
const cardRef = ref(null)
const thumbUrl = ref('')
const loadingThumb = ref(false)
const visible = ref(false)
let observer = null

const pageMeta = computed(() => props.source?.pages?.[props.pageIndex] || null)

const rotation = computed(() => Number(pageMeta.value?.rotation) || 0)

const sizeLabel = computed(() => {
  const meta = pageMeta.value
  if (!meta) return ''
  const width = Math.round(ptToMm(meta.width))
  const height = Math.round(ptToMm(meta.height))
  return `${width} × ${height} mm`
})

async function loadThumbnail() {
  if (!thumbnails || !props.source) return
  if (loadingThumb.value || thumbUrl.value) return

  loadingThumb.value = true
  try {
    const result = await thumbnails.getThumbnail(
        props.source,
        props.pageIndex,
        THUMBNAIL_WIDTH,
        rotation.value
    )
    if (result?.url) thumbUrl.value = result.url
  } finally {
    loadingThumb.value = false
  }
}

function setupObserver() {
  if (!cardRef.value) return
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
    [() => props.source.id, () => props.pageIndex],
    () => {
      thumbUrl.value = ''
      if (visible.value) loadThumbnail()
    }
)

function activatePage(event) {
  if (props.disabled) return
  emit('activate', {pageIndex: props.pageIndex, shift: Boolean(event?.shiftKey)})
}

function openPreview() {
  if (props.disabled) return
  emit('preview', props.pageIndex)
}
</script>

<style scoped lang="scss">
.page-select-card {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 8px;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 14px;
  background: rgb(var(--v-theme-surface));
  cursor: pointer;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;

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

  &:focus-visible {
    outline: 2px solid rgba(var(--v-theme-primary), 0.6);
    outline-offset: 2px;
  }
}

.thumb-frame {
  position: relative;
  width: 100%;
  aspect-ratio: 0.72;
  overflow: hidden;
  border-radius: 8px;
  border: 1px solid rgba(0, 0, 0, 0.06);
  background: #f2f2f2;
}

.thumb-img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  background: #ffffff;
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

.check-mark {
  position: absolute;
  top: 8px;
  left: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border: 1.5px solid rgba(0, 0, 0, 0.25);
  border-radius: 6px;
  background: #ffffff;
  color: #ffffff;

  &.is-checked {
    border-color: rgb(var(--v-theme-primary));
    background: rgb(var(--v-theme-primary));
  }
}

.card-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-top: 8px;
  font-size: 11px;
}

.page-label {
  font-weight: 700;
  color: rgba(var(--v-theme-on-surface), 0.72);
}

.size-label {
  color: rgba(var(--v-theme-on-surface), 0.55);
  white-space: nowrap;
}

.preview-btn {
  width: 26px;
  height: 26px;
  margin: -4px -4px -4px 0;
  color: rgba(var(--v-theme-on-surface), 0.55);
  transition: color 0.2s ease, background-color 0.2s ease;

  &:hover {
    color: rgb(var(--v-theme-primary));
    background-color: rgba(var(--v-theme-primary), 0.08);
  }
}

.v-theme--dark .thumb-frame {
  background: #2a2a2a;
}

.v-theme--dark .thumb-placeholder {
  background: #242424;
}
</style>
