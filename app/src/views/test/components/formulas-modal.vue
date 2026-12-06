<script setup lang="ts">
import { RULE, type GradingRule } from '@/utils/grading.util'

withDefaults(
  defineProps<{
    isOpen: boolean
    rule?: GradingRule
  }>(),
  {
    rule: () => ({ ...RULE })
  }
)

defineEmits<{
  (e: 'close'): void
}>()
</script>

<template>
  <div
    v-if="isOpen"
    class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md"
    role="dialog"
    aria-modal="true"
    @click.self="$emit('close')"
  >
    <div
      class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
    >
      <div
        class="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 shrink-0"
      >
        <div class="flex items-center gap-2.5">
          <span
            class="w-7 h-7 rounded-full bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-sm font-extrabold"
          >
            i
          </span>
          <h3 class="font-bold text-slate-900 dark:text-white text-sm sm:text-base">
            Fórmulas das Médias
          </h3>
        </div>

        <button
          type="button"
          @click="$emit('close')"
          aria-label="Fechar"
          class="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/50 text-slate-500 flex items-center justify-center transition-colors"
        >
          <i class="fa-solid fa-xmark text-sm"></i>
        </button>
      </div>

      <div
        class="p-6 space-y-4 overflow-y-auto text-xs sm:text-sm text-slate-700 dark:text-slate-300"
      >
        <div
          class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-1.5"
        >
          <div class="font-bold text-indigo-600 dark:text-indigo-400">Trimestre (MT)</div>
          <p class="font-mono text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
            MT = (MAC + NPP + NPT) / 3
          </p>
          <p class="text-xs text-slate-500 dark:text-slate-400">
            Escala activa: 0 a {{ rule.maxScore }} • Divide pelo total de provas.
          </p>
        </div>

        <div
          class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-1.5"
        >
          <div class="font-bold text-indigo-600 dark:text-indigo-400">
            Final da Disciplina (MFD)
          </div>
          <p class="font-mono text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
            MFD = (MT1 + MT2 + MT3) / quantidade de trimestres
          </p>
          <p class="text-xs text-slate-500 dark:text-slate-400">
            Só é calculado quando todos os trimestres têm provas.
          </p>
        </div>

        <div
          class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-1.5"
        >
          <div class="font-bold text-indigo-600 dark:text-indigo-400">
            Média e Resultado Final
          </div>
          <p class="font-mono text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
            Média = Soma das notas / Quantidade de notas
          </p>
          <p class="text-xs text-slate-500 dark:text-slate-400">
            <strong>TRANSITADO(A)</strong>: todas ≥ {{ rule.minPass }} • <strong>RECURSO</strong>: até
            {{ rule.maxRemedial }} &lt; {{ rule.minPass }} • <strong>NÃO TRANSITADO(A)</strong>:
            {{ rule.minReprov }} ou mais &lt; {{ rule.minPass }}.
          </p>
        </div>
      </div>

      <div
        class="flex justify-end px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 shrink-0"
      >
        <button
          type="button"
          @click="$emit('close')"
          class="px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
        >
          Fechar
        </button>
      </div>
    </div>
  </div>
</template>