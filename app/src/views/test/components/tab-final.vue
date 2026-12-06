<script setup lang="ts">
import { computed } from 'vue'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import {
  RULE,
  avg,
  reprov,
  result,
  pass,
  type GradingRule,
  type FinalStatus
} from '@/utils/grading.util'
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

interface FinalYearRow {
  student_id: number
  processnum: string | number
  student_name: string
  subjectMfds: Record<number, number | null>
  subjectRecs: Record<number, number | null>
  annualAverage: number | null
  failedSubjectsCount: number
  pendingRec: number
  finalStatus: FinalStatus
}

const finalRows = computed<FinalYearRow[]>(() => {
  const expected = (props.subjects || []).length

  return (props.rows || []).map((row) => {
    const subjectMfds: Record<number, number | null> = {}
    const subjectRecs: Record<number, number | null> = {}
    const orderedMfds: Array<number | null> = []
    let pendingRec = 0

    for (const sub of props.subjects || []) {
      const summary = row.subjectAngola?.[sub.id]
      const mfdScore = summary?.mfd ?? null
      const recScore = summary?.rec ?? null

      subjectMfds[sub.id] = mfdScore
      subjectRecs[sub.id] = recScore
      orderedMfds.push(mfdScore)

      if (mfdScore !== null && reprov(mfdScore, props.rule) && recScore === null) {
        pendingRec++
      }
    }

    const validMfds = orderedMfds.filter(
      (v): v is number => v !== null && v !== undefined && !Number.isNaN(v)
    )

    return {
      student_id: row.student_id,
      processnum: row.processnum,
      student_name: row.student_name,
      subjectMfds,
      subjectRecs,
      annualAverage: validMfds.length === expected ? avg(validMfds) : null,
      failedSubjectsCount: validMfds.filter((v) => reprov(v, props.rule)).length,
      pendingRec,
      finalStatus: result(orderedMfds, props.rule, expected, pendingRec)
    }
  })
})
</script>

<template>
  <div class="space-y-4">
    <div
      class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xl flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-600 dark:text-slate-300"
    >
      <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span>
          <strong class="text-indigo-600 dark:text-indigo-400">TRANSITADO(A)</strong>: MFD ≥
          {{ props.rule.minPass }} em todas as disciplinas
        </span>
        <span>
          <strong class="text-amber-600 dark:text-amber-400">RECURSO</strong>: Até
          {{ props.rule.maxRemedial }} disciplinas com MFD &lt; {{ props.rule.minPass }} sem
          nota de recurso
        </span>
        <span>
          <strong class="text-red-600 dark:text-red-400">NÃO TRANSITADO(A)</strong>:
          {{ props.rule.minReprov }} ou mais disciplinas reprovadas, ou reprovou no recurso
        </span>
        <span>
          <strong class="text-slate-500">EM CURSO</strong>: faltam notas em algum trimestre ou disciplina
        </span>
        <span>
          <strong class="text-amber-600 dark:text-amber-400">R</strong>: nota de recurso a
          substituir o MFD
        </span>
      </div>
    </div>

    <div
      class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl overflow-hidden"
    >
      <DataTable
        class="custom-datatable"
        :value="finalRows"
        :loading="props.loading"
        dataKey="student_id"
        paginator
        :rows="15"
        :rowsPerPageOptions="[15, 30, 50]"
        rowHover
        tableStyle="min-width: 55rem"
      >
        <template #empty>
          <div class="py-12 text-center text-slate-400 dark:text-slate-500">
            <i class="fa-solid fa-graduation-cap text-2xl mb-2 opacity-40"></i>
            <p class="text-xs">Nenhum resultado final disponível para os filtros seleccionados.</p>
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
            <template
              v-if="
                slotProps.data.subjectMfds[sub.id] !== null &&
                slotProps.data.subjectMfds[sub.id] !== undefined
              "
            >
              <span
                :class="[
                  'font-mono text-xs font-bold px-2 py-0.5 rounded-lg',
                  pass(slotProps.data.subjectMfds[sub.id], props.rule)
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    : 'bg-red-500/10 text-red-600 dark:text-red-400'
                ]"
              >
                {{ slotProps.data.subjectMfds[sub.id] }}
              </span>
              <span
                v-if="
                  slotProps.data.subjectRecs[sub.id] !== null &&
                  slotProps.data.subjectRecs[sub.id] !== undefined
                "
                class="ml-1 text-[10px] font-bold text-amber-600 dark:text-amber-400"
                title="Nota de recurso"
              >
                R
              </span>
            </template>
            <span v-else class="text-xs text-slate-400">-</span>
          </template>
        </Column>

        <Column field="annualAverage" header="Média" sortable style="min-width: 105px">
          <template #body="slotProps">
            <span class="font-mono text-xs font-extrabold text-indigo-600 dark:text-indigo-400">
              {{ slotProps.data.annualAverage !== null ? slotProps.data.annualAverage : '-' }}
            </span>
          </template>
        </Column>

        <Column field="finalStatus" header="Resultado" sortable style="min-width: 135px">
          <template #body="slotProps">
            <span
              :class="[
                'inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold border',
                slotProps.data.finalStatus === 'TRANSITADO(A)'
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                  : slotProps.data.finalStatus === 'RECURSO'
                    ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                    : slotProps.data.finalStatus === 'NÃO TRANSITADO(A)'
                      ? 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20'
                      : 'bg-slate-500/10 text-slate-500 border-slate-500/20'
              ]"
            >
              {{ slotProps.data.finalStatus }}
            </span>
          </template>
        </Column>
      </DataTable>
    </div>
  </div>
</template>