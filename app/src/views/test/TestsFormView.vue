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

const currentPeriodstudyId = computed<number | null>(() => {
  const list = periodstudiesList.value
  const current = list.find((ps: any) => Boolean(ps?.isCurrent))
  if (current?.id) return Number(current.id)
  return list[0]?.id ? Number(list[0].id) : null
})

const emptyForm = (): TestPayload & { id?: number } => ({
  name: '',
  date: new Date().toISOString().split('T')[0],
  max_value: 20,
  groupconfig_id: 0,
  subject_id: 0,
  testtype_id: 0,
  periodstudy_id: currentPeriodstudyId.value ?? 0,
  year_id: activeYearId.value ?? 0,
  school_id: defaultSchoolId.value,
  created_by: authStore.currentUser?.id ? Number(authStore.currentUser.id) : null
})

const form = ref<TestPayload & { id?: number }>(emptyForm())
const fieldErrors = ref<Record<string, string[]>>({})
const generalMessage = ref('')
const internalLoading = ref(false)
const isHydrating = ref(false)
const lastGeneratedName = ref('')

onMounted(async () => {
  try {
    await Promise.allSettled([
      testtypeStore.list?.(),
      periodstudyStore.list?.(),
      yearStore.list?.(),
      classSubjectStore.list?.()
    ])
    if (!props.isEditing && !form.value.periodstudy_id && currentPeriodstudyId.value) {
      form.value.periodstudy_id = currentPeriodstudyId.value
    }
    if (!props.isEditing && !form.value.year_id && activeYearId.value) {
      form.value.year_id = activeYearId.value
    }
  } catch {}
})

watch(
  () => props.isOpen,
  async (open) => {
    if (open && !classSubjectStore.classSubjects.length) {
      try {
        await classSubjectStore.list()
      } catch {}
    }
  }
)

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

watch(
  () => form.value.groupconfig_id,
  (newGcId, oldGcId) => {
    if (isHydrating.value || newGcId === oldGcId) return
    const validIds = new Set(subjectOptions.value.map((opt) => Number(opt.id)))
    if (!validIds.has(Number(form.value.subject_id))) {
      form.value.subject_id = 0
    }
  }
)

watch(
  [() => form.value.testtype_id, () => form.value.subject_id, () => form.value.year_id],
  () => {
    if (isHydrating.value) return
    const generated = buildGeneratedTestName()
    if (!generated) return

    const currentName = (form.value.name || '').trim()
    const canOverwrite =
      !currentName ||
      currentName === lastGeneratedName.value ||
      !props.isEditing

    if (canOverwrite) {
      form.value.name = generated
      lastGeneratedName.value = generated
      clearFieldError('name')
    }
  }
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
      form.value = {
        ...emptyForm(),
        ...data,
        name: data.name ?? '',
        date: data.date ? String(data.date).split('T')[0] : new Date().toISOString().split('T')[0],
        max_value: data.max_value != null && data.max_value !== '' ? Number(data.max_value) : 20,
        groupconfig_id: Number(data.groupconfig_id ?? 0),
        subject_id: Number(data.subject_id ?? 0),
        testtype_id: Number(data.testtype_id ?? 0),
        periodstudy_id: Number(data.periodstudy_id ?? currentPeriodstudyId.value ?? 0),
        year_id: Number(data.year_id ?? activeYearId.value ?? 0),
        school_id: data.school_id ?? defaultSchoolId.value
      }
      lastGeneratedName.value = data.name ?? buildGeneratedTestName()
    } else {
      form.value = emptyForm()
      lastGeneratedName.value = ''
    }
    fieldErrors.value = {}
    generalMessage.value = ''
    isHydrating.value = false
  },
  { immediate: true, deep: true }
)

const handleSubmit = async () => {
  if (internalLoading.value) return
  fieldErrors.value = {}
  generalMessage.value = ''
  internalLoading.value = true

  try {
    const finalName = form.value.name.trim() || buildGeneratedTestName()

    const payload: TestPayload = {
      name: finalName,
      date: form.value.date ? new Date(form.value.date).toISOString() : null,
      max_value:
        form.value.max_value != null && String(form.value.max_value) !== ''
          ? Number(form.value.max_value)
          : null,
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

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div class="sm:col-span-2">
            <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Descrição da Prova <span class="text-red-500">*</span>
            </label>
            <input
              v-model="form.name"
              @input="clearFieldError('name')"
              type="text"
              placeholder="Ex: PP1 / Matematica - 2025"
              :class="[
                'w-full bg-slate-50 dark:bg-slate-950 border rounded-xl px-4 py-2.5 text-sm text-slate-900 dark:text-slate-200 focus:outline-none transition-all',
                hasError('name') ? 'border-red-500' : 'border-slate-200 dark:border-slate-800 focus:border-indigo-500'
              ]"
            />
            <span v-if="hasError('name')" class="text-[11px] text-red-600 dark:text-red-400 mt-1 block font-medium">{{ getFieldError('name') }}</span>
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Cotação Máxima</label>
            <input
              v-model.number="form.max_value"
              @input="clearFieldError('max_value')"
              type="number"
              step="0.01"
              min="0"
              :class="[
                'w-full bg-slate-50 dark:bg-slate-950 border rounded-xl px-3 py-2.5 text-sm text-slate-900 dark:text-slate-200 focus:outline-none transition-all',
                hasError('max_value') ? 'border-red-500' : 'border-slate-200 dark:border-slate-800 focus:border-indigo-500'
              ]"
            />
            <span v-if="hasError('max_value')" class="text-[11px] text-red-600 dark:text-red-400 mt-1 block font-medium">{{ getFieldError('max_value') }}</span>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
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