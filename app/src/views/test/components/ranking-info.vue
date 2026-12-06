<script setup lang="ts">
import { RULE, type GradingRule } from '@/utils/grading.util'

withDefaults(
  defineProps<{
    isOpen: boolean
    isAll?: boolean
    usePresence?: boolean
    weight?: number
    rule?: GradingRule
  }>(),
  {
    isAll: true,
    usePresence: false,
    weight: 0.1,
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
            Como é calculada a classificação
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
          <div class="font-bold text-indigo-600 dark:text-indigo-400">1. Média do aluno</div>
          <p class="font-mono text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
            Média = soma das notas / disciplinas avaliadas
          </p>
          <p class="text-xs text-slate-500 dark:text-slate-400">
            <template v-if="isAll">
              Usa o MFD de cada disciplina, já com o recurso aplicado.
            </template>
            <template v-else>Usa o MT de cada disciplina no trimestre seleccionado.</template>
            Escala 0 a {{ rule.maxScore }}.
          </p>
        </div>

        <div
          class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-1.5"
        >
          <div class="font-bold text-indigo-600 dark:text-indigo-400">2. Presença</div>
          <template v-if="usePresence">
            <p class="font-mono text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
              Presença = (presentes + justificadas) / total de aulas
            </p>
            <p class="font-mono text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
              Nota final = Média × {{ 100 - weight * 100 }}% + Presença × {{ weight * 100 }}%
            </p>
            <p class="text-xs text-slate-500 dark:text-slate-400">
              A presença é convertida para a escala 0 a {{ rule.maxScore }}. Sem registos de
              presença, o aluno é classificado só pela média.
            </p>
          </template>
          <p v-else class="text-xs text-slate-500 dark:text-slate-400">
            Desligada. A classificação usa só a média.
          </p>
        </div>

        <div
          class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-1.5"
        >
          <div class="font-bold text-indigo-600 dark:text-indigo-400">3. Posição</div>
          <p class="text-xs text-slate-500 dark:text-slate-400">
            Ordem da maior para a menor {{ usePresence ? 'nota final' : 'média' }}. Valores iguais
            ficam na mesma posição (1.º, 2.º, 2.º, 4.º). Quem não tem nota fica sem posição.
          </p>
        </div>

        <div
          class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-1.5"
        >
          <div class="font-bold text-indigo-600 dark:text-indigo-400">4. Aproveitamento</div>
          <p class="font-mono text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
            Aluno = positivas / disciplinas avaliadas
          </p>
          <p class="text-xs text-slate-500 dark:text-slate-400">
            Positiva é nota ≥ {{ rule.minPass }}.
            <template v-if="isAll">
              Turma = transitados / (transitados + recurso + não transitados).
            </template>
            <template v-else>Turma = alunos sem negativas / alunos avaliados.</template>
          </p>
        </div>

        <div
          class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-1.5"
        >
          <div class="font-bold text-indigo-600 dark:text-indigo-400">5. Rendimento</div>
          <p class="font-mono text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
            Rendimento = média / {{ rule.maxScore }} × 100
          </p>
          <p class="text-xs text-slate-500 dark:text-slate-400">
            Exemplo: média {{ rule.maxScore * 0.7 }} em {{ rule.maxScore }} dá 70%. Usa só a média
            do aluno, sem a presença, e não altera a posição.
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