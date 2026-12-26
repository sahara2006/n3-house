<script setup lang="ts">
import { ref } from 'vue'
import { iconUrl } from './traq'

defineProps<{ user: { name: string; displayName: string } }>()
const loaded = ref(false)
</script>

<template>
  <span class="avatar" aria-hidden="true">
    <img :src="iconUrl(user.name)" alt="" :hidden="!loaded" @load="loaded = true" @error="loaded = false">
    <span v-if="!loaded">{{ user.displayName.slice(0, 1).toUpperCase() }}</span>
  </span>
</template>

<style scoped>
.avatar img {
  position: absolute;
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: inherit;
}
.avatar {
  position: relative;
}
</style>
