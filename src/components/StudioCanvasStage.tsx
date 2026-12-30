import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Layers,
  Lock,
  Pencil,
  RotateCw,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  STUDIO_DEFAULT_FILTERS,
  type StudioLayer,
  type StudioMaskShape,
  type StudioPage,
  type StudioShapeKind,
} from '../types/studio';

interface StudioCanvasStageProps {
  page: StudioPage;
  width: number;
  height: number;
  zoom: number;
  onZoomChange: (next: number) => void;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onUpdateLayer: (id: string, patch: Partial<StudioLayer>, recordHistory?: boolean) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onMoveOrder: (id: string, dir: 'forward' | 'backward' | 'front' | 'back') => void;
  showGrid: boolean;
  showRulers: boolean;
  smartSnap: boolean;
  onOpenLayers: () => void;
  onFitZoom: (availableW: number, availableH: number) => void;
  fitRequestToken?: number;
  hideFloatingControls?: boolean;
  rotated90?: boolean;
}

function getMaskCss(mask: StudioMaskShape | undefined, radius = 0): React.CSSProperties {
  switch (mask) {
    case 'circle':
      return { borderRadius: '50%' };
    case 'rounded':
      return { borderRadius: `${Math.max(radius, 24)}px` };
    case 'diamond':
      return { clipPath: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)' };
    case 'hexagon':
      return { clipPath: 'polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)' };
    case 'arch':
      return { borderRadius: '9999px 9999px 0 0' };
    default:
      return radius > 0 ? { borderRadius: `${radius}px` } : {};
  }
}

function renderSvgShape(layer: StudioLayer) {
  const shape: StudioShapeKind = layer.shape || 'rect';
  const fillId = `grad_${layer.id}`;
  const fillVal = layer.fillGradient
    ? `url(#${fillId})`
    : layer.fill || 'transparent';
  const stroke = layer.strokeWidth && layer.strokeWidth > 0 ? layer.strokeColor || '#000' : 'none';
  const sw = layer.strokeWidth || 0;
  const w = Math.max(1, layer.width);
  const h = Math.max(1, layer.height);
  const r = Math.min(layer.cornerRadius || 0, w / 2, h / 2);

  let el: React.ReactNode = null;
  switch (shape) {
    case 'circle':
      el = <ellipse cx={w / 2} cy={h / 2} rx={Math.max(1, w / 2 - sw / 2)} ry={Math.max(1, h / 2 - sw / 2)} fill={fillVal} stroke={stroke} strokeWidth={sw} />;
      break;
    case 'rounded-rect':
      el = <rect x={sw / 2} y={sw / 2} width={Math.max(1, w - sw)} height={Math.max(1, h - sw)} rx={r || 24} fill={fillVal} stroke={stroke} strokeWidth={sw} />;
      break;
    case 'triangle':
      el = <polygon points={`${w / 2},${sw} ${w - sw},${h - sw} ${sw},${h - sw}`} fill={fillVal} stroke={stroke} strokeWidth={sw} />;
      break;
    case 'diamond':
      el = <polygon points={`${w / 2},${sw} ${w - sw},${h / 2} ${w / 2},${h - sw} ${sw},${h / 2}`} fill={fillVal} stroke={stroke} strokeWidth={sw} />;
      break;
    case 'pentagon':
    case 'hexagon': {
      const sides = shape === 'pentagon' ? 5 : 6;
      const pts: string[] = [];
      for (let i = 0; i < sides; i++) {
        const a = (Math.PI * 2 * i) / sides - Math.PI / 2;
        pts.push(`${w / 2 + Math.cos(a) * (w / 2 - sw)},${h / 2 + Math.sin(a) * (h / 2 - sw)}`);
      }
      el = <polygon points={pts.join(' ')} fill={fillVal} stroke={stroke} strokeWidth={sw} />;
      break;
    }
    case 'star': {
      const pts: string[] = [];
      for (let i = 0; i < 10; i++) {
        const radX = (i % 2 === 0 ? 1 : 0.44) * (w / 2 - sw);
        const radY = (i % 2 === 0 ? 1 : 0.44) * (h / 2 - sw);
        const a = (Math.PI * i) / 5 - Math.PI / 2;
        pts.push(`${w / 2 + Math.cos(a) * radX},${h / 2 + Math.sin(a) * radY}`);
      }
      el = <polygon points={pts.join(' ')} fill={fillVal} stroke={stroke} strokeWidth={sw} />;
      break;
    }
    case 'heart':
      el = (
        <path
          d={`M ${w / 2} ${h * 0.89} C ${-w * 0.05} ${h * 0.55}, ${-w * 0.02} ${h * 0.05}, ${w / 2} ${h * 0.35} C ${w * 1.02} ${h * 0.05}, ${w * 1.05} ${h * 0.55}, ${w / 2} ${h * 0.89} Z`}
          fill={fillVal}
          stroke={stroke}
          strokeWidth={sw}
        />
      );
      break;
    case 'arrow-right':
      el = (
        <polygon
          points={`0,${h * 0.28} ${w * 0.62},${h * 0.28} ${w * 0.62},0 ${w},${h / 2} ${w * 0.62},${h} ${w * 0.62},${h * 0.72} 0,${h * 0.72}`}
          fill={fillVal}
          stroke={stroke}
          strokeWidth={sw}
        />
      );
      break;
    case 'badge': {
      const pts: string[] = [];
      for (let i = 0; i < 24; i++) {
        const sc = i % 2 === 0 ? 1 : 0.86;
        const a = (Math.PI * i) / 12;
        pts.push(`${w / 2 + Math.cos(a) * (w / 2 - sw) * sc},${h / 2 + Math.sin(a) * (h / 2 - sw) * sc}`);
      }
      el = <polygon points={pts.join(' ')} fill={fillVal} stroke={stroke} strokeWidth={sw} />;
      break;
    }
    case 'frame':
      el = (
        <rect
          x={Math.max(1, sw / 2)}
          y={Math.max(1, sw / 2)}
          width={Math.max(1, w - sw)}
          height={Math.max(1, h - sw)}
          rx={r}
          fill="none"
          stroke={layer.strokeColor && layer.strokeColor !== 'transparent' ? layer.strokeColor : layer.fill || '#DC2626'}
          strokeWidth={Math.max(2, sw || 6)}
        />
      );
      break;
    case 'line':
    case 'rect':
    default:
      el = <rect x={sw / 2} y={sw / 2} width={Math.max(1, w - sw)} height={Math.max(1, h - sw)} rx={r} fill={fillVal} stroke={stroke} strokeWidth={sw} />;
      break;
  }

  return (
    <svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`} className="block overflow-visible pointer-events-none">
      {layer.fillGradient && (
        <defs>
          <linearGradient
            id={fillId}
            gradientTransform={`rotate(${layer.fillGradient.angle}, 0.5, 0.5)`}
          >
            <stop offset="0%" stopColor={layer.fillGradient.start} />
            <stop offset="100%" stopColor={layer.fillGradient.end} />
          </linearGradient>
        </defs>
      )}
      {el}
    </svg>
  );
}

type DragMode =
  | 'move'
  | 'rotate'
  | 'nw'
  | 'n'
  | 'ne'
  | 'e'
  | 'se'
  | 's'
  | 'sw'
  | 'w';

export function StudioCanvasStage({
  page,
  width,
  height,
  zoom,
  onZoomChange,
  selectedId,
  onSelect,
  onUpdateLayer,
  onDuplicate,
  onDelete,
  onMoveOrder,
  showGrid,
  showRulers,
  smartSnap,
  onOpenLayers,
  onFitZoom,
  fitRequestToken,
  hideFloatingControls = false,
  rotated90 = false,
}: StudioCanvasStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const lastTapRef = useRef<{ id: string; time: number } | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [snapLines, setSnapLines] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });
  const dragRef = useRef<{
    id: string;
    mode: DragMode;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    origRot: number;
    lockAspect: boolean;
    centerClientX: number;
    centerClientY: number;
    startAngle: number;
  } | null>(null);
  const pinchRef = useRef<{ dist: number; startZoom: number } | null>(null);

  // Auto-fit once on mount, resize, or explicit Fit button tap
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    onFitZoom(el.clientWidth, el.clientHeight);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, height, fitRequestToken]);

  // Global pointer drag handler (maps screen deltas accurately when CSS-rotated 90deg clockwise)
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const dsx = e.clientX - d.startClientX;
      const dsy = e.clientY - d.startClientY;
      const dx = (rotated90 ? dsy : dsx) / zoom;
      const dy = (rotated90 ? -dsx : dsy) / zoom;

      if (d.mode === 'move') {
        let nx = d.origX + dx;
        let ny = d.origY + dy;
        let guideX: number | null = null;
        let guideY: number | null = null;

        if (smartSnap) {
          const threshold = 10 / zoom;
          const cx = nx + d.origW / 2;
          const cy = ny + d.origH / 2;
          if (Math.abs(cx - width / 2) < threshold) {
            nx = width / 2 - d.origW / 2;
            guideX = width / 2;
          } else if (Math.abs(nx) < threshold) {
            nx = 0;
            guideX = 0;
          } else if (Math.abs(nx + d.origW - width) < threshold) {
            nx = width - d.origW;
            guideX = width;
          }
          if (Math.abs(cy - height / 2) < threshold) {
            ny = height / 2 - d.origH / 2;
            guideY = height / 2;
          } else if (Math.abs(ny) < threshold) {
            ny = 0;
            guideY = 0;
          } else if (Math.abs(ny + d.origH - height) < threshold) {
            ny = height - d.origH;
            guideY = height;
          }
        }
        setSnapLines({ x: guideX, y: guideY });
        onUpdateLayer(d.id, { x: Math.round(nx), y: Math.round(ny) }, false);
        return;
      }

      if (d.mode === 'rotate') {
        const vx = e.clientX - d.centerClientX;
        const vy = e.clientY - d.centerClientY;
        const ang = rotated90 ? Math.atan2(-vx, vy) : Math.atan2(vy, vx);
        let deg = d.origRot + ((ang - d.startAngle) * 180) / Math.PI;
        // Snap gently near 0, 90, 180, -90
        if (smartSnap) {
          for (const snap of [-180, -90, 0, 90, 180, 270, 360]) {
            if (Math.abs(deg - snap) < 4) deg = snap;
          }
        }
        onUpdateLayer(d.id, { rotation: Math.round(deg) }, false);
        return;
      }

      let nx = d.origX;
      let ny = d.origY;
      let nw = d.origW;
      let nh = d.origH;
      const minSize = 24;

      const isCorner =
        d.mode === 'nw' || d.mode === 'ne' || d.mode === 'sw' || d.mode === 'se';
      if (d.mode.includes('e')) nw = Math.max(minSize, d.origW + dx);
      if (d.mode.includes('s')) nh = Math.max(minSize, d.origH + dy);
      if (d.mode.includes('w')) {
        const nextW = Math.max(minSize, d.origW - dx);
        nx = d.origX + (d.origW - nextW);
        nw = nextW;
      }
      if (d.mode.includes('n')) {
        const nextH = Math.max(minSize, d.origH - dy);
        ny = d.origY + (d.origH - nextH);
        nh = nextH;
      }
      if (d.lockAspect && isCorner && d.origW > 0 && d.origH > 0) {
        const ratio = d.origW / d.origH;
        const scaleFromW = nw / d.origW;
        const scaleFromH = nh / d.origH;
        if (Math.abs(scaleFromW - 1) >= Math.abs(scaleFromH - 1)) {
          nh = Math.max(minSize, Math.round(nw / ratio));
        } else {
          nw = Math.max(minSize, Math.round(nh * ratio));
        }
        if (d.mode.includes('w')) nx = d.origX + (d.origW - nw);
        if (d.mode.includes('n')) ny = d.origY + (d.origH - nh);
      }
      onUpdateLayer(
        d.id,
        { x: Math.round(nx), y: Math.round(ny), width: Math.round(nw), height: Math.round(nh) },
        false
      );
    };

    const onUp = () => {
      if (dragRef.current) {
        dragRef.current = null;
        setSnapLines({ x: null, y: null });
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [height, onUpdateLayer, rotated90, smartSnap, width, zoom]);

  const startLayerDrag = (e: React.PointerEvent, layer: StudioLayer, mode: DragMode) => {
    if (layer.locked && mode !== 'move') return;
    e.stopPropagation();
    onSelect(layer.id);
    if (layer.locked) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const box = mode === 'rotate'
      ? (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect()
      : rect;
    const centerClientX = box.left + box.width / 2;
    const centerClientY = box.top + box.height / 2;
    // Commit current state to undo history right before modifying
    onUpdateLayer(layer.id, {}, true);
    dragRef.current = {
      id: layer.id,
      mode,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: layer.x,
      origY: layer.y,
      origW: layer.width,
      origH: layer.height,
      origRot: layer.rotation || 0,
      lockAspect: layer.type === 'image',
      centerClientX,
      centerClientY,
      startAngle: rotated90
        ? Math.atan2(-(e.clientX - centerClientX), e.clientY - centerClientY)
        : Math.atan2(e.clientY - centerClientY, e.clientX - centerClientX),
    };
  };

  // Pinch-to-zoom on touch screens
  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      pinchRef.current = { dist, startZoom: zoom };
    }
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchRef.current) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const next = Math.max(0.15, Math.min(2.5, pinchRef.current.startZoom * (dist / pinchRef.current.dist)));
      onZoomChange(Number(next.toFixed(3)));
    }
  };
  const onTouchEnd = () => {
    pinchRef.current = null;
  };

  const bg = page.background;
  const bgStyle: React.CSSProperties =
    bg.type === 'transparent'
      ? {
          backgroundImage:
            'repeating-conic-gradient(#d1d5db 0% 25%, #f9fafb 0% 50%)',
          backgroundSize: '20px 20px',
        }
      : bg.type === 'gradient' && bg.gradient
        ? {
            background: `linear-gradient(${bg.gradient.angle}deg, ${bg.gradient.start}, ${bg.gradient.end})`,
          }
        : { backgroundColor: bg.color || '#FFFFFF' };

  const selectedLayer = page.layers.find((l) => l.id === selectedId) || null;
  const displayW = width * zoom;
  const displayH = height * zoom;

  return (
    <div
      ref={stageRef}
      onClick={() => {
        onSelect(null);
        setEditingTextId(null);
      }}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      className="relative flex-1 min-w-0 min-h-0 overflow-auto bg-[#0D1017] touch-pan-x touch-pan-y overscroll-contain"
    >
      {/* Subtle studio dot backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed lg:absolute inset-0 opacity-20"
        style={{
          backgroundImage: 'radial-gradient(rgba(148,163,184,0.38) 1px, transparent 1px)',
          backgroundSize: '22px 22px',
        }}
      />

      {/* Floating circular Layers button (hidden in PC View where Layers lives in the sidebar rail) */}
      {!hideFloatingControls && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenLayers();
          }}
          title="Layers"
          aria-label="Open Layers panel"
          className="lg:hidden sticky top-3 float-right mr-3 z-30 w-11 h-11 rounded-2xl bg-[#1A202E]/92 hover:bg-[#252D40] border border-white/15 shadow-xl flex items-center justify-center text-white backdrop-blur-md"
        >
          <Layers className="w-5 h-5" />
        </button>
      )}

      {/* Safe Scrollable Centering Wrapper (prevents top/left clipping when zoomed past 100%) */}
      <div
        className={`min-w-full min-h-full grid place-items-center clear-both ${
          hideFloatingControls ? 'p-4 sm:p-8' : 'p-7 sm:p-12 pt-16 sm:pt-14 pb-16'
        }`}
      >
      {/* Scaled Canvas Artboard */}
      <div
        className="relative shrink-0 shadow-[0_24px_80px_rgba(0,0,0,0.65)] ring-1 ring-white/10"
        style={{ width: displayW, height: displayH }}
      >
        {/* Optional Rulers */}
        {showRulers && (
          <>
            <div className="pointer-events-none absolute -top-5 left-0 right-0 h-5 bg-[#151A24]/95 border-b border-white/15 flex items-end justify-between px-1 text-[9px] font-mono text-gray-400">
              <span>0</span>
              <span>{Math.round(width / 2)}</span>
              <span>{width}px</span>
            </div>
            <div className="pointer-events-none absolute -left-7 top-0 bottom-0 w-7 bg-[#151A24]/95 border-r border-white/15 flex flex-col items-end justify-between py-1 pr-1 text-[9px] font-mono text-gray-400">
              <span>0</span>
              <span>{Math.round(height / 2)}</span>
              <span>{height}</span>
            </div>
          </>
        )}

        {/* Inner Artboard in Exact Design Coordinates Scaled via transform */}
        <div
          className="relative overflow-hidden origin-top-left"
          style={{
            width,
            height,
            transform: `scale(${zoom})`,
            ...bgStyle,
          }}
        >
          {/* Background Image Layer */}
          {bg.type === 'image' && bg.imageUrl && (
            <img
              src={bg.imageUrl}
              alt=""
              draggable={false}
              className="pointer-events-none absolute inset-0 w-full h-full object-cover"
              style={{
                opacity: bg.imageOpacity ?? 1,
                filter: bg.imageBlur ? `blur(${bg.imageBlur}px)` : undefined,
              }}
            />
          )}

          {/* Optional Grid Overlay */}
          {showGrid && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(59,130,246,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(59,130,246,0.22) 1px, transparent 1px)',
                backgroundSize: `${Math.round(width / 12)}px ${Math.round(height / 12)}px`,
              }}
            />
          )}

          {/* Smart Snapping Guides */}
          {snapLines.x !== null && (
            <div
              className="pointer-events-none absolute top-0 bottom-0 w-[2px] bg-[#3B82F6] z-50"
              style={{ left: snapLines.x }}
            />
          )}
          {snapLines.y !== null && (
            <div
              className="pointer-events-none absolute left-0 right-0 h-[2px] bg-[#3B82F6] z-50"
              style={{ top: snapLines.y }}
            />
          )}

          {/* Design Layers */}
          {page.layers.map((layer) => {
            if (!layer.visible) return null;
            const isSelected = layer.id === selectedId;
            const isEditing = layer.id === editingTextId;
            const shadowCss = layer.shadow?.enabled
              ? `${layer.shadow.offsetX}px ${layer.shadow.offsetY}px ${layer.shadow.blur}px ${layer.shadow.color}`
              : undefined;

            const ts = layer.textStyle;
            const f = layer.filters || STUDIO_DEFAULT_FILTERS;
            const filterCss = `brightness(${f.brightness}%) contrast(${f.contrast}%) saturate(${f.saturation}%) blur(${f.blur}px) grayscale(${f.grayscale}%) sepia(${f.sepia}%)`;

            return (
              <div
                key={layer.id}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(layer.id);
                  if (layer.type === 'text' && !layer.locked) {
                    const now = Date.now();
                    if (lastTapRef.current?.id === layer.id && now - lastTapRef.current.time < 340) {
                      setEditingTextId(layer.id);
                      lastTapRef.current = null;
                    } else {
                      lastTapRef.current = { id: layer.id, time: now };
                    }
                  }
                }}
                onDoubleClick={(e) => {
                  if (layer.type === 'text' && !layer.locked) {
                    e.stopPropagation();
                    setEditingTextId(layer.id);
                  }
                }}
                onPointerDown={(e) => {
                  if (!isEditing) startLayerDrag(e, layer, 'move');
                }}
                className={`absolute select-none ${layer.locked ? 'cursor-not-allowed' : isEditing ? 'cursor-text' : 'cursor-move'}`}
                style={{
                  left: layer.x,
                  top: layer.y,
                  width: layer.width,
                  height: layer.height,
                  opacity: layer.opacity ?? 1,
                  transform: `rotate(${layer.rotation || 0}deg)`,
                  touchAction: isEditing ? 'auto' : 'none',
                }}
              >
                {/* Layer Content */}
                {layer.type === 'shape' && (
                  <div className="w-full h-full" style={{ filter: shadowCss ? `drop-shadow(${shadowCss})` : undefined }}>
                    {renderSvgShape(layer)}
                  </div>
                )}

                {layer.type === 'image' && layer.src && (
                  <div
                    className="w-full h-full overflow-hidden pointer-events-none"
                    style={{
                      ...getMaskCss(layer.mask, layer.borderRadius),
                      border:
                        layer.borderWidth && layer.borderWidth > 0
                          ? `${layer.borderWidth}px solid ${layer.borderColor || '#FFFFFF'}`
                          : undefined,
                      boxShadow: shadowCss,
                    }}
                  >
                    <img
                      src={layer.src}
                      alt={layer.name}
                      draggable={false}
                      className={`w-full h-full ${
                        layer.fit === 'contain'
                          ? 'object-contain'
                          : layer.fit === 'fill'
                            ? 'object-fill'
                            : 'object-cover'
                      }`}
                      style={{
                        filter: filterCss,
                        transform: `translate(${layer.cropX || 0}%, ${layer.cropY || 0}%) scale(${(layer.cropZoom ?? 1) * (layer.flipX ? -1 : 1)}, ${(layer.cropZoom ?? 1) * (layer.flipY ? -1 : 1)})`,
                      }}
                    />
                  </div>
                )}

                {layer.type === 'text' && ts && (
                  <div
                    className="w-full h-full flex items-center"
                    style={{
                      backgroundColor: ts.bgColor || 'transparent',
                      borderRadius: ts.bgRadius ?? 0,
                      padding: ts.bgPadding ?? 4,
                      boxShadow: shadowCss && ts.bgColor && ts.bgColor !== 'transparent' ? shadowCss : undefined,
                      justifyContent:
                        ts.align === 'center' ? 'center' : ts.align === 'right' ? 'flex-end' : 'flex-start',
                    }}
                  >
                    {isEditing ? (
                      <textarea
                        autoFocus
                        value={layer.text || ''}
                        onChange={(e) => onUpdateLayer(layer.id, { text: e.target.value }, false)}
                        onBlur={() => setEditingTextId(null)}
                        onClick={(e) => e.stopPropagation()}
                        onPointerDown={(e) => e.stopPropagation()}
                        className="w-full h-full resize-none bg-transparent outline-none border-0 overflow-hidden"
                        style={{
                          fontFamily: ts.fontFamily,
                          fontSize: ts.fontSize,
                          fontWeight: ts.fontWeight,
                          fontStyle: ts.italic ? 'italic' : 'normal',
                          textDecoration: ts.underline ? 'underline' : 'none',
                          color: ts.color,
                          textAlign: ts.align,
                          letterSpacing: `${ts.letterSpacing || 0}px`,
                          lineHeight: ts.lineHeight || 1.2,
                          textTransform: ts.uppercase ? 'uppercase' : 'none',
                        }}
                      />
                    ) : ts.curve && Math.abs(ts.curve) > 4 ? (
                      <svg
                        viewBox={`0 0 ${layer.width} ${layer.height}`}
                        className="w-full h-full overflow-visible pointer-events-none"
                      >
                        <defs>
                          <path
                            id={`curve_${layer.id}`}
                            d={
                              ts.curve > 0
                                ? `M 10,${layer.height * 0.72} Q ${layer.width / 2},${layer.height * (0.72 - ts.curve / 85)} ${layer.width - 10},${layer.height * 0.72}`
                                : `M 10,${layer.height * 0.28} Q ${layer.width / 2},${layer.height * (0.28 - ts.curve / 85)} ${layer.width - 10},${layer.height * 0.28}`
                            }
                          />
                        </defs>
                        <text
                          fill={ts.color}
                          stroke={ts.outlineWidth ? ts.outlineColor : undefined}
                          strokeWidth={ts.outlineWidth ? ts.outlineWidth * 2 : undefined}
                          paintOrder="stroke"
                          fontFamily={ts.fontFamily}
                          fontSize={ts.fontSize}
                          fontWeight={ts.fontWeight}
                          fontStyle={ts.italic ? 'italic' : 'normal'}
                          letterSpacing={ts.letterSpacing || 0}
                          textAnchor="middle"
                        >
                          <textPath href={`#curve_${layer.id}`} startOffset="50%">
                            {ts.uppercase ? (layer.text || '').toUpperCase() : layer.text}
                          </textPath>
                        </text>
                      </svg>
                    ) : (
                      <div
                        className="w-full whitespace-pre-wrap break-words pointer-events-none"
                        style={{
                          fontFamily: ts.fontFamily,
                          fontSize: ts.fontSize,
                          fontWeight: ts.fontWeight,
                          fontStyle: ts.italic ? 'italic' : 'normal',
                          textDecoration: ts.underline ? 'underline' : 'none',
                          color: ts.color,
                          textAlign: ts.align,
                          letterSpacing: `${ts.letterSpacing || 0}px`,
                          lineHeight: ts.lineHeight || 1.2,
                          textTransform: ts.uppercase ? 'uppercase' : 'none',
                          textShadow:
                            shadowCss && (!ts.bgColor || ts.bgColor === 'transparent') ? shadowCss : undefined,
                          WebkitTextStroke:
                            ts.outlineWidth && ts.outlineWidth > 0
                              ? `${ts.outlineWidth}px ${ts.outlineColor || '#000000'}`
                              : undefined,
                        }}
                      >
                        {layer.text}
                      </div>
                    )}
                  </div>
                )}

                {/* Selection Frame with 8 Handles + Rotate Knob + Floating Quick Action Bar */}
                {isSelected && !isEditing && (
                  <div
                    className={`pointer-events-none absolute inset-0 border-[2.5px] ${
                      layer.locked ? 'border-amber-400 border-dashed' : 'border-[#3B82F6]'
                    }`}
                    style={{ borderWidth: `${Math.max(2, 2.5 / zoom)}px` }}
                  >
                    {!layer.locked &&
                      (['nw', 'ne', 'sw', 'se', 'n', 's', 'e', 'w'] as const).map((handle) => {
                        const sz = Math.max(14, 16 / zoom);
                        const hitPad = Math.max(10, 12 / zoom);
                        const isCorner = handle.length === 2;
                        const style: React.CSSProperties = {
                          position: 'absolute',
                          width: isCorner ? sz : handle === 'n' || handle === 's' ? sz * 2.1 : sz * 0.8,
                          height: isCorner ? sz : handle === 'e' || handle === 'w' ? sz * 2.1 : sz * 0.8,
                          borderRadius: 9999,
                          backgroundColor: '#FFFFFF',
                          border: `${Math.max(2, 2.4 / zoom)}px solid #3B82F6`,
                          boxShadow: '0 2px 6px rgba(0,0,0,0.35)',
                          pointerEvents: 'auto',
                          touchAction: 'none',
                          transform: 'translate(-50%, -50%)',
                          left: handle.includes('w') ? '0%' : handle.includes('e') ? '100%' : '50%',
                          top: handle.includes('n') ? '0%' : handle.includes('s') ? '100%' : '50%',
                          cursor: `${handle}-resize`,
                        };
                        return (
                          <div
                            key={handle}
                            style={style}
                            onPointerDown={(e) => startLayerDrag(e, layer, handle)}
                          >
                            <div
                              aria-hidden="true"
                              style={{
                                position: 'absolute',
                                inset: -hitPad,
                              }}
                            />
                          </div>
                        );
                      })}

                    {/* Rotation Handle Knob Below Selection */}
                    {!layer.locked && (
                      <button
                        type="button"
                        aria-label="Rotate layer"
                        onPointerDown={(e) => startLayerDrag(e, layer, 'rotate')}
                        style={{
                          position: 'absolute',
                          left: '50%',
                          top: `calc(100% + ${Math.max(26, 36 / zoom)}px)`,
                          transform: 'translate(-50%, -50%)',
                          width: Math.max(26, 32 / zoom),
                          height: Math.max(26, 32 / zoom),
                          pointerEvents: 'auto',
                          touchAction: 'none',
                        }}
                        className="rounded-full bg-[#3B82F6] text-white shadow-lg flex items-center justify-center border-2 border-white cursor-grab active:cursor-grabbing"
                      >
                        <RotateCw style={{ width: Math.max(13, 16 / zoom), height: Math.max(13, 16 / zoom) }} />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      </div>

      {/* Floating Quick Action Pill for Selected Layer (hidden in PC View so nothing covers the poster) */}
      {!hideFloatingControls && selectedLayer && !editingTextId && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="fixed lg:absolute top-[68px] lg:top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-0.5 px-1.5 py-1 rounded-full bg-[#191F2C]/95 border border-white/15 shadow-2xl backdrop-blur-md text-white max-w-[calc(100vw-116px)] overflow-x-auto"
        >
          {selectedLayer.type === 'text' && !selectedLayer.locked && (
            <button
              type="button"
              onClick={() => setEditingTextId(selectedLayer.id)}
              title="Edit text"
              className="inline-flex items-center gap-1 px-2.5 h-8 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-xs font-semibold shrink-0"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onDuplicate(selectedLayer.id)}
            title="Duplicate"
            className="inline-flex items-center gap-1 px-2.5 h-8 rounded-full hover:bg-white/10 text-xs font-medium shrink-0"
          >
            <Copy className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Duplicate</span>
          </button>
          <button
            type="button"
            onClick={() => onMoveOrder(selectedLayer.id, 'forward')}
            title="Bring forward"
            className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center shrink-0"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onMoveOrder(selectedLayer.id, 'backward')}
            title="Send backward"
            className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center shrink-0"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onUpdateLayer(selectedLayer.id, { locked: !selectedLayer.locked }, true)}
            title={selectedLayer.locked ? 'Unlock' : 'Lock'}
            className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center shrink-0"
          >
            {selectedLayer.locked ? <Lock className="w-3.5 h-3.5 text-amber-400" /> : <Unlock className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => onDelete(selectedLayer.id)}
            title="Delete"
            className="w-8 h-8 rounded-full hover:bg-red-500/20 text-red-400 flex items-center justify-center shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
