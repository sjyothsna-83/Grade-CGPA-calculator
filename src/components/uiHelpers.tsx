import React from 'react';
import type { SeverityLevel } from '../types.ts';

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

const SEVERITY_TEXT_CLASSES: Record<SeverityLevel, string> = {
  Critical: 'text-red-700 font-semibold',
  High: 'text-amber-700 font-semibold',
  Medium: 'text-blue-700 font-medium',
  Low: 'text-slate-600 font-medium',
};

export const SeverityText: React.FC<{ severity: SeverityLevel }> = ({ severity }) => {
  return (
    <span className={`text-xs whitespace-nowrap ${SEVERITY_TEXT_CLASSES[severity] ?? 'text-slate-700'}`}>
      Severity: {severity}
    </span>
  );
};
