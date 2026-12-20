import React from "react";

interface StethoLogoProps {
  height?: number;
  className?: string;
}

/**
 * Custom code-designed "Stetho" wordmark:
 * - Crisp, immediately readable "Stetho" lettering on a unified baseline (y=38).
 * - The two blue 't's form the twin stethoscope ear-tubes (with acoustic tips)
 *   that join via a clean under-baseline Y-tube and loop directly into the 'o'
 *   circular stethoscope chestpiece receiver.
 */
export const StethoWordmark: React.FC<StethoLogoProps> = ({ height = 34, className = "" }) => {
  const width = Math.round(height * (146 / 59));
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 146 59"
      width={width}
      height={height}
      className={className}
      role="img"
      aria-label="Stetho"
    >
      {/* The ear tubes meet below the e, then drape beneath the h. */}
      <g fill="none" stroke="#0284C7" strokeLinecap="round">
        <path d="M38 33 C38 46 55 40 58 47 M79 33 C79 46 61 40 58 47" strokeWidth="3" />
        <path d="M58 47 C62 57 77 39 87 45 C92 48 91 56 103 56 C116 56 128 51 128 39" strokeWidth="3.6" />
        <path d="M43 6 L46 8 M74 6 L71 8" strokeWidth="6" />
      </g>
      <circle cx="58" cy="47" r="2.7" fill="#0284C7" />

      {/* 'S' */}
      <text
        x="4"
        y="38"
        fill="#0F172A"
        fontFamily="Inter, system-ui, -apple-system, sans-serif"
        fontWeight="800"
        fontSize="35"
        letterSpacing="-0.03em"
      >
        S
      </text>

      <path
        d="M31 19 H45 M44 7 Q38 4 38 12 V34.5 C38 37.2 40 38.2 43 37.8"
        fill="none"
        stroke="#0284C7"
        strokeWidth="4.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* 'e' */}
      <text
        x="48"
        y="38"
        fill="#0F172A"
        fontFamily="Inter, system-ui, -apple-system, sans-serif"
        fontWeight="800"
        fontSize="35"
        letterSpacing="-0.03em"
      >
        e
      </text>

      <path
        d="M72 19 H86 M73 7 Q79 4 79 12 V34.5 C79 37.2 81 38.2 84 37.8"
        fill="none"
        stroke="#0284C7"
        strokeWidth="4.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* 'h' */}
      <text
        x="89.5"
        y="38"
        fill="#0F172A"
        fontFamily="Inter, system-ui, -apple-system, sans-serif"
        fontWeight="800"
        fontSize="35"
        letterSpacing="-0.03em"
      >
        h
      </text>

      {/* Chestpiece bezel, silver diaphragm and central pickup */}
      <circle cx="128" cy="28" r="9.6" fill="white" stroke="#0284C7" strokeWidth="4.4" />
      <circle cx="128" cy="28" r="5.2" fill="#E0F2FE" stroke="#94A3B8" strokeWidth="1.5" />
      <circle cx="128" cy="28" r="2.5" fill="#0284C7" />
    </svg>
  );
};

export const StethoMark: React.FC<{ size?: number; className?: string }> = ({
  size = 36,
  className = "",
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 512 512"
    width={size}
    height={size}
    className={className}
    role="img"
    aria-label="Stetho icon"
  >
    <rect width="512" height="512" rx="112" fill="#0284C7" />
    <g fill="none" stroke="white" strokeLinecap="round">
      <path d="M140 96 Q98 73 98 127 V211 C98 275 174 264 174 316 M208 96 Q250 73 250 127 V211 C250 275 174 264 174 316" strokeWidth="28" />
      <path d="M132 92 L147 101 M216 92 L201 101" strokeWidth="42" />
      <path d="M65 163 H131 M217 163 H283" strokeWidth="24" />
      <path d="M174 316 C174 389 206 431 276 431 C343 431 384 393 384 322 V296" strokeWidth="32" />
      <circle cx="384" cy="232" r="63" strokeWidth="26" />
      <circle cx="384" cy="232" r="35" stroke="#BAE6FD" strokeWidth="10" />
    </g>
    <circle cx="384" cy="232" r="16" fill="white" />
  </svg>
);
