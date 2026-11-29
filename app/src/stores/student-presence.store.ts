import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api } from '@/services/api';
import cryptoService from '@/services/crypto.service';
import { handleError, type ParsedError } from '@/helpers/handle-error';
import { downloadExport } from '@/helpers/download-export';
import type { StudentPresenceList } from './student-presence-list.store';

export interface StudentPresence {
  id: number;
  date?: string | null;
  groupconfig_id: number;
  teacher_id: number;
  subject_id: number;
  periodstudy_id?: number | null;
  schedule_id?: number | null;
  school_id?: number | null;
  groupconfig?: {
    id: number;
    name: string;
    registers?: Array<{
      id: number;
      student_id: number;
      student?: {
        id: number;
        name?: string;
        codenumber?: string;
        user?: { name: string };
      };
    }>;
  };
  teacher?: {
    id: number;
    codenumber?: string;
    user?: { name: string };
  };
  subject?: {
    id: number;
    name: string;
    code?: string;
  };
  periodstudy?: {
    id: number;
    name: string;
    editable?: boolean | null;
    isCurrent?: boolean;
  } | null;
  schedule?: {
    id: number;
    day_of_week?: string;
    start_time?: string;
    end_time?: string;
  } | null;
  student_presence_lists?: StudentPresenceList[];
  createdAt?: string;
  updatedAt?: string;
}

export interface StudentPresencePayload {
  date?: string | null;
  groupconfig_id: number | null;
  teacher_id: number | null;
  subject_id: number | null;
  periodstudy_id?: number | null;
  schedule_id?: number | null;
  school_id?: number | null;
}

const EXPORT_PATH = '/exports/student-presences';

export const useStudentPresenceStore = defineStore('studentPresence', () => {
  const presences = ref<StudentPresence[]>([]);
  const isLoading = ref<boolean>(false);
  const error = ref<string | null>(null);

  function clearError(): void {
    error.value = null;
  }

  async function list(): Promise<StudentPresence[]> {
    isLoading.value = true;
    error.value = null;
    try {
      const response = await api.get<StudentPresence[]>('/student-presences');
      presences.value = response;
      return response;
    } catch (err: any) {
      const parsed: ParsedError = handleError(err, 'Erro ao carregar presenças.');
      error.value = parsed.message;
      throw parsed;
    } finally {
      isLoading.value = false;
    }
  }

  async function create(payload: StudentPresencePayload): Promise<StudentPresence> {
    isLoading.value = true;
    error.value = null;
    try {
      const response = await api.post<StudentPresence>('/student-presences', payload);
      presences.value.push(response);
      return response;
    } catch (err: any) {
      const parsed: ParsedError = handleError(err, 'Erro ao registar presença.');
      error.value = parsed.message;
      throw parsed;
    } finally {
      isLoading.value = false;
    }
  }

  async function update(
    id: number | string,
    payload: Partial<StudentPresencePayload>
  ): Promise<StudentPresence> {
    isLoading.value = true;
    error.value = null;
    try {
      const encryptedId = cryptoService.encryptId(String(id));
      const response = await api.put<StudentPresence>(`/student-presences/${encryptedId}`, payload);
      const index = presences.value.findIndex((p) => Number(p.id) === Number(id));
      if (index !== -1) {
        presences.value[index] = response;
      }
      return response;
    } catch (err: any) {
      const parsed: ParsedError = handleError(err, 'Erro ao actualizar presença.');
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
      await api.delete(`/student-presences/${encryptedId}`);
      presences.value = presences.value.filter((p) => Number(p.id) !== Number(id));
    } catch (err: any) {
      const parsed: ParsedError = handleError(err, 'Erro ao remover presença.');
      error.value = parsed.message;
      throw parsed;
    } finally {
      isLoading.value = false;
    }
  }

  async function exportExcel(
    id?: number | string,
    filename?: string,
    params?: Record<string, string>
  ): Promise<void> {
    error.value = null;
    try {
      await downloadExport(EXPORT_PATH, 'excel', { id, filename, params });
    } catch (err: any) {
      const parsed: ParsedError = handleError(err, 'Erro ao exportar Excel.');
      error.value = parsed.message;
      throw parsed;
    }
  }

  async function exportPdf(
    id?: number | string,
    filename?: string,
    params?: Record<string, string>
  ): Promise<void> {
    error.value = null;
    try {
      await downloadExport(EXPORT_PATH, 'pdf', { id, filename, params });
    } catch (err: any) {
      const parsed: ParsedError = handleError(err, 'Erro ao exportar PDF.');
      error.value = parsed.message;
      throw parsed;
    }
  }

  return {
    presences,
    isLoading,
    error,
    clearError,
    list,
    create,
    update,
    remove,
    exportExcel,
    exportPdf,
  };
});