<template>
  <button :disabled="disabled" class="insert-slot" type="button" @click="$emit('insert')">
    <v-icon size="24">mdi-plus</v-icon>
    <span>添加内容</span>
  </button>
</template>

<script setup>
defineProps({
  disabled: {type: Boolean, default: false}
})

defineEmits(['insert'])
</script>

<style scoped lang="scss">
.insert-slot {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
  min-height: 180px;
  padding: 16px;
  border: 1px dashed rgba(var(--v-theme-primary), 0.45);
  border-radius: 14px;
  background: rgba(var(--v-theme-primary), 0.04);
  color: rgb(var(--v-theme-primary));
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease;

  &:hover:not(:disabled) {
    background: rgba(var(--v-theme-primary), 0.08);
    border-color: rgb(var(--v-theme-primary));
  }

  &:disabled {
    opacity: 0.5;
    cursor: default;
  }

  span {
    font-size: 12px;
    font-weight: 600;
  }
}
</style>
