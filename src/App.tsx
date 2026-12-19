import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bell,
  Download,
  FileText,
  Layers,
  Menu,
  Newspaper,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { AlertsView } from './components/AlertsView.tsx';
import { EventExplorerView } from './components/EventExplorerView.tsx';
import { NewsExplorerView } from './components/NewsExplorerView.tsx';
import { OverviewView } from './components/OverviewView.tsx';
import { PipelineEvaluationView } from './components/PipelineEvaluationView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { SubmitArticleModal } from './components/SubmitArticleModal.tsx';
import type {
  AlertRecord,
  Article,
  DashboardMetrics,
  EvaluationSummary,
  EventRecord,
  IntelligenceReport,
  PipelineRun,
  RssSource,
} from './types.ts';

type TabId = 'overview' | 'news' | 'events' | 'reports' | 'alerts' | 'pipeline';

const NAV_ITEMS: Array<{
  id: TabId;
  label: string;
  title: string;
  icon: typeof Activity;
}> = [
  { id: 'overview', label: 'Overview', title: 'Intelligence Overview', icon: Activity },
  { id: 'news', label: 'News Explorer', title: 'News Explorer', icon: Newspaper },
  { id: 'events', label: 'Event Explorer', title: 'Detected Events', icon: Layers },
  { id: 'reports', label: 'Intelligence Reports', title: 'Intelligence Reports', icon: FileText },
  { id: 'alerts', label: 'Alerts', title: 'Priority Alerts', icon: Bell },
  { id: 'pipeline', label: 'Pipeline & Evaluation', title: 'Pipeline & Evaluation', icon: SlidersHorizontal },
];

const EMPTY_METRICS: DashboardMetrics = {
  total_articles: 0,
  analyzed_articles: 0,
  pending_articles: 0,
  failed_articles: 0,
  total_events: 0,
  total_reports: 0,
  unacknowledged_alerts: 0,
  total_duplicates_skipped: 0,
  avg_processing_ms: 0,
  events_by_category: [],
  events_by_severity: [],
  latest_run: null,
};

async function apiJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [metrics, setMetrics] = useState<DashboardMetrics>(EMPTY_METRICS);
  const [recentEvents, setRecentEvents] = useState<EventRecord[]>([]);
  const [activeAlerts, setActiveAlerts] = useState<AlertRecord[]>([]);
  const [articles, setArticles] = useState<Article[]>([]);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [reports, setReports] = useState<IntelligenceReport[]>([]);
  const [alerts, setAlerts] = useState<AlertRecord[]>([]);
  const [sources, setSources] = useState<RssSource[]>([]);
  const [runs, setRuns] = useState<PipelineRun[]>([]);
  const [selectedReportId, setSelectedReportId] = useState<number | null>(null);

  const [loading, setLoading] = useState(true);
  const [collecting, setCollecting] = useState(false);
  const [analyzingBatch, setAnalyzingBatch] = useState(false);
  const [analyzingArticleId, setAnalyzingArticleId] = useState<number | null>(null);
  const [deepeningReportId, setDeepeningReportId] = useState<number | null>(null);
  const [runningEval, setRunningEval] = useState(false);
  const [evaluation, setEvaluation] = useState<EvaluationSummary | null>(null);
  const [submitOpen, setSubmitOpen] = useState(false);

  const [notice, setNotice] = useState<{ type: 'info' | 'error'; text: string } | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [ov, art, evt, rep, al, src, rn] = await Promise.all([
        apiJson<{
          metrics: DashboardMetrics;
          recentEvents: EventRecord[];
          activeAlerts: AlertRecord[];
        }>('/api/overview'),
        apiJson<{ articles: Article[] }>('/api/articles'),
        apiJson<{ events: EventRecord[] }>('/api/events'),
        apiJson<{ reports: IntelligenceReport[] }>('/api/reports'),
        apiJson<{ alerts: AlertRecord[] }>('/api/alerts'),
        apiJson<{ sources: RssSource[] }>('/api/sources'),
        apiJson<{ runs: PipelineRun[] }>('/api/pipeline/runs'),
      ]);

      setMetrics(ov.metrics);
      setRecentEvents(ov.recentEvents);
      setActiveAlerts(ov.activeAlerts);
      setArticles(art.articles);
      setEvents(evt.events);
      setReports(rep.reports);
      setAlerts(al.alerts);
      setSources(src.sources);
      setRuns(rn.runs);
      setSelectedReportId((prev) => prev ?? rep.reports[0]?.report_id ?? null);
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load dashboard data.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCollectFeeds = async (autoAnalyzeLimit = 0) => {
    setCollecting(true);
    setNotice(null);
    try {
      const res = await apiJson<{
        collection: {
          articles_fetched: number;
          duplicates_skipped: number;
          sources_checked: number;
          errors: string[];
        };
        analysis: { processed: number; failed: number } | null;
      }>('/api/pipeline/collect', {
        method: 'POST',
        body: JSON.stringify({ maxPerFeed: 4, autoAnalyzeLimit }),
      });

      const summary = [
        `Collected ${res.collection.articles_fetched} new articles (${res.collection.duplicates_skipped} duplicates skipped across ${res.collection.sources_checked} feeds).`,
        res.analysis ? `Analyzed ${res.analysis.processed} articles into events & reports.` : '',
      ]
        .filter(Boolean)
        .join(' ');
      setNotice({ type: 'info', text: summary });
      await loadAll();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Live feed collection failed.',
      });
    } finally {
      setCollecting(false);
    }
  };

  const handleAnalyzePending = async () => {
    setAnalyzingBatch(true);
    setNotice(null);
    try {
      const res = await apiJson<{
        processed: number;
        failed: number;
        avg_process_ms: number;
        errors: string[];
      }>('/api/pipeline/analyze-pending', {
        method: 'POST',
        body: JSON.stringify({ limit: 3 }),
      });
      if (res.failed > 0 && res.errors.length > 0) {
        setNotice({ type: 'error', text: res.errors[0] });
      } else {
        setNotice({
          type: 'info',
          text: `Analyzed ${res.processed} article(s) in avg ${res.avg_process_ms} ms.`,
        });
      }
      await loadAll();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'AI analysis failed.',
      });
    } finally {
      setAnalyzingBatch(false);
    }
  };

  const handleAnalyzeSingleArticle = async (articleId: number) => {
    setAnalyzingArticleId(articleId);
    setNotice(null);
    try {
      const res = await apiJson<{ event_id: number; report_id: number; processing_time_ms: number }>(
        `/api/articles/${articleId}/analyze`,
        { method: 'POST' }
      );
      await loadAll();
      setSelectedReportId(res.report_id);
      setNotice({
        type: 'info',
        text: `Event and intelligence report generated in ${res.processing_time_ms} ms.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Article analysis failed.',
      });
      await loadAll();
    } finally {
      setAnalyzingArticleId(null);
    }
  };

  const handleDeepenReport = async (reportId: number) => {
    setDeepeningReportId(reportId);
    setNotice(null);
    try {
      const res = await apiJson<{ added_sources: Array<{ url: string }> }>(
        `/api/reports/${reportId}/deepen`,
        { method: 'POST' }
      );
      await loadAll();
      setNotice({
        type: 'info',
        text: `Report enriched with ${res.added_sources.length} corroborating web source(s).`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Web grounding investigation failed.',
      });
    } finally {
      setDeepeningReportId(null);
    }
  };

  const handleAcknowledgeAlert = async (alertId: number) => {
    await apiJson(`/api/alerts/${alertId}/acknowledge`, { method: 'POST' });
    await loadAll();
  };

  const handleAcknowledgeAllAlerts = async () => {
    await apiJson('/api/alerts/acknowledge-all', { method: 'POST' });
    await loadAll();
  };

  const handleToggleSource = async (sourceId: number, enabled: boolean) => {
    await apiJson(`/api/sources/${sourceId}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    });
    await loadAll();
  };

  const handleAddSource = async (payload: { name: string; url: string; category: string }) => {
    await apiJson('/api/sources', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    await loadAll();
  };

  const handleRunEvaluation = async () => {
    setRunningEval(true);
    setNotice(null);
    try {
      const res = await apiJson<{ evaluation: EvaluationSummary }>('/api/evaluation/run', {
        method: 'POST',
      });
      setEvaluation(res.evaluation);
      setNotice({
        type: 'info',
        text: `Evaluation complete: ${res.evaluation.event_classification_accuracy}% event accuracy, ${res.evaluation.entity_extraction_accuracy}% entity recall.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Evaluation run failed.',
      });
    } finally {
      setRunningEval(false);
    }
  };

  const handleIngestArticle = async (payload: {
    title: string;
    content: string;
    source: string;
    source_url: string;
    category: string;
    autoAnalyze: boolean;
  }) => {
    const res = await apiJson<{
      article: Article;
      analysis: { event_id: number; report_id: number; processing_time_ms: number } | null;
    }>('/api/articles/ingest', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    await loadAll();
    if (res.analysis) {
      setSelectedReportId(res.analysis.report_id);
      setActiveTab('reports');
      setNotice({
        type: 'info',
        text: `Ingested and analyzed dispatch in ${res.analysis.processing_time_ms} ms.`,
      });
    } else {
      setActiveTab('news');
      setNotice({
        type: 'info',
        text: 'Article cleaned and stored in SQLite queue.',
      });
    }
  };

  const openReport = (reportId: number) => {
    setSelectedReportId(reportId);
    setActiveTab('reports');
  };

  const activeNav = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar (248px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            IntelEngine
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'alerts' && metrics.unacknowledged_alerts > 0 && (
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      isActive ? 'text-slate-200' : 'text-red-700 font-semibold'
                    }`}
                  >
                    {metrics.unacknowledged_alerts}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 text-xs text-slate-500 space-y-1 tabular-nums">
          <div className="flex justify-between">
            <span>SQLite Articles</span>
            <span className="font-mono text-slate-800">{metrics.total_articles}</span>
          </div>
          <div className="flex justify-between">
            <span>Detected Events</span>
            <span className="font-mono text-slate-800">{metrics.total_events}</span>
          </div>
          <div className="flex justify-between">
            <span>Saved Reports</span>
            <span className="font-mono text-slate-800">{metrics.total_reports}</span>
          </div>
          <div className="pt-2.5 mt-2.5 border-t border-slate-200">
            <a
              href="/api/export/project-zip"
              download="real-time-ai-intelligence-engine.zip"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download Project ZIP
            </a>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-full bg-white h-full border-r border-slate-200 flex flex-col">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
              <span className="text-base font-bold tracking-tight text-slate-900">IntelEngine</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="p-1 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-md ${
                      isActive ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </span>
                    {item.id === 'alerts' && metrics.unacknowledged_alerts > 0 && (
                      <span className="text-xs font-mono tabular-nums">
                        {metrics.unacknowledged_alerts}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb/Title on left, 1-2 primary actions on right */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-8 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 truncate whitespace-nowrap">
              <span>Intelligence Engine</span>
              <span className="mx-2 text-slate-300">/</span>
              <span className="font-semibold text-slate-900">{activeNav.title}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setSubmitOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Submit Article
            </button>
            <button
              type="button"
              disabled={collecting}
              onClick={() => handleCollectFeeds(0)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${collecting ? 'animate-spin' : ''}`} />
              {collecting ? 'Collecting Feeds...' : 'Collect Live News'}
            </button>
          </div>
        </header>

        {/* Action Feedback Banner */}
        {notice && (
          <div
            className={`px-4 sm:px-8 py-3 border-b text-xs flex items-center justify-between gap-4 ${
              notice.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-800'
                : 'bg-blue-50 border-blue-200 text-blue-900'
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-xs font-medium underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Active View Viewport */}
        <main className="flex-1 p-4 sm:p-8 max-w-[1440px] w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewView
              metrics={metrics}
              recentEvents={recentEvents}
              activeAlerts={activeAlerts}
              onNavigate={setActiveTab}
              onSelectReport={openReport}
              onAnalyzePending={handleAnalyzePending}
              analyzingBatch={analyzingBatch}
            />
          )}

          {activeTab === 'news' && (
            <NewsExplorerView
              articles={articles}
              loading={loading}
              analyzingArticleId={analyzingArticleId}
              onAnalyzeArticle={handleAnalyzeSingleArticle}
            />
          )}

          {activeTab === 'events' && (
            <EventExplorerView events={events} onSelectReport={openReport} />
          )}

          {activeTab === 'reports' && (
            <ReportsView
              reports={reports}
              selectedReportId={selectedReportId}
              onSelectReport={setSelectedReportId}
              deepeningReportId={deepeningReportId}
              onDeepenReport={handleDeepenReport}
            />
          )}

          {activeTab === 'alerts' && (
            <AlertsView
              alerts={alerts}
              onAcknowledge={handleAcknowledgeAlert}
              onAcknowledgeAll={handleAcknowledgeAllAlerts}
              onSelectReport={openReport}
            />
          )}

          {activeTab === 'pipeline' && (
            <PipelineEvaluationView
              metrics={metrics}
              sources={sources}
              runs={runs}
              evaluation={evaluation}
              runningEval={runningEval}
              onRunEvaluation={handleRunEvaluation}
              onToggleSource={handleToggleSource}
              onAddSource={handleAddSource}
              onCollectFeeds={handleCollectFeeds}
              collecting={collecting}
            />
          )}
        </main>
      </div>

      <SubmitArticleModal
        open={submitOpen}
        onClose={() => setSubmitOpen(false)}
        onSubmit={handleIngestArticle}
      />
    </div>
  );
}
