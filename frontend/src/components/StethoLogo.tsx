import React from "react";

interface StethoLogoProps {
  height?: number;
  className?: string;
}

/**
 * Custom code-designed Stetho wordmark:
 * The two 't' stems in "stetho" form the twin stethoscope ear-tubes,
 * curving underneath the 'e' into a Y-junction and looping under the 'h'
 * directly into the 'o' chestpiece receiver diaphragm.
 */
export const StethoWordmark: React.FC<StethoLogoProps> = ({ height = 30, className = "" }) => {
  const width = Math.round(height * 3.85);
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 212 56"
      width={width}
      height={height}
      className={className}
      role="img"
      aria-label="stetho"
    >
      {/* 's' */}
      <path
        d="M27.5 19.5 C26.2 16.5 22.8 15 18.8 15 C14.5 15 11.4 17 11.4 20.1 C11.4 23 13.8 24.3 18.2 25.1 L21.8 25.8 C27 26.8 29.8 29.2 29.8 33.2 C29.8 38.2 25.2 41.2 19 41.2 C13.5 41.2 9.6 38.8 8.4 35.1"
        fill="none"
        stroke="#0F172A"
        strokeWidth="4.6"
        strokeLinecap="round"
      />

      {/* First 't' — left stethoscope ear-tube (with acoustic earpiece tip) */}
      <circle cx="48" cy="7.5" r="3.4" fill="#0284C7" />
      <path
        d="M39.5 16.8 H56.5"
        stroke="#0284C7"
        strokeWidth="4.4"
        strokeLinecap="round"
      />

      {/* 'e' */}
      <path
        d="M65.5 28.5 H88.5 C88.5 20.8 83.6 15.2 76.8 15.2 C69.8 15.2 64.8 20.6 64.8 28.2 C64.8 36 70 41.2 77.6 41.2 C82.5 41.2 86.2 39.2 88.1 36.2"
        fill="none"
        stroke="#0F172A"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Second 't' — right stethoscope ear-tube (with acoustic earpiece tip) */}
      <circle cx="105" cy="7.5" r="3.4" fill="#0284C7" />
      <path
        d="M96.5 16.8 H113.5"
        stroke="#0284C7"
        strokeWidth="4.4"
        strokeLinecap="round"
      />

      {/* Twin 't' tubes curving under 'e' to join at Y-junction, then looping under 'h' into 'o' */}
      <path
        d="M48 10.5 V35.5 C48 45.5 76.5 45.5 76.5 49.5 M105 10.5 V35.5 C105 45.5 76.5 45.5 76.5 49.5"
        fill="none"
        stroke="#0284C7"
        strokeWidth="4.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M76.5 49.5 C76.5 54 180 54 180 41.5"
        fill="none"
        stroke="#0284C7"
        strokeWidth="4.4"
        strokeLinecap="round"
      />

      {/* 'h' */}
      <path
        d="M126 8.5 V40.5 M126 24.5 C127.8 18.2 132.8 15.2 138.6 15.2 C145.2 15.2 149 19.6 149 26.8 V40.5"
        fill="none"
        stroke="#0F172A"
        strokeWidth="4.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* 'o' — Stethoscope circular chestpiece / acoustic receiver diaphragm */}
      <circle
        cx="180"
        cy="28"
        r="13.2"
        fill="#FFFFFF"
        stroke="#0284C7"
        strokeWidth="4.8"
      />
      <circle cx="180" cy="28" r="4.6" fill="#0284C7" />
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
