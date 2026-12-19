import React, { useMemo, useState } from 'react';
import { ExternalLink, Search } from 'lucide-react';
import type { EventRecord, SeverityLevel } from '../types.ts';
import { formatDateTime, SeverityText } from './uiHelpers.tsx';

interface EventExplorerViewProps {
  events: EventRecord[];
  onSelectReport: (reportId: number) => void;
}

export const EventExplorerView: React.FC<EventExplorerViewProps> = ({
  events,
  onSelectReport,
}) => {
  const [query, setQuery] = useState('');
  const [eventType, setEventType] = useState('All');
  const [severity, setSeverity] = useState<'All' | SeverityLevel>('All');

  const eventTypes = useMemo(() => {
    const set = new Set<string>(['All']);
    events.forEach((e) => set.add(e.event_type));
    return Array.from(set);
  }, [events]);

  const filtered = useMemo(() => {
    return events.filter((e) => {
      if (eventType !== 'All' && e.event_type !== eventType) return false;
      if (severity !== 'All' && e.severity !== severity) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const blob = `${e.title} ${e.description} ${e.location} ${e.cause} ${JSON.stringify(e.entities)}`.toLowerCase();
        if (!blob.includes(q)) return false;
      }
      return true;
    });
  }, [events, eventType, severity, query]);

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by event, location, company, or commodity..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter by event type"
            value={eventType}
            onChange={(e) => setEventType(e.target.value)}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            {eventTypes.map((t) => (
              <option key={t} value={t}>
                {t === 'All' ? 'All Event Types' : t}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            {(['All', 'Critical', 'High', 'Medium', 'Low'] as const).map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverity(sev)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  severity === sev
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {sev}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-sm text-slate-500">
          No detected events match your filter criteria.
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          {filtered.map((evt) => (
            <article key={evt.event_id} className="p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-800">{evt.event_type}</span>
                  <span aria-hidden="true">·</span>
                  <span>{evt.location}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{formatDateTime(evt.created_at)}</span>
                </div>
                <div className="flex items-center gap-4">
                  <SeverityText severity={evt.severity} />
                  <span className="font-mono text-slate-400 tabular-nums">
                    {evt.processing_time_ms} ms
                  </span>
                </div>
              </div>

              <div>
                <h3 className="text-base font-semibold text-slate-900">{evt.title}</h3>
                <p className="mt-1.5 text-sm text-slate-700 leading-relaxed">{evt.description}</p>
                <p className="mt-2 text-xs text-slate-600">
                  <span className="font-semibold text-slate-700">Root Cause:</span> {evt.cause}
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  <span className="font-semibold text-slate-700">Severity Evidence:</span>{' '}
                  {evt.severity_evidence}
                </p>
              </div>

              {/* Entity Extraction Breakdown: Explicit vs Inferred */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-3 border-t border-slate-200 text-xs">
                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-800">Explicitly Extracted Entities</div>
                  <div className="text-slate-600">
                    <span className="font-medium text-slate-700">Companies:</span>{' '}
                    {evt.entities.companies_mentioned.join(', ') || 'None explicitly named'}
                  </div>
                  <div className="text-slate-600">
                    <span className="font-medium text-slate-700">Countries / Regions:</span>{' '}
                    {evt.entities.countries_involved.join(', ') || 'Unspecified'}
                  </div>
                  <div className="text-slate-600">
                    <span className="font-medium text-slate-700">Industries & Commodities:</span>{' '}
                    {[...evt.entities.industries, ...evt.entities.commodities].join(', ') || 'General'}
                  </div>
                  {evt.entities.explicit_notes && (
                    <div className="text-slate-500">{evt.entities.explicit_notes}</div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-800">Inferred Exposure & Downstream Scope</div>
                  <div className="text-slate-600">
                    <span className="font-medium text-slate-700">Inferred Exposed Entities:</span>{' '}
                    {evt.entities.companies_inferred.join(', ') || 'None inferred'}
                  </div>
                  {evt.entities.inferred_notes && (
                    <div className="text-slate-500 leading-relaxed">{evt.entities.inferred_notes}</div>
                  )}
                </div>
              </div>

              {/* Related Article & Report Action */}
              <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="text-slate-500 truncate max-w-2xl">
                  Source Article:{' '}
                  {evt.article_url ? (
                    <a
                      href={evt.article_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-slate-700 hover:text-slate-900 underline underline-offset-2 inline-flex items-center gap-1"
                    >
                      {evt.article_title} ({evt.article_source}) <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : (
                    <span>{evt.article_title}</span>
                  )}
                </div>

                {evt.report_id && (
                  <button
                    type="button"
                    onClick={() => onSelectReport(evt.report_id!)}
                    className="px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Open Intelligence Report
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
