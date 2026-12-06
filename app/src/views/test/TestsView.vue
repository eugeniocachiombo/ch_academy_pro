<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { useTestStore, type Test, type TestPayload } from '@/stores/test.store'
import { useTestListStore } from '@/stores/test_list.store'
import { useTesttypeStore } from '@/stores/testtype.store'
import { usePeriodstudyStore } from '@/stores/periodstudy.store'
import { useYearStore } from '@/stores/year.store'
import { useClassSubjectStore } from '@/stores/class-subject.store'
import { useStudentStore } from '@/stores/student.store'
import { useRegisterStore } from '@/stores/register.store'
import { useAuthStore } from '@/stores/auth.store'
import { api } from '@/services/api'
import { showNotification } from '@/services/general_service'
import TestsFormView from './TestsFormView.vue'
import TestGradesModal from './TestGradesModal.vue'
import ConfirmDeleteModal from '@/components/shared/ConfirmDeleteModal.vue'

import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Select from 'primevue/select'

type TestFormData = Omit<TestPayload, 'max_value'> & {
  id?: number
  max_value: number | null
}

const testStore = useTestStore()
const testListStore = useTestListStore()
const testtypeStore = useTesttypeStore()
const periodstudyStore = usePeriodstudyStore()
const yearStore = useYearStore()
const classSubjectStore = useClassSubjectStore()
const studentStore = useStudentStore()
const registerStore = useRegisterStore()
const authStore = useAuthStore()

const p = (name: string) => authStore.getPermition(name)

const groupconfigs = ref<any[]>([])
const subjects = ref<any[]>([])
const classSubjectsRaw = ref<any[]>([])

const searchQuery = ref('')
const selectedYearId = ref<number | null>(null)
const selectedPeriodstudyId = ref<number | null>(null)
const selectedGroupconfigId = ref<number | null>(null)
const selectedSubjectId = ref<number | null>(null)
const selectedTesttypeId = ref<number | null>(null)

const isModalOpen = ref(false)
const isEditing = ref(false)
const selectedTest = ref<Test | null>(null)
const formData = ref<TestFormData | null>(null)
const activeModalGroupconfigId = ref<number | null>(null)

const isGradesModalOpen = ref(false)
const testForGrades = ref<any | null>(null)

const isDeleteModalOpen = ref(false)
const testToDeleteId = ref<number | null>(null)
const testToDeleteName = ref('')
const isDeleting = ref(false)

const getActivePeriodstudyId = (): number | null => {
  const list = periodstudyStore.periodstudies || periodstudyStore.periods || []
  const active = list.find((ps: any) => Boolean(ps?.isCurrent)) || list[0] || null
  return active?.id ? Number(active.id) : null
}

const allClassSubjects = computed<any[]>(() => {
  const storeList =
    (classSubjectStore as any).classSubjects ||
    (classSubjectStore as any).class_subjects ||
    (classSubjectStore as any).items ||
    []
  return storeList.length ? storeList : classSubjectsRaw.value
})

const getClassIdForGroupconfig = (gcId: number | null): number | null => {
  if (!gcId) return null
  const gc = groupconfigs.value.find((item: any) => Number(item.id) === Number(gcId))
  if (!gc) return null
  const rawClassId = gc.class_id ?? gc.class?.id ?? gc.classe_id ?? gc.classe?.id
  return rawClassId != null && rawClassId !== '' ? Number(rawClassId) : null
}

const getSubjectsForGroupconfig = (gcId: number | null): any[] => {
  const allSubjects = subjects.value || []
  if (!gcId) return allSubjects

  const gc = groupconfigs.value.find((item: any) => Number(item.id) === Number(gcId))
  const classId = getClassIdForGroupconfig(gcId)
  const allowedIds = new Set<number>()

  if (classId) {
    for (const cs of allClassSubjects.value) {
      const csClassId = Number(cs?.class_id ?? cs?.class?.id)
      if (csClassId === classId) {
        const subId = Number(cs?.subject_id ?? cs?.subject?.id)
        if (!Number.isNaN(subId) && subId > 0) {
          allowedIds.add(subId)
        }
      }
    }
  }

  const nestedLists = [gc?.subjects, gc?.classSubjects, gc?.class?.subjects, gc?.class?.classSubjects]
  for (const list of nestedLists) {
    if (Array.isArray(list)) {
      for (const s of list) {
        const subId = Number(s?.subject_id ?? s?.subject?.id ?? s?.id)
        if (!Number.isNaN(subId) && subId > 0) {
          allowedIds.add(subId)
        }
      }
    }
  }

  return allSubjects.filter((sub: any) => allowedIds.has(Number(sub.id)))
}

onMounted(async () => {
  try {
    const [, , , , , , , , gcRes, subRes, csRes] = await Promise.allSettled([
      testStore.list?.(),
      testListStore.list?.(),
      testtypeStore.list?.(),
      periodstudyStore.list?.(),
      yearStore.list?.(),
      classSubjectStore.list?.(),
      studentStore.list?.(),
      registerStore.list?.(),
      api.get<any[]>('/groupconfigs'),
      api.get<any[]>('/subjects'),
      api.get<any[]>('/class-subjects')
    ])

    if (gcRes.status === 'fulfilled' && Array.isArray(gcRes.value)) {
      groupconfigs.value = gcRes.value
    }
    if (subRes.status === 'fulfilled' && Array.isArray(subRes.value)) {
      subjects.value = subRes.value
    }
    if (csRes.status === 'fulfilled' && Array.isArray(csRes.value)) {
      classSubjectsRaw.value = csRes.value
    }

    const activeYear = (yearStore.years || []).find((y: any) => Boolean(y?.isCurrent))
    if (activeYear?.id) {
      selectedYearId.value = Number(activeYear.id)
    }

    const activePeriodstudyId = getActivePeriodstudyId()
    if (activePeriodstudyId) {
      selectedPeriodstudyId.value = activePeriodstudyId
    }
  } catch {}
})

const validTests = computed(() => testStore.tests.filter((t: any) => t != null))

const totalCount = computed(() => validTests.value.length)
const totalGradesCount = computed(() => (testListStore.testLists || []).filter((tl: any) => tl != null).length)

const getGroupconfigLabel = (test: any): string => {
  if (test?.groupconfig) {
    const parts = [
      test.groupconfig.group?.name,
      test.groupconfig.class?.name,
      test.groupconfig.course?.name
    ].filter(Boolean)
    if (parts.length) return parts.join(' • ')
    if (test.groupconfig.name) return test.groupconfig.name
  }
  const found = groupconfigs.value.find((gc: any) => Number(gc.id) === Number(test?.groupconfig_id))
  if (found) {
    const parts = [found.group?.name, found.class?.name, found.course?.name].filter(Boolean)
    return parts.length ? parts.join(' • ') : found.name || `Turma #${found.id}`
  }
  return `Turma #${test?.groupconfig_id ?? '-'}`
}

const getSubjectLabel = (test: any): string => {
  if (test?.subject?.name) return test.subject.name
  const found = subjects.value.find((s: any) => Number(s.id) === Number(test?.subject_id))
  return found?.name || `Disciplina #${test?.subject_id ?? '-'}`
}

const getTesttypeLabel = (test: any): string => {
  if (test?.testtype?.name) {
    return test.testtype.code ? `${test.testtype.code} - ${test.testtype.name}` : test.testtype.name
  }
  const found = (testtypeStore.testtypes || []).find((tt: any) => Number(tt.id) === Number(test?.testtype_id))
  if (!found) return '-'
  return found.code ? `${found.code} - ${found.name}` : found.name
}

const getPeriodstudyLabel = (test: any): string => {
  if (test?.periodstudy?.name) return test.periodstudy.name
  const list = periodstudyStore.periodstudies || periodstudyStore.periods || []
  const found = list.find((ps: any) => Number(ps.id) === Number(test?.periodstudy_id))
  return found?.name || '-'
}

const getGradesCountForTest = (testId: number): number => {
  return (testListStore.testLists || []).filter((tl: any) => Number(tl?.test_id) === Number(testId)).length
}

const yearFilterOptions = computed(() =>
  (yearStore.years || []).map((y: any) => ({
    id: Number(y.id),
    label: y.isCurrent ? `${y.name} (Actual)` : y.name
  }))
)

const periodstudyFilterOptions = computed(() =>
  (periodstudyStore.periodstudies || periodstudyStore.periods || []).map((ps: any) => ({
    id: Number(ps.id),
    label: ps.isCurrent ? `${ps.name} (Actual)` : ps.name
  }))
)

const groupconfigFilterOptions = computed(() =>
  groupconfigs.value.map((gc: any) => ({
    id: Number(gc.id),
    label: getGroupconfigLabel({ groupconfig_id: gc.id, groupconfig: gc })
  }))
)

const availableSubjectsForFilter = computed(() =>
  getSubjectsForGroupconfig(selectedGroupconfigId.value)
)

const subjectFilterOptions = computed(() =>
  availableSubjectsForFilter.value.map((sub: any) => ({
    id: Number(sub.id),
    label: sub.name || `Disciplina #${sub.id}`
  }))
)

const modalSubjects = computed(() => {
  const gcId = activeModalGroupconfigId.value || null
  if (!gcId) return []
  return getSubjectsForGroupconfig(gcId)
})

watch(selectedGroupconfigId, (newGcId) => {
  if (!selectedSubjectId.value) return
  const allowedIds = new Set(getSubjectsForGroupconfig(newGcId).map((s: any) => Number(s.id)))
  if (!allowedIds.has(Number(selectedSubjectId.value))) {
    selectedSubjectId.value = null
  }
})

const testtypeFilterOptions = computed(() =>
  (testtypeStore.testtypes || []).map((tt: any) => ({
    id: Number(tt.id),
    label: tt.code ? `${tt.code} - ${tt.name}` : tt.name
  }))
)

const hasActiveFilters = computed(
  () =>
    !!searchQuery.value.trim() ||
    selectedYearId.value !== null ||
    selectedPeriodstudyId.value !== null ||
    selectedGroupconfigId.value !== null ||
    selectedSubjectId.value !== null ||
    selectedTesttypeId.value !== null
)

const filteredTests = computed(() => {
  const term = searchQuery.value.trim().toLowerCase()
  return validTests.value.filter((item: any) => {
    if (selectedYearId.value && Number(item.year_id) !== Number(selectedYearId.value)) return false
    if (selectedPeriodstudyId.value && Number(item.periodstudy_id) !== Number(selectedPeriodstudyId.value)) return false
    if (selectedGroupconfigId.value && Number(item.groupconfig_id) !== Number(selectedGroupconfigId.value)) return false
    if (selectedSubjectId.value && Number(item.subject_id) !== Number(selectedSubjectId.value)) return false
    if (selectedTesttypeId.value && Number(item.testtype_id) !== Number(selectedTesttypeId.value)) return false
    if (!term) return true
    return (
      item.name?.toLowerCase().includes(term) ||
      getGroupconfigLabel(item).toLowerCase().includes(term) ||
      getSubjectLabel(item).toLowerCase().includes(term) ||
      getTesttypeLabel(item).toLowerCase().includes(term)
    )
  })
})

const clearFilters = () => {
  searchQuery.value = ''
  selectedYearId.value = null
  selectedPeriodstudyId.value = null
  selectedGroupconfigId.value = null
  selectedSubjectId.value = null
  selectedTesttypeId.value = null
}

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

const openCreateModal = () => {
  if (!p('tests.create')) return
  isEditing.value = false
  selectedTest.value = null
  const periodstudyId = selectedPeriodstudyId.value ?? getActivePeriodstudyId() ?? 0
  const gcId = selectedGroupconfigId.value ?? 0
  const allowedSubIds = new Set(getSubjectsForGroupconfig(gcId || null).map((s: any) => Number(s.id)))
  const subId =
    selectedSubjectId.value && allowedSubIds.has(Number(selectedSubjectId.value))
      ? Number(selectedSubjectId.value)
      : 0

  activeModalGroupconfigId.value = gcId || null
  formData.value = {
    name: '',
    date: new Date().toISOString().split('T')[0],
    max_value: null,
    groupconfig_id: gcId,
    subject_id: subId,
    testtype_id: selectedTesttypeId.value ?? 0,
    periodstudy_id: periodstudyId,
    year_id: selectedYearId.value ?? 0,
    school_id: authStore.currentUser?.school_id ? Number(authStore.currentUser.school_id) : null
  }
  isModalOpen.value = true
}

const openEditModal = (test: Test) => {
  if (!p('tests.update')) return
  isEditing.value = true
  selectedTest.value = test
  activeModalGroupconfigId.value = Number(test.groupconfig_id) || null
  formData.value = {
    id: test.id,
    name: test.name,
    date: test.date || '',
    max_value: test.max_value != null && String(test.max_value) !== '' ? Number(test.max_value) : null,
    groupconfig_id: test.groupconfig_id,
    subject_id: test.subject_id,
    testtype_id: test.testtype_id,
    periodstudy_id: test.periodstudy_id,
    year_id: test.year_id,
    school_id: test.school_id
  }
  isModalOpen.value = true
}

const handleModalGroupconfigChange = (gcId: number) => {
  activeModalGroupconfigId.value = Number(gcId) || null
}

const closeModal = () => {
  isModalOpen.value = false
  selectedTest.value = null
  formData.value = null
  activeModalGroupconfigId.value = null
  testStore.clearError()
}

const handleSaved = async () => {
  const wasEditing = isEditing.value
  await testStore.list()
  closeModal()
  showNotification(
    wasEditing ? 'Prova actualizada com sucesso.' : 'Prova criada com sucesso.',
    'success'
  )
}

const openGradesModal = (test: any) => {
  testForGrades.value = test
  isGradesModalOpen.value = true
}

const closeGradesModal = () => {
  isGradesModalOpen.value = false
  testForGrades.value = null
}

const handleGradesSaved = async () => {
  await Promise.all([testStore.list(), testListStore.list()])
  closeGradesModal()
  showNotification('Notas guardadas com sucesso.', 'success')
}

const confirmDeleteTest = (test: Test) => {
  if (!p('tests.delete')) return
  testToDeleteId.value = test.id
  testToDeleteName.value = test.name
  isDeleteModalOpen.value = true
}

const closeDeleteModal = () => {
  if (isDeleting.value) return
  isDeleteModalOpen.value = false
  testToDeleteId.value = null
  testToDeleteName.value = ''
}

const handleDelete = async () => {
  if (!testToDeleteId.value) return
  isDeleting.value = true

  try {
    await testStore.remove(testToDeleteId.value)
    await Promise.all([testStore.list(), testListStore.list()])

    isDeleteModalOpen.value = false
    testToDeleteId.value = null
    testToDeleteName.value = ''

    showNotification('Prova eliminada com sucesso.', 'success')
  } catch (err: any) {
    const errorMsg = testStore.error || err.message || 'Erro ao eliminar prova.'
    showNotification(errorMsg, 'error')
  } finally {
    isDeleting.value = false
  }
}
</script>

<template>
  <div class="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h1 class="text-2xl lg:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          Provas e Avaliações
        </h1>
        <p class="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Crie provas por turma configurada e lance as notas dos alunos na lista da prova.
        </p>
      </div>
      <button
        v-if="p('tests.create')"
        @click="openCreateModal"
        class="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold shadow-xl shadow-indigo-600/25 transition-all active:scale-95"
      >
        <i class="fa-solid fa-plus-circle text-sm"></i>
        <span>Nova Prova</span>
      </button>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div class="p-5 rounded-2xl border bg-indigo-600/10 border-indigo-500/30 shadow-lg">
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total de Provas</span>
          <div class="w-9 h-9 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center">
            <i class="fa-solid fa-file-pen text-sm"></i>
          </div>
        </div>
        <div class="text-2xl font-bold text-slate-900 dark:text-white mt-3">{{ totalCount }}</div>
      </div>

      <div class="p-5 rounded-2xl border bg-emerald-600/10 border-emerald-500/30 shadow-lg">
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Provas Filtradas</span>
          <div class="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
            <i class="fa-solid fa-filter text-sm"></i>
          </div>
        </div>
        <div class="text-2xl font-bold text-slate-900 dark:text-white mt-3">{{ filteredTests.length }}</div>
      </div>

      <div class="p-5 rounded-2xl border bg-amber-600/10 border-amber-500/30 shadow-lg">
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Notas Lançadas</span>
          <div class="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
            <i class="fa-solid fa-list-check text-sm"></i>
          </div>
        </div>
        <div class="text-2xl font-bold text-slate-900 dark:text-white mt-3">{{ totalGradesCount }}</div>
      </div>
    </div>

    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="relative w-full sm:max-w-md">
          <i class="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Pesquisar por prova, turma, disciplina ou tipo..."
            class="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-4 py-2.5 text-sm text-slate-900 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <button
          v-if="hasActiveFilters"
          type="button"
          @click="clearFilters"
          class="self-start sm:self-auto px-3.5 py-2 rounded-xl text-xs font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/40 hover:bg-indigo-100/80 dark:hover:bg-indigo-900/40 transition-colors flex items-center gap-1.5"
        >
          <i class="fa-solid fa-rotate-left text-[11px]"></i>
          Limpar filtros
        </button>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 pt-1">
        <div class="space-y-1.5">
          <label class="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Ano Lectivo
          </label>
          <Select
            v-model="selectedYearId"
            :options="yearFilterOptions"
            optionLabel="label"
            optionValue="id"
            showClear
            placeholder="Todos os anos"
            class="w-full rounded-xl text-sm"
          />
        </div>

        <div class="space-y-1.5">
          <label class="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Trimestre
          </label>
          <Select
            v-model="selectedPeriodstudyId"
            :options="periodstudyFilterOptions"
            optionLabel="label"
            optionValue="id"
            showClear
            placeholder="Todos os trimestres"
            class="w-full rounded-xl text-sm"
          />
        </div>

        <div class="space-y-1.5">
          <label class="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Turma Configurada
          </label>
          <Select
            v-model="selectedGroupconfigId"
            :options="groupconfigFilterOptions"
            optionLabel="label"
            optionValue="id"
            filter
            showClear
            placeholder="Todas as turmas"
            class="w-full rounded-xl text-sm"
          />
        </div>

        <div class="space-y-1.5">
          <label class="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Disciplina
          </label>
          <Select
            v-model="selectedSubjectId"
            :options="subjectFilterOptions"
            optionLabel="label"
            optionValue="id"
            filter
            showClear
            :disabled="Boolean(selectedGroupconfigId && !subjectFilterOptions.length)"
            :placeholder="selectedGroupconfigId && !subjectFilterOptions.length ? 'Sem disciplinas na turma' : 'Todas as disciplinas'"
            class="w-full rounded-xl text-sm"
          />
        </div>

        <div class="space-y-1.5">
          <label class="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Tipo de Prova
          </label>
          <Select
            v-model="selectedTesttypeId"
            :options="testtypeFilterOptions"
            optionLabel="label"
            optionValue="id"
            filter
            showClear
            placeholder="Todos os tipos"
            class="w-full rounded-xl text-sm"
          />
        </div>
      </div>
    </div>

    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl overflow-hidden">
      <DataTable
        class="custom-datatable"
        :value="filteredTests"
        :loading="testStore.isLoading"
        dataKey="id"
        paginator
        :rows="10"
        :rowsPerPageOptions="[10, 20, 50]"
        rowHover
        tableStyle="min-width: 55rem"
      >
        <template #empty>
          <div class="py-12 text-center text-slate-400 dark:text-slate-500">
            <i class="fa-solid fa-folder-open text-2xl mb-2 opacity-40"></i>
            <p class="text-xs">Nenhuma prova encontrada.</p>
          </div>
        </template>

        <Column field="id" header="ID" sortable style="width: 8%">
          <template #body="slotProps">
            <span class="font-mono text-xs text-slate-500">#{{ slotProps.data.id }}</span>
          </template>
        </Column>

        <Column field="name" header="Prova" sortable style="width: 24%">
          <template #body="slotProps">
            <div class="flex flex-col">
              <span class="font-semibold text-slate-900 dark:text-white text-sm">{{ slotProps.data.name }}</span>
              <span class="text-[11px] text-slate-400">{{ getPeriodstudyLabel(slotProps.data) }} • {{ formatDate(slotProps.data.date) }}</span>
            </div>
          </template>
        </Column>

        <Column header="Turma Configurada" style="width: 22%">
          <template #body="slotProps">
            <span class="text-xs font-medium text-slate-700 dark:text-slate-200">{{ getGroupconfigLabel(slotProps.data) }}</span>
          </template>
        </Column>

        <Column header="Disciplina / Tipo" style="width: 20%">
          <template #body="slotProps">
            <div class="flex flex-col">
              <span class="text-xs font-semibold text-slate-800 dark:text-slate-200">{{ getSubjectLabel(slotProps.data) }}</span>
              <span class="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium">{{ getTesttypeLabel(slotProps.data) }}</span>
            </div>
          </template>
        </Column>

        <Column field="max_value" header="Cotação / Notas" sortable style="width: 12%">
          <template #body="slotProps">
            <div class="flex flex-col">
              <span class="font-mono text-xs font-bold text-slate-800 dark:text-slate-200">Máx: {{ slotProps.data.max_value ?? '-' }}</span>
              <span class="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                {{ getGradesCountForTest(slotProps.data.id) }} nota(s)
              </span>
            </div>
          </template>
        </Column>

        <Column header="Acções" style="width: 14%">
          <template #body="slotProps">
            <div class="flex items-center gap-1.5">
              <button
                type="button"
                @click="openGradesModal(slotProps.data)"
                title="Lançar / Ver Notas"
                aria-label="Lançar / Ver Notas"
                class="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 flex items-center justify-center transition-colors hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
              >
                <i class="fa-solid fa-list-check text-xs"></i>
              </button>

              <button
                v-if="p('tests.update')"
                type="button"
                @click="openEditModal(slotProps.data)"
                title="Editar prova"
                aria-label="Editar prova"
                class="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 flex items-center justify-center transition-colors hover:bg-indigo-100 dark:hover:bg-indigo-900/50"
              >
                <i class="fa-solid fa-pen-to-square text-xs"></i>
              </button>

              <button
                v-if="p('tests.delete')"
                type="button"
                @click="confirmDeleteTest(slotProps.data)"
                title="Eliminar prova"
                aria-label="Eliminar prova"
                class="w-8 h-8 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-600 flex items-center justify-center transition-colors hover:bg-red-100 dark:hover:bg-red-900/50"
              >
                <i class="fa-solid fa-trash text-xs"></i>
              </button>
            </div>
          </template>
        </Column>
      </DataTable>
    </div>

    <TestsFormView
      :is-open="isModalOpen"
      :is-editing="isEditing"
      :is-loading="testStore.isLoading"
      :initial-data="formData"
      :groupconfigs="groupconfigs"
      :subjects="modalSubjects"
      @groupconfig-change="handleModalGroupconfigChange"
      @close="closeModal"
      @saved="handleSaved"
    />

    <TestGradesModal
      :is-open="isGradesModalOpen"
      :test="testForGrades"
      @close="closeGradesModal"
      @saved="handleGradesSaved"
    />

    <ConfirmDeleteModal
      :is-open="isDeleteModalOpen"
      title="Eliminar Prova"
      :message="`Tem a certeza de que deseja eliminar permanentemente a prova <span class='font-semibold text-slate-800 dark:text-slate-200'>&quot;${testToDeleteName}&quot;</span>? Esta acção não pode ser desfeita.`"
      :is-deleting="isDeleting"
      @close="closeDeleteModal"
      @confirm="handleDelete"
    />
  </div>
</template>

<style scoped>
  @import '../../mobile.css';
</style>