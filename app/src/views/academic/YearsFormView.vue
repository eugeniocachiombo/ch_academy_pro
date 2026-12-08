<script setup lang="ts">
import { ref, watch } from 'vue'
import { useYearStore, type YearPayload } from '@/stores/year.store'
import { showNotification } from '@/services/general_service'
import DatePicker from 'primevue/datepicker'

const props = defineProps<{
  isOpen: boolean
  isEditing: boolean
  isLoading: boolean
  initialData?: (YearPayload & { id?: number }) | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'saved'): void
}>()

interface YearFormState extends Omit<YearPayload, 'startdate' | 'enddate'> {
  id?: number
  startdateDate: Date | null
  enddateDate: Date | null
}

const parseDateValue = (value?: string | Date | null): Date | null => {
  if (!value) return null
  if (value instanceof Date) {
    return isNaN(value.getTime()) ? null : value
  }
  const datePart = String(value).split('T')[0]
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart)
  if (match) {
    const year = Number(match[1])
    const month = Number(match[2]) - 1
    const day = Number(match[3])
    const localDate = new Date(year, month, day)
    return isNaN(localDate.getTime()) ? null : localDate
  }
  const parsed = new Date(value)
  return isNaN(parsed.getTime()) ? null : parsed
}

const formatDateToIso = (date: Date | null): string | null => {
  if (!date || isNaN(date.getTime())) return null
  const normalized = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  return normalized.toISOString()
}

const emptyForm = (): YearFormState => ({
  name: '',
  school_id: null,
  isCurrent: false,
  startdateDate: null,
  enddateDate: null
})

const yearStore = useYearStore()
const form = ref<YearFormState>(emptyForm())

const fieldErrors = ref<Record<string, string[]>>({})
const generalMessage = ref('')
const internalLoading = ref(false)

const getFieldError = (field: string) => fieldErrors.value[field]?.[0] ?? ''
const hasError = (field: string) => !!getFieldError(field)

const clearFieldError = (field: string) => {
  if (fieldErrors.value[field]) {
    const { [field]: _removed, ...rest } = fieldErrors.value
    fieldErrors.value = rest
  }
}

watch(
  () => [props.isOpen, props.initialData],
  ([_isOpen, newData]) => {
    const data = newData as (YearPayload & { id?: number }) | null | undefined
    if (data) {
      form.value = {
        id: data.id,
        name: data.name || '',
        school_id: data.school_id ?? null,
        isCurrent: Boolean(data.isCurrent),
        startdateDate: parseDateValue(data.startdate),
        enddateDate: parseDateValue(data.enddate)
      }
    } else {
      form.value = emptyForm()
    }
    fieldErrors.value = {}
    generalMessage.value = ''
  },
  { immediate: true, deep: true }
)

const handleSubmit = async () => {
  fieldErrors.value = {}
  generalMessage.value = ''
  internalLoading.value = true

  try {
    const payload: YearPayload = {
      name: form.value.name,
      school_id: form.value.school_id,
      isCurrent: form.value.isCurrent,
      startdate: formatDateToIso(form.value.startdateDate),
      enddate: formatDateToIso(form.value.enddateDate)
    }

    if (props.isEditing && form.value.id) {
      await yearStore.update(form.value.id, payload)
    } else {
      await yearStore.create(payload)
    }
    emit('saved')
  } catch (err: any) {
    fieldErrors.value = err.fieldErrors || {}
    generalMessage.value = err.message || 'Ocorreu um erro ao guardar o ano lectivo.'

    showNotification(generalMessage.value, 'error')
  } finally {
    internalLoading.value = false
  }
}
</script>

<template>
  <div v-if="isOpen" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden">
      <div class="flex items-center justify-between px-6 py-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-indigo-600/10 border border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
            <i class="fa-solid fa-calendar"></i>
          </div>
          <div>
            <h3 class="font-bold text-slate-900 dark:text-white text-base">{{ isEditing ? 'Editar Ano Lectivo' : 'Novo Ano Lectivo' }}</h3>
            <p class="text-xs text-slate-500 dark:text-slate-400">Preencha os dados do ano lectivo.</p>
          </div>
        </div>
        <button type="button" @click="$emit('close')" class="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/50 text-slate-500 flex items-center justify-center transition-colors">
          <i class="fa-solid fa-xmark text-sm"></i>
        </button>
      </div>

      <form @submit.prevent="handleSubmit" class="p-6 space-y-4">
        <div>
          <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Nome do Ano Lectivo</label>
          <input
            v-model="form.name"
            @input="clearFieldError('name')"
            type="text"
            placeholder="Ex: 2024/2025"
            :class="['w-full bg-slate-50 dark:bg-slate-950 border rounded-xl px-4 py-3 text-sm text-slate-900 dark:text-slate-200 focus:outline-none transition-all', hasError('name') ? 'border-red-500' : 'border-slate-200 dark:border-slate-800 focus:border-indigo-500']"
          />
          <span v-if="hasError('name')" class="text-[11px] text-red-600 dark:text-red-400 mt-1.5 block font-medium">{{ getFieldError('name') }}</span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Data de Início</label>
            <DatePicker
              v-model="form.startdateDate"
              @update:modelValue="clearFieldError('startdate')"
              dateFormat="dd/mm/yy"
              showIcon
              showClear
              appendTo="body"
              :pt="{ panel: { class: 'z-[9999]' } }"
              placeholder="dd/mm/aaaa"
              class="w-full text-xs"
              :inputClass="['w-full bg-slate-50 dark:bg-slate-950 border rounded-xl px-3 py-2.5 text-xs text-slate-900 dark:text-slate-200 focus:outline-none transition-all', hasError('startdate') ? 'border-red-500' : 'border-slate-200 dark:border-slate-800 focus:border-indigo-500']"
            />
            <span v-if="hasError('startdate')" class="text-[11px] text-red-600 dark:text-red-400 mt-1.5 block font-medium">{{ getFieldError('startdate') }}</span>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Data do Fim</label>
            <DatePicker
              v-model="form.enddateDate"
              @update:modelValue="clearFieldError('enddate')"
              dateFormat="dd/mm/yy"
              showIcon
              showClear
              appendTo="body"
              :pt="{ panel: { class: 'z-[9999]' } }"
              placeholder="dd/mm/aaaa"
              class="w-full text-xs"
              :inputClass="['w-full bg-slate-50 dark:bg-slate-950 border rounded-xl px-3 py-2.5 text-xs text-slate-900 dark:text-slate-200 focus:outline-none transition-all', hasError('enddate') ? 'border-red-500' : 'border-slate-200 dark:border-slate-800 focus:border-indigo-500']"
            />
            <span v-if="hasError('enddate')" class="text-[11px] text-red-600 dark:text-red-400 mt-1.5 block font-medium">{{ getFieldError('enddate') }}</span>
          </div>
        </div>

        <div class="flex items-center gap-2 pt-2">
          <input id="isCurrent" v-model="form.isCurrent" type="checkbox" class="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 dark:border-slate-700" />
          <label for="isCurrent" class="text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">Marcar como Ano Actual</label>
        </div>

        <div class="flex items-center justify-end gap-3 pt-5 border-t border-slate-200 dark:border-slate-800">
          <button type="button" @click="$emit('close')" class="px-5 py-2.5 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/40 hover:bg-slate-200 transition-colors">
            Cancelar
          </button>
          <button type="submit" :disabled="internalLoading" class="px-6 py-2.5 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg transition-all disabled:opacity-50 flex items-center gap-2">
            <i v-if="internalLoading" class="fa-solid fa-spinner animate-spin"></i>
            <span>{{ internalLoading ? 'A guardar...' : 'Guardar' }}</span>
          </button>
        </div>
      </form>
    </div>
  </div>
</template>