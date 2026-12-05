<script setup lang="ts">
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import { RULE, pass, type GradingRule } from '@/utils/grading.util'
import type { StudentGradeEntry } from '../Pauta.vue'

interface SubjectItem {
  id: number
  code?: string
  name: string
}

const props = withDefaults(
  defineProps<{
    rows: StudentGradeEntry[]
    subjects: SubjectItem[]
    rule?: GradingRule
    loading?: boolean
  }>(),
  {
    rule: () => ({ ...RULE }),
    loading: false
  }
)
</script>

<template>
  <div
    class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl overflow-hidden"
  >
    <DataTable
      class="custom-datatable"
      :value="props.rows"
      :loading="props.loading"
      dataKey="student_id"
      paginator
      :rows="15"
      :rowsPerPageOptions="[15, 30, 50]"
      rowHover
      tableStyle="min-width: 50rem"
    >
      <template #empty>
        <div class="py-12 text-center text-slate-400 dark:text-slate-500">
          <i class="fa-solid fa-table-list text-2xl mb-2 opacity-40"></i>
          <p class="text-xs">Nenhum aluno ou nota encontrado para os filtros aplicados.</p>
        </div>
      </template>

      <Column field="student_name" header="Aluno" sortable style="min-width: 220px">
        <template #body="slotProps">
          <div class="flex flex-col">
            <span class="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
              {{ slotProps.data.student_name }}
            </span>
            <span class="font-mono text-[11px] text-slate-400">
              #{{ slotProps.data.processnum }}
            </span>
          </div>
        </template>
      </Column>

      <Column
        v-for="sub in props.subjects"
        :key="sub.id"
        style="min-width: 95px"
      >
        <template #header>
          <span :title="sub.name" class="font-mono font-bold cursor-help">
            {{ sub.code || sub.name }}
          </span>
        </template>

        <template #body="slotProps">
          <span
            v-if="
              slotProps.data.subjectScores[sub.id] !== null &&
              slotProps.data.subjectScores[sub.id] !== undefined
            "
            :class="[
              'font-mono text-xs font-bold px-2 py-1 rounded-lg',
              pass(slotProps.data.subjectScores[sub.id], props.rule)
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'bg-red-500/10 text-red-600 dark:text-red-400'
            ]"
          >
            {{ slotProps.data.subjectScores[sub.id] }}
          </span>
          <span v-else class="text-xs text-slate-400">-</span>
        </template>
      </Column>

      <Column field="overallAverage" header="Média" sortable style="min-width: 100px">
        <template #body="slotProps">
          <span class="font-mono text-xs font-extrabold text-indigo-600 dark:text-indigo-400">
            {{ slotProps.data.overallAverage !== null ? slotProps.data.overallAverage : '-' }}
          </span>
        </template>
      </Column>
    </DataTable>
  </div>
</template>