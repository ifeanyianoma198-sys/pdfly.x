interface PdfLogoProps {
  size?: 'sm' | 'md';
  showWordmark?: boolean;
}

/**
 * Classic red-and-white PDF emblem icon recognizable across every desktop & mobile PDF reader.
 */
export function PdfFileIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M5.5 2.5H14.2L19.5 7.8V20C19.5 21.105 18.605 22 17.5 22H5.5C4.395 22 3.5 21.105 3.5 20V4.5C3.5 3.395 4.395 2.5 5.5 2.5Z"
        fill="#FFFFFF"
        stroke="#DC2626"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M14 2.7V6.8C14 7.463 14.537 8 15.2 8H19.3"
        fill="#FEE2E2"
        stroke="#DC2626"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <rect x="2.2" y="11.5" width="16.2" height="7" rx="1.6" fill="#DC2626" />
      <text
        x="10.3"
        y="16.7"
        textAnchor="middle"
        fontFamily="Arial, Helvetica, sans-serif"
        fontWeight="800"
        fontSize="5.4"
        letterSpacing="0.4"
        fill="#FFFFFF"
      >
        PDF
      </text>
    </svg>
  );
}

export function PdfLogo({ size = 'md', showWordmark = true }: PdfLogoProps) {
  const boxClass = size === 'sm' ? 'w-8 h-8 rounded-lg' : 'w-9 h-9 rounded-xl';
  const svgClass = size === 'sm' ? 'w-5 h-5' : 'w-6 h-6';
  return (
    <div className="flex items-center gap-2.5 shrink-0 select-none">
      <div
        className={`${boxClass} relative bg-[#DC2626] flex items-center justify-center shadow-[0_3px_10px_-3px_rgba(220,38,38,0.65)]`}
      >
        <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
          <path
            d="M6.2 3H13.8L18.4 7.6V19.6C18.4 20.373 17.773 21 17 21H6.2C5.427 21 4.8 20.373 4.8 19.6V4.4C4.8 3.627 5.427 3 6.2 3Z"
            fill="#FFFFFF"
          />
          <path d="M13.6 3V7.6H18.4L13.6 3Z" fill="#FCA5A5" />
          <rect x="6.6" y="12.2" width="10" height="4.8" rx="1" fill="#DC2626" />
          <text
            x="11.6"
            y="16"
            textAnchor="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontWeight="800"
            fontSize="3.6"
            letterSpacing="0.2"
            fill="#FFFFFF"
          >
            PDF
          </text>
        </svg>
      </div>
      {showWordmark && (
        <div className="flex items-baseline gap-0.5 leading-none">
          <span
            className={`font-display font-bold tracking-[-0.03em] text-[#111827] dark:text-[#F9FAFB] whitespace-nowrap ${
              size === 'sm' ? 'text-[17px]' : 'text-[20px]'
            }`}
          >
            PDF
          </span>
          <span
            className={`font-display font-bold tracking-[-0.03em] text-[#DC2626] dark:text-red-400 whitespace-nowrap ${
              size === 'sm' ? 'text-[17px]' : 'text-[20px]'
            }`}
          >
            LY
          </span>
        </div>
      )}
    </div>
  );
}
