<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import Select from 'primevue/select'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import { RULE, pass, type GradingRule } from '@/utils/grading.util'
import { rate } from '@/utils/presence.util'
import {
  buildRanking,
  summarizeClass,
  subjectPerformance,
  type RankingInput,
  type RankingMode
} from '@/utils/ranking.util'
import type { StudentGradeEntry } from '../Pauta.vue'
import RankingInfo from './ranking-info.vue'

interface SubjectItem {
  id: number
  code?: string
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

const localPeriodId = ref<number>(0)
const view = ref<'ranking' | 'subjects'>('ranking')
const usePresence = ref(false)
const weight = ref(0.1)
const showInfo = ref(false)

const weights = [
  { label: '10%', value: 0.1 },
  { label: '20%', value: 0.2 },
  { label: '30%', value: 0.3 }
]

watch(
  () => props.selectedPeriodId,
  (v) => {
    localPeriodId.value = Number(v) || 0
  },
  { immediate: true }
)

const isAll = computed(() => localPeriodId.value === 0)
const mode = computed<RankingMode>(() => (isAll.value ? 'final' : 'period'))

const periodButtons = computed(() => [
  { id: 0, name: 'Todos os trimestres' },
  ...(props.periods || [])
])

const inputs = computed<RankingInput[]>(() =>
  (props.rows || []).map((row) => {
    const values: Record<number, number | null> = {}
    const hasRec: Record<number, boolean> = {}

    for (const sub of props.subjects || []) {
      const s = row.subjectAngola?.[sub.id]
      if (isAll.value) {
        values[sub.id] = s?.mfd ?? null
        hasRec[sub.id] = s?.rec !== null && s?.rec !== undefined
      } else {
        values[sub.id] = s?.byPeriod?.[localPeriodId.value]?.mt ?? null
        hasRec[sub.id] = false
      }
    }

    return {
      student_id: row.student_id,
      processnum: row.processnum,
      student_name: row.student_name,
      values,
      hasRec,
      presence: rate(row.presence?.[localPeriodId.value])
    }
  })
)

const subjectIds = computed(() => (props.subjects || []).map((s) => Number(s.id)))

const ranking = computed(() =>
  buildRanking(inputs.value, subjectIds.value, props.rule, mode.value, {
    weight: usePresence.value ? weight.value : 0
  })
)

const summary = computed(() => summarizeClass(ranking.value, mode.value))

const subjectStats = computed(() =>
  subjectPerformance(inputs.value, props.subjects || [], props.rule)
)

const cards = computed(() => {
  const s = summary.value
  return [
    {
      label: 'Alunos avaliados',
      value: `${s.evaluated} / ${s.totalStudents}`,
      box: 'bg-indigo-600/10 border-indigo-500/30'
    },
    {
      label: 'Média da turma',
      value: s.classAverage !== null ? String(s.classAverage) : '-',
      box: 'bg-emerald-600/10 border-emerald-500/30'
    },
    {
      label: 'Aproveitamento',
      value: s.approvalRate !== null ? `${s.approvalRate}%` : '-',
      box: 'bg-amber-600/10 border-amber-500/30'
    },
    isAll.value
      ? {
          label: 'Transitados / Recurso / Não transitados',
          value: `${s.transitados} / ${s.recurso} / ${s.naoTransitados}`,
          box: 'bg-slate-500/10 border-slate-500/30'
        }
      : {
          label: 'Sem negativas / Com negativas',
          value: `${s.withoutNegatives} / ${s.withNegatives}`,
          box: 'bg-slate-500/10 border-slate-500/30'
        }
  ]
})

const posClass = (pos: number | null): string => {
  if (pos === 1) return 'bg-amber-400/20 text-amber-600 dark:text-amber-300 border-amber-400/40'
  if (pos === 2) return 'bg-slate-400/20 text-slate-600 dark:text-slate-300 border-slate-400/40'
  if (pos === 3) return 'bg-orange-400/20 text-orange-600 dark:text-orange-300 border-orange-400/40'
  return 'bg-slate-500/10 text-slate-500 border-slate-500/20'
}
</script>

<template>
  <div class="space-y-4">
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
      <div
        v-for="card in cards"
        :key="card.label"
        :class="['p-4 rounded-2xl border shadow-lg', card.box]"
      >
        <span
          class="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
        >
          {{ card.label }}
        </span>
        <div class="text-xl font-bold text-slate-900 dark:text-white mt-2">{{ card.value }}</div>
      </div>
    </div>

    <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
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

      <div class="flex flex-wrap items-center gap-2">
        <div
          class="flex rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1 w-fit gap-1"
        >
          <button
            type="button"
            @click="view = 'ranking'"
            :class="[
              'px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all',
              view === 'ranking'
                ? 'bg-indigo-600 text-white shadow'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            ]"
          >
            Classificação
          </button>
          <button
            type="button"
            @click="view = 'subjects'"
            :class="[
              'px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all',
              view === 'subjects'
                ? 'bg-indigo-600 text-white shadow'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            ]"
          >
            Por disciplina
          </button>
        </div>

        <button
          type="button"
          @click="showInfo = true"
          title="Como é calculada a classificação"
          aria-label="Como é calculada a classificação"
          class="w-9 h-9 rounded-full bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-600/20 flex items-center justify-center text-sm font-extrabold transition-colors"
        >
          i
        </button>
      </div>
    </div>

    <div
      v-if="view === 'ranking'"
      class="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300"
    >
      <label class="inline-flex items-center gap-2 cursor-pointer font-semibold">
        <input v-model="usePresence" type="checkbox" class="accent-indigo-600" />
        Considerar presença
      </label>

      <div v-if="usePresence" class="flex items-center gap-2">
        <span>Peso:</span>
        <Select
          v-model="weight"
          :options="weights"
          optionLabel="label"
          optionValue="value"
          class="w-28 rounded-xl text-xs"
        />
      </div>
    </div>

    <div
      v-if="view === 'ranking'"
      class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl overflow-hidden"
    >
      <DataTable
        :key="'rank-' + localPeriodId"
        class="custom-datatable"
        :value="ranking"
        :loading="props.loading"
        dataKey="student_id"
        paginator
        :rows="15"
        :rowsPerPageOptions="[15, 30, 50]"
        rowHover
        tableStyle="min-width: 60rem"
      >
        <template #empty>
          <div class="py-12 text-center text-slate-400 dark:text-slate-500">
            <i class="fa-solid fa-ranking-star text-2xl mb-2 opacity-40"></i>
            <p class="text-xs">Nenhum aluno encontrado para os filtros aplicados.</p>
          </div>
        </template>

        <Column field="position" header="Pos." sortable style="min-width: 80px">
          <template #body="slotProps">
            <span
              v-if="slotProps.data.position !== null"
              :class="[
                'inline-flex items-center justify-center min-w-[2rem] px-2 py-1 rounded-full text-[11px] font-extrabold border',
                posClass(slotProps.data.position)
              ]"
            >
              {{ slotProps.data.position }}º
            </span>
            <span v-else class="text-xs text-slate-400">-</span>
          </template>
        </Column>

        <Column field="student_name" header="Aluno" sortable style="min-width: 220px">
          <template #body="slotProps">
            <div class="flex flex-col">
              <span class="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                {{ slotProps.data.student_name }}
              </span>
              <span class="font-mono text-[11px] text-slate-400">
                #{{ slotProps.data.processnum }}
                <span
                  v-if="!slotProps.data.complete && slotProps.data.average !== null"
                  class="ml-1 text-amber-600 dark:text-amber-400 font-sans font-semibold"
                >
                  Incompleto ({{ slotProps.data.evaluated }}/{{ slotProps.data.expected }})
                </span>
              </span>
            </div>
          </template>
        </Column>

        <Column field="average" header="Média" sortable style="min-width: 100px">
          <template #body="slotProps">
            <span
              v-if="slotProps.data.average !== null"
              :class="[
                'font-mono text-xs font-extrabold px-2 py-0.5 rounded-lg',
                pass(slotProps.data.average, props.rule)
                  ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                  : 'bg-red-500/10 text-red-600 dark:text-red-400'
              ]"
            >
              {{ slotProps.data.average }}
            </span>
            <span v-else class="text-xs text-slate-400">-</span>
          </template>
        </Column>

        <Column field="pctAvg" header="Rendimento" sortable style="min-width: 150px">
          <template #body="slotProps">
            <div v-if="slotProps.data.pctAvg !== null" class="flex items-center gap-2">
              <div class="w-16 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  class="h-full bg-emerald-500"
                  :style="{ width: slotProps.data.pctAvg + '%' }"
                ></div>
              </div>
              <span class="font-mono text-xs text-slate-700 dark:text-slate-200">
                {{ slotProps.data.pctAvg }}%
              </span>
            </div>
            <span v-else class="text-xs text-slate-400">-</span>
          </template>
        </Column>

        <Column
          v-if="usePresence"
          field="presence"
          header="Presença"
          sortable
          style="min-width: 110px"
        >
          <template #body="slotProps">
            <span class="font-mono text-xs text-slate-700 dark:text-slate-200">
              {{ slotProps.data.presence !== null ? slotProps.data.presence + '%' : '-' }}
            </span>
          </template>
        </Column>

        <Column
          v-if="usePresence"
          field="score"
          header="Nota final"
          sortable
          style="min-width: 110px"
        >
          <template #body="slotProps">
            <span class="font-mono text-xs font-extrabold text-slate-900 dark:text-white">
              {{ slotProps.data.score ?? '-' }}
            </span>
          </template>
        </Column>

        <Column field="positives" header="Positivas" sortable style="min-width: 100px">
          <template #body="slotProps">
            <span class="font-mono text-xs text-emerald-600 dark:text-emerald-400 font-bold">
              {{ slotProps.data.positives }}
            </span>
          </template>
        </Column>

        <Column field="negatives" header="Negativas" sortable style="min-width: 100px">
          <template #body="slotProps">
            <span class="font-mono text-xs text-red-600 dark:text-red-400 font-bold">
              {{ slotProps.data.negatives }}
            </span>
          </template>
        </Column>

        <Column field="performance" header="Aproveitamento" sortable style="min-width: 150px">
          <template #body="slotProps">
            <div v-if="slotProps.data.performance !== null" class="flex items-center gap-2">
              <div class="w-16 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  class="h-full bg-indigo-500"
                  :style="{ width: slotProps.data.performance + '%' }"
                ></div>
              </div>
              <span class="font-mono text-xs text-slate-700 dark:text-slate-200">
                {{ slotProps.data.performance }}%
              </span>
            </div>
            <span v-else class="text-xs text-slate-400">-</span>
          </template>
        </Column>

        <Column v-if="isAll" field="status" header="Resultado" sortable style="min-width: 140px">
          <template #body="slotProps">
            <span
              :class="[
                'inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold border',
                slotProps.data.status === 'TRANSITADO(A)'
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                  : slotProps.data.status === 'RECURSO'
                    ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                    : slotProps.data.status === 'NÃO TRANSITADO(A)'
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

    <div
      v-else
      class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl overflow-hidden"
    >
      <DataTable
        :key="'sub-' + localPeriodId"
        class="custom-datatable"
        :value="subjectStats"
        :loading="props.loading"
        dataKey="subject_id"
        rowHover
        tableStyle="min-width: 55rem"
      >
        <template #empty>
          <div class="py-12 text-center text-slate-400 dark:text-slate-500">
            <i class="fa-solid fa-table-list text-2xl mb-2 opacity-40"></i>
            <p class="text-xs">Nenhuma disciplina encontrada para os filtros aplicados.</p>
          </div>
        </template>

        <Column field="name" header="Disciplina" sortable style="min-width: 220px">
          <template #body="slotProps">
            <div class="flex flex-col">
              <span class="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                {{ slotProps.data.name }}
              </span>
              <span v-if="slotProps.data.code" class="font-mono text-[11px] text-slate-400">
                {{ slotProps.data.code }}
              </span>
            </div>
          </template>
        </Column>

        <Column field="evaluated" header="Avaliados" sortable style="min-width: 100px">
          <template #body="slotProps">
            <span class="font-mono text-xs text-slate-700 dark:text-slate-200">
              {{ slotProps.data.evaluated }}
            </span>
          </template>
        </Column>

        <Column field="positives" header="Positivas" sortable style="min-width: 100px">
          <template #body="slotProps">
            <span class="font-mono text-xs text-emerald-600 dark:text-emerald-400 font-bold">
              {{ slotProps.data.positives }}
            </span>
          </template>
        </Column>

        <Column field="negatives" header="Negativas" sortable style="min-width: 100px">
          <template #body="slotProps">
            <span class="font-mono text-xs text-red-600 dark:text-red-400 font-bold">
              {{ slotProps.data.negatives }}
            </span>
          </template>
        </Column>

        <Column field="performance" header="Aproveitamento" sortable style="min-width: 160px">
          <template #body="slotProps">
            <div v-if="slotProps.data.performance !== null" class="flex items-center gap-2">
              <div class="w-20 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  class="h-full bg-indigo-500"
                  :style="{ width: slotProps.data.performance + '%' }"
                ></div>
              </div>
              <span class="font-mono text-xs text-slate-700 dark:text-slate-200">
                {{ slotProps.data.performance }}%
              </span>
            </div>
            <span v-else class="text-xs text-slate-400">-</span>
          </template>
        </Column>

        <Column field="average" header="Média" sortable style="min-width: 100px">
          <template #body="slotProps">
            <span
              v-if="slotProps.data.average !== null"
              :class="[
                'font-mono text-xs font-extrabold px-2 py-0.5 rounded-lg',
                pass(slotProps.data.average, props.rule)
                  ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                  : 'bg-red-500/10 text-red-600 dark:text-red-400'
              ]"
            >
              {{ slotProps.data.average }}
            </span>
            <span v-else class="text-xs text-slate-400">-</span>
          </template>
        </Column>

        <Column field="best" header="Melhor" sortable style="min-width: 90px">
          <template #body="slotProps">
            <span class="font-mono text-xs text-slate-700 dark:text-slate-200">
              {{ slotProps.data.best ?? '-' }}
            </span>
          </template>
        </Column>

        <Column field="worst" header="Pior" sortable style="min-width: 90px">
          <template #body="slotProps">
            <span class="font-mono text-xs text-slate-700 dark:text-slate-200">
              {{ slotProps.data.worst ?? '-' }}
            </span>
          </template>
        </Column>
      </DataTable>
    </div>

    <RankingInfo
      :is-open="showInfo"
      :is-all="isAll"
      :use-presence="usePresence"
      :weight="weight"
      :rule="props.rule"
      @close="showInfo = false"
    />
  </div>
</template>