import React from "react";

interface SwanLogoProps {
  className?: string;
  size?: number;
}

/**
 * Original minimal thin-line swan icon for Cygnet.
 */
export function SwanLogo({ className = "", size = 28 }: SwanLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Cygnet swan logo"
    >
      {/* Graceful neck, head, and beak */}
      <path
        d="M11 22.5C9.5 19.5 11.2 15.8 11.8 12.8C12.3 10.2 11.5 7.5 9.6 6.8C8.1 6.2 6.8 7.2 6.8 8.4C6.8 9.2 7.4 9.7 8.1 9.6"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Delicate beak */}
      <path
        d="M6.8 8.3L5.2 9.1L6.9 9.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Swan body and folded wing */}
      <path
        d="M10.8 22.5C13.5 23.6 20.5 23.6 24.4 20.8C26.2 19.5 27.1 17.5 26.8 16C24.8 16.9 22.6 16.8 20.2 15.6C17.4 14.2 14.2 14.6 12.3 17.2"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Inner wing line */}
      <path
        d="M15.4 19.2C17.8 19.9 20.6 19.6 23 18.2"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      {/* Gentle water ripple */}
      <path
        d="M6.5 25.5C10.5 26.4 21.5 26.4 25.5 25.5"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        opacity="0.55"
      />
    </svg>
  );
}
