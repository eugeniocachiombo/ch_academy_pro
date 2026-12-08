<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useScheduleStore, type Schedule } from '@/stores/schedule.store'
import { useYearStore } from '@/stores/year.store'
import { showNotification } from '@/services/general_service'
import SchedulessFormView from './SchedulesFormView.vue'
import ConfirmDeleteModal from '@/components/shared/ConfirmDeleteModal.vue'
import { useAuthStore } from '@/stores/auth.store'
import Select from 'primevue/select'

type DayKey = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY'
type DayFilterKey = 'ALL' | 'NO_SCHEDULE' | DayKey

const scheduleStore = useScheduleStore()
const yearStore = useYearStore()
const authStore = useAuthStore()

const p = (name: string) => authStore.getPermition(name)

// Deixa em false para ocultar o botão de duplicar; muda para true quando quiseres reativar
const showDuplicateButton = ref(false)

const weekDays: { key: DayKey; short: string; full: string }[] = [
  { key: 'MONDAY', short: 'Seg', full: 'Segunda-feira' },
  { key: 'TUESDAY', short: 'Ter', full: 'Terça-feira' },
  { key: 'WEDNESDAY', short: 'Qua', full: 'Quarta-feira' },
  { key: 'THURSDAY', short: 'Qui', full: 'Quinta-feira' },
  { key: 'FRIDAY', short: 'Sex', full: 'Sexta-feira' },
  { key: 'SATURDAY', short: 'Sab', full: 'Sábado' }
]

const dayTabs: { key: DayFilterKey; short: string; full: string }[] = [
  { key: 'ALL', short: 'Todos', full: 'Todos os dias' },
  ...weekDays,
  { key: 'NO_SCHEDULE', short: 'Sem horário', full: 'Turmas sem horário' }
]

const searchQuery = ref('')
const selectedYearFilter = ref<number | string | null>(null)
const selectedDay = ref<DayFilterKey>('ALL')
const expandedGroups = ref<Set<string>>(new Set())

const isModalOpen = ref(false)
const isEditing = ref(false)
const selectedSchedule = ref<Schedule | null>(null)
const formData = ref<any | null>(null)

const isDeleteModalOpen = ref(false)
const scheduleToDeleteId = ref<number | null>(null)
const scheduleToDeleteName = ref('')
const isDeleting = ref(false)

const sameId = (a: number | string | null | undefined, b: number | string | null | undefined) => {
  if (a == null || b == null) return false
  return String(a) === String(b)
}

const getCurrentYearId = (): number | string | null => {
  const activeYear = (yearStore.years || []).find((y: any) => Boolean(y?.isCurrent))
  return activeYear ? activeYear.id : null
}

const formatDay = (day: string) => {
  const days: Record<string, string> = {
    MONDAY: 'Segunda-feira',
    TUESDAY: 'Terça-feira',
    WEDNESDAY: 'Quarta-feira',
    THURSDAY: 'Quinta-feira',
    FRIDAY: 'Sexta-feira',
    SATURDAY: 'Sábado'
  }
  return days[day] || day
}

const formatGroupconfigPeriod = (period: any): string => {
  if (!period) return ''
  const name = String(period.name || '').trim()
  const hasHoursInName = name.includes('(') || /\d{1,2}:\d{2}/.test(name)

  if (hasHoursInName) return name

  const hours =
    period.starthour && period.endhour
      ? `(${period.starthour} - ${period.endhour})`
      : ''

  return `${name} ${hours}`.trim()
}

const formatGroupconfigTitle = (gc: any, fallbackId: string) => {
  if (!gc) return `Configuração de Turma #${fallbackId}`
  const baseName = gc.class?.name || gc.name || `Configuração de Turma #${fallbackId}`
  const parts: string[] = [baseName]

  if (gc.group?.name) parts.push(gc.group.name)
  if (gc.room?.name) parts.push(gc.room.name)

  const periodLabel = formatGroupconfigPeriod(gc.period)
  if (periodLabel) parts.push(periodLabel)

  return parts.join(' · ')
}

const getTeacherName = (item: any): string => {
  return (
    item?.teacher?.user?.person?.name ||
    item?.teacher?.user?.name ||
    item?.teacher?.name ||
    ''
  )
}

const isIntervalItem = (item: any): boolean => {
  const name = String(item?.subject?.name || '').toLowerCase()
  const code = String(item?.subject?.code || '').toUpperCase()
  return code === 'INT' || name.includes('intervalo')
}

const getScheduledDaysCount = (group: { byDay: Record<DayKey, Schedule[]> }): number => {
  return weekDays.filter(day => (group.byDay[day.key]?.length || 0) > 0).length
}

const visibleDays = computed(() => {
  if (selectedDay.value === 'ALL' || selectedDay.value === 'NO_SCHEDULE') return weekDays
  return weekDays.filter(d => d.key === selectedDay.value)
})

const yearFilteredSchedules = computed(() => {
  const uniqueById = new Map<string, any>()

  for (const s of (scheduleStore.schedules as any[])) {
    if (!s) continue
    if (selectedYearFilter.value != null) {
      const scheduleYearId = s.groupconfig?.year_id ?? s.year_id
      if (!sameId(scheduleYearId, selectedYearFilter.value)) continue
    }

    const idKey =
      s.id != null
        ? String(s.id)
        : `${s.groupconfig_id}-${s.day_of_week}-${s.start_time}-${s.end_time}-${s.subject_id}`
    uniqueById.set(idKey, s)
  }

  return Array.from(uniqueById.values())
})

const yearFilteredGroupConfigs = computed(() => {
  const uniqueById = new Map<string, any>()

  for (const gc of (scheduleStore.groupConfigs || [])) {
    if (!gc || gc.id == null) continue
    if (selectedYearFilter.value != null) {
      const gcYearId = gc.year_id ?? gc.year?.id
      if (!sameId(gcYearId, selectedYearFilter.value)) continue
    }
    uniqueById.set(String(gc.id), gc)
  }

  return Array.from(uniqueById.values())
})

const totalCount = computed(() => yearFilteredSchedules.value.length)

const unscheduledGroupsCount = computed(() => {
  const scheduledGcIds = new Set(
    yearFilteredSchedules.value
      .map((s: any) => s.groupconfig_id ?? s.groupconfig?.id)
      .filter((id: any) => id != null)
      .map((id: any) => String(id))
  )

  return yearFilteredGroupConfigs.value.filter((gc: any) => !scheduledGcIds.has(String(gc.id))).length
})

const groupedSchedules = computed(() => {
  const query = searchQuery.value.toLowerCase().trim()
  const dayFilter = selectedDay.value
  const groupsMap = new Map<string, {
    key: string
    groupconfigId: number | null
    groupconfig: any | null
    title: string
    roomName: string
    periodName: string
    hasSchedule: boolean
    items: Schedule[]
    byDay: Record<DayKey, Schedule[]>
  }>()

  for (const gc of yearFilteredGroupConfigs.value) {
    const gcId = gc?.id ?? null
    if (gcId == null) continue
    const key = String(gcId)
    groupsMap.set(key, {
      key,
      groupconfigId: Number(gcId),
      groupconfig: gc,
      title: formatGroupconfigTitle(gc, key),
      roomName: gc?.room?.name || '-',
      periodName: formatGroupconfigPeriod(gc?.period) || '-',
      hasSchedule: false,
      items: [],
      byDay: {
        MONDAY: [],
        TUESDAY: [],
        WEDNESDAY: [],
        THURSDAY: [],
        FRIDAY: [],
        SATURDAY: []
      }
    })
  }

  for (const s of yearFilteredSchedules.value) {
    const gc = s.groupconfig || null
    const gcId = s.groupconfig_id ?? gc?.id ?? null
    const key = gcId != null ? String(gcId) : 'none'

    if (!groupsMap.has(key)) {
      groupsMap.set(key, {
        key,
        groupconfigId: gcId != null ? Number(gcId) : null,
        groupconfig: gc,
        title: formatGroupconfigTitle(gc, key),
        roomName: gc?.room?.name || '-',
        periodName: formatGroupconfigPeriod(gc?.period) || '-',
        hasSchedule: false,
        items: [],
        byDay: {
          MONDAY: [],
          TUESDAY: [],
          WEDNESDAY: [],
          THURSDAY: [],
          FRIDAY: [],
          SATURDAY: []
        }
      })
    }

    const group = groupsMap.get(key)!
    group.hasSchedule = true

    if (dayFilter !== 'ALL' && dayFilter !== 'NO_SCHEDULE' && s.day_of_week !== dayFilter) {
      continue
    }

    const itemId = s.id != null ? String(s.id) : null
    const alreadyInGroup = itemId ? group.items.some((existing: any) => String(existing.id) === itemId) : false

    if (!alreadyInGroup) {
      group.items.push(s)
      const dKey = s.day_of_week as DayKey
      if (group.byDay[dKey]) {
        const alreadyInDay = itemId ? group.byDay[dKey].some((existing: any) => String(existing.id) === itemId) : false
        if (!alreadyInDay) {
          group.byDay[dKey].push(s)
        }
      }
    }
  }

  return Array.from(groupsMap.values())
    .filter(group => {
      if (dayFilter === 'NO_SCHEDULE' && group.hasSchedule) {
        return false
      }

      const gc = group.groupconfig
      const className = gc?.class?.name?.toLowerCase() || gc?.name?.toLowerCase() || ''
      const groupName = gc?.group?.name?.toLowerCase() || ''
      const roomName = group.roomName.toLowerCase()
      const periodName = group.periodName.toLowerCase()
      const statusLabel = group.hasSchedule ? 'com horario' : 'sem horario'

      const groupMatchesSearch =
        !query ||
        group.title.toLowerCase().includes(query) ||
        className.includes(query) ||
        groupName.includes(query) ||
        roomName.includes(query) ||
        periodName.includes(query) ||
        statusLabel.includes(query)

      if (!query) return true

      if (dayFilter === 'NO_SCHEDULE') {
        return groupMatchesSearch
      }

      const matchingItems = group.items.filter((s: any) => {
        const subjectName = s.subject?.name?.toLowerCase() || ''
        const teacherName = getTeacherName(s).toLowerCase()
        const dayRaw = s.day_of_week?.toLowerCase() || ''
        const dayPt = formatDay(s.day_of_week)?.toLowerCase() || ''
        return (
          subjectName.includes(query) ||
          teacherName.includes(query) ||
          dayRaw.includes(query) ||
          dayPt.includes(query)
        )
      })

      if (matchingItems.length > 0) {
        group.items = matchingItems
        group.byDay = {
          MONDAY: [],
          TUESDAY: [],
          WEDNESDAY: [],
          THURSDAY: [],
          FRIDAY: [],
          SATURDAY: []
        }
        for (const s of matchingItems) {
          const dKey = s.day_of_week as DayKey
          if (group.byDay[dKey]) {
            group.byDay[dKey].push(s)
          }
        }
        return true
      }

      return groupMatchesSearch && group.items.length === 0
    })
    .map(group => {
      const sortedByDay = { ...group.byDay }
      for (const d of weekDays) {
        sortedByDay[d.key] = [...sortedByDay[d.key]].sort((a: any, b: any) =>
          String(a.start_time || '').localeCompare(String(b.start_time || ''))
        )
      }
      return {
        ...group,
        byDay: sortedByDay
      }
    })
    .sort((a, b) => {
      if (!a.hasSchedule && b.hasSchedule) return -1
      if (a.hasSchedule && !b.hasSchedule) return 1
      return a.title.localeCompare(b.title, 'pt-PT')
    })
})

const filteredSchedulesCount = computed(() =>
  groupedSchedules.value.reduce((acc, g) => acc + g.items.length, 0)
)

const collapseAllGroups = () => {
  expandedGroups.value = new Set()
}

const expandMatchingGroups = () => {
  const next = new Set<string>()
  for (const g of groupedSchedules.value) {
    next.add(g.key)
  }
  expandedGroups.value = next
}

watch([selectedDay, searchQuery], ([day, q]) => {
  if (day !== 'ALL' || q.trim() !== '') {
    expandMatchingGroups()
  } else {
    collapseAllGroups()
  }
})

watch(selectedYearFilter, () => {
  if (selectedDay.value !== 'ALL' || searchQuery.value.trim() !== '') {
    expandMatchingGroups()
  } else {
    collapseAllGroups()
  }
})

const resetFilters = () => {
  searchQuery.value = ''
  selectedDay.value = 'ALL'
}

const isGroupExpanded = (key: string) => expandedGroups.value.has(key)

const toggleGroup = (key: string) => {
  const next = new Set(expandedGroups.value)
  if (next.has(key)) {
    next.delete(key)
  } else {
    next.add(key)
  }
  expandedGroups.value = next
}

const allGroupsExpanded = computed(() => {
  if (groupedSchedules.value.length === 0) return false
  return groupedSchedules.value.every(g => expandedGroups.value.has(g.key))
})

const toggleAllGroups = () => {
  if (allGroupsExpanded.value) {
    collapseAllGroups()
  } else {
    expandMatchingGroups()
  }
}

onMounted(async () => {
  try {
    await Promise.all([
      scheduleStore.list(),
      scheduleStore.fetchGroupConfigs(),
      yearStore.list()
    ])
    selectedYearFilter.value = getCurrentYearId()
    collapseAllGroups()
  } catch {}
})

const openCreateModal = (
  groupconfigId: number | null = null,
  schoolId: number | null = null,
  dayOfWeek: DayKey | null = null
) => {
  if (!p('schedules.create')) return
  isEditing.value = false
  selectedSchedule.value = null
  formData.value = {
    groupconfig_id: groupconfigId,
    subject_id: null,
    teacher_id: null,
    year_id: selectedYearFilter.value ?? getCurrentYearId(),
    day_of_week: dayOfWeek || (selectedDay.value !== 'ALL' && selectedDay.value !== 'NO_SCHEDULE' ? selectedDay.value : 'MONDAY'),
    start_time: '',
    end_time: '',
    school_id: schoolId
  }
  isModalOpen.value = true
}

const openDuplicateModal = (schedule: any) => {
  if (!p('schedules.create')) return
  isEditing.value = false
  selectedSchedule.value = null
  formData.value = {
    groupconfig_id: schedule.groupconfig_id ?? schedule.groupconfig?.id ?? null,
    subject_id: schedule.subject_id ?? schedule.subject?.id ?? null,
    teacher_id: schedule.teacher_id ?? schedule.teacher?.id ?? null,
    year_id: schedule.year_id ?? schedule.groupconfig?.year_id ?? schedule.groupconfig?.year?.id ?? null,
    day_of_week: schedule.day_of_week || 'MONDAY',
    start_time: schedule.start_time || '',
    end_time: schedule.end_time || '',
    school_id: schedule.school_id ?? schedule.groupconfig?.school_id ?? null
  }
  isModalOpen.value = true
}

const openEditModal = (schedule: Schedule) => {
  if (!p('schedules.update')) return
  isEditing.value = true
  selectedSchedule.value = schedule
  formData.value = {
    id: schedule.id,
    groupconfig_id: schedule.groupconfig_id,
    subject_id: schedule.subject_id,
    teacher_id: schedule.teacher_id,
    year_id: (schedule as any).year_id ?? (schedule as any).groupconfig?.year_id ?? null,
    day_of_week: schedule.day_of_week,
    start_time: schedule.start_time,
    end_time: schedule.end_time,
    school_id: schedule.school_id
  }
  isModalOpen.value = true
}

const closeModal = () => {
  isModalOpen.value = false
  selectedSchedule.value = null
  formData.value = null
  scheduleStore.clearError()
}

const handleSaved = async () => {
  await Promise.all([
    scheduleStore.list(),
    scheduleStore.fetchGroupConfigs()
  ])
  if (selectedDay.value !== 'ALL' || searchQuery.value.trim() !== '') {
    expandMatchingGroups()
  } else {
    collapseAllGroups()
  }
  closeModal()
  showNotification('Horário guardado com sucesso.', 'success')
}

const confirmDeleteSchedule = (schedule: Schedule) => {
  if (!p('schedules.delete')) return
  scheduleToDeleteId.value = schedule.id
  scheduleToDeleteName.value = `${schedule.subject?.name || 'Disciplina'} (${formatDay(schedule.day_of_week)})`
  isDeleteModalOpen.value = true
}

const closeDeleteModal = () => {
  if (isDeleting.value) return
  isDeleteModalOpen.value = false
  scheduleToDeleteId.value = null
  scheduleToDeleteName.value = ''
}

const handleDelete = async () => {
  if (!scheduleToDeleteId.value) return
  isDeleting.value = true

  try {
    await scheduleStore.remove(scheduleToDeleteId.value)
    await scheduleStore.list()

    isDeleteModalOpen.value = false
    scheduleToDeleteId.value = null
    scheduleToDeleteName.value = ''

    showNotification('Horário eliminado com sucesso.', 'success')
  } catch (err: any) {
    const errorMsg = scheduleStore.error || err.message || 'Erro ao eliminar horário.'
    showNotification(errorMsg, 'error')
  } finally {
    isDeleting.value = false
  }
}
</script>

<template>
  <div class="p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h1 class="text-2xl lg:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          Horários
        </h1>
        <p class="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Gira a grelha semanal de horários por turma configurada.
        </p>
      </div>
      <div class="flex items-center gap-2.5 flex-wrap">
        <button
          v-if="groupedSchedules.length > 0"
          type="button"
          @click="toggleAllGroups"
          class="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold transition-all"
        >
          <i :class="['fa-solid text-xs', allGroupsExpanded ? 'fa-compress' : 'fa-expand']"></i>
          <span>{{ allGroupsExpanded ? 'Ocultar todos' : 'Expandir todos' }}</span>
        </button>

        <button
          v-if="p('schedules.create')"
          @click="openCreateModal()"
          class="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold shadow-xl shadow-indigo-600/25 transition-all active:scale-95"
        >
          <i class="fa-solid fa-plus-circle text-sm"></i>
          <span>Novo Horário</span>
        </button>
      </div>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div class="p-5 rounded-2xl border bg-indigo-600/10 border-indigo-500/50 shadow-lg">
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total de Horários</span>
          <div class="w-9 h-9 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center">
            <i class="fa-solid fa-clock text-sm"></i>
          </div>
        </div>
        <div class="flex items-baseline gap-2 mt-3">
          <span class="text-2xl font-bold text-slate-900 dark:text-white">{{ filteredSchedulesCount }}</span>
          <span v-if="filteredSchedulesCount !== totalCount" class="text-xs text-slate-500 dark:text-slate-400">
            de {{ totalCount }} no ano
          </span>
        </div>
      </div>

      <div class="p-5 rounded-2xl border bg-indigo-600/10 border-indigo-500/50 shadow-lg">
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Turmas Listadas</span>
          <div class="w-9 h-9 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center">
            <i class="fa-solid fa-layer-group text-sm"></i>
          </div>
        </div>
        <div class="text-2xl font-bold text-slate-900 dark:text-white mt-3">{{ groupedSchedules.length }}</div>
      </div>

      <button
        type="button"
        @click="selectedDay = selectedDay === 'NO_SCHEDULE' ? 'ALL' : 'NO_SCHEDULE'"
        :class="[
          'p-5 rounded-2xl border shadow-lg text-left transition-all',
          unscheduledGroupsCount > 0
            ? 'bg-amber-500/10 border-amber-500/50 hover:bg-amber-500/15'
            : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800'
        ]"
      >
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Turmas Sem Horário</span>
          <div
            :class="[
              'w-9 h-9 rounded-xl flex items-center justify-center',
              unscheduledGroupsCount > 0
                ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
                : 'bg-slate-200/70 dark:bg-slate-800 text-slate-500'
            ]"
          >
            <i class="fa-solid fa-calendar-xmark text-sm"></i>
          </div>
        </div>
        <div class="flex items-baseline justify-between gap-2 mt-3">
          <span
            :class="[
              'text-2xl font-bold',
              unscheduledGroupsCount > 0
                ? 'text-amber-700 dark:text-amber-300'
                : 'text-slate-900 dark:text-white'
            ]"
          >
            {{ unscheduledGroupsCount }}
          </span>
          <span v-if="unscheduledGroupsCount > 0" class="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
            {{ selectedDay === 'NO_SCHEDULE' ? 'A filtrar' : 'Clique para filtrar' }}
          </span>
        </div>
      </button>
    </div>

    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xl space-y-4">
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div class="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            v-for="tab in dayTabs"
            :key="tab.key"
            type="button"
            @click="selectedDay = tab.key"
            :title="tab.full"
            :class="[
              'px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 border',
              selectedDay === tab.key
                ? tab.key === 'NO_SCHEDULE'
                  ? 'bg-amber-600 text-white border-amber-600 shadow-md shadow-amber-600/20'
                  : 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-600/20'
                : tab.key === 'NO_SCHEDULE' && unscheduledGroupsCount > 0
                  ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/40 hover:bg-amber-500/20'
                  : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800/70'
            ]"
          >
            <span>{{ tab.short }}</span>
            <span
              v-if="tab.key === 'NO_SCHEDULE' && unscheduledGroupsCount > 0"
              class="ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] bg-black/15 dark:bg-white/15"
            >
              {{ unscheduledGroupsCount }}
            </span>
          </button>
        </div>

        <div class="w-full md:w-64 shrink-0">
          <Select
            v-model="selectedYearFilter"
            :options="yearStore.years"
            optionLabel="name"
            optionValue="id"
            placeholder="Ano Lectivo"
            showClear
            filter
            class="w-full text-xs"
          />
        </div>
      </div>

      <div class="relative flex-1 w-full">
        <i class="fa-solid fa-magnifying-glass absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 text-sm"></i>
        <input
          v-model="searchQuery"
          type="text"
          placeholder="Pesquisar por turma, sala, turno, disciplina, professor ou dia..."
          class="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-11 pr-4 py-3 text-sm text-slate-900 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
        />
      </div>
    </div>

    <div v-if="(scheduleStore.isLoading && !scheduleStore.schedules.length)" class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center text-slate-400 shadow-xl">
      <i class="fa-solid fa-spinner animate-spin text-2xl mb-2"></i>
      <p class="text-xs">A carregar horários...</p>
    </div>

    <div v-else-if="groupedSchedules.length === 0" class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center text-slate-400 dark:text-slate-500 shadow-xl space-y-3">
      <i class="fa-solid fa-folder-open text-2xl opacity-40"></i>
      <p class="text-xs">Nenhum registo encontrado.</p>
      <button
        v-if="selectedDay !== 'ALL' || searchQuery.trim() !== ''"
        type="button"
        @click="resetFilters"
        class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 transition-colors"
      >
        <i class="fa-solid fa-rotate-left text-[11px]"></i>
        <span>Limpar filtros</span>
      </button>
    </div>

    <div v-else class="space-y-4">
      <div
        v-for="group in groupedSchedules"
        :key="group.key"
        :class="[
          'bg-white dark:bg-slate-900 border rounded-3xl shadow-xl overflow-hidden',
          !group.hasSchedule
            ? 'border-amber-500/50 dark:border-amber-500/40'
            : 'border-slate-200 dark:border-slate-800'
        ]"
      >
        <div
          :class="[
            'px-5 py-3.5 flex items-center justify-between gap-3 flex-wrap',
            !group.hasSchedule
              ? 'bg-amber-500/10 dark:bg-amber-500/10'
              : 'bg-slate-50 dark:bg-slate-950/40',
            isGroupExpanded(group.key) ? 'border-b border-slate-200 dark:border-slate-800' : ''
          ]"
        >
          <div class="flex items-center gap-2.5 min-w-0 flex-wrap">
            <span
              :class="[
                'w-7 h-7 rounded-lg flex items-center justify-center shrink-0',
                !group.hasSchedule
                  ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                  : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
              ]"
            >
              <i :class="['fa-solid text-xs', !group.hasSchedule ? 'fa-triangle-exclamation' : 'fa-users-rectangle']"></i>
            </span>
            <span class="font-bold text-slate-900 dark:text-white text-sm">
              {{ group.title }}
            </span>

            <span
              v-if="!group.hasSchedule"
              class="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30"
            >
              Sem horário
            </span>
            <span
              v-else
              class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-400"
            >
              {{ getScheduledDaysCount(group) }} {{ getScheduledDaysCount(group) === 1 ? 'dia de aula' : 'dias de aulas' }}
            </span>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <button
              v-if="!group.hasSchedule && p('schedules.create') && group.groupconfigId != null"
              type="button"
              @click="openCreateModal(group.groupconfigId, group.groupconfig?.school_id ?? null)"
              class="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white shadow-sm transition-colors"
            >
              <i class="fa-solid fa-plus text-[11px]"></i>
              <span>Criar horário</span>
            </button>

            <button
              type="button"
              @click="toggleGroup(group.key)"
              :aria-expanded="isGroupExpanded(group.key)"
              class="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <i :class="['fa-solid text-xs', isGroupExpanded(group.key) ? 'fa-chevron-up' : 'fa-chevron-down']"></i>
              <span>{{ isGroupExpanded(group.key) ? 'Ocultar' : 'Expandir' }}</span>
            </button>
          </div>
        </div>

        <div v-show="isGroupExpanded(group.key)" class="overflow-x-auto">
          <table class="w-full min-w-[68rem] border-collapse text-left">
            <thead>
              <tr class="bg-slate-50/80 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800">
                <th class="p-4 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 border-r border-slate-200 dark:border-slate-800 w-64 align-middle">
                  Turma / Sala / Turno
                </th>
                <th
                  v-for="day in visibleDays"
                  :key="day.key"
                  class="p-3.5 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 border-r last:border-r-0 border-slate-200 dark:border-slate-800 text-center"
                >
                  <div class="flex items-center justify-center gap-1.5">
                    <span>{{ day.short }}</span>
                    <span class="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                      {{ group.byDay[day.key].length }}
                    </span>
                  </div>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr class="align-top">
                <td class="p-4 border-r border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-950/20">
                  <div class="text-sm font-bold text-slate-900 dark:text-white">
                    {{ group.title }}
                  </div>
                  <div class="text-xs text-slate-500 dark:text-slate-400 mt-1.5 space-y-1">
                    <div>
                      <span class="font-semibold text-slate-700 dark:text-slate-300">Sala:</span>
                      {{ group.roomName }}
                    </div>
                    <div>
                      <span class="font-semibold text-slate-700 dark:text-slate-300">Turno:</span>
                      {{ group.periodName }}
                    </div>
                  </div>
                  <button
                    v-if="p('schedules.create') && group.groupconfigId != null"
                    type="button"
                    @click="openCreateModal(group.groupconfigId, group.groupconfig?.school_id ?? null)"
                    class="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold border border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 transition-colors"
                  >
                    <i class="fa-solid fa-plus text-[10px]"></i>
                    <span>Novo na turma</span>
                  </button>
                </td>

                <td
                  v-for="day in visibleDays"
                  :key="day.key"
                  class="p-2.5 border-r last:border-r-0 border-slate-200 dark:border-slate-800 min-w-[11rem]"
                >
                  <div class="space-y-2">
                    <div
                      v-for="item in (group.byDay[day.key] as any)"
                      :key="item.id"
                      :class="[
                        'p-2.5 rounded-2xl border space-y-1',
                        isIntervalItem(item)
                          ? 'border-amber-500/30 bg-amber-500/10 dark:bg-amber-500/10'
                          : 'border-indigo-500/25 bg-indigo-500/5 dark:bg-indigo-500/10'
                      ]"
                    >
                      <div class="flex items-center justify-between gap-1">
                        <span
                          :class="[
                            'text-[11px] font-bold',
                            isIntervalItem(item)
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-indigo-600 dark:text-indigo-400'
                          ]"
                        >
                          {{ item.start_time }} - {{ item.end_time }}
                        </span>
                        <div class="flex items-center gap-1" v-if="(showDuplicateButton && p('schedules.create')) || p('schedules.update') || p('schedules.delete')">
                          <button
                            v-if="showDuplicateButton && p('schedules.create')"
                            type="button"
                            @click="openDuplicateModal(item)"
                            title="Duplicar horário"
                            class="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                          >
                            <i class="fa-solid fa-copy text-[10px]"></i>
                          </button>
                          <button
                            v-if="p('schedules.update')"
                            type="button"
                            @click="openEditModal(item)"
                            title="Editar"
                            class="w-6 h-6 rounded-lg bg-indigo-100 dark:bg-indigo-900/60 text-indigo-600 dark:text-indigo-300 flex items-center justify-center hover:bg-indigo-200 dark:hover:bg-indigo-800/60 transition-colors"
                          >
                            <i class="fa-solid fa-pen-to-square text-[10px]"></i>
                          </button>
                          <button
                            v-if="p('schedules.delete')"
                            type="button"
                            @click="confirmDeleteSchedule(item)"
                            title="Eliminar"
                            class="w-6 h-6 rounded-lg bg-red-100 dark:bg-red-900/60 text-red-600 dark:text-red-300 flex items-center justify-center hover:bg-red-200 dark:hover:bg-red-800/60 transition-colors"
                          >
                            <i class="fa-solid fa-trash text-[10px]"></i>
                          </button>
                        </div>
                      </div>

                      <div class="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                        {{ item.subject?.name || '-' }}
                      </div>

                      <div v-if="!isIntervalItem(item) && getTeacherName(item)" class="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                        {{ getTeacherName(item) }}
                      </div>
                    </div>

                    <div
                      v-if="group.byDay[day.key].length === 0"
                      class="py-6 text-center text-[11px] text-slate-400 dark:text-slate-600"
                    >
                      Sem aulas
                    </div>

                    <button
                      v-if="p('schedules.create') && group.groupconfigId != null"
                      type="button"
                      @click="openCreateModal(group.groupconfigId, group.groupconfig?.school_id ?? null, day.key)"
                      class="w-full py-1.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                    >
                      <i class="fa-solid fa-plus text-[10px] mr-1"></i>
                      <span>{{ day.short }}</span>
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <SchedulessFormView
      :is-open="isModalOpen"
      :is-editing="isEditing"
      :initial-data="formData"
      @close="closeModal"
      @saved="handleSaved"
    />

    <ConfirmDeleteModal
      :is-open="isDeleteModalOpen"
      title="Eliminar Horário"
      :message="`Tem certeza de que deseja eliminar o horário de <span class='font-semibold text-slate-800 dark:text-slate-200'>&quot;${scheduleToDeleteName}&quot;</span>?`"
      :is-deleting="isDeleting"
      @close="closeDeleteModal"
      @confirm="handleDelete"
    />
  </div>
</template>
<style scoped>
  @import '../../mobile.css';
</style>