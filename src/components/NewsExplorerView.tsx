import React, { useMemo, useState } from 'react';
import { ExternalLink, Search } from 'lucide-react';
import type { Article } from '../types.ts';
import { formatDateTime, formatShortDate } from './uiHelpers.tsx';

interface NewsExplorerViewProps {
  articles: Article[];
  loading: boolean;
  analyzingArticleId: number | null;
  onAnalyzeArticle: (articleId: number) => void;
}

export const NewsExplorerView: React.FC<NewsExplorerViewProps> = ({
  articles,
  loading,
  analyzingArticleId,
  onAnalyzeArticle,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'analyzed' | 'raw' | 'failed'>('All');
  const [dateFilter, setDateFilter] = useState<'all' | '24h' | '7d'>('all');
  const [selectedArticleId, setSelectedArticleId] = useState<number | null>(
    articles[0]?.article_id ?? null
  );

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    articles.forEach((a) => set.add(a.category));
    return Array.from(set);
  }, [articles]);

  const filtered = useMemo(() => {
    const now = Date.now();
    return articles.filter((a) => {
      if (category !== 'All' && a.category !== category) return false;
      if (statusFilter !== 'All' && a.status !== statusFilter) return false;
      if (dateFilter !== 'all') {
        const pub = new Date(a.published_date).getTime();
        const cutoff = dateFilter === '24h' ? 24 * 3600 * 1000 : 7 * 24 * 3600 * 1000;
        if (now - pub > cutoff) return false;
      }
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const match =
          a.title.toLowerCase().includes(q) ||
          a.content.toLowerCase().includes(q) ||
          a.source.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [articles, category, statusFilter, dateFilter, query]);

  const selectedArticle =
    filtered.find((a) => a.article_id === selectedArticleId) ?? filtered[0] ?? null;

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search headlines, article text, or news source..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'All' ? 'All Categories' : cat}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as 'all' | '24h' | '7d')}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">Any Date</option>
            <option value="24h">Last 24 Hours</option>
            <option value="7d">Last 7 Days</option>
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            {(['All', 'analyzed', 'raw', 'failed'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st === 'All' ? 'All' : st === 'raw' ? 'Pending' : st.charAt(0).toUpperCase() + st.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Master-Detail Explorer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium text-slate-700">Collected Articles</span>
            <span className="font-mono tabular-nums">{filtered.length} records</span>
          </div>

          {loading ? (
            <div className="divide-y divide-slate-200">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="p-4 animate-pulse space-y-2">
                  <div className="h-3 w-1/3 bg-slate-200 rounded" />
                  <div className="h-4 w-5/6 bg-slate-200 rounded" />
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No articles match your current search or filter criteria.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 max-h-[680px] overflow-y-auto">
              {filtered.map((article) => {
                const isSelected = selectedArticle?.article_id === article.article_id;
                return (
                  <div
                    key={article.article_id}
                    onClick={() => setSelectedArticleId(article.article_id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedArticleId(article.article_id);
                      }
                    }}
                    className={`p-4 cursor-pointer transition-colors ${
                      isSelected ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <div className="flex items-center gap-2 truncate">
                        <span className="font-medium text-slate-700">{article.source}</span>
                        <span aria-hidden="true">·</span>
                        <span>{article.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatShortDate(article.published_date)}</span>
                      </div>
                      <span
                        className={`text-xs font-medium whitespace-nowrap ${
                          article.status === 'analyzed'
                            ? 'text-emerald-700'
                            : article.status === 'failed'
                              ? 'text-red-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {article.status === 'raw'
                          ? 'Pending Analysis'
                          : article.status === 'analyzed'
                            ? 'Analyzed'
                            : 'Failed'}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-sm font-semibold text-slate-900 leading-snug">
                      {article.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {article.content}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Article Reader */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5">
          {selectedArticle ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  {selectedArticle.source} · {selectedArticle.category}
                </span>
                <span className="font-mono tabular-nums">ID #{selectedArticle.article_id}</span>
              </div>

              <h2 className="text-base font-semibold text-slate-900 leading-snug">
                {selectedArticle.title}
              </h2>

              <div className="text-xs text-slate-500 space-y-1 border-y border-slate-200 py-3 tabular-nums">
                <div>Published: {formatDateTime(selectedArticle.published_date)}</div>
                <div>Collected: {formatDateTime(selectedArticle.collected_date)}</div>
              </div>

              <div className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {selectedArticle.content}
              </div>

              {selectedArticle.error_message && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
                  Last processing error: {selectedArticle.error_message}
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <a
                  href={selectedArticle.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-900"
                >
                  Open Original Source <ExternalLink className="w-3.5 h-3.5" />
                </a>

                {selectedArticle.status !== 'analyzed' && (
                  <button
                    type="button"
                    disabled={analyzingArticleId === selectedArticle.article_id}
                    onClick={() => onAnalyzeArticle(selectedArticle.article_id)}
                    className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {analyzingArticleId === selectedArticle.article_id
                      ? 'Running AI Extraction...'
                      : 'Analyze with AI'}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-sm text-slate-500">
              Select an article on the left to inspect its cleaned content and source URL.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
