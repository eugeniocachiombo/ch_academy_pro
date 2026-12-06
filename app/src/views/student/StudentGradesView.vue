<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useTestStore } from '@/stores/test.store'
import { useTestListStore } from '@/stores/test_list.store'
import { useTesttypeStore } from '@/stores/testtype.store'
import { usePeriodstudyStore } from '@/stores/periodstudy.store'
import { useYearStore } from '@/stores/year.store'
import { useStudentStore } from '@/stores/student.store'
import { useAuthStore } from '@/stores/auth.store'
import { api } from '@/services/api'

import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Select from 'primevue/select'

const testStore = useTestStore()
const testListStore = useTestListStore()
const testtypeStore = useTesttypeStore()
const periodstudyStore = usePeriodstudyStore()
const yearStore = useYearStore()
const studentStore = useStudentStore()
const authStore = useAuthStore()

const subjects = ref<any[]>([])
const selectedStudentId = ref<number | null>(null)
const selectedYearId = ref<number | null>(null)
const selectedPeriodstudyId = ref<number | null>(null)

const getStudentLabel = (student: any): string => {
  const person = student?.user?.person || student?.person
  const name = person?.firstname
    ? [person.firstname, person.middlename, person.lastname].filter(Boolean).join(' ')
    : student?.user?.name || student?.name || `Aluno #${student?.id}`
  return student?.processnum ? `#${student.processnum} - ${name}` : name
}

const resolveLoggedStudentId = (): number | null => {
  const user: any = authStore.currentUser
  if (!user) return null
  if (user.student_id) return Number(user.student_id)
  if (user.student?.id) return Number(user.student.id)

  const matched = (studentStore.students || []).find(
    (s: any) =>
      Number(s?.user_id) === Number(user.id) ||
      Number(s?.user?.id) === Number(user.id)
  )
  return matched?.id ? Number(matched.id) : null
}

onMounted(async () => {
  try {
    const [, , , , , , subRes] = await Promise.allSettled([
      testStore.list?.(),
      testListStore.list?.(),
      testtypeStore.list?.(),
      periodstudyStore.list?.(),
      yearStore.list?.(),
      studentStore.list?.(),
      api.get<any[]>('/subjects')
    ])

    if (subRes.status === 'fulfilled' && Array.isArray(subRes.value)) {
      subjects.value = subRes.value
    }

    const activeYear = (yearStore.years || []).find((y: any) => Boolean(y?.isCurrent))
    if (activeYear?.id) {
      selectedYearId.value = Number(activeYear.id)
    }

    const loggedStudentId = resolveLoggedStudentId()
    if (loggedStudentId) {
      selectedStudentId.value = loggedStudentId
    } else if ((studentStore.students || []).length > 0) {
      selectedStudentId.value = Number(studentStore.students[0].id)
    }
  } catch {}
})

const studentOptions = computed(() =>
  (studentStore.students || []).map((s: any) => ({
    id: Number(s.id),
    label: getStudentLabel(s)
  }))
)

const yearOptions = computed(() =>
  (yearStore.years || []).map((y: any) => ({
    id: Number(y.id),
    label: y.isCurrent ? `${y.name} (Actual)` : y.name
  }))
)

const periodstudyOptions = computed(() =>
  (periodstudyStore.periodstudies || periodstudyStore.periods || []).map((ps: any) => ({
    id: Number(ps.id),
    label: ps.isCurrent ? `${ps.name} (Actual)` : ps.name
  }))
)

const myGrades = computed(() => {
  if (!selectedStudentId.value) return []

  const testMap = new Map<number, any>()
  for (const t of testStore.tests || []) {
    if (t?.id) testMap.set(Number(t.id), t)
  }

  const subjectMap = new Map<number, any>()
  for (const s of subjects.value || []) {
    if (s?.id) subjectMap.set(Number(s.id), s)
  }

  const testtypeMap = new Map<number, any>()
  for (const tt of testtypeStore.testtypes || []) {
    if (tt?.id) testtypeMap.set(Number(tt.id), tt)
  }

  const periodMap = new Map<number, any>()
  for (const ps of periodstudyStore.periodstudies || periodstudyStore.periods || []) {
    if (ps?.id) periodMap.set(Number(ps.id), ps)
  }

  return (testListStore.testLists || [])
    .filter((tl: any) => tl && Number(tl.student_id) === Number(selectedStudentId.value))
    .map((tl: any) => {
      const test = testMap.get(Number(tl.test_id)) || {}
      const subId = Number(test.subject_id)
      const ttId = Number(test.testtype_id)
      const psId = Number(test.periodstudy_id)
      const maxValue = test.max_value != null ? Number(test.max_value) : 20
      const score = Number(tl.score)
      const passed = maxValue > 0 ? score / maxValue >= 0.5 : score >= 10

      return {
        id: tl.id,
        test_id: tl.test_id,
        year_id: test.year_id ? Number(test.year_id) : null,
        periodstudy_id: psId || null,
        test_name: test.name || `Prova #${tl.test_id}`,
        subject_name: test.subject?.name || subjectMap.get(subId)?.name || '-',
        testtype_name:
          test.testtype?.code ||
          testtypeMap.get(ttId)?.code ||
          testtypeMap.get(ttId)?.name ||
          '-',
        period_name: test.periodstudy?.name || periodMap.get(psId)?.name || '-',
        date: test.date || null,
        score,
        max_value: maxValue,
        passed
      }
    })
    .filter((item) => {
      if (selectedYearId.value && item.year_id !== Number(selectedYearId.value)) return false
      if (selectedPeriodstudyId.value && item.periodstudy_id !== Number(selectedPeriodstudyId.value)) return false
      return true
    })
})

const averageScore = computed(() => {
  if (!myGrades.value.length) return '-'
  const sum = myGrades.value.reduce((acc, g) => acc + g.score, 0)
  return (sum / myGrades.value.length).toFixed(2)
})

const passedCount = computed(() => myGrades.value.filter((g) => g.passed).length)

const formatDate = (dateStr?: string | null) => {
  if (!dateStr) return '-'
  try {
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return String(dateStr).split('T')[0]
    return d.toLocaleDateString('pt-PT')
  } catch {
    return String(dateStr)
  }
}
</script>

<template>
  <div class="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
    <div>
      <h1 class="text-2xl lg:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
        Minhas Notas e Avaliações
      </h1>
      <p class="text-sm text-slate-600 dark:text-slate-400 mt-1">
        Acompanhe as classificações lançadas por disciplina, tipo de prova e trimestre.
      </p>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div class="p-5 rounded-2xl border bg-indigo-600/10 border-indigo-500/30 shadow-lg">
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Avaliações Registadas</span>
          <div class="w-9 h-9 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center">
            <i class="fa-solid fa-file-lines text-sm"></i>
          </div>
        </div>
        <div class="text-2xl font-bold text-slate-900 dark:text-white mt-3">{{ myGrades.length }}</div>
      </div>

      <div class="p-5 rounded-2xl border bg-emerald-600/10 border-emerald-500/30 shadow-lg">
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Média das Notas</span>
          <div class="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
            <i class="fa-solid fa-award text-sm"></i>
          </div>
        </div>
        <div class="text-2xl font-bold text-slate-900 dark:text-white mt-3">{{ averageScore }}</div>
      </div>

      <div class="p-5 rounded-2xl border bg-amber-600/10 border-amber-500/30 shadow-lg">
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Avaliações Positivas</span>
          <div class="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
            <i class="fa-solid fa-check-double text-sm"></i>
          </div>
        </div>
        <div class="text-2xl font-bold text-slate-900 dark:text-white mt-3">{{ passedCount }}</div>
      </div>
    </div>

    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xl grid grid-cols-1 sm:grid-cols-3 gap-3">
      <Select
        v-model="selectedStudentId"
        :options="studentOptions"
        optionLabel="label"
        optionValue="id"
        filter
        placeholder="Seleccione o aluno..."
        class="w-full rounded-xl text-xs sm:text-sm"
      />

      <Select
        v-model="selectedYearId"
        :options="yearOptions"
        optionLabel="label"
        optionValue="id"
        showClear
        placeholder="Ano lectivo"
        class="w-full rounded-xl text-xs sm:text-sm"
      />

      <Select
        v-model="selectedPeriodstudyId"
        :options="periodstudyOptions"
        optionLabel="label"
        optionValue="id"
        showClear
        placeholder="Período / Trimestre"
        class="w-full rounded-xl text-xs sm:text-sm"
      />
    </div>

    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl overflow-hidden">
      <DataTable
        class="custom-datatable"
        :value="myGrades"
        :loading="testListStore.isLoading || testStore.isLoading"
        dataKey="id"
        paginator
        :rows="10"
        :rowsPerPageOptions="[10, 20, 50]"
        rowHover
        tableStyle="min-width: 48rem"
      >
        <template #empty>
          <div class="py-12 text-center text-slate-400 dark:text-slate-500">
            <i class="fa-solid fa-graduation-cap text-2xl mb-2 opacity-40"></i>
            <p class="text-xs">Nenhuma nota encontrada para os filtros seleccionados.</p>
          </div>
        </template>

        <Column field="test_name" header="Prova" sortable style="width: 30%">
          <template #body="slotProps">
            <div class="flex flex-col">
              <span class="font-semibold text-slate-900 dark:text-white text-sm">{{ slotProps.data.test_name }}</span>
              <span class="text-[11px] text-slate-400">{{ slotProps.data.period_name }} • {{ formatDate(slotProps.data.date) }}</span>
            </div>
          </template>
        </Column>

        <Column field="subject_name" header="Disciplina" sortable style="width: 24%">
          <template #body="slotProps">
            <span class="text-xs font-semibold text-slate-800 dark:text-slate-200">{{ slotProps.data.subject_name }}</span>
          </template>
        </Column>

        <Column field="testtype_name" header="Tipo" sortable style="width: 14%">
          <template #body="slotProps">
            <span class="text-xs font-mono font-semibold text-indigo-600 dark:text-indigo-400">{{ slotProps.data.testtype_name }}</span>
          </template>
        </Column>

        <Column field="score" header="Nota" sortable style="width: 16%">
          <template #body="slotProps">
            <span class="font-mono text-sm font-extrabold text-slate-900 dark:text-white">
              {{ slotProps.data.score }} <span class="text-xs font-normal text-slate-400">/ {{ slotProps.data.max_value }}</span>
            </span>
          </template>
        </Column>

        <Column field="passed" header="Resultado" sortable style="width: 16%">
          <template #body="slotProps">
            <span
              :class="[
                'inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold border',
                slotProps.data.passed
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                  : 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20'
              ]"
            >
              {{ slotProps.data.passed ? 'Positiva' : 'Negativa' }}
            </span>
          </template>
        </Column>
      </DataTable>
    </div>
  </div>
</template>

<style scoped>
  @import '../../mobile.css';
</style>