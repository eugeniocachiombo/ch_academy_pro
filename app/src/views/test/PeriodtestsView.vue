<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { usePeriodtestStore, type Periodtest, type PeriodtestPayload } from '@/stores/periodtest.store'
import { showNotification } from '@/services/general_service'
import PeriodtestsFormView from './PeriodtestsFormView.vue'
import ConfirmDeleteModal from '@/components/shared/ConfirmDeleteModal.vue'
import { useAuthStore } from '@/stores/auth.store'

import DataTable from 'primevue/datatable'
import Column from 'primevue/column'

const periodtestStore = usePeriodtestStore()
const authStore = useAuthStore()

const p = (name: string) => authStore.getPermition(name)

const searchQuery = ref('')
const isModalOpen = ref(false)
const isEditing = ref(false)
const selectedPeriodtest = ref<Periodtest | null>(null)
const formData = ref<(PeriodtestPayload & { id?: number }) | null>(null)

const isDeleteModalOpen = ref(false)
const periodtestToDeleteId = ref<number | null>(null)
const periodtestToDeleteName = ref('')
const isDeleting = ref(false)

onMounted(async () => {
  try {
    await periodtestStore.list()
  } catch {}
})

const totalCount = computed(() => periodtestStore.periodtests.filter((item: any) => item != null).length)

const filteredPeriodtests = computed(() => {
  return periodtestStore.periodtests.filter((item: any) => {
    if (!item) return false
    return !searchQuery.value || item.name?.toLowerCase().includes(searchQuery.value.toLowerCase())
  })
})

const formatDate = (dateStr?: string | null) => {
  if (!dateStr) return '-'
  try {
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return dateStr.split('T')[0]
    return d.toLocaleDateString('pt-PT')
  } catch {
    return dateStr
  }
}

const openCreateModal = () => {
  if (!p('periodtests.create')) return
  isEditing.value = false
  selectedPeriodtest.value = null
  formData.value = {
    name: '',
    school_id: null,
    year_id: 0,
    periodstudy_id: 0,
    startdate: '',
    enddate: '',
    testtype_id: null
  }
  isModalOpen.value = true
}

const openEditModal = (periodtest: Periodtest) => {
  if (!p('periodtests.update')) return
  isEditing.value = true
  selectedPeriodtest.value = periodtest
  formData.value = {
    id: periodtest.id,
    name: periodtest.name,
    school_id: periodtest.school_id,
    year_id: periodtest.year_id,
    periodstudy_id: periodtest.periodstudy_id,
    startdate: periodtest.startdate || '',
    enddate: periodtest.enddate || '',
    testtype_id: periodtest.testtype_id ?? null
  }
  isModalOpen.value = true
}

const closeModal = () => {
  isModalOpen.value = false
  selectedPeriodtest.value = null
  formData.value = null
  periodtestStore.clearError()
}

const handleSaved = async () => {
  await periodtestStore.list()
  closeModal()
  showNotification('Período de prova guardado com sucesso.', 'success')
}

const confirmDeletePeriodtest = (periodtest: Periodtest) => {
  if (!p('periodtests.delete')) return
  periodtestToDeleteId.value = periodtest.id
  periodtestToDeleteName.value = periodtest.name
  isDeleteModalOpen.value = true
}

const closeDeleteModal = () => {
  if (isDeleting.value) return
  isDeleteModalOpen.value = false
  periodtestToDeleteId.value = null
  periodtestToDeleteName.value = ''
}

const handleDelete = async () => {
  if (!periodtestToDeleteId.value) return
  isDeleting.value = true

  try {
    await periodtestStore.remove(periodtestToDeleteId.value)
    await periodtestStore.list()

    isDeleteModalOpen.value = false
    periodtestToDeleteId.value = null
    periodtestToDeleteName.value = ''

    showNotification('Período de prova eliminado com sucesso.', 'success')
  } catch (err: any) {
    const errorMsg = periodtestStore.error || err.message || 'Erro ao eliminar período de prova.'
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
          Períodos de Prova
        </h1>
        <p class="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Gira os períodos de prova da instituição.
        </p>
      </div>
      <button
        v-if="p('periodtests.create')"
        @click="openCreateModal"
        class="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold shadow-xl shadow-indigo-600/25 transition-all active:scale-95"
      >
        <i class="fa-solid fa-plus-circle text-sm"></i>
        <span>Novo Período de Prova</span>
      </button>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div class="p-5 rounded-2xl border bg-indigo-600/10 border-indigo-500/50 shadow-lg">
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total de Períodos de Prova</span>
          <div class="w-9 h-9 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center">
            <i class="fa-solid fa-calendar-check text-sm"></i>
          </div>
        </div>
        <div class="text-2xl font-bold text-slate-900 dark:text-white mt-3">{{ totalCount }}</div>
      </div>
    </div>

    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xl flex items-center gap-4">
      <div class="relative flex-1 w-full">
        <i class="fa-solid fa-magnifying-glass absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 text-sm"></i>
        <input
          v-model="searchQuery"
          type="text"
          placeholder="Pesquisar por período de prova..."
          class="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-11 pr-4 py-3 text-sm text-slate-900 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
        />
      </div>
    </div>

    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl overflow-hidden">
      <DataTable
        class="custom-datatable"
        :value="filteredPeriodtests"
        :loading="periodtestStore.isLoading"
        paginator
        :rows="10"
        tableStyle="min-width: 50rem"
      >
        <template #empty>
          <div class="py-12 text-center text-slate-400 dark:text-slate-500">
            <i class="fa-solid fa-folder-open text-2xl mb-2 opacity-40"></i>
            <p class="text-xs">Nenhum registo encontrado.</p>
          </div>
        </template>
        <Column field="id" header="ID" sortable style="width: 10%">
          <template #body="slotProps">
            <span class="font-mono text-xs text-slate-500">#{{ slotProps.data.id }}</span>
          </template>
        </Column>
        <Column field="name" header="Período de Prova" sortable style="width: 30%">
          <template #body="slotProps">
            <div class="flex items-center gap-2.5">
              <div class="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 flex items-center justify-center shrink-0">
                <i class="fa-solid fa-calendar-check text-xs"></i>
              </div>
              <span class="font-semibold text-slate-900 dark:text-white text-sm">{{ slotProps.data.name }}</span>
            </div>
          </template>
        </Column>
        <Column field="startdate" header="Data de Início" sortable style="width: 20%">
          <template #body="slotProps">
            <span class="text-xs font-medium text-slate-600 dark:text-slate-300">{{ formatDate(slotProps.data.startdate) }}</span>
          </template>
        </Column>
        <Column field="enddate" header="Data de Fim" sortable style="width: 20%">
          <template #body="slotProps">
            <span class="text-xs font-medium text-slate-600 dark:text-slate-300">{{ formatDate(slotProps.data.enddate) }}</span>
          </template>
        </Column>
        <Column header="Acções" style="width: 20%">
          <template #body="slotProps">
            <div class="flex items-center gap-1.5" v-if="p('periodtests.update') || p('periodtests.delete')">
              <button
                v-if="p('periodtests.update')"
                @click="openEditModal(slotProps.data)"
                class="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 flex items-center justify-center transition-colors hover:bg-indigo-100 dark:hover:bg-indigo-900/50"
              >
                <i class="fa-solid fa-pen-to-square text-xs"></i>
              </button>
              <button
                v-if="p('periodtests.delete')"
                @click="confirmDeletePeriodtest(slotProps.data)"
                class="w-8 h-8 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-600 flex items-center justify-center transition-colors hover:bg-red-100 dark:hover:bg-red-900/50"
              >
                <i class="fa-solid fa-trash text-xs"></i>
              </button>
            </div>
          </template>
        </Column>
      </DataTable>
    </div>

    <PeriodtestsFormView
      :is-open="isModalOpen"
      :is-editing="isEditing"
      :is-loading="periodtestStore.isLoading"
      :initial-data="formData"
      @close="closeModal"
      @saved="handleSaved"
    />

    <ConfirmDeleteModal
      :is-open="isDeleteModalOpen"
      title="Eliminar Período de Prova"
      :message="`Tem certeza de que deseja eliminar permanentemente o período de prova <span class='font-semibold text-slate-800 dark:text-slate-200'>&quot;${periodtestToDeleteName}&quot;</span>? Esta acção não pode ser desfeita.`"
      :is-deleting="isDeleting"
      @close="closeDeleteModal"
      @confirm="handleDelete"
    />
  </div>
</template>
<style scoped>
  @import '../../mobile.css';
</style>