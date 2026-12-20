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
  const width = Math.round(height * (146 / 55));
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 146 55"
      width={width}
      height={height}
      className={className}
      role="img"
      aria-label="Stetho"
    >
      {/* Clean under-baseline stethoscope Y-tube connecting the two 't' stems to the 'o' receiver */}
      <path
        d="M38 36 C38 45 58 44 58 48.5 M79 36 C79 45 58 44 58 48.5"
        fill="none"
        stroke="#0EA5E9"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M58 48.5 C58 53 128 53 128 40"
        fill="none"
        stroke="#0EA5E9"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="58" cy="48.5" r="2.6" fill="#0284C7" />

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

      {/* First 't' — left stethoscope ear-tube */}
      <circle cx="38" cy="9" r="3" fill="#0284C7" />
      <path
        d="M31 19 H45 M38 11.5 V34.5 C38 37.2 40 38.2 43 37.8"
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

      {/* Second 't' — right stethoscope ear-tube */}
      <circle cx="79" cy="9" r="3" fill="#0284C7" />
      <path
        d="M72 19 H86 M79 11.5 V34.5 C79 37.2 81 38.2 84 37.8"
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

      {/* 'o' — Stethoscope circular chestpiece / acoustic receiver */}
      <circle
        cx="128"
        cy="28.5"
        r="9.8"
        fill="#FFFFFF"
        stroke="#0284C7"
        strokeWidth="4.6"
      />
      <circle cx="128" cy="28.5" r="3.4" fill="#0284C7" />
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
    <circle cx="144" cy="116" r="22" fill="#FFFFFF" />
    <circle cx="268" cy="116" r="22" fill="#FFFFFF" />
    <path
      d="M114 170 H174 M238 170 H298"
      stroke="#FFFFFF"
      strokeWidth="24"
      strokeLinecap="round"
    />
    <path
      d="M144 128 V238 C144 294 206 294 206 330 M268 128 V238 C268 294 206 294 206 330"
      fill="none"
      stroke="#FFFFFF"
      strokeWidth="28"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M206 330 C206 404 352 404 352 332 V312"
      fill="none"
      stroke="#FFFFFF"
      strokeWidth="28"
      strokeLinecap="round"
    />
    <circle cx="352" cy="252" r="58" fill="#0284C7" stroke="#FFFFFF" strokeWidth="28" />
    <circle cx="352" cy="252" r="18" fill="#FFFFFF" />
  </svg>
);
