import React from 'react';

interface Props {
  size?: number;
}

export const BrandLogo: React.FC<Props> = ({ size = 26 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="shrink-0"
  >
    <circle cx="32" cy="32" r="28" fill="#0B1626" stroke="#1E7CF5" strokeWidth="4.5" />
    <circle cx="32" cy="32" r="9.5" fill="#1E7CF5" />
    <path d="M32 6 L40 24" stroke="#60A5FA" strokeWidth="3.5" strokeLinecap="round" />
    <path d="M55 19 L38 29" stroke="#3B82F6" strokeWidth="3.5" strokeLinecap="round" />
    <path d="M55 45 L39 36" stroke="#1E7CF5" strokeWidth="3.5" strokeLinecap="round" />
    <path d="M32 58 L24 40" stroke="#60A5FA" strokeWidth="3.5" strokeLinecap="round" />
    <path d="M9 45 L26 35" stroke="#3B82F6" strokeWidth="3.5" strokeLinecap="round" />
    <path d="M9 19 L25 28" stroke="#1E7CF5" strokeWidth="3.5" strokeLinecap="round" />
  </svg>
);
