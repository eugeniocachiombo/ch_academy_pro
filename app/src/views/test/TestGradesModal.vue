<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useTestListStore, type TestList } from '@/stores/test_list.store'
import { useStudentStore } from '@/stores/student.store'
import { useRegisterStore } from '@/stores/register.store'
import { useAuthStore } from '@/stores/auth.store'
import { showNotification } from '@/services/general_service'

const props = defineProps<{
  isOpen: boolean
  test: any | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'saved'): void
}>()

const testListStore = useTestListStore()
const studentStore = useStudentStore()
const registerStore = useRegisterStore()
const authStore = useAuthStore()

interface GradeRow {
  student_id: number
  student_name: string
  processnum?: string | number
  existing_id?: number
  score: string | number
}

const rows = ref<GradeRow[]>([])
const studentSearch = ref('')
const saving = ref(false)

const getStudentDisplayName = (student: any): string => {
  const person = student?.user?.person || student?.person
  if (person?.firstname) {
    return [person.firstname, person.middlename, person.lastname].filter(Boolean).join(' ')
  }
  return student?.user?.name || student?.name || `Aluno #${student?.id}`
}

const buildRows = () => {
  if (!props.test) {
    rows.value = []
    return
  }

  const testId = Number(props.test.id)
  const groupconfigId = Number(props.test.groupconfig_id)
  const yearId = Number(props.test.year_id)

  const registers = (registerStore.registers || []).filter((reg: any) => {
    const regGroup = Number(reg.groupconfig_id ?? reg.groupconfig?.id)
    const regYear = Number(reg.year_id ?? reg.year?.id)
    const matchesGroup = groupconfigId ? regGroup === groupconfigId : true
    const matchesYear = yearId ? regYear === yearId : true
    return matchesGroup && matchesYear
  })

  const enrolledStudentIds = new Set<number>(
    registers.map((r: any) => Number(r.student_id ?? r.student?.id)).filter(Boolean)
  )

  const existingEntries = (testListStore.testLists || []).filter(
    (tl: any) => Number(tl.test_id) === testId
  )

  const existingByStudentId = new Map<number, TestList>()
  for (const entry of existingEntries) {
    existingByStudentId.set(Number(entry.student_id), entry)
  }

  for (const sid of existingByStudentId.keys()) {
    enrolledStudentIds.add(sid)
  }

  const studentsList = (studentStore.students || []).filter((s: any) =>
    enrolledStudentIds.has(Number(s?.id))
  )

  const mapped: GradeRow[] = studentsList.map((st: any) => {
    const sid = Number(st.id)
    const existing = existingByStudentId.get(sid)
    return {
      student_id: sid,
      student_name: getStudentDisplayName(st),
      processnum: st.processnum,
      existing_id: existing ? Number(existing.id) : undefined,
      score: existing != null && existing.score != null ? Number(existing.score) : ''
    }
  })

  mapped.sort((a, b) => a.student_name.localeCompare(b.student_name, 'pt-PT'))
  rows.value = mapped
}

watch(
  () => [props.isOpen, props.test, testListStore.testLists, studentStore.students, registerStore.registers],
  ([open]) => {
    if (open) {
      buildRows()
    }
  },
  { immediate: true }
)

const filteredRows = computed(() => {
  const term = studentSearch.value.trim().toLowerCase()
  if (!term) return rows.value
  return rows.value.filter(
    (r) =>
      r.student_name.toLowerCase().includes(term) ||
      String(r.processnum ?? '').toLowerCase().includes(term)
  )
})

const filledCount = computed(() => {
  return rows.value.filter((r) => r.score !== '' && r.score !== null && !Number.isNaN(Number(r.score))).length
})

const averageScore = computed(() => {
  const numericScores = rows.value
    .filter((r) => r.score !== '' && r.score !== null && !Number.isNaN(Number(r.score)))
    .map((r) => Number(r.score))
  if (!numericScores.length) return '-'
  const avg = numericScores.reduce((acc, v) => acc + v, 0) / numericScores.length
  return avg.toFixed(2)
})

const saveAllGrades = async () => {
  if (!props.test || saving.value) return
  saving.value = true

  const testId = Number(props.test.id)
  const schoolId = props.test.school_id ?? (authStore.currentUser?.school_id ? Number(authStore.currentUser.school_id) : null)
  const maxVal = props.test.max_value != null && props.test.max_value !== '' ? Number(props.test.max_value) : null

  try {
    for (const row of rows.value) {
      const hasScore = row.score !== '' && row.score !== null && !Number.isNaN(Number(row.score))
      const numericScore = hasScore ? Number(row.score) : null

      if (hasScore && numericScore !== null) {
        if (numericScore < 0) {
          showNotification(`A nota de ${row.student_name} não pode ser negativa.`, 'error')
          saving.value = false
          return
        }
        if (maxVal !== null && numericScore > maxVal) {
          showNotification(`A nota de ${row.student_name} excede a cotação máxima (${maxVal}).`, 'error')
          saving.value = false
          return
        }
      }

      if (row.existing_id) {
        if (hasScore && numericScore !== null) {
          await testListStore.update(row.existing_id, {
            test_id: testId,
            student_id: row.student_id,
            score: numericScore,
            school_id: schoolId
          })
        } else {
          await testListStore.remove(row.existing_id)
        }
      } else if (hasScore && numericScore !== null) {
        await testListStore.create({
          test_id: testId,
          student_id: row.student_id,
          score: numericScore,
          school_id: schoolId
        })
      }
    }

    await testListStore.list()
    emit('saved')
  } catch (err: any) {
    showNotification(err?.message || 'Erro ao guardar as notas dos alunos.', 'error')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div
    v-if="isOpen && test"
    class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in"
    role="dialog"
    aria-modal="true"
  >
    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
      <div class="flex items-center justify-between px-6 py-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 shrink-0">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-indigo-600/10 border border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
            <i class="fa-solid fa-list-check"></i>
          </div>
          <div>
            <h3 class="font-bold text-slate-900 dark:text-white text-base">
              Lançar Notas — {{ test.name }}
            </h3>
            <p class="text-xs text-slate-500 dark:text-slate-400">
              Cotação máxima: <strong class="text-slate-700 dark:text-slate-200">{{ test.max_value ?? '-' }}</strong>
              • Lançadas: <strong class="text-indigo-600 dark:text-indigo-400">{{ filledCount }}/{{ rows.length }}</strong>
              • Média: <strong class="text-emerald-600 dark:text-emerald-400">{{ averageScore }}</strong>
            </p>
          </div>
        </div>
        <button
          type="button"
          @click="$emit('close')"
          :disabled="saving"
          class="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/50 text-slate-500 flex items-center justify-center transition-colors"
        >
          <i class="fa-solid fa-xmark text-sm"></i>
        </button>
      </div>

      <div class="px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
        <div class="relative">
          <i class="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
          <input
            v-model="studentSearch"
            type="text"
            placeholder="Filtrar aluno por nome ou nº de processo..."
            class="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      <div class="p-6 overflow-y-auto flex-1">
        <div v-if="!filteredRows.length" class="py-10 text-center text-slate-400 text-xs">
          Nenhum aluno encontrado para esta turma configurada e ano lectivo.
        </div>

        <div v-else class="divide-y divide-slate-100 dark:divide-slate-800/70">
          <div
            v-for="row in filteredRows"
            :key="row.student_id"
            class="py-3 flex items-center justify-between gap-4"
          >
            <div class="min-w-0">
              <div class="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {{ row.student_name }}
              </div>
              <div class="text-[11px] font-mono text-slate-400">
                Processo #{{ row.processnum ?? row.student_id }}
              </div>
            </div>

            <div class="flex items-center gap-2 shrink-0">
              <input
                v-model="row.score"
                type="number"
                step="0.01"
                min="0"
                :max="test.max_value ? Number(test.max_value) : undefined"
                placeholder="Nota"
                class="w-28 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-sm font-mono font-semibold text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>
        </div>
      </div>

      <div class="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 shrink-0">
        <button
          type="button"
          @click="$emit('close')"
          :disabled="saving"
          class="px-5 py-2.5 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/40 hover:bg-slate-200 transition-colors disabled:opacity-50"
        >
          Cancelar
        </button>
        <button
          type="button"
          @click="saveAllGrades"
          :disabled="saving || !rows.length"
          class="px-6 py-2.5 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg transition-all disabled:opacity-50 flex items-center gap-2"
        >
          <i v-if="saving" class="fa-solid fa-spinner animate-spin"></i>
          <span>{{ saving ? 'A guardar notas...' : 'Guardar Notas' }}</span>
        </button>
      </div>
    </div>
  </div>
</template>