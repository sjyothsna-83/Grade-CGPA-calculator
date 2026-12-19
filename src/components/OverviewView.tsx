import React from 'react';
import { ArrowRight, ExternalLink } from 'lucide-react';
import type { AlertRecord, DashboardMetrics, EventRecord } from '../types.ts';
import { formatDateTime, SeverityText } from './uiHelpers.tsx';

interface OverviewViewProps {
  metrics: DashboardMetrics;
  recentEvents: EventRecord[];
  activeAlerts: AlertRecord[];
  onNavigate: (tab: 'overview' | 'news' | 'events' | 'reports' | 'alerts' | 'pipeline') => void;
  onSelectReport: (reportId: number) => void;
  onAnalyzePending: () => void;
  analyzingBatch: boolean;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  metrics,
  recentEvents,
  activeAlerts,
  onNavigate,
  onSelectReport,
  onAnalyzePending,
  analyzingBatch,
}) => {
  const maxCategoryCount = Math.max(
    1,
    ...metrics.events_by_category.map((c) => c.count)
  );

  return (
    <div className="space-y-8">
      {/* Top 4-column KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 bg-white rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Articles Collected</div>
          <div className="mt-2 text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {metrics.total_articles}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {metrics.analyzed_articles} analyzed · {metrics.pending_articles} pending
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Events Detected</div>
          <div className="mt-2 text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {metrics.total_events}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Avg {metrics.avg_processing_ms > 0 ? `${metrics.avg_processing_ms} ms` : '—'} per article
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Intelligence Reports</div>
          <div className="mt-2 text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {metrics.total_reports}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {metrics.unacknowledged_alerts} active alerts
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Duplicates Filtered</div>
          <div className="mt-2 text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {metrics.total_duplicates_skipped}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {metrics.failed_articles} failed attempts
          </div>
        </div>
      </section>

      {/* Pending queue banner if unanalyzed articles exist */}
      {metrics.pending_articles > 0 && (
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4 bg-white border border-slate-200 rounded-lg">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              {metrics.pending_articles} collected article{metrics.pending_articles === 1 ? '' : 's'} awaiting AI analysis
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Run event detection, explicit vs. inferred entity extraction, and structured impact reporting on pending records.
            </p>
          </div>
          <button
            type="button"
            onClick={onAnalyzePending}
            disabled={analyzingBatch}
            className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {analyzingBatch ? 'Analyzing Pending Articles...' : 'Analyze Pending Articles'}
          </button>
        </section>
      )}

      {/* Pipeline Architecture Summary */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-900">Intelligence Pipeline Flow</h2>
          <button
            type="button"
            onClick={() => onNavigate('pipeline')}
            className="text-xs font-medium text-blue-700 hover:text-blue-800 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            Manage Feeds & Benchmark <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          {[
            { step: '01. News Collector', detail: 'Public RSS feeds & dispatches', value: `${metrics.total_articles + metrics.total_duplicates_skipped} raw items` },
            { step: '02. Cleaning & Dedup', detail: 'HTML strip, ISO dates, hash check', value: `${metrics.total_duplicates_skipped} duplicates removed` },
            { step: '03. SQLite Storage', detail: 'Articles, Events, Reports tables', value: `${metrics.total_articles} clean records` },
            { step: '04. AI Event & Entity', detail: 'Structured JSON classification', value: `${metrics.total_events} events extracted` },
            { step: '05. Impact & Reports', detail: 'Confirmed vs. speculative brief', value: `${metrics.total_reports} reports published` },
          ].map((stage, idx) => (
            <div
              key={stage.step}
              className="p-3.5 bg-slate-50 border border-slate-200 rounded-md flex flex-col justify-between"
            >
              <div>
                <div className="text-xs font-semibold text-slate-900">{stage.step}</div>
                <div className="text-xs text-slate-500 mt-1">{stage.detail}</div>
              </div>
              <div className="mt-3 pt-2.5 border-t border-slate-200 text-xs font-mono font-medium text-slate-800 tabular-nums">
                {idx === 0 ? stage.value : stage.value}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Main Split: Recent Events + Category Breakdown & Active Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Significant Events</h2>
            <button
              type="button"
              onClick={() => onNavigate('events')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap cursor-pointer"
            >
              Explore All Events
            </button>
          </div>
          {recentEvents.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No events detected yet. Collect news feeds and run AI analysis to populate events.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {recentEvents.map((evt) => (
                <div key={evt.event_id} className="p-5 hover:bg-slate-50/70 transition-colors">
                  <div className="flex items-center justify-between gap-3 text-xs text-slate-500">
                    <div className="flex items-center gap-2 min-w-0 truncate">
                      <span className="font-medium text-slate-700">{evt.event_type}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{evt.location}</span>
                    </div>
                    <SeverityText severity={evt.severity} />
                  </div>

                  <h3 className="mt-1.5 text-sm font-semibold text-slate-900 leading-snug">
                    {evt.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                    {evt.description}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                    <div className="truncate">
                      Entities:{' '}
                      <span className="text-slate-700">
                        {[
                          ...evt.entities.companies_mentioned,
                          ...evt.entities.countries_involved,
                        ]
                          .slice(0, 4)
                          .join(', ') || 'None specified'}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      {evt.article_url && (
                        <a
                          href={evt.article_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 whitespace-nowrap"
                        >
                          Source <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {evt.report_id && (
                        <button
                          type="button"
                          onClick={() => onSelectReport(evt.report_id!)}
                          className="font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap cursor-pointer"
                        >
                          Open Report
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="lg:col-span-5 space-y-6">
          {/* Events by Category Bar Chart */}
          <section className="bg-white border border-slate-200 rounded-lg p-5">
            <h2 className="text-sm font-semibold text-slate-900">Events by Category</h2>
            <p className="text-xs text-slate-500 mt-0.5">Distribution across detected event types</p>
            {metrics.events_by_category.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">No categorized events yet.</p>
            ) : (
              <div className="mt-4 space-y-3">
                {metrics.events_by_category.map((item) => {
                  const pct = Math.round((item.count / maxCategoryCount) * 100);
                  return (
                    <div key={item.category}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-slate-700 font-medium">{item.category}</span>
                        <span className="font-mono text-slate-600 tabular-nums">{item.count}</span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-sm overflow-hidden">
                        <div
                          className="h-full bg-slate-800 rounded-sm transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Priority Alerts Summary */}
          <section className="bg-white border border-slate-200 rounded-lg">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Active Alerts</h2>
              <button
                type="button"
                onClick={() => onNavigate('alerts')}
                className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap cursor-pointer"
              >
                View Alerts
              </button>
            </div>
            {activeAlerts.length === 0 ? (
              <div className="p-5 text-xs text-slate-500">All alerts acknowledged.</div>
            ) : (
              <div className="divide-y divide-slate-200">
                {activeAlerts.map((al) => (
                  <div key={al.alert_id} className="p-4">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span>{al.alert_type}</span>
                      <SeverityText severity={al.severity} />
                    </div>
                    <div className="mt-1 text-xs font-semibold text-slate-900">{al.title}</div>
                    <div className="mt-1 text-xs text-slate-600 line-clamp-2">{al.summary}</div>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                      <span>{formatDateTime(al.created_at)}</span>
                      {al.report_id && (
                        <button
                          type="button"
                          onClick={() => onSelectReport(al.report_id!)}
                          className="text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                        >
                          Inspect Brief
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
