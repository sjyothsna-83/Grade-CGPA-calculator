export type EventType =
  | 'Shipping disruption'
  | 'Trade restriction'
  | 'Economic announcement'
  | 'Company development'
  | 'Political development'
  | 'Natural disaster'
  | 'Supply-chain disruption'
  | 'Other';

export type SeverityLevel = 'Critical' | 'High' | 'Medium' | 'Low';

export type ArticleStatus = 'raw' | 'analyzed' | 'failed';

export interface Article {
  article_id: number;
  title: string;
  content: string;
  source: string;
  source_url: string;
  category: string;
  published_date: string;
  collected_date: string;
  content_hash: string;
  status: ArticleStatus;
  error_message: string | null;
}

export interface ExtractedEntities {
  companies_mentioned: string[];
  companies_inferred: string[];
  countries_involved: string[];
  industries: string[];
  commodities: string[];
  explicit_notes: string;
  inferred_notes: string;
}

export interface EventRecord {
  event_id: number;
  article_id: number;
  event_type: EventType;
  title: string;
  cause: string;
  description: string;
  location: string;
  severity: SeverityLevel;
  severity_evidence: string;
  entities: ExtractedEntities;
  processing_time_ms: number;
  created_at: string;
  article_title?: string;
  article_source?: string;
  article_url?: string;
  published_date?: string;
  report_id?: number | null;
}

export interface SupportingSource {
  title: string;
  source: string;
  url: string;
  published_date?: string;
}

export interface ImpactBreakdown {
  confirmed_impact: string[];
  potential_impact: string[];
  speculative_possibilities: string[];
  exposed_industries: string[];
  exposed_companies: string[];
  aggravating_factors: string[];
}

export interface IntelligenceReport {
  report_id: number;
  event_id: number;
  event_title: string;
  executive_summary: string;
  what_happened: string;
  when_and_where: string;
  companies_and_industries: string;
  confirmed_developments: string[];
  impact_analysis: ImpactBreakdown;
  supporting_sources: SupportingSource[];
  confidence_and_uncertainty: string;
  generated_at: string;
  updated_at: string;
  event_type?: EventType;
  severity?: SeverityLevel;
  location?: string;
  entities?: ExtractedEntities;
}

export interface AlertRecord {
  alert_id: number;
  event_id: number;
  alert_type: 'New Event' | 'High Severity' | 'Event Update';
  title: string;
  summary: string;
  severity: SeverityLevel;
  acknowledged: number;
  created_at: string;
  report_id?: number | null;
}

export interface RssSource {
  source_id: number;
  name: string;
  url: string;
  category: string;
  enabled: number;
  last_fetched_at: string | null;
}

export interface PipelineRun {
  run_id: number;
  started_at: string;
  completed_at: string;
  articles_fetched: number;
  duplicates_skipped: number;
  events_detected: number;
  reports_generated: number;
  failed_attempts: number;
  avg_process_ms: number;
  source_summary: string;
}

export interface EvaluationTestCaseResult {
  test_id: string;
  headline: string;
  expected_event_type: EventType;
  predicted_event_type: string;
  event_match: boolean;
  expected_entities: string[];
  extracted_entities: string[];
  entity_recall: number;
  source_supported: boolean;
  latency_ms: number;
}

export interface EvaluationSummary {
  ran_at: string;
  total_cases: number;
  event_classification_accuracy: number;
  entity_extraction_accuracy: number;
  source_support_rate: number;
  avg_latency_ms: number;
  results: EvaluationTestCaseResult[];
}

export interface DashboardMetrics {
  total_articles: number;
  analyzed_articles: number;
  pending_articles: number;
  failed_articles: number;
  total_events: number;
  total_reports: number;
  unacknowledged_alerts: number;
  total_duplicates_skipped: number;
  avg_processing_ms: number;
  events_by_category: Array<{ category: string; count: number }>;
  events_by_severity: Array<{ severity: SeverityLevel; count: number }>;
  latest_run: PipelineRun | null;
}
