import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api } from '@/services/api';
import cryptoService from '@/services/crypto.service';
import { handleError, type ParsedError } from '@/helpers/handle-error';

export interface Periodtest {
  id: number;
  name: string;
  school_id: number | null;
  year_id: number;
  periodstudy_id: number;
  startdate: string;
  enddate?: string | null;
  testtype_id?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface PeriodtestPayload {
  name: string;
  school_id: number | null;
  year_id: number;
  periodstudy_id: number;
  startdate: string;
  enddate?: string | null;
  testtype_id?: number | null;
}

export const usePeriodtestStore = defineStore('periodtest', () => {
  const periodtests = ref<Periodtest[]>([]);
  const isLoading = ref<boolean>(false);
  const error = ref<string | null>(null);

  function clearError(): void {
    error.value = null;
  }

  async function list(): Promise<Periodtest[]> {
    isLoading.value = true;
    error.value = null;
    try {
      const response = await api.get<Periodtest[]>('/periodtests');
      periodtests.value = response;
      return response;
    } catch (err: any) {
      const parsed: ParsedError = handleError(err, 'Erro ao carregar períodos de prova.');
      error.value = parsed.message;
      throw parsed;
    } finally {
      isLoading.value = false;
    }
  }

  async function create(payload: PeriodtestPayload): Promise<Periodtest> {
    isLoading.value = true;
    error.value = null;
    try {
      const response = await api.post<Periodtest>('/periodtests', payload);
      periodtests.value.push(response);
      return response;
    } catch (err: any) {
      const parsed: ParsedError = handleError(err, 'Erro ao criar o período de prova.');
      error.value = parsed.message;
      throw parsed;
    } finally {
      isLoading.value = false;
    }
  }

  async function update(id: number | string, payload: Partial<PeriodtestPayload>): Promise<Periodtest> {
    isLoading.value = true;
    error.value = null;
    try {
      const encryptedId = cryptoService.encryptId(String(id));
      const response = await api.put<Periodtest>(`/periodtests/${encryptedId}`, payload);
      const index = periodtests.value.findIndex(p => p.id === id);
      if (index !== -1) {
        periodtests.value[index] = response;
      }
      return response;
    } catch (err: any) {
      const parsed: ParsedError = handleError(err, 'Erro ao atualizar o período de prova.');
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
      await api.delete(`/periodtests/${encryptedId}`);
      periodtests.value = periodtests.value.filter(p => p.id !== id);
    } catch (err: any) {
      const parsed: ParsedError = handleError(err, 'Erro ao remover o período de prova.');
      error.value = parsed.message;
      throw parsed;
    } finally {
      isLoading.value = false;
    }
  }

  return { periodtests, isLoading, error, clearError, list, create, update, remove };
});