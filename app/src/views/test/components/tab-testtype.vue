<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import Select from 'primevue/select'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import { RULE, pass, type GradingRule } from '@/utils/grading.util'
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

interface PeriodItem {
  id: number
  name: string
}

const props = withDefaults(
  defineProps<{
    rows: StudentGradeEntry[]
    subjects: SubjectItem[]
    testtypes: TesttypeItem[]
    periods?: PeriodItem[]
    selectedPeriodId?: number | null
    rule?: GradingRule
    loading?: boolean
  }>(),
  {
    periods: () => [],
    selectedPeriodId: null,
    rule: () => ({ ...RULE }),
    loading: false
  }
)

const selectedSubjectId = ref<number | null>(null)
const localPeriodId = ref<number>(0)

watch(
  () => props.selectedPeriodId,
  (v) => {
    localPeriodId.value = Number(v) || 0
  },
  { immediate: true }
)

const isAll = computed(() => localPeriodId.value === 0)

const periodButtons = computed(() => [
  { id: 0, name: 'Todos os trimestres' },
  ...(props.periods || [])
])

const subjectOptions = computed(() =>
  (props.subjects || []).map((sub) => ({
    id: Number(sub.id),
    label: sub.name
  }))
)

const visiblePeriods = computed(() => (isAll.value ? props.periods || [] : []))

const emptySummary: SubjectAngolaSummary = {
  mac: null,
  npp: null,
  npt: null,
  mt: null,
  mfd: null,
  mfdBase: null,
  rec: null,
  mts: {},
  byPeriod: {}
}

type RowStatus = 'APTO' | 'NÃO APTO' | 'EM CURSO' | 'SEM NOTAS'

interface TesttypeTableRow {
  student_id: number
  processnum: string | number
  student_name: string
  mac: number | null
  npp: number | null
  npt: number | null
  mt: number | null
  mfd: number | null
  mfdBase: number | null
  rec: number | null
  mts: Record<number, number | null>
  status: RowStatus
}

const tableRows = computed<TesttypeTableRow[]>(() => {
  if (!selectedSubjectId.value) return []

  const subId = Number(selectedSubjectId.value)
  const pid = localPeriodId.value

  return (props.rows || []).map((row) => {
    const summary: SubjectAngolaSummary = row.subjectAngola?.[subId] || emptySummary
    const current = !isAll.value ? summary.byPeriod?.[pid] : undefined

    const macVal = current ? current.mac : null
    const nppVal = current ? current.npp : null
    const nptVal = current ? current.npt : null
    const mtVal = current ? current.mt : null

    const mfdVal = isAll.value ? summary.mfd : mtVal
    const recVal = isAll.value ? summary.rec : null
    const mfdBaseVal = isAll.value ? summary.mfdBase : null

    let status: RowStatus = 'SEM NOTAS'

    if (mfdVal !== null && mfdVal !== undefined) {
      status = pass(mfdVal, props.rule) ? 'APTO' : 'NÃO APTO'
    } else if (isAll.value) {
      const hasAny = Object.values(summary.mts || {}).some((v) => v !== null && v !== undefined)
      status = hasAny ? 'EM CURSO' : 'SEM NOTAS'
    }

    return {
      student_id: row.student_id,
      processnum: row.processnum,
      student_name: row.student_name,
      mac: macVal,
      npp: nppVal,
      npt: nptVal,
      mt: mtVal,
      mfd: mfdVal,
      mfdBase: mfdBaseVal,
      rec: recVal,
      mts: summary.mts || {},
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
        <span>
          <strong class="text-amber-600 dark:text-amber-400">REC</strong>: Prova de Recurso
          (substitui o MFD se reprovar)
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
      class="flex flex-wrap rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1 w-fit gap-1"
    >
      <button
        v-for="p in periodButtons"
        :key="p.id"
        type="button"
        @click="localPeriodId = p.id"
        :class="[
          'px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all',
          localPeriodId === p.id
            ? 'bg-indigo-600 text-white shadow'
            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
        ]"
      >
        {{ p.name }}
      </button>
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
        Seleccione uma disciplina acima para visualizar as médias.
      </p>
    </div>

    <div
      v-else
      class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl overflow-hidden"
    >
      <DataTable
        :key="localPeriodId"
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

        <Column v-if="!isAll" field="mac" header="MAC" sortable style="min-width: 95px">
          <template #body="slotProps">
            <span class="font-mono text-xs text-slate-700 dark:text-slate-200">
              {{ slotProps.data.mac ?? '-' }}
            </span>
          </template>
        </Column>

        <Column v-if="!isAll" field="npp" header="NPP" sortable style="min-width: 95px">
          <template #body="slotProps">
            <span class="font-mono text-xs text-slate-700 dark:text-slate-200">
              {{ slotProps.data.npp ?? '-' }}
            </span>
          </template>
        </Column>

        <Column v-if="!isAll" field="npt" header="NPT" sortable style="min-width: 95px">
          <template #body="slotProps">
            <span class="font-mono text-xs text-slate-700 dark:text-slate-200">
              {{ slotProps.data.npt ?? '-' }}
            </span>
          </template>
        </Column>

        <Column v-if="!isAll" field="mt" header="MT" sortable style="min-width: 100px">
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

        <Column
          v-for="p in visiblePeriods"
          :key="p.id"
          :header="'MT ' + p.name"
          style="min-width: 110px"
        >
          <template #body="slotProps">
            <span
              v-if="slotProps.data.mts[p.id] !== null && slotProps.data.mts[p.id] !== undefined"
              :class="[
                'font-mono text-xs font-bold px-2 py-0.5 rounded-lg',
                pass(slotProps.data.mts[p.id], props.rule)
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'bg-red-500/10 text-red-600 dark:text-red-400'
              ]"
            >
              {{ slotProps.data.mts[p.id] }}
            </span>
            <span v-else class="text-xs text-slate-400">-</span>
          </template>
        </Column>

        <Column v-if="isAll" field="rec" header="REC" sortable style="min-width: 95px">
          <template #body="slotProps">
            <span class="font-mono text-xs text-slate-700 dark:text-slate-200">
              {{ slotProps.data.rec ?? '-' }}
            </span>
          </template>
        </Column>

        <Column field="mfd" header="MFD" sortable style="min-width: 115px">
          <template #body="slotProps">
            <template v-if="slotProps.data.mfd !== null && slotProps.data.mfd !== undefined">
              <span
                :class="[
                  'font-mono text-xs font-extrabold px-2 py-0.5 rounded-lg',
                  pass(slotProps.data.mfd, props.rule)
                    ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                    : 'bg-red-500/10 text-red-600 dark:text-red-400'
                ]"
              >
                {{ slotProps.data.mfd }}
              </span>
              <span
                v-if="slotProps.data.rec !== null && slotProps.data.rec !== undefined"
                class="ml-1 text-[10px] font-bold text-amber-600 dark:text-amber-400"
                :title="'Média antes do recurso: ' + slotProps.data.mfdBase"
              >
                R
              </span>
            </template>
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