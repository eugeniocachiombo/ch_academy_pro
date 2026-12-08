<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted, computed, nextTick } from 'vue'
import { useScheduleStore, type SchedulePayload } from '@/stores/schedule.store'
import { useSubjectStore } from '@/stores/subject.store'
import { useTeacherocupationStore } from '@/stores/teacherocupation.store'
import { useYearStore } from '@/stores/year.store'
import { useAuthStore } from '@/stores/auth.store'
import { useClassSubjectStore } from '@/stores/class-subject.store'
import { useClasscourseStore } from '@/stores/classcourse.store'
import { showNotification } from '@/services/general_service'
import Select from 'primevue/select'
import DatePicker from 'primevue/datepicker'

const props = defineProps<{
  isOpen: boolean
  isEditing: boolean
  isLoading: boolean
  initialData?: (SchedulePayload & { id?: number }) | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'saved'): void
}>()

const scheduleStore = useScheduleStore()
const subjectStore = useSubjectStore()
const teacherocupationStore = useTeacherocupationStore()
const yearStore = useYearStore()
const authStore = useAuthStore()
const classSubjectStore = useClassSubjectStore()
const classcourseStore = useClasscourseStore()

const emptyForm = () => ({
  id: undefined as number | undefined,
  groupconfig_id: null as number | null,
  subject_id: null as number | null,
  teacher_id: null as number | null,
  year_id: null as number | null,
  day_of_week: 'MONDAY',
  startTimeDate: null as Date | null,
  endTimeDate: null as Date | null,
  school_id: authStore?.currentUser?.school_id ? Number(authStore.currentUser.school_id) : null
})

const form = ref(emptyForm())
const startPickerRef = ref<any>(null)
const endPickerRef = ref<any>(null)

const fieldErrors = ref<Record<string, string[]>>({})
const generalMessage = ref('')
const internalLoading = ref(false)
const notifiedMissingActiveYear = ref(false)
const formRef = ref<HTMLFormElement | null>(null)

const daysOfWeek = [
  { label: 'Segunda-feira', value: 'MONDAY' },
  { label: 'Terça-feira', value: 'TUESDAY' },
  { label: 'Quarta-feira', value: 'WEDNESDAY' },
  { label: 'Quinta-feira', value: 'THURSDAY' },
  { label: 'Sexta-feira', value: 'FRIDAY' },
  { label: 'Sábado', value: 'SATURDAY' }
]

const toMinutes = (timeStr: string | null | undefined): number | null => {
  if (!timeStr) return null
  const match = String(timeStr).match(/^(\d{1,2}):(\d{2})/)
  if (!match) return null
  return Number(match[1]) * 60 + Number(match[2])
}

const minutesToDate = (mins: number): Date => {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, mins))
  const d = new Date()
  d.setHours(Math.floor(clamped / 60), clamped % 60, 0, 0)
  return d
}

const dateToTimeString = (date: Date | null | undefined): string => {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return ''
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

const timeStringToDate = (timeStr: string | null | undefined): Date | null => {
  const mins = toMinutes(timeStr)
  if (mins == null) return null
  return minutesToDate(mins)
}

const normalizeErrors = (err: any): Record<string, string[]> => {
  const raw = err?.errors ?? err?.fieldErrors ?? err?.response?.data?.errors ?? err?.data?.errors ?? {}
  const result: Record<string, string[]> = {}
  for (const [key, value] of Object.entries(raw)) {
    result[key] = Array.isArray(value) ? (value as string[]) : [String(value)]
  }
  return result
}

const getFieldError = (field: string): string => fieldErrors.value[field]?.[0] ?? ''

function hasError(field: string): boolean {
  return !!getFieldError(field)
}

const clearFieldError = (field: string) => {
  if (fieldErrors.value[field]) {
    const { [field]: _removed, ...rest } = fieldErrors.value
    fieldErrors.value = rest
  }
}

const activeYear = computed(() => (yearStore.years || []).find((y: any) => y.isCurrent) || null)
const isMissingActiveYear = computed(() => !props.isEditing && !activeYear.value)

const availableGroupConfigs = computed(() => {
  const list = scheduleStore.groupConfigs || []
  if (props.isEditing) return list

  const currentYearId = activeYear.value?.id
  if (!currentYearId) return []

  return list.filter((gc: any) => {
    const gcYearId = gc?.year_id ?? gc?.year?.id
    return Number(gcYearId) === Number(currentYearId)
  })
})

const triggerMissingActiveYearNotice = () => {
  if (notifiedMissingActiveYear.value) return
  const msg = 'Não existe um ano lectivo activo. Active um ano lectivo antes de registar horários.'
  fieldErrors.value = { year_id: [msg] }
  generalMessage.value = msg
  showNotification(msg, 'error')
  notifiedMissingActiveYear.value = true
}

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape' && props.isOpen && !internalLoading.value) emit('close')
}

onMounted(async () => {
  document.addEventListener('keydown', onKeydown)
  try {
    await Promise.all([
      scheduleStore.list?.(),
      scheduleStore.fetchGroupConfigs(),
      subjectStore.list(),
      teacherocupationStore.list(),
      yearStore.list?.(),
      classSubjectStore.list(),
      classcourseStore.list()
    ])
  } catch (e) {
    console.error('Erro ao carregar dados auxiliares', e)
  }
})

onUnmounted(() => {
  document.removeEventListener('keydown', onKeydown)
})

const selectedGroupConfig = computed(() => {
  return (scheduleStore.groupConfigs || []).find((gc: any) => gc.id === Number(form.value.groupconfig_id))
})

const selectedSubjectObj = computed(() => {
  return (subjectStore.subjects || []).find((s: any) => Number(s.id) === Number(form.value.subject_id)) || null
})

const isIntervalSubject = computed(() => {
  const name = String(selectedSubjectObj.value?.name || '').toLowerCase()
  const code = String(selectedSubjectObj.value?.code || '').toUpperCase()
  return code === 'INT' || name.includes('intervalo')
})

const periodLimits = computed(() => {
  const period = selectedGroupConfig.value?.period
  if (!period) return { min: '07:00', max: '19:00' }
  return {
    min: period.starthour || '07:00',
    max: period.endhour || '19:00'
  }
})

const minStartTimeDate = computed(() => timeStringToDate(periodLimits.value.min))
const maxStartTimeDate = computed(() => timeStringToDate(periodLimits.value.max))
const minEndTimeDate = computed(() => form.value.startTimeDate || minStartTimeDate.value)
const maxEndTimeDate = computed(() => maxStartTimeDate.value)

const durationLabel = computed(() => {
  const startMin = toMinutes(dateToTimeString(form.value.startTimeDate))
  const endMin = toMinutes(dateToTimeString(form.value.endTimeDate))
  if (startMin == null || endMin == null || endMin <= startMin) return ''
  const diff = endMin - startMin
  if (diff < 60) return `${diff} min`
  const hours = Math.floor(diff / 60)
  const mins = diff % 60
  return mins > 0 ? `${hours}h ${mins}min` : `${hours}h`
})

const sameBlockSchedules = computed(() => {
  const gcId = form.value.groupconfig_id
  const day = form.value.day_of_week
  if (!gcId || !day) return []

  return (scheduleStore.schedules || [])
    .filter((s: any) => {
      if (!s) return false
      if (props.isEditing && form.value.id && Number(s.id) === Number(form.value.id)) return false
      return Number(s.groupconfig_id) === Number(gcId) && s.day_of_week === day
    })
    .sort((a: any, b: any) => (toMinutes(a.start_time) ?? 0) - (toMinutes(b.start_time) ?? 0))
})

const teacherConflict = computed(() => {
  const teacherId = form.value.teacher_id
  const day = form.value.day_of_week
  const startMin = toMinutes(dateToTimeString(form.value.startTimeDate))
  const endMin = toMinutes(dateToTimeString(form.value.endTimeDate))

  if (!teacherId || !day || startMin == null || endMin == null || endMin <= startMin) {
    return null
  }

  return (scheduleStore.schedules || []).find((s: any) => {
    if (!s) return false
    if (props.isEditing && form.value.id && Number(s.id) === Number(form.value.id)) return false
    if (!s.teacher_id || Number(s.teacher_id) !== Number(teacherId) || s.day_of_week !== day) return false

    const sStart = toMinutes(s.start_time)
    const sEnd = toMinutes(s.end_time)
    if (sStart == null || sEnd == null) return false

    return startMin < sEnd && endMin > sStart
  }) || null
})

const findOccupiedByStart = (startStr: string) => {
  const startMin = toMinutes(startStr)
  if (startMin == null) return null

  for (const s of sameBlockSchedules.value as any[]) {
    const occStart = toMinutes(s.start_time)
    const occEnd = toMinutes(s.end_time)
    if (occStart != null && occEnd != null && startMin >= occStart && startMin < occEnd) {
      return s
    }
  }
  return null
}

const suggestNextFreeSlot = (customDuration?: number) => {
  if (props.isEditing) return
  if (!form.value.groupconfig_id || !form.value.day_of_week) return

  const minMins = toMinutes(periodLimits.value.min) ?? 420
  const maxMins = toMinutes(periodLimits.value.max) ?? 1140

  const existing = sameBlockSchedules.value as any[]
  const lastSlot = existing.length > 0 ? existing[existing.length - 1] : null
  const inferredDuration =
    lastSlot && toMinutes(lastSlot.start_time) != null && toMinutes(lastSlot.end_time) != null
      ? Math.max(15, toMinutes(lastSlot.end_time)! - toMinutes(lastSlot.start_time)!)
      : 45

  const duration = customDuration ?? (isIntervalSubject.value ? 15 : inferredDuration)

  let candidateStart = minMins
  for (const slot of existing) {
    const sStart = toMinutes(slot.start_time)
    const sEnd = toMinutes(slot.end_time)
    if (sStart == null || sEnd == null) continue

    if (candidateStart >= sStart && candidateStart < sEnd) {
      candidateStart = sEnd
    } else if (candidateStart < sStart && candidateStart + duration > sStart) {
      candidateStart = sEnd
    }
  }

  if (candidateStart + duration <= maxMins) {
    form.value.startTimeDate = minutesToDate(candidateStart)
    form.value.endTimeDate = minutesToDate(candidateStart + duration)
  } else {
    form.value.startTimeDate = null
    form.value.endTimeDate = null
  }
}

const addDurationToEnd = (minutesToAdd: number) => {
  const baseStart = form.value.startTimeDate || minStartTimeDate.value || new Date()
  if (!form.value.startTimeDate) {
    form.value.startTimeDate = new Date(baseStart.getTime())
  }
  const startMin = baseStart.getHours() * 60 + baseStart.getMinutes()
  const maxMin = toMinutes(periodLimits.value.max) ?? 1140
  const targetEnd = Math.min(maxMin, startMin + minutesToAdd)
  if (targetEnd > startMin) {
    form.value.endTimeDate = minutesToDate(targetEnd)
    clearFieldError('end_time')
  }
}

const validateStartTimeAvailability = () => {
  const startStr = dateToTimeString(form.value.startTimeDate)
  if (!startStr) return

  const occupied = findOccupiedByStart(startStr)
  if (occupied) {
    fieldErrors.value = {
      ...fieldErrors.value,
      start_time: [
        `A hora de início (${startStr}) já está ocupada neste bloco (${occupied.start_time} - ${occupied.end_time}${occupied.subject?.name ? ' · ' + occupied.subject.name : ''}).`
      ]
    }
  } else {
    clearFieldError('start_time')
  }
}

const applyStartTime = () => {
  if (!form.value.startTimeDate) {
    form.value.startTimeDate = new Date()
  } else {
    form.value.startTimeDate = new Date(form.value.startTimeDate.getTime())
  }
  validateStartTimeAvailability()
  startPickerRef.value?.hide?.()
}

const applyEndTime = () => {
  if (!form.value.endTimeDate) {
    form.value.endTimeDate = form.value.startTimeDate
      ? new Date(form.value.startTimeDate.getTime())
      : new Date()
  } else {
    form.value.endTimeDate = new Date(form.value.endTimeDate.getTime())
  }
  clearFieldError('end_time')
  endPickerRef.value?.hide?.()
}

watch(() => form.value.groupconfig_id, (newId) => {
  if (newId) {
    const gc = (scheduleStore.groupConfigs || []).find((item: any) => item.id === Number(newId))
    if (gc) {
      form.value.school_id = gc.school_id || null
      form.value.year_id = gc.year_id ?? gc.year?.id ?? null
    }
  }
  if (!props.isEditing) {
    form.value.subject_id = null
    form.value.teacher_id = null
    suggestNextFreeSlot()
  }
  clearFieldError('groupconfig_id')
  validateStartTimeAvailability()
})

watch(() => form.value.day_of_week, () => {
  clearFieldError('day_of_week')
  if (!props.isEditing) {
    suggestNextFreeSlot()
  }
  validateStartTimeAvailability()
})

watch(() => form.value.startTimeDate, () => {
  validateStartTimeAvailability()
})

watch(() => form.value.endTimeDate, () => {
  clearFieldError('end_time')
})

watch(
  () => props.isOpen,
  async (isOpen) => {
    if (!isOpen) {
      notifiedMissingActiveYear.value = false
      return
    }

    notifiedMissingActiveYear.value = false

    await Promise.all([
      !scheduleStore.schedules?.length && scheduleStore.list ? scheduleStore.list().catch(() => {}) : Promise.resolve(),
      !yearStore.years?.length && yearStore.list ? yearStore.list().catch(() => {}) : Promise.resolve(),
      !classSubjectStore.classSubjects?.length ? classSubjectStore.list().catch(() => {}) : Promise.resolve(),
      !classcourseStore.classcourses?.length ? classcourseStore.list().catch(() => {}) : Promise.resolve(),
      !teacherocupationStore.teacherocupations?.length ? teacherocupationStore.list().catch(() => {}) : Promise.resolve()
    ])

    if (!props.isEditing && isMissingActiveYear.value) {
      triggerMissingActiveYearNotice()
    } else if (!props.isEditing && form.value.groupconfig_id && !form.value.startTimeDate) {
      suggestNextFreeSlot()
    }
  }
)

watch(isMissingActiveYear, (missing) => {
  if (props.isOpen && missing) {
    triggerMissingActiveYearNotice()
  }
})

const availableSubjects = computed(() => {
  const subjects = subjectStore.subjects || []
  const gc = selectedGroupConfig.value
  if (!gc) return []

  const classId = gc.class_id ?? gc.class?.id
  const courseId = gc.course_id ?? gc.course?.id

  if (!classId) return []

  const classSubjectIds = new Set(
    (classSubjectStore.classSubjects || [])
      .filter((cs: any) => Number(cs.class_id) === Number(classId))
      .map((cs: any) => Number(cs.subject_id))
  )

  if (!courseId) {
    return subjects.filter((s: any) => classSubjectIds.has(Number(s.id)))
  }

  const hasClassCourseLink = (classcourseStore.classcourses || []).some(
    (cc: any) => Number(cc.class_id) === Number(classId) && Number(cc.course_id) === Number(courseId)
  )

  if (!hasClassCourseLink) {
    return []
  }

  return subjects.filter((s: any) => {
    if (!classSubjectIds.has(Number(s.id))) return false
    const subjectCourseId = s.course_id ?? s.course?.id
    if (subjectCourseId !== undefined && subjectCourseId !== null) {
      return Number(subjectCourseId) === Number(courseId)
    }
    return true
  })
})

const availableTeachers = computed(() => {
  if (!form.value.subject_id) return []

  const gc = selectedGroupConfig.value
  const targetYearId =
    form.value.year_id ??
    gc?.year_id ??
    gc?.year?.id ??
    activeYear.value?.id

  const bySubject = (teacherocupationStore.teacherocupations || []).filter((o: any) => {
    const occSubjectId = o.subject_id ?? o.subject?.id
    return Number(occSubjectId) === Number(form.value.subject_id)
  })

  const byYear = targetYearId
    ? bySubject.filter((o: any) => {
        const occYearId = o.year_id ?? o.year?.id
        return occYearId !== undefined && occYearId !== null && Number(occYearId) === Number(targetYearId)
      })
    : bySubject

  const occupations = byYear.length > 0 ? byYear : bySubject

  const map = new Map()
  occupations.forEach((o: any) => {
    const teacherId = o.teacher?.id ?? o.teacher_id
    if (!teacherId) return

    const teacherName =
      o.teacher?.user?.person?.name ||
      o.teacher?.user?.name ||
      o.teacher?.name ||
      `Professor #${teacherId}`

    map.set(Number(teacherId), { id: Number(teacherId), name: teacherName })
  })

  return Array.from(map.values())
})

watch(() => form.value.subject_id, () => {
  if (!props.isEditing && form.value.teacher_id != null) {
    const stillValid = availableTeachers.value.some((t: any) => Number(t.id) === Number(form.value.teacher_id))
    if (!stillValid) {
      form.value.teacher_id = null
    }
  }
  if (!props.isEditing && form.value.startTimeDate) {
    const startMin = form.value.startTimeDate.getHours() * 60 + form.value.startTimeDate.getMinutes()
    const maxMin = toMinutes(periodLimits.value.max) ?? 1140
    const duration = isIntervalSubject.value ? 15 : 45
    form.value.endTimeDate = minutesToDate(Math.min(maxMin, startMin + duration))
  }
  clearFieldError('subject_id')
  clearFieldError('teacher_id')
})

watch(() => props.initialData, (newData) => {
  if (newData) {
    const base = emptyForm()
    form.value = {
      ...base,
      ...newData,
      id: newData.id,
      groupconfig_id: newData.groupconfig_id ? Number(newData.groupconfig_id) : null,
      subject_id: newData.subject_id ? Number(newData.subject_id) : null,
      teacher_id: newData.teacher_id ? Number(newData.teacher_id) : null,
      year_id: newData.year_id ? Number(newData.year_id) : null,
      startTimeDate: timeStringToDate((newData as any).start_time),
      endTimeDate: timeStringToDate((newData as any).end_time),
      school_id: newData.school_id ? Number(newData.school_id) : (authStore.currentUser?.school_id ? Number(authStore.currentUser.school_id) : null)
    }
    if (!props.isEditing && form.value.groupconfig_id && !form.value.startTimeDate) {
      suggestNextFreeSlot()
    }
  } else {
    form.value = emptyForm()
  }
  fieldErrors.value = {}
  generalMessage.value = ''
}, { immediate: true, deep: true })

const scrollToFirstError = async () => {
  await nextTick()
  const target = formRef.value?.querySelector('[aria-invalid="true"]') as HTMLElement | null
  if (target) {
    target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    target.focus?.()
  } else {
    formRef.value?.scrollTo({ top: 0, behavior: 'smooth' })
  }
}

const handleSubmit = async () => {
  if (internalLoading.value) return
  fieldErrors.value = {}
  generalMessage.value = ''

  if (isMissingActiveYear.value) {
    triggerMissingActiveYearNotice()
    await scrollToFirstError()
    return
  }

  const startStr = dateToTimeString(form.value.startTimeDate)
  const endStr = dateToTimeString(form.value.endTimeDate)

  if (!startStr) {
    fieldErrors.value = { ...fieldErrors.value, start_time: ['A hora de início é obrigatória.'] }
  } else {
    const occupied = findOccupiedByStart(startStr)
    if (occupied) {
      fieldErrors.value = {
        ...fieldErrors.value,
        start_time: [
          `A hora de início (${startStr}) já está ocupada neste bloco (${occupied.start_time} - ${occupied.end_time}).`
        ]
      }
    }
  }

  if (!endStr) {
    fieldErrors.value = { ...fieldErrors.value, end_time: ['A hora de término é obrigatória.'] }
  } else if (startStr && toMinutes(endStr)! <= toMinutes(startStr)!) {
    fieldErrors.value = { ...fieldErrors.value, end_time: ['A hora de término deve ser maior que a hora de início.'] }
  }

  if (Object.keys(fieldErrors.value).length > 0) {
    generalMessage.value = 'Verifique os campos inválidos antes de guardar.'
    showNotification(generalMessage.value, 'error')
    await scrollToFirstError()
    return
  }

  internalLoading.value = true

  try {
    const payload: SchedulePayload = {
      groupconfig_id: form.value.groupconfig_id ? Number(form.value.groupconfig_id) : null,
      subject_id: form.value.subject_id ? Number(form.value.subject_id) : null,
      teacher_id: form.value.teacher_id ? Number(form.value.teacher_id) : null,
      year_id: form.value.year_id ? Number(form.value.year_id) : null,
      day_of_week: form.value.day_of_week,
      start_time: startStr,
      end_time: endStr,
      school_id: form.value.school_id ? Number(form.value.school_id) : (authStore.currentUser?.school_id ? Number(authStore.currentUser?.school_id) : null)
    }

    if (props.isEditing && form.value.id) {
      await scheduleStore.update(form.value.id, payload)
    } else {
      await scheduleStore.create(payload)
    }
    emit('saved')
  } catch (err: any) {
    fieldErrors.value = normalizeErrors(err)
    generalMessage.value = err?.message || 'Ocorreu um erro ao guardar o horário.'
    showNotification(generalMessage.value, 'error')
    await scrollToFirstError()
  } finally {
    internalLoading.value = false
  }
}
</script>

<template>
  <div
    v-if="isOpen"
    class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75"
    role="dialog"
    aria-modal="true"
  >
    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
      <div class="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 shrink-0">
        <div class="flex items-center gap-3">
          <div class="w-9 h-9 rounded-xl bg-indigo-600/10 border border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
            <i class="fa-solid fa-clock text-sm"></i>
          </div>
          <div>
            <h3 class="font-bold text-slate-900 dark:text-white text-base">{{ isEditing ? 'Editar Horário' : 'Novo Horário' }}</h3>
            <p class="text-xs text-slate-500 dark:text-slate-400">
              Os campos marcados com <span class="text-red-500 font-bold">*</span> são obrigatórios.
            </p>
          </div>
        </div>
        <button
          type="button"
          @click="$emit('close')"
          title="Fechar (Esc)"
          aria-label="Fechar"
          class="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/60 text-slate-500 flex items-center justify-center transition-colors"
        >
          <i class="fa-solid fa-xmark text-sm"></i>
        </button>
      </div>

      <form ref="formRef" @submit.prevent="handleSubmit" class="p-5 space-y-4 overflow-y-auto flex-1" novalidate>
        <div
          v-if="isMissingActiveYear"
          class="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs flex items-start gap-2.5"
        >
          <i class="fa-solid fa-calendar-xmark mt-0.5 flex-shrink-0"></i>
          <div>
            <p class="font-semibold">Sem ano lectivo activo</p>
            <p class="mt-0.5">Active um ano lectivo antes de registar novos horários.</p>
          </div>
        </div>

        <div v-if="generalMessage && !Object.keys(fieldErrors || {}).length" class="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs flex items-start gap-3">
          <i class="fa-solid fa-triangle-exclamation text-base mt-0.5 flex-shrink-0"></i>
          <span>{{ generalMessage }}</span>
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Turma Config <span class="text-red-500">*</span>
          </label>
          <Select
            v-model="form.groupconfig_id"
            :options="availableGroupConfigs"
            optionLabel="name"
            optionValue="id"
            filter
            :disabled="isMissingActiveYear"
            placeholder="Seleccione a turma config..."
            @change="clearFieldError('groupconfig_id')"
            class="w-full text-xs"
            :class="{ 'p-invalid': hasError('groupconfig_id') }"
          />
          <span v-if="hasError('groupconfig_id')" class="text-[11px] text-red-600 dark:text-red-400 mt-1 block font-medium">{{ getFieldError('groupconfig_id') }}</span>
        </div>

        <div v-if="selectedGroupConfig" class="grid grid-cols-2 gap-3 p-3 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
          <div>
            <span class="text-slate-400 block">Ano Lectivo:</span>
            <span class="font-bold text-slate-800 dark:text-slate-200">{{ selectedGroupConfig.year?.name || 'Automático' }}</span>
          </div>
          <div>
            <span class="text-slate-400 block">Sala Atribuída:</span>
            <span class="font-bold text-slate-800 dark:text-slate-200">{{ selectedGroupConfig.room?.name || 'Não definida' }}</span>
          </div>
          <div class="col-span-2">
            <span class="text-slate-400 block">Turno:</span>
            <span class="font-bold text-slate-800 dark:text-slate-200">
              {{ selectedGroupConfig.period?.name || 'Não definido' }}
              <span v-if="selectedGroupConfig.period?.starthour && selectedGroupConfig.period?.endhour" class="text-[10px] text-slate-500">
                ({{ selectedGroupConfig.period.starthour }} - {{ selectedGroupConfig.period.endhour }})
              </span>
            </span>
          </div>
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Disciplina <span class="text-red-500">*</span>
          </label>
          <Select
            v-model="form.subject_id"
            :options="availableSubjects"
            optionLabel="name"
            optionValue="id"
            filter
            :disabled="!form.groupconfig_id || isMissingActiveYear"
            placeholder="Seleccione a disciplina..."
            @change="clearFieldError('subject_id')"
            class="w-full text-xs"
            :class="{ 'p-invalid': hasError('subject_id') }"
          />
          <span v-if="hasError('subject_id')" class="text-[11px] text-red-600 dark:text-red-400 mt-1 block font-medium">{{ getFieldError('subject_id') }}</span>
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Professor <span class="text-[11px] font-normal text-slate-400">(opcional)</span>
          </label>
          <Select
            v-model="form.teacher_id"
            :options="availableTeachers"
            optionLabel="name"
            optionValue="id"
            filter
            showClear
            :disabled="!form.subject_id || isMissingActiveYear"
            placeholder="Seleccione o professor (opcional)..."
            @change="clearFieldError('teacher_id')"
            class="w-full text-xs"
            :class="{ 'p-invalid': hasError('teacher_id') }"
          />
          <span v-if="hasError('teacher_id')" class="text-[11px] text-red-600 dark:text-red-400 mt-1 block font-medium">{{ getFieldError('teacher_id') }}</span>
          <span v-if="teacherConflict" class="text-[11px] text-amber-600 dark:text-amber-400 mt-1 block font-medium">
            Aviso: este professor já tem aula às {{ (teacherConflict as any).start_time }} - {{ (teacherConflict as any).end_time }} ({{ (teacherConflict as any).groupconfig?.name || 'outra turma' }}).
          </span>
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Dia da Semana <span class="text-red-500">*</span>
          </label>
          <Select
            v-model="form.day_of_week"
            :options="daysOfWeek"
            optionLabel="label"
            optionValue="value"
            :disabled="isMissingActiveYear"
            placeholder="Seleccione o dia..."
            @change="clearFieldError('day_of_week')"
            class="w-full text-xs"
            :class="{ 'p-invalid': hasError('day_of_week') }"
          />
          <span v-if="hasError('day_of_week')" class="text-[11px] text-red-600 dark:text-red-400 mt-1 block font-medium">{{ getFieldError('day_of_week') }}</span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Hora de Início <span class="text-red-500">*</span>
            </label>
            <DatePicker
              ref="startPickerRef"
              v-model="form.startTimeDate"
              timeOnly
              hourFormat="24"
              :minDate="minStartTimeDate ?? undefined"
              :maxDate="maxStartTimeDate ?? undefined"
              :disabled="isMissingActiveYear"
              :invalid="hasError('start_time')"
              aria-label="Hora de Início"
              :aria-invalid="hasError('start_time')"
              placeholder="HH:mm"
              class="w-full text-xs"
              inputClass="w-full text-xs"
            >
              <template #footer>
                <div class="flex items-center justify-end gap-2 pt-2 mt-2 border-t border-slate-200 dark:border-slate-800 px-2 pb-1">
                  <button
                    type="button"
                    @click="startPickerRef?.hide?.()"
                    class="px-3 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Fechar
                  </button>
                  <button
                    type="button"
                    @click="applyStartTime"
                    class="px-3 py-1 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white"
                  >
                    Aplicar
                  </button>
                </div>
              </template>
            </DatePicker>
            <span v-if="hasError('start_time')" class="text-[11px] text-red-600 dark:text-red-400 mt-1 block font-medium">{{ getFieldError('start_time') }}</span>
          </div>

          <div>
            <div class="flex items-center justify-between gap-2 mb-1">
              <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Hora de Término <span class="text-red-500">*</span>
              </label>
              <span v-if="durationLabel" class="text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                {{ durationLabel }}
              </span>
            </div>
            <DatePicker
              ref="endPickerRef"
              v-model="form.endTimeDate"
              timeOnly
              hourFormat="24"
              :minDate="minEndTimeDate ?? undefined"
              :maxDate="maxEndTimeDate ?? undefined"
              :disabled="isMissingActiveYear"
              :invalid="hasError('end_time')"
              aria-label="Hora de Término"
              :aria-invalid="hasError('end_time')"
              placeholder="HH:mm"
              class="w-full text-xs"
              inputClass="w-full text-xs"
            >
              <template #footer>
                <div class="flex items-center justify-end gap-2 pt-2 mt-2 border-t border-slate-200 dark:border-slate-800 px-2 pb-1">
                  <button
                    type="button"
                    @click="endPickerRef?.hide?.()"
                    class="px-3 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Fechar
                  </button>
                  <button
                    type="button"
                    @click="applyEndTime"
                    class="px-3 py-1 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white"
                  >
                    Aplicar
                  </button>
                </div>
              </template>
            </DatePicker>
            <div class="flex items-center gap-1.5 mt-1.5 flex-wrap">
              <button
                v-if="isIntervalSubject"
                type="button"
                :disabled="isMissingActiveYear"
                @click="addDurationToEnd(15)"
                class="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 transition-colors"
              >
                +15m
              </button>
              <button
                type="button"
                :disabled="isMissingActiveYear"
                @click="addDurationToEnd(45)"
                class="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-500/15 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
              >
                +45m
              </button>
              <button
                type="button"
                :disabled="isMissingActiveYear"
                @click="addDurationToEnd(60)"
                class="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-500/15 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
              >
                +1h
              </button>
              <button
                type="button"
                :disabled="isMissingActiveYear"
                @click="addDurationToEnd(90)"
                class="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-500/15 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
              >
                +1h30
              </button>
            </div>
            <span v-if="hasError('end_time')" class="text-[11px] text-red-600 dark:text-red-400 mt-1 block font-medium">{{ getFieldError('end_time') }}</span>
          </div>
        </div>

        <div v-if="sameBlockSchedules.length > 0" class="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800">
          <div class="flex items-center justify-between gap-2 mb-1.5">
            <span class="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
              Horários já ocupados neste bloco ({{ daysOfWeek.find(d => d.value === form.day_of_week)?.label }}):
            </span>
            <button
              v-if="!isEditing"
              type="button"
              @click="suggestNextFreeSlot()"
              class="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Sugerir próxima vaga
            </button>
          </div>
          <div class="flex flex-wrap gap-1.5">
            <span
              v-for="occ in (sameBlockSchedules as any)"
              :key="occ.id"
              class="text-[11px] px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 font-medium"
            >
              {{ occ.start_time }} - {{ occ.end_time }}{{ occ.subject?.name ? ` · ${occ.subject.name}` : '' }}
            </span>
          </div>
        </div>

        <div class="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800 shrink-0">
          <button
            type="button"
            @click="$emit('close')"
            class="px-5 py-2.5 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/40 hover:bg-slate-200 transition-colors"
          >
            Cancelar
          </button>
          <button
            type="submit"
            :disabled="internalLoading || isMissingActiveYear"
            class="px-6 py-2.5 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            <i v-if="internalLoading" class="fa-solid fa-spinner animate-spin"></i>
            <span>{{ internalLoading ? 'A guardar...' : 'Guardar' }}</span>
          </button>
        </div>
      </form>
    </div>
  </div>
</template>