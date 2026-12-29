import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarcodeFormat,
  BrowserMultiFormatReader,
  DecodeHintType,
  HTMLCanvasElementLuminanceSource,
  BinaryBitmap,
  HybridBinarizer,
  MultiFormatReader,
} from '@zxing/library';
import QRCode from 'qrcode';
import { PDFDocument } from '@cantoo/pdf-lib';
import {
  ArrowLeft,
  Camera,
  Check,
  Copy,
  Download,
  ExternalLink,
  FilePlus2,
  FileText,
  Flashlight,
  FlashlightOff,
  History,
  ImagePlus,
  Loader2,
  QrCode,
  RefreshCw,
  ScanBarcode,
  ScanLine,
  Search,
  Share2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { PdfDocumentRecord } from '../types/pdf';
import { getDocumentBlob } from '../lib/indexedDb';
import { destroyPdfDoc, downloadBytes, loadPdfJsDoc, shareOrDownloadFile } from '../lib/pdfEngine';
import { imageDataUrlsToSearchablePdf } from '../lib/pdfTools';
import { useLanguage } from '../lib/LanguageContext';

type QrTab = 'qr' | 'barcode' | 'gallery' | 'create' | 'history';
type QrPayloadType = 'url' | 'text' | 'phone' | 'email' | 'contact' | 'wifi' | 'pdf';

interface ScanRecord {
  id: string;
  format: string;
  text: string;
  scannedAt: number;
  source: 'camera' | 'image' | 'pdf';
  page?: number;
}

const HISTORY_KEY = 'pdfly-qr-history-v1';

const ALL_FORMATS = [
  BarcodeFormat.QR_CODE,
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.CODE_128,
  BarcodeFormat.CODE_39,
  BarcodeFormat.ITF,
  BarcodeFormat.PDF_417,
  BarcodeFormat.DATA_MATRIX,
  BarcodeFormat.AZTEC,
];

function isSafeHttpUrl(val: string): boolean {
  try {
    const u = new URL(val.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function formatName(fmt?: BarcodeFormat): string {
  switch (fmt) {
    case BarcodeFormat.QR_CODE:
      return 'QR Code';
    case BarcodeFormat.EAN_13:
      return 'EAN-13';
    case BarcodeFormat.EAN_8:
      return 'EAN-8';
    case BarcodeFormat.UPC_A:
      return 'UPC-A';
    case BarcodeFormat.UPC_E:
      return 'UPC-E';
    case BarcodeFormat.CODE_128:
      return 'Code 128';
    case BarcodeFormat.CODE_39:
      return 'Code 39';
    case BarcodeFormat.ITF:
      return 'ITF';
    case BarcodeFormat.PDF_417:
      return 'PDF417';
    case BarcodeFormat.DATA_MATRIX:
      return 'Data Matrix';
    case BarcodeFormat.AZTEC:
      return 'Aztec';
    default:
      return 'Code';
  }
}

function loadHistory(): ScanRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 200) : [];
  } catch {
    return [];
  }
}

function saveHistory(items: ScanRecord[]) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 200)));
  } catch {
    // ignore quota errors
  }
}

function decodeCanvasWithRotations(canvas: HTMLCanvasElement): { text: string; format: string } | null {
  const hints = new Map();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, ALL_FORMATS);
  hints.set(DecodeHintType.TRY_HARDER, true);
  const reader = new MultiFormatReader();
  reader.setHints(hints);

  const tryOne = (c: HTMLCanvasElement) => {
    try {
      const source = new HTMLCanvasElementLuminanceSource(c);
      const bitmap = new BinaryBitmap(new HybridBinarizer(source));
      const res = reader.decode(bitmap);
      return { text: res.getText(), format: formatName(res.getBarcodeFormat()) };
    } catch {
      return null;
    }
  };

  // Try upright first
  const direct = tryOne(canvas);
  if (direct) return direct;

  // Try 90, 180, 270 degree rotations for tilted / sideways codes
  for (const deg of [90, 180, 270]) {
    const rc = document.createElement('canvas');
    const swap = deg === 90 || deg === 270;
    rc.width = swap ? canvas.height : canvas.width;
    rc.height = swap ? canvas.width : canvas.height;
    const ctx = rc.getContext('2d');
    if (!ctx) continue;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, rc.width, rc.height);
    ctx.translate(rc.width / 2, rc.height / 2);
    ctx.rotate((deg * Math.PI) / 180);
    ctx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
    const res = tryOne(rc);
    if (res) return res;
  }
  return null;
}

function dataUrlToBytes(url: string): Uint8Array {
  const bin = atob(url.split(',')[1] || '');
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

interface QrScannerViewProps {
  documents: PdfDocumentRecord[];
  onBack: () => void;
  onSaveNewPdf: (title: string, bytes: Uint8Array, source: 'created' | 'converted') => Promise<PdfDocumentRecord>;
  onOpenDocumentInReader: (doc: PdfDocumentRecord) => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export function QrScannerView({
  documents,
  onBack,
  onSaveNewPdf,
  onOpenDocumentInReader,
  onNotify,
}: QrScannerViewProps) {
  const { t } = useLanguage();
  const [tab, setTab] = useState<QrTab>('qr');
  const [history, setHistory] = useState<ScanRecord[]>(() => loadHistory());
  const [historyQuery, setHistoryQuery] = useState('');
  const [activeResult, setActiveResult] = useState<ScanRecord | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Camera state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceIdx, setDeviceIdx] = useState(0);
  const [torchOn, setTorchOn] = useState(false);
  const [scanPhase, setScanPhase] = useState<'idle' | 'looking' | 'detecting' | 'reading' | 'success'>('idle');
  const [pageHidden, setPageHidden] = useState(false);
  const scanCommittedRef = useRef(false);
  const detectTimerRef = useRef<number | null>(null);
  const readingTimerRef = useRef<number | null>(null);
  const successTimerRef = useRef<number | null>(null);

  // Gallery / PDF scan state
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const pdfScanInputRef = useRef<HTMLInputElement | null>(null);
  const [galleryBusy, setGalleryBusy] = useState(false);
  const [galleryResults, setGalleryResults] = useState<ScanRecord[]>([]);
  const [selectedScanDocId, setSelectedScanDocId] = useState('');

  // QR generator state
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const [qrType, setQrType] = useState<QrPayloadType>('url');
  const [qrUrl, setQrUrl] = useState('https://');
  const [qrText, setQrText] = useState('');
  const [qrPhone, setQrPhone] = useState('');
  const [qrEmail, setQrEmail] = useState('');
  const [qrEmailSubject, setQrEmailSubject] = useState('');
  const [qrName, setQrName] = useState('');
  const [qrOrg, setQrOrg] = useState('');
  const [qrContactPhone, setQrContactPhone] = useState('');
  const [qrContactEmail, setQrContactEmail] = useState('');
  const [wifiSsid, setWifiSsid] = useState('');
  const [wifiPass, setWifiPass] = useState('');
  const [wifiEnc, setWifiEnc] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [qrPdfDocId, setQrPdfDocId] = useState('');
  const [qrFg, setQrFg] = useState('#111827');
  const [qrBg, setQrBg] = useState('#FFFFFF');
  const [qrLogoUrl, setQrLogoUrl] = useState('');
  const [insertDocId, setInsertDocId] = useState('');
  const [insertPage, setInsertPage] = useState(1);
  const [insertCorner, setInsertCorner] = useState<'bottom-right' | 'bottom-left' | 'top-right'>('bottom-right');
  const [qrBusy, setQrBusy] = useState(false);

  const activeDocs = useMemo(() => documents.filter((d) => !d.trashed && d.hasBlob !== false), [documents]);

  useEffect(() => {
    if (!selectedScanDocId && activeDocs[0]) setSelectedScanDocId(activeDocs[0].id);
    if (!qrPdfDocId && activeDocs[0]) setQrPdfDocId(activeDocs[0].id);
    if (!insertDocId && activeDocs[0]) setInsertDocId(activeDocs[0].id);
  }, [activeDocs, selectedScanDocId, qrPdfDocId, insertDocId]);

  const clearTimers = useCallback(() => {
    if (detectTimerRef.current !== null) {
      window.clearTimeout(detectTimerRef.current);
      detectTimerRef.current = null;
    }
    if (readingTimerRef.current !== null) {
      window.clearTimeout(readingTimerRef.current);
      readingTimerRef.current = null;
    }
    if (successTimerRef.current !== null) {
      window.clearTimeout(successTimerRef.current);
      successTimerRef.current = null;
    }
  }, []);

  const stopCamera = useCallback(() => {
    clearTimers();
    scanCommittedRef.current = false;
    try {
      readerRef.current?.reset();
    } catch {
      // ignore
    }
    readerRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setScanPhase('idle');
    setTorchOn(false);
  }, [clearTimers]);

  useEffect(() => {
    const onVis = () => setPageHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      stopCamera();
    };
  }, [stopCamera]);

  useEffect(() => {
    if (tab !== 'qr' && tab !== 'barcode') {
      stopCamera();
    }
  }, [tab, stopCamera]);

  const pushHistoryRecord = useCallback((rec: ScanRecord) => {
    setHistory((prev) => {
      const next = [rec, ...prev.filter((p) => p.id !== rec.id)].slice(0, 200);
      saveHistory(next);
      return next;
    });
  }, []);

  const startCamera = useCallback(
    async (explicitDeviceIdx?: number) => {
      stopCamera();
      setCameraError('');
      setActiveResult(null);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Camera access is not supported in this browser. Try Scan from Gallery instead.');
        return;
      }

      try {
        const hints = new Map();
        hints.set(
          DecodeHintType.POSSIBLE_FORMATS,
          tab === 'qr' ? [BarcodeFormat.QR_CODE] : ALL_FORMATS
        );
        hints.set(DecodeHintType.TRY_HARDER, true);

        let stream: MediaStream;
        if (explicitDeviceIdx !== undefined && devices[explicitDeviceIdx]?.deviceId) {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
              deviceId: { exact: devices[explicitDeviceIdx].deviceId },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          });
        } else {
          // Always prefer the back (environment) camera by default rather than enumerateDevices()[0]
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: false,
              video: {
                facingMode: { exact: 'environment' },
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
            });
          } catch (envErr) {
            const errName = (envErr as { name?: string })?.name || '';
            if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
              throw envErr;
            }
            stream = await navigator.mediaDevices.getUserMedia({
              audio: false,
              video: {
                facingMode: { ideal: 'environment' },
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
            });
          }
        }

        streamRef.current = stream;

        const videoEl = videoRef.current;
        if (!videoEl) {
          stopCamera();
          return;
        }
        videoEl.srcObject = stream;
        await videoEl.play();

        // Re-enumerate after permission/play so labels & deviceIds are populated, sorting rear cameras first
        try {
          const rawList = (await navigator.mediaDevices.enumerateDevices()).filter(
            (d) => d.kind === 'videoinput'
          );
          const rearRe = /back|rear|environment/i;
          const sortedList = [...rawList].sort((a, b) => {
            const aRear = rearRe.test(a.label) ? 0 : 1;
            const bRear = rearRe.test(b.label) ? 0 : 1;
            return aRear - bRear;
          });
          setDevices(sortedList);
          const activeTrack = stream.getVideoTracks()[0];
          const activeId = activeTrack?.getSettings?.().deviceId;
          if (activeId) {
            const matchedIdx = sortedList.findIndex((d) => d.deviceId === activeId);
            if (matchedIdx >= 0) setDeviceIdx(matchedIdx);
          }
        } catch {
          // ignore enumerate failures
        }

        scanCommittedRef.current = false;
        setCameraActive(true);
        setScanPhase('looking');

        const reader = new BrowserMultiFormatReader(hints, 160);
        readerRef.current = reader;

        reader.decodeFromStream(stream, videoEl, (result, err) => {
          if (scanCommittedRef.current) return;

          if (result) {
            scanCommittedRef.current = true;
            clearTimers();
            // Trigger downward sweep ("Reading information...") before green confirmation
            setScanPhase('reading');
            const rec: ScanRecord = {
              id: `scan_${Date.now()}`,
              format: formatName(result.getBarcodeFormat()),
              text: result.getText(),
              scannedAt: Date.now(),
              source: 'camera',
            };
            pushHistoryRecord(rec);
            if (navigator.vibrate) navigator.vibrate(60);

            readingTimerRef.current = window.setTimeout(() => {
              setScanPhase('success');
              successTimerRef.current = window.setTimeout(() => {
                setActiveResult(rec);
                stopCamera();
                onNotify('success', `Scanned ${rec.format}.`);
              }, 850);
            }, 920);
            return;
          }

          // Real ZXing candidate detection: ChecksumException or FormatException means a code-like pattern was spotted
          const errName = (err as { name?: string } | undefined)?.name || '';
          if (errName === 'ChecksumException' || errName === 'FormatException') {
            setScanPhase('detecting');
            if (detectTimerRef.current !== null) window.clearTimeout(detectTimerRef.current);
            detectTimerRef.current = window.setTimeout(() => {
              if (!scanCommittedRef.current) setScanPhase('looking');
            }, 520);
          }
        });
      } catch (err) {
        stopCamera();
        const name = (err as { name?: string })?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraError('Camera permission was denied. Allow camera access in browser settings or use Scan from Gallery.');
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setCameraError('No camera found on this device. Use Scan from Gallery instead.');
        } else {
          setCameraError(err instanceof Error ? err.message : 'Unable to start camera.');
        }
      }
    },
    [clearTimers, devices, onNotify, pushHistoryRecord, stopCamera, tab]
  );

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) {
      onNotify('info', 'Start the camera first to turn on the torch.');
      return;
    }
    try {
      const next = !torchOn;
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      onNotify('info', "Flashlight isn't supported by this camera or browser.");
    }
  };

  const switchCamera = () => {
    if (devices.length < 2) return;
    const nextIdx = (deviceIdx + 1) % devices.length;
    setDeviceIdx(nextIdx);
    startCamera(nextIdx);
  };

  const handleGalleryImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setGalleryBusy(true);
    setGalleryResults([]);
    setActiveResult(null);
    try {
      const url = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => (typeof r.result === 'string' ? resolve(r.result) : reject(new Error('Read failed')));
        r.onerror = () => reject(new Error('Could not read image.'));
        r.readAsDataURL(file);
      });
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = () => reject(new Error('Invalid image file.'));
        im.src = url;
      });
      const maxSide = 1600;
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height, 1));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * scale));
      c.height = Math.max(1, Math.round(img.height * scale));
      const ctx = c.getContext('2d');
      if (!ctx) throw new Error('Could not read image canvas.');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);

      const decoded = decodeCanvasWithRotations(c);
      if (!decoded) {
        onNotify('info', 'No QR code or barcode detected in this image.');
        return;
      }
      const rec: ScanRecord = {
        id: `img_${Date.now()}`,
        format: decoded.format,
        text: decoded.text,
        scannedAt: Date.now(),
        source: 'image',
      };
      setGalleryResults([rec]);
      setActiveResult(rec);
      pushHistoryRecord(rec);
      onNotify('success', `Found ${rec.format} in image.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to scan image.');
    } finally {
      setGalleryBusy(false);
    }
  };

  const scanPdfBytes = async (bytes: Uint8Array, label: string) => {
    setGalleryBusy(true);
    setGalleryResults([]);
    setActiveResult(null);
    let doc = null;
    try {
      doc = await loadPdfJsDoc(bytes);
      const found: ScanRecord[] = [];
      const maxPages = Math.min(doc.numPages, 25);
      for (let p = 1; p <= maxPages; p++) {
        const page = await doc.getPage(p);
        const vp1 = page.getViewport({ scale: 1 });
        const sc = Math.min(2.5, 1600 / Math.max(vp1.width, vp1.height, 1));
        const vp = page.getViewport({ scale: sc });
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.floor(vp.width));
        c.height = Math.max(1, Math.floor(vp.height));
        const ctx = c.getContext('2d');
        if (!ctx) continue;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, c.width, c.height);
        await page.render({ canvasContext: ctx, viewport: vp, canvas: c }).promise;

        const decoded = decodeCanvasWithRotations(c);
        if (decoded) {
          const rec: ScanRecord = {
            id: `pdf_${Date.now()}_${p}`,
            format: decoded.format,
            text: decoded.text,
            scannedAt: Date.now(),
            source: 'pdf',
            page: p,
          };
          found.push(rec);
          pushHistoryRecord(rec);
        }
      }
      setGalleryResults(found);
      if (found.length > 0) {
        setActiveResult(found[0]);
        onNotify('success', `Found ${found.length} code${found.length === 1 ? '' : 's'} inside "${label}".`);
      } else {
        onNotify('info', `No QR codes or barcodes found in "${label}".`);
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to scan PDF pages.');
    } finally {
      if (doc) await destroyPdfDoc(doc);
      setGalleryBusy(false);
    }
  };

  const handleScanLibraryPdf = async () => {
    const rec = activeDocs.find((d) => d.id === selectedScanDocId);
    if (!rec) return;
    const bytes = await getDocumentBlob(rec.id);
    if (!bytes) {
      onNotify('error', 'This PDF is not stored locally on this device.');
      return;
    }
    await scanPdfBytes(bytes, rec.title);
  };

  const handleUploadPdfToScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const bytes = new Uint8Array(await f.arrayBuffer());
    await scanPdfBytes(bytes, f.name);
  };

  // Build QR payload string from active generator type
  const qrPayload = useMemo(() => {
    switch (qrType) {
      case 'url':
        return qrUrl.trim() === 'https://' ? '' : qrUrl.trim();
      case 'text':
        return qrText.trim();
      case 'phone':
        return qrPhone.trim() ? `tel:${qrPhone.trim()}` : '';
      case 'email':
        return qrEmail.trim()
          ? `mailto:${qrEmail.trim()}${qrEmailSubject.trim() ? `?subject=${encodeURIComponent(qrEmailSubject.trim())}` : ''}`
          : '';
      case 'contact': {
        if (!qrName.trim() && !qrContactPhone.trim() && !qrContactEmail.trim()) return '';
        return [
          'BEGIN:VCARD',
          'VERSION:3.0',
          `FN:${qrName.trim()}`,
          qrOrg.trim() ? `ORG:${qrOrg.trim()}` : '',
          qrContactPhone.trim() ? `TEL:${qrContactPhone.trim()}` : '',
          qrContactEmail.trim() ? `EMAIL:${qrContactEmail.trim()}` : '',
          'END:VCARD',
        ]
          .filter(Boolean)
          .join('\n');
      }
      case 'wifi':
        return wifiSsid.trim()
          ? `WIFI:T:${wifiEnc};S:${wifiSsid.trim()};P:${wifiPass};;`
          : '';
      case 'pdf': {
        const docRec = activeDocs.find((d) => d.id === qrPdfDocId);
        if (!docRec) return '';
        return `${window.location.origin}/?doc=${encodeURIComponent(docRec.id)}&title=${encodeURIComponent(docRec.title)}`;
      }
    }
  }, [
    qrType,
    qrUrl,
    qrText,
    qrPhone,
    qrEmail,
    qrEmailSubject,
    qrName,
    qrOrg,
    qrContactPhone,
    qrContactEmail,
    wifiSsid,
    wifiPass,
    wifiEnc,
    qrPdfDocId,
    activeDocs,
  ]);

  // Render live QR code onto canvas with optional centered logo
  useEffect(() => {
    if (tab !== 'create' || !qrCanvasRef.current) return;
    const canvas = qrCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!qrPayload) {
      canvas.width = 512;
      canvas.height = 512;
      ctx.fillStyle = qrBg;
      ctx.fillRect(0, 0, 512, 512);
      ctx.fillStyle = '#9CA3AF';
      ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Enter details to preview QR', 256, 260);
      return;
    }

    (async () => {
      try {
        await QRCode.toCanvas(canvas, qrPayload, {
          width: 512,
          margin: 2,
          errorCorrectionLevel: qrLogoUrl ? 'H' : 'M',
          color: { dark: qrFg, light: qrBg },
        });
        if (qrLogoUrl) {
          const logo = new Image();
          logo.onload = () => {
            const size = 96;
            const x = (canvas.width - size) / 2;
            const y = (canvas.height - size) / 2;
            ctx.fillStyle = qrBg;
            ctx.beginPath();
            ctx.roundRect(x - 10, y - 10, size + 20, size + 20, 16);
            ctx.fill();
            ctx.drawImage(logo, x, y, size, size);
          };
          logo.src = qrLogoUrl;
        }
      } catch (err) {
        console.error('QR render error:', err);
      }
    })();
  }, [tab, qrPayload, qrFg, qrBg, qrLogoUrl]);

  const handleDownloadQr = (fmt: 'png' | 'jpeg') => {
    if (!qrCanvasRef.current || !qrPayload) return;
    const mime = fmt === 'jpeg' ? 'image/jpeg' : 'image/png';
    const bytes = dataUrlToBytes(qrCanvasRef.current.toDataURL(mime, 0.95));
    downloadBytes(bytes, `QR_Code.${fmt === 'jpeg' ? 'jpg' : 'png'}`, mime);
    onNotify('success', `Downloaded QR code (${fmt.toUpperCase()}).`);
  };

  const handleShareQr = async () => {
    if (!qrCanvasRef.current || !qrPayload) return;
    const bytes = dataUrlToBytes(qrCanvasRef.current.toDataURL('image/png'));
    const res = await shareOrDownloadFile(bytes, 'QR_Code.png', 'image/png');
    onNotify('success', res === 'shared' ? 'Shared QR code.' : 'Downloaded QR code.');
  };

  const handleExportQrPdf = async () => {
    if (!qrCanvasRef.current || !qrPayload) return;
    setQrBusy(true);
    try {
      const url = qrCanvasRef.current.toDataURL('image/png');
      const pdfBytes = await imageDataUrlsToSearchablePdf([{ dataUrl: url, ocrText: qrPayload }]);
      const saved = await onSaveNewPdf('QR Code', pdfBytes, 'created');
      downloadBytes(pdfBytes, 'QR_Code.pdf');
      onNotify('success', `Saved "${saved.title}" to Library.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to export PDF.');
    } finally {
      setQrBusy(false);
    }
  };

  const handleInsertQrIntoPdf = async () => {
    if (!qrCanvasRef.current || !qrPayload) return;
    const targetDoc = activeDocs.find((d) => d.id === insertDocId);
    if (!targetDoc) {
      onNotify('error', 'Choose a PDF from your library first.');
      return;
    }
    setQrBusy(true);
    try {
      const srcBytes = await getDocumentBlob(targetDoc.id);
      if (!srcBytes) throw new Error('Source PDF not stored on this device.');
      const pdfDoc = await PDFDocument.load(srcBytes, { ignoreEncryption: true });
      const pages = pdfDoc.getPages();
      const idx = Math.max(0, Math.min(pages.length - 1, insertPage - 1));
      const page = pages[idx];
      const { width, height } = page.getSize();
      const qrPngBytes = dataUrlToBytes(qrCanvasRef.current.toDataURL('image/png'));
      const qrImg = await pdfDoc.embedPng(qrPngBytes);
      const size = Math.min(96, width * 0.2);
      const pad = 28;
      const x = insertCorner === 'bottom-left' ? pad : width - size - pad;
      const y = insertCorner === 'top-right' ? height - size - pad : pad;
      page.drawImage(qrImg, { x, y, width: size, height: size });
      const out = await pdfDoc.save();
      const saved = await onSaveNewPdf(`${targetDoc.title} (QR)`, out, 'converted');
      onNotify('success', `Inserted QR code onto page ${idx + 1}.`);
      onOpenDocumentInReader(saved);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not insert QR into PDF.');
    } finally {
      setQrBusy(false);
    }
  };

  const copyText = async (txt: string, id: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
      onNotify('success', 'Copied to clipboard.');
    } catch {
      onNotify('error', 'Could not copy automatically.');
    }
  };

  const shareText = async (txt: string) => {
    if (navigator.share) {
      try {
        await navigator.share({ text: txt });
        return;
      } catch {
        // cancelled
      }
    }
    copyText(txt, 'share');
  };

  const filteredHistory = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (h) => h.text.toLowerCase().includes(q) || h.format.toLowerCase().includes(q)
    );
  }, [history, historyQuery]);

  const TABS: Array<{ id: QrTab; label: string; icon: typeof QrCode }> = [
    { id: 'qr', label: t.qrTabScan, icon: QrCode },
    { id: 'barcode', label: t.qrTabBarcode, icon: ScanBarcode },
    { id: 'gallery', label: t.qrTabGallery, icon: ImagePlus },
    { id: 'create', label: t.qrTabCreate, icon: FilePlus2 },
    { id: 'history', label: t.qrTabHistory, icon: History },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 animate-pdfly-in">
      <button
        onClick={() => {
          stopCamera();
          onBack();
        }}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5B6472] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-white"
      >
        <ArrowLeft className="w-4 h-4" />
        {t.allPdfTools}
      </button>

      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">{t.qrTitle}</h1>
        <p className="text-sm text-[#5B6472] dark:text-[#94A3B8]">{t.qrSubtitle}</p>
      </div>

      {/* Mode Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setTab(item.id);
                setActiveResult(null);
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors border ${
                active
                  ? 'bg-[#DC2626] border-[#DC2626] text-white'
                  : 'bg-white dark:bg-[#141821] border-[#E5E7EB] dark:border-[#262B36] text-[#4B5563] dark:text-[#9CA3AF] hover:border-[#DC2626]/40'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Active Scan Result Card (Never auto-opens links!) */}
      {activeResult && (
        <div className="rounded-2xl bg-white dark:bg-[#141821] border border-emerald-300 dark:border-emerald-800/60 p-5 space-y-3 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {t.qrResultTitle} · {activeResult.format}
                {activeResult.page ? ` · Page ${activeResult.page}` : ''}
              </div>
              <div className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] mt-0.5 tabular-nums">
                {new Date(activeResult.scannedAt).toLocaleString()}
              </div>
            </div>
            <button
              onClick={() => setActiveResult(null)}
              aria-label="Close result"
              className="p-1.5 rounded-lg hover:bg-[#F3F4F6] dark:hover:bg-[#1F2533]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F8F9FB] dark:bg-[#0D1017] border border-[#E5E7EB] dark:border-[#262B36] text-sm font-mono break-all select-all">
            {activeResult.text}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => copyText(activeResult.text, activeResult.id)}
              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-xs font-semibold"
            >
              {copiedId === activeResult.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {t.qrCopy}
            </button>
            <button
              onClick={() => shareText(activeResult.text)}
              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg border border-[#E5E7EB] dark:border-[#2D3546] text-xs font-semibold"
            >
              <Share2 className="w-3.5 h-3.5" />
              {t.qrShare}
            </button>
            <button
              onClick={() => {
                pushHistoryRecord(activeResult);
                onNotify('success', 'Saved to scan history.');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg border border-[#E5E7EB] dark:border-[#2D3546] text-xs font-semibold"
            >
              <History className="w-3.5 h-3.5" />
              {t.qrSaveResult}
            </button>
            {isSafeHttpUrl(activeResult.text) && (
              <a
                href={activeResult.text.trim()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                {t.qrOpenLink}
              </a>
            )}
          </div>
        </div>
      )}

      {/* LIVE CAMERA SCANNER (QR & Barcode) */}
      {(tab === 'qr' || tab === 'barcode') && (
        <div className="rounded-2xl bg-[#0B0E14] border border-[#1E2634] overflow-hidden p-4 sm:p-6 space-y-4 text-white">
          <div className="relative mx-auto max-w-lg aspect-[4/3] rounded-2xl overflow-hidden bg-black flex items-center justify-center">
            <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />

            {/* Top-right Quick Camera Controls (Torch Light & Camera Switch) */}
            {cameraActive && (
              <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleTorch}
                  aria-label={torchOn ? 'Turn off torch light' : 'Turn on torch light'}
                  title={torchOn ? 'Turn off torch light' : 'Turn on torch light'}
                  className={`w-10 h-10 rounded-full flex items-center justify-center backdrop-blur-md border transition-colors ${
                    torchOn
                      ? 'bg-amber-400 text-black border-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.65)]'
                      : 'bg-black/55 hover:bg-black/75 text-white border-white/15'
                  }`}
                >
                  {torchOn ? <FlashlightOff className="w-4 h-4" /> : <Flashlight className="w-4 h-4" />}
                </button>
                {devices.length > 1 && (
                  <button
                    type="button"
                    onClick={switchCamera}
                    aria-label={t.qrSwitchCamera}
                    title={t.qrSwitchCamera}
                    className="w-10 h-10 rounded-full flex items-center justify-center bg-black/55 hover:bg-black/75 text-white backdrop-blur-md border border-white/15 transition-colors"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            {/* Centered Transparent Viewfinder with Animated Corner Brackets & 60 FPS Laser Beam */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div
                className={`relative rounded-2xl shadow-[0_0_0_9999px_rgba(4,6,10,0.58)] overflow-hidden transition-colors duration-300 ${
                  tab === 'barcode' ? 'w-[82%] h-[38%]' : 'w-[60%] aspect-square'
                } ${scanPhase === 'success' ? 'bg-emerald-500/15' : ''}`}
              >
                {/* Four Animated Glowing Corner Brackets */}
                {(['tl', 'tr', 'bl', 'br'] as const).map((pos) => {
                  const isSuccess = scanPhase === 'success';
                  const baseColor = isSuccess ? 'border-emerald-400' : scanPhase === 'detecting' || scanPhase === 'reading' ? 'border-amber-400' : 'border-[#EF4444]';
                  const posCls =
                    pos === 'tl'
                      ? 'top-0 left-0 border-t-[4px] border-l-[4px] rounded-tl-2xl'
                      : pos === 'tr'
                        ? 'top-0 right-0 border-t-[4px] border-r-[4px] rounded-tr-2xl'
                        : pos === 'bl'
                          ? 'bottom-0 left-0 border-b-[4px] border-l-[4px] rounded-bl-2xl'
                          : 'bottom-0 right-0 border-b-[4px] border-r-[4px] rounded-br-2xl';
                  return (
                    <span
                      key={pos}
                      className={`absolute w-8 h-8 transition-colors duration-300 ${posCls} ${baseColor} ${
                        cameraActive && !isSuccess && !pageHidden ? 'pdfly-corner-pulse' : ''
                      }`}
                    />
                  );
                })}

                {/* Smooth Moving Horizontal Laser Beam with Soft Fading Light Trail */}
                {cameraActive && scanPhase !== 'success' && (
                  <div
                    className={`${
                      scanPhase === 'reading' ? 'pdfly-laser-confirm-down' : 'pdfly-laser-track'
                    } ${pageHidden ? 'pdfly-paused' : ''}`}
                  >
                    <div
                      className={`pdfly-laser-trail ${
                        scanPhase === 'reading' ? 'pdfly-laser-trail-reading' : ''
                      }`}
                    />
                    <div
                      className={`pdfly-laser-beam ${
                        scanPhase === 'reading' ? 'pdfly-laser-beam-reading' : ''
                      }`}
                    />
                  </div>
                )}

                {/* Green Checkmark Confirmation Overlay on Real Scan */}
                {scanPhase === 'success' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-emerald-950/60 backdrop-blur-[2px]">
                    <div className="w-16 h-16 rounded-full bg-emerald-500 shadow-[0_0_28px_rgba(16,185,129,0.75)] flex items-center justify-center pdfly-success-pop">
                      <svg viewBox="0 0 28 28" className="w-9 h-9" fill="none">
                        <path
                          d="M6.5 14.5L11.8 19.8L22 9"
                          stroke="#FFFFFF"
                          strokeWidth="3.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="pdfly-check-path"
                        />
                      </svg>
                    </div>
                    <span className="text-sm font-semibold text-emerald-100 tracking-tight">
                      Scan successful
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Live Honest Scanning Status Pill */}
            {cameraActive && (
              <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-black/70 backdrop-blur-md border border-white/10 flex items-center gap-2 text-xs font-medium whitespace-nowrap">
                <span
                  className={`w-2 h-2 rounded-full ${
                    scanPhase === 'success'
                      ? 'bg-emerald-400'
                      : scanPhase === 'detecting' || scanPhase === 'reading'
                        ? 'bg-amber-400 animate-pulse'
                        : 'bg-[#EF4444] animate-pulse'
                  }`}
                />
                <span>
                  {scanPhase === 'success'
                    ? 'Scan successful'
                    : scanPhase === 'reading'
                      ? 'Reading information...'
                      : scanPhase === 'detecting'
                        ? 'Detecting code...'
                        : tab === 'barcode'
                          ? 'Looking for barcode...'
                          : 'Looking for QR code...'}
                </span>
              </div>
            )}

            {!cameraActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center bg-black/78">
                <ScanLine className="w-10 h-10 text-[#EF4444]" />
                <p className="text-sm text-gray-200 max-w-xs">
                  {cameraError ||
                    (tab === 'qr'
                      ? 'Point your camera at any QR code to decode it instantly.'
                      : 'Supports EAN-13, EAN-8, UPC-A, UPC-E, Code 128, Code 39, ITF, PDF417 & Data Matrix.')}
                </p>
                <button
                  onClick={() => startCamera()}
                  className="inline-flex items-center gap-2 px-5 h-11 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-semibold shadow-lg shadow-red-600/25"
                >
                  <Camera className="w-4 h-4" />
                  {t.qrStartCamera}
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {cameraActive && (
              <>
                <button
                  onClick={stopCamera}
                  className="inline-flex items-center gap-2 px-4 h-10 rounded-full bg-white/10 hover:bg-white/20 text-sm font-medium"
                >
                  <X className="w-4 h-4" />
                  {t.qrStopCamera}
                </button>
                <button
                  onClick={toggleTorch}
                  className={`inline-flex items-center gap-2 px-4 h-10 rounded-full text-sm font-medium transition-colors ${
                    torchOn
                      ? 'bg-amber-400 text-black shadow-[0_0_16px_rgba(251,191,36,0.5)]'
                      : 'bg-white/10 hover:bg-white/20 text-white'
                  }`}
                >
                  {torchOn ? <FlashlightOff className="w-4 h-4" /> : <Flashlight className="w-4 h-4" />}
                  {t.qrFlashlight} {torchOn ? 'On' : 'Off'}
                </button>
                {devices.length > 1 && (
                  <button
                    onClick={switchCamera}
                    className="inline-flex items-center gap-2 px-4 h-10 rounded-full bg-white/10 hover:bg-white/20 text-sm font-medium"
                  >
                    <RefreshCw className="w-4 h-4" />
                    {t.qrSwitchCamera}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* SCAN FROM GALLERY OR PDF */}
      {tab === 'gallery' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-white dark:bg-[#141821] border border-[#E5E7EB] dark:border-[#262B36] p-6 space-y-4">
            <h2 className="text-base font-semibold">Scan Image from Gallery</h2>
            <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              Upload any photo containing a QR code or barcode (works even if slightly rotated or sideways).
            </p>
            <label
              className={`relative w-full h-11 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer overflow-hidden ${
                galleryBusy ? 'opacity-50 pointer-events-none' : ''
              }`}
            >
              {galleryBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
              {t.qrUploadImageOrPdf}
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                onChange={handleGalleryImage}
                disabled={galleryBusy}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </label>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#141821] border border-[#E5E7EB] dark:border-[#262B36] p-6 space-y-4">
            <h2 className="text-base font-semibold">Scan QR / Barcodes from PDF</h2>
            {activeDocs.length > 0 && (
              <div className="flex gap-2">
                <select
                  value={selectedScanDocId}
                  onChange={(e) => setSelectedScanDocId(e.target.value)}
                  className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-[#F8F9FB] dark:bg-[#0D1017] border border-[#E5E7EB] dark:border-[#262B36] text-xs"
                >
                  {activeDocs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title} ({d.pageCount}p)
                    </option>
                  ))}
                </select>
                <button
                  disabled={galleryBusy}
                  onClick={handleScanLibraryPdf}
                  className="px-4 h-10 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-xs font-semibold shrink-0 disabled:opacity-50"
                >
                  Scan
                </button>
              </div>
            )}
            <label
              className={`relative w-full h-10 rounded-xl border border-[#E5E7EB] dark:border-[#2C3446] text-xs font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#F9FAFB] dark:hover:bg-[#1E2432] cursor-pointer overflow-hidden ${
                galleryBusy ? 'opacity-50 pointer-events-none' : ''
              }`}
            >
              <Upload className="w-4 h-4 text-[#DC2626]" />
              Upload PDF to scan pages
              <input
                ref={pdfScanInputRef}
                type="file"
                accept=".pdf,application/pdf"
                onChange={handleUploadPdfToScan}
                disabled={galleryBusy}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </label>
          </div>

          {galleryResults.length > 1 && (
            <div className="md:col-span-2 rounded-2xl bg-white dark:bg-[#141821] border border-[#E5E7EB] dark:border-[#262B36] p-4 space-y-2">
              <div className="text-xs font-semibold text-[#5B6472] dark:text-[#94A3B8]">
                All codes found ({galleryResults.length})
              </div>
              {galleryResults.map((r) => (
                <button
                  key={r.id}
                  onClick={() => setActiveResult(r)}
                  className="w-full text-left p-3 rounded-xl bg-[#F8F9FB] dark:bg-[#0D1017] hover:border-[#DC2626] border border-[#E5E7EB] dark:border-[#262B36]"
                >
                  <div className="text-xs font-semibold text-[#DC2626]">
                    {r.format} {r.page ? `· Page ${r.page}` : ''}
                  </div>
                  <div className="text-xs font-mono truncate mt-0.5">{r.text}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CREATE QR CODE GENERATOR */}
      {tab === 'create' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#141821] border border-[#E5E7EB] dark:border-[#262B36] p-5 space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'url', label: 'URL' },
                  { id: 'text', label: 'Text' },
                  { id: 'phone', label: 'Phone' },
                  { id: 'email', label: 'Email' },
                  { id: 'contact', label: 'Contact' },
                  { id: 'wifi', label: 'Wi-Fi' },
                  { id: 'pdf', label: 'PDF Link' },
                ] as const
              ).map((pt) => (
                <button
                  key={pt.id}
                  onClick={() => setQrType(pt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    qrType === pt.id
                      ? 'bg-[#DC2626] text-white'
                      : 'bg-[#F3F4F6] dark:bg-[#1F2533] text-[#4B5563] dark:text-[#9CA3AF]'
                  }`}
                >
                  {pt.label}
                </button>
              ))}
            </div>

            {qrType === 'url' && (
              <input
                type="url"
                value={qrUrl}
                onChange={(e) => setQrUrl(e.target.value)}
                placeholder="https://example.com"
                className="w-full h-11 px-3.5 rounded-xl bg-[#F8F9FB] dark:bg-[#0D1017] border border-[#E5E7EB] dark:border-[#262B36] text-sm"
              />
            )}
            {qrType === 'text' && (
              <textarea
                rows={4}
                value={qrText}
                onChange={(e) => setQrText(e.target.value)}
                placeholder="Enter plain text..."
                className="w-full p-3.5 rounded-xl bg-[#F8F9FB] dark:bg-[#0D1017] border border-[#E5E7EB] dark:border-[#262B36] text-sm"
              />
            )}
            {qrType === 'phone' && (
              <input
                type="tel"
                value={qrPhone}
                onChange={(e) => setQrPhone(e.target.value)}
                placeholder="+1 555 123 4567"
                className="w-full h-11 px-3.5 rounded-xl bg-[#F8F9FB] dark:bg-[#0D1017] border border-[#E5E7EB] dark:border-[#262B36] text-sm"
              />
            )}
            {qrType === 'email' && (
              <div className="space-y-2.5">
                <input
                  type="email"
                  value={qrEmail}
                  onChange={(e) => setQrEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#F8F9FB] dark:bg-[#0D1017] border border-[#E5E7EB] dark:border-[#262B36] text-sm"
                />
                <input
                  type="text"
                  value={qrEmailSubject}
                  onChange={(e) => setQrEmailSubject(e.target.value)}
                  placeholder="Subject (optional)"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#F8F9FB] dark:bg-[#0D1017] border border-[#E5E7EB] dark:border-[#262B36] text-sm"
                />
              </div>
            )}
            {qrType === 'contact' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input type="text" value={qrName} onChange={(e) => setQrName(e.target.value)} placeholder="Full name" className="h-11 px-3 rounded-xl bg-[#F8F9FB] dark:bg-[#0D1017] border border-[#E5E7EB] dark:border-[#262B36] text-sm" />
                <input type="text" value={qrOrg} onChange={(e) => setQrOrg(e.target.value)} placeholder="Company (optional)" className="h-11 px-3 rounded-xl bg-[#F8F9FB] dark:bg-[#0D1017] border border-[#E5E7EB] dark:border-[#262B36] text-sm" />
                <input type="tel" value={qrContactPhone} onChange={(e) => setQrContactPhone(e.target.value)} placeholder="Phone number" className="h-11 px-3 rounded-xl bg-[#F8F9FB] dark:bg-[#0D1017] border border-[#E5E7EB] dark:border-[#262B36] text-sm" />
                <input type="email" value={qrContactEmail} onChange={(e) => setQrContactEmail(e.target.value)} placeholder="Email address" className="h-11 px-3 rounded-xl bg-[#F8F9FB] dark:bg-[#0D1017] border border-[#E5E7EB] dark:border-[#262B36] text-sm" />
              </div>
            )}
            {qrType === 'wifi' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input type="text" value={wifiSsid} onChange={(e) => setWifiSsid(e.target.value)} placeholder="Network name (SSID)" className="sm:col-span-2 h-11 px-3 rounded-xl bg-[#F8F9FB] dark:bg-[#0D1017] border border-[#E5E7EB] dark:border-[#262B36] text-sm" />
                <select value={wifiEnc} onChange={(e) => setWifiEnc(e.target.value as 'WPA' | 'WEP' | 'nopass')} className="h-11 px-3 rounded-xl bg-[#F8F9FB] dark:bg-[#0D1017] border border-[#E5E7EB] dark:border-[#262B36] text-sm">
                  <option value="WPA">WPA / WPA2</option>
                  <option value="WEP">WEP</option>
                  <option value="nopass">Open</option>
                </select>
                {wifiEnc !== 'nopass' && (
                  <input type="text" value={wifiPass} onChange={(e) => setWifiPass(e.target.value)} placeholder="Wi-Fi password" className="sm:col-span-3 h-11 px-3 rounded-xl bg-[#F8F9FB] dark:bg-[#0D1017] border border-[#E5E7EB] dark:border-[#262B36] text-sm" />
                )}
              </div>
            )}
            {qrType === 'pdf' && (
              <select
                value={qrPdfDocId}
                onChange={(e) => setQrPdfDocId(e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-[#F8F9FB] dark:bg-[#0D1017] border border-[#E5E7EB] dark:border-[#262B36] text-sm"
              >
                {activeDocs.length === 0 ? (
                  <option value="">No PDFs in library</option>
                ) : (
                  activeDocs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))
                )}
              </select>
            )}

            {/* Color & Logo Customization */}
            <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[#E5E7EB] dark:border-[#262B36]">
              <label className="inline-flex items-center gap-2 text-xs font-medium">
                Color
                <input type="color" value={qrFg} onChange={(e) => setQrFg(e.target.value)} className="w-8 h-8 rounded border-0 cursor-pointer" />
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-medium">
                Background
                <input type="color" value={qrBg} onChange={(e) => setQrBg(e.target.value)} className="w-8 h-8 rounded border-0 cursor-pointer" />
              </label>
              <label className="relative inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border border-[#E5E7EB] dark:border-[#2C3446] text-xs font-medium cursor-pointer overflow-hidden">
                <ImagePlus className="w-3.5 h-3.5 text-[#DC2626]" />
                {qrLogoUrl ? 'Replace logo' : 'Add logo'}
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const input = e.currentTarget;
                    const f = input.files?.[0];
                    window.setTimeout(() => {
                      input.value = '';
                    }, 0);
                    if (!f) return;
                    const r = new FileReader();
                    r.onload = () => {
                      if (typeof r.result === 'string') setQrLogoUrl(r.result);
                    };
                    r.readAsDataURL(f);
                  }}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </label>
              {qrLogoUrl && (
                <button onClick={() => setQrLogoUrl('')} className="text-xs text-red-600 hover:underline">
                  Remove logo
                </button>
              )}
            </div>

            {/* Insert into PDF */}
            {activeDocs.length > 0 && (
              <div className="pt-3 border-t border-[#E5E7EB] dark:border-[#262B36] space-y-2.5">
                <div className="text-xs font-semibold flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-[#DC2626]" />
                  {t.qrInsertIntoPdf}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={insertDocId}
                    onChange={(e) => setInsertDocId(e.target.value)}
                    className="h-9 px-2.5 rounded-lg bg-[#F8F9FB] dark:bg-[#0D1017] border border-[#E5E7EB] dark:border-[#262B36] text-xs"
                  >
                    {activeDocs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={insertPage}
                    onChange={(e) => setInsertPage(Math.max(1, Number(e.target.value) || 1))}
                    className="h-9 px-2.5 rounded-lg bg-[#F8F9FB] dark:bg-[#0D1017] border border-[#E5E7EB] dark:border-[#262B36] text-xs tabular-nums"
                    placeholder="Page"
                  />
                  <select
                    value={insertCorner}
                    onChange={(e) => setInsertCorner(e.target.value as 'bottom-right' | 'bottom-left' | 'top-right')}
                    className="h-9 px-2.5 rounded-lg bg-[#F8F9FB] dark:bg-[#0D1017] border border-[#E5E7EB] dark:border-[#262B36] text-xs"
                  >
                    <option value="bottom-right">Bottom Right</option>
                    <option value="bottom-left">Bottom Left</option>
                    <option value="top-right">Top Right</option>
                  </select>
                </div>
                <button
                  disabled={!qrPayload || qrBusy}
                  onClick={handleInsertQrIntoPdf}
                  className="w-full h-10 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-xs font-semibold disabled:opacity-45"
                >
                  {t.qrInsertIntoPdf}
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#141821] border border-[#E5E7EB] dark:border-[#262B36] p-5 flex flex-col items-center gap-4">
            <canvas
              ref={qrCanvasRef}
              className="w-64 h-64 max-w-full rounded-xl border border-[#E5E7EB] dark:border-[#262B36] bg-white"
            />
            <div className="grid grid-cols-2 gap-2 w-full">
              <button
                disabled={!qrPayload}
                onClick={() => handleDownloadQr('png')}
                className="h-10 rounded-xl border border-[#E5E7EB] dark:border-[#2C3446] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-45"
              >
                <Download className="w-3.5 h-3.5" />
                {t.qrDownloadPng}
              </button>
              <button
                disabled={!qrPayload}
                onClick={() => handleDownloadQr('jpeg')}
                className="h-10 rounded-xl border border-[#E5E7EB] dark:border-[#2C3446] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-45"
              >
                <Download className="w-3.5 h-3.5" />
                {t.qrDownloadJpg}
              </button>
            </div>
            <button
              disabled={!qrPayload || qrBusy}
              onClick={handleExportQrPdf}
              className="w-full h-10 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-45"
            >
              {qrBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FilePlus2 className="w-3.5 h-3.5" />}
              {t.qrExportPdf}
            </button>
            <button
              disabled={!qrPayload}
              onClick={handleShareQr}
              className="w-full h-10 rounded-xl border border-[#E5E7EB] dark:border-[#2C3446] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-45"
            >
              <Share2 className="w-3.5 h-3.5" />
              {t.qrShare}
            </button>
          </div>
        </div>
      )}

      {/* SCAN HISTORY */}
      {tab === 'history' && (
        <div className="rounded-2xl bg-white dark:bg-[#141821] border border-[#E5E7EB] dark:border-[#262B36] p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={historyQuery}
                onChange={(e) => setHistoryQuery(e.target.value)}
                placeholder={t.qrSearchHistory}
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#F8F9FB] dark:bg-[#0D1017] border border-[#E5E7EB] dark:border-[#262B36] text-sm"
              />
            </div>
            {history.length > 0 && (
              <button
                onClick={() => {
                  setHistory([]);
                  saveHistory([]);
                  onNotify('info', 'Scan history cleared.');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 border border-red-200 dark:border-red-900/50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {t.qrClearHistory}
              </button>
            )}
          </div>

          {filteredHistory.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#6B7280] dark:text-[#9CA3AF]">{t.qrNoHistory}</div>
          ) : (
            <div className="divide-y divide-[#E5E7EB] dark:divide-[#262B36]">
              {filteredHistory.map((item) => (
                <div key={item.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-xs font-semibold text-[#DC2626]">
                      {item.format}
                      {item.page ? ` · Page ${item.page}` : ''}
                      <span className="text-[#9CA3AF] font-normal ml-2 tabular-nums">
                        {new Date(item.scannedAt).toLocaleString()}
                      </span>
                    </div>
                    <div className="text-sm font-mono break-all text-[#111827] dark:text-[#F3F4F6]">
                      {item.text}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => copyText(item.text, item.id)}
                      aria-label={t.qrCopy}
                      className="p-2 rounded-lg hover:bg-[#F3F4F6] dark:hover:bg-[#1F2533]"
                    >
                      {copiedId === item.id ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    </button>
                    <button
                      onClick={() => shareText(item.text)}
                      aria-label={t.qrShare}
                      className="p-2 rounded-lg hover:bg-[#F3F4F6] dark:hover:bg-[#1F2533]"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                    {isSafeHttpUrl(item.text) && (
                      <a
                        href={item.text.trim()}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={t.qrOpenLink}
                        className="p-2 rounded-lg text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    )}
                    <button
                      onClick={() => {
                        setHistory((prev) => {
                          const next = prev.filter((x) => x.id !== item.id);
                          saveHistory(next);
                          return next;
                        });
                      }}
                      aria-label="Delete"
                      className="p-2 rounded-lg text-[#6B7280] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
