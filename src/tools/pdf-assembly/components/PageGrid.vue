<template>
  <draggable
      :animation="180"
      :disabled="disabled"
      :model-value="pages"
      class="page-grid"
      handle=".drag-handle"
      item-key="id"
      @update:model-value="$emit('reorder', $event)"
  >
    <template #item="{element, index}">
      <PageCard
          :disabled="disabled"
          :index="index"
          :page="element"
          :selected="selectedId === element.id"
          :source="sources.get(element.sourceId)"
          :total="pages.length"
          @duplicate="$emit('duplicate', $event)"
          @insert-after="$emit('insert-after', $event)"
          @move-down="$emit('move-down', $event)"
          @move-up="$emit('move-up', $event)"
          @remove="$emit('remove', $event)"
          @rotate="$emit('rotate', $event)"
          @select="$emit('select', $event)"
      />
    </template>

    <template #footer>
      <InsertSlot :disabled="disabled" @insert="$emit('insert')"/>
    </template>
  </draggable>
</template>

<script setup>
import draggable from 'vuedraggable'
import PageCard from './PageCard.vue'
import InsertSlot from './InsertSlot.vue'

defineProps({
  pages: {type: Array, required: true},
  sources: {type: Map, required: true},
  selectedId: {type: String, default: ''},
  disabled: {type: Boolean, default: false}
})

defineEmits([
  'reorder',
  'select',
  'insert',
  'insert-after',
  'rotate',
  'duplicate',
  'remove',
  'move-up',
  'move-down'
])
</script>

<style scoped lang="scss">
.page-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 14px;
  align-items: start;
}

@media (max-width: 600px) {
  .page-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
}
</style>
