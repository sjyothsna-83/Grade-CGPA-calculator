import React, { useState } from 'react';
import { Check } from 'lucide-react';
import type { AlertRecord } from '../types.ts';
import { formatDateTime, SeverityText } from './uiHelpers.tsx';

interface AlertsViewProps {
  alerts: AlertRecord[];
  onAcknowledge: (alertId: number) => void;
  onAcknowledgeAll: () => void;
  onSelectReport: (reportId: number) => void;
}

export const AlertsView: React.FC<AlertsViewProps> = ({
  alerts,
  onAcknowledge,
  onAcknowledgeAll,
  onSelectReport,
}) => {
  const [filter, setFilter] = useState<'unread' | 'all'>('unread');

  const visible = filter === 'unread' ? alerts.filter((a) => a.acknowledged === 0) : alerts;
  const unreadCount = alerts.filter((a) => a.acknowledged === 0).length;

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
          <button
            type="button"
            onClick={() => setFilter('unread')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              filter === 'unread'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Active Alerts ({unreadCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              filter === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All History ({alerts.length})
          </button>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={onAcknowledgeAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" /> Acknowledge All
          </button>
        )}
      </div>

      {visible.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-sm text-slate-500">
          {filter === 'unread'
            ? 'No unacknowledged alerts. New high-severity events and report updates will appear here.'
            : 'No alerts recorded yet.'}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          {visible.map((alert) => (
            <div
              key={alert.alert_id}
              className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                alert.acknowledged ? 'opacity-70' : ''
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-slate-700">{alert.alert_type}</span>
                  <span aria-hidden="true">·</span>
                  <SeverityText severity={alert.severity} />
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{formatDateTime(alert.created_at)}</span>
                </div>
                <h3 className="text-sm font-semibold text-slate-900">{alert.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{alert.summary}</p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {alert.report_id && (
                  <button
                    type="button"
                    onClick={() => onSelectReport(alert.report_id!)}
                    className="px-3 py-1.5 text-xs font-medium text-blue-700 border border-blue-200 hover:bg-blue-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    View Report
                  </button>
                )}
                {alert.acknowledged === 0 && (
                  <button
                    type="button"
                    onClick={() => onAcknowledge(alert.alert_id)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Acknowledge
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
