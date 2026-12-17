import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const websiteRoot = path.resolve(__dirname, '..', 'website');
const port = 4321;

const ALLOWED_HOSTS = new Set([
  'generativelanguage.googleapis.com',
  'api.groq.com',
  'openrouter.ai',
  'api.sambanovacloud.com',
  'api.cerebras.ai',
  'integrate.api.nvidia.com',
  'api.cohere.ai',
  'trends.google.com',
  'suggestqueries.google.com',
  'www.reddit.com',
  'dev.to',
  'api.github.com',
  'ipwho.is',
]);

const ALLOWED_SITE_FILES = {
  'data/posts.json': path.join(websiteRoot, 'data', 'posts.json'),
  'data/site-config.json': path.join(websiteRoot, 'data', 'site-config.json'),
  'data/analytics.json': path.join(websiteRoot, 'data', 'analytics.json'),
  'data/inbox.json': path.join(websiteRoot, 'data', 'inbox.json'),
  'sitemap.xml': path.join(websiteRoot, 'sitemap.xml'),
  'robots.txt': path.join(websiteRoot, 'robots.txt'),
  'ads.txt': path.join(websiteRoot, 'ads.txt'),
};

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function serveStaticFile(baseDir, relPath, res) {
  const safeRel = relPath === '' || relPath === '/' ? 'index.html' : relPath.replace(/^\/+/, '');
  const filePath = path.resolve(baseDir, safeRel);
  if (!filePath.startsWith(baseDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': mimeTypes[ext] || 'application/octet-stream',
    'Cache-Control': 'no-store',
  });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const parsedReqUrl = new URL(req.url || '/', `http://127.0.0.1:${port}`);
  const cleanUrl = parsedReqUrl.pathname;

  if (cleanUrl === '/api/proxy' && req.method === 'POST') {
    try {
      const raw = await readRequestBody(req);
      const { url, method = 'POST', headers = {}, body } = JSON.parse(raw);
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsed.hostname)) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'Blocked host in local proxy.' } }));
        return;
      }
      const fwdHeaders = { 'User-Agent': 'GigForgeStudio/2.0', ...headers };
      const upstream = await fetch(parsed.toString(), {
        method,
        headers: fwdHeaders,
        body: body != null && method !== 'GET' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
      });
      const text = await upstream.text();
      res.writeHead(upstream.status, {
        'Content-Type': upstream.headers.get('content-type') || 'application/json; charset=utf-8',
      });
      res.end(text);
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { message: err?.message || 'Local proxy error' } }));
    }
    return;
  }

  if (cleanUrl === '/api/site/files') {
    if (req.method === 'GET') {
      const name = parsedReqUrl.searchParams.get('name') || '';
      const target = ALLOWED_SITE_FILES[name];
      if (!target || !fs.existsSync(target)) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'Unknown or missing site file.' } }));
        return;
      }
      const ext = path.extname(target).toLowerCase();
      res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      fs.createReadStream(target).pipe(res);
      return;
    }
    if (req.method === 'POST') {
      try {
        const raw = await readRequestBody(req);
        const { file, content } = JSON.parse(raw);
        const target = ALLOWED_SITE_FILES[file];
        if (!target) {
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: { message: 'Disallowed site file path.' } }));
          return;
        }
        fs.mkdirSync(path.dirname(target), { recursive: true });
        const str = typeof content === 'string' ? content : JSON.stringify(content, null, 2);
        fs.writeFileSync(target, str, 'utf8');
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, file }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: err?.message || 'Write failed' } }));
      }
      return;
    }
  }

  if (cleanUrl === '/site') {
    res.writeHead(302, { Location: '/site/' });
    res.end();
    return;
  }

  if (cleanUrl.startsWith('/site/')) {
    const rel = cleanUrl.slice('/site/'.length);
    serveStaticFile(websiteRoot, rel, res);
    return;
  }

  serveStaticFile(__dirname, cleanUrl, res);
});

server.listen(port, '127.0.0.1', () => {
  console.log(`GigForge Desktop Tool running at http://127.0.0.1:${port}/`);
  console.log(`Live Website Preview at http://127.0.0.1:${port}/site/`);
});
