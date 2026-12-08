<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useYearStore, type Year, type YearPayload } from '@/stores/year.store'
import { showNotification } from '@/services/general_service'
import YearsFormView from './YearsFormView.vue'
import ConfirmDeleteModal from '@/components/shared/ConfirmDeleteModal.vue'
import ConfirmAcceptModal from '@/components/shared/ConfirmAcceptModal.vue'
import { useAuthStore } from '@/stores/auth.store'

import DataTable from 'primevue/datatable'
import Column from 'primevue/column'

const yearStore = useYearStore()
const authStore = useAuthStore()

const p = (name: string) => authStore.getPermition(name)

const searchQuery = ref('')
const isModalOpen = ref(false)
const isEditing = ref(false)
const selectedYear = ref<Year | null>(null)
const formData = ref<(YearPayload & { id?: number }) | null>(null)

const isConfirmModalOpen = ref(false)
const confirmActionType = ref<'delete' | 'toggle'>('delete')
const targetYear = ref<Year | null>(null)
const confirmTitle = ref('')
const confirmMessage = ref('')
const isProcessingConfirm = ref(false)

onMounted(async () => {
  try {
    await yearStore.list()
  } catch {}
})

const totalCount = computed(() => yearStore.years.filter((y: any) => y != null).length)

const filteredYears = computed(() => {
  return yearStore.years.filter((y: any) => {
    if (!y) return false
    return !searchQuery.value || y.name?.toLowerCase().includes(searchQuery.value.toLowerCase())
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

const confirmToggleCurrent = (year: Year) => {
  if (!p('years.update') || isProcessingConfirm.value) return
  const nextState = !year.isCurrent
  confirmActionType.value = 'toggle'
  targetYear.value = year
  confirmTitle.value = nextState ? 'Activar Ano Lectivo' : 'Desactivar Ano Lectivo'
  confirmMessage.value = `Tem certeza de que deseja ${nextState ? 'activar' : 'desactivar'} o ano lectivo <span class='font-semibold text-slate-800 dark:text-slate-200'>&quot;${year.name}&quot;</span>?`
  isConfirmModalOpen.value = true
}

const confirmDeleteYear = (year: Year) => {
  if (!p('years.delete') || isProcessingConfirm.value) return
  confirmActionType.value = 'delete'
  targetYear.value = year
  confirmTitle.value = 'Eliminar Ano Lectivo'
  confirmMessage.value = `Tem certeza de que deseja eliminar permanentemente o ano lectivo <span class='font-semibold text-slate-800 dark:text-slate-200'>&quot;${year.name}&quot;</span>? Esta acção não pode ser desfeita.`
  isConfirmModalOpen.value = true
}

const closeConfirmModal = () => {
  if (isProcessingConfirm.value) return
  isConfirmModalOpen.value = false
  targetYear.value = null
}

const handleConfirmAction = async () => {
  if (!targetYear.value || isProcessingConfirm.value) return
  isProcessingConfirm.value = true

  const currentTarget = targetYear.value

  try {
    if (confirmActionType.value === 'toggle') {
      const nextState = !currentTarget.isCurrent
      await yearStore.update(currentTarget.id, { isCurrent: nextState })
      await yearStore.list()
      showNotification(
        nextState ? 'Ano lectivo activado com sucesso.' : 'Ano lectivo desactivado com sucesso.',
        'success'
      )
    } else {
      await yearStore.remove(currentTarget.id)
      await yearStore.list()
      showNotification('Ano lectivo eliminado com sucesso.', 'success')
    }

    isConfirmModalOpen.value = false
    targetYear.value = null
  } catch (err: any) {
    const fallbackError =
      confirmActionType.value === 'toggle'
        ? 'Erro ao alterar o estado do ano lectivo.'
        : 'Erro ao eliminar ano lectivo.'
    const errorMsg = yearStore.error || err.message || fallbackError
    showNotification(errorMsg, 'error')
  } finally {
    isProcessingConfirm.value = false
  }
}

const openCreateModal = () => {
  if (!p('years.create')) return
  isEditing.value = false
  selectedYear.value = null
  formData.value = { name: '', school_id: null, isCurrent: false, startdate: '', enddate: '' }
  isModalOpen.value = true
}

const openEditModal = (year: Year) => {
  if (!p('years.update')) return
  isEditing.value = true
  selectedYear.value = year
  formData.value = {
    id: year.id,
    name: year.name,
    startdate: year.startdate || '',
    enddate: year.enddate || '',
    isCurrent: year.isCurrent,
    school_id: year.school_id,
  }
  isModalOpen.value = true
}

const closeModal = () => {
  isModalOpen.value = false
  selectedYear.value = null
  formData.value = null
  yearStore.clearError()
}

const handleSaved = async () => {
  await yearStore.list()
  closeModal()
  showNotification('Ano lectivo guardado com sucesso.', 'success')
}
</script>

<template>
  <div class="p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h1 class="text-2xl lg:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          Anos Lectivos
        </h1>
        <p class="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Gira os anos lectivos da instituição.
        </p>
      </div>
      <button
        v-if="p('years.create')"
        @click="openCreateModal"
        class="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold shadow-xl shadow-indigo-600/25 transition-all active:scale-95"
      >
        <i class="fa-solid fa-plus-circle text-sm"></i>
        <span>Novo Ano Lectivo</span>
      </button>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div class="p-5 rounded-2xl border bg-indigo-600/10 border-indigo-500/50 shadow-lg">
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total de Anos Lectivos</span>
          <div class="w-9 h-9 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center">
            <i class="fa-solid fa-calendar text-sm"></i>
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
          placeholder="Pesquisar por ano lectivo..."
          class="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-11 pr-4 py-3 text-sm text-slate-900 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
        />
      </div>
    </div>

    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl overflow-hidden">
      <DataTable
        class="custom-datatable"
        :value="filteredYears"
        :loading="yearStore.isLoading"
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
        <Column field="name" header="Ano Lectivo" sortable style="width: 25%">
          <template #body="slotProps">
            <div class="flex items-center gap-2.5">
              <div class="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 flex items-center justify-center shrink-0">
                <i class="fa-solid fa-calendar-days text-xs"></i>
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
        <Column field="isCurrent" header="Estado" sortable style="width: 15%">
          <template #body="slotProps">
            <span
              v-if="slotProps.data.isCurrent"
              class="inline-flex items-center gap-1.5 px-3 py-1 text-xs rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold border border-emerald-500/20"
            >
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              Actual
            </span>
            <span
              v-else
              class="inline-flex items-center gap-1.5 px-3 py-1 text-xs rounded-full bg-slate-500/10 text-slate-500 dark:text-slate-400 font-semibold border border-slate-500/20"
            >
              <span class="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
              Inactivo
            </span>
          </template>
        </Column>
        <Column header="Acções" style="width: 10%">
          <template #body="slotProps">
            <div class="flex items-center gap-1.5" v-if="p('years.update') || p('years.delete')">
              <button
                v-if="p('years.update')"
                type="button"
                @click.stop="confirmToggleCurrent(slotProps.data)"
                :disabled="isProcessingConfirm && targetYear?.id === slotProps.data.id"
                :title="slotProps.data.isCurrent ? 'Desactivar ano lectivo' : 'Activar ano lectivo'"
                :class="[
                  'w-8 h-8 rounded-xl flex items-center justify-center transition-colors disabled:opacity-50',
                  slotProps.data.isCurrent
                    ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                    : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                ]"
              >
                <i
                  v-if="isProcessingConfirm && targetYear?.id === slotProps.data.id && confirmActionType === 'toggle'"
                  class="fa-solid fa-spinner animate-spin text-xs"
                ></i>
                <i
                  v-else
                  :class="['fa-solid text-xs', slotProps.data.isCurrent ? 'fa-toggle-on' : 'fa-toggle-off']"
                ></i>
              </button>
              <button
                v-if="p('years.update')"
                type="button"
                @click.stop="openEditModal(slotProps.data)"
                title="Editar ano lectivo"
                class="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 flex items-center justify-center transition-colors hover:bg-indigo-100 dark:hover:bg-indigo-900/50"
              >
                <i class="fa-solid fa-pen-to-square text-xs"></i>
              </button>
              <button
                v-if="p('years.delete')"
                type="button"
                @click.stop="confirmDeleteYear(slotProps.data)"
                title="Eliminar ano lectivo"
                class="w-8 h-8 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-600 flex items-center justify-center transition-colors hover:bg-red-100 dark:hover:bg-red-900/50"
              >
                <i class="fa-solid fa-trash text-xs"></i>
              </button>
            </div>
          </template>
        </Column>
      </DataTable>
    </div>

    <YearsFormView
      :is-open="isModalOpen"
      :is-editing="isEditing"
      :is-loading="yearStore.isLoading"
      :initial-data="formData"
      @close="closeModal"
      @saved="handleSaved"
    />

    <ConfirmDeleteModal
      :is-open="isConfirmModalOpen"
      :title="confirmTitle"
      :message="confirmMessage"
      :is-deleting="isProcessingConfirm"
      @close="closeConfirmModal"
      @confirm="handleConfirmAction"
    />

    <ConfirmAcceptModal
      :is-open="isConfirmModalOpen && confirmActionType === 'toggle'"
      :title="confirmTitle"
      :message="confirmMessage"
      :confirm-text="targetYear?.isCurrent ? 'Sim, desactivar' : 'Sim, activar'"
      loading-text="A actualizar..."
      :variant="targetYear?.isCurrent ? 'amber' : 'emerald'"
      :is-loading="isProcessingConfirm"
      @close="closeConfirmModal"
      @confirm="handleConfirmAction"
    />
  </div>
</template>
<style scoped>
  @import '../../mobile.css';
</style>