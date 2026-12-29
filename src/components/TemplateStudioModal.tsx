import { useEffect, useRef, useState } from 'react';
import { Download, ImagePlus, Loader2, Save, Share2, X } from 'lucide-react';
import { imageDataUrlsToSearchablePdf } from '../lib/pdfTools';
import { downloadBytes, shareOrDownloadFile } from '../lib/pdfEngine';

export type TemplateCategory = 'flyer' | 'resume' | 'instagram' | 'card' | 'academic';

export interface StudioTemplateDef {
  id: string;
  name: string;
  category: TemplateCategory;
  width: number;
  height: number;
  defaultAccent: string;
  fields: Array<{ key: string; label: string; defaultValue: string; multiline?: boolean }>;
}

export const STUDIO_TEMPLATES: StudioTemplateDef[] = [
  {
    id: 'match-flyer',
    name: 'Event & Match Flyer',
    category: 'flyer',
    width: 1080,
    height: 1350,
    defaultAccent: '#16A34A',
    fields: [
      { key: 'kicker', label: 'Top Header', defaultValue: 'FOOTBALL TOURNAMENT' },
      { key: 'headline', label: 'Main Headline', defaultValue: 'MATCH DAY' },
      { key: 'matchup', label: 'Subheadline / Teams', defaultValue: 'TEAM WARRIORS VS TEAM EMPEROR' },
      { key: 'date', label: 'Date & Time', defaultValue: 'SATURDAY · 4:00 PM' },
      { key: 'venue', label: 'Venue / Contact', defaultValue: 'City Arena · Entry Free' },
    ],
  },
  {
    id: 'research-poster',
    name: 'Research Project Poster',
    category: 'academic',
    width: 1080,
    height: 1400,
    defaultAccent: '#B43618',
    fields: [
      { key: 'title', label: 'Project Title', defaultValue: 'Project Title' },
      { key: 'subtitle', label: 'Subtitle', defaultValue: 'Research Project' },
      { key: 'background', label: 'Background Research', defaultValue: 'Summarize key facts, prior studies, and context for your investigation.', multiline: true },
      { key: 'purpose', label: 'Purpose', defaultValue: 'State clearly what question this project answers.', multiline: true },
      { key: 'hypothesis', label: 'Hypothesis', defaultValue: 'Write your testable prediction here.', multiline: true },
      { key: 'result', label: 'Result', defaultValue: 'Key findings, measurements, and observations.', multiline: true },
      { key: 'conclusion', label: 'Conclusion', defaultValue: 'Explain whether your results supported the hypothesis.', multiline: true },
    ],
  },
  {
    id: 'modern-resume',
    name: 'Modern Resume',
    category: 'resume',
    width: 1080,
    height: 1528,
    defaultAccent: '#DC2626',
    fields: [
      { key: 'name', label: 'Full Name', defaultValue: 'Jordan Taylor' },
      { key: 'role', label: 'Job Title', defaultValue: 'Product Designer' },
      { key: 'contact', label: 'Contact Info', defaultValue: 'hello@example.com  ·  +1 555 010 2026  ·  New York' },
      { key: 'summary', label: 'Summary', defaultValue: 'Detail-focused professional with 5+ years delivering clear, impactful work across digital and print teams.', multiline: true },
      { key: 'experience', label: 'Experience', defaultValue: 'Senior Designer — Northstar Studio (2023–Present)\n• Led redesign increasing conversion by 24%\n• Built reusable design system across 6 products\n\nDesigner — Brightline Media (2020–2023)\n• Created brand guides, decks, and campaign layouts', multiline: true },
      { key: 'education', label: 'Education', defaultValue: 'B.A. Graphic Design — State University (2016–2020)' },
      { key: 'skills', label: 'Skills', defaultValue: 'UI/UX Design · Prototyping · Branding · Typography · Presentations' },
    ],
  },
  {
    id: 'ig-promo',
    name: 'Instagram Post',
    category: 'instagram',
    width: 1080,
    height: 1080,
    defaultAccent: '#DC2626',
    fields: [
      { key: 'kicker', label: 'Top Label', defaultValue: 'NEW ANNOUNCEMENT' },
      { key: 'headline', label: 'Headline', defaultValue: 'Make Every Document Stand Out', multiline: true },
      { key: 'body', label: 'Caption Text', defaultValue: 'Scan, edit, design, and share crisp PDFs from anywhere.', multiline: true },
      { key: 'cta', label: 'Call to Action', defaultValue: 'LEARN MORE TODAY' },
    ],
  },
  {
    id: 'greeting-card',
    name: 'WhatsApp Greeting Card',
    category: 'card',
    width: 1080,
    height: 1350,
    defaultAccent: '#BE185D',
    fields: [
      { key: 'kicker', label: 'Occasion', defaultValue: 'WARM WISHES' },
      { key: 'headline', label: 'Greeting', defaultValue: 'Wishing You Joy & Success', multiline: true },
      { key: 'message', label: 'Message', defaultValue: 'May this special day bring peace, happiness, and wonderful memories to you and your loved ones.', multiline: true },
      { key: 'from', label: 'From', defaultValue: 'With love, Your Name' },
    ],
  },
  {
    id: 'business-flyer',
    name: 'Business Promo Flyer',
    category: 'flyer',
    width: 1080,
    height: 1350,
    defaultAccent: '#1D4ED8',
    fields: [
      { key: 'kicker', label: 'Category', defaultValue: 'SPECIAL OFFER' },
      { key: 'headline', label: 'Main Offer', defaultValue: 'Grand Opening Workshop', multiline: true },
      { key: 'body', label: 'Details', defaultValue: 'Join us for hands-on sessions, live Q&A, and exclusive starter kits for all guests.', multiline: true },
      { key: 'date', label: 'Date / Time', defaultValue: 'FRI 18 MAY · 2:00 PM' },
      { key: 'contact', label: 'Contact', defaultValue: 'www.example.com · (555) 123-4567' },
    ],
  },
];

const ACCENT_SWATCHES = ['#DC2626', '#B43618', '#16A34A', '#1D4ED8', '#BE185D', '#111827'];

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of String(text || '').replace(/\r\n/g, '\n').split('\n')) {
    const trimmed = para.trim();
    if (!trimmed) {
      out.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let line = '';
    for (const w of words) {
      const cand = line ? `${line} ${w}` : w;
      if (ctx.measureText(cand).width <= maxW) {
        line = cand;
      } else {
        if (line) out.push(line);
        line = w;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawTemplateToCanvas(
  canvas: HTMLCanvasElement,
  tpl: StudioTemplateDef,
  values: Record<string, string>,
  accent: string,
  photo: HTMLImageElement | null
) {
  canvas.width = tpl.width;
  canvas.height = tpl.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = tpl.width;
  const H = tpl.height;

  ctx.clearRect(0, 0, W, H);

  if (tpl.id === 'research-poster') {
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.font = '700 68px Georgia, serif';
    ctx.fillText(values.title || 'Project Title', W / 2, 108, W - 90);
    ctx.font = '400 32px Georgia, serif';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(values.subtitle || 'Research Project', W / 2, 160, W - 90);

    const drawBox = (x: number, y: number, w: number, h: number, label: string, body: string) => {
      ctx.fillStyle = '#FFFFFF';
      drawRoundedRect(ctx, x, y, w, h, 14);
      ctx.fill();
      ctx.fillStyle = '#111827';
      ctx.textAlign = 'left';
      ctx.font = '700 28px Georgia, serif';
      ctx.fillText(label, x + 22, y + 42, w - 44);
      ctx.font = '400 23px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#374151';
      wrapLines(ctx, body, w - 44).forEach((ln, i) => {
        if (y + 82 + i * 32 < y + h - 18) ctx.fillText(ln, x + 22, y + 82 + i * 32);
      });
    };

    const pad = 38;
    const gap = 22;
    const colW = (W - pad * 2 - gap * 2) / 3;
    drawBox(pad, 200, colW, 430, 'Background Research', values.background || '');
    drawBox(pad + colW + gap, 200, colW, 430, 'Purpose', values.purpose || '');
    drawBox(pad + (colW + gap) * 2, 200, colW, 430, 'Hypothesis', values.hypothesis || '');

    // Charts & Photos middle box
    const midY = 656;
    const midH = 340;
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRect(ctx, pad, midY, W - pad * 2, midH, 14);
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.textAlign = 'left';
    ctx.font = '700 28px Georgia, serif';
    ctx.fillText('Charts & Photos', pad + 22, midY + 42);
    if (photo) {
      const boxW = W - pad * 2 - 44;
      const boxH = midH - 80;
      const ratio = Math.min(boxW / photo.width, boxH / photo.height);
      const dw = photo.width * ratio;
      const dh = photo.height * ratio;
      ctx.drawImage(photo, pad + 22 + (boxW - dw) / 2, midY + 58 + (boxH - dh) / 2, dw, dh);
    } else {
      ctx.strokeStyle = '#E5E7EB';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      drawRoundedRect(ctx, pad + 24, midY + 62, W - pad * 2 - 48, midH - 86, 10);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#9CA3AF';
      ctx.textAlign = 'center';
      ctx.font = '500 24px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Upload a chart or photo in the sidebar', W / 2, midY + midH / 2 + 24);
    }

    const botY = 1022;
    const halfW = (W - pad * 2 - gap) / 2;
    drawBox(pad, botY, halfW, 336, 'Result', values.result || '');
    drawBox(pad + halfW + gap, botY, halfW, 336, 'Conclusion', values.conclusion || '');
    return;
  }

  if (tpl.id === 'match-flyer') {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#F3F4F6');
    grad.addColorStop(1, '#E5E7EB');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle geometric diagonal accent
    ctx.save();
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.14;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.25);
    ctx.lineTo(W, H * 0.08);
    ctx.lineTo(W, H * 0.42);
    ctx.lineTo(0, H * 0.58);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#111827';
    ctx.textAlign = 'center';
    ctx.font = '700 36px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(values.kicker || 'FOOTBALL TOURNAMENT', W / 2, 118, W - 120);

    // Vertical giant headline behind photo
    ctx.save();
    ctx.translate(W / 2 - 260, H * 0.52);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = accent;
    ctx.textAlign = 'center';
    ctx.font = '900 132px "Bricolage Grotesque", sans-serif';
    ctx.fillText((values.headline || 'MATCH DAY').toUpperCase(), 0, 0);
    ctx.restore();

    // Central hero image slot
    if (photo) {
      const boxW = 600;
      const boxH = 740;
      const bx = (W - boxW) / 2 + 40;
      const by = 210;
      ctx.save();
      drawRoundedRect(ctx, bx, by, boxW, boxH, 28);
      ctx.clip();
      const ratio = Math.max(boxW / photo.width, boxH / photo.height);
      const dw = photo.width * ratio;
      const dh = photo.height * ratio;
      ctx.drawImage(photo, bx + (boxW - dw) / 2, by + (boxH - dh) / 2, dw, dh);
      ctx.restore();
    } else {
      ctx.fillStyle = '#111827';
      drawRoundedRect(ctx, 270, 230, 580, 700, 32);
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(560, 520, 140, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 56px "Bricolage Grotesque", sans-serif';
      ctx.fillText('VS', 560, 540);
      ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillText('Upload your team or event photo', 560, 860);
    }

    ctx.fillStyle = '#111827';
    ctx.font = '800 44px "Bricolage Grotesque", sans-serif';
    ctx.fillText(values.matchup || 'TEAM A VS TEAM B', W / 2, 1085, W - 100);

    ctx.fillStyle = accent;
    drawRoundedRect(ctx, W / 2 - 260, 1130, 520, 72, 36);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(values.date || 'SATURDAY · 4:00 PM', W / 2, 1178, 480);

    ctx.fillStyle = '#374151';
    ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(values.venue || 'City Arena', W / 2, 1272, W - 100);
    return;
  }

  if (tpl.id === 'modern-resume') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, W, 240);

    if (photo) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(W - 140, 120, 76, 0, Math.PI * 2);
      ctx.clip();
      const r = Math.max(152 / photo.width, 152 / photo.height);
      ctx.drawImage(photo, W - 140 - (photo.width * r) / 2, 120 - (photo.height * r) / 2, photo.width * r, photo.height * r);
      ctx.restore();
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.font = '700 62px "Bricolage Grotesque", sans-serif';
    ctx.fillText(values.name || 'Full Name', 72, 105, W - 260);
    ctx.font = '500 30px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText(values.role || 'Role Title', 72, 156, W - 260);
    ctx.font = '400 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(values.contact || '', 72, 204, W - 144);

    let y = 320;
    const drawSection = (label: string, text: string) => {
      ctx.fillStyle = accent;
      ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(label.toUpperCase(), 72, y);
      y += 16;
      ctx.fillStyle = '#E5E7EB';
      ctx.fillRect(72, y, W - 144, 3);
      y += 38;
      ctx.fillStyle = '#1F2937';
      ctx.font = '400 26px "Plus Jakarta Sans", sans-serif';
      wrapLines(ctx, text, W - 144).forEach((ln) => {
        if (y < H - 70) {
          ctx.fillText(ln, 72, y);
          y += 40;
        }
      });
      y += 34;
    };

    drawSection('Profile Summary', values.summary || '');
    drawSection('Experience', values.experience || '');
    drawSection('Education', values.education || '');
    drawSection('Skills', values.skills || '');
    return;
  }

  // Instagram, Greeting Card, Business Flyer — clean bold editorial layout
  ctx.fillStyle = tpl.id === 'greeting-card' ? '#FFF5F7' : '#0F172A';
  ctx.fillRect(0, 0, W, H);

  if (photo) {
    ctx.save();
    ctx.globalAlpha = tpl.id === 'greeting-card' ? 0.25 : 0.42;
    const r = Math.max(W / photo.width, H / photo.height);
    ctx.drawImage(photo, (W - photo.width * r) / 2, (H - photo.height * r) / 2, photo.width * r, photo.height * r);
    ctx.restore();
  }

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  if (tpl.id === 'greeting-card') {
    grad.addColorStop(0, 'rgba(255,245,247,0.85)');
    grad.addColorStop(1, 'rgba(255,230,238,0.96)');
  } else {
    grad.addColorStop(0, 'rgba(15,23,42,0.55)');
    grad.addColorStop(1, 'rgba(15,23,42,0.92)');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Decorative top bar & frame
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, W, 20);
  if (tpl.id === 'greeting-card') {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    drawRoundedRect(ctx, 56, 68, W - 112, H - 136, 36);
    ctx.stroke();
  }

  const textCol = tpl.id === 'greeting-card' ? '#111827' : '#FFFFFF';
  const mutedCol = tpl.id === 'greeting-card' ? '#4B5563' : '#CBD5E1';
  ctx.textAlign = 'center';

  ctx.fillStyle = accent;
  ctx.font = '800 30px "Plus Jakarta Sans", sans-serif';
  ctx.fillText((values.kicker || '').toUpperCase(), W / 2, tpl.height * 0.24, W - 160);

  ctx.fillStyle = textCol;
  ctx.font = '800 78px "Bricolage Grotesque", sans-serif';
  let hy = tpl.height * 0.37;
  wrapLines(ctx, values.headline || '', W - 160).slice(0, 3).forEach((ln) => {
    ctx.fillText(ln, W / 2, hy, W - 140);
    hy += 92;
  });

  ctx.fillStyle = mutedCol;
  ctx.font = '400 34px "Plus Jakarta Sans", sans-serif';
  let by = hy + 36;
  wrapLines(ctx, values.body || values.message || '', W - 190).slice(0, 5).forEach((ln) => {
    ctx.fillText(ln, W / 2, by, W - 180);
    by += 50;
  });

  const footerText = values.cta || values.date || values.from || '';
  if (footerText) {
    if (tpl.id === 'greeting-card') {
      ctx.fillStyle = accent;
      ctx.font = '700 34px Georgia, serif';
      ctx.fillText(footerText, W / 2, H - 150, W - 180);
    } else {
      ctx.fillStyle = accent;
      drawRoundedRect(ctx, W / 2 - 260, H - 220, 520, 82, 41);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(footerText, W / 2, H - 168, 480);
    }
  }
  if (values.contact) {
    ctx.fillStyle = mutedCol;
    ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(values.contact, W / 2, H - 90, W - 140);
  }
}

interface TemplateStudioModalProps {
  template: StudioTemplateDef | null;
  initialPrompt?: string;
  onClose: () => void;
  onSaveNewPdf: (title: string, bytes: Uint8Array, source: 'created') => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export function TemplateStudioModal({
  template,
  initialPrompt,
  onClose,
  onSaveNewPdf,
  onNotify,
}: TemplateStudioModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [accent, setAccent] = useState('#DC2626');
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!template) return;
    const init: Record<string, string> = {};
    template.fields.forEach((f) => {
      init[f.key] = f.defaultValue;
    });
    if (initialPrompt && initialPrompt.trim()) {
      const targetKey =
        template.fields.find((f) => f.key === 'headline' || f.key === 'title' || f.key === 'name')?.key ||
        template.fields[0]?.key;
      if (targetKey) init[targetKey] = initialPrompt.trim().slice(0, 60);
    }
    setValues(init);
    setAccent(template.defaultAccent);
    setPhoto(null);
  }, [template, initialPrompt]);

  useEffect(() => {
    if (!template || !canvasRef.current) return;
    drawTemplateToCanvas(canvasRef.current, template, values, accent, photo);
  }, [template, values, accent, photo]);

  if (!template) return null;

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const img = new Image();
      img.onload = () => setPhoto(img);
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const getPngBytes = (): Uint8Array | null => {
    if (!canvasRef.current) return null;
    const url = canvasRef.current.toDataURL('image/png');
    const bin = atob(url.split(',')[1] || '');
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  };

  const handleDownloadPng = () => {
    const bytes = getPngBytes();
    if (!bytes) return;
    downloadBytes(bytes, `${template.name.replace(/\s+/g, '_')}.png`, 'image/png');
    onNotify('success', 'Downloaded PNG design.');
  };

  const handleShare = async () => {
    const bytes = getPngBytes();
    if (!bytes) return;
    const res = await shareOrDownloadFile(bytes, `${template.name.replace(/\s+/g, '_')}.png`, 'image/png');
    onNotify('success', res === 'shared' ? 'Shared design.' : 'Downloaded PNG design.');
  };

  const handleSavePdf = async () => {
    if (!canvasRef.current) return;
    setSaving(true);
    try {
      const url = canvasRef.current.toDataURL('image/jpeg', 0.94);
      const pdfBytes = await imageDataUrlsToSearchablePdf([{ dataUrl: url, ocrText: '' }]);
      await onSaveNewPdf(template.name, pdfBytes, 'created');
      onNotify('success', `Saved "${template.name}" to your Library.`);
      onClose();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save PDF.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/65 backdrop-blur-sm">
      <div className="w-full max-w-5xl max-h-[92dvh] flex flex-col rounded-2xl bg-white dark:bg-[#141821] border border-[#E5E7EB] dark:border-[#262B36] shadow-2xl overflow-hidden">
        <header className="flex items-center justify-between px-5 h-14 border-b border-[#E5E7EB] dark:border-[#262B36] shrink-0">
          <h2 className="text-base font-semibold text-[#111827] dark:text-[#F9FAFB] truncate">
            {template.name}
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-full hover:bg-[#F3F4F6] dark:hover:bg-[#1F2533] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* Live Canvas Preview */}
          <div className="lg:col-span-7 bg-[#F3F4F6] dark:bg-[#0D1017] p-4 sm:p-6 flex items-center justify-center">
            <canvas
              ref={canvasRef}
              className="max-w-full max-h-[66vh] rounded-xl shadow-xl bg-white"
            />
          </div>

          {/* Editor Fields */}
          <div className="lg:col-span-5 p-4 sm:p-5 space-y-4 border-t lg:border-t-0 lg:border-l border-[#E5E7EB] dark:border-[#262B36]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#4B5563] dark:text-[#9CA3AF]">Color theme</span>
              <div className="flex items-center gap-1.5">
                {ACCENT_SWATCHES.map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setAccent(col)}
                    aria-label={`Color ${col}`}
                    className={`w-6 h-6 rounded-full border-2 transition-transform ${
                      accent === col ? 'scale-110 border-[#111827] dark:border-white' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: col }}
                  />
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="w-full h-10 rounded-xl border border-[#E5E7EB] dark:border-[#2E3646] hover:bg-[#F9FAFB] dark:hover:bg-[#1F2533] text-xs font-semibold flex items-center justify-center gap-2"
            >
              <ImagePlus className="w-4 h-4 text-[#DC2626]" />
              {photo ? 'Replace photo / logo' : 'Add photo or logo'}
            </button>
            <input ref={photoInputRef} type="file" accept="image/*" onChange={handlePhotoUpload} className="sr-only" />

            <div className="space-y-3">
              {template.fields.map((f) => (
                <label key={f.key} className="block space-y-1">
                  <span className="text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF]">{f.label}</span>
                  {f.multiline ? (
                    <textarea
                      rows={3}
                      value={values[f.key] ?? ''}
                      onChange={(e) => setValues((prev) => ({ ...prev, [f.key]: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl bg-[#F9FAFB] dark:bg-[#0F131B] border border-[#E5E7EB] dark:border-[#2B3344] text-sm focus:outline-none focus:border-[#DC2626]"
                    />
                  ) : (
                    <input
                      type="text"
                      value={values[f.key] ?? ''}
                      onChange={(e) => setValues((prev) => ({ ...prev, [f.key]: e.target.value }))}
                      className="w-full h-10 px-3 rounded-xl bg-[#F9FAFB] dark:bg-[#0F131B] border border-[#E5E7EB] dark:border-[#2B3344] text-sm focus:outline-none focus:border-[#DC2626]"
                    />
                  )}
                </label>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={handleDownloadPng}
                className="h-10 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                PNG
              </button>
              <button
                type="button"
                onClick={handleShare}
                className="h-10 rounded-xl border border-[#E5E7EB] dark:border-[#2E3646] text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share
              </button>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={handleSavePdf}
              className="w-full h-11 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save as PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
