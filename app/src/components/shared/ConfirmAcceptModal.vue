<script setup lang="ts">
defineProps<{
  isOpen: boolean
  title?: string
  message: string
  confirmText?: string
  loadingText?: string
  isLoading?: boolean
  variant?: 'emerald' | 'amber'
}>()

defineEmits<{
  (e: 'close'): void
  (e: 'confirm'): void
}>()
</script>

<template>
  <div
    v-if="isOpen"
    class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in"
  >
    <div
      class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden animate-scale-up"
    >
      <div class="p-6 text-center space-y-4">
        <div
          :class="[
            'w-14 h-14 rounded-2xl border mx-auto flex items-center justify-center text-2xl shadow-inner',
            variant === 'amber'
              ? 'bg-amber-500/10 border-amber-500/20 text-amber-600 dark:text-amber-400'
              : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400'
          ]"
        >
          <i class="fa-solid fa-circle-check"></i>
        </div>

        <div>
          <h3 class="text-lg font-bold text-slate-900 dark:text-white">
            {{ title || 'Confirmar Acção' }}
          </h3>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed" v-html="message"></p>
        </div>

        <div class="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            @click="$emit('close')"
            :disabled="isLoading"
            class="px-5 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/40 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
          >
            Cancelar
          </button>

          <button
            type="button"
            @click="$emit('confirm')"
            :disabled="isLoading"
            :class="[
              'px-6 py-2.5 rounded-xl text-xs font-semibold text-white shadow-lg transition-all disabled:opacity-50 flex items-center gap-2',
              variant === 'amber'
                ? 'bg-amber-600 hover:bg-amber-500 shadow-amber-600/25'
                : 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/25'
            ]"
          >
            <i v-if="isLoading" class="fa-solid fa-spinner animate-spin"></i>
            <span>{{ isLoading ? (loadingText || 'A confirmar...') : (confirmText || 'Sim, confirmar') }}</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>