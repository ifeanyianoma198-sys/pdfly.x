import { convertExcelToPdf, convertPptToPdf, convertWordToPdf } from './pdfConverters';
import { createPdfFromText, imagesToPdfBytes } from './pdfTools';

export const IMPORT_ACCEPT_ATTRIBUTE =
  '.pdf,.docx,.doc,.xlsx,.xls,.csv,.pptx,.ppt,.txt,.md,.jpg,.jpeg,.png,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.ms-powerpoint,text/plain,text/markdown,text/csv,image/jpeg,image/png,image/webp';

const SUPPORTED_EXT_RE = /\.(pdf|docx|doc|xlsx|xls|csv|pptx|ppt|txt|md|jpg|jpeg|png|webp)$/i;
const IGNORED_PATH_RE = /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db|desktop\.ini|\.~lock\.)/i;

export interface ImportEntry {
  file: File;
  relativePath: string;
}

export interface ImportedDocumentPayload {
  title: string;
  fileName: string;
  bytes: Uint8Array;
  source: 'local' | 'converted';
}

export function isSupportedDocumentFile(file: File, relativePath = file.name): boolean {
  if (!file || file.size === 0) return false;
  if (IGNORED_PATH_RE.test(relativePath) || IGNORED_PATH_RE.test(file.name)) return false;
  if (SUPPORTED_EXT_RE.test(file.name)) return true;
  if (
    file.type === 'application/pdf' ||
    file.type === 'image/jpeg' ||
    file.type === 'image/png' ||
    file.type === 'image/webp' ||
    file.type === 'text/plain' ||
    file.type === 'text/csv'
  ) {
    return true;
  }
  return false;
}

export function getFolderNameFromRelativePath(relativePath: string): string | null {
  const normalized = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length <= 1) return null;
  const folderParts = parts.slice(0, -1);
  // Show clean nested path when subfolders are present (e.g. "Work / Invoices")
  const label = folderParts.join(' / ').trim();
  if (!label) return null;
  return label.slice(0, 60);
}

export async function importRealDocumentFile(file: File): Promise<ImportedDocumentPayload> {
  const lowerName = file.name.toLowerCase();
  const baseTitle = file.name.replace(/\.[^.]+$/, '').trim() || 'Untitled Document';
  const safePdfName = `${baseTitle.replace(/[^\w\- ]/g, '_').trim() || 'document'}.pdf`;

  if (lowerName.endsWith('.pdf') || file.type === 'application/pdf') {
    const bytes = new Uint8Array(await file.arrayBuffer());
    return {
      title: baseTitle,
      fileName: file.name,
      bytes,
      source: 'local',
    };
  }

  if (lowerName.endsWith('.docx') || lowerName.endsWith('.doc')) {
    const bytes = await convertWordToPdf(file);
    return {
      title: baseTitle,
      fileName: safePdfName,
      bytes,
      source: 'converted',
    };
  }

  if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls') || lowerName.endsWith('.csv') || file.type === 'text/csv') {
    const bytes = await convertExcelToPdf(file);
    return {
      title: baseTitle,
      fileName: safePdfName,
      bytes,
      source: 'converted',
    };
  }

  if (lowerName.endsWith('.pptx') || lowerName.endsWith('.ppt')) {
    const bytes = await convertPptToPdf(file);
    return {
      title: baseTitle,
      fileName: safePdfName,
      bytes,
      source: 'converted',
    };
  }

  if (
    lowerName.endsWith('.jpg') ||
    lowerName.endsWith('.jpeg') ||
    lowerName.endsWith('.png') ||
    lowerName.endsWith('.webp') ||
    file.type.startsWith('image/')
  ) {
    const bytes = await imagesToPdfBytes([file]);
    return {
      title: baseTitle,
      fileName: safePdfName,
      bytes,
      source: 'converted',
    };
  }

  if (lowerName.endsWith('.txt') || lowerName.endsWith('.md') || file.type === 'text/plain') {
    const text = await file.text();
    const bytes = await createPdfFromText(baseTitle, text || '(Empty text document)', 11);
    return {
      title: baseTitle,
      fileName: safePdfName,
      bytes,
      source: 'converted',
    };
  }

  throw new Error(`Unsupported file type: ${file.name}`);
}

interface FileSystemEntryLike {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  fullPath: string;
  file?: (success: (file: File) => void, error?: (err: unknown) => void) => void;
  createReader?: () => {
    readEntries: (success: (entries: FileSystemEntryLike[]) => void, error?: (err: unknown) => void) => void;
  };
}

function readDirectoryEntries(
  reader: NonNullable<FileSystemEntryLike['createReader']> extends () => infer R ? R : never
): Promise<FileSystemEntryLike[]> {
  return new Promise((resolve, reject) => {
    const all: FileSystemEntryLike[] = [];
    const readBatch = () => {
      reader.readEntries(
        (batch) => {
          if (!batch.length) {
            resolve(all);
            return;
          }
          all.push(...batch);
          readBatch();
        },
        (err) => reject(err)
      );
    };
    readBatch();
  });
}

async function traverseEntry(entry: FileSystemEntryLike, pathPrefix: string, out: ImportEntry[]): Promise<void> {
  if (IGNORED_PATH_RE.test(entry.fullPath || entry.name)) return;

  if (entry.isFile && entry.file) {
    const file = await new Promise<File | null>((resolve) => {
      entry.file?.(
        (f) => resolve(f),
        () => resolve(null)
      );
    });
    if (file) {
      const rel = pathPrefix ? `${pathPrefix}/${file.name}` : file.name;
      out.push({ file, relativePath: rel });
    }
    return;
  }

  if (entry.isDirectory && entry.createReader) {
    const reader = entry.createReader();
    const children = await readDirectoryEntries(reader);
    const nextPrefix = pathPrefix ? `${pathPrefix}/${entry.name}` : entry.name;
    for (const child of children) {
      await traverseEntry(child, nextPrefix, out);
    }
  }
}

export async function extractFilesFromDataTransfer(dt: DataTransfer): Promise<ImportEntry[]> {
  const items = Array.from(dt.items || []);
  const entries: FileSystemEntryLike[] = [];

  for (const item of items) {
    if (item.kind !== 'file') continue;
    const withEntry = item as DataTransferItem & {
      webkitGetAsEntry?: () => FileSystemEntryLike | null;
    };
    const entry = withEntry.webkitGetAsEntry?.();
    if (entry) entries.push(entry);
  }

  if (entries.length > 0) {
    const collected: ImportEntry[] = [];
    for (const entry of entries) {
      await traverseEntry(entry, '', collected);
    }
    if (collected.length > 0) return collected;
  }

  return Array.from(dt.files || []).map((file) => ({
    file,
    relativePath: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
  }));
}
