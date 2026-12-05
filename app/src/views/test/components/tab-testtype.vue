<script setup lang="ts">
import { ref, computed } from 'vue'
import Select from 'primevue/select'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import { RULE, pass, type GradingRule, type FinalStatus } from '@/utils/grading.util'
import type { StudentGradeEntry, SubjectAngolaSummary } from '../Pauta.vue'

interface SubjectItem {
  id: number
  code?: string
  name: string
}

interface TesttypeItem {
  id: number
  code: string
  name: string
}

const props = withDefaults(
  defineProps<{
    rows: StudentGradeEntry[]
    subjects: SubjectItem[]
    testtypes: TesttypeItem[]
    rule?: GradingRule
    loading?: boolean
  }>(),
  {
    rule: () => ({ ...RULE }),
    loading: false
  }
)

const selectedSubjectId = ref<number | null>(null)

const subjectOptions = computed(() =>
  (props.subjects || []).map((sub) => ({
    id: Number(sub.id),
    label: sub.name
  }))
)

const emptySummary: SubjectAngolaSummary = {
  mac: null,
  npp: null,
  pp: null,
  npt: null,
  mt: null,
  mfd: null
}

interface TesttypeTableRow {
  student_id: number
  processnum: string | number
  student_name: string
  mac: number | null
  npp: number | null
  npt: number | null
  mt: number | null
  mfd: number | null
  status: 'APTO' | 'NÃO APTO' | FinalStatus
}

const tableRows = computed<TesttypeTableRow[]>(() => {
  if (!selectedSubjectId.value) return []

  const subId = Number(selectedSubjectId.value)

  return (props.rows || []).map((row) => {
    const summary: SubjectAngolaSummary = row.subjectAngola?.[subId] || emptySummary
    const finalRef = summary.mfd ?? summary.mt

    let status: TesttypeTableRow['status'] = 'SEM NOTAS'
    if (finalRef !== null && finalRef !== undefined) {
      status = pass(finalRef, props.rule) ? 'APTO' : 'NÃO APTO'
    }

    return {
      student_id: row.student_id,
      processnum: row.processnum,
      student_name: row.student_name,
      mac: summary.mac,
      npp: summary.npp,
      npt: summary.npt,
      mt: summary.mt,
      mfd: summary.mfd,
      status
    }
  })
})
</script>

<template>
  <div class="space-y-4">
    <div
      class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4"
    >
      <div
        class="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300"
      >
        <span>
          <strong class="text-indigo-600 dark:text-indigo-400">MAC</strong>: Média das Avaliações
          Contínuas
        </span>
        <span>
          <strong class="text-indigo-600 dark:text-indigo-400">NPP</strong>: Nota da Prova do
          Professor
        </span>
        <span>
          <strong class="text-indigo-600 dark:text-indigo-400">NPT</strong>: Nota da Prova
          Trimestral
        </span>
        <span>
          <strong class="text-emerald-600 dark:text-emerald-400">MT</strong>: Média do Trimestre
        </span>
        <span>
          <strong class="text-amber-600 dark:text-amber-400">MFD</strong>: Média Final da
          Disciplina
        </span>
      </div>

      <div class="w-full lg:w-72 shrink-0">
        <Select
          v-model="selectedSubjectId"
          :options="subjectOptions"
          optionLabel="label"
          optionValue="id"
          filter
          showClear
          placeholder="Seleccione a disciplina *"
          class="w-full rounded-xl text-xs sm:text-sm"
        />
      </div>
    </div>

    <div
      v-if="!selectedSubjectId"
      class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-10 text-center shadow-xl"
    >
      <i class="fa-solid fa-book-open text-2xl text-slate-300 dark:text-slate-600 mb-2"></i>
      <p class="text-sm font-semibold text-slate-600 dark:text-slate-300">
        Nenhuma disciplina selecionada.
      </p>
      <p class="text-xs text-slate-400 mt-1">
        Seleccione uma disciplina acima para visualizar as médias MAC, NPP, NPT, MT e MFD.
      </p>
    </div>

    <div
      v-else
      class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl overflow-hidden"
    >
      <DataTable
        class="custom-datatable"
        :value="tableRows"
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
            <i class="fa-solid fa-table-list text-2xl mb-2 opacity-40"></i>
            <p class="text-xs">Nenhum registo encontrado para a disciplina selecionada.</p>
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

        <Column field="mac" header="MAC" sortable style="min-width: 95px">
          <template #body="slotProps">
            <span class="font-mono text-xs text-slate-700 dark:text-slate-200">
              {{ slotProps.data.mac ?? '-' }}
            </span>
          </template>
        </Column>

        <Column field="npp" header="NPP" sortable style="min-width: 95px">
          <template #body="slotProps">
            <span class="font-mono text-xs text-slate-700 dark:text-slate-200">
              {{ slotProps.data.npp ?? '-' }}
            </span>
          </template>
        </Column>

        <Column field="npt" header="NPT" sortable style="min-width: 95px">
          <template #body="slotProps">
            <span class="font-mono text-xs text-slate-700 dark:text-slate-200">
              {{ slotProps.data.npt ?? '-' }}
            </span>
          </template>
        </Column>

        <Column field="mt" header="MT" sortable style="min-width: 100px">
          <template #body="slotProps">
            <span
              v-if="slotProps.data.mt !== null"
              :class="[
                'font-mono text-xs font-bold px-2 py-0.5 rounded-lg',
                pass(slotProps.data.mt, props.rule)
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'bg-red-500/10 text-red-600 dark:text-red-400'
              ]"
            >
              {{ slotProps.data.mt }}
            </span>
            <span v-else class="text-xs text-slate-400">-</span>
          </template>
        </Column>

        <Column field="mfd" header="MFD" sortable style="min-width: 105px">
          <template #body="slotProps">
            <span
              v-if="slotProps.data.mfd !== null"
              :class="[
                'font-mono text-xs font-extrabold px-2 py-0.5 rounded-lg',
                pass(slotProps.data.mfd, props.rule)
                  ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                  : 'bg-red-500/10 text-red-600 dark:text-red-400'
              ]"
            >
              {{ slotProps.data.mfd }}
            </span>
            <span v-else class="text-xs text-slate-400">-</span>
          </template>
        </Column>

        <Column field="status" header="Observação" sortable style="min-width: 130px">
          <template #body="slotProps">
            <span
              :class="[
                'inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold border',
                slotProps.data.status === 'APTO'
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                  : slotProps.data.status === 'NÃO APTO'
                    ? 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20'
                    : 'bg-slate-500/10 text-slate-500 border-slate-500/20'
              ]"
            >
              {{ slotProps.data.status }}
            </span>
          </template>
        </Column>
      </DataTable>
    </div>
  </div>
</template>