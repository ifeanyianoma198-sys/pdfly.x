import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, ImagePlus, Loader2, Save, Share2, X } from 'lucide-react';
import { imageDataUrlsToSearchablePdf } from '../lib/pdfTools';
import { downloadBytes, shareOrDownloadFile } from '../lib/pdfEngine';
import {
  STUDIO_TEMPLATES,
  type StudioTemplateDef,
  type TemplateCategory,
  type TemplatePattern,
} from '../data/templateCatalog';

export { STUDIO_TEMPLATES, type StudioTemplateDef, type TemplateCategory };

const ACCENT_SWATCHES = ['#DC2626', '#B43618', '#16A34A', '#1D4ED8', '#7C3AED', '#BE185D', '#EA580C', '#111827'];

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
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, radius);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawPattern(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  pattern: TemplatePattern,
  accent: string,
  isDark: boolean
) {
  if (pattern === 'none') return;
  ctx.save();
  if (pattern === 'circles') {
    ctx.fillStyle = accent;
    ctx.globalAlpha = isDark ? 0.16 : 0.11;
    ctx.beginPath();
    ctx.arc(W * 0.88, H * 0.12, W * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(W * 0.08, H * 0.88, W * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isDark ? '#FFFFFF' : accent;
    ctx.lineWidth = 3;
    ctx.globalAlpha = isDark ? 0.12 : 0.14;
    ctx.beginPath();
    ctx.arc(W * 0.82, H * 0.18, W * 0.14, 0, Math.PI * 2);
    ctx.stroke();
  } else if (pattern === 'diagonals') {
    ctx.fillStyle = accent;
    ctx.globalAlpha = isDark ? 0.18 : 0.11;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.2);
    ctx.lineTo(W, H * 0.03);
    ctx.lineTo(W, H * 0.34);
    ctx.lineTo(0, H * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = isDark ? 0.08 : 0.06;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.78);
    ctx.lineTo(W, H * 0.62);
    ctx.lineTo(W, H * 0.9);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
  } else if (pattern === 'dots') {
    ctx.fillStyle = accent;
    ctx.globalAlpha = isDark ? 0.2 : 0.14;
    for (let x = 44; x < W; x += 68) {
      for (let y = 44; y < H; y += 68) {
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (pattern === 'grid') {
    ctx.strokeStyle = isDark ? '#FFFFFF' : '#111827';
    ctx.globalAlpha = isDark ? 0.06 : 0.05;
    ctx.lineWidth = 1.5;
    for (let x = 0; x <= W; x += 90) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y <= H; y += 90) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
  } else if (pattern === 'stripes') {
    ctx.fillStyle = accent;
    ctx.globalAlpha = isDark ? 0.12 : 0.08;
    for (let i = -H; i < W + H; i += 110) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 44, 0);
      ctx.lineTo(i - H + 44, H);
      ctx.lineTo(i - H, H);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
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
  const st = tpl.style;

  ctx.clearRect(0, 0, W, H);

  // Research Project Board layout
  if (tpl.layout === 'research-poster') {
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.font = '700 66px Georgia, serif';
    ctx.fillText(values.title || 'Project Title', W / 2, 108, W - 90);
    ctx.font = '400 32px Georgia, serif';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(values.subtitle || 'Research Project', W / 2, 158, W - 90);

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

  // Match Day / Sports Flyer
  if (tpl.layout === 'match-flyer') {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, st.bgStart);
    grad.addColorStop(1, st.bgEnd);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    drawPattern(ctx, W, H, st.pattern, accent, st.isDark);

    ctx.fillStyle = st.text;
    ctx.textAlign = 'center';
    ctx.font = '700 36px "Plus Jakarta Sans", sans-serif';
    ctx.fillText((values.kicker || 'TOURNAMENT').toUpperCase(), W / 2, 118, W - 120);

    ctx.save();
    ctx.translate(W / 2 - 260, H * 0.52);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = accent;
    ctx.textAlign = 'center';
    ctx.font = '900 132px "Bricolage Grotesque", sans-serif';
    ctx.fillText((values.headline || 'MATCH DAY').toUpperCase(), 0, 0);
    ctx.restore();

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
      ctx.fillStyle = st.isDark ? '#09090B' : '#111827';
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

    ctx.fillStyle = st.text;
    ctx.font = '800 44px "Bricolage Grotesque", sans-serif';
    ctx.fillText(values.matchup || 'TEAM A VS TEAM B', W / 2, 1085, W - 100);

    ctx.fillStyle = accent;
    drawRoundedRect(ctx, W / 2 - 260, 1130, 520, 72, 36);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(values.date || 'SATURDAY · 4:00 PM', W / 2, 1178, 480);

    ctx.fillStyle = st.muted;
    ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(values.venue || 'City Arena', W / 2, 1272, W - 100);
    return;
  }

  // Resume: Modern Header, Sidebar, or Minimal
  if (tpl.category === 'resume') {
    ctx.fillStyle = st.bgStart;
    ctx.fillRect(0, 0, W, H);

    if (tpl.layout === 'sidebar-resume') {
      const sideW = 330;
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, sideW, H);

      if (photo) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(sideW / 2, 150, 86, 0, Math.PI * 2);
        ctx.clip();
        const r = Math.max(172 / photo.width, 172 / photo.height);
        ctx.drawImage(photo, sideW / 2 - (photo.width * r) / 2, 150 - (photo.height * r) / 2, photo.width * r, photo.height * r);
        ctx.restore();
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.beginPath();
        ctx.arc(sideW / 2, 150, 82, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.font = '700 44px "Bricolage Grotesque", sans-serif';
        const initials = (values.name || 'JT').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
        ctx.fillText(initials, sideW / 2, 166);
      }

      ctx.textAlign = 'left';
      let sy = 290;
      const drawSideBlock = (label: string, text: string) => {
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(label.toUpperCase(), 34, sy);
        sy += 12;
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(34, sy, sideW - 68, 2);
        sy += 30;
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.font = '400 20px "Plus Jakarta Sans", sans-serif';
        wrapLines(ctx, text, sideW - 68).forEach((ln) => {
          if (sy < H - 60) {
            ctx.fillText(ln, 34, sy);
            sy += 30;
          }
        });
        sy += 34;
      };
      drawSideBlock('Contact', (values.contact || '').replace(/·/g, '\n'));
      drawSideBlock('Skills', (values.skills || '').replace(/·/g, '\n'));
      drawSideBlock('Education', values.education || '');

      ctx.fillStyle = '#111827';
      ctx.font = '800 56px "Bricolage Grotesque", sans-serif';
      ctx.fillText(values.name || 'Full Name', sideW + 52, 118, W - sideW - 96);
      ctx.fillStyle = accent;
      ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(values.role || 'Job Title', sideW + 52, 166, W - sideW - 96);

      let y = 246;
      const drawMainBlock = (label: string, text: string) => {
        ctx.fillStyle = accent;
        ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(label.toUpperCase(), sideW + 52, y);
        y += 14;
        ctx.fillStyle = '#E5E7EB';
        ctx.fillRect(sideW + 52, y, W - sideW - 96, 3);
        y += 38;
        ctx.fillStyle = '#374151';
        ctx.font = '400 24px "Plus Jakarta Sans", sans-serif';
        wrapLines(ctx, text, W - sideW - 96).forEach((ln) => {
          if (y < H - 60) {
            ctx.fillText(ln, sideW + 52, y);
            y += 38;
          }
        });
        y += 40;
      };
      drawMainBlock('Profile Summary', values.summary || '');
      drawMainBlock('Work Experience', values.experience || '');
      return;
    }

    if (tpl.layout === 'minimal-resume') {
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, W, 18);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#111827';
      ctx.font = '800 66px Georgia, serif';
      ctx.fillText(values.name || 'Full Name', 76, 128, W - 260);
      ctx.fillStyle = accent;
      ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(values.role || 'Job Title', 76, 178, W - 260);
      ctx.fillStyle = '#6B7280';
      ctx.font = '400 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(values.contact || '', 76, 224, W - 152);
      ctx.fillStyle = '#111827';
      ctx.fillRect(76, 256, W - 152, 4);

      if (photo) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(W - 144, 140, 68, 0, Math.PI * 2);
        ctx.clip();
        const r = Math.max(136 / photo.width, 136 / photo.height);
        ctx.drawImage(photo, W - 144 - (photo.width * r) / 2, 140 - (photo.height * r) / 2, photo.width * r, photo.height * r);
        ctx.restore();
      }
    } else {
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
    }

    let y = 324;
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

  // All Posters, Flyers, Instagram Posts, and Cards — rich gradient + pattern + layout
  const grad = ctx.createLinearGradient(0, 0, W * 0.3, H);
  grad.addColorStop(0, st.bgStart);
  grad.addColorStop(1, st.bgEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Soft editorial ambient radial lighting orbs for depth & polish
  ctx.save();
  const glow1 = ctx.createRadialGradient(W * 0.85, H * 0.14, 10, W * 0.85, H * 0.14, W * 0.65);
  glow1.addColorStop(0, accent);
  glow1.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = st.isDark ? 0.32 : 0.14;
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(W * 0.12, H * 0.88, 10, W * 0.12, H * 0.88, W * 0.55);
  glow2.addColorStop(0, accent);
  glow2.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = st.isDark ? 0.2 : 0.09;
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  drawPattern(ctx, W, H, st.pattern, accent, st.isDark);

  if (photo) {
    ctx.save();
    ctx.globalAlpha = st.isDark ? 0.38 : 0.24;
    const r = Math.max(W / photo.width, H / photo.height);
    ctx.drawImage(photo, (W - photo.width * r) / 2, (H - photo.height * r) / 2, photo.width * r, photo.height * r);
    ctx.restore();
    const scrim = ctx.createLinearGradient(0, 0, 0, H);
    scrim.addColorStop(0, st.isDark ? 'rgba(9,13,22,0.52)' : 'rgba(255,255,255,0.68)');
    scrim.addColorStop(1, st.isDark ? 'rgba(9,13,22,0.88)' : 'rgba(255,255,255,0.92)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, W, H);
  }

  const kicker = (values.kicker || '').toUpperCase();
  const headline = values.headline || tpl.name;
  const body = values.body || values.message || '';
  const footerText = values.cta || values.date || values.from || '';

  if (tpl.layout === 'frame-card') {
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, W, 18);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    drawRoundedRect(ctx, 56, 70, W - 112, H - 140, 36);
    ctx.stroke();
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, 76, 90, W - 152, H - 180, 26);
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else if (tpl.layout === 'split-poster') {
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, W, H * 0.14);
    ctx.fillStyle = accent;
    ctx.fillRect(0, H - 24, W, 24);
  } else {
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, W, 20);
  }

  if (tpl.layout === 'bold-poster' || tpl.layout === 'editorial-poster') {
    ctx.textAlign = 'left';
    const px = 88;
    const maxW = W - 176;

    // Kicker pill
    if (kicker) {
      ctx.font = '800 24px "Plus Jakarta Sans", sans-serif';
      const kw = Math.min(maxW, ctx.measureText(kicker).width + 52);
      ctx.fillStyle = accent;
      drawRoundedRect(ctx, px, H * 0.14, kw, 52, 26);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(kicker, px + 26, H * 0.14 + 34, kw - 40);
    }

    ctx.fillStyle = st.text;
    ctx.font = tpl.layout === 'editorial-poster' ? '700 84px Georgia, serif' : '900 96px "Bricolage Grotesque", sans-serif';
    let hy = H * 0.3;
    const hStep = tpl.layout === 'editorial-poster' ? 98 : 108;
    wrapLines(ctx, headline, maxW).slice(0, 4).forEach((ln) => {
      ctx.fillText(ln, px, hy, maxW);
      hy += hStep;
    });

    // Accent divider
    ctx.fillStyle = accent;
    ctx.fillRect(px, hy - 14, 130, 10);

    ctx.fillStyle = st.muted;
    ctx.font = '400 34px "Plus Jakarta Sans", sans-serif';
    let by = hy + 54;
    wrapLines(ctx, body, maxW).slice(0, 5).forEach((ln) => {
      ctx.fillText(ln, px, by, maxW);
      by += 50;
    });

    if (footerText) {
      ctx.fillStyle = accent;
      drawRoundedRect(ctx, px, H - 220, Math.min(maxW, 560), 82, 18);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 30px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(footerText, px + 34, H - 168, 490);
    }
    if (values.contact) {
      ctx.fillStyle = st.muted;
      ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(values.contact, px, H - 90, maxW);
    }
    return;
  }

  if (tpl.layout === 'quote-social') {
    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.font = '900 180px Georgia, serif';
    ctx.fillText('“', W / 2, H * 0.24);
    ctx.font = '800 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(kicker, W / 2, H * 0.3, W - 160);

    ctx.fillStyle = st.text;
    ctx.font = '700 66px Georgia, serif';
    let hy = H * 0.42;
    wrapLines(ctx, headline, W - 180).slice(0, 4).forEach((ln) => {
      ctx.fillText(ln, W / 2, hy, W - 160);
      hy += 82;
    });

    ctx.fillStyle = accent;
    ctx.fillRect(W / 2 - 60, hy + 10, 120, 6);

    ctx.fillStyle = st.muted;
    ctx.font = '500 32px "Plus Jakarta Sans", sans-serif';
    let by = hy + 68;
    wrapLines(ctx, body, W - 200).slice(0, 3).forEach((ln) => {
      ctx.fillText(ln, W / 2, by, W - 180);
      by += 46;
    });

    if (footerText) {
      ctx.fillStyle = accent;
      ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(footerText.toUpperCase(), W / 2, H - 105, W - 160);
    }
    return;
  }

  // Centered layouts: center-social, promo-flyer, frame-card, minimal-card, split-poster
  ctx.textAlign = 'center';
  if (tpl.layout === 'split-poster') {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 30px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(kicker, W / 2, H * 0.088, W - 140);
  } else {
    ctx.fillStyle = accent;
    ctx.font = '800 30px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(kicker, W / 2, H * 0.22, W - 160);
  }

  ctx.fillStyle = st.text;
  ctx.font = tpl.layout === 'frame-card' ? '700 76px Georgia, serif' : '800 78px "Bricolage Grotesque", sans-serif';
  let hy = tpl.layout === 'split-poster' ? H * 0.34 : H * 0.36;
  wrapLines(ctx, headline, W - 160).slice(0, 3).forEach((ln) => {
    ctx.fillText(ln, W / 2, hy, W - 140);
    hy += 92;
  });

  ctx.fillStyle = st.muted;
  ctx.font = '400 34px "Plus Jakarta Sans", sans-serif';
  let by = hy + 38;
  wrapLines(ctx, body, W - 190).slice(0, 5).forEach((ln) => {
    ctx.fillText(ln, W / 2, by, W - 180);
    by += 50;
  });

  if (footerText) {
    if (tpl.layout === 'frame-card' || tpl.layout === 'minimal-card') {
      ctx.fillStyle = accent;
      ctx.font = '700 34px Georgia, serif';
      ctx.fillText(footerText, W / 2, H - 150, W - 180);
    } else {
      ctx.fillStyle = accent;
      drawRoundedRect(ctx, W / 2 - 270, H - 220, 540, 82, 41);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(footerText, W / 2, H - 168, 500);
    }
  }
  if (values.contact) {
    ctx.fillStyle = st.muted;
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
    const merged: Record<string, string> = {};
    template.fields.forEach((f) => {
      merged[f.key] = values[f.key] !== undefined ? values[f.key] : f.defaultValue;
    });
    drawTemplateToCanvas(
      canvasRef.current,
      template,
      merged,
      accent || template.defaultAccent,
      photo
    );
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

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6 bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[92dvh] flex flex-col rounded-2xl bg-white dark:bg-[#141821] border border-[#E5E7EB] dark:border-[#262B36] shadow-2xl overflow-hidden animate-pdfly-modal"
      >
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
          <div className="lg:col-span-7 bg-[#E9ECF1] dark:bg-[#0B0E14] p-4 sm:p-6 flex items-center justify-center min-h-[300px]">
            <canvas
              ref={canvasRef}
              className="max-w-full max-h-[62vh] w-auto h-auto rounded-xl shadow-2xl bg-white"
            />
          </div>

          <div className="lg:col-span-5 p-4 sm:p-5 space-y-4 border-t lg:border-t-0 lg:border-l border-[#E5E7EB] dark:border-[#262B36]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#4B5563] dark:text-[#9CA3AF]">Color theme</span>
              <div className="flex flex-wrap items-center gap-1.5">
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

            <label className="relative w-full h-10 rounded-xl border border-[#E5E7EB] dark:border-[#2E3646] hover:bg-[#F9FAFB] dark:hover:bg-[#1F2533] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer overflow-hidden">
              <ImagePlus className="w-4 h-4 text-[#DC2626]" />
              {photo ? 'Replace photo / logo' : 'Add photo or logo'}
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </label>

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
    </div>,
    document.body
  );
}
