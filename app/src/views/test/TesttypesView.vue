<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useTesttypeStore, type Testtype, type TesttypePayload } from '@/stores/testtype.store'
import { showNotification } from '@/services/general_service'
import TesttypesFormView from './TesttypesFormView.vue'
import ConfirmDeleteModal from '@/components/shared/ConfirmDeleteModal.vue'
import { useAuthStore } from '@/stores/auth.store'

import DataTable from 'primevue/datatable'
import Column from 'primevue/column'

const testtypeStore = useTesttypeStore()
const authStore = useAuthStore()

const p = (name: string) => authStore.getPermition(name)

const searchQuery = ref('')
const isModalOpen = ref(false)
const isEditing = ref(false)
const selectedTesttype = ref<Testtype | null>(null)
const formData = ref<(TesttypePayload & { id?: number }) | null>(null)

const isDeleteModalOpen = ref(false)
const testtypeToDeleteId = ref<number | null>(null)
const testtypeToDeleteName = ref('')
const isDeleting = ref(false)

onMounted(async () => {
  try {
    await testtypeStore.list()
  } catch {}
})

const totalCount = computed(() => testtypeStore.testtypes.filter((item: any) => item != null).length)

const filteredTesttypes = computed(() => {
  return testtypeStore.testtypes.filter((item: any) => {
    if (!item) return false
    const q = searchQuery.value.toLowerCase()
    return !q || item.name?.toLowerCase().includes(q) || item.code?.toLowerCase().includes(q)
  })
})

const openCreateModal = () => {
  if (!p('testtypes.create')) return
  isEditing.value = false
  selectedTesttype.value = null
  formData.value = { code: '', name: '', school_id: null }
  isModalOpen.value = true
}

const openEditModal = (testtype: Testtype) => {
  if (!p('testtypes.update')) return
  isEditing.value = true
  selectedTesttype.value = testtype
  formData.value = {
    id: testtype.id,
    code: testtype.code,
    name: testtype.name,
    school_id: testtype.school_id
  }
  isModalOpen.value = true
}

const closeModal = () => {
  isModalOpen.value = false
  selectedTesttype.value = null
  formData.value = null
  testtypeStore.clearError()
}

const handleSaved = async () => {
  await testtypeStore.list()
  closeModal()
  showNotification('Tipo de prova guardado com sucesso.', 'success')
}

const confirmDeleteTesttype = (testtype: Testtype) => {
  if (!p('testtypes.delete')) return
  testtypeToDeleteId.value = testtype.id
  testtypeToDeleteName.value = testtype.name
  isDeleteModalOpen.value = true
}

const closeDeleteModal = () => {
  if (isDeleting.value) return
  isDeleteModalOpen.value = false
  testtypeToDeleteId.value = null
  testtypeToDeleteName.value = ''
}

const handleDelete = async () => {
  if (!testtypeToDeleteId.value) return
  isDeleting.value = true

  try {
    await testtypeStore.remove(testtypeToDeleteId.value)
    await testtypeStore.list()

    isDeleteModalOpen.value = false
    testtypeToDeleteId.value = null
    testtypeToDeleteName.value = ''

    showNotification('Tipo de prova eliminado com sucesso.', 'success')
  } catch (err: any) {
    const errorMsg = testtypeStore.error || err.message || 'Erro ao eliminar tipo de prova.'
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
          Tipos de Prova
        </h1>
        <p class="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Gira os tipos de prova da instituição.
        </p>
      </div>
      <button
        v-if="p('testtypes.create')"
        @click="openCreateModal"
        class="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold shadow-xl shadow-indigo-600/25 transition-all active:scale-95"
      >
        <i class="fa-solid fa-plus-circle text-sm"></i>
        <span>Novo Tipo de Prova</span>
      </button>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div class="p-5 rounded-2xl border bg-indigo-600/10 border-indigo-500/50 shadow-lg">
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total de Tipos de Prova</span>
          <div class="w-9 h-9 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center">
            <i class="fa-solid fa-file-lines text-sm"></i>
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
          placeholder="Pesquisar por código ou tipo de prova..."
          class="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-11 pr-4 py-3 text-sm text-slate-900 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
        />
      </div>
    </div>

    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl overflow-hidden">
      <DataTable
        class="custom-datatable"
        :value="filteredTesttypes"
        :loading="testtypeStore.isLoading"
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
        <Column field="code" header="Código" sortable style="width: 15%">
          <template #body="slotProps">
            <span class="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">{{ slotProps.data.code }}</span>
          </template>
        </Column>
        <Column field="name" header="Tipo de Prova" sortable style="width: 55%">
          <template #body="slotProps">
            <div class="flex items-center gap-2.5">
              <div class="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 flex items-center justify-center shrink-0">
                <i class="fa-solid fa-file-lines text-xs"></i>
              </div>
              <span class="font-semibold text-slate-900 dark:text-white text-sm">{{ slotProps.data.name }}</span>
            </div>
          </template>
        </Column>
        <Column header="Acções" style="width: 20%">
          <template #body="slotProps">
            <div class="flex items-center gap-1.5" v-if="p('testtypes.update') || p('testtypes.delete')">
              <button
                v-if="p('testtypes.update') && slotProps.data.editable"
                @click="openEditModal(slotProps.data)"
                class="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 flex items-center justify-center transition-colors hover:bg-indigo-100 dark:hover:bg-indigo-900/50"
              >
                <i class="fa-solid fa-pen-to-square text-xs"></i>
              </button>
              <button
                v-if="p('testtypes.delete') && slotProps.data.editable"
                @click="confirmDeleteTesttype(slotProps.data)"
                class="w-8 h-8 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-600 flex items-center justify-center transition-colors hover:bg-red-100 dark:hover:bg-red-900/50"
              >
                <i class="fa-solid fa-trash text-xs"></i>
              </button>
            </div>
          </template>
        </Column>
      </DataTable>
    </div>

    <TesttypesFormView
      :is-open="isModalOpen"
      :is-editing="isEditing"
      :is-loading="testtypeStore.isLoading"
      :initial-data="formData"
      @close="closeModal"
      @saved="handleSaved"
    />

    <ConfirmDeleteModal
      :is-open="isDeleteModalOpen"
      title="Eliminar Tipo de Prova"
      :message="`Tem certeza de que deseja eliminar permanentemente o tipo de prova <span class='font-semibold text-slate-800 dark:text-slate-200'>&quot;${testtypeToDeleteName}&quot;</span>? Esta acção não pode ser desfeita.`"
      :is-deleting="isDeleting"
      @close="closeDeleteModal"
      @confirm="handleDelete"
    />
  </div>
</template>
<style scoped>
  @import '../../mobile.css';
</style>