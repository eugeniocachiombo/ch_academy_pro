<script setup lang="ts">
import { ref, watch, computed, onMounted } from 'vue'
import { useTestStore, type TestPayload } from '@/stores/test.store'
import { useTesttypeStore } from '@/stores/testtype.store'
import { usePeriodstudyStore } from '@/stores/periodstudy.store'
import { useYearStore } from '@/stores/year.store'
import { useClassSubjectStore } from '@/stores/class-subject.store'
import { useAuthStore } from '@/stores/auth.store'
import { showNotification } from '@/services/general_service'
import Select from 'primevue/select'

type TestFormState = Omit<TestPayload, 'max_value'> & {
  id?: number
  max_value: number | string | null
}

const props = defineProps<{
  isOpen: boolean
  isEditing: boolean
  isLoading: boolean
  initialData?: (TestPayload & { id?: number }) | null
  groupconfigs?: any[]
  subjects?: any[]
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'saved'): void
  (e: 'groupconfig-change', id: number): void
}>()

const testStore = useTestStore()
const testtypeStore = useTesttypeStore()
const periodstudyStore = usePeriodstudyStore()
const yearStore = useYearStore()
const classSubjectStore = useClassSubjectStore()
const authStore = useAuthStore()

const defaultSchoolId = computed<number | null>(() => {
  const sId = authStore.currentUser?.school_id
  return sId ? Number(sId) : null
})

const activeYear = computed<any | null>(() => {
  const years = yearStore.years || []
  return years.find((y: any) => Boolean(y?.isCurrent)) || years[0] || null
})

const activeYearId = computed<number | null>(() => {
  return activeYear.value?.id ? Number(activeYear.value.id) : null
})

const periodstudiesList = computed<any[]>(() => {
  return periodstudyStore.periodstudies || periodstudyStore.periods || []
})

const activePeriodstudy = computed<any | null>(() => {
  const list = periodstudiesList.value
  return list.find((ps: any) => Boolean(ps?.isCurrent)) || list[0] || null
})

const currentPeriodstudyId = computed<number | null>(() => {
  return activePeriodstudy.value?.id ? Number(activePeriodstudy.value.id) : null
})

const emptyForm = (): TestFormState => ({
  name: '',
  date: new Date().toISOString().split('T')[0],
  max_value: null,
  groupconfig_id: 0,
  subject_id: 0,
  testtype_id: 0,
  periodstudy_id: currentPeriodstudyId.value ?? 0,
  year_id: activeYearId.value ?? 0,
  school_id: defaultSchoolId.value,
  created_by: authStore.currentUser?.id ? Number(authStore.currentUser.id) : null
})

const form = ref<TestFormState>(emptyForm())
const fieldErrors = ref<Record<string, string[]>>({})
const generalMessage = ref('')
const internalLoading = ref(false)
const isHydrating = ref(false)

const syncCurrentAcademicDefaults = () => {
  if (props.isEditing || isHydrating.value) return
  if (!form.value.periodstudy_id && currentPeriodstudyId.value) {
    form.value.periodstudy_id = currentPeriodstudyId.value
  }
  if (!form.value.year_id && activeYearId.value) {
    form.value.year_id = activeYearId.value
  }
}

onMounted(async () => {
  try {
    await Promise.allSettled([
      testtypeStore.list?.(),
      periodstudyStore.list?.(),
      yearStore.list?.(),
      classSubjectStore.list?.()
    ])
    syncCurrentAcademicDefaults()
  } catch {}
})

watch(
  () => props.isOpen,
  async (open) => {
    if (open) {
      syncCurrentAcademicDefaults()
      if (!classSubjectStore.classSubjects.length) {
        try {
          await classSubjectStore.list()
        } catch {}
      }
    }
  }
)

watch([currentPeriodstudyId, activeYearId], () => {
  syncCurrentAcademicDefaults()
})

const groupconfigOptions = computed(() => {
  return (props.groupconfigs || []).map((gc: any) => {
    const labelParts = [
      gc.group?.name,
      gc.class?.name,
      gc.course?.name,
      gc.period?.name
    ].filter(Boolean)
    return {
      id: Number(gc.id),
      label: labelParts.length ? labelParts.join(' • ') : gc.name || `Turma #${gc.id}`
    }
  })
})

const selectedGroupconfig = computed(() => {
  const gcId = Number(form.value.groupconfig_id)
  if (!gcId) return null
  return (props.groupconfigs || []).find((gc: any) => Number(gc.id) === gcId) || null
})

const selectedClassId = computed<number | null>(() => {
  const gc = selectedGroupconfig.value
  if (!gc) return null
  const rawClassId = gc.class_id ?? gc.class?.id
  return rawClassId != null && rawClassId !== '' ? Number(rawClassId) : null
})

const subjectOptions = computed(() => {
  const allSubjects = props.subjects || []
  const classId = selectedClassId.value

  if (!form.value.groupconfig_id || !classId) {
    return []
  }

  const allowedSubjectIds = new Set<number>(
    (classSubjectStore.classSubjects || [])
      .filter((cs) => Number(cs.class_id) === classId)
      .map((cs) => Number(cs.subject_id))
      .filter((id) => !Number.isNaN(id) && id > 0)
  )

  return allSubjects
    .filter((sub: any) => allowedSubjectIds.has(Number(sub.id)))
    .map((sub: any) => ({
      id: Number(sub.id),
      label: sub.name || `Disciplina #${sub.id}`
    }))
})

const testtypeOptions = computed(() => {
  return (testtypeStore.testtypes || []).map((tt: any) => ({
    id: Number(tt.id),
    label: tt.code ? `${tt.code} - ${tt.name}` : tt.name
  }))
})

const periodstudyOptions = computed(() => {
  return periodstudiesList.value.map((ps: any) => ({
    id: Number(ps.id),
    label: ps.isCurrent ? `${ps.name} (Actual)` : ps.name
  }))
})

const yearOptions = computed(() => {
  return (yearStore.years || []).map((yr: any) => ({
    id: Number(yr.id),
    label: yr.isCurrent ? `${yr.name} (Actual)` : yr.name
  }))
})

const buildGeneratedTestName = (): string => {
  const tt = (testtypeStore.testtypes || []).find(
    (item: any) => Number(item.id) === Number(form.value.testtype_id)
  )
  const sub = (props.subjects || []).find(
    (item: any) => Number(item.id) === Number(form.value.subject_id)
  )
  const yr = (yearStore.years || []).find(
    (item: any) => Number(item.id) === Number(form.value.year_id)
  )

  const code = (tt?.code || tt?.name || '').trim()
  const subjectName = (sub?.name || '').trim()
  const yearName = (yr?.name || '').trim()

  if (!code && !subjectName) return ''

  const left = code && subjectName ? `${code} / ${subjectName}` : code || subjectName
  return yearName ? `${left} - ${yearName}` : left
}

const computedTestDescription = computed(() => {
  return buildGeneratedTestName() || form.value.name.trim() || ''
})

watch(
  () => form.value.groupconfig_id,
  (newGcId, oldGcId) => {
    if (newGcId === oldGcId) return

    emit('groupconfig-change', Number(newGcId) || 0)

    if (isHydrating.value) return
    const validIds = new Set(subjectOptions.value.map((opt) => Number(opt.id)))
    if (!validIds.has(Number(form.value.subject_id))) {
      form.value.subject_id = 0
    }
  }
)

watch(
  [() => form.value.testtype_id, () => form.value.subject_id, () => form.value.year_id, computedTestDescription],
  () => {
    if (isHydrating.value) return
    form.value.name = computedTestDescription.value
    if (form.value.name) {
      clearFieldError('name')
    }
  },
  { immediate: true }
)

const getFieldError = (field: string) => fieldErrors.value[field]?.[0] ?? ''
const hasError = (field: string) => !!getFieldError(field)

const clearFieldError = (field: string) => {
  if (fieldErrors.value[field]) {
    const { [field]: _removed, ...rest } = fieldErrors.value
    fieldErrors.value = rest
  }
}

watch(
  () => [props.isOpen, props.initialData, currentPeriodstudyId.value, activeYearId.value],
  ([_isOpen, newData]) => {
    isHydrating.value = true
    const data = newData as (TestPayload & { id?: number }) | null | undefined
    if (data) {
      const normalizedMax =
        data.max_value !== undefined && data.max_value !== null && String(data.max_value).trim() !== ''
          ? Number(data.max_value)
          : null

      const resolvedPeriodstudyId =
        Number(data.periodstudy_id) > 0
          ? Number(data.periodstudy_id)
          : (currentPeriodstudyId.value ?? 0)

      const resolvedYearId =
        Number(data.year_id) > 0
          ? Number(data.year_id)
          : (activeYearId.value ?? 0)

      form.value = {
        ...emptyForm(),
        ...data,
        name: data.name ?? '',
        date: data.date ? String(data.date).split('T')[0] : new Date().toISOString().split('T')[0],
        max_value: normalizedMax,
        groupconfig_id: Number(data.groupconfig_id ?? 0),
        subject_id: Number(data.subject_id ?? 0),
        testtype_id: Number(data.testtype_id ?? 0),
        periodstudy_id: resolvedPeriodstudyId,
        year_id: resolvedYearId,
        school_id: data.school_id ?? defaultSchoolId.value
      }
    } else {
      form.value = emptyForm()
    }
    fieldErrors.value = {}
    generalMessage.value = ''
    isHydrating.value = false
    form.value.name = computedTestDescription.value
  },
  { immediate: true, deep: true }
)

const handleSubmit = async () => {
  if (internalLoading.value) return
  fieldErrors.value = {}
  generalMessage.value = ''

  const rawMax = form.value.max_value
  const parsedMax = rawMax != null && String(rawMax).trim() !== '' ? Number(rawMax) : NaN

  if (Number.isNaN(parsedMax) || parsedMax <= 0) {
    fieldErrors.value = {
      ...fieldErrors.value,
      max_value: ['Informe a cotação máxima da prova.']
    }
    return
  }

  internalLoading.value = true

  try {
    const finalName = buildGeneratedTestName() || form.value.name.trim()

    const payload: TestPayload = {
      name: finalName,
      date: form.value.date ? new Date(form.value.date).toISOString() : null,
      max_value: parsedMax,
      groupconfig_id: Number(form.value.groupconfig_id),
      subject_id: Number(form.value.subject_id),
      testtype_id: Number(form.value.testtype_id),
      periodstudy_id: Number(form.value.periodstudy_id || currentPeriodstudyId.value || 0),
      year_id: Number(form.value.year_id || activeYearId.value || 0),
      school_id: form.value.school_id ?? defaultSchoolId.value,
      created_by: form.value.created_by ?? (authStore.currentUser?.id ? Number(authStore.currentUser.id) : null)
    }

    if (props.isEditing && form.value.id) {
      await testStore.update(form.value.id, payload)
    } else {
      await testStore.create(payload)
    }
    emit('saved')
  } catch (err: any) {
    fieldErrors.value = err?.fieldErrors || err?.errors || {}
    generalMessage.value = err?.message || 'Ocorreu um erro ao guardar a prova.'
    showNotification(generalMessage.value, 'error')
  } finally {
    internalLoading.value = false
  }
}
</script>

<template>
  <div
    v-if="isOpen"
    class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in"
    role="dialog"
    aria-modal="true"
  >
    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
      <div class="flex items-center justify-between px-6 py-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 shrink-0">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-indigo-600/10 border border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
            <i class="fa-solid fa-file-pen"></i>
          </div>
          <div>
            <h3 class="font-bold text-slate-900 dark:text-white text-base">
              {{ isEditing ? 'Editar Prova' : 'Nova Prova' }}
            </h3>
            <p class="text-xs text-slate-500 dark:text-slate-400">
              Defina a turma configurada, disciplina, tipo e avaliação.
            </p>
          </div>
        </div>
        <button
          type="button"
          @click="$emit('close')"
          class="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/50 text-slate-500 flex items-center justify-center transition-colors"
        >
          <i class="fa-solid fa-xmark text-sm"></i>
        </button>
      </div>

      <form @submit.prevent="handleSubmit" class="p-6 space-y-4 overflow-y-auto flex-1">
        <div class="pb-3 border-b border-slate-200/80 dark:border-slate-800/80">
          <span class="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
            Descrição da Prova
          </span>
          <span
            v-if="computedTestDescription"
            class="block text-sm font-bold text-indigo-700 dark:text-indigo-300 select-none"
          >
            {{ computedTestDescription }}
          </span>
          <span
            v-else
            class="block text-sm text-slate-400 dark:text-slate-500 select-none"
          >
            Aguardando tipo de prova, disciplina e ano lectivo...
          </span>
          <span v-if="hasError('name')" class="text-[11px] text-red-600 dark:text-red-400 mt-1 block font-medium">{{ getFieldError('name') }}</span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Turma Configurada <span class="text-red-500">*</span>
            </label>
            <Select
              v-model="form.groupconfig_id"
              :options="groupconfigOptions"
              optionLabel="label"
              optionValue="id"
              filter
              placeholder="Selecione a turma..."
              @change="clearFieldError('groupconfig_id')"
              :class="['w-full rounded-xl text-sm', hasError('groupconfig_id') ? 'p-invalid' : '']"
            />
            <span v-if="hasError('groupconfig_id')" class="text-[11px] text-red-600 dark:text-red-400 mt-1 block font-medium">{{ getFieldError('groupconfig_id') }}</span>
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Disciplina <span class="text-red-500">*</span>
            </label>
            <Select
              v-model="form.subject_id"
              :options="subjectOptions"
              optionLabel="label"
              optionValue="id"
              filter
              :disabled="!form.groupconfig_id"
              :placeholder="form.groupconfig_id ? 'Selecione a disciplina...' : 'Selecione primeiro a turma...'"
              @change="clearFieldError('subject_id')"
              :class="['w-full rounded-xl text-sm', hasError('subject_id') ? 'p-invalid' : '']"
            />
            <span v-if="hasError('subject_id')" class="text-[11px] text-red-600 dark:text-red-400 mt-1 block font-medium">{{ getFieldError('subject_id') }}</span>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Tipo de Prova <span class="text-red-500">*</span>
            </label>
            <Select
              v-model="form.testtype_id"
              :options="testtypeOptions"
              optionLabel="label"
              optionValue="id"
              filter
              placeholder="Tipo..."
              @change="clearFieldError('testtype_id')"
              :class="['w-full rounded-xl text-sm', hasError('testtype_id') ? 'p-invalid' : '']"
            />
            <span v-if="hasError('testtype_id')" class="text-[11px] text-red-600 dark:text-red-400 mt-1 block font-medium">{{ getFieldError('testtype_id') }}</span>
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Período / Trimestre <span class="text-red-500">*</span>
            </label>
            <Select
              v-model="form.periodstudy_id"
              :options="periodstudyOptions"
              optionLabel="label"
              optionValue="id"
              filter
              placeholder="Trimestre..."
              @change="clearFieldError('periodstudy_id')"
              :class="['w-full rounded-xl text-sm', hasError('periodstudy_id') ? 'p-invalid' : '']"
            />
            <span v-if="hasError('periodstudy_id')" class="text-[11px] text-red-600 dark:text-red-400 mt-1 block font-medium">{{ getFieldError('periodstudy_id') }}</span>
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Ano Lectivo <span class="text-red-500">*</span>
            </label>
            <Select
              v-model="form.year_id"
              :options="yearOptions"
              optionLabel="label"
              optionValue="id"
              filter
              placeholder="Ano..."
              @change="clearFieldError('year_id')"
              :class="['w-full rounded-xl text-sm', hasError('year_id') ? 'p-invalid' : '']"
            />
            <span v-if="hasError('year_id')" class="text-[11px] text-red-600 dark:text-red-400 mt-1 block font-medium">{{ getFieldError('year_id') }}</span>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Cotação Máxima <span class="text-red-500">*</span>
            </label>
            <input
              v-model="form.max_value"
              @input="clearFieldError('max_value')"
              type="number"
              step="0.01"
              min="0.01"
              max="20"
              placeholder="Ex: 20"
              :class="[
                'w-full bg-slate-50 dark:bg-slate-950 border rounded-xl px-3 py-2.5 text-sm text-slate-900 dark:text-slate-200 focus:outline-none transition-all',
                hasError('max_value') ? 'border-red-500' : 'border-slate-200 dark:border-slate-800 focus:border-indigo-500'
              ]"
            />
            <span v-if="hasError('max_value')" class="text-[11px] text-red-600 dark:text-red-400 mt-1 block font-medium">{{ getFieldError('max_value') }}</span>
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Data da Prova</label>
            <input
              v-model="form.date"
              @input="clearFieldError('date')"
              type="date"
              :class="[
                'w-full bg-slate-50 dark:bg-slate-950 border rounded-xl px-3 py-2.5 text-sm text-slate-900 dark:text-slate-200 focus:outline-none transition-all',
                hasError('date') ? 'border-red-500' : 'border-slate-200 dark:border-slate-800 focus:border-indigo-500'
              ]"
            />
            <span v-if="hasError('date')" class="text-[11px] text-red-600 dark:text-red-400 mt-1 block font-medium">{{ getFieldError('date') }}</span>
          </div>
        </div>

        <div class="flex items-center justify-end gap-3 pt-5 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            @click="$emit('close')"
            :disabled="internalLoading"
            class="px-5 py-2.5 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/40 hover:bg-slate-200 transition-colors disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            :disabled="internalLoading"
            class="px-6 py-2.5 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg transition-all disabled:opacity-50 flex items-center gap-2"
          >
            <i v-if="internalLoading" class="fa-solid fa-spinner animate-spin"></i>
            <span>{{ internalLoading ? 'A guardar...' : 'Guardar' }}</span>
          </button>
        </div>
      </form>
    </div>
  </div>
</template>