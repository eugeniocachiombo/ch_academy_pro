import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api } from '@/services/api';
import cryptoService from '@/services/crypto.service';
import { handleError, type ParsedError } from '@/helpers/handle-error';

export interface TestList {
  id: number;
  test_id: number;
  student_id: number;
  score: number | string;
  school_id: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface TestListPayload {
  test_id: number;
  student_id: number;
  score: number | string;
  school_id: number | null;
}

export const useTestListStore = defineStore('testList', () => {
  const testLists = ref<TestList[]>([]);
  const isLoading = ref<boolean>(false);
  const error = ref<string | null>(null);

  function clearError(): void {
    error.value = null;
  }

  async function list(): Promise<TestList[]> {
    isLoading.value = true;
    error.value = null;
    try {
      const response = await api.get<TestList[]>('/test-lists');
      testLists.value = response;
      return response;
    } catch (err: any) {
      const parsed: ParsedError = handleError(err, 'Erro ao carregar notas dos alunos.');
      error.value = parsed.message;
      throw parsed;
    } finally {
      isLoading.value = false;
    }
  }

  async function create(payload: TestListPayload): Promise<TestList> {
    isLoading.value = true;
    error.value = null;
    try {
      const response = await api.post<TestList>('/test-lists', payload);
      testLists.value.push(response);
      return response;
    } catch (err: any) {
      const parsed: ParsedError = handleError(err, 'Erro ao lançar a nota.');
      error.value = parsed.message;
      throw parsed;
    } finally {
      isLoading.value = false;
    }
  }

  async function update(id: number | string, payload: Partial<TestListPayload>): Promise<TestList> {
    isLoading.value = true;
    error.value = null;
    try {
      const encryptedId = cryptoService.encryptId(String(id));
      const response = await api.put<TestList>(`/test-lists/${encryptedId}`, payload);
      const index = testLists.value.findIndex(item => item.id === id);
      if (index !== -1) {
        testLists.value[index] = response;
      }
      return response;
    } catch (err: any) {
      const parsed: ParsedError = handleError(err, 'Erro ao atualizar a nota.');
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
      await api.delete(`/test-lists/${encryptedId}`);
      testLists.value = testLists.value.filter(item => item.id !== id);
    } catch (err: any) {
      const parsed: ParsedError = handleError(err, 'Erro ao remover a nota.');
      error.value = parsed.message;
      throw parsed;
    } finally {
      isLoading.value = false;
    }
  }

  return { testLists, isLoading, error, clearError, list, create, update, remove };
});