<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import {
  usePeriodstudyStore,
  type Periodstudy,
  type PeriodstudyPayload
} from '@/stores/periodstudy.store'
import { showNotification } from '@/services/general_service'
import PeriodstudiesFormView from './PeriodstudiesFormView.vue'
import ConfirmAcceptModal from '@/components/shared/ConfirmAcceptModal.vue'
import ConfirmDeleteModal from '@/components/shared/ConfirmDeleteModal.vue'
import { useAuthStore } from '@/stores/auth.store'

import DataTable from 'primevue/datatable'
import Column from 'primevue/column'

const periodstudyStore = usePeriodstudyStore()
const authStore = useAuthStore()

const p = (name: string) => authStore.getPermition(name)

const searchQuery = ref('')
const isModalOpen = ref(false)
const isEditing = ref(false)
const selectedPeriodstudy = ref<Periodstudy | null>(null)
const formData = ref<(PeriodstudyPayload & { id?: number }) | null>(null)

const isToggleModalOpen = ref(false)
const periodstudyToToggle = ref<Periodstudy | null>(null)
const isToggling = ref(false)

const isDeleteModalOpen = ref(false)
const periodstudyToDeleteId = ref<number | null>(null)
const periodstudyToDeleteName = ref('')
const isDeleting = ref(false)

onMounted(async () => {
  try {
    await periodstudyStore.list()
  } catch {}
})

const totalCount = computed(
  () => periodstudyStore.periodstudies.filter((item: any) => item != null).length
)

const filteredPeriodstudies = computed(() => {
  return periodstudyStore.periodstudies.filter((item: any) => {
    if (!item) return false
    return (
      !searchQuery.value ||
      item.name?.toLowerCase().includes(searchQuery.value.toLowerCase())
    )
  })
})

const canModify = (item: Periodstudy) => item.editable !== false

const confirmToggleCurrent = (periodstudy: Periodstudy) => {
  if (!p('periodstudies.update') || isToggling.value) return
  periodstudyToToggle.value = periodstudy
  isToggleModalOpen.value = true
}

const closeToggleModal = () => {
  if (isToggling.value) return
  isToggleModalOpen.value = false
  periodstudyToToggle.value = null
}

const handleConfirmToggleCurrent = async () => {
  if (!periodstudyToToggle.value || !p('periodstudies.update') || isToggling.value) return
  const target = periodstudyToToggle.value
  isToggling.value = true
  try {
    const nextState = !target.isCurrent
    await periodstudyStore.update(target.id, { isCurrent: nextState })
    await periodstudyStore.list()
    isToggleModalOpen.value = false
    periodstudyToToggle.value = null
    showNotification(
      nextState ? 'Trimestre activado com sucesso.' : 'Trimestre desactivado com sucesso.',
      'success'
    )
  } catch (err: any) {
    const errorMsg =
      periodstudyStore.error || err.message || 'Erro ao alterar o estado do trimestre.'
    showNotification(errorMsg, 'error')
  } finally {
    isToggling.value = false
  }
}

const openCreateModal = () => {
  if (!p('periodstudies.create')) return
  isEditing.value = false
  selectedPeriodstudy.value = null
  formData.value = { name: '1º Trimestre', school_id: null, editable: true, isCurrent: false }
  isModalOpen.value = true
}

const openEditModal = (periodstudy: Periodstudy) => {
  if (!p('periodstudies.update')) return
  isEditing.value = true
  selectedPeriodstudy.value = periodstudy
  formData.value = {
    id: periodstudy.id,
    name: periodstudy.name,
    editable: periodstudy.editable ?? true,
    isCurrent: !!periodstudy.isCurrent,
    school_id: periodstudy.school_id,
  }
  isModalOpen.value = true
}

const closeModal = () => {
  isModalOpen.value = false
  selectedPeriodstudy.value = null
  formData.value = null
  periodstudyStore.clearError()
}

const handleSaved = async () => {
  await periodstudyStore.list()
  closeModal()
  showNotification('Trimestre guardado com sucesso.', 'success')
}

const confirmDeletePeriodstudy = (periodstudy: Periodstudy) => {
  if (!p('periodstudies.delete')) return
  periodstudyToDeleteId.value = periodstudy.id
  periodstudyToDeleteName.value = periodstudy.name
  isDeleteModalOpen.value = true
}

const closeDeleteModal = () => {
  if (isDeleting.value) return
  isDeleteModalOpen.value = false
  periodstudyToDeleteId.value = null
  periodstudyToDeleteName.value = ''
}

const handleDelete = async () => {
  if (!periodstudyToDeleteId.value) return
  isDeleting.value = true

  try {
    await periodstudyStore.remove(periodstudyToDeleteId.value)
    await periodstudyStore.list()

    isDeleteModalOpen.value = false
    periodstudyToDeleteId.value = null
    periodstudyToDeleteName.value = ''

    showNotification('Trimestre eliminado com sucesso.', 'success')
  } catch (err: any) {
    const errorMsg =
      periodstudyStore.error || err.message || 'Erro ao eliminar trimestre.'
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
          Trimestres
        </h1>
        <p class="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Gira os trimestres da instituição.
        </p>
      </div>
      <button
        v-if="p('periodstudies.create')"
        @click="openCreateModal"
        class="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold shadow-xl shadow-indigo-600/25 transition-all active:scale-95"
      >
        <i class="fa-solid fa-plus-circle text-sm"></i>
        <span>Novo Trimestre</span>
      </button>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div class="p-5 rounded-2xl border bg-indigo-600/10 border-indigo-500/50 shadow-lg">
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total de Trimestres</span>
          <div class="w-9 h-9 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center">
            <i class="fa-solid fa-layer-group text-sm"></i>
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
          placeholder="Pesquisar por trimestre..."
          class="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-11 pr-4 py-3 text-sm text-slate-900 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
        />
      </div>
    </div>

    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl overflow-hidden">
      <DataTable
        class="custom-datatable"
        :value="filteredPeriodstudies"
        :loading="periodstudyStore.isLoading"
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
        <Column field="name" header="Trimestre" sortable style="width: 50%">
          <template #body="slotProps">
            <div class="flex items-center gap-2.5">
              <div class="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 flex items-center justify-center shrink-0">
                <i class="fa-solid fa-layer-group text-xs"></i>
              </div>
              <span class="font-semibold text-slate-900 dark:text-white text-sm">{{ slotProps.data.name }}</span>
            </div>
          </template>
        </Column>
        <Column field="isCurrent" header="Estado" sortable style="width: 20%">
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
        <Column header="Acções" style="width: 20%">
          <template #body="slotProps">
            <div class="flex items-center gap-1.5">
              <button
                v-if="p('periodstudies.update')"
                type="button"
                @click.stop="confirmToggleCurrent(slotProps.data)"
                :disabled="isToggling && periodstudyToToggle?.id === slotProps.data.id"
                :title="slotProps.data.isCurrent ? 'Desactivar trimestre' : 'Activar trimestre'"
                :class="[
                  'w-8 h-8 rounded-xl flex items-center justify-center transition-colors disabled:opacity-50',
                  slotProps.data.isCurrent
                    ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                    : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                ]"
              >
                <i
                  v-if="isToggling && periodstudyToToggle?.id === slotProps.data.id"
                  class="fa-solid fa-spinner animate-spin text-xs"
                ></i>
                <i
                  v-else
                  :class="['fa-solid text-xs', slotProps.data.isCurrent ? 'fa-toggle-on' : 'fa-toggle-off']"
                ></i>
              </button>
              <button
                v-if="p('periodstudies.update') && canModify(slotProps.data)"
                type="button"
                @click.stop="openEditModal(slotProps.data)"
                title="Editar trimestre"
                class="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 flex items-center justify-center transition-colors hover:bg-indigo-100 dark:hover:bg-indigo-900/50"
              >
                <i class="fa-solid fa-pen-to-square text-xs"></i>
              </button>
              <button
                v-if="p('periodstudies.delete') && canModify(slotProps.data)"
                type="button"
                @click.stop="confirmDeletePeriodstudy(slotProps.data)"
                title="Eliminar trimestre"
                class="w-8 h-8 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-600 flex items-center justify-center transition-colors hover:bg-red-100 dark:hover:bg-red-900/50"
              >
                <i class="fa-solid fa-trash text-xs"></i>
              </button>
            </div>
          </template>
        </Column>
      </DataTable>
    </div>

    <PeriodstudiesFormView
      :is-open="isModalOpen"
      :is-editing="isEditing"
      :is-loading="periodstudyStore.isLoading"
      :initial-data="formData"
      @close="closeModal"
      @saved="handleSaved"
    />

    <ConfirmAcceptModal
      :is-open="isToggleModalOpen && !!periodstudyToToggle"
      :title="periodstudyToToggle?.isCurrent ? 'Desactivar Trimestre' : 'Activar Trimestre'"
      :message="`Tem certeza de que deseja ${periodstudyToToggle?.isCurrent ? 'desactivar' : 'activar'} o trimestre <span class='font-semibold text-slate-800 dark:text-slate-200'>&quot;${periodstudyToToggle?.name || ''}&quot;</span>?`"
      :confirm-text="periodstudyToToggle?.isCurrent ? 'Sim, desactivar' : 'Sim, activar'"
      loading-text="A actualizar..."
      :variant="periodstudyToToggle?.isCurrent ? 'amber' : 'emerald'"
      :is-loading="isToggling"
      @close="closeToggleModal"
      @confirm="handleConfirmToggleCurrent"
    />

    <ConfirmDeleteModal
      :is-open="isDeleteModalOpen"
      title="Eliminar Trimestre"
      :message="`Tem certeza de que deseja eliminar permanentemente o trimestre <span class='font-semibold text-slate-800 dark:text-slate-200'>&quot;${periodstudyToDeleteName}&quot;</span>? Esta acção não pode ser desfeita.`"
      :is-deleting="isDeleting"
      @close="closeDeleteModal"
      @confirm="handleDelete"
    />
  </div>
</template>
<style scoped>
  @import '../../mobile.css';
</style>