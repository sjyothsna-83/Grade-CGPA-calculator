import React, { useState } from 'react';
import { Download, Play, Plus } from 'lucide-react';
import type {
  DashboardMetrics,
  EvaluationSummary,
  PipelineRun,
  RssSource,
} from '../types.ts';
import { formatDateTime } from './uiHelpers.tsx';

interface PipelineEvaluationViewProps {
  metrics: DashboardMetrics;
  sources: RssSource[];
  runs: PipelineRun[];
  evaluation: EvaluationSummary | null;
  runningEval: boolean;
  onRunEvaluation: () => void;
  onToggleSource: (sourceId: number, enabled: boolean) => void;
  onAddSource: (payload: { name: string; url: string; category: string }) => Promise<void>;
  onCollectFeeds: (autoAnalyzeLimit: number) => Promise<void>;
  collecting: boolean;
}

export const PipelineEvaluationView: React.FC<PipelineEvaluationViewProps> = ({
  metrics,
  sources,
  runs,
  evaluation,
  runningEval,
  onRunEvaluation,
  onToggleSource,
  onAddSource,
  onCollectFeeds,
  collecting,
}) => {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState('Business & Supply Chain');
  const [adding, setAdding] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !url.trim()) return;
    setAdding(true);
    try {
      await onAddSource({ name: name.trim(), url: url.trim(), category });
      setName('');
      setUrl('');
    } finally {
      setAdding(false);
    }
  };

  const duplicateRate =
    metrics.total_articles + metrics.total_duplicates_skipped > 0
      ? Math.round(
          (metrics.total_duplicates_skipped /
            (metrics.total_articles + metrics.total_duplicates_skipped)) *
            100
        )
      : 0;

  return (
    <div className="space-y-8">
      {/* Section 7: Measured System Metrics & Evaluation Benchmark */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              System Evaluation & Quality Metrics
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Live SQLite operational telemetry paired with a manually annotated 4-case ground-truth evaluation benchmark.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <a
              href="/api/export/project-zip"
              download="real-time-ai-intelligence-engine.zip"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Download Project ZIP
            </a>
            <button
              type="button"
              disabled={runningEval}
              onClick={onRunEvaluation}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {runningEval ? 'Running Benchmark...' : 'Run Evaluation Benchmark'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-md divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <div className="p-4">
            <div className="text-xs text-slate-500">Articles Successfully Collected</div>
            <div className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
              {metrics.total_articles}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500">Duplicate Rate Filtered</div>
            <div className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
              {duplicateRate}%
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500">Avg Processing Time</div>
            <div className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
              {metrics.avg_processing_ms > 0 ? `${metrics.avg_processing_ms} ms` : '—'}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500">Failed Processing Attempts</div>
            <div className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
              {metrics.failed_articles}
            </div>
          </div>
        </div>

        {evaluation && (
          <div className="space-y-4 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
              <span className="font-semibold text-slate-900">
                Benchmark Results ({evaluation.total_cases} Manually Checked Cases)
              </span>
              <span className="tabular-nums">Ran {formatDateTime(evaluation.ran_at)}</span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
                <div className="text-slate-500">Event Classification Accuracy</div>
                <div className="mt-1 text-xl font-semibold text-slate-900 tabular-nums">
                  {evaluation.event_classification_accuracy}%
                </div>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
                <div className="text-slate-500">Entity Extraction Recall</div>
                <div className="mt-1 text-xl font-semibold text-slate-900 tabular-nums">
                  {evaluation.entity_extraction_accuracy}%
                </div>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
                <div className="text-slate-500">Source Evidence Support</div>
                <div className="mt-1 text-xl font-semibold text-slate-900 tabular-nums">
                  {evaluation.source_support_rate}%
                </div>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
                <div className="text-slate-500">Benchmark Avg Latency</div>
                <div className="mt-1 text-xl font-semibold text-slate-900 tabular-nums">
                  {evaluation.avg_latency_ms} ms
                </div>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-md">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 font-medium">Case</th>
                    <th className="py-2.5 px-3 font-medium">Expected Event</th>
                    <th className="py-2.5 px-3 font-medium">AI Predicted</th>
                    <th className="py-2.5 px-3 font-medium">Entity Recall</th>
                    <th className="py-2.5 px-3 font-medium text-right">Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {evaluation.results.map((r) => (
                    <tr key={r.test_id}>
                      <td className="py-2.5 px-3">
                        <div className="font-mono font-medium text-slate-800">{r.test_id}</div>
                        <div className="text-slate-500 truncate max-w-xs">{r.headline}</div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{r.expected_event_type}</td>
                      <td className="py-2.5 px-3">
                        <span className={r.event_match ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>
                          {r.predicted_event_type} ({r.event_match ? 'Match' : 'Miss'})
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                        {r.entity_recall}% ({r.extracted_entities.slice(0, 3).join(', ')})
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                        {r.latency_ms} ms
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* RSS Sources & Collection Control */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Public RSS Feed Sources</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure feeds polled during collection runs.
              </p>
            </div>
            <button
              type="button"
              disabled={collecting}
              onClick={() => onCollectFeeds(2)}
              className="px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              {collecting ? 'Collecting & Analyzing...' : 'Collect + Analyze 2 New'}
            </button>
          </div>

          <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
            {sources.map((src) => (
              <div key={src.source_id} className="p-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900">{src.name}</div>
                  <div className="text-[11px] text-slate-500 truncate">{src.url}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                    {src.category} ·{' '}
                    {src.last_fetched_at ? `Last polled ${formatDateTime(src.last_fetched_at)}` : 'Never polled'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleSource(src.source_id, src.enabled === 0)}
                  className={`px-3 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    src.enabled === 1
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {src.enabled === 1 ? 'Enabled' : 'Paused'}
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleAdd} className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Source name (e.g. Reuters World)"
              className="sm:col-span-4 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              required
            />
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/rss.xml"
              className="sm:col-span-5 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              required
            />
            <button
              type="submit"
              disabled={adding}
              className="sm:col-span-3 inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Feed
            </button>
          </form>
        </section>

        {/* Pipeline Execution Log */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">SQLite Pipeline Run History</h2>
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-md max-h-[420px] overflow-y-auto">
            {runs.map((run) => (
              <div key={run.run_id} className="p-3.5 text-xs space-y-1">
                <div className="flex items-center justify-between text-slate-500 tabular-nums">
                  <span className="font-mono font-medium text-slate-700">Run #{run.run_id}</span>
                  <span>{formatDateTime(run.completed_at)}</span>
                </div>
                <div className="text-slate-800">{run.source_summary}</div>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                  +{run.articles_fetched} articles · {run.duplicates_skipped} dups · {run.events_detected} events · {run.failed_attempts} errors
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
