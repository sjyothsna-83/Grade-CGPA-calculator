import React from 'react';
import { ExternalLink, Globe } from 'lucide-react';
import type { IntelligenceReport } from '../types.ts';
import { formatDateTime, SeverityText } from './uiHelpers.tsx';

interface ReportsViewProps {
  reports: IntelligenceReport[];
  selectedReportId: number | null;
  onSelectReport: (reportId: number) => void;
  deepeningReportId: number | null;
  onDeepenReport: (reportId: number) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  reports,
  selectedReportId,
  onSelectReport,
  deepeningReportId,
  onDeepenReport,
}) => {
  const activeReport =
    reports.find((r) => r.report_id === selectedReportId) ?? reports[0] ?? null;

  if (reports.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-sm text-slate-500">
        No intelligence reports generated yet. Analyze pending news articles to generate structured reports.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Report Directory */}
      <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span className="font-semibold text-slate-800">Generated Briefings</span>
          <span className="font-mono tabular-nums">{reports.length}</span>
        </div>

        <div className="divide-y divide-slate-200 max-h-[760px] overflow-y-auto">
          {reports.map((rep) => {
            const isActive = activeReport?.report_id === rep.report_id;
            return (
              <button
                key={rep.report_id}
                type="button"
                onClick={() => onSelectReport(rep.report_id)}
                className={`w-full text-left p-4 transition-colors cursor-pointer ${
                  isActive ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="truncate">{rep.event_type || 'Intelligence'}</span>
                  {rep.severity && <SeverityText severity={rep.severity} />}
                </div>
                <div className="mt-1.5 text-sm font-semibold text-slate-900 leading-snug">
                  {rep.event_title}
                </div>
                <div className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
                  Updated {formatDateTime(rep.updated_at)}
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Column: 10-Section Intelligence Report */}
      <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-6">
        {activeReport && (
          <>
            {/* 1. Event Title & 10. Last Updated Timestamp */}
            <header className="pb-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>{activeReport.event_type}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeReport.location}</span>
                  <span aria-hidden="true">·</span>
                  {activeReport.severity && <SeverityText severity={activeReport.severity} />}
                </div>
                <h2 className="text-xl font-semibold text-slate-900 leading-snug text-balance">
                  {activeReport.event_title}
                </h2>
                <div className="text-xs text-slate-500 tabular-nums">
                  Last updated: {formatDateTime(activeReport.updated_at)} · Generated:{' '}
                  {formatDateTime(activeReport.generated_at)}
                </div>
              </div>

              <button
                type="button"
                disabled={deepeningReportId === activeReport.report_id}
                onClick={() => onDeepenReport(activeReport.report_id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5" />
                {deepeningReportId === activeReport.report_id
                  ? 'Investigating Web Sources...'
                  : 'Deepen Impact (Web Grounding)'}
              </button>
            </header>

            {/* 2. Executive Summary */}
            <section className="space-y-1.5">
              <h3 className="text-xs font-semibold text-slate-500 tracking-wide">
                01. Executive Summary
              </h3>
              <p className="text-sm text-slate-800 leading-relaxed">
                {activeReport.executive_summary}
              </p>
            </section>

            {/* 3. What Happened & 4. When and Where */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-5 border-t border-slate-200">
              <div className="space-y-1.5">
                <h3 className="text-xs font-semibold text-slate-500 tracking-wide">
                  02. What Happened
                </h3>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {activeReport.what_happened}
                </p>
              </div>
              <div className="space-y-1.5">
                <h3 className="text-xs font-semibold text-slate-500 tracking-wide">
                  03. When and Where
                </h3>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {activeReport.when_and_where}
                </p>
              </div>
            </section>

            {/* 5. Companies and Industries Involved */}
            <section className="pt-5 border-t border-slate-200 space-y-2">
              <h3 className="text-xs font-semibold text-slate-500 tracking-wide">
                04. Companies and Industries Involved
              </h3>
              <p className="text-sm text-slate-700 leading-relaxed">
                {activeReport.companies_and_industries}
              </p>
              {activeReport.entities && (
                <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-slate-600">
                  <div>
                    <span className="font-semibold text-slate-800">Explicitly Mentioned: </span>
                    {activeReport.entities.companies_mentioned.join(', ') || 'None'}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800">Inferred Exposure: </span>
                    {activeReport.entities.companies_inferred.join(', ') || 'None'}
                  </div>
                </div>
              )}
            </section>

            {/* 6. Confirmed Developments */}
            <section className="pt-5 border-t border-slate-200 space-y-2">
              <h3 className="text-xs font-semibold text-slate-500 tracking-wide">
                05. Confirmed Developments
              </h3>
              <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700">
                {activeReport.confirmed_developments.map((item, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {item}
                  </li>
                ))}
              </ul>
            </section>

            {/* 7. Potential Consequences (Confirmed vs Potential vs Speculative) */}
            <section className="pt-5 border-t border-slate-200 space-y-4">
              <h3 className="text-xs font-semibold text-slate-500 tracking-wide">
                06. Impact Analysis & Potential Consequences
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-2">
                  <div className="text-xs font-semibold text-slate-900">Confirmed Impact</div>
                  <ul className="list-disc pl-4 space-y-1.5 text-xs text-slate-700 leading-relaxed">
                    {activeReport.impact_analysis.confirmed_impact.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-2">
                  <div className="text-xs font-semibold text-amber-800">Potential Impact</div>
                  <ul className="list-disc pl-4 space-y-1.5 text-xs text-slate-700 leading-relaxed">
                    {activeReport.impact_analysis.potential_impact.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-2">
                  <div className="text-xs font-semibold text-slate-700">Speculative Possibilities</div>
                  <ul className="list-disc pl-4 space-y-1.5 text-xs text-slate-600 leading-relaxed">
                    {activeReport.impact_analysis.speculative_possibilities.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {activeReport.impact_analysis.aggravating_factors.length > 0 && (
                <div className="text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">Aggravating Risk Factors: </span>
                  {activeReport.impact_analysis.aggravating_factors.join(' · ')}
                </div>
              )}
            </section>

            {/* 8. Supporting News Sources (Clickable Links) */}
            <section className="pt-5 border-t border-slate-200 space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-500 tracking-wide">
                07. Supporting News Sources
              </h3>
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                {activeReport.supporting_sources.map((src, idx) => (
                  <div
                    key={`${src.url}-${idx}`}
                    className="px-4 py-3 flex items-center justify-between gap-4 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate">{src.title}</div>
                      <div className="text-slate-500 mt-0.5 tabular-nums">
                        {src.source}
                        {src.published_date ? ` · ${formatDateTime(src.published_date)}` : ''}
                      </div>
                    </div>
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
                    >
                      Verify Source <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                ))}
              </div>
            </section>

            {/* 9. Confidence and Uncertainty */}
            <section className="pt-5 border-t border-slate-200 space-y-1.5">
              <h3 className="text-xs font-semibold text-slate-500 tracking-wide">
                08. Confidence and Uncertainty
              </h3>
              <p className="text-sm text-slate-700 leading-relaxed">
                {activeReport.confidence_and_uncertainty}
              </p>
            </section>
          </>
        )}
      </div>
    </div>
  );
};
