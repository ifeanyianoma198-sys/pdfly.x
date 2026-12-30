import { STUDIO_TEMPLATES, type StudioTemplateDef } from '../data/templateCatalog';
import {
  makeId,
  STUDIO_DEFAULT_FILTERS,
  type StudioLayer,
  type StudioPage,
  type StudioProject,
} from '../types/studio';

export interface StudioFeaturedTemplate {
  id: string;
  name: string;
  category:
    | 'Business'
    | 'Birthday'
    | 'Wedding'
    | 'Church'
    | 'School'
    | 'Event'
    | 'Product'
    | 'Real Estate'
    | 'Social'
    | 'YouTube'
    | 'Business Card'
    | 'Certificate'
    | 'Menu'
    | 'Brochure'
    | 'Resume';
  width: number;
  height: number;
  accent: string;
  bgStart: string;
  bgEnd: string;
  isDark: boolean;
  build: () => StudioPage;
}

function txtLayer(opts: {
  name: string;
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  size: number;
  color: string;
  weight?: number;
  align?: 'left' | 'center' | 'right';
  font?: string;
  italic?: boolean;
  letterSpacing?: number;
  lineHeight?: number;
  bgColor?: string;
  bgPadding?: number;
  bgRadius?: number;
  uppercase?: boolean;
}): StudioLayer {
  return {
    id: makeId('txt'),
    name: opts.name,
    type: 'text',
    x: opts.x,
    y: opts.y,
    width: opts.w,
    height: opts.h,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    text: opts.text,
    textStyle: {
      fontFamily: opts.font || '"Plus Jakarta Sans", system-ui, sans-serif',
      fontSize: opts.size,
      fontWeight: opts.weight ?? 700,
      italic: Boolean(opts.italic),
      underline: false,
      color: opts.color,
      align: opts.align || 'left',
      letterSpacing: opts.letterSpacing ?? 0,
      lineHeight: opts.lineHeight ?? 1.15,
      bgColor: opts.bgColor,
      bgPadding: opts.bgPadding,
      bgRadius: opts.bgRadius,
      uppercase: opts.uppercase,
    },
  };
}

function shapeLayer(opts: {
  name: string;
  shape: NonNullable<StudioLayer['shape']>;
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
  opacity?: number;
  strokeColor?: string;
  strokeWidth?: number;
  cornerRadius?: number;
  rotation?: number;
}): StudioLayer {
  return {
    id: makeId('shp'),
    name: opts.name,
    type: 'shape',
    x: opts.x,
    y: opts.y,
    width: opts.w,
    height: opts.h,
    rotation: opts.rotation ?? 0,
    opacity: opts.opacity ?? 1,
    visible: true,
    locked: false,
    shape: opts.shape,
    fill: opts.fill,
    strokeColor: opts.strokeColor || 'transparent',
    strokeWidth: opts.strokeWidth ?? 0,
    cornerRadius: opts.cornerRadius ?? 0,
  };
}

export function createBlankStudioProject(
  title = 'Untitled Design',
  width = 1080,
  height = 1350
): StudioProject {
  const pageId = makeId('page');
  const now = Date.now();
  return {
    id: makeId('proj'),
    title,
    width,
    height,
    pages: [
      {
        id: pageId,
        name: 'Page 1',
        background: { type: 'solid', color: '#FFFFFF' },
        layers: [
          shapeLayer({
            name: 'Accent Bar',
            shape: 'rounded-rect',
            x: Math.round(width * 0.08),
            y: Math.round(height * 0.09),
            w: Math.round(width * 0.14),
            h: 10,
            fill: '#DC2626',
            cornerRadius: 6,
          }),
          txtLayer({
            name: 'Headline',
            text: 'Create Something Bold',
            x: Math.round(width * 0.08),
            y: Math.round(height * 0.14),
            w: Math.round(width * 0.84),
            h: Math.round(height * 0.18),
            size: Math.round(Math.min(width, height) * 0.08),
            color: '#0F172A',
            weight: 800,
            font: '"Bricolage Grotesque", system-ui, sans-serif',
          }),
          txtLayer({
            name: 'Subtitle',
            text: 'Double-tap text to edit, drag layers anywhere, or pick a template from the left panel.',
            x: Math.round(width * 0.08),
            y: Math.round(height * 0.36),
            w: Math.round(width * 0.78),
            h: Math.round(height * 0.12),
            size: Math.round(Math.min(width, height) * 0.03),
            color: '#475569',
            weight: 500,
            lineHeight: 1.4,
          }),
        ],
      },
    ],
    activePageId: pageId,
    createdAt: now,
    updatedAt: now,
  };
}

export function createProjectFromCatalogTemplate(
  tpl: StudioTemplateDef,
  promptSeed?: string
): StudioProject {
  const { width: W, height: H, style } = tpl;
  const getVal = (keys: string[], fallback = '') => {
    for (const k of keys) {
      const f = tpl.fields.find((x) => x.key === k);
      if (f?.defaultValue) return f.defaultValue;
    }
    return fallback;
  };

  const kicker = getVal(['kicker', 'subtitle', 'role', 'header'], tpl.category.toUpperCase());
  const headline = promptSeed?.trim() || getVal(['headline', 'title', 'name'], tpl.name);
  const body = getVal(
    ['body', 'matchup', 'summary', 'description', 'message', 'skills', 'experience', 'details'],
    'Customise every layer, colour, image, and font inside PDFLY Studio.'
  );
  const footer = getVal(['cta', 'date', 'from', 'location', 'price'], '');
  const contact = getVal(['contact', 'website', 'email', 'phone'], '');

  const layers: StudioLayer[] = [];

  // Decorative background shapes based on pattern
  if (style.pattern === 'circles') {
    layers.push(
      shapeLayer({
        name: 'Ambient Circle Top',
        shape: 'circle',
        x: Math.round(W * 0.62),
        y: Math.round(-H * 0.08),
        w: Math.round(W * 0.56),
        h: Math.round(W * 0.56),
        fill: style.accent,
        opacity: style.isDark ? 0.24 : 0.14,
      }),
      shapeLayer({
        name: 'Ambient Circle Bottom',
        shape: 'circle',
        x: Math.round(-W * 0.14),
        y: Math.round(H * 0.68),
        w: Math.round(W * 0.44),
        h: Math.round(W * 0.44),
        fill: style.accent,
        opacity: style.isDark ? 0.16 : 0.1,
      })
    );
  } else if (style.pattern === 'diagonals' || style.pattern === 'stripes') {
    layers.push(
      shapeLayer({
        name: 'Diagonal Ribbon',
        shape: 'rect',
        x: Math.round(-W * 0.12),
        y: Math.round(H * 0.72),
        w: Math.round(W * 1.25),
        h: Math.round(H * 0.12),
        fill: style.accent,
        opacity: 0.2,
        rotation: -6,
      })
    );
  } else {
    layers.push(
      shapeLayer({
        name: 'Frame Border',
        shape: 'frame',
        x: 36,
        y: 36,
        w: W - 72,
        h: H - 72,
        fill: 'transparent',
        strokeColor: style.accent,
        strokeWidth: 4,
        opacity: 0.45,
      })
    );
  }

  // Layout-specific clean multi-layer composition
  if (tpl.layout === 'sidebar-resume' || tpl.layout === 'modern-resume' || tpl.layout === 'minimal-resume') {
    layers.push(
      shapeLayer({
        name: 'Sidebar Panel',
        shape: 'rect',
        x: 0,
        y: 0,
        w: tpl.layout === 'minimal-resume' ? W : Math.round(W * 0.34),
        h: tpl.layout === 'minimal-resume' ? 18 : H,
        fill: style.accent,
      }),
      txtLayer({
        name: 'Full Name',
        text: headline,
        x: tpl.layout === 'minimal-resume' ? 76 : Math.round(W * 0.39),
        y: tpl.layout === 'minimal-resume' ? 68 : 88,
        w: tpl.layout === 'minimal-resume' ? W - 152 : Math.round(W * 0.55),
        h: 96,
        size: 62,
        color: '#0F172A',
        weight: 800,
        font: '"Playfair Display", Georgia, serif',
      }),
      txtLayer({
        name: 'Role / Title',
        text: kicker,
        x: tpl.layout === 'minimal-resume' ? 76 : Math.round(W * 0.39),
        y: tpl.layout === 'minimal-resume' ? 168 : 184,
        w: Math.round(W * 0.55),
        h: 48,
        size: 28,
        color: style.accent,
        weight: 700,
        uppercase: true,
        letterSpacing: 3,
      }),
      shapeLayer({
        name: 'Divider Line',
        shape: 'line',
        x: tpl.layout === 'minimal-resume' ? 76 : Math.round(W * 0.39),
        y: 248,
        w: tpl.layout === 'minimal-resume' ? W - 152 : Math.round(W * 0.54),
        h: 4,
        fill: '#CBD5E1',
      }),
      txtLayer({
        name: 'Summary & Experience',
        text: body,
        x: tpl.layout === 'minimal-resume' ? 76 : Math.round(W * 0.39),
        y: 288,
        w: tpl.layout === 'minimal-resume' ? W - 152 : Math.round(W * 0.54),
        h: 420,
        size: 24,
        color: '#334155',
        weight: 500,
        lineHeight: 1.5,
      }),
      txtLayer({
        name: 'Contact Info',
        text: contact || 'email@example.com  ·  +1 (555) 000-0000',
        x: tpl.layout === 'minimal-resume' ? 76 : 44,
        y: tpl.layout === 'minimal-resume' ? H - 108 : 260,
        w: tpl.layout === 'minimal-resume' ? W - 152 : Math.round(W * 0.27),
        h: 160,
        size: 20,
        color: tpl.layout === 'minimal-resume' ? '#475569' : '#FFFFFF',
        weight: 600,
        lineHeight: 1.55,
      })
    );
  } else {
    // Poster / Flyer / Card / Social / Academic
    layers.push(
      shapeLayer({
        name: 'Top Accent Pill',
        shape: 'rounded-rect',
        x: Math.round(W * 0.08),
        y: Math.round(H * 0.09),
        w: Math.round(W * 0.14),
        h: 12,
        fill: style.accent,
        cornerRadius: 8,
      }),
      txtLayer({
        name: 'Kicker',
        text: kicker,
        x: Math.round(W * 0.08),
        y: Math.round(H * 0.13),
        w: Math.round(W * 0.84),
        h: 52,
        size: Math.round(W * 0.028),
        color: style.accent,
        weight: 800,
        uppercase: true,
        letterSpacing: 4,
      }),
      txtLayer({
        name: 'Headline',
        text: headline,
        x: Math.round(W * 0.08),
        y: Math.round(H * 0.2),
        w: Math.round(W * 0.84),
        h: Math.round(H * 0.26),
        size: Math.round(Math.min(W, H) * 0.095),
        color: style.text,
        weight: 900,
        font: '"Bricolage Grotesque", system-ui, sans-serif',
        lineHeight: 1.02,
      }),
      shapeLayer({
        name: 'Content Card',
        shape: 'rounded-rect',
        x: Math.round(W * 0.08),
        y: Math.round(H * 0.5),
        w: Math.round(W * 0.84),
        h: Math.round(H * 0.22),
        fill: style.isDark ? '#FFFFFF' : style.accent,
        opacity: style.isDark ? 0.1 : 0.08,
        cornerRadius: 28,
      }),
      txtLayer({
        name: 'Body Details',
        text: body,
        x: Math.round(W * 0.12),
        y: Math.round(H * 0.53),
        w: Math.round(W * 0.76),
        h: Math.round(H * 0.17),
        size: Math.round(W * 0.03),
        color: style.muted,
        weight: 500,
        lineHeight: 1.45,
      })
    );

    if (footer) {
      layers.push(
        shapeLayer({
          name: 'CTA Badge',
          shape: 'rounded-rect',
          x: Math.round(W * 0.08),
          y: Math.round(H * 0.78),
          w: Math.round(W * 0.48),
          h: 76,
          fill: style.accent,
          cornerRadius: 38,
        }),
        txtLayer({
          name: 'Call to Action',
          text: footer,
          x: Math.round(W * 0.1),
          y: Math.round(H * 0.78) + 18,
          w: Math.round(W * 0.44),
          h: 44,
          size: Math.round(W * 0.028),
          color: '#FFFFFF',
          weight: 800,
          align: 'center',
          uppercase: true,
          letterSpacing: 1.5,
        })
      );
    }

    if (contact) {
      layers.push(
        txtLayer({
          name: 'Contact Line',
          text: contact,
          x: Math.round(W * 0.08),
          y: Math.round(H * 0.89),
          w: Math.round(W * 0.84),
          h: 46,
          size: Math.round(W * 0.024),
          color: style.muted,
          weight: 600,
        })
      );
    }
  }

  const pageId = makeId('page');
  const now = Date.now();
  return {
    id: makeId('proj'),
    title: promptSeed?.trim() ? promptSeed.trim().slice(0, 48) : tpl.name,
    width: W,
    height: H,
    pages: [
      {
        id: pageId,
        name: 'Page 1',
        background: {
          type: 'gradient',
          color: style.bgStart,
          gradient: { start: style.bgStart, end: style.bgEnd, angle: 145 },
        },
        layers,
      },
    ],
    activePageId: pageId,
    createdAt: now,
    updatedAt: now,
  };
}

export const STUDIO_FEATURED_TEMPLATES: StudioFeaturedTemplate[] = [
  {
    id: 'ft-business',
    name: 'Executive Summit Poster',
    category: 'Business',
    width: 1080,
    height: 1350,
    accent: '#2563EB',
    bgStart: '#0B1120',
    bgEnd: '#1E293B',
    isDark: true,
    build: () => ({
      id: makeId('page'),
      name: 'Business Poster',
      background: { type: 'gradient', color: '#0B1120', gradient: { start: '#0B1120', end: '#1E293B', angle: 150 } },
      layers: [
        shapeLayer({ name: 'Glow Orb', shape: 'circle', x: 640, y: -140, w: 620, h: 620, fill: '#2563EB', opacity: 0.25 }),
        shapeLayer({ name: 'Accent Bar', shape: 'rounded-rect', x: 84, y: 110, w: 120, h: 12, fill: '#3B82F6', cornerRadius: 6 }),
        txtLayer({ name: 'Kicker', text: 'ANNUAL LEADERSHIP SUMMIT 2027', x: 84, y: 146, w: 900, h: 46, size: 28, color: '#60A5FA', weight: 800, letterSpacing: 4 }),
        txtLayer({ name: 'Headline', text: 'SHAPE THE\nNEXT ERA', x: 84, y: 224, w: 912, h: 300, size: 118, color: '#FFFFFF', weight: 900, font: '"Bricolage Grotesque", system-ui, sans-serif', lineHeight: 0.96 }),
        txtLayer({ name: 'Details', text: 'Keynotes, live strategy workshops, and executive networking for modern founders & teams.', x: 84, y: 560, w: 780, h: 140, size: 32, color: '#CBD5E1', weight: 500, lineHeight: 1.4 }),
        shapeLayer({ name: 'CTA Button', shape: 'rounded-rect', x: 84, y: 1020, w: 430, h: 86, fill: '#2563EB', cornerRadius: 43 }),
        txtLayer({ name: 'CTA Text', text: 'REGISTER TODAY', x: 104, y: 1042, w: 390, h: 46, size: 30, color: '#FFFFFF', weight: 800, align: 'center', letterSpacing: 2 }),
        txtLayer({ name: 'Footer', text: 'MAY 18 · GRAND CONVENTION HALL · www.yourbrand.com', x: 84, y: 1180, w: 912, h: 44, size: 24, color: '#94A3B8', weight: 600 }),
      ],
    }),
  },
  {
    id: 'ft-birthday',
    name: 'Golden Birthday Bash',
    category: 'Birthday',
    width: 1080,
    height: 1350,
    accent: '#F59E0B',
    bgStart: '#3B0764',
    bgEnd: '#0F172A',
    isDark: true,
    build: () => ({
      id: makeId('page'),
      name: 'Birthday Flyer',
      background: { type: 'gradient', color: '#3B0764', gradient: { start: '#4C1D95', end: '#0F172A', angle: 160 } },
      layers: [
        shapeLayer({ name: 'Gold Frame', shape: 'frame', x: 56, y: 56, w: 968, h: 1238, fill: 'transparent', strokeColor: '#FBBF24', strokeWidth: 5, opacity: 0.6 }),
        shapeLayer({ name: 'Star Top Left', shape: 'star', x: 110, y: 110, w: 80, h: 80, fill: '#FBBF24', opacity: 0.9 }),
        shapeLayer({ name: 'Star Bottom Right', shape: 'star', x: 880, y: 1140, w: 96, h: 96, fill: '#F472B6', opacity: 0.85 }),
        txtLayer({ name: 'Kicker', text: 'YOU ARE INVITED TO', x: 100, y: 220, w: 880, h: 48, size: 30, color: '#FDE68A', weight: 700, align: 'center', letterSpacing: 6 }),
        txtLayer({ name: 'Headline', text: 'HAPPY\nBIRTHDAY', x: 90, y: 310, w: 900, h: 280, size: 116, color: '#FFFFFF', weight: 900, align: 'center', font: '"Playfair Display", Georgia, serif', lineHeight: 0.98 }),
        txtLayer({ name: 'Celebrant Name', text: 'SOFIA — TURNING 25', x: 120, y: 630, w: 840, h: 68, size: 42, color: '#FBBF24', weight: 800, align: 'center', letterSpacing: 3 }),
        txtLayer({ name: 'Details', text: 'Saturday, July 14 · 7:00 PM\nSkyline Rooftop Lounge · Dress to Shine', x: 120, y: 780, w: 840, h: 140, size: 32, color: '#E9D5FF', weight: 500, align: 'center', lineHeight: 1.5 }),
        txtLayer({ name: 'RSVP', text: 'RSVP: (555) 234-8900', x: 120, y: 1050, w: 840, h: 48, size: 28, color: '#FDE68A', weight: 700, align: 'center' }),
      ],
    }),
  },
  {
    id: 'ft-wedding',
    name: 'Classic Ivory Wedding',
    category: 'Wedding',
    width: 1080,
    height: 1350,
    accent: '#B45309',
    bgStart: '#FFFBF5',
    bgEnd: '#F5EFE6',
    isDark: false,
    build: () => ({
      id: makeId('page'),
      name: 'Wedding Invitation',
      background: { type: 'gradient', color: '#FFFBF5', gradient: { start: '#FFFBF5', end: '#F3ECE1', angle: 165 } },
      layers: [
        shapeLayer({ name: 'Outer Border', shape: 'frame', x: 64, y: 64, w: 952, h: 1222, fill: 'transparent', strokeColor: '#B45309', strokeWidth: 3, opacity: 0.45 }),
        shapeLayer({ name: 'Heart Crest', shape: 'heart', x: 500, y: 150, w: 80, h: 72, fill: '#B45309', opacity: 0.75 }),
        txtLayer({ name: 'Lead', text: 'TOGETHER WITH THEIR FAMILIES', x: 120, y: 268, w: 840, h: 48, size: 24, color: '#78350F', weight: 600, align: 'center', letterSpacing: 5 }),
        txtLayer({ name: 'Couple Names', text: 'Olivia\n&\nMarcus', x: 100, y: 360, w: 880, h: 360, size: 112, color: '#1F2937', weight: 700, align: 'center', font: '"Playfair Display", Georgia, serif', italic: true, lineHeight: 0.96 }),
        shapeLayer({ name: 'Divider', shape: 'line', x: 420, y: 760, w: 240, h: 3, fill: '#B45309' }),
        txtLayer({ name: 'Invite Text', text: 'Request the honor of your presence\nas they celebrate their marriage', x: 140, y: 800, w: 800, h: 110, size: 30, color: '#4B5563', weight: 500, align: 'center', lineHeight: 1.45 }),
        txtLayer({ name: 'Date & Venue', text: 'SATURDAY, OCTOBER 12 · 4:00 PM\nSt. Grace Gardens, Charleston', x: 120, y: 970, w: 840, h: 120, size: 28, color: '#1F2937', weight: 700, align: 'center', lineHeight: 1.5, letterSpacing: 2 }),
      ],
    }),
  },
  {
    id: 'ft-church',
    name: 'Sunday Worship Service',
    category: 'Church',
    width: 1080,
    height: 1350,
    accent: '#D97706',
    bgStart: '#1E1B4B',
    bgEnd: '#090D16',
    isDark: true,
    build: () => ({
      id: makeId('page'),
      name: 'Church Programme',
      background: { type: 'gradient', color: '#1E1B4B', gradient: { start: '#312E81', end: '#090D16', angle: 165 } },
      layers: [
        shapeLayer({ name: 'Halo Glow', shape: 'circle', x: 240, y: -120, w: 600, h: 600, fill: '#F59E0B', opacity: 0.16 }),
        txtLayer({ name: 'Church Name', text: 'GRACE FELLOWSHIP CHAPEL', x: 90, y: 120, w: 900, h: 48, size: 28, color: '#FCD34D', weight: 800, align: 'center', letterSpacing: 5 }),
        txtLayer({ name: 'Headline', text: 'SUNDAY\nWORSHIP\nSERVICE', x: 90, y: 240, w: 900, h: 360, size: 108, color: '#FFFFFF', weight: 900, align: 'center', font: '"Playfair Display", Georgia, serif', lineHeight: 1.0 }),
        shapeLayer({ name: 'Schedule Box', shape: 'rounded-rect', x: 120, y: 690, w: 840, h: 330, fill: '#FFFFFF', opacity: 0.08, cornerRadius: 28 }),
        txtLayer({ name: 'Schedule', text: '• Opening Praise & Prayer — 9:00 AM\n• Choir Ministration — 9:45 AM\n• Word & Sermon — 10:15 AM\n• Fellowship & Refreshments — 11:30 AM', x: 170, y: 740, w: 740, h: 250, size: 30, color: '#F1F5F9', weight: 500, lineHeight: 1.6 }),
        txtLayer({ name: 'Address', text: '420 Unity Avenue · All Are Welcome', x: 100, y: 1120, w: 880, h: 48, size: 28, color: '#FCD34D', weight: 700, align: 'center' }),
      ],
    }),
  },
  {
    id: 'ft-school',
    name: 'School Open Day Notice',
    category: 'School',
    width: 1080,
    height: 1350,
    accent: '#059669',
    bgStart: '#ECFDF5',
    bgEnd: '#FFFFFF',
    isDark: false,
    build: () => ({
      id: makeId('page'),
      name: 'School Announcement',
      background: { type: 'gradient', color: '#ECFDF5', gradient: { start: '#D1FAE5', end: '#FFFFFF', angle: 165 } },
      layers: [
        shapeLayer({ name: 'Header Band', shape: 'rounded-rect', x: 64, y: 64, w: 952, h: 120, fill: '#059669', cornerRadius: 24 }),
        txtLayer({ name: 'Header Text', text: 'BRIGHT HORIZON ACADEMY', x: 84, y: 98, w: 912, h: 56, size: 36, color: '#FFFFFF', weight: 800, align: 'center', letterSpacing: 3 }),
        txtLayer({ name: 'Headline', text: 'ADMISSIONS\nNOW OPEN', x: 84, y: 260, w: 912, h: 260, size: 106, color: '#064E3B', weight: 900, align: 'center', font: '"Bricolage Grotesque", system-ui, sans-serif', lineHeight: 1.0 }),
        txtLayer({ name: 'Sub', text: '2027 Academic Session · Pre-School to High School', x: 100, y: 560, w: 880, h: 64, size: 32, color: '#047857', weight: 700, align: 'center' }),
        shapeLayer({ name: 'Highlight Card', shape: 'rounded-rect', x: 100, y: 690, w: 880, h: 310, fill: '#FFFFFF', strokeColor: '#10B981', strokeWidth: 3, cornerRadius: 24 }),
        txtLayer({ name: 'Points', text: '✓ Modern Science & Computer Labs\n✓ Qualified, Caring Educators\n✓ Scholarships & Sports Programs\n✓ Safe Transport Across Town', x: 150, y: 740, w: 780, h: 220, size: 30, color: '#1F2937', weight: 600, lineHeight: 1.6 }),
        txtLayer({ name: 'Contact', text: 'Visit Admissions Office · (555) 890-1234', x: 100, y: 1120, w: 880, h: 48, size: 28, color: '#064E3B', weight: 700, align: 'center' }),
      ],
    }),
  },
  {
    id: 'ft-event',
    name: 'Midnight Music Festival',
    category: 'Event',
    width: 1080,
    height: 1350,
    accent: '#EC4899',
    bgStart: '#09090B',
    bgEnd: '#2E1065',
    isDark: true,
    build: () => ({
      id: makeId('page'),
      name: 'Event Flyer',
      background: { type: 'gradient', color: '#09090B', gradient: { start: '#09090B', end: '#3B0764', angle: 145 } },
      layers: [
        shapeLayer({ name: 'Pink Glow', shape: 'circle', x: -120, y: 200, w: 540, h: 540, fill: '#EC4899', opacity: 0.3 }),
        shapeLayer({ name: 'Cyan Glow', shape: 'circle', x: 640, y: 680, w: 520, h: 520, fill: '#06B6D4', opacity: 0.25 }),
        txtLayer({ name: 'Tag', text: 'LIVE IN CONCERT', x: 84, y: 120, w: 912, h: 48, size: 30, color: '#F472B6', weight: 800, letterSpacing: 6 }),
        txtLayer({ name: 'Title', text: 'PULSE\nNIGHTS\nFEST', x: 84, y: 200, w: 912, h: 420, size: 132, color: '#FFFFFF', weight: 900, font: 'Impact, "Arial Black", sans-serif', lineHeight: 0.92 }),
        txtLayer({ name: 'Lineup', text: 'DJ NOVA · SOLAR ECHO · THE VELVETS\nAUGUST 22 · 8 PM TILL LATE', x: 84, y: 740, w: 912, h: 120, size: 32, color: '#E2E8F0', weight: 700, lineHeight: 1.45 }),
        shapeLayer({ name: 'Ticket Pill', shape: 'rounded-rect', x: 84, y: 980, w: 460, h: 90, fill: '#EC4899', cornerRadius: 45 }),
        txtLayer({ name: 'Ticket Text', text: 'GET TICKETS · $25', x: 104, y: 1004, w: 420, h: 46, size: 32, color: '#FFFFFF', weight: 900, align: 'center' }),
      ],
    }),
  },
  {
    id: 'ft-product',
    name: 'Flash Sale Product Ad',
    category: 'Product',
    width: 1080,
    height: 1080,
    accent: '#DC2626',
    bgStart: '#FEF2F2',
    bgEnd: '#FFFFFF',
    isDark: false,
    build: () => ({
      id: makeId('page'),
      name: 'Product Ad',
      background: { type: 'gradient', color: '#FEF2F2', gradient: { start: '#FEE2E2', end: '#FFFFFF', angle: 150 } },
      layers: [
        shapeLayer({ name: 'Badge Circle', shape: 'circle', x: 760, y: 80, w: 230, h: 230, fill: '#DC2626' }),
        txtLayer({ name: 'Discount', text: '40%\nOFF', x: 785, y: 132, w: 180, h: 130, size: 58, color: '#FFFFFF', weight: 900, align: 'center', lineHeight: 0.95 }),
        txtLayer({ name: 'Kicker', text: 'LIMITED DROP', x: 76, y: 120, w: 620, h: 44, size: 26, color: '#DC2626', weight: 800, letterSpacing: 4 }),
        txtLayer({ name: 'Headline', text: 'NEW ARRIVAL\nCOLLECTION', x: 76, y: 180, w: 720, h: 220, size: 84, color: '#0F172A', weight: 900, font: '"Bricolage Grotesque", system-ui, sans-serif', lineHeight: 1.0 }),
        txtLayer({ name: 'Body', text: 'Crafted for everyday comfort and bold style. Replace this box with your product photo!', x: 76, y: 450, w: 680, h: 120, size: 30, color: '#475569', weight: 500, lineHeight: 1.4 }),
        shapeLayer({ name: 'Shop Button', shape: 'rounded-rect', x: 76, y: 840, w: 360, h: 86, fill: '#0F172A', cornerRadius: 43 }),
        txtLayer({ name: 'Shop Text', text: 'SHOP NOW', x: 96, y: 862, w: 320, h: 44, size: 30, color: '#FFFFFF', weight: 800, align: 'center', letterSpacing: 2 }),
      ],
    }),
  },
  {
    id: 'ft-realestate',
    name: 'Modern House For Sale',
    category: 'Real Estate',
    width: 1080,
    height: 1350,
    accent: '#CA8A04',
    bgStart: '#FFFFFF',
    bgEnd: '#F8FAFC',
    isDark: false,
    build: () => ({
      id: makeId('page'),
      name: 'Real Estate Ad',
      background: { type: 'solid', color: '#FFFFFF' },
      layers: [
        shapeLayer({ name: 'Photo Placeholder', shape: 'rect', x: 0, y: 0, w: 1080, h: 640, fill: '#E2E8F0' }),
        txtLayer({ name: 'Drop Photo Hint', text: 'Upload House Photo\nvia Media Panel', x: 240, y: 270, w: 600, h: 100, size: 34, color: '#64748B', weight: 700, align: 'center', lineHeight: 1.3 }),
        shapeLayer({ name: 'Price Badge', shape: 'rounded-rect', x: 660, y: 580, w: 340, h: 112, fill: '#CA8A04', cornerRadius: 24 }),
        txtLayer({ name: 'Price', text: 'STARTING AT\n$385,000', x: 680, y: 602, w: 300, h: 74, size: 30, color: '#FFFFFF', weight: 900, align: 'center', lineHeight: 1.15 }),
        txtLayer({ name: 'Headline', text: 'PERFECT\nHOUSE\nFOR SALE', x: 76, y: 720, w: 620, h: 280, size: 84, color: '#0F172A', weight: 900, font: '"Bricolage Grotesque", system-ui, sans-serif', lineHeight: 0.98 }),
        txtLayer({ name: 'Features', text: '• 4 Bedrooms\n• 3 Bathrooms\n• Swimming Pool\n• Smart Garage', x: 640, y: 800, w: 380, h: 220, size: 28, color: '#334155', weight: 600, lineHeight: 1.65 }),
        shapeLayer({ name: 'Book Pill', shape: 'rounded-rect', x: 76, y: 1100, w: 280, h: 64, fill: '#CA8A04', cornerRadius: 32 }),
        txtLayer({ name: 'Book Text', text: 'BOOK TOUR', x: 96, y: 1116, w: 240, h: 36, size: 24, color: '#FFFFFF', weight: 800, align: 'center' }),
        txtLayer({ name: 'Agent Contact', text: 'Call (555) 555-0145  ·  www.yourrealty.com', x: 76, y: 1200, w: 928, h: 44, size: 24, color: '#475569', weight: 600 }),
      ],
    }),
  },
  {
    id: 'ft-social',
    name: 'Bold Creator Quote Post',
    category: 'Social',
    width: 1080,
    height: 1080,
    accent: '#F97316',
    bgStart: '#18181B',
    bgEnd: '#09090B',
    isDark: true,
    build: () => ({
      id: makeId('page'),
      name: 'Social Post',
      background: { type: 'gradient', color: '#18181B', gradient: { start: '#27272A', end: '#09090B', angle: 145 } },
      layers: [
        shapeLayer({ name: 'Corner Accent', shape: 'rounded-rect', x: 84, y: 84, w: 120, h: 12, fill: '#F97316', cornerRadius: 6 }),
        txtLayer({ name: 'Quote', text: '“Consistency turns small daily work into extraordinary results.”', x: 84, y: 260, w: 912, h: 420, size: 78, color: '#FFFFFF', weight: 800, font: '"Playfair Display", Georgia, serif', italic: true, lineHeight: 1.15 }),
        txtLayer({ name: 'Handle', text: '@YOURHANDLE  ·  SAVE FOR LATER', x: 84, y: 880, w: 912, h: 48, size: 26, color: '#FB923C', weight: 800, letterSpacing: 4 }),
      ],
    }),
  },
  {
    id: 'ft-youtube',
    name: 'Viral YouTube Thumbnail',
    category: 'YouTube',
    width: 1280,
    height: 720,
    accent: '#EF4444',
    bgStart: '#0F172A',
    bgEnd: '#1E1B4B',
    isDark: true,
    build: () => ({
      id: makeId('page'),
      name: 'YouTube Thumbnail',
      background: { type: 'gradient', color: '#0F172A', gradient: { start: '#020617', end: '#7F1D1D', angle: 130 } },
      layers: [
        shapeLayer({ name: 'Tag Pill', shape: 'rounded-rect', x: 64, y: 74, w: 260, h: 64, fill: '#EF4444', cornerRadius: 14 }),
        txtLayer({ name: 'Tag Text', text: 'NEW GUIDE', x: 80, y: 88, w: 228, h: 40, size: 28, color: '#FFFFFF', weight: 900, align: 'center', letterSpacing: 2 }),
        txtLayer({ name: 'Main Title', text: 'MASTER THIS\nIN 10 MINS!', x: 64, y: 180, w: 860, h: 320, size: 124, color: '#FFFFFF', weight: 900, font: 'Impact, "Arial Black", sans-serif', lineHeight: 0.96 }),
        shapeLayer({ name: 'Arrow', shape: 'arrow-right', x: 900, y: 290, w: 260, h: 120, fill: '#FACC15' }),
        txtLayer({ name: 'Sub', text: 'STEP-BY-STEP · 2027 EDITION', x: 64, y: 580, w: 920, h: 52, size: 32, color: '#FDE047', weight: 800, letterSpacing: 3 }),
      ],
    }),
  },
  {
    id: 'ft-bizcard',
    name: 'Modern Studio Biz Card',
    category: 'Business Card',
    width: 1050,
    height: 600,
    accent: '#DC2626',
    bgStart: '#0F172A',
    bgEnd: '#1E293B',
    isDark: true,
    build: () => ({
      id: makeId('page'),
      name: 'Business Card',
      background: { type: 'gradient', color: '#0F172A', gradient: { start: '#0F172A', end: '#1E293B', angle: 135 } },
      layers: [
        shapeLayer({ name: 'Side Stripe', shape: 'rect', x: 0, y: 0, w: 26, h: 600, fill: '#DC2626' }),
        txtLayer({ name: 'Name', text: 'JORDAN ELLIS', x: 84, y: 120, w: 720, h: 80, size: 58, color: '#FFFFFF', weight: 900, font: '"Bricolage Grotesque", system-ui, sans-serif', letterSpacing: 2 }),
        txtLayer({ name: 'Title', text: 'CREATIVE DIRECTOR', x: 84, y: 204, w: 680, h: 42, size: 24, color: '#F87171', weight: 700, letterSpacing: 5 }),
        shapeLayer({ name: 'Rule', shape: 'line', x: 84, y: 280, w: 180, h: 4, fill: '#DC2626' }),
        txtLayer({ name: 'Contact', text: 'jordan@studio.co\n+1 (555) 204-8891\nwww.studio.co', x: 84, y: 330, w: 700, h: 170, size: 26, color: '#CBD5E1', weight: 500, lineHeight: 1.65 }),
      ],
    }),
  },
  {
    id: 'ft-certificate',
    name: 'Award Certificate',
    category: 'Certificate',
    width: 1754,
    height: 1240,
    accent: '#B45309',
    bgStart: '#FFFCF5',
    bgEnd: '#FEF3C7',
    isDark: false,
    build: () => ({
      id: makeId('page'),
      name: 'Certificate',
      background: { type: 'gradient', color: '#FFFCF5', gradient: { start: '#FFFFFF', end: '#FEF9EB', angle: 135 } },
      layers: [
        shapeLayer({ name: 'Outer Frame', shape: 'frame', x: 64, y: 64, w: 1626, h: 1112, fill: 'transparent', strokeColor: '#B45309', strokeWidth: 8 }),
        shapeLayer({ name: 'Inner Frame', shape: 'frame', x: 96, y: 96, w: 1562, h: 1048, fill: 'transparent', strokeColor: '#D97706', strokeWidth: 2 }),
        shapeLayer({ name: 'Gold Seal', shape: 'star', x: 800, y: 930, w: 154, h: 154, fill: '#D97706' }),
        txtLayer({ name: 'Title', text: 'CERTIFICATE OF EXCELLENCE', x: 180, y: 180, w: 1394, h: 92, size: 68, color: '#78350F', weight: 800, align: 'center', font: '"Playfair Display", Georgia, serif', letterSpacing: 6 }),
        txtLayer({ name: 'Intro', text: 'THIS IS PROUDLY PRESENTED TO', x: 260, y: 310, w: 1234, h: 52, size: 28, color: '#64748B', weight: 700, align: 'center', letterSpacing: 5 }),
        txtLayer({ name: 'Recipient', text: 'Alexandra Morgan', x: 220, y: 420, w: 1314, h: 140, size: 104, color: '#0F172A', weight: 700, align: 'center', font: '"Playfair Display", Georgia, serif', italic: true }),
        shapeLayer({ name: 'Name Line', shape: 'line', x: 460, y: 580, w: 834, h: 3, fill: '#B45309' }),
        txtLayer({ name: 'Citation', text: 'For outstanding dedication, leadership, and achievement throughout the 2027 program.', x: 280, y: 630, w: 1194, h: 110, size: 34, color: '#334155', weight: 500, align: 'center', lineHeight: 1.45 }),
        txtLayer({ name: 'Sign Left', text: '____________________\nProgram Director', x: 220, y: 960, w: 460, h: 96, size: 26, color: '#475569', weight: 600, align: 'center', lineHeight: 1.5 }),
        txtLayer({ name: 'Sign Right', text: '____________________\nDate Awarded', x: 1074, y: 960, w: 460, h: 96, size: 26, color: '#475569', weight: 600, align: 'center', lineHeight: 1.5 }),
      ],
    }),
  },
  {
    id: 'ft-menu',
    name: 'Café Artisan Menu',
    category: 'Menu',
    width: 1080,
    height: 1350,
    accent: '#0F766E',
    bgStart: '#F5EAE0',
    bgEnd: '#EDE0D4',
    isDark: false,
    build: () => ({
      id: makeId('page'),
      name: 'Café Menu',
      background: { type: 'gradient', color: '#F5EAE0', gradient: { start: '#F5EAE0', end: '#E9DACB', angle: 160 } },
      layers: [
        shapeLayer({ name: 'Header Card', shape: 'rounded-rect', x: 96, y: 80, w: 888, h: 220, fill: '#0F766E', cornerRadius: 20 }),
        txtLayer({ name: 'Cafe Name', text: 'COFFEE PALACE', x: 120, y: 126, w: 840, h: 92, size: 78, color: '#F5EAE0', weight: 900, align: 'center', font: 'Impact, "Arial Black", sans-serif', letterSpacing: 3 }),
        txtLayer({ name: 'Tagline', text: 'HANDCRAFTED BREWS & PASTRIES', x: 120, y: 224, w: 840, h: 42, size: 24, color: '#CCFBF1', weight: 700, align: 'center', letterSpacing: 5 }),
        txtLayer({ name: 'Drinks', text: 'ESPRESSO BAR\nEspresso — $3.50\nCappuccino — $4.50\nIced Vanilla Latte — $5.25\nCaramel Macchiato — $5.50', x: 110, y: 380, w: 860, h: 310, size: 34, color: '#1F2937', weight: 600, lineHeight: 1.65 }),
        shapeLayer({ name: 'Divider', shape: 'line', x: 110, y: 740, w: 860, h: 3, fill: '#0F766E' }),
        txtLayer({ name: 'Bakery', text: 'FRESH BAKERY\nButter Croissant — $3.75\nCinnamon Roll — $4.25\nBlueberry Muffin — $3.50', x: 110, y: 790, w: 860, h: 260, size: 34, color: '#1F2937', weight: 600, lineHeight: 1.65 }),
        txtLayer({ name: 'Location', text: '2701 Willow Oaks Lane · Open Daily 7 AM – 7 PM', x: 100, y: 1180, w: 880, h: 48, size: 24, color: '#0F766E', weight: 700, align: 'center' }),
      ],
    }),
  },
  {
    id: 'ft-brochure',
    name: 'Brand Tri-Fold Cover',
    category: 'Brochure',
    width: 1240,
    height: 1754,
    accent: '#0284C7',
    bgStart: '#0C4A6E',
    bgEnd: '#082F49',
    isDark: true,
    build: () => ({
      id: makeId('page'),
      name: 'Brochure Cover',
      background: { type: 'gradient', color: '#0C4A6E', gradient: { start: '#0284C7', end: '#082F49', angle: 165 } },
      layers: [
        shapeLayer({ name: 'White Panel', shape: 'rect', x: 0, y: 1120, w: 1240, h: 634, fill: '#FFFFFF' }),
        txtLayer({ name: 'Kicker', text: 'COMPANY PROFILE 2027', x: 96, y: 140, w: 1048, h: 52, size: 30, color: '#BAE6FD', weight: 800, letterSpacing: 6 }),
        txtLayer({ name: 'Title', text: 'BUILDING\nTOMORROW\nTOGETHER', x: 96, y: 240, w: 1048, h: 420, size: 120, color: '#FFFFFF', weight: 900, font: '"Bricolage Grotesque", system-ui, sans-serif', lineHeight: 0.96 }),
        txtLayer({ name: 'Intro', text: 'Innovative products, human-centered design, and trusted global partnerships.', x: 96, y: 1240, w: 1048, h: 160, size: 40, color: '#0F172A', weight: 600, lineHeight: 1.4 }),
        txtLayer({ name: 'Footer', text: 'www.company.com  ·  hello@company.com', x: 96, y: 1580, w: 1048, h: 52, size: 28, color: '#0284C7', weight: 700 }),
      ],
    }),
  },
  {
    id: 'ft-resume',
    name: 'Modern Designer Resume',
    category: 'Resume',
    width: 1240,
    height: 1754,
    accent: '#DC2626',
    bgStart: '#FFFFFF',
    bgEnd: '#FFFFFF',
    isDark: false,
    build: () => ({
      id: makeId('page'),
      name: 'Resume Page 1',
      background: { type: 'solid', color: '#FFFFFF' },
      layers: [
        shapeLayer({ name: 'Sidebar', shape: 'rect', x: 0, y: 0, w: 400, h: 1754, fill: '#0F172A' }),
        shapeLayer({ name: 'Avatar Circle', shape: 'circle', x: 100, y: 96, w: 200, h: 200, fill: '#1E293B', strokeColor: '#DC2626', strokeWidth: 6 }),
        txtLayer({ name: 'Contact', text: 'CONTACT\nhello@name.com\n+1 555 234 5678\nLagos / Remote', x: 56, y: 360, w: 288, h: 260, size: 24, color: '#E2E8F0', weight: 500, lineHeight: 1.7 }),
        txtLayer({ name: 'Skills', text: 'SKILLS\n• UI / UX Design\n• Brand Identity\n• Motion Graphics\n• Figma & Adobe', x: 56, y: 690, w: 288, h: 320, size: 24, color: '#E2E8F0', weight: 500, lineHeight: 1.75 }),
        txtLayer({ name: 'Full Name', text: 'SAMUEL ADE', x: 460, y: 110, w: 720, h: 100, size: 78, color: '#0F172A', weight: 900, font: '"Bricolage Grotesque", system-ui, sans-serif' }),
        txtLayer({ name: 'Role', text: 'SENIOR PRODUCT DESIGNER', x: 460, y: 210, w: 720, h: 48, size: 28, color: '#DC2626', weight: 800, letterSpacing: 4 }),
        shapeLayer({ name: 'Rule', shape: 'line', x: 460, y: 286, w: 700, h: 4, fill: '#E2E8F0' }),
        txtLayer({ name: 'Experience', text: 'EXPERIENCE\n\nLead Designer — Studio One (2023–Present)\nDirected brand refreshes and mobile design systems serving 2M+ monthly users.\n\nProduct Designer — Nova Labs (2020–2023)\nShipped web & mobile creative tools with 40% higher task completion.', x: 460, y: 340, w: 710, h: 640, size: 26, color: '#334155', weight: 500, lineHeight: 1.5 }),
        txtLayer({ name: 'Education', text: 'EDUCATION\nB.Sc. Computer Science — University of Lagos\nGraduated with Honors, 2019', x: 460, y: 1060, w: 710, h: 200, size: 26, color: '#334155', weight: 500, lineHeight: 1.55 }),
      ],
    }),
  },
];

export function createProjectFromFeatured(tpl: StudioFeaturedTemplate): StudioProject {
  const page = tpl.build();
  const now = Date.now();
  return {
    id: makeId('proj'),
    title: tpl.name,
    width: tpl.width,
    height: tpl.height,
    pages: [page],
    activePageId: page.id,
    createdAt: now,
    updatedAt: now,
  };
}

export function getAllCatalogTemplates() {
  return STUDIO_TEMPLATES;
}

export function createDefaultImageLayer(
  src: string,
  canvasW: number,
  canvasH: number,
  name = 'Image',
  naturalW?: number,
  naturalH?: number
): StudioLayer {
  const maxW = canvasW * 0.72;
  const maxH = canvasH * 0.62;
  let w = Math.round(canvasW * 0.56);
  let h = Math.round(canvasH * 0.42);
  if (naturalW && naturalH && naturalW > 0 && naturalH > 0) {
    const scale = Math.min(maxW / naturalW, maxH / naturalH, 1.5);
    w = Math.max(80, Math.round(naturalW * scale));
    h = Math.max(80, Math.round(naturalH * scale));
  }
  return {
    id: makeId('img'),
    name,
    type: 'image',
    x: Math.round((canvasW - w) / 2),
    y: Math.round((canvasH - h) / 2),
    width: w,
    height: h,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    src,
    fit: 'contain',
    cropZoom: 1,
    cropX: 0,
    cropY: 0,
    naturalWidth: naturalW,
    naturalHeight: naturalH,
    flipX: false,
    flipY: false,
    mask: 'none',
    filters: { ...STUDIO_DEFAULT_FILTERS },
    borderColor: '#FFFFFF',
    borderWidth: 0,
    borderRadius: 0,
  };
}

export function createDefaultShapeLayer(
  shape: NonNullable<StudioLayer['shape']>,
  canvasW: number,
  canvasH: number,
  fill = '#DC2626'
): StudioLayer {
  const isLine = shape === 'line';
  const size = Math.round(Math.min(canvasW, canvasH) * 0.28);
  const w = isLine ? Math.round(canvasW * 0.45) : shape === 'arrow-right' ? Math.round(size * 1.15) : size;
  const h = isLine ? 8 : shape === 'arrow-right' ? Math.round(size * 0.55) : size;
  return {
    id: makeId('shp'),
    name: shape.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    type: 'shape',
    x: Math.round((canvasW - w) / 2),
    y: Math.round((canvasH - h) / 2),
    width: w,
    height: h,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    shape,
    fill: shape === 'frame' ? 'transparent' : fill,
    strokeColor: shape === 'frame' ? fill : 'transparent',
    strokeWidth: shape === 'frame' ? 8 : 0,
    cornerRadius: shape === 'rounded-rect' ? 24 : 0,
  };
}

export function createDefaultTextLayer(
  preset: 'heading' | 'subheading' | 'body' | 'badge',
  canvasW: number,
  canvasH: number,
  text?: string
): StudioLayer {
  const base = Math.min(canvasW, canvasH);
  const cfg =
    preset === 'heading'
      ? { name: 'Heading', text: text || 'Add a heading', size: Math.round(base * 0.08), weight: 800, w: 0.78, h: 0.14 }
      : preset === 'subheading'
        ? { name: 'Subheading', text: text || 'Add a subheading', size: Math.round(base * 0.048), weight: 700, w: 0.68, h: 0.1 }
        : preset === 'badge'
          ? { name: 'Badge Text', text: text || 'NEW RELEASE', size: Math.round(base * 0.032), weight: 800, w: 0.42, h: 0.08, bgColor: '#DC2626', color: '#FFFFFF' }
          : { name: 'Body Text', text: text || 'Double-tap to edit this paragraph text.', size: Math.round(base * 0.032), weight: 500, w: 0.68, h: 0.12 };

  const w = Math.round(canvasW * cfg.w);
  const h = Math.round(canvasH * cfg.h);
  return txtLayer({
    name: cfg.name,
    text: cfg.text,
    x: Math.round((canvasW - w) / 2),
    y: Math.round((canvasH - h) / 2),
    w,
    h,
    size: cfg.size,
    weight: cfg.weight,
    color: (cfg as { color?: string }).color || '#111827',
    align: 'center',
    font: preset === 'heading' ? '"Bricolage Grotesque", system-ui, sans-serif' : '"Plus Jakarta Sans", system-ui, sans-serif',
    bgColor: (cfg as { bgColor?: string }).bgColor,
    bgPadding: preset === 'badge' ? 18 : undefined,
    bgRadius: preset === 'badge' ? 999 : undefined,
    uppercase: preset === 'badge',
    letterSpacing: preset === 'badge' ? 2 : 0,
  });
}
