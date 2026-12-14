<template>
  <div class="empty-state">
    <div class="empty-copy">
      <div class="empty-icon">
        <v-icon size="42">mdi-file-document-multiple-outline</v-icon>
      </div>
      <h2>开始编排你的 PDF</h2>
      <p>
        先选择一份主 PDF，然后在任意页面之后插入图片、其他 PDF 或空白页。
        页面顺序、尺寸与旋转都可以在下方调整，导出时不会把页面转成图片。
      </p>
      <div class="feature-list">
        <span><v-icon size="16">mdi-check</v-icon> 保留文字与矢量</span>
        <span><v-icon size="16">mdi-check</v-icon> 拖拽调整页面顺序</span>
        <span><v-icon size="16">mdi-check</v-icon> 纯前端本地处理</span>
      </div>
    </div>

    <div class="empty-drop">
      <PDFSecureUpload
          label="选择或拖拽主 PDF"
          @reset="$emit('reset')"
          @success="$emit('success', $event)"
      />
      <div class="secure-hint">
        加密 PDF 会在本地解密后处理，密码不会上传。
      </div>
      <div v-if="loading" class="loading-line">
        <v-progress-circular color="teal" indeterminate size="18"/>
        <span>{{ loadingText || '正在解析...' }}</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import PDFSecureUpload from '@/components/PDFSecureUpload.vue'

defineProps({
  loading: {type: Boolean, default: false},
  loadingText: {type: String, default: ''}
})

defineEmits(['success', 'reset'])
</script>

<style scoped lang="scss">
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

.loading-line {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-top: 12px;
  color: rgba(var(--v-theme-on-surface), 0.6);
  font-size: 12px;
}

@media (max-width: 900px) {
  .empty-state {
    grid-template-columns: 1fr;
    gap: 24px;
    padding: 24px 16px;
  }
}
</style>
