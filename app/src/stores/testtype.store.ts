import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api } from '@/services/api';
import cryptoService from '@/services/crypto.service';
import { handleError, type ParsedError } from '@/helpers/handle-error';

export interface Testtype {
  id: number;
  code: string;
  name: string;
  school_id: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface TesttypePayload {
  code: string;
  name: string;
  school_id: number | null;
}

export const useTesttypeStore = defineStore('testtype', () => {
  const testtypes = ref<Testtype[]>([]);
  const isLoading = ref<boolean>(false);
  const error = ref<string | null>(null);

  function clearError(): void {
    error.value = null;
  }

  async function list(): Promise<Testtype[]> {
    isLoading.value = true;
    error.value = null;
    try {
      const response = await api.get<Testtype[]>('/testtypes');
      testtypes.value = response;
      return response;
    } catch (err: any) {
      const parsed: ParsedError = handleError(err, 'Erro ao carregar tipos de prova.');
      error.value = parsed.message;
      throw parsed;
    } finally {
      isLoading.value = false;
    }
  }

  async function create(payload: TesttypePayload): Promise<Testtype> {
    isLoading.value = true;
    error.value = null;
    try {
      const response = await api.post<Testtype>('/testtypes', payload);
      testtypes.value.push(response);
      return response;
    } catch (err: any) {
      const parsed: ParsedError = handleError(err, 'Erro ao criar o tipo de prova.');
      error.value = parsed.message;
      throw parsed;
    } finally {
      isLoading.value = false;
    }
  }

  async function update(id: number | string, payload: Partial<TesttypePayload>): Promise<Testtype> {
    isLoading.value = true;
    error.value = null;
    try {
      const encryptedId = cryptoService.encryptId(String(id));
      const response = await api.put<Testtype>(`/testtypes/${encryptedId}`, payload);
      const index = testtypes.value.findIndex(t => t.id === id);
      if (index !== -1) {
        testtypes.value[index] = response;
      }
      return response;
    } catch (err: any) {
      const parsed: ParsedError = handleError(err, 'Erro ao atualizar o tipo de prova.');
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
      await api.delete(`/testtypes/${encryptedId}`);
      testtypes.value = testtypes.value.filter(t => t.id !== id);
    } catch (err: any) {
      const parsed: ParsedError = handleError(err, 'Erro ao remover o tipo de prova.');
      error.value = parsed.message;
      throw parsed;
    } finally {
      isLoading.value = false;
    }
  }

  return { testtypes, isLoading, error, clearError, list, create, update, remove };
});