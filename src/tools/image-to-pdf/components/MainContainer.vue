<template>
  <v-card class="image-to-pdf-tool" elevation="2">
    <!-- 工具标题区域 -->
    <v-card-item>
      <v-card-title class="d-flex align-center">
        <v-icon color="teal" class="mr-2">mdi-file-pdf-box</v-icon>
        图片转 PDF
      </v-card-title>
      <v-card-subtitle>
        将多张图片合并为一个 PDF 文件，支持拖拽排序和预览
      </v-card-subtitle>
    </v-card-item>

    <v-card-text>
      <!-- 文件上传区域 -->
      <ImageUploader
          ref="fileUploadRef"
          :multiple="true"
          :allow-animated="false"
          :drag-enabled="true"
          :current-file-count="imageList.length"
          upload-text="点击或拖拽图片到此处"
          upload-subtext="支持 JPG, PNG, WEBP (可多选，不限数量)"
          @files-selected="handleFilesSelected"
          @file-error="handleError"
      />

      <!-- 图片列表和排序区域 -->
      <ImageList
          v-if="imageList.length > 0"
          :image-list="imageList"
          @remove-image="removeImage"
          @move-image="moveImage"
          @sort-images="sortImages"
      />

      <!-- 预览和导出区域 -->
      <PreviewExport
          v-if="imageList.length > 0"
          :image-list="imageList"
          :pdf-config="pdfConfig"
          :is-generating="isGenerating"
          @update-config="updateConfig"
          @export-pdf="exportToPdf"
          @scroll-to-page="scrollToPage"
      />
    </v-card-text>

    <!-- 导出进度模态框 -->
    <ExportProgressModal
        v-model="exportProgressDialog.show"
        :progress="exportProgress"
        :current-page="exportCurrentPage"
        :total-pages="imageList.length"
        @cancel="cancelExport"
    />

    <!-- 结果提示 -->
    <NotificationSnackbar
        v-model="snackbar.show"
        :message="snackbar.message"
        :color="snackbar.color"
    />

    <!-- 性能监控 -->
    <PerformanceMonitor ref="performanceMonitor"/>

    <!-- 滚动到顶部/底部按钮 -->
    <!--    <ScrollToTopButton/>-->
  </v-card>
</template>

<script setup>
import {onUnmounted, reactive, ref} from 'vue'

// 导入子组件
import ImageUploader from '@/components/ImageUploader.vue'
import ImageList from './ImageList.vue'
import PreviewExport from './PreviewExport.vue'
import ExportProgressModal from './ExportProgressModal.vue'
import NotificationSnackbar from '@/components/NotificationSnackbar.vue'
import PerformanceMonitor from './PerformanceMonitor.vue'

// 导入依赖
import {getWorkerManager} from '../utils/worker-manager'

// 状态管理
const imageList = ref([])
const fileUploadRef = ref(null)
const isGenerating = ref(false)
const performanceMonitor = ref(null)

// 数量较多时的提示阈值（仅提示，不阻止添加）
const LARGE_COUNT_WARNING_THRESHOLD = 300

const pdfConfig = reactive({
  fileName: '图片转PDF',
  pageSize: 'A4',
  compressionQuality: 0.92,
  marginTop: 20,
  marginRight: 20,
  marginBottom: 20,
  marginLeft: 20
})


const exportProgressDialog = reactive({
  show: false
})

const exportProgress = ref(0)
const exportCurrentPage = ref(0)

const snackbar = ref({
  show: false,
  message: '',
  color: 'info'
})

// 释放预览图占用的 Blob URL
const releasePreview = (item) => {
  if (item?.preview && item.preview.startsWith('blob:')) {
    URL.revokeObjectURL(item.preview)
  }
}

// 处理图片添加
const handleFilesSelected = (files) => {
  const wasOverThreshold = imageList.value.length > LARGE_COUNT_WARNING_THRESHOLD

  files.forEach(file => {
    imageList.value.push({
      id: Date.now() + Math.random(),
      file: file,
      // 使用 Blob URL 代替 base64，数百张图片时显著降低内存占用
      preview: URL.createObjectURL(file),
      name: file.name,
      size: (file.size / 1024).toFixed(2) + ' KB'
    })
  })

  if (!wasOverThreshold && imageList.value.length > LARGE_COUNT_WARNING_THRESHOLD) {
    showSnackbar(`图片数量较多（${imageList.value.length} 张），预览与导出可能较慢，建议分批导出`, 'warning')
  } else {
    showSnackbar(`成功添加 ${files.length} 张图片`, 'success')
  }
}

// 移除图片
const removeImage = (index) => {
  const [removed] = imageList.value.splice(index, 1)
  releasePreview(removed)
  showSnackbar('图片已移除', 'info')
}

// 移动图片（处理拖拽排序和按钮移动）
const moveImage = (params) => {
  if (params && typeof params === 'object' && 'from' in params && 'to' in params) {
    // 拖拽排序模式：from 和 to 是索引
    const {from, to} = params
    if (from >= 0 && from < imageList.value.length && to >= 0 && to < imageList.value.length) {
      const item = imageList.value.splice(from, 1)[0]
      imageList.value.splice(to, 0, item)
      showSnackbar('图片顺序已更新', 'success')
    }
  } else {
    // 原来的按钮移动模式：index 和 direction
    const index = params
    const direction = arguments[1]
    const newIndex = index + direction
    if (newIndex >= 0 && newIndex < imageList.value.length) {
      const item = imageList.value.splice(index, 1)[0]
      imageList.value.splice(newIndex, 0, item)
    }
  }
}

// 排序图片
const sortImages = () => {
  imageList.value.sort((a, b) => a.name.localeCompare(b.name, undefined, {numeric: true, sensitivity: 'base'}))
  showSnackbar('按文件名自动排序完成', 'success')
}

// 添加更多图片
const addMoreImages = () => {
  if (fileUploadRef.value) {
    fileUploadRef.value.triggerFileInput()
  }
}


// 滚动到指定页面
const scrollToPage = (index) => {
  const el = document.getElementById(`page-${index}`)
  if (el) {
    el.scrollIntoView({behavior: 'smooth', block: 'center'})
  }
}

// 更新配置
const updateConfig = (key, value) => {
  pdfConfig[key] = value
}

// 处理错误
const handleError = (message) => {
  showSnackbar(message, 'error')
}

// 显示提示消息
const showSnackbar = (message, color = 'info') => {
  snackbar.value = {
    show: true,
    message,
    color
  }
}

// 导出 PDF - 使用 Worker 异步处理（单例模式）
const exportToPdf = async () => {
  if (imageList.value.length === 0) {
    showSnackbar('请先添加图片', 'warning')
    return
  }

  // 验证文件对象
  const validImages = imageList.value.filter(img => img.file)
  if (validImages.length === 0) {
    showSnackbar('没有有效的图片文件', 'error')
    return
  }

  isGenerating.value = true
  exportProgressDialog.show = true
  exportProgress.value = 0
  exportCurrentPage.value = 0

  try {
    // 获取单例 Worker 管理器
    const workerManager = getWorkerManager()

    // 启动性能监控
    if (performanceMonitor.value) {
      performanceMonitor.value.start('PDF 导出中')
    }

    // 设置回调函数
    workerManager
        .onProgress(({current, total, percentage, currentPage, message}) => {
          exportProgress.value = percentage
          exportCurrentPage.value = currentPage
          if (message) {
            console.log(`进度: ${message}`)
          }
        })
        .onComplete(() => {
          showSnackbar(`成功导出 ${validImages.length} 页 PDF`, 'success')
          cleanupExport()
        })
        .onError((errorMessage, error) => {
          console.error('导出错误:', error ?? errorMessage)
          showSnackbar('导出失败: ' + errorMessage, 'error')
          cleanupExport()
        })
        .onCancel(() => {
          showSnackbar('导出已取消', 'info')
          cleanupExport()
        })

    // 准备文件列表（只传递原始文件对象）
    const files = validImages.map(img => img.file)

    // 开始异步导出
    await workerManager.start(files, {
      fileName: pdfConfig.fileName,
      pageSize: pdfConfig.pageSize,
      compressionQuality: pdfConfig.compressionQuality,
      marginTop: pdfConfig.marginTop,
      marginRight: pdfConfig.marginRight,
      marginBottom: pdfConfig.marginBottom,
      marginLeft: pdfConfig.marginLeft
    })

  } catch (error) {
    showSnackbar('导出初始化失败: ' + error.message, 'error')
    cleanupExport()
  }
}

// 取消导出
const cancelExport = () => {
  const workerManager = getWorkerManager()
  if (workerManager.isProcessing) {
    workerManager.cancel()
  } else {
    cleanupExport()
    showSnackbar('导出已取消', 'info')
  }
}

// 清理导出状态
const cleanupExport = () => {
  isGenerating.value = false
  exportProgressDialog.show = false
  exportProgress.value = 0
  exportCurrentPage.value = 0

  // 停止性能监控
  if (performanceMonitor.value) {
    performanceMonitor.value.stop()
  }
}


// 组件卸载时清理
onUnmounted(() => {
  // 释放所有预览 Blob URL
  imageList.value.forEach(releasePreview)
  imageList.value = []

  // 清理 Worker 管理器
  const workerManager = getWorkerManager()
  workerManager.cleanup()
})
</script>

<style scoped>
.image-to-pdf-tool {
  border-radius: 12px;
  overflow: hidden;
}
</style>
