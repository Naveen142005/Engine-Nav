import React from 'react';
import { CLASSIFICATION_META, type MoveClassification } from '../types/chess';

interface BadgeProps {
  classification: MoveClassification;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  xs: { box: 16, font: 9, stroke: 2.2 },
  sm: { box: 20, font: 11, stroke: 2.4 },
  md: { box: 26, font: 13, stroke: 2.6 },
  lg: { box: 30, font: 15, stroke: 2.8 },
};

export const ClassificationBadge: React.FC<BadgeProps> = ({
  classification,
  size = 'sm',
  className = '',
}) => {
  const meta = CLASSIFICATION_META[classification];
  const dims = SIZE_MAP[size];

  const renderGlyph = () => {
    switch (classification) {
      case 'best':
        return (
          <path
            d="M12 5.2l2.12 4.3 4.74.69-3.43 3.34.81 4.72L12 16.02l-4.24 2.23.81-4.72-3.43-3.34 4.74-.69L12 5.2z"
            fill="#ffffff"
          />
        );
      case 'excellent':
        return (
          <path
            d="M7.5 12.2l3.1 3.1 6.2-6.4"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      case 'good':
        return (
          <path
            d="M7.5 12.2l3.1 3.1 6.2-6.4"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      case 'book':
        return (
          <g fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinejoin="round">
            <path d="M12 7.5c-1.8-1.2-3.8-1.2-5.5-.4v9.2c1.7-.8 3.7-.8 5.5.4" />
            <path d="M12 7.5c1.8-1.2 3.8-1.2 5.5-.4v9.2c-1.7-.8-3.7-.8-5.5.4" />
            <line x1="12" y1="7.5" x2="12" y2="16.7" />
          </g>
        );
      case 'miss':
        return (
          <path
            d="M8.5 8.5l7 7M15.5 8.5l-7 7"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        );
      case 'forced':
        return (
          <path
            d="M7 12h9.5M13 8.2L16.8 12 13 15.8"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      case 'brilliant':
        return (
          <text
            x="12"
            y="16.4"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="12.5"
            fontWeight="900"
            fontFamily="Inter, sans-serif"
            letterSpacing="-0.5"
          >
            !!
          </text>
        );
      case 'great':
        return (
          <text
            x="12"
            y="16.6"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="14.5"
            fontWeight="900"
            fontFamily="Inter, sans-serif"
          >
            !
          </text>
        );
      case 'inaccuracy':
        return (
          <text
            x="12"
            y="16.2"
            textAnchor="middle"
            fill="#262421"
            fontSize="11.5"
            fontWeight="900"
            fontFamily="Inter, sans-serif"
            letterSpacing="-0.4"
          >
            ?!
          </text>
        );
      case 'mistake':
        return (
          <text
            x="12"
            y="16.8"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="14"
            fontWeight="900"
            fontFamily="Inter, sans-serif"
          >
            ?
          </text>
        );
      case 'blunder':
        return (
          <text
            x="12"
            y="16.2"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="11.2"
            fontWeight="900"
            fontFamily="Inter, sans-serif"
            letterSpacing="-0.6"
          >
            ??
          </text>
        );
    }
  };

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full select-none ${className}`}
      style={{
        width: dims.box,
        height: dims.box,
        boxShadow:
          size === 'md' || size === 'lg'
            ? '0 1.5px 3px rgba(0,0,0,0.45), 0 0 0 1.5px rgba(255,255,255,0.22)'
            : '0 1px 1.5px rgba(0,0,0,0.28)',
      }}
      title={meta.label}
      aria-label={meta.label}
    >
      <svg viewBox="0 0 24 24" width={dims.box} height={dims.box}>
        <circle cx="12" cy="12" r="12" fill={meta.bgColor} />
        {renderGlyph()}
      </svg>
    </span>
  );
};
