import 'dotenv/config';
import express from 'express';
import JSZip from 'jszip';
import fs from 'node:fs';
import path from 'node:path';
import {
  db,
  getDashboardMetrics,
  insertArticleIfUnique,
  listAlerts,
  listArticles,
  listEvents,
  listPipelineRuns,
  listReports,
  listRssSources,
} from './server/db.ts';
import {
  analyzeArticleWithAI,
  analyzePendingArticles,
  collectRssFeeds,
  deepenReportWithWebGrounding,
  runEvaluationBenchmark,
} from './server/pipeline.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/overview', (_req, res) => {
    try {
      const metrics = getDashboardMetrics();
      const recentEvents = listEvents().slice(0, 5);
      const activeAlerts = listAlerts().filter((a) => a.acknowledged === 0).slice(0, 5);
      res.json({ metrics, recentEvents, activeAlerts });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load overview' });
    }
  });

  app.get('/api/articles', (req, res) => {
    try {
      const articles = listArticles({
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        category: typeof req.query.category === 'string' ? req.query.category : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        dateFrom: typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined,
      });
      res.json({ articles });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load articles' });
    }
  });

  app.post('/api/articles/ingest', async (req, res) => {
    try {
      const { title, content, source, source_url, category, published_date, autoAnalyze } = req.body ?? {};
      if (!title || typeof title !== 'string' || !content || typeof content !== 'string') {
        res.status(400).json({ error: 'Title and article content are required.' });
        return;
      }

      const safeUrl =
        typeof source_url === 'string' && source_url.trim().startsWith('http')
          ? source_url.trim()
          : `https://news.local/dispatch/${Date.now()}`;

      const result = insertArticleIfUnique({
        title,
        content,
        source: typeof source === 'string' && source.trim() ? source.trim() : 'Manual Dispatch',
        source_url: safeUrl,
        category: typeof category === 'string' && category.trim() ? category.trim() : 'General',
        published_date: typeof published_date === 'string' ? published_date : undefined,
      });

      if (result.duplicate || !result.article) {
        res.status(409).json({
          error: 'Duplicate article detected by deduplication hash/URL check.',
          duplicate: true,
        });
        return;
      }

      let analysis: { event_id: number; report_id: number; processing_time_ms: number } | null = null;
      if (autoAnalyze) {
        analysis = await analyzeArticleWithAI(result.article.article_id);
      }

      res.status(201).json({ article: result.article, analysis });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to ingest article' });
    }
  });

  app.post('/api/articles/:id/analyze', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid article ID.' });
      return;
    }
    try {
      const result = await analyzeArticleWithAI(id);
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'AI analysis failed' });
    }
  });

  app.get('/api/events', (req, res) => {
    try {
      const events = listEvents({
        eventType: typeof req.query.eventType === 'string' ? req.query.eventType : undefined,
        severity: typeof req.query.severity === 'string' ? req.query.severity : undefined,
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
      });
      res.json({ events });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load events' });
    }
  });

  app.get('/api/reports', (_req, res) => {
    try {
      const reports = listReports();
      res.json({ reports });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load reports' });
    }
  });

  app.post('/api/reports/:id/deepen', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid report ID.' });
      return;
    }
    try {
      const result = await deepenReportWithWebGrounding(id);
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to deepen report' });
    }
  });

  app.get('/api/alerts', (_req, res) => {
    try {
      res.json({ alerts: listAlerts() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load alerts' });
    }
  });

  app.post('/api/alerts/:id/acknowledge', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid alert ID.' });
      return;
    }
    try {
      db.prepare('UPDATE alerts SET acknowledged = 1 WHERE alert_id = ?').run(id);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update alert' });
    }
  });

  app.post('/api/alerts/acknowledge-all', (_req, res) => {
    try {
      db.prepare('UPDATE alerts SET acknowledged = 1').run();
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to clear alerts' });
    }
  });

  app.get('/api/sources', (_req, res) => {
    try {
      res.json({ sources: listRssSources() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load sources' });
    }
  });

  app.post('/api/sources', (req, res) => {
    try {
      const { name, url, category } = req.body ?? {};
      if (!name || !url || typeof name !== 'string' || typeof url !== 'string') {
        res.status(400).json({ error: 'Feed name and valid RSS URL are required.' });
        return;
      }
      if (!url.trim().startsWith('http://') && !url.trim().startsWith('https://')) {
        res.status(400).json({ error: 'RSS URL must start with http:// or https://' });
        return;
      }
      db.prepare(
        'INSERT INTO rss_sources (name, url, category, enabled) VALUES (?, ?, ?, 1)'
      ).run(name.trim(), url.trim(), typeof category === 'string' && category.trim() ? category.trim() : 'General');
      res.status(201).json({ sources: listRssSources() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Could not add RSS source' });
    }
  });

  app.patch('/api/sources/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid source ID.' });
      return;
    }
    try {
      const enabled = req.body?.enabled ? 1 : 0;
      db.prepare('UPDATE rss_sources SET enabled = ? WHERE source_id = ?').run(enabled, id);
      res.json({ sources: listRssSources() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update source' });
    }
  });

  app.get('/api/pipeline/runs', (_req, res) => {
    try {
      res.json({ runs: listPipelineRuns() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load pipeline runs' });
    }
  });

  app.post('/api/pipeline/collect', async (req, res) => {
    try {
      const maxPerFeed = Number(req.body?.maxPerFeed || 4);
      const autoAnalyzeLimit = Number(req.body?.autoAnalyzeLimit || 0);
      const collection = await collectRssFeeds(Math.min(Math.max(maxPerFeed, 1), 10));
      let analysis = null;
      if (autoAnalyzeLimit > 0) {
        analysis = await analyzePendingArticles(Math.min(autoAnalyzeLimit, 5));
      }
      res.json({ collection, analysis });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Collection failed' });
    }
  });

  app.post('/api/pipeline/analyze-pending', async (req, res) => {
    try {
      const limit = Number(req.body?.limit || 3);
      const result = await analyzePendingArticles(Math.min(Math.max(limit, 1), 6));
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Batch analysis failed' });
    }
  });

  app.post('/api/evaluation/run', async (_req, res) => {
    try {
      const summary = await runEvaluationBenchmark();
      res.json({ evaluation: summary });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Evaluation run failed' });
    }
  });

  app.get('/api/export/project-zip', async (_req, res) => {
    try {
      const zip = new JSZip();
      const rootDir = process.cwd();
      const rootFiles = [
        'README.md',
        'package.json',
        'tsconfig.json',
        'vite.config.ts',
        'index.html',
        'metadata.json',
        '.env.example',
        '.gitignore',
        'server.ts',
      ];

      for (const fileName of rootFiles) {
        const fullPath = path.join(rootDir, fileName);
        if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
          zip.file(fileName, fs.readFileSync(fullPath));
        }
      }

      const addFolderToZip = (dirName: string) => {
        const baseDir = path.join(rootDir, dirName);
        if (!fs.existsSync(baseDir)) return;
        const walk = (currentDir: string) => {
          for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
            const fullPath = path.join(currentDir, entry.name);
            const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');
            if (entry.isDirectory()) {
              if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git' || entry.name === 'data') {
                continue;
              }
              walk(fullPath);
            } else if (entry.isFile()) {
              zip.file(relPath, fs.readFileSync(fullPath));
            }
          }
        };
        walk(baseDir);
      };

      addFolderToZip('src');
      addFolderToZip('server');

      const buffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="real-time-ai-intelligence-engine.zip"'
      );
      res.send(buffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to generate project ZIP archive.',
      });
    }
  });

  if (!isProduction) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Real-Time AI Intelligence Engine listening on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
