import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  AlertRecord,
  Article,
  DashboardMetrics,
  EventRecord,
  ExtractedEntities,
  ImpactBreakdown,
  IntelligenceReport,
  PipelineRun,
  RssSource,
  SeverityLevel,
  SupportingSource,
} from '../src/types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'intelligence.sqlite');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS articles (
    article_id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    source TEXT NOT NULL,
    source_url TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL DEFAULT 'General',
    published_date TEXT NOT NULL,
    collected_date TEXT NOT NULL,
    content_hash TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'raw',
    error_message TEXT
  );

  CREATE TABLE IF NOT EXISTS events (
    event_id INTEGER PRIMARY KEY AUTOINCREMENT,
    article_id INTEGER NOT NULL,
    event_type TEXT NOT NULL,
    title TEXT NOT NULL,
    cause TEXT NOT NULL,
    description TEXT NOT NULL,
    location TEXT NOT NULL,
    severity TEXT NOT NULL,
    severity_evidence TEXT NOT NULL,
    entities_json TEXT NOT NULL,
    processing_time_ms INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (article_id) REFERENCES articles(article_id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS reports (
    report_id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL UNIQUE,
    event_title TEXT NOT NULL,
    executive_summary TEXT NOT NULL,
    what_happened TEXT NOT NULL,
    when_and_where TEXT NOT NULL,
    companies_and_industries TEXT NOT NULL,
    confirmed_developments_json TEXT NOT NULL,
    impact_analysis_json TEXT NOT NULL,
    supporting_sources_json TEXT NOT NULL,
    confidence_and_uncertainty TEXT NOT NULL,
    generated_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (event_id) REFERENCES events(event_id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS alerts (
    alert_id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL,
    alert_type TEXT NOT NULL,
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    severity TEXT NOT NULL,
    acknowledged INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (event_id) REFERENCES events(event_id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS rss_sources (
    source_id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    url TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    last_fetched_at TEXT
  );

  CREATE TABLE IF NOT EXISTS pipeline_runs (
    run_id INTEGER PRIMARY KEY AUTOINCREMENT,
    started_at TEXT NOT NULL,
    completed_at TEXT NOT NULL,
    articles_fetched INTEGER NOT NULL DEFAULT 0,
    duplicates_skipped INTEGER NOT NULL DEFAULT 0,
    events_detected INTEGER NOT NULL DEFAULT 0,
    reports_generated INTEGER NOT NULL DEFAULT 0,
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    avg_process_ms INTEGER NOT NULL DEFAULT 0,
    source_summary TEXT NOT NULL DEFAULT ''
  );
`);

export function computeContentHash(title: string, url: string): string {
  const normalized = `${title.trim().toLowerCase().replace(/\s+/g, ' ')}|${url.trim().toLowerCase()}`;
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

export function cleanArticleText(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeIsoDate(input?: string | null): string {
  if (!input) return new Date().toISOString();
  const parsed = new Date(input);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toISOString();
  }
  return parsed.toISOString();
}

function seedInitialData(): void {
  const sourceCount = Number(
    (db.prepare('SELECT COUNT(*) AS count FROM rss_sources').get() as { count: number })?.count ?? 0
  );

  if (sourceCount === 0) {
    const insertSource = db.prepare(
      'INSERT INTO rss_sources (name, url, category, enabled) VALUES (?, ?, ?, ?)'
    );
    const defaultFeeds: Array<[string, string, string, number]> = [
      ['BBC World News', 'https://feeds.bbci.co.uk/news/world/rss.xml', 'World & Geopolitics', 1],
      ['BBC Business', 'https://feeds.bbci.co.uk/news/business/rss.xml', 'Economy & Markets', 1],
      ['CNBC Top News', 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100003114', 'Business & Supply Chain', 1],
      ['UN News Global', 'https://news.un.org/feed/subscribe/en/news/all/rss.xml', 'Policy & Humanitarian', 1],
      ['USGS Earthquakes M4.5+', 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.atom', 'Natural Disasters', 1],
    ];
    for (const feed of defaultFeeds) {
      insertSource.run(...feed);
    }
  }

  const articleCount = Number(
    (db.prepare('SELECT COUNT(*) AS count FROM articles').get() as { count: number })?.count ?? 0
  );
  if (articleCount > 0) return;

  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000).toISOString();

  const insertArticle = db.prepare(`
    INSERT INTO articles (title, content, source, source_url, category, published_date, collected_date, content_hash, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const a1Url = 'https://www.bbc.com/news/business/port-rotterdam-weather-disruption';
  const a1Title = 'Severe storm surges halt container terminal operations at Port of Rotterdam';
  const a1 = insertArticle.run(
    a1Title,
    'High winds and severe North Sea storm surges forced container cranes to suspend operations across Maasvlakte terminals at the Port of Rotterdam for 18 hours, leaving more than 34 container vessels anchored offshore. Maersk and Hapag-Lloyd issued customer advisories warning of 3-to-5 day schedule delays on Northern European feeder routes carrying automotive components, refrigerated food exports, and industrial chemicals.',
    'BBC Business',
    a1Url,
    'Business & Supply Chain',
    hoursAgo(6),
    hoursAgo(5),
    computeContentHash(a1Title, a1Url),
    'analyzed'
  );

  const a2Url = 'https://www.cnbc.com/news/semiconductor-export-licensing-update';
  const a2Title = 'Commerce ministry tightens export licensing on advanced lithography components';
  const a2 = insertArticle.run(
    a2Title,
    'Trade regulators announced updated export licensing requirements covering extreme ultraviolet lithography maintenance parts and high-bandwidth memory packaging equipment effective next month. ASML and Tokyo Electron shares dipped 2.4% in early trading while downstream server manufacturers warned lead times for AI accelerator racks could stretch by four to six weeks as compliance reviews expand.',
    'CNBC Top News',
    a2Url,
    'Trade & Technology',
    hoursAgo(10),
    hoursAgo(9),
    computeContentHash(a2Title, a2Url),
    'analyzed'
  );

  const a3Url = 'https://news.un.org/en/story/panama-canal-reservoir-transit-caps';
  const a3Title = 'Drought lowers Gatun Lake levels, prompting fresh daily vessel transit caps at Panama Canal';
  const a3 = insertArticle.run(
    a3Title,
    'The Panama Canal Authority confirmed daily vessel transit slots will drop from 32 to 24 for Neopanamax and Panamax ships after below-average seasonal rainfall reduced Gatun Lake water reserves. Liquefied natural gas carriers and U.S. Gulf Coast grain exporters face week-long auction queues or costly rerouting around Cape Horn.',
    'UN News Global',
    a3Url,
    'World & Geopolitics',
    hoursAgo(14),
    hoursAgo(13),
    computeContentHash(a3Title, a3Url),
    'analyzed'
  );

  // One pending ("raw") article ready for immediate one-click AI testing by the user
  const a4Url = 'https://www.cnbc.com/news/chile-lithium-rail-corridor-strike';
  const a4Title = 'Rail freight strike in northern Chile slows lithium carbonate shipments to Antofagasta port';
  insertArticle.run(
    a4Title,
    'Unionized rail operators along the Atacama-to-Antofagasta corridor began a 48-hour walkout over shift safety rules, delaying railcars carrying processed lithium carbonate and copper cathodes. SQM and Albemarle stated buffer inventories at port warehouses cover roughly five days of export loadings, though battery cathode buyers in South Korea and Germany are monitoring vessel loading windows.',
    'CNBC Top News',
    a4Url,
    'Business & Supply Chain',
    hoursAgo(2),
    hoursAgo(1),
    computeContentHash(a4Title, a4Url),
    'raw'
  );

  const insertEvent = db.prepare(`
    INSERT INTO events (article_id, event_type, title, cause, description, location, severity, severity_evidence, entities_json, processing_time_ms, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const e1Entities: ExtractedEntities = {
    companies_mentioned: ['Maersk', 'Hapag-Lloyd'],
    companies_inferred: ['Rotterdam Maasvlakte Terminal Operators', 'European Automotive Tier-1 Suppliers'],
    countries_involved: ['Netherlands', 'Northern Europe'],
    industries: ['Maritime Shipping & Logistics', 'Automotive Manufacturing', 'Cold-Chain Food Exports', 'Industrial Chemicals'],
    commodities: ['Containerized Cargo', 'Automotive Components', 'Refrigerated Food', 'Industrial Chemicals'],
    explicit_notes: 'Maersk, Hapag-Lloyd, and Port of Rotterdam Maasvlakte terminals are directly named in the dispatch.',
    inferred_notes: 'European automotive assembly plants and perishable food exporters relying on Northern European feeder routes face knock-on schedule delays.',
  };

  const e1 = insertEvent.run(
    Number(a1.lastInsertRowid),
    'Shipping disruption',
    'Port of Rotterdam Crane Operations Suspended by North Sea Storm Surges',
    'Severe North Sea storm surges and high winds',
    'Container cranes across Maasvlakte terminals halted for 18 hours, leaving 34+ vessels anchored offshore and triggering 3-to-5 day feeder route delays.',
    'Port of Rotterdam, Netherlands',
    'High',
    '34 container vessels anchored offshore; carriers issued formal 3-to-5 day schedule delay advisories.',
    JSON.stringify(e1Entities),
    1180,
    hoursAgo(5)
  );

  const e2Entities: ExtractedEntities = {
    companies_mentioned: ['ASML', 'Tokyo Electron'],
    companies_inferred: ['TSMC', 'Cloud Server OEMs', 'High-Bandwidth Memory Producers'],
    countries_involved: ['United States', 'Netherlands', 'Japan'],
    industries: ['Semiconductor Equipment', 'AI Compute Hardware', 'Data Center Infrastructure'],
    commodities: ['EUV Lithography Components', 'High-Bandwidth Memory Packaging Equipment'],
    explicit_notes: 'ASML and Tokyo Electron are explicitly cited regarding equity reaction and lithography equipment scope.',
    inferred_notes: 'Downstream AI server assemblers and foundries dependent on HBM packaging and EUV servicing may experience extended lead times.',
  };

  const e2 = insertEvent.run(
    Number(a2.lastInsertRowid),
    'Trade restriction',
    'Expanded Export Licensing on EUV Lithography and HBM Packaging Tools',
    'Updated regulatory export licensing controls',
    'Commerce regulators tightened export licensing for EUV lithography spare parts and HBM packaging systems, extending compliance review timelines.',
    'Global / Semiconductor Supply Hubs',
    'High',
    'Server manufacturers projected 4-to-6 week lead time extensions; ASML and Tokyo Electron shares fell 2.4%.',
    JSON.stringify(e2Entities),
    1340,
    hoursAgo(9)
  );

  const e3Entities: ExtractedEntities = {
    companies_mentioned: ['Panama Canal Authority'],
    companies_inferred: ['U.S. Gulf Coast LNG Exporters', 'Agricultural Bulk Shippers'],
    countries_involved: ['Panama', 'United States'],
    industries: ['Maritime Transit', 'Liquefied Natural Gas', 'Agricultural Grain Exports'],
    commodities: ['Liquefied Natural Gas (LNG)', 'Grain'],
    explicit_notes: 'Panama Canal Authority, LNG carriers, and U.S. Gulf Coast grain exporters are explicitly referenced.',
    inferred_notes: 'Atlantic-to-Pacific container and bulk operators face higher bunker fuel costs if forced to reroute via Cape Horn.',
  };

  const e3 = insertEvent.run(
    Number(a3.lastInsertRowid),
    'Supply-chain disruption',
    'Gatun Lake Drought Cuts Daily Panama Canal Vessel Transits to 24',
    'Below-average seasonal rainfall lowering Gatun Lake water levels',
    'Daily transit slots reduced from 32 to 24 for Panamax and Neopanamax vessels, creating week-long auction queues and Cape Horn rerouting.',
    'Gatun Lake / Panama Canal, Panama',
    'Critical',
    '25% reduction in daily transit slots (32 to 24) with week-long vessel auction queues.',
    JSON.stringify(e3Entities),
    1290,
    hoursAgo(13)
  );

  const insertReport = db.prepare(`
    INSERT INTO reports (
      event_id, event_title, executive_summary, what_happened, when_and_where,
      companies_and_industries, confirmed_developments_json, impact_analysis_json,
      supporting_sources_json, confidence_and_uncertainty, generated_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const r1Impact: ImpactBreakdown = {
    confirmed_impact: [
      '18-hour suspension of container crane operations across Maasvlakte terminals at the Port of Rotterdam.',
      'Over 34 container vessels forced to anchor offshore awaiting berth windows.',
      'Maersk and Hapag-Lloyd issued 3-to-5 day delay advisories on Northern European feeder routes.',
    ],
    potential_impact: [
      'Just-in-time European automotive plants may experience component arrival slippage over the next 7 days.',
      'Refrigerated food exporters face heightened cold-storage dwell times and berth congestion once cranes resume.',
    ],
    speculative_possibilities: [
      'If secondary North Sea storm fronts arrive this week, backlog clearance could extend beyond 10 days and push spot feeder freight rates higher.',
    ],
    exposed_industries: ['Maritime Shipping & Logistics', 'Automotive Manufacturing', 'Cold-Chain Agriculture', 'Industrial Chemicals'],
    exposed_companies: ['Maersk', 'Hapag-Lloyd'],
    aggravating_factors: ['Continued North Sea high-wind advisories', 'Weekend rail and barge takeaway bottlenecks at Maasvlakte'],
  };

  const r1Sources: SupportingSource[] = [
    {
      title: a1Title,
      source: 'BBC Business',
      url: a1Url,
      published_date: hoursAgo(6),
    },
  ];

  insertReport.run(
    Number(e1.lastInsertRowid),
    'Intelligence Brief: Port of Rotterdam Storm Surge Disruption',
    'Severe North Sea storm surges suspended container crane operations at the Port of Rotterdam for 18 hours, stranding 34+ vessels offshore and prompting 3-to-5 day feeder delay advisories from Maersk and Hapag-Lloyd.',
    'High winds exceeded safe crane operating thresholds across Maasvlakte terminals, halting vessel loading and discharge. Carriers routed incoming feeder ships to offshore anchorages while issuing customer schedule alerts.',
    `Occurred approximately 6 hours prior to collection (${new Date(hoursAgo(6)).toUTCString()}) at the Port of Rotterdam Maasvlakte terminals, Netherlands.`,
    'Explicitly named carriers: Maersk and Hapag-Lloyd. Affected sectors include Maritime Shipping, Automotive Components, Refrigerated Food Exports, and Industrial Chemicals.',
    JSON.stringify([
      'Crane operations suspended for 18 hours across Maasvlakte terminals.',
      '34+ container ships anchored offshore.',
      '3-to-5 day schedule delays announced on Northern European feeder routes.',
    ]),
    JSON.stringify(r1Impact),
    JSON.stringify(r1Sources),
    'High confidence on terminal halt and carrier delay notices (directly corroborated by carrier advisories). Medium uncertainty on total inland backlog recovery duration pending weather clearance.',
    hoursAgo(5),
    hoursAgo(5)
  );

  const r2Impact: ImpactBreakdown = {
    confirmed_impact: [
      'New export licensing rules announced for EUV lithography spare parts and HBM packaging tools.',
      'ASML and Tokyo Electron equities declined 2.4% following the policy notice.',
    ],
    potential_impact: [
      'AI server manufacturers anticipate 4-to-6 week lead time extensions as compliance reviews scale up.',
      'Tighter spare-part approvals could slow routine maintenance cycles at overseas fabs.',
    ],
    speculative_possibilities: [
      'Equipment vendors may accelerate regional warehousing or alternative component qualification if licensing review queues lengthen.',
    ],
    exposed_industries: ['Semiconductor Equipment', 'AI Server Infrastructure', 'Cloud Data Centers'],
    exposed_companies: ['ASML', 'Tokyo Electron'],
    aggravating_factors: ['Existing HBM packaging capacity constraints', 'Multi-jurisdiction customs inspection backlogs'],
  };

  insertReport.run(
    Number(e2.lastInsertRowid),
    'Intelligence Brief: Semiconductor Lithography & HBM Export Licensing Update',
    'Regulators tightened export licensing requirements on EUV lithography maintenance parts and HBM packaging equipment, triggering a 2.4% equity drop for ASML and Tokyo Electron and warning flags for AI server delivery schedules.',
    'Trade regulators published expanded licensing mandates covering specialized lithography maintenance spares and high-bandwidth memory packaging equipment, scheduled to take effect next month.',
    `Announced within the past 10 hours (${new Date(hoursAgo(10)).toUTCString()}), impacting global semiconductor manufacturing hubs and OEM supply chains.`,
    'Explicitly named companies: ASML, Tokyo Electron. Inferred downstream exposure includes AI accelerator server assemblers and memory packaging houses.',
    JSON.stringify([
      'Expanded export licensing rules issued for EUV spare parts and HBM packaging equipment.',
      'ASML and Tokyo Electron shares fell 2.4% in early market reaction.',
      'Downstream server makers flagged potential 4-to-6 week lead time increases.',
    ]),
    JSON.stringify(r2Impact),
    JSON.stringify([
      {
        title: a2Title,
        source: 'CNBC Top News',
        url: a2Url,
        published_date: hoursAgo(10),
      },
    ]),
    'High confidence on regulatory announcement and immediate equity reaction. Moderate uncertainty on exact customs processing times once enforcement begins next month.',
    hoursAgo(9),
    hoursAgo(9)
  );

  const r3Impact: ImpactBreakdown = {
    confirmed_impact: [
      'Daily Panama Canal transit cap reduced from 32 to 24 vessels for Panamax and Neopanamax classes.',
      'Week-long auction queues formed for priority transit slots.',
    ],
    potential_impact: [
      'U.S. Gulf Coast LNG and grain exporters face higher voyage costs and multi-day delivery delays to Asian markets.',
      'Increased vessel diversions around Cape Horn will lengthen Atlantic-Pacific transit times by 10 to 14 days.',
    ],
    speculative_possibilities: [
      'Prolonged dry season anomalies could force further draft restrictions, reducing maximum cargo tonnage per container ship.',
    ],
    exposed_industries: ['Maritime Bulk & LNG Shipping', 'Energy Exports', 'Agricultural Commodities'],
    exposed_companies: ['Panama Canal Authority'],
    aggravating_factors: ['Below-average Gatun Lake rainfall trajectory', 'Peak seasonal LNG winter demand in East Asia'],
  };

  insertReport.run(
    Number(e3.lastInsertRowid),
    'Intelligence Brief: Panama Canal Drought Transit Restrictions',
    'Low water reserves in Gatun Lake forced the Panama Canal Authority to reduce daily vessel transits by 25% (from 32 to 24), creating week-long slot auctions and pushing LNG and grain exporters toward Cape Horn diversions.',
    'Following persistent rainfall deficits in the Gatun watershed, canal authorities implemented tighter daily booking limits for Panamax and Neopanamax traffic to conserve freshwater locks.',
    `Confirmed within the past 14 hours (${new Date(hoursAgo(14)).toUTCString()}) at Gatun Lake and Panama Canal lock complexes, Panama.`,
    'Directly involved: Panama Canal Authority, U.S. Gulf Coast grain exporters, and LNG maritime carriers.',
    JSON.stringify([
      'Daily vessel slots cut from 32 to 24.',
      'Auction wait times reached one week for unreserved ships.',
      'Carriers actively evaluating Cape Horn rerouting.',
    ]),
    JSON.stringify(r3Impact),
    JSON.stringify([
      {
        title: a3Title,
        source: 'UN News Global',
        url: a3Url,
        published_date: hoursAgo(14),
      },
    ]),
    'High confidence on transit cap numbers and reservoir cause. Uncertainty centers on regional precipitation recovery over the next 30 to 60 days.',
    hoursAgo(13),
    hoursAgo(13)
  );

  const insertAlert = db.prepare(`
    INSERT INTO alerts (event_id, alert_type, title, summary, severity, acknowledged, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  insertAlert.run(
    Number(e3.lastInsertRowid),
    'High Severity',
    'Critical Transit Cap: Panama Canal Daily Slots Reduced 25%',
    'Gatun Lake drought restrictions cut daily vessel transits from 32 to 24, impacting LNG and grain routes.',
    'Critical',
    0,
    hoursAgo(13)
  );
  insertAlert.run(
    Number(e1.lastInsertRowid),
    'High Severity',
    'Port of Rotterdam Terminal Suspension (34+ Vessels Delayed)',
    'North Sea storm surges suspended crane operations across Maasvlakte for 18 hours; 3-to-5 day feeder delays expected.',
    'High',
    0,
    hoursAgo(5)
  );
  insertAlert.run(
    Number(e2.lastInsertRowid),
    'New Event',
    'Semiconductor Export Licensing Tightened for EUV & HBM Tools',
    'New licensing controls may extend AI server manufacturing lead times by 4 to 6 weeks.',
    'High',
    0,
    hoursAgo(9)
  );

  db.prepare(`
    INSERT INTO pipeline_runs (started_at, completed_at, articles_fetched, duplicates_skipped, events_detected, reports_generated, failed_attempts, avg_process_ms, source_summary)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    hoursAgo(5),
    hoursAgo(5),
    4,
    1,
    3,
    3,
    0,
    1270,
    'Starter baseline dataset loaded (BBC Business, CNBC Top News, UN News Global)'
  );
}

seedInitialData();

export function listArticles(filters?: {
  q?: string;
  category?: string;
  status?: string;
  dateFrom?: string;
}): Article[] {
  const clauses: string[] = [];
  const params: unknown[] = [];

  if (filters?.q) {
    clauses.push('(LOWER(title) LIKE ? OR LOWER(content) LIKE ? OR LOWER(source) LIKE ?)');
    const q = `%${filters.q.toLowerCase()}%`;
    params.push(q, q, q);
  }
  if (filters?.category && filters.category !== 'All') {
    clauses.push('category = ?');
    params.push(filters.category);
  }
  if (filters?.status && filters.status !== 'All') {
    clauses.push('status = ?');
    params.push(filters.status);
  }
  if (filters?.dateFrom) {
    clauses.push('published_date >= ?');
    params.push(filters.dateFrom);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM articles ${where} ORDER BY published_date DESC, article_id DESC`)
    .all(...params);
  return rows as unknown as Article[];
}

export function getArticleById(articleId: number): Article | undefined {
  const row = db.prepare('SELECT * FROM articles WHERE article_id = ?').get(articleId);
  return row as unknown as Article | undefined;
}

export function insertArticleIfUnique(input: {
  title: string;
  content: string;
  source: string;
  source_url: string;
  category: string;
  published_date?: string;
}): { inserted: boolean; duplicate: boolean; article?: Article } {
  const cleanTitle = cleanArticleText(input.title);
  const cleanContent = cleanArticleText(input.content) || cleanTitle;
  const cleanUrl = input.source_url.trim();
  const hash = computeContentHash(cleanTitle, cleanUrl);
  const published = normalizeIsoDate(input.published_date);
  const collected = new Date().toISOString();

  const existing = db
    .prepare('SELECT article_id FROM articles WHERE content_hash = ? OR source_url = ?')
    .get(hash, cleanUrl);

  if (existing) {
    return { inserted: false, duplicate: true };
  }

  // Also check near-identical title from same source within database
  const normalizedTitle = cleanTitle.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
  if (normalizedTitle.length > 20) {
    const recentTitles = db
      .prepare('SELECT title FROM articles ORDER BY article_id DESC LIMIT 200')
      .all() as Array<{ title: string }>;
    const hasTitleMatch = recentTitles.some(
      (r) => r.title.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim() === normalizedTitle
    );
    if (hasTitleMatch) {
      return { inserted: false, duplicate: true };
    }
  }

  const res = db
    .prepare(
      `INSERT INTO articles (title, content, source, source_url, category, published_date, collected_date, content_hash, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'raw')`
    )
    .run(
      cleanTitle,
      cleanContent,
      input.source.trim(),
      cleanUrl,
      input.category || 'General',
      published,
      collected,
      hash
    );

  const created = getArticleById(Number(res.lastInsertRowid));
  return { inserted: true, duplicate: false, article: created };
}

export function listEvents(filters?: {
  eventType?: string;
  severity?: string;
  q?: string;
}): EventRecord[] {
  const clauses: string[] = [];
  const params: unknown[] = [];

  if (filters?.eventType && filters.eventType !== 'All') {
    clauses.push('e.event_type = ?');
    params.push(filters.eventType);
  }
  if (filters?.severity && filters.severity !== 'All') {
    clauses.push('e.severity = ?');
    params.push(filters.severity);
  }
  if (filters?.q) {
    clauses.push('(LOWER(e.title) LIKE ? OR LOWER(e.description) LIKE ? OR LOWER(e.location) LIKE ? OR LOWER(e.entities_json) LIKE ?)');
    const q = `%${filters.q.toLowerCase()}%`;
    params.push(q, q, q, q);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT e.*, a.title AS article_title, a.source AS article_source, a.source_url AS article_url, a.published_date,
              r.report_id AS report_id
       FROM events e
       JOIN articles a ON a.article_id = e.article_id
       LEFT JOIN reports r ON r.event_id = e.event_id
       ${where}
       ORDER BY e.created_at DESC, e.event_id DESC`
    )
    .all(...params);

  return rows.map((row) => ({
    event_id: Number(row.event_id),
    article_id: Number(row.article_id),
    event_type: row.event_type as EventRecord['event_type'],
    title: String(row.title),
    cause: String(row.cause),
    description: String(row.description),
    location: String(row.location),
    severity: row.severity as SeverityLevel,
    severity_evidence: String(row.severity_evidence),
    entities: JSON.parse(String(row.entities_json)) as ExtractedEntities,
    processing_time_ms: Number(row.processing_time_ms),
    created_at: String(row.created_at),
    article_title: String(row.article_title),
    article_source: String(row.article_source),
    article_url: String(row.article_url),
    published_date: String(row.published_date),
    report_id: row.report_id ? Number(row.report_id) : null,
  }));
}

export function listReports(): IntelligenceReport[] {
  const rows = db
    .prepare(
      `SELECT r.*, e.event_type, e.severity, e.location, e.entities_json
       FROM reports r
       JOIN events e ON e.event_id = r.event_id
       ORDER BY r.updated_at DESC, r.report_id DESC`
    )
    .all();

  return rows.map((row) => ({
    report_id: Number(row.report_id),
    event_id: Number(row.event_id),
    event_title: String(row.event_title),
    executive_summary: String(row.executive_summary),
    what_happened: String(row.what_happened),
    when_and_where: String(row.when_and_where),
    companies_and_industries: String(row.companies_and_industries),
    confirmed_developments: JSON.parse(String(row.confirmed_developments_json)) as string[],
    impact_analysis: JSON.parse(String(row.impact_analysis_json)) as ImpactBreakdown,
    supporting_sources: JSON.parse(String(row.supporting_sources_json)) as SupportingSource[],
    confidence_and_uncertainty: String(row.confidence_and_uncertainty),
    generated_at: String(row.generated_at),
    updated_at: String(row.updated_at),
    event_type: row.event_type as IntelligenceReport['event_type'],
    severity: row.severity as SeverityLevel,
    location: String(row.location),
    entities: JSON.parse(String(row.entities_json)) as ExtractedEntities,
  }));
}

export function listAlerts(): AlertRecord[] {
  const rows = db
    .prepare(
      `SELECT al.*, r.report_id AS report_id
       FROM alerts al
       LEFT JOIN reports r ON r.event_id = al.event_id
       ORDER BY al.acknowledged ASC, al.created_at DESC, al.alert_id DESC`
    )
    .all();

  return rows.map((r) => ({
    alert_id: Number(r.alert_id),
    event_id: Number(r.event_id),
    alert_type: r.alert_type as AlertRecord['alert_type'],
    title: String(r.title),
    summary: String(r.summary),
    severity: r.severity as SeverityLevel,
    acknowledged: Number(r.acknowledged),
    created_at: String(r.created_at),
    report_id: r.report_id ? Number(r.report_id) : null,
  }));
}

export function listRssSources(): RssSource[] {
  return db.prepare('SELECT * FROM rss_sources ORDER BY source_id ASC').all() as unknown as RssSource[];
}

export function listPipelineRuns(): PipelineRun[] {
  return db.prepare('SELECT * FROM pipeline_runs ORDER BY run_id DESC LIMIT 15').all() as unknown as PipelineRun[];
}

export function getDashboardMetrics(): DashboardMetrics {
  const articleStats = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status = 'analyzed' THEN 1 ELSE 0 END) AS analyzed,
         SUM(CASE WHEN status = 'raw' THEN 1 ELSE 0 END) AS pending,
         SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed
       FROM articles`
    )
    .get() as Record<string, number>;

  const totalEvents = Number(
    (db.prepare('SELECT COUNT(*) AS count FROM events').get() as { count: number })?.count ?? 0
  );
  const totalReports = Number(
    (db.prepare('SELECT COUNT(*) AS count FROM reports').get() as { count: number })?.count ?? 0
  );
  const unacknowledgedAlerts = Number(
    (db.prepare('SELECT COUNT(*) AS count FROM alerts WHERE acknowledged = 0').get() as { count: number })?.count ?? 0
  );
  const dupStats = db
    .prepare('SELECT COALESCE(SUM(duplicates_skipped), 0) AS total_dups FROM pipeline_runs')
    .get() as { total_dups: number };
  const avgProc = db
    .prepare('SELECT COALESCE(AVG(NULLIF(processing_time_ms, 0)), 0) AS avg_ms FROM events')
    .get() as { avg_ms: number };

  const eventsByCategory = db
    .prepare('SELECT event_type AS category, COUNT(*) AS count FROM events GROUP BY event_type ORDER BY count DESC')
    .all() as Array<{ category: string; count: number }>;

  const eventsBySeverity = db
    .prepare('SELECT severity, COUNT(*) AS count FROM events GROUP BY severity')
    .all() as Array<{ severity: SeverityLevel; count: number }>;

  const latestRun = db
    .prepare('SELECT * FROM pipeline_runs ORDER BY run_id DESC LIMIT 1')
    .get() as unknown as PipelineRun | undefined;

  return {
    total_articles: Number(articleStats?.total ?? 0),
    analyzed_articles: Number(articleStats?.analyzed ?? 0),
    pending_articles: Number(articleStats?.pending ?? 0),
    failed_articles: Number(articleStats?.failed ?? 0),
    total_events: totalEvents,
    total_reports: totalReports,
    unacknowledged_alerts: unacknowledgedAlerts,
    total_duplicates_skipped: Number(dupStats?.total_dups ?? 0),
    avg_processing_ms: Math.round(Number(avgProc?.avg_ms ?? 0)),
    events_by_category: eventsByCategory.map((r) => ({ category: r.category, count: Number(r.count) })),
    events_by_severity: eventsBySeverity.map((r) => ({ severity: r.severity, count: Number(r.count) })),
    latest_run: latestRun ?? null,
  };
}
