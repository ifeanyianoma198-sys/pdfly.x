export type ReconstructColorMode = 'color' | 'grayscale' | 'bw' | 'enhanced';

export type ReconstructPaperSize = 'A4' | 'Letter' | 'Legal' | 'A5';

export type ReconstructFontFamily = 'sans' | 'serif' | 'mono';

export type ReconstructBlockType =
  | 'heading'
  | 'subheading'
  | 'paragraph'
  | 'list'
  | 'table'
  | 'image'
  | 'divider'
  | 'footer';

export interface ReconstructedBlock {
  id: string;
  type: ReconstructBlockType;
  /** Normalized 0..1 coordinates relative to full page width & height */
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  align: 'left' | 'center' | 'right';
  fontSize: number; // points on A4 (scaled proportionally for other paper sizes)
  bold: boolean;
  italic: boolean;
  fontFamily: ReconstructFontFamily;
  /** Preserved table grid when type === 'table' */
  tableRows?: string[][];
  /** Description of visual region when type === 'image' (logo, photo, diagram, chart, illustration, signature) */
  imageLabel?: string;
  /** True when OCR/AI was unsure about any word, number, date, or name */
  needsReview?: boolean;
  reviewNote?: string;
  /** Original straightened color crop of an image/logo/diagram region (retained for live mode switching) */
  originalCropUrl?: string;
  /** Filtered crop matching current colorMode (auto-updated when switching Original/Grayscale/B&W/Enhanced) */
  displayCropUrl?: string;
  /** Aspect ratio (naturalW / naturalH) so images keep original proportions */
  aspectRatio?: number;
}

export interface ReconstructedDocument {
  title: string;
  paperSize: ReconstructPaperSize;
  /** Normalized margin fraction on each side (0.02..0.14) */
  margin: number;
  colorMode: ReconstructColorMode;
  fontFamily: ReconstructFontFamily;
  /** Aspect ratio of source page (height / width) */
  pageAspect: number;
  /** Short AI summary of layout & corrections made */
  correctionSummary: string;
  blocks: ReconstructedBlock[];
}

export const PAPER_SIZES_PT: Record<ReconstructPaperSize, { width: number; height: number; label: string }> = {
  A4: { width: 595.28, height: 841.89, label: 'A4 (210 × 297 mm)' },
  Letter: { width: 612, height: 792, label: 'Letter (8.5 × 11 in)' },
  Legal: { width: 612, height: 1008, label: 'Legal (8.5 × 14 in)' },
  A5: { width: 419.53, height: 595.28, label: 'A5 (148 × 210 mm)' },
};
