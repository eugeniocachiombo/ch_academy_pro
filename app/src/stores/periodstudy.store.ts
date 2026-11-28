import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api } from '@/services/api';
import cryptoService from '@/services/crypto.service';
import { handleError, type ParsedError } from '@/helpers/handle-error';

export interface Periodstudy {
  id: number;
  name: string;
  editable?: boolean | null;
  school_id: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface PeriodstudyPayload {
  name: string;
  editable?: boolean;
  school_id: number | null;
}

export const usePeriodstudyStore = defineStore('periodstudy', () => {
  const periodstudies = ref<Periodstudy[]>([]);
  const isLoading = ref<boolean>(false);
  const error = ref<string | null>(null);

  function clearError(): void {
    error.value = null;
  }

  async function list(): Promise<Periodstudy[]> {
    isLoading.value = true;
    error.value = null;
    try {
      const response = await api.get<Periodstudy[]>('/periodstudies');
      periodstudies.value = response.sort((a, b) => a.name > b.name);
      return response;
    } catch (err: any) {
      const parsed: ParsedError = handleError(err, 'Erro ao carregar trimestres.');
      error.value = parsed.message;
      throw parsed;
    } finally {
      isLoading.value = false;
    }
  }

  async function create(payload: PeriodstudyPayload): Promise<Periodstudy> {
    isLoading.value = true;
    error.value = null;
    try {
      const response = await api.post<Periodstudy>('/periodstudies', payload);
      periodstudies.value.push(response);
      return response;
    } catch (err: any) {
      const parsed: ParsedError = handleError(err, 'Erro ao criar o trimestre.');
      error.value = parsed.message;
      throw parsed;
    } finally {
      isLoading.value = false;
    }
  }

  async function update(
    id: number | string,
    payload: Partial<PeriodstudyPayload>
  ): Promise<Periodstudy> {
    isLoading.value = true;
    error.value = null;
    try {
      const encryptedId = cryptoService.encryptId(String(id));
      const response = await api.put<Periodstudy>(`/periodstudies/${encryptedId}`, payload);
      const index = periodstudies.value.findIndex((p) => p.id === id);
      if (index !== -1) {
        periodstudies.value[index] = response;
      }
      return response;
    } catch (err: any) {
      const parsed: ParsedError = handleError(err, 'Erro ao atualizar o trimestre.');
      error.value = parsed.message;
      throw parsed;
    } finally {
      isLoading.value = false;
    }
  }

  async function remove(id: number | string): Promise<void> {
    isLoading.value = true;
    error.value = null;
    try {
      const encryptedId = cryptoService.encryptId(String(id));
      await api.delete(`/periodstudies/${encryptedId}`);
      periodstudies.value = periodstudies.value.filter((p) => p.id !== id);
    } catch (err: any) {
      const parsed: ParsedError = handleError(err, 'Erro ao remover o trimestre.');
      error.value = parsed.message;
      throw parsed;
    } finally {
      isLoading.value = false;
    }
  }

  return { periodstudies, isLoading, error, clearError, list, create, update, remove };
});