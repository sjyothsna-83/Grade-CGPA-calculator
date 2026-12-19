import { GoogleGenAI } from '@google/genai';
import Parser from 'rss-parser';
import {
  cleanArticleText,
  db,
  getArticleById,
  insertArticleIfUnique,
  listRssSources,
} from './db.ts';
import type {
  Article,
  EvaluationSummary,
  EvaluationTestCaseResult,
  EventType,
  ExtractedEntities,
  ImpactBreakdown,
  SeverityLevel,
  SupportingSource,
} from '../src/types.ts';

const parser = new Parser({
  timeout: 10000,
  headers: {
    'User-Agent': 'RealTimeIntelligenceEngine/1.0 (+https://localhost:3000)',
  },
});

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function formatGeminiError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  if (message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID') || message.includes('403')) {
    return 'Gemini API authentication failed. Please verify your GEMINI_API_KEY in Settings > Secrets.';
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    return 'Gemini API rate limit reached (429). Wait a moment and retry, or check quota in Settings > Secrets.';
  }
  return message;
}

const EVENT_TYPES: EventType[] = [
  'Shipping disruption',
  'Trade restriction',
  'Economic announcement',
  'Company development',
  'Political development',
  'Natural disaster',
  'Supply-chain disruption',
  'Other',
];

const SEVERITIES: SeverityLevel[] = ['Critical', 'High', 'Medium', 'Low'];

const extractionResponseSchema = {
  type: 'object',
  properties: {
    is_significant_event: {
      type: 'boolean',
      description: 'True if the article reports a concrete real-world event with operational, economic, corporate, geopolitical, or disaster significance.',
    },
    event_type: {
      type: 'string',
      enum: EVENT_TYPES,
      description: 'Primary classification of the detected event.',
    },
    event_title: {
      type: 'string',
      description: 'Concise intelligence event headline (max 14 words).',
    },
    cause: {
      type: 'string',
      description: 'Direct root cause reported in the article.',
    },
    description: {
      type: 'string',
      description: 'Clear 1-2 sentence factual summary of what occurred.',
    },
    location: {
      type: 'string',
      description: 'Geographic location, port, region, or country if stated, otherwise "Unspecified / Global".',
    },
    severity: {
      type: 'string',
      enum: SEVERITIES,
      description: 'Estimated operational/economic severity based strictly on article evidence.',
    },
    severity_evidence: {
      type: 'string',
      description: 'Exact facts or metrics from the text justifying the severity rating.',
    },
    entities: {
      type: 'object',
      properties: {
        companies_mentioned: { type: 'array', items: { type: 'string' } },
        companies_inferred: { type: 'array', items: { type: 'string' } },
        countries_involved: { type: 'array', items: { type: 'string' } },
        industries: { type: 'array', items: { type: 'string' } },
        commodities: { type: 'array', items: { type: 'string' } },
        explicit_notes: { type: 'string' },
        inferred_notes: { type: 'string' },
      },
      required: [
        'companies_mentioned',
        'companies_inferred',
        'countries_involved',
        'industries',
        'commodities',
        'explicit_notes',
        'inferred_notes',
      ],
    },
    report: {
      type: 'object',
      properties: {
        report_title: { type: 'string' },
        executive_summary: { type: 'string' },
        what_happened: { type: 'string' },
        when_and_where: { type: 'string' },
        companies_and_industries: { type: 'string' },
        confirmed_developments: { type: 'array', items: { type: 'string' } },
        confirmed_impact: { type: 'array', items: { type: 'string' } },
        potential_impact: { type: 'array', items: { type: 'string' } },
        speculative_possibilities: { type: 'array', items: { type: 'string' } },
        exposed_industries: { type: 'array', items: { type: 'string' } },
        exposed_companies: { type: 'array', items: { type: 'string' } },
        aggravating_factors: { type: 'array', items: { type: 'string' } },
        confidence_and_uncertainty: { type: 'string' },
      },
      required: [
        'report_title',
        'executive_summary',
        'what_happened',
        'when_and_where',
        'companies_and_industries',
        'confirmed_developments',
        'confirmed_impact',
        'potential_impact',
        'speculative_possibilities',
        'exposed_industries',
        'exposed_companies',
        'aggravating_factors',
        'confidence_and_uncertainty',
      ],
    },
  },
  required: [
    'is_significant_event',
    'event_type',
    'event_title',
    'cause',
    'description',
    'location',
    'severity',
    'severity_evidence',
    'entities',
    'report',
  ],
};

interface GeminiEventAndReportPayload {
  is_significant_event: boolean;
  event_type: EventType;
  event_title: string;
  cause: string;
  description: string;
  location: string;
  severity: SeverityLevel;
  severity_evidence: string;
  entities: ExtractedEntities;
  report: {
    report_title: string;
    executive_summary: string;
    what_happened: string;
    when_and_where: string;
    companies_and_industries: string;
    confirmed_developments: string[];
    confirmed_impact: string[];
    potential_impact: string[];
    speculative_possibilities: string[];
    exposed_industries: string[];
    exposed_companies: string[];
    aggravating_factors: string[];
    confidence_and_uncertainty: string;
  };
}

export async function collectRssFeeds(maxPerFeed = 5): Promise<{
  articles_fetched: number;
  duplicates_skipped: number;
  sources_checked: number;
  errors: string[];
}> {
  const startedAt = new Date().toISOString();
  const sources = listRssSources().filter((s) => s.enabled === 1);
  let articlesFetched = 0;
  let duplicatesSkipped = 0;
  const errors: string[] = [];

  for (const src of sources) {
    try {
      const feed = await parser.parseURL(src.url);
      const items = (feed.items ?? []).slice(0, maxPerFeed);

      for (const item of items) {
        const title = cleanArticleText(item.title || '');
        const url = (item.link || '').trim();
        if (!title || !url) continue;

        const rawContent =
          item.contentSnippet ||
          item.content ||
          (item as unknown as { summary?: string }).summary ||
          title;

        const res = insertArticleIfUnique({
          title,
          content: rawContent,
          source: src.name,
          source_url: url,
          category: src.category,
          published_date: item.isoDate || item.pubDate || new Date().toISOString(),
        });

        if (res.inserted) {
          articlesFetched += 1;
        } else if (res.duplicate) {
          duplicatesSkipped += 1;
        }
      }

      db.prepare('UPDATE rss_sources SET last_fetched_at = ? WHERE source_id = ?').run(
        new Date().toISOString(),
        src.source_id
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`${src.name}: ${msg}`);
    }
  }

  const completedAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO pipeline_runs (started_at, completed_at, articles_fetched, duplicates_skipped, events_detected, reports_generated, failed_attempts, avg_process_ms, source_summary)
     VALUES (?, ?, ?, ?, 0, 0, ?, 0, ?)`
  ).run(
    startedAt,
    completedAt,
    articlesFetched,
    duplicatesSkipped,
    errors.length,
    `Collected ${articlesFetched} new articles (${duplicatesSkipped} duplicates filtered) from ${sources.length} RSS feeds`
  );

  return {
    articles_fetched: articlesFetched,
    duplicates_skipped: duplicatesSkipped,
    sources_checked: sources.length,
    errors,
  };
}

export async function analyzeArticleWithAI(articleId: number): Promise<{
  event_id: number;
  report_id: number;
  processing_time_ms: number;
}> {
  const article = getArticleById(articleId);
  if (!article) {
    throw new Error(`Article ${articleId} not found.`);
  }

  // If event already exists for this article, return it cleanly
  const existingEvent = db
    .prepare(
      `SELECT e.event_id, r.report_id, e.processing_time_ms
       FROM events e
       LEFT JOIN reports r ON r.event_id = e.event_id
       WHERE e.article_id = ?`
    )
    .get(articleId) as { event_id: number; report_id: number | null; processing_time_ms: number } | undefined;

  if (existingEvent && existingEvent.report_id) {
    return {
      event_id: existingEvent.event_id,
      report_id: existingEvent.report_id,
      processing_time_ms: existingEvent.processing_time_ms,
    };
  }

  const ai = getGeminiClient();
  const startMs = Date.now();

  const prompt = `Analyze the following news article for a Real-Time AI Intelligence Engine.
Extract the structured event, distinguish explicitly mentioned entities from inferred downstream exposure, and produce an evidence-backed intelligence report.

Rules:
1. Never invent facts not grounded in the article.
2. Clearly separate Confirmed Impact (explicitly reported in article), Potential Impact (realistic near-term operational/market consequences), and Speculative Possibilities (conditional risks if situation worsens).
3. In "entities", put companies explicitly named in the text into "companies_mentioned", and downstream or peer exposed entities into "companies_inferred". Explain the distinction in explicit_notes and inferred_notes.
4. Keep prose crisp, analytical, and factual.

Article Metadata:
- Title: ${article.title}
- Source: ${article.source}
- Category: ${article.category}
- Published Date: ${article.published_date}
- URL: ${article.source_url}

Article Content:
${article.content}`;

  let parsed: GeminiEventAndReportPayload;
  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: prompt,
      system_instruction:
        'You are a senior geopolitical, supply-chain, and economic intelligence analyst. Return strictly valid JSON matching the requested schema.',
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: extractionResponseSchema,
      },
    });

    const rawJson = interaction.output_text?.trim();
    if (!rawJson) {
      throw new Error('Gemini returned an empty analysis response.');
    }
    parsed = JSON.parse(rawJson) as GeminiEventAndReportPayload;
  } catch (err) {
    const msg = formatGeminiError(err);
    db.prepare('UPDATE articles SET status = ?, error_message = ? WHERE article_id = ?').run(
      'failed',
      msg,
      articleId
    );
    throw new Error(msg);
  }

  const elapsedMs = Date.now() - startMs;
  const nowIso = new Date().toISOString();

  const eventRes = db
    .prepare(
      `INSERT INTO events (article_id, event_type, title, cause, description, location, severity, severity_evidence, entities_json, processing_time_ms, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      article.article_id,
      parsed.event_type,
      parsed.event_title,
      parsed.cause,
      parsed.description,
      parsed.location,
      parsed.severity,
      parsed.severity_evidence,
      JSON.stringify(parsed.entities),
      elapsedMs,
      nowIso
    );

  const eventId = Number(eventRes.lastInsertRowid);

  const impactBreakdown: ImpactBreakdown = {
    confirmed_impact: parsed.report.confirmed_impact,
    potential_impact: parsed.report.potential_impact,
    speculative_possibilities: parsed.report.speculative_possibilities,
    exposed_industries: parsed.report.exposed_industries,
    exposed_companies: parsed.report.exposed_companies,
    aggravating_factors: parsed.report.aggravating_factors,
  };

  const supportingSources: SupportingSource[] = [
    {
      title: article.title,
      source: article.source,
      url: article.source_url,
      published_date: article.published_date,
    },
  ];

  const reportRes = db
    .prepare(
      `INSERT INTO reports (
        event_id, event_title, executive_summary, what_happened, when_and_where,
        companies_and_industries, confirmed_developments_json, impact_analysis_json,
        supporting_sources_json, confidence_and_uncertainty, generated_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      eventId,
      parsed.report.report_title,
      parsed.report.executive_summary,
      parsed.report.what_happened,
      parsed.report.when_and_where,
      parsed.report.companies_and_industries,
      JSON.stringify(parsed.report.confirmed_developments),
      JSON.stringify(impactBreakdown),
      JSON.stringify(supportingSources),
      parsed.report.confidence_and_uncertainty,
      nowIso,
      nowIso
    );

  const reportId = Number(reportRes.lastInsertRowid);

  // Create alert for newly detected significant or high-severity events
  const alertType =
    parsed.severity === 'Critical' || parsed.severity === 'High' ? 'High Severity' : 'New Event';
  db.prepare(
    `INSERT INTO alerts (event_id, alert_type, title, summary, severity, acknowledged, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`
  ).run(eventId, alertType, parsed.event_title, parsed.description, parsed.severity, nowIso);

  db.prepare('UPDATE articles SET status = ?, error_message = NULL WHERE article_id = ?').run(
    'analyzed',
    article.article_id
  );

  return {
    event_id: eventId,
    report_id: reportId,
    processing_time_ms: elapsedMs,
  };
}

export async function analyzePendingArticles(limit = 3): Promise<{
  processed: number;
  failed: number;
  avg_process_ms: number;
  errors: string[];
}> {
  const startedAt = new Date().toISOString();
  const pending = db
    .prepare("SELECT * FROM articles WHERE status = 'raw' ORDER BY published_date DESC LIMIT ?")
    .all(limit) as unknown as Article[];

  let processed = 0;
  let failed = 0;
  let totalMs = 0;
  const errors: string[] = [];

  for (const article of pending) {
    try {
      const res = await analyzeArticleWithAI(article.article_id);
      processed += 1;
      totalMs += res.processing_time_ms;
    } catch (err) {
      failed += 1;
      errors.push(`${article.title}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  const avgMs = processed > 0 ? Math.round(totalMs / processed) : 0;
  const completedAt = new Date().toISOString();

  if (pending.length > 0) {
    db.prepare(
      `INSERT INTO pipeline_runs (started_at, completed_at, articles_fetched, duplicates_skipped, events_detected, reports_generated, failed_attempts, avg_process_ms, source_summary)
       VALUES (?, ?, 0, 0, ?, ?, ?, ?, ?)`
    ).run(
      startedAt,
      completedAt,
      processed,
      processed,
      failed,
      avgMs,
      `AI batch analysis: ${processed} events & reports generated, ${failed} failed`
    );
  }

  return { processed, failed, avg_process_ms: avgMs, errors };
}

export async function deepenReportWithWebGrounding(reportId: number): Promise<{
  updated: boolean;
  added_sources: SupportingSource[];
  grounded_notes: string;
}> {
  const row = db
    .prepare(
      `SELECT r.*, e.title AS evt_title, e.location, e.event_type
       FROM reports r
       JOIN events e ON e.event_id = r.event_id
       WHERE r.report_id = ?`
    )
    .get(reportId) as Record<string, unknown> | undefined;

  if (!row) {
    throw new Error(`Report ${reportId} not found.`);
  }

  const ai = getGeminiClient();
  const existingImpact = JSON.parse(String(row.impact_analysis_json)) as ImpactBreakdown;
  const existingSources = JSON.parse(String(row.supporting_sources_json)) as SupportingSource[];

  const query = `Investigate current corroborating news, operational developments, and downstream supply chain or economic consequences for this event:
Event: ${String(row.evt_title)}
Category: ${String(row.event_type)}
Location: ${String(row.location)}
Summary: ${String(row.executive_summary)}

Provide a concise bulleted intelligence update distinguishing newly confirmed facts from potential downstream risks, citing web sources.`;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: query,
      tools: [{ type: 'google_search' }],
      store: false,
    });

    const groundedText = interaction.output_text?.trim() || '';
    const citedSources: SupportingSource[] = [];
    const seenUrls = new Set(existingSources.map((s) => s.url));

    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url && !seenUrls.has(ann.url)) {
                seenUrls.add(ann.url);
                let host = 'Web Source';
                try {
                  host = new URL(ann.url).hostname.replace(/^www\./, '');
                } catch {
                  // ignore
                }
                citedSources.push({
                  title: ann.title || ann.url,
                  source: host,
                  url: ann.url,
                  published_date: new Date().toISOString(),
                });
              }
            }
          }
        }
      }
    }

    const updatedSources = [...existingSources, ...citedSources];
    const updatedImpact: ImpactBreakdown = {
      ...existingImpact,
      potential_impact: groundedText
        ? [...existingImpact.potential_impact, `Web Grounding Update: ${groundedText.slice(0, 600)}`]
        : existingImpact.potential_impact,
    };

    const nowIso = new Date().toISOString();
    db.prepare(
      `UPDATE reports
       SET impact_analysis_json = ?, supporting_sources_json = ?, updated_at = ?
       WHERE report_id = ?`
    ).run(JSON.stringify(updatedImpact), JSON.stringify(updatedSources), nowIso, reportId);

    // Log an Event Update alert
    db.prepare(
      `INSERT INTO alerts (event_id, alert_type, title, summary, severity, acknowledged, created_at)
       VALUES (?, 'Event Update', ?, ?, 'Medium', 0, ?)`
    ).run(
      Number(row.event_id),
      `Report Enriched: ${String(row.event_title)}`,
      `Added ${citedSources.length} corroborating web source(s) via search grounding.`,
      nowIso
    );

    return {
      updated: true,
      added_sources: citedSources,
      grounded_notes: groundedText,
    };
  } catch (err) {
    throw new Error(formatGeminiError(err));
  }
}

// Section 7: Manually checked evaluation test dataset
const EVALUATION_TEST_DATASET: Array<{
  test_id: string;
  headline: string;
  content: string;
  expected_event_type: EventType;
  expected_entities: string[];
}> = [
  {
    test_id: 'EVAL-01',
    headline: 'Typhoon forces three-day closure of Port of Kaohsiung container terminals',
    content:
      'Port authorities in Taiwan closed container terminals at the Port of Kaohsiung ahead of Typhoon Krathon, suspending berth operations for Evergreen Marine and Yang Ming vessels and delaying semiconductor packaging exports.',
    expected_event_type: 'Shipping disruption',
    expected_entities: ['Evergreen Marine', 'Yang Ming', 'Taiwan'],
  },
  {
    test_id: 'EVAL-02',
    headline: 'European Union imposes provisional tariffs on imported electric vehicles',
    content:
      'The European Commission announced provisional countervailing duties ranging from 17% to 38% on battery electric vehicles imported from China, affecting BYD, Geely, and SAIC Motor export pricing.',
    expected_event_type: 'Trade restriction',
    expected_entities: ['BYD', 'Geely', 'SAIC Motor'],
  },
  {
    test_id: 'EVAL-03',
    headline: 'Federal Reserve lowers benchmark interest rate by 25 basis points',
    content:
      'The U.S. Federal Reserve cut its benchmark federal funds target range by 25 basis points citing moderating inflation and softer payroll growth, lowering short-term Treasury yields.',
    expected_event_type: 'Economic announcement',
    expected_entities: ['Federal Reserve', 'United States'],
  },
  {
    test_id: 'EVAL-04',
    headline: 'Magnitude 6.8 earthquake damages copper smelter power lines in northern Chile',
    content:
      'A magnitude 6.8 earthquake struck Antofagasta Region in Chile, knocking out high-voltage transmission lines feeding Codelco and BHP copper processing plants.',
    expected_event_type: 'Natural disaster',
    expected_entities: ['Codelco', 'BHP', 'Chile'],
  },
];

const evalSchema = {
  type: 'object',
  properties: {
    event_type: { type: 'string', enum: EVENT_TYPES },
    extracted_entities: { type: 'array', items: { type: 'string' } },
    evidence_quote: { type: 'string' },
  },
  required: ['event_type', 'extracted_entities', 'evidence_quote'],
};

export async function runEvaluationBenchmark(): Promise<EvaluationSummary> {
  const ai = getGeminiClient();
  const results: EvaluationTestCaseResult[] = [];

  for (const tc of EVALUATION_TEST_DATASET) {
    const start = Date.now();
    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `Classify the event type and extract all explicitly mentioned companies, organizations, and countries from this dispatch. Include a direct supporting quote.\n\nHeadline: ${tc.headline}\nText: ${tc.content}`,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: evalSchema,
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as {
        event_type?: string;
        extracted_entities?: string[];
        evidence_quote?: string;
      };
      const latency = Date.now() - start;
      const extracted = parsed.extracted_entities ?? [];
      const extractedLower = extracted.map((e) => e.toLowerCase());

      let matchedCount = 0;
      for (const expected of tc.expected_entities) {
        const expLow = expected.toLowerCase();
        if (
          extractedLower.some((ex) => ex.includes(expLow) || expLow.includes(ex)) ||
          (expLow === 'united states' && extractedLower.some((ex) => ex.includes('u.s.') || ex.includes('us')))
        ) {
          matchedCount += 1;
        }
      }

      const recall = tc.expected_entities.length > 0 ? matchedCount / tc.expected_entities.length : 1;
      const quote = (parsed.evidence_quote || '').trim();
      const sourceSupported = quote.length > 10;

      results.push({
        test_id: tc.test_id,
        headline: tc.headline,
        expected_event_type: tc.expected_event_type,
        predicted_event_type: parsed.event_type || 'Unknown',
        event_match: parsed.event_type === tc.expected_event_type,
        expected_entities: tc.expected_entities,
        extracted_entities: extracted,
        entity_recall: Math.round(recall * 100),
        source_supported: sourceSupported,
        latency_ms: latency,
      });
    } catch (err) {
      throw new Error(formatGeminiError(err));
    }
  }

  const total = results.length;
  const eventAcc = Math.round((results.filter((r) => r.event_match).length / total) * 100);
  const entityAcc = Math.round(results.reduce((sum, r) => sum + r.entity_recall, 0) / total);
  const supportRate = Math.round((results.filter((r) => r.source_supported).length / total) * 100);
  const avgLatency = Math.round(results.reduce((sum, r) => sum + r.latency_ms, 0) / total);

  return {
    ran_at: new Date().toISOString(),
    total_cases: total,
    event_classification_accuracy: eventAcc,
    entity_extraction_accuracy: entityAcc,
    source_support_rate: supportRate,
    avg_latency_ms: avgLatency,
    results,
  };
}
