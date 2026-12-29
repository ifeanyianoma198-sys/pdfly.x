import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  FileType,
  GripVertical,
  Hash,
  Images,
  Layers,
  Loader2,
  Lock,
  Minimize2,
  PenTool,
  Presentation,
  RotateCw,
  Scissors,
  ShieldOff,
  Signature,
  Stamp,
  Trash2,
  Unlock,
  Upload,
  Wand2,
  Files,
  Check,
  FileOutput,
  FileInput,
  ListOrdered,
  Search,
  ArrowUpRight,
  QrCode,
} from 'lucide-react';
import type { PdfDocumentRecord, ToolId } from '../types/pdf';
import { useLanguage } from '../lib/LanguageContext';
import { QrScannerView } from './QrScannerView';
import { getDocumentBlob } from '../lib/indexedDb';
import { destroyPdfDoc, downloadBytes, generateThumbnailDataUrl, loadPdfJsDoc } from '../lib/pdfEngine';
import {
  addPageNumbersToPdf,
  addWatermarkToPdf,
  compressPdfBytes,
  createPdfFromText,
  deletePdfPages,
  duplicatePdfPages,
  extractPdfPages,
  imagesToPdfBytes,
  mergePdfBytes,
  parsePageRanges,
  protectPdfWithPassword,
  reorderPdfPages,
  rotatePdfPages,
  splitPdfBytes,
  unlockPdfWithPassword,
} from '../lib/pdfTools';
import {
  convertExcelToPdf,
  convertPdfToExcel,
  convertPdfToImages,
  convertPdfToPpt,
  convertPdfToWord,
  convertPptToPdf,
  convertWordToPdf,
  createZipBlob,
} from '../lib/pdfConverters';

type Category = 'all' | 'edit' | 'convert' | 'organize' | 'security' | 'utilities';

interface ToolDef {
  id: ToolId;
  name: string;
  desc: string;
  category: Exclude<Category, 'all'>;
  icon: typeof FileText;
}

const TOOL_DEFS: ToolDef[] = [
  // Editing
  { id: 'edit-annotate', name: 'Edit & Annotate', desc: 'Text, highlight, draw & images', category: 'edit', icon: PenTool },
  { id: 'page-numbers', name: 'Add Page Numbers', desc: 'Header or footer numbering', category: 'edit', icon: Hash },
  { id: 'watermark', name: 'Add Watermark', desc: 'Custom diagonal stamp text', category: 'edit', icon: Stamp },

  // Conversion
  { id: 'pdf-to-word', name: 'PDF to Word', desc: 'Export editable .docx', category: 'convert', icon: FileOutput },
  { id: 'pdf-to-excel', name: 'PDF to Excel', desc: 'Extract rows into .xlsx', category: 'convert', icon: FileSpreadsheet },
  { id: 'pdf-to-ppt', name: 'PDF to PowerPoint', desc: 'Pages to 16:9 .pptx slides', category: 'convert', icon: Presentation },
  { id: 'pdf-to-images', name: 'PDF to JPG / PNG', desc: 'Export crisp page images', category: 'convert', icon: Images },
  { id: 'word-to-pdf', name: 'Word to PDF', desc: 'Convert .docx to PDF', category: 'convert', icon: FileInput },
  { id: 'excel-to-pdf', name: 'Excel to PDF', desc: 'Convert .xlsx / .csv to PDF', category: 'convert', icon: FileSpreadsheet },
  { id: 'ppt-to-pdf', name: 'PowerPoint to PDF', desc: 'Convert .pptx slides to PDF', category: 'convert', icon: Presentation },
  { id: 'images-to-pdf', name: 'Images to PDF', desc: 'Combine JPG, PNG, WebP', category: 'convert', icon: Images },
  { id: 'text-to-pdf', name: 'Text to PDF', desc: 'Typeset plain text notes', category: 'convert', icon: FileType },

  // Organize
  { id: 'merge', name: 'Merge PDFs', desc: 'Combine multiple PDF files', category: 'organize', icon: Layers },
  { id: 'split', name: 'Split PDF', desc: 'Every page, fixed or range', category: 'organize', icon: Scissors },
  { id: 'extract', name: 'Extract Pages', desc: 'Save selected pages only', category: 'organize', icon: Copy },
  { id: 'delete-pages', name: 'Delete Pages', desc: 'Remove unwanted pages', category: 'organize', icon: Trash2 },
  { id: 'reorder', name: 'Reorder Pages', desc: 'Drag and drop page order', category: 'organize', icon: ListOrdered },
  { id: 'rotate', name: 'Rotate Pages', desc: 'Rotate 90°, 180°, or 270°', category: 'organize', icon: RotateCw },
  { id: 'duplicate', name: 'Duplicate Pages', desc: 'Clone specific pages', category: 'organize', icon: Files },
  { id: 'compress', name: 'Compress PDF', desc: 'Optimize or reduce size', category: 'organize', icon: Minimize2 },
  { id: 'batch', name: 'Batch Processing', desc: 'Run tool on multiple PDFs', category: 'organize', icon: Wand2 },

  // Security
  { id: 'protect', name: 'Password Protect', desc: 'Encrypt PDF with AES-256', category: 'security', icon: Lock },
  { id: 'unlock', name: 'Remove Password', desc: 'Unlock with valid password', category: 'security', icon: Unlock },
  { id: 'sign', name: 'Sign Document', desc: 'Draw, type or upload signature', category: 'security', icon: Signature },
  { id: 'redact', name: 'Permanent Redact', desc: 'Flatten sensitive areas', category: 'security', icon: ShieldOff },

  // Utilities / QR & Barcode
  { id: 'qr-scanner', name: 'QR & Barcode Scanner', desc: 'Scan live, from PDF, or create QR codes', category: 'utilities', icon: QrCode },
];

interface ToolsViewProps {
  documents: PdfDocumentRecord[];
  initialToolId: ToolId | null;
  onClearInitialTool: () => void;
  onSaveNewPdf: (title: string, bytes: Uint8Array, source: 'created' | 'converted') => Promise<PdfDocumentRecord>;
  onOpenDocumentInReader: (doc: PdfDocumentRecord) => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export function ToolsView({
  documents,
  initialToolId,
  onClearInitialTool,
  onSaveNewPdf,
  onOpenDocumentInReader,
  onNotify,
}: ToolsViewProps) {
  const { t } = useLanguage();
  const [category, setCategory] = useState<Category>('all');
  const [toolSearch, setToolSearch] = useState('');
  const [activeTool, setActiveTool] = useState<ToolId | null>(initialToolId);
  const [selectedDocId, setSelectedDocId] = useState<string>('');
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [resultNote, setResultNote] = useState('');
  const [saveToLibrary, setSaveToLibrary] = useState(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Tool-specific options
  const [rangeInput, setRangeInput] = useState('1');
  const [splitMode, setSplitMode] = useState<'every-page' | 'fixed' | 'range'>('every-page');
  const [splitFixedCount, setSplitFixedCount] = useState(1);
  const [rotateAngle, setRotateAngle] = useState(90);
  const [compressLevel, setCompressLevel] = useState<'balanced' | 'strong'>('balanced');
  const [imgFormat, setImgFormat] = useState<'png' | 'jpeg'>('png');
  const [pageNumPos, setPageNumPos] = useState<'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-right' | 'top-center'>('bottom-center');
  const [pageNumFormat, setPageNumFormat] = useState<'number' | 'page-x-of-y'>('page-x-of-y');
  const [pageNumStart, setPageNumStart] = useState(1);
  const [wmText, setWmText] = useState('CONFIDENTIAL');
  const [wmOpacity, setWmOpacity] = useState(0.2);
  const [wmColor, setWmColor] = useState('#DC2626');
  const [userPassword, setUserPassword] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [allowPrinting, setAllowPrinting] = useState(true);
  const [allowCopying, setAllowCopying] = useState(false);
  const [unlockPassword, setUnlockPassword] = useState('');
  const [plainTitle, setPlainTitle] = useState('New Text Document');
  const [plainText, setPlainText] = useState('');
  const [batchAction, setBatchAction] = useState<'watermark' | 'page-numbers' | 'rotate' | 'compress'>('page-numbers');

  // Reorder page thumbnails drag-and-drop state
  const [reorderThumbs, setReorderThumbs] = useState<Array<{ origIndex: number; thumb: string }>>([]);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [activeDocPageCount, setActiveDocPageCount] = useState<number>(0);

  const activeDocs = documents.filter((d) => !d.trashed && d.hasBlob !== false);

  useEffect(() => {
    if (initialToolId) {
      setActiveTool(initialToolId);
      onClearInitialTool();
    }
  }, [initialToolId, onClearInitialTool]);

  useEffect(() => {
    if (!selectedDocId && activeDocs.length > 0) {
      setSelectedDocId(activeDocs[0].id);
    }
  }, [activeDocs, selectedDocId]);

  // Load page count and thumbnails for reorder mode
  useEffect(() => {
    if (!activeTool) return;
    setResultNote('');
    if (activeTool === 'reorder') {
      (async () => {
        try {
          let bytes: Uint8Array | null = null;
          if (uploadedFiles[0]) {
            bytes = new Uint8Array(await uploadedFiles[0].arrayBuffer());
          } else if (selectedDocId) {
            bytes = await getDocumentBlob(selectedDocId);
          }
          if (!bytes) return;
          const doc = await loadPdfJsDoc(bytes);
          setActiveDocPageCount(doc.numPages);
          const list: Array<{ origIndex: number; thumb: string }> = [];
          const cap = Math.min(doc.numPages, 30);
          for (let i = 1; i <= cap; i++) {
            const thumb = await generateThumbnailDataUrl(doc, i, 180);
            list.push({ origIndex: i - 1, thumb });
          }
          setReorderThumbs(list);
          await destroyPdfDoc(doc);
        } catch (err) {
          onNotify('error', err instanceof Error ? err.message : 'Could not load page previews.');
        }
      })();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTool, selectedDocId, uploadedFiles]);

  const getPrimaryPdfInput = async (): Promise<{ name: string; bytes: Uint8Array }> => {
    if (uploadedFiles[0]) {
      return {
        name: uploadedFiles[0].name,
        bytes: new Uint8Array(await uploadedFiles[0].arrayBuffer()),
      };
    }
    const rec = activeDocs.find((d) => d.id === selectedDocId);
    if (!rec) throw new Error('Please choose a PDF from your library or upload one.');
    const bytes = await getDocumentBlob(rec.id);
    if (!bytes) throw new Error('Local PDF data not found.');
    return { name: rec.fileName, bytes };
  };

  const handleOpenReaderShortcut = async () => {
    const rec = activeDocs.find((d) => d.id === selectedDocId);
    if (uploadedFiles[0]) {
      const bytes = new Uint8Array(await uploadedFiles[0].arrayBuffer());
      const created = await onSaveNewPdf(uploadedFiles[0].name.replace(/\.pdf$/i, ''), bytes, 'created');
      onOpenDocumentInReader(created);
      return;
    }
    if (!rec) {
      onNotify('error', 'Select or upload a PDF first.');
      return;
    }
    onOpenDocumentInReader(rec);
  };

  const runTool = async () => {
    if (!activeTool) return;
    setProcessing(true);
    setResultNote('');
    try {
      // Reader-integrated flows
      if (activeTool === 'edit-annotate' || activeTool === 'sign' || activeTool === 'redact') {
        await handleOpenReaderShortcut();
        return;
      }

      // Text -> PDF
      if (activeTool === 'text-to-pdf') {
        const title = plainTitle.trim() || 'Text Document';
        const bytes = await createPdfFromText(title, plainText);
        if (saveToLibrary) await onSaveNewPdf(title, bytes, 'created');
        downloadBytes(bytes, `${title.replace(/[^\w\- ]/g, '_')}.pdf`);
        setResultNote('PDF created and downloaded.');
        onNotify('success', 'Text converted to PDF.');
        return;
      }

      // Images -> PDF
      if (activeTool === 'images-to-pdf') {
        if (!uploadedFiles.length) throw new Error('Upload one or more image files.');
        const bytes = await imagesToPdfBytes(uploadedFiles);
        if (saveToLibrary) await onSaveNewPdf('Scanned Images', bytes, 'converted');
        downloadBytes(bytes, 'images_combined.pdf');
        setResultNote(`Combined ${uploadedFiles.length} image(s) into a PDF.`);
        onNotify('success', 'Images converted to PDF.');
        return;
      }

      // Office -> PDF
      if (activeTool === 'word-to-pdf' || activeTool === 'excel-to-pdf' || activeTool === 'ppt-to-pdf') {
        const file = uploadedFiles[0];
        if (!file) throw new Error('Upload a source file first.');
        const stem = file.name.replace(/\.[^.]+$/, '');
        const bytes =
          activeTool === 'word-to-pdf'
            ? await convertWordToPdf(file)
            : activeTool === 'excel-to-pdf'
              ? await convertExcelToPdf(file)
              : await convertPptToPdf(file);
        if (saveToLibrary) await onSaveNewPdf(stem, bytes, 'converted');
        downloadBytes(bytes, `${stem}.pdf`);
        setResultNote(`Converted ${file.name} to PDF.`);
        onNotify('success', 'Document converted to PDF.');
        return;
      }

      // Merge multiple PDFs
      if (activeTool === 'merge') {
        if (uploadedFiles.length < 2) {
          throw new Error('Select at least 2 PDF files to merge.');
        }
        const byteArr = await Promise.all(uploadedFiles.map(async (f) => new Uint8Array(await f.arrayBuffer())));
        const merged = await mergePdfBytes(byteArr);
        if (saveToLibrary) await onSaveNewPdf('Merged Document', merged, 'converted');
        downloadBytes(merged, 'merged.pdf');
        setResultNote(`Merged ${uploadedFiles.length} PDF files.`);
        onNotify('success', 'PDFs merged successfully.');
        return;
      }

      // Batch processing
      if (activeTool === 'batch') {
        if (!uploadedFiles.length) throw new Error('Select one or more PDFs for batch processing.');
        const processed: Array<{ name: string; bytes: Uint8Array }> = [];
        for (const f of uploadedFiles) {
          const b = new Uint8Array(await f.arrayBuffer());
          const out =
            batchAction === 'watermark'
              ? await addWatermarkToPdf(b, { text: wmText, opacity: wmOpacity, fontSize: 44, angle: 35, colorHex: wmColor })
              : batchAction === 'rotate'
                ? await rotatePdfPages(b, rotateAngle)
                : batchAction === 'compress'
                  ? await compressPdfBytes(b, compressLevel)
                  : await addPageNumbersToPdf(b, { position: pageNumPos, format: pageNumFormat, startAt: pageNumStart, fontSize: 10 });
          processed.push({ name: `processed_${f.name}`, bytes: out });
        }
        if (processed.length === 1) {
          downloadBytes(processed[0].bytes, processed[0].name);
        } else {
          const zip = await createZipBlob(processed);
          downloadBytes(zip, `PDFLY_batch_${processed.length}_files.zip`, 'application/zip');
        }
        setResultNote(`Batch processed ${processed.length} file(s).`);
        onNotify('success', `Processed ${processed.length} PDFs.`);
        return;
      }

      // Single-PDF source operations
      const { name, bytes } = await getPrimaryPdfInput();
      const stem = name.replace(/\.pdf$/i, '');

      if (activeTool === 'pdf-to-word') {
        const blob = await convertPdfToWord(bytes, stem);
        downloadBytes(blob, `${stem}.docx`, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
        setResultNote(`Exported ${stem}.docx`);
        onNotify('success', 'PDF converted to Word (.docx).');
      } else if (activeTool === 'pdf-to-excel') {
        const blob = await convertPdfToExcel(bytes);
        downloadBytes(blob, `${stem}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        setResultNote(`Exported ${stem}.xlsx`);
        onNotify('success', 'PDF converted to Excel (.xlsx).');
      } else if (activeTool === 'pdf-to-ppt') {
        const blob = await convertPdfToPpt(bytes, stem);
        downloadBytes(blob, `${stem}.pptx`, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
        setResultNote(`Exported ${stem}.pptx`);
        onNotify('success', 'PDF converted to PowerPoint (.pptx).');
      } else if (activeTool === 'pdf-to-images') {
        const imgs = await convertPdfToImages(bytes, imgFormat, 2);
        if (imgs.length === 1) {
          downloadBytes(imgs[0].bytes, `${stem}_${imgs[0].name}`, imgs[0].mime);
        } else {
          const zip = await createZipBlob(imgs.map((im) => ({ name: `${stem}_${im.name}`, bytes: im.bytes })));
          downloadBytes(zip, `${stem}_images.zip`, 'application/zip');
        }
        setResultNote(`Exported ${imgs.length} ${imgFormat.toUpperCase()} image(s).`);
        onNotify('success', 'Pages exported as images.');
      } else if (activeTool === 'page-numbers') {
        const out = await addPageNumbersToPdf(bytes, {
          position: pageNumPos,
          format: pageNumFormat,
          startAt: pageNumStart,
          fontSize: 10,
        });
        if (saveToLibrary) await onSaveNewPdf(`${stem} (Numbered)`, out, 'converted');
        downloadBytes(out, `${stem}_numbered.pdf`);
        setResultNote('Added page numbers and downloaded.');
        onNotify('success', 'Page numbers added.');
      } else if (activeTool === 'watermark') {
        const out = await addWatermarkToPdf(bytes, {
          text: wmText,
          opacity: wmOpacity,
          fontSize: 48,
          angle: 35,
          colorHex: wmColor,
        });
        if (saveToLibrary) await onSaveNewPdf(`${stem} (Watermarked)`, out, 'converted');
        downloadBytes(out, `${stem}_watermarked.pdf`);
        setResultNote('Applied watermark and downloaded.');
        onNotify('success', 'Watermark added.');
      } else if (activeTool === 'split') {
        const parts = await splitPdfBytes(
          bytes,
          name,
          splitMode,
          splitMode === 'fixed' ? splitFixedCount : rangeInput
        );
        if (parts.length === 1) {
          downloadBytes(parts[0].bytes, parts[0].name);
        } else {
          const zip = await createZipBlob(parts);
          downloadBytes(zip, `${stem}_split.zip`, 'application/zip');
        }
        setResultNote(`Created ${parts.length} split PDF file(s).`);
        onNotify('success', 'PDF split complete.');
      } else if (activeTool === 'extract' || activeTool === 'delete-pages' || activeTool === 'duplicate' || activeTool === 'rotate') {
        const jsDoc = await loadPdfJsDoc(bytes);
        const total = jsDoc.numPages;
        await destroyPdfDoc(jsDoc);
        const indices = parsePageRanges(rangeInput, total);

        let out: Uint8Array;
        let suffix = 'updated';
        if (activeTool === 'extract') {
          out = await extractPdfPages(bytes, indices);
          suffix = 'extracted';
        } else if (activeTool === 'delete-pages') {
          out = await deletePdfPages(bytes, indices);
          suffix = 'trimmed';
        } else if (activeTool === 'duplicate') {
          out = await duplicatePdfPages(bytes, indices);
          suffix = 'duplicated';
        } else {
          out = await rotatePdfPages(bytes, rotateAngle, rangeInput.trim() ? indices : undefined);
          suffix = 'rotated';
        }
        if (saveToLibrary) await onSaveNewPdf(`${stem} (${suffix})`, out, 'converted');
        downloadBytes(out, `${stem}_${suffix}.pdf`);
        setResultNote(`Saved ${stem}_${suffix}.pdf`);
        onNotify('success', 'PDF updated successfully.');
      } else if (activeTool === 'reorder') {
        const order = reorderThumbs.map((t) => t.origIndex);
        if (!order.length) throw new Error('No pages loaded to reorder.');
        const out = await reorderPdfPages(bytes, order);
        if (saveToLibrary) await onSaveNewPdf(`${stem} (Reordered)`, out, 'converted');
        downloadBytes(out, `${stem}_reordered.pdf`);
        setResultNote('Reordered pages and downloaded.');
        onNotify('success', 'Pages reordered.');
      } else if (activeTool === 'compress') {
        const out = await compressPdfBytes(bytes, compressLevel);
        const diffPct = Math.round(((bytes.byteLength - out.byteLength) / Math.max(bytes.byteLength, 1)) * 100);
        if (saveToLibrary) await onSaveNewPdf(`${stem} (Compressed)`, out, 'converted');
        downloadBytes(out, `${stem}_compressed.pdf`);
        setResultNote(
          diffPct > 0
            ? `Reduced file size by ${diffPct}% (${(bytes.byteLength / 1024).toFixed(0)} KB -> ${(out.byteLength / 1024).toFixed(0)} KB).`
            : `Optimized structure (${(out.byteLength / 1024).toFixed(0)} KB). Try Strong mode for larger reductions on image PDFs.`
        );
        onNotify('success', 'PDF compressed.');
      } else if (activeTool === 'protect') {
        const out = await protectPdfWithPassword(bytes, userPassword, ownerPassword || userPassword, {
          allowPrinting,
          allowCopying,
          allowModifying: false,
        });
        downloadBytes(out, `${stem}_protected.pdf`);
        setResultNote('PDF encrypted with AES-256 password protection.');
        onNotify('success', 'PDF encrypted and downloaded.');
      } else if (activeTool === 'unlock') {
        const out = await unlockPdfWithPassword(bytes, unlockPassword);
        if (saveToLibrary) await onSaveNewPdf(`${stem} (Unlocked)`, out, 'converted');
        downloadBytes(out, `${stem}_unlocked.pdf`);
        setResultNote('Password removed successfully.');
        onNotify('success', 'Unlocked PDF downloaded.');
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Tool failed.');
      setResultNote('');
    } finally {
      setProcessing(false);
    }
  };

  const visibleTools = TOOL_DEFS.filter((t) => {
    const matchCat = category === 'all' || t.category === category;
    const q = toolSearch.trim().toLowerCase();
    const matchQuery = !q || t.name.toLowerCase().includes(q) || t.desc.toLowerCase().includes(q);
    return matchCat && matchQuery;
  });
  const currentDef = TOOL_DEFS.find((t) => t.id === activeTool);

  if (activeTool === 'qr-scanner') {
    return (
      <QrScannerView
        documents={documents}
        onBack={() => {
          setActiveTool(null);
          setUploadedFiles([]);
          setResultNote('');
        }}
        onSaveNewPdf={onSaveNewPdf}
        onOpenDocumentInReader={onOpenDocumentInReader}
        onNotify={onNotify}
      />
    );
  }

  // Tool Workspace View
  if (activeTool && currentDef) {
    const isMultiFile = activeTool === 'merge' || activeTool === 'batch' || activeTool === 'images-to-pdf';
    const isOfficeInput = activeTool === 'word-to-pdf' || activeTool === 'excel-to-pdf' || activeTool === 'ppt-to-pdf';
    const isTextOnly = activeTool === 'text-to-pdf';
    const isReaderShortcut = activeTool === 'edit-annotate' || activeTool === 'sign' || activeTool === 'redact';

    const acceptAttr =
      activeTool === 'images-to-pdf'
        ? 'image/*,.jpg,.jpeg,.png,.webp'
        : activeTool === 'word-to-pdf'
          ? '.docx,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword'
          : activeTool === 'excel-to-pdf'
            ? '.xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv'
            : activeTool === 'ppt-to-pdf'
              ? '.pptx,.ppt,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.ms-powerpoint'
              : 'application/pdf,.pdf';

    const acceptUploadedFiles = (incoming: File[]) => {
      if (!incoming.length) return;
      const matches = incoming.filter((f) => {
        const lower = f.name.toLowerCase();
        if (activeTool === 'images-to-pdf') {
          return f.type.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif)$/i.test(lower);
        }
        if (activeTool === 'word-to-pdf') return /\.(docx|doc)$/i.test(lower);
        if (activeTool === 'excel-to-pdf') return /\.(xlsx|xls|csv)$/i.test(lower) || f.type === 'text/csv';
        if (activeTool === 'ppt-to-pdf') return /\.(pptx|ppt)$/i.test(lower);
        return lower.endsWith('.pdf') || f.type === 'application/pdf';
      });
      if (!matches.length) {
        onNotify(
          'error',
          activeTool === 'images-to-pdf'
            ? 'Please choose image files (JPG, PNG, or WebP).'
            : isOfficeInput
              ? `Please choose a valid ${activeTool === 'word-to-pdf' ? 'Word (.docx/.doc)' : activeTool === 'excel-to-pdf' ? 'Excel/CSV (.xlsx/.xls/.csv)' : 'PowerPoint (.pptx)'} file.`
              : 'Please choose a PDF (.pdf) file.'
        );
        return;
      }
      setUploadedFiles((prev) => (isMultiFile ? [...prev, ...matches] : [matches[0]]));
      onNotify(
        'success',
        `Loaded ${matches.length === 1 ? matches[0].name : `${matches.length} files`}.`
      );
    };

    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 animate-pdfly-in">
        <button
          onClick={() => {
            setActiveTool(null);
            setUploadedFiles([]);
            setResultNote('');
          }}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5B6472] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9]"
        >
          <ArrowLeft className="w-4 h-4" />
          {t.allPdfTools}
        </button>

        <div className="bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-xl p-5 sm:p-6 space-y-6">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-red-50 dark:bg-red-950/50 text-[#DC2626] dark:text-[#EF4444] flex items-center justify-center shrink-0">
              <currentDef.icon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-semibold">{currentDef.name}</h2>
              <p className="text-sm text-[#5B6472] dark:text-[#94A3B8] mt-0.5">{currentDef.desc}</p>
            </div>
          </div>

          {/* Input Selection */}
          {!isTextOnly && (
            <div className="space-y-4">
              {!isMultiFile && !isOfficeInput && activeDocs.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-[#5B6472] dark:text-[#94A3B8]">
                      Select from library
                    </label>
                    {uploadedFiles.length > 0 && (
                      <span className="text-[11px] font-medium text-[#DC2626]">
                        Using uploaded file instead
                      </span>
                    )}
                  </div>
                  <select
                    value={selectedDocId}
                    onChange={(e) => {
                      setSelectedDocId(e.target.value);
                      setUploadedFiles([]);
                    }}
                    className={`w-full px-3 py-2.5 text-sm bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg transition-opacity ${
                      uploadedFiles.length > 0 ? 'opacity-60' : ''
                    }`}
                  >
                    {activeDocs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title} ({d.pageCount} pages)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#5B6472] dark:text-[#94A3B8] mb-1.5">
                  {isMultiFile
                    ? 'Upload files'
                    : isOfficeInput
                      ? 'Upload source document'
                      : 'Or upload a file from device'}
                </label>
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDraggingFile(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDraggingFile(false);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDraggingFile(false);
                    const dropped = Array.from(e.dataTransfer.files || []);
                    acceptUploadedFiles(dropped);
                  }}
                  className={`rounded-xl border border-dashed transition-colors ${
                    isDraggingFile
                      ? 'border-[#DC2626] bg-red-50/70 dark:bg-red-950/30'
                      : 'border-[#CBD5E1] dark:border-[#334155] hover:bg-[#F8F9FB] dark:hover:bg-[#191F2C]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full flex flex-col items-center justify-center p-6 cursor-pointer text-center"
                  >
                    <Upload className="w-5 h-5 text-[#DC2626] mb-2" />
                    <span className="text-sm font-medium">
                      {uploadedFiles.length > 0
                        ? isMultiFile
                          ? `${uploadedFiles.length} file${uploadedFiles.length === 1 ? '' : 's'} selected — click to add more`
                          : `${uploadedFiles[0].name} — click to replace`
                        : `Choose ${isMultiFile ? 'files' : 'file'}`}
                    </span>
                    <span className="text-xs text-[#5B6472] dark:text-[#94A3B8] mt-1">
                      Tap to browse or drag & drop · Processed locally in your browser
                    </span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={acceptAttr}
                    multiple={isMultiFile}
                    className="sr-only"
                    tabIndex={-1}
                    aria-hidden="true"
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []);
                      e.target.value = '';
                      acceptUploadedFiles(files);
                    }}
                  />
                </div>
                {uploadedFiles.length > 0 && (
                  <ul className="mt-2 divide-y divide-[#F1F3F6] dark:divide-[#191F2C] text-xs">
                    {uploadedFiles.map((f, idx) => (
                      <li key={`${f.name}-${idx}`} className="py-1.5 flex items-center justify-between gap-2">
                        <span className="truncate font-medium">
                          {f.name} <span className="font-normal text-[#5B6472]">({Math.max(1, Math.round(f.size / 1024))} KB)</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setUploadedFiles((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-red-600 hover:underline shrink-0"
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {/* Tool-Specific Controls */}
          {isTextOnly && (
            <div className="space-y-3">
              <input
                type="text"
                value={plainTitle}
                onChange={(e) => setPlainTitle(e.target.value)}
                placeholder="Document title"
                className="w-full px-3 py-2 text-sm bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg"
              />
              <textarea
                rows={8}
                value={plainText}
                onChange={(e) => setPlainText(e.target.value)}
                placeholder="Paste or type your text to convert into a multi-page PDF..."
                className="w-full px-3 py-2.5 text-sm bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg resize-y"
              />
            </div>
          )}

          {activeTool === 'pdf-to-images' && (
            <div className="flex items-center gap-3 text-sm">
              <span className="text-xs text-[#5B6472] dark:text-[#94A3B8]">Format</span>
              {(['png', 'jpeg'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setImgFormat(fmt)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border uppercase ${
                    imgFormat === fmt
                      ? 'border-[#DC2626] bg-red-50 dark:bg-red-950/40 text-[#DC2626]'
                      : 'border-[#E4E7EC] dark:border-[#252C3B]'
                  }`}
                >
                  {fmt === 'jpeg' ? 'JPG' : 'PNG'}
                </button>
              ))}
            </div>
          )}

          {(activeTool === 'page-numbers' || (activeTool === 'batch' && batchAction === 'page-numbers')) && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-[#5B6472] dark:text-[#94A3B8] mb-1">Position</label>
                <select
                  value={pageNumPos}
                  onChange={(e) => setPageNumPos(e.target.value as typeof pageNumPos)}
                  className="w-full px-2.5 py-2 text-xs bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg"
                >
                  <option value="bottom-center">Bottom Center</option>
                  <option value="bottom-right">Bottom Right</option>
                  <option value="bottom-left">Bottom Left</option>
                  <option value="top-right">Top Right</option>
                  <option value="top-center">Top Center</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#5B6472] dark:text-[#94A3B8] mb-1">Style</label>
                <select
                  value={pageNumFormat}
                  onChange={(e) => setPageNumFormat(e.target.value as typeof pageNumFormat)}
                  className="w-full px-2.5 py-2 text-xs bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg"
                >
                  <option value="page-x-of-y">Page 1 of N</option>
                  <option value="number">1, 2, 3...</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#5B6472] dark:text-[#94A3B8] mb-1">Start at</label>
                <input
                  type="number"
                  min={1}
                  value={pageNumStart}
                  onChange={(e) => setPageNumStart(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-2.5 py-2 text-xs font-mono tabular-nums bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg"
                />
              </div>
            </div>
          )}

          {(activeTool === 'watermark' || (activeTool === 'batch' && batchAction === 'watermark')) && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs text-[#5B6472] dark:text-[#94A3B8] mb-1">Watermark text</label>
                <input
                  type="text"
                  value={wmText}
                  onChange={(e) => setWmText(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-[#5B6472] dark:text-[#94A3B8] mb-1">Opacity ({Math.round(wmOpacity * 100)}%)</label>
                <input
                  type="range"
                  min={0.08}
                  max={0.7}
                  step={0.02}
                  value={wmOpacity}
                  onChange={(e) => setWmOpacity(Number(e.target.value))}
                  className="w-full accent-[#DC2626] mt-2"
                />
              </div>
              <div className="flex items-center gap-2 sm:col-span-3">
                <span className="text-xs text-[#5B6472]">Color</span>
                {['#DC2626', '#111827', '#DC2626', '#64748B'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setWmColor(c)}
                    className={`w-6 h-6 rounded-full border-2 ${wmColor === c ? 'border-[#DC2626] scale-110' : 'border-transparent'}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          )}

          {activeTool === 'split' && (
            <div className="space-y-3">
              <div className="flex gap-2">
                {(['every-page', 'fixed', 'range'] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setSplitMode(m)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
                      splitMode === m ? 'border-[#DC2626] bg-red-50 dark:bg-red-950/40 text-[#DC2626]' : 'border-[#E4E7EC] dark:border-[#252C3B]'
                    }`}
                  >
                    {m === 'every-page' ? 'Every Page' : m === 'fixed' ? 'Fixed Chunk' : 'Page Range'}
                  </button>
                ))}
              </div>
              {splitMode === 'fixed' && (
                <input
                  type="number"
                  min={1}
                  value={splitFixedCount}
                  onChange={(e) => setSplitFixedCount(Math.max(1, Number(e.target.value) || 1))}
                  placeholder="Pages per file"
                  className="w-40 px-3 py-2 text-sm font-mono bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg"
                />
              )}
              {splitMode === 'range' && (
                <input
                  type="text"
                  value={rangeInput}
                  onChange={(e) => setRangeInput(e.target.value)}
                  placeholder="e.g. 1-3, 5"
                  className="w-full px-3 py-2 text-sm font-mono bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg"
                />
              )}
            </div>
          )}

          {(activeTool === 'extract' || activeTool === 'delete-pages' || activeTool === 'duplicate' || activeTool === 'rotate') && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-[#5B6472] dark:text-[#94A3B8] mb-1">
                  {activeTool === 'rotate' ? 'Pages to rotate (blank = all pages)' : 'Page numbers / ranges (e.g. 1, 3-5)'}
                </label>
                <input
                  type="text"
                  value={rangeInput}
                  onChange={(e) => setRangeInput(e.target.value)}
                  placeholder="e.g. 1-2, 4"
                  className="w-full px-3 py-2 text-sm font-mono bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg"
                />
              </div>
              {(activeTool === 'rotate') && (
                <div className="flex gap-2">
                  {[90, 180, 270].map((deg) => (
                    <button
                      key={deg}
                      onClick={() => setRotateAngle(deg)}
                      className={`px-3 py-1.5 text-xs font-mono rounded-lg border ${
                        rotateAngle === deg ? 'border-[#DC2626] bg-red-50 dark:bg-red-950/40 text-[#DC2626]' : 'border-[#E4E7EC] dark:border-[#252C3B]'
                      }`}
                    >
                      {deg}° CW
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTool === 'reorder' && (
            <div className="space-y-2">
              <p className="text-xs text-[#5B6472] dark:text-[#94A3B8]">
                Drag and drop pages to reorder ({activeDocPageCount} page{activeDocPageCount === 1 ? '' : 's'}).
              </p>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                {reorderThumbs.map((item, idx) => (
                  <div
                    key={`${item.origIndex}-${idx}`}
                    draggable
                    onDragStart={() => setDragIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIdx === null || dragIdx === idx) return;
                      setReorderThumbs((prev) => {
                        const next = [...prev];
                        const [moved] = next.splice(dragIdx, 1);
                        next.splice(idx, 0, moved);
                        return next;
                      });
                      setDragIdx(null);
                    }}
                    className="cursor-grab active:cursor-grabbing bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg p-1.5 flex flex-col items-center gap-1"
                  >
                    <img src={item.thumb} alt={`Page ${item.origIndex + 1}`} className="w-full h-24 object-contain bg-white rounded" />
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-[#5B6472]">
                      <GripVertical className="w-3 h-3" />
                      P{item.origIndex + 1}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTool === 'compress' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  { id: 'balanced', title: 'Balanced (Lossless)', desc: 'Compresses object streams while keeping vector text razor sharp.' },
                  { id: 'strong', title: 'Strong Reduction', desc: 'Re-encodes pages at optimized JPEG resolution for maximum shrinkage.' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setCompressLevel(opt.id)}
                  className={`text-left p-3.5 rounded-xl border transition-colors ${
                    compressLevel === opt.id
                      ? 'border-[#DC2626] bg-red-50/50 dark:bg-red-950/30'
                      : 'border-[#E4E7EC] dark:border-[#252C3B]'
                  }`}
                >
                  <div className="text-sm font-semibold">{opt.title}</div>
                  <div className="text-xs text-[#5B6472] dark:text-[#94A3B8] mt-1">{opt.desc}</div>
                </button>
              ))}
            </div>
          )}

          {activeTool === 'batch' && (
            <div className="space-y-3">
              <label className="block text-xs text-[#5B6472] dark:text-[#94A3B8]">Operation to run on all selected PDFs</label>
              <select
                value={batchAction}
                onChange={(e) => setBatchAction(e.target.value as typeof batchAction)}
                className="w-full px-3 py-2 text-sm bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg"
              >
                <option value="page-numbers">Add Page Numbers</option>
                <option value="watermark">Add Watermark</option>
                <option value="rotate">Rotate All Pages (90°)</option>
                <option value="compress">Compress PDFs</option>
              </select>
            </div>
          )}

          {activeTool === 'protect' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#5B6472] dark:text-[#94A3B8] mb-1">Open password</label>
                  <input
                    type="password"
                    value={userPassword}
                    onChange={(e) => setUserPassword(e.target.value)}
                    placeholder="Enter strong password"
                    className="w-full px-3 py-2 text-sm bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#5B6472] dark:text-[#94A3B8] mb-1">Owner password (optional)</label>
                  <input
                    type="password"
                    value={ownerPassword}
                    onChange={(e) => setOwnerPassword(e.target.value)}
                    placeholder="Permissions password"
                    className="w-full px-3 py-2 text-sm bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-4 text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={allowPrinting} onChange={(e) => setAllowPrinting(e.target.checked)} className="accent-[#DC2626]" />
                  Allow printing
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={allowCopying} onChange={(e) => setAllowCopying(e.target.checked)} className="accent-[#DC2626]" />
                  Allow text copying
                </label>
              </div>
            </div>
          )}

          {activeTool === 'unlock' && (
            <div>
              <label className="block text-xs text-[#5B6472] dark:text-[#94A3B8] mb-1">Authorized document password</label>
              <input
                type="password"
                value={unlockPassword}
                onChange={(e) => setUnlockPassword(e.target.value)}
                placeholder="Enter current PDF password"
                className="w-full px-3 py-2 text-sm bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg"
              />
            </div>
          )}

          {!isReaderShortcut &&
            activeTool !== 'protect' &&
            activeTool !== 'split' &&
            activeTool !== 'batch' &&
            !activeTool.startsWith('pdf-to-') && (
              <label className="flex items-center gap-2 text-xs text-[#5B6472] dark:text-[#94A3B8] cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveToLibrary}
                  onChange={(e) => setSaveToLibrary(e.target.checked)}
                  className="accent-[#DC2626]"
                />
                Also save output PDF to my PDFLY library
              </label>
            )}

          {resultNote && (
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg px-3.5 py-2.5">
              <Check className="w-4 h-4 shrink-0" />
              {resultNote}
            </div>
          )}

          <div className="flex justify-end pt-2 border-t border-[#E4E7EC] dark:border-[#252C3B]">
            <button
              onClick={runTool}
              disabled={processing}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-medium bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg transition-colors disabled:opacity-60"
            >
              {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              {isReaderShortcut ? 'Open in PDF Editor' : `Run ${currentDef.name}`}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const SECTION_GROUPS: Array<{ id: Exclude<Category, 'all'>; title: string; subtitle: string }> = [
    { id: 'utilities', title: t.catUtilities, subtitle: t.qrSubtitle },
    { id: 'edit', title: t.catEdit, subtitle: 'Markup, numbering, and stamps' },
    { id: 'convert', title: t.catConvert, subtitle: 'Seamless bi-directional conversion' },
    { id: 'organize', title: t.catOrganize, subtitle: 'Restructure pages and optimize size' },
    { id: 'security', title: t.catSecurity, subtitle: 'Encryption, signatures, and redaction' },
  ];

  const renderToolCard = (tool: ToolDef) => {
    const Icon = tool.icon;
    return (
      <button
        key={tool.id}
        onClick={() => setActiveTool(tool.id)}
        className="group btn-tactile surface-card surface-card-hover text-left p-4 bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] hover:border-[#DC2626]/50 dark:hover:border-[#EF4444]/50 rounded-2xl flex items-start gap-3.5"
      >
        <div className="w-10 h-10 rounded-xl bg-[#F1F3F6] dark:bg-[#191F2C] group-hover:bg-red-50 dark:group-hover:bg-red-950/60 text-[#DC2626] dark:text-[#F87171] flex items-center justify-center shrink-0 transition-colors">
          <Icon className="w-[18px] h-[18px]" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[14px] font-semibold text-[#111827] dark:text-[#F8FAFC] truncate">
              {tool.name}
            </h3>
            <ArrowUpRight className="w-3.5 h-3.5 text-[#94A3B8] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
          </div>
          <p className="text-xs text-[#5B6472] dark:text-[#94A3B8] mt-0.5 leading-snug">{tool.desc}</p>
        </div>
      </button>
    );
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-7 animate-pdfly-in">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">{t.toolsTitle}</h1>
          <p className="text-sm text-[#5B6472] dark:text-[#94A3B8] mt-1">
            {t.toolsSubtitle}
          </p>
        </div>
        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={toolSearch}
            onChange={(e) => setToolSearch(e.target.value)}
            placeholder={t.searchToolsPlaceholder}
            className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-xl surface-card focus:outline-none focus:ring-2 focus:ring-[#DC2626]/25 focus:border-[#DC2626]"
          />
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#EAECEF] dark:bg-[#171C28] rounded-xl w-fit overflow-x-auto max-w-full">
        {(
          [
            { id: 'all', label: t.allPdfTools },
            { id: 'utilities', label: t.catUtilities },
            { id: 'edit', label: t.catEdit },
            { id: 'convert', label: t.catConvert },
            { id: 'organize', label: t.catOrganize },
            { id: 'security', label: t.catSecurity },
          ] as const
        ).map((c) => (
          <button
            key={c.id}
            onClick={() => setCategory(c.id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-all ${
              category === c.id
                ? 'bg-white dark:bg-[#121620] text-[#111827] dark:text-[#F8FAFC] shadow-xs'
                : 'text-[#5B6472] dark:text-[#94A3B8]'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {visibleTools.length === 0 ? (
        <div className="bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-2xl p-10 text-center text-sm text-[#5B6472]">
          No tools match "{toolSearch}".
        </div>
      ) : category === 'all' && !toolSearch.trim() ? (
        <div className="space-y-8">
          {SECTION_GROUPS.map((grp) => {
            const grpTools = visibleTools.filter((t) => t.category === grp.id);
            if (!grpTools.length) return null;
            return (
              <section key={grp.id} className="space-y-3">
                <div className="flex items-baseline gap-2.5 border-b border-[#E4E7EC] dark:border-[#252C3B] pb-2">
                  <h2 className="text-[16px] font-semibold text-[#111827] dark:text-[#F8FAFC]">
                    {grp.title}
                  </h2>
                  <span className="text-xs text-[#5B6472] dark:text-[#94A3B8]">{grp.subtitle}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {grpTools.map(renderToolCard)}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {visibleTools.map(renderToolCard)}
        </div>
      )}
    </div>
  );
}
