import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api } from '@/services/api';
import cryptoService from '@/services/crypto.service';
import { handleError, type ParsedError } from '@/helpers/handle-error';

export interface Test {
  id: number;
  name: string;
  date?: string | null;
  max_value?: number | string | null;
  groupconfig_id: number;
  subject_id: number;
  testtype_id: number;
  periodstudy_id: number;
  year_id: number;
  school_id: number | null;
  created_by?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface TestPayload {
  name: string;
  date?: string | null;
  max_value?: number | string | null;
  groupconfig_id: number;
  subject_id: number;
  testtype_id: number;
  periodstudy_id: number;
  year_id: number;
  school_id: number | null;
  created_by?: number | null;
}

export const useTestStore = defineStore('test', () => {
  const tests = ref<Test[]>([]);
  const isLoading = ref<boolean>(false);
  const error = ref<string | null>(null);

  function clearError(): void {
    error.value = null;
  }

  async function list(): Promise<Test[]> {
    isLoading.value = true;
    error.value = null;
    try {
      const response = await api.get<Test[]>('/tests');
      tests.value = response;
      return response;
    } catch (err: any) {
      const parsed: ParsedError = handleError(err, 'Erro ao carregar provas.');
      error.value = parsed.message;
      throw parsed;
    } finally {
      isLoading.value = false;
    }
  }

  async function create(payload: TestPayload): Promise<Test> {
    isLoading.value = true;
    error.value = null;
    try {
      const response = await api.post<Test>('/tests', payload);
      tests.value.push(response);
      return response;
    } catch (err: any) {
      const parsed: ParsedError = handleError(err, 'Erro ao criar a prova.');
      error.value = parsed.message;
      throw parsed;
    } finally {
      isLoading.value = false;
    }
  }

  async function update(id: number | string, payload: Partial<TestPayload>): Promise<Test> {
    isLoading.value = true;
    error.value = null;
    try {
      const encryptedId = cryptoService.encryptId(String(id));
      const response = await api.put<Test>(`/tests/${encryptedId}`, payload);
      const index = tests.value.findIndex(t => t.id === id);
      if (index !== -1) {
        tests.value[index] = response;
      }
      return response;
    } catch (err: any) {
      const parsed: ParsedError = handleError(err, 'Erro ao atualizar a prova.');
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
      await api.delete(`/tests/${encryptedId}`);
      tests.value = tests.value.filter(t => t.id !== id);
    } catch (err: any) {
      const parsed: ParsedError = handleError(err, 'Erro ao remover a prova.');
      error.value = parsed.message;
      throw parsed;
    } finally {
      isLoading.value = false;
    }
  }

  return { tests, isLoading, error, clearError, list, create, update, remove };
});