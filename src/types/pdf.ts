export type NavSection = 'home' | 'tools' | 'scan' | 'ai' | 'files';

export type ToolId =
  | 'edit-annotate'
  | 'page-numbers'
  | 'watermark'
  | 'pdf-to-word'
  | 'pdf-to-excel'
  | 'pdf-to-ppt'
  | 'pdf-to-images'
  | 'word-to-pdf'
  | 'excel-to-pdf'
  | 'ppt-to-pdf'
  | 'images-to-pdf'
  | 'text-to-pdf'
  | 'merge'
  | 'split'
  | 'extract'
  | 'delete-pages'
  | 'reorder'
  | 'rotate'
  | 'duplicate'
  | 'compress'
  | 'protect'
  | 'unlock'
  | 'sign'
  | 'redact'
  | 'batch'
  | 'qr-scanner';

export interface PdfFolder {
  id: string;
  name: string;
  parentId: string | null;
  color: string;
  createdAt: number;
  updatedAt: number;
}

export interface PdfDocumentRecord {
  id: string;
  title: string;
  fileName: string;
  folderId: string | null;
  sizeBytes: number;
  pageCount: number;
  starred: boolean;
  trashed: boolean;
  trashedAt: number | null;
  lastOpenedAt: number | null;
  lastPage: number;
  bookmarks: number[];
  createdAt: number;
  updatedAt: number;
  source?: 'local' | 'scanned' | 'created' | 'converted';
  thumbnailDataUrl?: string;
  /** Stored only inside IndexedDB 'blobs' store when persisted separately */
  hasBlob?: boolean;
}

export interface PdfAnnotationItem {
  id: string;
  page: number; // 1-indexed
  type: 'text' | 'highlight' | 'underline' | 'rect' | 'circle' | 'draw' | 'image' | 'signature' | 'redact';
  /** Normalized coordinates (0..1 relative to page width/height) so annotations scale across zoom & PDF points */
  x: number;
  y: number;
  width?: number;
  height?: number;
  text?: string;
  fontSize?: number;
  color?: string;
  opacity?: number;
  points?: Array<{ x: number; y: number }>;
  imageDataUrl?: string;
  strokeWidth?: number;
}

export interface ChatMessageImage {
  dataUrl: string;
  mimeType: string;
  name?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  mode?: string;
  images?: ChatMessageImage[];
  posterProjectId?: string;
  posterTitle?: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}
