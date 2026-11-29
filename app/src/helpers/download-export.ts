import { api } from '@/services/api';
import cryptoService from '@/services/crypto.service';

export type ExportFormat = 'excel' | 'pdf';

interface DownloadExportOptions {
  id?: number | string;
  filename?: string;
  params?: Record<string, string>;
}

const FORMATS: Record<ExportFormat, { extension: string; mimeType: string }> = {
  excel: {
    extension: 'xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  },
  pdf: {
    extension: 'pdf',
    mimeType: 'application/pdf',
  },
};

function saveBlob(data: unknown, filename: string, mimeType: string): void {
  const blob = data instanceof Blob ? data : new Blob([data as BlobPart], { type: mimeType });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export async function downloadExport(
  basePath: string,
  format: ExportFormat,
  options: DownloadExportOptions = {}
): Promise<void> {
  const { extension, mimeType } = FORMATS[format];
  const idSegment =
    options.id !== undefined ? `/${cryptoService.encryptId(String(options.id))}` : '';

    const response = await api.get<Blob>(`${basePath}${idSegment}/${format}`, {
      responseType: 'blob' as any,
      params: options.params,
    });

  saveBlob(response, options.filename ?? `exportacao.${extension}`, mimeType);
}