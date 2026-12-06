<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { useTestStore } from '@/stores/test.store'
import { useTestListStore } from '@/stores/test_list.store'
import { useTesttypeStore } from '@/stores/testtype.store'
import { usePeriodstudyStore } from '@/stores/periodstudy.store'
import { useYearStore } from '@/stores/year.store'
import { useStudentStore } from '@/stores/student.store'
import { useRegisterStore } from '@/stores/register.store'
import { useClassSubjectStore } from '@/stores/class-subject.store'
import { useStudentPresenceStore } from '@/stores/student-presence.store'
import { useStudentPresenceListStore } from '@/stores/student-presence-list.store'
import { api } from '@/services/api'
import {
  rule,
  normalize,
  avg,
  mt,
  mfd,
  reprov,
  applyRec,
  type TestType
} from '@/utils/grading.util'
import { countPresence, type Count } from '@/utils/presence.util'

import Select from 'primevue/select'
import TabGeneral from './components/tab-general.vue'
import TabTesttype from './components/tab-testtype.vue'
import TabRanking from './components/tab-ranking.vue'
import TabFinal from './components/tab-final.vue'
import FormulasModal from './components/formulas-modal.vue'

const testStore = useTestStore()
const testListStore = useTestListStore()
const testtypeStore = useTesttypeStore()
const periodstudyStore = usePeriodstudyStore()
const yearStore = useYearStore()
const studentStore = useStudentStore()
const registerStore = useRegisterStore()
const classSubjectStore = useClassSubjectStore()
const presenceStore = useStudentPresenceStore()
const presenceListStore = useStudentPresenceListStore()

const groupconfigs = ref<any[]>([])
const subjects = ref<any[]>([])

const activeTab = ref<'general' | 'testtype' | 'ranking' | 'final'>('general')
const showModal = ref(false)

const selectedGroupconfigId = ref<number | null>(null)
const selectedYearId = ref<number | null>(null)
const selectedPeriodstudyId = ref<number | null>(null)
const searchQuery = ref('')

const ALL_PERIODS = 0

const getTestMax = (t: any): number => {
  const v = Number(t?.max_value ?? t?.maxScore ?? t?.max_score)
  return Number.isFinite(v) && v > 0 ? v : NaN
}

const periodstudiesList = computed<any[]>(() => {
  return periodstudyStore.periodstudies || periodstudyStore.periods || []
})

const getDefaultYearId = (): number | null => {
  const years = yearStore.years || []
  const current = years.find((y: any) => Boolean(y?.isCurrent))
  if (current?.id) return Number(current.id)
  return years[0]?.id ? Number(years[0].id) : null
}

const getDefaultPeriodstudyId = (): number | null => {
  const list = periodstudiesList.value
  const current = list.find((ps: any) => Boolean(ps?.isCurrent))
  if (current?.id) return Number(current.id)
  return list[0]?.id ? Number(list[0].id) : null
}

onMounted(async () => {
  try {
    const [, , , , , , , , gcRes, subRes] = await Promise.allSettled([
      testStore.list?.(),
      testListStore.list?.(),
      testtypeStore.list?.(),
      periodstudyStore.list?.(),
      yearStore.list?.(),
      studentStore.list?.(),
      registerStore.list?.(),
      classSubjectStore.list?.(),
      api.get<any[]>('/groupconfigs'),
      api.get<any[]>('/subjects'),
      presenceStore.list?.(),
      presenceListStore.list?.()
    ])

    if (gcRes.status === 'fulfilled' && Array.isArray(gcRes.value)) {
      groupconfigs.value = gcRes.value
    }
    if (subRes.status === 'fulfilled' && Array.isArray(subRes.value)) {
      subjects.value = subRes.value
    }

    if (!selectedYearId.value) {
      selectedYearId.value = getDefaultYearId()
    }
    if (selectedPeriodstudyId.value === null) {
      selectedPeriodstudyId.value = getDefaultPeriodstudyId()
    }
  } catch {}
})

const getGroupconfigLabel = (gc: any): string => {
  if (!gc) return '-'
  const parts = [
    gc.group?.name,
    gc.class?.name,
    gc.course?.name,
    gc.period?.name
  ].filter(Boolean)
  return parts.length ? parts.join(' • ') : gc.name || `Turma #${gc.id}`
}

const getStudentName = (student: any): string => {
  const person = student?.user?.person || student?.person
  if (person?.firstname) {
    return [person.firstname, person.middlename, person.lastname].filter(Boolean).join(' ')
  }
  return student?.user?.name || student?.name || `Aluno #${student?.id}`
}

const groupconfigOptions = computed(() =>
  groupconfigs.value.map((gc: any) => ({
    id: Number(gc.id),
    label: getGroupconfigLabel(gc)
  }))
)

const activeGroupconfig = computed(() => {
  if (!selectedGroupconfigId.value) return null
  return (
    groupconfigs.value.find((gc: any) => Number(gc.id) === Number(selectedGroupconfigId.value)) ||
    null
  )
})

const groupTests = computed(() => {
  if (!selectedGroupconfigId.value) return []
  return (testStore.tests || []).filter(
    (t: any) => t && Number(t.groupconfig_id) === Number(selectedGroupconfigId.value)
  )
})

const yearOptions = computed(() => {
  const allYears = yearStore.years || []
  if (!selectedGroupconfigId.value) {
    return allYears.map((y: any) => ({
      id: Number(y.id),
      label: y.isCurrent ? `${y.name} (Actual)` : y.name
    }))
  }

  const yearIds = new Set<number>()
  for (const reg of registerStore.registers || []) {
    if (
      reg &&
      Number(reg.groupconfig_id ?? reg.groupconfig?.id) === Number(selectedGroupconfigId.value)
    ) {
      const yId = Number(reg.year_id ?? reg.year?.id)
      if (yId) yearIds.add(yId)
    }
  }
  for (const t of groupTests.value) {
    const yId = Number(t.year_id)
    if (yId) yearIds.add(yId)
  }

  const filtered = yearIds.size
    ? allYears.filter((y: any) => yearIds.has(Number(y.id)))
    : allYears

  return filtered.map((y: any) => ({
    id: Number(y.id),
    label: y.isCurrent ? `${y.name} (Actual)` : y.name
  }))
})

const periodstudyOptions = computed(() => [
  { id: ALL_PERIODS, label: 'Todos os trimestres' },
  ...periodstudiesList.value.map((ps: any) => ({
    id: Number(ps.id),
    label: ps.isCurrent ? `${ps.name} (Actual)` : ps.name
  }))
])

watch(yearOptions, (opts) => {
  if (!opts.length) return
  if (!selectedYearId.value || !opts.some((o) => Number(o.id) === Number(selectedYearId.value))) {
    const defId = getDefaultYearId()
    selectedYearId.value =
      defId && opts.some((o) => Number(o.id) === defId) ? defId : Number(opts[0].id)
  }
})

watch(periodstudyOptions, (opts) => {
  if (selectedPeriodstudyId.value === null) return
  if (!opts.some((o) => Number(o.id) === Number(selectedPeriodstudyId.value))) {
    selectedPeriodstudyId.value = ALL_PERIODS
  }
})

const onGroupconfigChange = () => {
  searchQuery.value = ''
}

const testsForGroupAndYear = computed(() => {
  if (!selectedGroupconfigId.value) return []
  return groupTests.value.filter((t: any) => {
    if (selectedYearId.value && Number(t.year_id) !== Number(selectedYearId.value)) return false
    return true
  })
})

const filteredTests = computed(() => {
  if (!selectedGroupconfigId.value) return []
  return testsForGroupAndYear.value.filter((t: any) => {
    if (
      selectedPeriodstudyId.value &&
      Number(t.periodstudy_id) !== Number(selectedPeriodstudyId.value)
    ) {
      return false
    }
    return true
  })
})

const activeMaxScore = computed<number | null>(() => {
  const maxList = testsForGroupAndYear.value
    .map(getTestMax)
    .filter((n: number) => !Number.isNaN(n))

  if (!maxList.length) return null
  return Math.max(...maxList)
})

const activeRule = computed(() =>
  rule(activeGroupconfig.value?.school_id, activeMaxScore.value)
)

const presenceMap = computed(() => {
  if (!selectedGroupconfigId.value) return {}
  return countPresence(
    presenceStore.presences || [],
    presenceListStore.items || [],
    Number(selectedGroupconfigId.value)
  )
})

const relevantSubjects = computed(() => {
  if (!selectedGroupconfigId.value) return []
  const gc = activeGroupconfig.value
  const classId = gc ? Number(gc.class_id ?? gc.class?.id) : null

  const classSubIds = new Set<number>()
  if (classId) {
    for (const cs of classSubjectStore.classSubjects || []) {
      if (Number(cs.class_id) === classId) {
        classSubIds.add(Number(cs.subject_id))
      }
    }
  }

  for (const t of filteredTests.value) {
    if (t.subject_id) classSubIds.add(Number(t.subject_id))
  }

  const list = classSubIds.size
    ? subjects.value.filter((s: any) => classSubIds.has(Number(s.id)))
    : []

  return list.map((s: any) => ({
    id: Number(s.id),
    code: String(s.code ?? '').trim(),
    name: String(s.name ?? `Disciplina #${s.id}`).trim()
  }))
})

const classifyTesttype = (tt: any): TestType => {
  const code = String(tt?.code || '').trim().toUpperCase()
  const name = String(tt?.name || '').trim().toUpperCase()
  const combined = `${code} ${name}`

  if (code === 'REC' || combined.includes('RECUPERA') || combined.includes('RECURSO')) {
    return 'REC'
  }
  if (code === 'MAC' || combined.includes('CONTÍNUA') || combined.includes('CONTINUA')) {
    return 'MAC'
  }
  if (code.startsWith('NPT') || code.startsWith('PT') || combined.includes('TRIMESTRAL')) {
    return 'NPT'
  }
  if (code === 'NPP' || combined.includes('PROFESSOR')) {
    return 'NPP'
  }
  return 'OTHER'
}

const testtypesList = computed(() => {
  if (!selectedGroupconfigId.value) return []
  const typeIds = new Set<number>(
    filteredTests.value.map((t: any) => Number(t.testtype_id)).filter(Boolean)
  )
  return (testtypeStore.testtypes || [])
    .filter((tt: any) => typeIds.has(Number(tt.id)) && classifyTesttype(tt) !== 'REC')
    .map((tt: any) => ({
      id: Number(tt.id),
      code: tt.code || tt.name || `Tipo #${tt.id}`,
      name: tt.name || tt.code || `Tipo #${tt.id}`
    }))
})

const periodsForTabs = computed(() => {
  const ids = (periodstudiesList.value || []).map((p: any) => Number(p.id)).filter(Boolean)
  const fallback = Array.from(
    new Set(testsForGroupAndYear.value.map((t: any) => Number(t.periodstudy_id)).filter(Boolean))
  )
  const finalIds = ids.length ? ids : fallback
  return finalIds.map((id) => {
    const p = (periodstudiesList.value || []).find((x: any) => Number(x.id) === id)
    return { id, name: String(p?.name ?? `Período #${id}`) }
  })
})

export interface PeriodSummary {
  mac: number | null
  npp: number | null
  npt: number | null
  mt: number | null
}

export interface SubjectAngolaSummary {
  mac: number | null
  npp: number | null
  npt: number | null
  mt: number | null
  mfd: number | null
  mfdBase: number | null
  rec: number | null
  mts: Record<number, number | null>
  byPeriod: Record<number, PeriodSummary>
}

export interface StudentGradeEntry {
  student_id: number
  processnum: string | number
  student_name: string
  subjectScores: Record<number, number | null>
  subjectTesttypeAverages: Record<string, number | null>
  subjectAngola: Record<number, SubjectAngolaSummary>
  overallAverage: number | null
  presence: Record<number, Count>
}

const pautaStudents = computed<StudentGradeEntry[]>(() => {
  if (!selectedGroupconfigId.value) return []

  const targetMax = activeRule.value.maxScore
  const activeR = activeRule.value

  const registers = (registerStore.registers || []).filter((reg: any) => {
    if (!reg) return false
    if (
      Number(reg.groupconfig_id ?? reg.groupconfig?.id) !== Number(selectedGroupconfigId.value)
    ) {
      return false
    }
    if (selectedYearId.value && Number(reg.year_id ?? reg.year?.id) !== Number(selectedYearId.value)) {
      return false
    }
    return true
  })

  const studentIds = new Set<number>(
    registers.map((r: any) => Number(r.student_id ?? r.student?.id)).filter(Boolean)
  )

  const testtypeById = new Map<number, any>()
  for (const tt of testtypeStore.testtypes || []) {
    if (tt?.id) testtypeById.set(Number(tt.id), tt)
  }

  const allGroupTestsById = new Map<number, any>()
  const catByTestId = new Map<number, TestType>()
  const testsBySubPeriod = new Map<string, any[]>()
  const recTestsBySub = new Map<number, any[]>()

  for (const t of testsForGroupAndYear.value) {
    const tid = Number(t.id)
    const cat = classifyTesttype(testtypeById.get(Number(t.testtype_id)))
    allGroupTestsById.set(tid, t)
    catByTestId.set(tid, cat)

    if (cat === 'REC') {
      const subId = Number(t.subject_id)
      const recArr = recTestsBySub.get(subId) || []
      recArr.push(t)
      recTestsBySub.set(subId, recArr)
      continue
    }

    const key = `${Number(t.subject_id)}_${Number(t.periodstudy_id || 0)}`
    const arr = testsBySubPeriod.get(key) || []
    arr.push(t)
    testsBySubPeriod.set(key, arr)
  }

  const filteredBySub = new Map<number, any[]>()
  const filteredBySubType = new Map<string, any[]>()

  for (const t of filteredTests.value) {
    if (catByTestId.get(Number(t.id)) === 'REC') continue

    const subId = Number(t.subject_id)
    const subArr = filteredBySub.get(subId) || []
    subArr.push(t)
    filteredBySub.set(subId, subArr)

    const typeKey = `${subId}_${Number(t.testtype_id)}`
    const typeArr = filteredBySubType.get(typeKey) || []
    typeArr.push(t)
    filteredBySubType.set(typeKey, typeArr)
  }

  const scoreByStudentTest = new Map<string, number>()

  for (const tl of testListStore.testLists || []) {
    if (!tl) continue
    const sid = Number(tl.student_id)
    const rawScore = Number(tl.score)
    if (Number.isNaN(rawScore)) continue

    const yearTest = allGroupTestsById.get(Number(tl.test_id))
    if (!yearTest) continue

    studentIds.add(sid)
    scoreByStudentTest.set(
      `${sid}_${Number(yearTest.id)}`,
      normalize(rawScore, getTestMax(yearTest), targetMax)
    )
  }

  const avgTests = (sid: number, list: any[]): number | null => {
    if (!list.length) return null
    return avg(list.map((t) => scoreByStudentTest.get(`${sid}_${Number(t.id)}`) ?? 0))
  }

  const recScore = (sid: number, subId: number): number | null => {
    let found: number | null = null
    for (const t of recTestsBySub.get(subId) || []) {
      const v = scoreByStudentTest.get(`${sid}_${Number(t.id)}`)
      if (v !== undefined) found = v
    }
    return found
  }

  const calcPeriod = (sid: number, subId: number, pid: number) => {
    const list = testsBySubPeriod.get(`${subId}_${pid}`) || []
    if (!list.length) {
      return { macVal: null, nppVal: null, nptVal: null, mtVal: null as number | null }
    }

    const byCat = (c: TestType) => list.filter((t) => catByTestId.get(Number(t.id)) === c)

    const macVal = avgTests(sid, byCat('MAC'))
    const nppVal = avgTests(sid, byCat('NPP'))
    const nptVal = avgTests(sid, byCat('NPT'))

    return {
      macVal,
      nppVal,
      nptVal,
      mtVal: mt(macVal, nppVal, nptVal)
    }
  }

  const mfdPeriodIds = periodsForTabs.value.map((p) => p.id)
  const selectedPid = selectedPeriodstudyId.value ? Number(selectedPeriodstudyId.value) : null

  const rows: StudentGradeEntry[] = (studentStore.students || [])
    .filter((s: any) => studentIds.has(Number(s?.id)))
    .map((st: any) => {
      const sid = Number(st.id)
      const subjectScores: Record<number, number | null> = {}
      const subjectTesttypeAverages: Record<string, number | null> = {}
      const subjectAngola: Record<number, SubjectAngolaSummary> = {}
      const validSubjectAverages: number[] = []

      for (const sub of relevantSubjects.value) {
        const sAvg = avgTests(sid, filteredBySub.get(sub.id) || [])
        subjectScores[sub.id] = sAvg
        if (sAvg !== null) validSubjectAverages.push(sAvg)

        for (const tt of testtypesList.value) {
          subjectTesttypeAverages[`${sub.id}_${tt.id}`] = avgTests(
            sid,
            filteredBySubType.get(`${sub.id}_${tt.id}`) || []
          )
        }

        const mts: Record<number, number | null> = {}
        const byPeriod: Record<number, PeriodSummary> = {}
        for (const pid of mfdPeriodIds) {
          const c = calcPeriod(sid, sub.id, pid)
          mts[pid] = c.mtVal
          byPeriod[pid] = { mac: c.macVal, npp: c.nppVal, npt: c.nptVal, mt: c.mtVal }
        }

        const cur = selectedPid ? byPeriod[selectedPid] : null

        const mfdBase = mfd(
          mfdPeriodIds.map((pid) => mts[pid]),
          mfdPeriodIds.length
        )
        const recVal =
          mfdBase !== null && reprov(mfdBase, activeR) ? recScore(sid, sub.id) : null
        const mfdFinal = applyRec(mfdBase, recVal, activeR)

        subjectAngola[sub.id] = {
          mac: cur ? cur.mac : null,
          npp: cur ? cur.npp : null,
          npt: cur ? cur.npt : null,
          mt: cur ? cur.mt : null,
          mfd: mfdFinal,
          mfdBase,
          rec: recVal,
          mts,
          byPeriod
        }
      }

      const overallAverage = avg(validSubjectAverages)

      return {
        student_id: sid,
        processnum: st.processnum ?? sid,
        student_name: getStudentName(st),
        subjectScores,
        subjectTesttypeAverages,
        subjectAngola,
        overallAverage,
        presence: presenceMap.value[sid] || {}
      }
    })

  rows.sort((a, b) => a.student_name.localeCompare(b.student_name, 'pt-PT'))

  const term = searchQuery.value.trim().toLowerCase()
  if (!term) return rows

  return rows.filter(
    (r) =>
      r.student_name.toLowerCase().includes(term) ||
      String(r.processnum).toLowerCase().includes(term)
  )
})

const isLoadingData = computed(
  () => Boolean(testStore.isLoading || testListStore.isLoading || studentStore.isLoading)
)
</script>

<template>
  <div class="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h1 class="text-2xl lg:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          Pautas
        </h1>
        <p class="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Seleccione a turma configurada para consultar a pauta geral, as médias (MED), a classificação ou o resultado final.
        </p>
      </div>

      <button
        type="button"
        @click="showModal = true"
        title="Ver fórmulas de cálculo"
        aria-label="Ver fórmulas de cálculo"
        class="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400 text-xs sm:text-sm font-semibold shadow-sm transition-all w-fit"
      >
        <span
          class="w-5 h-5 rounded-full bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-xs font-extrabold"
        >
          i
        </span>
        <span>Fórmulas de Cálculo</span>
      </button>
    </div>

    <div
      class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
    >
      <Select
        v-model="selectedGroupconfigId"
        :options="groupconfigOptions"
        optionLabel="label"
        optionValue="id"
        filter
        showClear
        placeholder="Seleccione a turma configurada *"
        @change="onGroupconfigChange"
        class="w-full rounded-xl text-xs sm:text-sm"
      />

      <Select
        v-model="selectedYearId"
        :options="yearOptions"
        optionLabel="label"
        optionValue="id"
        showClear
        :disabled="!selectedGroupconfigId"
        placeholder="Ano lectivo"
        class="w-full rounded-xl text-xs sm:text-sm"
      />

      <Select
        v-model="selectedPeriodstudyId"
        :options="periodstudyOptions"
        optionLabel="label"
        optionValue="id"
        :disabled="!selectedGroupconfigId"
        placeholder="Período / Trimestre"
        class="w-full rounded-xl text-xs sm:text-sm"
      />

      <div class="relative">
        <i
          class="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs"
        ></i>
        <input
          v-model="searchQuery"
          type="text"
          :disabled="!selectedGroupconfigId"
          placeholder="Pesquisar aluno ou processo..."
          class="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-200 disabled:opacity-50 focus:outline-none focus:border-indigo-500"
        />
      </div>
    </div>

    <div
      v-if="!selectedGroupconfigId"
      class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center shadow-xl"
    >
      <i class="fa-solid fa-chalkboard-user text-3xl text-slate-300 dark:text-slate-600 mb-3"></i>
      <p class="text-sm font-semibold text-slate-600 dark:text-slate-300">
        Nenhuma turma configurada selecionada.
      </p>
      <p class="text-xs text-slate-400 mt-1">
        Seleccione uma turma configurada acima para carregar a pauta.
      </p>
    </div>

    <template v-else>
      <div
        class="flex flex-wrap rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1 w-fit gap-1"
      >
        <button
          type="button"
          @click="activeTab = 'general'"
          :class="[
            'px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all',
            activeTab === 'general'
              ? 'bg-indigo-600 text-white shadow'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          ]"
        >
          Pauta Geral
        </button>

        <button
          type="button"
          @click="activeTab = 'testtype'"
          :class="[
            'px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all',
            activeTab === 'testtype'
              ? 'bg-indigo-600 text-white shadow'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          ]"
        >
          Pauta por Média (MED)
        </button>

        <button
          type="button"
          @click="activeTab = 'ranking'"
          :class="[
            'px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all',
            activeTab === 'ranking'
              ? 'bg-indigo-600 text-white shadow'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          ]"
        >
          Classificação
        </button>

        <button
          type="button"
          @click="activeTab = 'final'"
          :class="[
            'px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all',
            activeTab === 'final'
              ? 'bg-indigo-600 text-white shadow'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          ]"
        >
          Resultado Final
        </button>
      </div>

      <TabGeneral
        v-if="activeTab === 'general'"
        :rows="pautaStudents"
        :subjects="relevantSubjects"
        :rule="activeRule"
        :loading="isLoadingData"
      />

      <TabTesttype
        v-else-if="activeTab === 'testtype'"
        :rows="pautaStudents"
        :subjects="relevantSubjects"
        :testtypes="testtypesList"
        :periods="periodsForTabs"
        :selected-period-id="selectedPeriodstudyId"
        :rule="activeRule"
        :loading="isLoadingData"
      />

      <TabRanking
        v-else-if="activeTab === 'ranking'"
        :rows="pautaStudents"
        :subjects="relevantSubjects"
        :periods="periodsForTabs"
        :selected-period-id="selectedPeriodstudyId"
        :rule="activeRule"
        :loading="isLoadingData"
      />

      <TabFinal
        v-else
        :rows="pautaStudents"
        :subjects="relevantSubjects"
        :rule="activeRule"
        :loading="isLoadingData"
      />
    </template>

    <FormulasModal
      :is-open="showModal"
      :rule="activeRule"
      @close="showModal = false"
    />
  </div>
</template>

<style scoped>
  @import '../../mobile.css';
</style>