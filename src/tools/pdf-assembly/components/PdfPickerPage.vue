<template>
  <button
      ref="rootRef"
      :class="{'is-selected': selected}"
      class="picker-page"
      type="button"
      @click="$emit('toggle', pageIndex)"
  >
    <div class="thumb-box">
      <img v-if="url" :alt="`第 ${pageIndex + 1} 页`" :src="url">
      <div v-else class="thumb-loading">
        <v-progress-circular v-if="loading" color="teal" indeterminate size="18"/>
        <v-icon v-else size="20">mdi-file-pdf-box</v-icon>
      </div>
    </div>
    <div class="page-bar">
      <v-checkbox-btn
          :model-value="selected"
          density="compact"
          hide-details
          @click.stop
          @update:model-value="$emit('toggle', pageIndex)"
      />
      <span>{{ pageIndex + 1 }}</span>
    </div>
  </button>
</template>

<script setup>
import {onBeforeUnmount, onMounted, ref, watch} from 'vue'
import {renderPdfPageDataUrl} from '../utils/pdf-thumbnail.js'

const props = defineProps({
  pdfDoc: {type: Object, default: null},
  pageIndex: {type: Number, required: true},
  selected: {type: Boolean, default: false}
})

defineEmits(['toggle'])

const rootRef = ref(null)
const url = ref('')
const loading = ref(false)
let observer = null

async function render() {
  if (!props.pdfDoc || url.value || loading.value) return
  loading.value = true
  try {
    const result = await renderPdfPageDataUrl(props.pdfDoc, props.pageIndex, 120)
    url.value = result.url
  } catch (error) {
    console.warn('[pdf-assembly] 页码预览渲染失败:', error)
  } finally {
    loading.value = false
  }
}

function setup() {
  if (typeof IntersectionObserver === 'undefined') {
    render()
    return
  }
  observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          render()
          observer?.disconnect()
          observer = null
        }
      },
      {rootMargin: '200px 0px'}
  )
  if (rootRef.value) observer.observe(rootRef.value)
}

onMounted(setup)

onBeforeUnmount(() => {
  observer?.disconnect()
  observer = null
})

watch(
    () => props.pdfDoc,
    () => {
      url.value = ''
    }
)
</script>

<style scoped lang="scss">
.picker-page {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 4px;
  border: 1.5px solid transparent;
  border-radius: 10px;
  background: transparent;
  cursor: pointer;
  min-width: 0;

  &:hover {
    border-color: rgba(var(--v-theme-primary), 0.35);
  }

  &.is-selected {
    border-color: rgb(var(--v-theme-primary));
    background: rgba(var(--v-theme-primary), 0.06);
  }
}

.thumb-box {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  aspect-ratio: 0.72;
  overflow: hidden;
  border-radius: 6px;
  background: #f5f5f5;

  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    background: #fff;
  }
}

.thumb-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  color: rgba(var(--v-theme-on-surface), 0.3);
}

.page-bar {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  font-size: 11px;
  color: rgba(var(--v-theme-on-surface), 0.65);
}
</style>
