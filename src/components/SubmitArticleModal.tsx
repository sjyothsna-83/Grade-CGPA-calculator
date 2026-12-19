import React, { useState } from 'react';
import { X } from 'lucide-react';

interface SubmitArticleModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    title: string;
    content: string;
    source: string;
    source_url: string;
    category: string;
    autoAnalyze: boolean;
  }) => Promise<void>;
}

const SAMPLE_DISPATCH = {
  title: 'Typhoon warning halts vessel berthing at Port of Kaohsiung container terminals',
  content:
    'Taiwan port officials suspended container crane operations at the Port of Kaohsiung as Typhoon Krathon brought 70-knot gusts to southern coastal terminals. Evergreen Marine and Yang Ming notified electronics exporters of 48-to-72 hour loading delays affecting semiconductor packaging shipments and petrochemicals bound for Japan and the U.S. West Coast.',
  source: 'Maritime Wire Dispatch',
  source_url: `https://news.local/maritime/kaohsiung-typhoon-${Date.now()}`,
  category: 'Business & Supply Chain',
};

export const SubmitArticleModal: React.FC<SubmitArticleModalProps> = ({
  open,
  onClose,
  onSubmit,
}) => {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [source, setSource] = useState('Manual Dispatch');
  const [sourceUrl, setSourceUrl] = useState('');
  const [category, setCategory] = useState('Business & Supply Chain');
  const [autoAnalyze, setAutoAnalyze] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const fillSample = () => {
    setTitle(SAMPLE_DISPATCH.title);
    setContent(SAMPLE_DISPATCH.content);
    setSource(SAMPLE_DISPATCH.source);
    setSourceUrl(`https://news.local/maritime/kaohsiung-typhoon-${Date.now()}`);
    setCategory(SAMPLE_DISPATCH.category);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit({
        title,
        content,
        source,
        source_url: sourceUrl,
        category,
        autoAnalyze,
      });
      setTitle('');
      setContent('');
      setSourceUrl('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="submit-article-title"
        className="bg-white border border-slate-200 rounded-lg max-w-xl w-full shadow-lg overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 id="submit-article-title" className="text-base font-semibold text-slate-900">
            Ingest Custom News Article
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-600">
              Runs cleaning, deduplication, SQLite storage, and optional AI event/report generation.
            </p>
            <button
              type="button"
              onClick={fillSample}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap ml-3 cursor-pointer"
            >
              Load Sample Dispatch
            </button>
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Article Headline
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Major rail corridor disruption halts copper shipments..."
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Source Name</label>
              <input
                type="text"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
              >
                <option>Business & Supply Chain</option>
                <option>Economy & Markets</option>
                <option>Trade & Technology</option>
                <option>World & Geopolitics</option>
                <option>Natural Disasters</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Original URL (Optional)
            </label>
            <input
              type="url"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Article Body / Description
            </label>
            <textarea
              required
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Paste news article text or announcement..."
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={autoAnalyze}
              onChange={(e) => setAutoAnalyze(e.target.checked)}
              className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
            />
            Immediately run AI event detection, entity extraction, and intelligence report generation
          </label>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-md cursor-pointer"
            >
              {submitting ? 'Processing...' : autoAnalyze ? 'Ingest & Analyze' : 'Save Article'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
