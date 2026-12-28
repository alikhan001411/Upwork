// Cloudflare Worker for KhanScale Pulse: Static Assets + Shared Global Inbox/Analytics + Article-Grounded Human AI Agent
// Bind an optional free KV namespace named `SITE_KV` and set `GROQ_API_KEY` or `GEMINI_API_KEY` in Cloudflare Worker Variables & Secrets.

const MEMORY_STORE = {
  analytics: { totalViews: 0, uniqueVisitors: 0, countries: {}, cities: {}, sources: {}, pageViews: {}, recentVisits: [] },
  inbox: { comments: [], messages: [], subscribers: [] },
};

function jsonRes(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Creator-Pin',
      ...extraHeaders,
    },
  });
}

function authJsonRes(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
      ...extraHeaders,
    },
  });
}

function safeEqual(a, b) {
  const sa = String(a ?? '');
  const sb = String(b ?? '');
  if (!sa || !sb) return false;
  const maxLen = Math.max(sa.length, sb.length);
  let diff = sa.length ^ sb.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (sa.charCodeAt(i % sa.length) ^ sb.charCodeAt(i % sb.length));
  }
  return diff === 0;
}

function checkCreatorAuth(request, env) {
  const expected = String(env.CREATOR_PIN || '').trim();
  if (!expected) {
    return authJsonRes({ error: 'Server security setup pending: add CREATOR_PIN in Cloudflare Worker Secrets.' }, 503);
  }
  const provided = String(request.headers.get('X-Creator-Pin') || '').trim();
  if (!safeEqual(provided, expected)) {
    return authJsonRes({ error: 'Unauthorized: invalid Creator PIN.' }, 401);
  }
  return null;
}

const CREATOR_CONSOLE_HTML = `
  <div id="creator-cloud-status" class="side-card" style="margin-bottom:16px"></div>
  <div id="analytics-kpis" class="kpi-grid"></div>
  <div class="analytics-panels">
    <div class="side-card">
      <h3>Visitors by Country</h3>
      <div id="countries-list" class="bar-list"></div>
    </div>
    <div class="side-card">
      <h3>Top Cities &amp; Sources</h3>
      <div id="cities-sources-list" class="bar-list"></div>
    </div>
  </div>
  <div class="side-card" style="margin-top:16px">
    <h3>Recent Visitor Activity</h3>
    <div id="recent-visits-list" class="visits-table"></div>
  </div>

  <div class="side-card" style="margin-top:16px">
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px">
      <div>
        <h3 style="margin:0">Reader Comments, Messages &amp; Subscribers</h3>
        <p class="muted" style="margin:4px 0 0;font-size:0.86rem">Every visitor comment, contact form inquiry, and email subscriber appears here.</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn-outline" id="btn-cr-refresh-inbox">Refresh Inbox</button>
        <button type="button" class="btn-accent" id="btn-cr-autoreply-all">Auto-Reply Pending (Human Agent)</button>
      </div>
    </div>
    <div id="cr-inbox-status" class="mini-note" style="margin-bottom:10px"></div>
    <div class="analytics-panels">
      <div class="side-card">
        <h4>Reader Comments (<span id="cr-comments-count">0</span>)</h4>
        <div id="cr-comments-list" class="visits-table"></div>
      </div>
      <div class="side-card">
        <h4>Contact Messages (<span id="cr-messages-count">0</span>)</h4>
        <div id="cr-messages-list" class="visits-table"></div>
      </div>
    </div>
    <div class="side-card" style="margin-top:12px">
      <h4>Newsletter Subscribers (<span id="cr-subs-count">0</span>)</h4>
      <div id="cr-subscribers-list" class="cat-bar" style="margin:8px 0 0"></div>
    </div>
  </div>

  <div class="side-card" style="margin-top:16px">
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:8px">
      <div>
        <h3 style="margin:0">Quick Article Publisher &amp; Quality Review Gate</h3>
        <p class="muted" style="margin:4px 0 0;font-size:0.86rem">Enter your AI key + GitHub Token below for this browser session. Every new article is <strong>auto-checked (0–85 automated + 15 human fact-check)</strong> before publishing live.</p>
      </div>
    </div>
    <form id="creator-publish-form" class="stack-form">
      <div class="contact-grid">
        <div>
          <label for="cr-ai-key">Free AI Key (Groq, Gemini, OpenRouter or Cerebras)</label>
          <input id="cr-ai-key" type="password" autocomplete="off" placeholder="Enter key for drafting..." />
        </div>
        <div>
          <label for="cr-gh-token">GitHub Personal Access Token</label>
          <input id="cr-gh-token" type="password" autocomplete="off" placeholder="Enter token for publishing..." />
        </div>
      </div>
      <div class="contact-grid">
        <div>
          <label for="cr-category">1. Pick Category (auto-title matches this)</label>
          <select id="cr-category" style="width:100%;padding:10px;border-radius:10px;border:1px solid var(--border);background:var(--bg);color:var(--text)"></select>
        </div>
        <div>
          <label for="cr-gh-repo">GitHub Repo (owner/repo)</label>
          <input id="cr-gh-repo" type="text" placeholder="alikhan001411/Upwork" />
        </div>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;padding:12px;border:1px solid var(--border);border-radius:10px;background:var(--surface-2)">
        <button type="button" class="btn-accent" id="btn-cr-oneclick-trend">1-Click Auto-Find Title &amp; Draft</button>
        <button type="button" class="btn-outline" id="btn-cr-scan-trends">Show Trending Titles for Category</button>
      </div>
      <div id="cr-trend-chips" class="trend-chips-wrap"></div>

      <label for="cr-topic">Article Topic (Optional — leave blank to auto-find a fresh trending title)</label>
      <input id="cr-topic" type="text" placeholder="Leave blank for auto-trending title, or type your own..." />
      <div class="contact-grid">
        <div>
          <label for="cr-cover-theme">Article Cover Picture</label>
          <select id="cr-cover-theme" style="width:100%;padding:10px;border-radius:10px;border:1px solid var(--border);background:var(--bg);color:var(--text)">
            <option value="auto">Auto-Match Realistic Photo to Title (Recommended — 15 Photos)</option>
            <option value="inbox-email">Email Inbox, Labels &amp; Filters</option>
            <option value="calendar-focus">Weekly Planning &amp; Deep Focus</option>
            <option value="freelance-invoice">Freelance Proposals &amp; Invoicing</option>
            <option value="digital-marketing">Newsletter &amp; Digital Marketing Growth</option>
            <option value="privacy-security">Online Privacy, Passwords &amp; Backups</option>
            <option value="content-writing">Editorial Writing &amp; Research</option>
            <option value="freelance-client">Freelancer &amp; Client Desk</option>
            <option value="student-study">Student Study &amp; Research</option>
            <option value="ecommerce-support">Online Store &amp; Support</option>
            <option value="developer-workflow">Automation &amp; SaaS Workflow</option>
            <option value="ai-security">AI Security &amp; Privacy</option>
            <option value="online-business">Online Business &amp; SEO Growth</option>
            <option value="productivity">Meetings, Notes &amp; Productivity</option>
            <option value="tech-guides">Tech Hardware &amp; Software Guides</option>
            <option value="ai-automation">General AI &amp; Neural Automation</option>
          </select>
        </div>
        <div>
          <label for="cr-image-url">Or Paste Custom Image URL (optional)</label>
          <input id="cr-image-url" type="url" placeholder="https://... (overrides auto-match)" />
        </div>
      </div>
      <label for="cr-manual-body">Manual Article Content (only needed if AI Key is blank)</label>
      <textarea id="cr-manual-body" rows="4" placeholder="## Heading&#10;Write your guide here if drafting without an AI key..."></textarea>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <button type="submit" class="btn-accent" id="btn-cr-publish">Generate Draft &amp; Run Quality Check</button>
        <button type="button" class="btn-outline" id="btn-cr-lock">Lock Console</button>
      </div>
      <div id="cr-pub-status" class="mini-note"></div>
    </form>

    <div id="cr-draft-review" class="draft-review-card hidden" aria-live="polite">
      <div class="draft-review-header">
        <div>
          <h4 style="margin:0">Review &amp; Edit Draft Before Publishing</h4>
          <p class="muted" style="margin:2px 0 0;font-size:0.82rem">Automated checks cover up to <strong>85 pts</strong> (structure, math, dates, duplicates, sources). Human fact-check covers the final <strong>15 pts</strong> — formatting alone never scores 100/100.</p>
        </div>
        <span id="qc-score-badge" class="qc-score-badge warn">Auto: -- / 85 · Human: 0 / 15</span>
      </div>
      <ul id="qc-checks-list" class="qc-checks-list"></ul>
      <div class="human-verify-box">
        <strong>Requires Human Fact-Check (+15 pts total)</strong>
        <label class="hv-check"><input type="checkbox" id="hv-tools" /> <span>I verified tool free-tier limits, pricing, dates, and UI steps against official sites.</span></label>
        <label class="hv-check"><input type="checkbox" id="hv-claims" /> <span>I verified statistics/claims (no invented numbers, guaranteed rankings, or AdSense guarantees).</span></label>
        <label class="hv-check"><input type="checkbox" id="hv-image" /> <span>I read the full draft for clarity and confirmed the cover image fits this topic.</span></label>
      </div>
      <div id="qc-links-status" class="mini-note" style="margin-bottom:10px"></div>
      <div class="stack-form">
        <label for="cr-rev-title">Article Title</label>
        <input id="cr-rev-title" type="text" />
        <label for="cr-rev-meta">Meta Description <span id="cr-rev-meta-count" class="muted" style="font-weight:500"></span></label>
        <input id="cr-rev-meta" type="text" />
        <label for="cr-rev-summary">Short Summary</label>
        <textarea id="cr-rev-summary" rows="2"></textarea>
        <label for="cr-rev-body">Article Content (Markdown — editable)</label>
        <textarea id="cr-rev-body" rows="12" style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:0.82rem"></textarea>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:4px">
          <button type="button" class="btn-accent" id="btn-cr-approve-publish">Approve &amp; Publish Live</button>
          <button type="button" class="btn-outline" id="btn-cr-recheck">Re-Check Quality Score</button>
          <button type="button" class="btn-outline" id="btn-cr-check-links">Check External Links</button>
          <button type="button" class="btn-outline" id="btn-cr-discard-draft">Discard Draft</button>
        </div>
      </div>
    </div>
  </div>

  <div class="side-card" style="margin-top:16px">
    <h3 style="margin-bottom:6px">Search Engine Indexing &amp; Subscriber Digest</h3>
    <p class="muted" style="font-size:0.86rem;margin:0 0 12px">Notify Bing/DuckDuckGo/Yandex instantly when you publish, copy your Sitemap for Google Search Console, or generate this week's subscriber newsletter.</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap">
      <button type="button" class="btn-accent" id="btn-cr-ping-seo">Ping Search Engines (IndexNow)</button>
      <button type="button" class="btn-outline" id="btn-cr-copy-sitemap">Copy Sitemap URL</button>
      <a class="btn-outline" style="text-decoration:none" href="https://search.google.com/search-console" target="_blank" rel="noopener">Open Google Search Console &rarr;</a>
      <a class="btn-outline" style="text-decoration:none" href="https://www.bing.com/webmasters" target="_blank" rel="noopener">Open Bing Webmasters &rarr;</a>
      <button type="button" class="btn-outline" id="btn-cr-prepare-digest">Prepare Subscriber Newsletter</button>
    </div>
    <div id="cr-seo-status" class="mini-note" style="margin-top:8px"></div>
    <textarea id="cr-digest-output" class="hidden" rows="6" style="margin-top:10px" readonly></textarea>
  </div>
`;

async function kvGetJson(env, key, fallback) {
  if (env.SITE_KV) {
    try {
      const raw = await env.SITE_KV.get(key);
      if (raw) return JSON.parse(raw);
    } catch { /* fallback below */ }
  }
  return structuredClone(MEMORY_STORE[key] ?? fallback);
}

async function kvPutJson(env, key, value) {
  MEMORY_STORE[key] = value;
  if (env.SITE_KV) {
    try {
      await env.SITE_KV.put(key, JSON.stringify(value));
      return true;
    } catch { /* ignore */ }
  }
  return false;
}

async function loadStaticText(env, origin, assetPath, fallback = '') {
  if (!env.ASSETS) return fallback;
  try {
    const res = await env.ASSETS.fetch(new Request(new URL(assetPath, origin).toString()));
    if (res.ok) return await res.text();
  } catch { /* ignore */ }
  return fallback;
}

async function loadStaticJson(env, origin, assetPath, fallback) {
  if (!env.ASSETS) return fallback;
  try {
    const res = await env.ASSETS.fetch(new Request(new URL(assetPath, origin).toString()));
    if (res.ok) return await res.json();
  } catch { /* ignore */ }
  return fallback;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const INDEXNOW_KEY = 'khanscale9f4e2a8c1b7d3e6f';

function sanitizeUrlSsr(rawUrl) {
  const clean = String(rawUrl || '').trim();
  if (/^https?:\/\/[^\s"'<>]+$/i.test(clean)) return clean;
  if (/^\/[a-zA-Z0-9\-_/.?=&%#]*$/.test(clean)) return clean;
  return '';
}

const COVER_THEMES_SSR = {
  'inbox-email': 'cover-inbox-email.jpg',
  'calendar-focus': 'cover-calendar-focus.jpg',
  'freelance-invoice': 'cover-freelance-invoice.jpg',
  'digital-marketing': 'cover-digital-marketing.jpg',
  'privacy-security': 'cover-privacy-security.jpg',
  'content-writing': 'cover-content-writing.jpg',
  'ai-security': 'cover-ai-security.jpg',
  'student-study': 'cover-student-study.jpg',
  'freelance-client': 'cover-freelance-client.jpg',
  'ecommerce-support': 'cover-ecommerce-support.jpg',
  'developer-workflow': 'cover-developer-workflow.jpg',
  'online-business': 'cover-online-business.jpg',
  'productivity': 'cover-productivity.jpg',
  'tech-guides': 'cover-tech-guides.jpg',
  'ai-automation': 'cover-ai-automation.jpg',
};

const COVER_THEME_LABELS_SSR = {
  'inbox-email': 'Email Inbox, Labels & Filters',
  'calendar-focus': 'Weekly Planning & Deep Focus',
  'freelance-invoice': 'Freelance Proposals & Invoicing',
  'digital-marketing': 'Newsletter & Digital Marketing Growth',
  'privacy-security': 'Online Privacy, Passwords & Backups',
  'content-writing': 'Editorial Writing & Research',
  'ai-security': 'AI Security & Provenance',
  'student-study': 'Student Research & Study Workspace',
  'freelance-client': 'Solo Freelancer Client Desk',
  'ecommerce-support': 'Online Store & Support Operations',
  'developer-workflow': 'Automation Pipeline & SaaS Stack',
  'online-business': 'Digital Business & SEO Growth',
  'productivity': 'Meeting Notes & Deep Focus',
  'tech-guides': 'Practical Tech & Cloud Setup',
  'ai-automation': 'AI Systems & Smart Workflows',
};

function getCoverThemeIdSsr(post) {
  const explicit = String(post?.coverTheme || '').trim().toLowerCase();
  if (explicit && COVER_THEMES_SSR[explicit]) return explicit;
  const titleSlug = `${post?.title || ''} ${post?.slug || ''} ${(post?.keywords || []).join(' ')} ${post?.summary || ''}`.toLowerCase();
  const cat = String(post?.category || '').toLowerCase();

  if (/\b(gmail|inbox zero|inbox|email filters?|email labels?|email organization|email cleanup|outlook|mail triage)\b/.test(titleSlug)) return 'inbox-email';
  if (/\b(synthid|watermark|provenance|deepfake|ai detect\w*|guardrails?|hallucinat\w*)\b/.test(titleSlug)) return 'ai-security';
  if (/\b(passwords?|2fa|two[- ]factor|passkeys?|backups?|vpn|encrypt\w*|phishing|cyber\w*|data privacy|account security|privacy)\b/.test(titleSlug)) return 'privacy-security';
  if (/\b(students?|college|university|study|studying|exams?|academic|homework|campus|scholarships?|notebooklm|flashcards?)\b/.test(titleSlug)) return 'student-study';
  if (/\b(stores?|shopify|ecommerce|e-commerce|customer support|support tickets?|buyers?|retail|carts?|woocommerce)\b/.test(titleSlug)) return 'ecommerce-support';
  if (/\b(invoices?|invoicing|proposals?|contracts?|billing|scope creep|retainers?|payments?|bookkeep\w*)\b/.test(titleSlug)) return 'freelance-invoice';
  if (/\b(calendar|time[- ]block\w*|weekly plan\w*|deep focus|distract\w*|pomodoro|blocker|habits?|morning routine|focus)\b/.test(titleSlug)) return 'calendar-focus';
  if (/\b(digital marketing|email marketing|email lists?|newsletters?|subscribers?|social media|audience|campaigns?|traffic|funnel|landing page)\b/.test(titleSlug)) return 'digital-marketing';
  if (/\b(seo|search signals?|adsense|monetiz\w*|blog growth|organic|affiliate|side hustle|digital products?)\b/.test(titleSlug)) return 'online-business';
  if (/\b(writing|outlines?|editing|proofread\w*|blog(?:ging)?|content briefs?|copywrit\w*|storytelling)\b/.test(titleSlug)) return 'content-writing';
  if (/\b(freelanc\w*|upwork|fiverr|solo|clients?|agenc(?:y|ies)|onboarding)\b/.test(titleSlug)) return 'freelance-client';
  if (/\b(meetings?|notes|hours|schedules?|time[- ]sav\w*|admin|task board|trello|notion|checklists?)\b/.test(titleSlug)) return 'productivity';
  if (/\b(zapier|make\.com|pipelines?|apis?|webhooks?|developers?|coding|software|n8n|scripts?)\b/.test(titleSlug)) return 'developer-workflow';

  if (cat.includes('marketing')) return 'digital-marketing';
  if (cat.includes('freelanc')) return 'freelance-invoice';
  if (cat.includes('business')) return 'online-business';
  if (cat.includes('productiv')) return 'calendar-focus';
  if (cat.includes('tech')) return 'tech-guides';
  if (cat.includes('ai')) return 'ai-automation';

  const pool = Object.keys(COVER_THEMES_SSR);
  const key = String(post?.slug || post?.title || 'guide');
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = ((hash << 5) - hash + key.charCodeAt(i)) | 0;
  return pool[Math.abs(hash) % pool.length];
}

function getCoverImagePathSsr(post) {
  const custom = sanitizeUrlSsr(post?.coverImage);
  if (custom) return custom;
  const themeId = getCoverThemeIdSsr(post);
  return `/assets/${COVER_THEMES_SSR[themeId] || 'cover-ai-automation.jpg'}`;
}

function getCoverThemeLabelSsr(coverPath, post) {
  const clean = String(coverPath || '').toLowerCase();
  for (const [id, file] of Object.entries(COVER_THEMES_SSR)) {
    if (clean.includes(file)) return COVER_THEME_LABELS_SSR[id];
  }
  return COVER_THEME_LABELS_SSR[getCoverThemeIdSsr(post)] || 'Editorial Concept';
}

function buildArticleBlueprintFigureSsr(post, toc = []) {
  const wfMatch = String(post?.bodyMarkdown || '').match(/\[workflow:\s*([^\]]+)\]/i);
  let steps = wfMatch
    ? wfMatch[1].split(/\s*(?:->|→)\s*/).map((s) => s.trim()).filter(Boolean)
    : [];
  if (steps.length < 3) {
    steps = (toc || []).map((t) => String(t.text || '').replace(/&[a-z]+;/gi, ' ').trim()).filter(Boolean);
  }
  if (steps.length < 2) return '';
  const nodes = steps.slice(0, 4);
  const rawHex = String(post?.coverColor || '#0f766e').trim();
  const accent = /^#[0-9a-fA-F]{3,8}$/.test(rawHex) ? rawHex : '#0f766e';
  const titleShort = String(post?.title || 'Practical Guide').slice(0, 62);
  const boxes = nodes.map((label, i) => {
    const x = 24 + i * 190;
    const short = label.length > 21 ? label.slice(0, 19).trim() + '..' : label;
    return `
      ${i > 0 ? `<path d="M${x - 16} 118 L${x - 4} 118" stroke="${accent}" stroke-width="2.5" stroke-linecap="round"/><polygon points="${x - 6},113 ${x + 1},118 ${x - 6},123" fill="${accent}"/>` : ''}
      <rect x="${x}" y="82" width="170" height="74" rx="10" fill="#18212b" stroke="${accent}" stroke-opacity="0.55" stroke-width="1.5"/>
      <text x="${x + 14}" y="103" fill="${accent}" font-size="10.5" font-weight="700" font-family="system-ui,sans-serif">STAGE 0${i + 1}</text>
      <text x="${x + 14}" y="128" fill="#f8fafc" font-size="12.5" font-weight="600" font-family="system-ui,sans-serif">${escapeHtml(short)}</text>
    `;
  }).join('');

  const stepListHtml = nodes.map((label, i) =>
    `<li><span class="bp-num">0${i + 1}</span><span class="bp-label">${escapeHtml(label)}</span></li>`
  ).join('');

  return `
    <figure class="article-blueprint-figure">
      <svg viewBox="0 0 800 185" role="img" aria-label="Visual workflow blueprint for ${escapeHtml(post?.title || 'article')}">
        <rect width="800" height="185" rx="12" fill="#0f172a"/>
        <rect x="18" y="16" width="130" height="22" rx="11" fill="${accent}" fill-opacity="0.22"/>
        <text x="30" y="31" fill="${accent}" font-size="11" font-weight="700" font-family="system-ui,sans-serif">${escapeHtml((post?.category || 'GUIDE').toUpperCase().slice(0, 18))}</text>
        <text x="162" y="31" fill="#e2e8f0" font-size="13" font-weight="700" font-family="system-ui,sans-serif">${escapeHtml(titleShort)}</text>
        <line x1="18" y1="52" x2="782" y2="52" stroke="#334155" stroke-width="1"/>
        ${boxes}
      </svg>
      <ol class="blueprint-steps" aria-label="Workflow steps summary">${stepListHtml}</ol>
      <figcaption>Visual Guide Map &bull; ${escapeHtml(post?.title || 'Workflow Overview')}</figcaption>
    </figure>
  `;
}

function formatInlineSsr(s) {
  return s
    .replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/)[^\s)]+)\)/g, (_, label, url) => {
      const safe = sanitizeUrlSsr(url);
      if (!safe) return label;
      const ext = safe.startsWith('http') ? ' target="_blank" rel="noopener"' : '';
      return `<a href="${safe}"${ext} style="color:var(--accent);font-weight:600">${label}</a>`;
    })
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*]+?)\*(?=$|[\s.,;:!?)]|&)/g, '$1<em>$2</em>');
}

function parseTableCellsSsr(row) {
  return row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
}

function renderMarkdownWithTocSsr(md) {
  const lines = escapeHtml(md || '').split('\n');
  let html = '';
  let listTag = '';
  const toc = [];
  let secIdx = 0;

  const closeList = () => {
    if (listTag) {
      html += `</${listTag}>`;
      listTag = '';
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    const wfMatch = line.match(/^\[workflow:\s*(.+)\]$/i);
    if (wfMatch) {
      closeList();
      const steps = wfMatch[1].split(/\s*(?:-&gt;|&rarr;|->)\s*/).map((s) => s.trim()).filter(Boolean);
      if (steps.length >= 2) {
        html += `<div class="workflow-diagram"><span class="workflow-diagram-label">Step-by-Step Workflow</span><div class="wf-steps">${steps.map((st, idx) => `${idx > 0 ? '<span class="wf-arrow">&rarr;</span>' : ''}<div class="wf-step"><small>Step ${idx + 1}</small>${formatInlineSsr(st)}</div>`).join('')}</div></div>`;
        continue;
      }
    }

    const toolMatch = line.match(/^\[tool:\s*(.+)\]$/i);
    if (toolMatch) {
      closeList();
      const parts = toolMatch[1].split('|').map((s) => s.trim());
      const tName = parts[0] || 'Recommended Tool';
      const tTier = parts[1] || 'Free Tier';
      const tDesc = parts[2] || '';
      const tUrl = sanitizeUrlSsr(parts[3] || '');
      const initials = tName.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || 'AI';
      html += `<div class="tool-showcase-card"><div class="tool-showcase-left"><span class="tool-badge">${initials}</span><div><div><strong>${formatInlineSsr(tName)}</strong><span class="tool-tier">${formatInlineSsr(tTier)}</span></div>${tDesc ? `<p class="muted" style="margin:4px 0 0;font-size:0.88rem">${formatInlineSsr(tDesc)}</p>` : ''}</div></div>${tUrl ? `<a class="btn-outline" style="text-decoration:none" href="${tUrl}" target="_blank" rel="noopener nofollow">Visit Tool &rarr;</a>` : ''}</div>`;
      continue;
    }

    const imgMatch = line.match(/^!\[([^\]]*)\]\(((?:https?:\/\/|\/)[^\s)]+)\)$/);
    if (imgMatch) {
      closeList();
      const imgUrl = sanitizeUrlSsr(imgMatch[2]);
      if (imgUrl) {
        html += `<figure class="article-inline-figure"><img src="${imgUrl}" alt="${imgMatch[1]}" loading="lazy" />${imgMatch[1] ? `<figcaption>${imgMatch[1]}</figcaption>` : ''}</figure>`;
        continue;
      }
    }

    if (line.startsWith('|') && line.includes('|', 1) && i + 1 < lines.length && /^\|?\s*:?-{2,}/.test(lines[i + 1].trim())) {
      closeList();
      const headers = parseTableCellsSsr(line);
      i += 2;
      const bodyRows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        bodyRows.push(parseTableCellsSsr(lines[i]));
        i++;
      }
      i--;
      html += `<div class="md-table-wrap"><table class="md-table"><thead><tr>${headers.map((h) => `<th>${formatInlineSsr(h)}</th>`).join('')}</tr></thead><tbody>${bodyRows.map((r) => `<tr>${headers.map((_, idx) => `<td>${formatInlineSsr(r[idx] || '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      continue;
    }

    if (line.startsWith('### ')) {
      closeList();
      html += `<h3>${formatInlineSsr(line.slice(4))}</h3>`;
    } else if (line.startsWith('## ')) {
      closeList();
      secIdx++;
      const headingRaw = line.slice(3).trim();
      const id = `sec-${secIdx}`;
      toc.push({ id, text: headingRaw });
      html += `<h2 id="${id}">${formatInlineSsr(headingRaw)}</h2>`;
    } else if (/^\d+\.\s+/.test(line)) {
      if (listTag !== 'ol') {
        closeList();
        html += '<ol>';
        listTag = 'ol';
      }
      html += `<li>${formatInlineSsr(line.replace(/^\d+\.\s+/, ''))}</li>`;
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      if (listTag !== 'ul') {
        closeList();
        html += '<ul>';
        listTag = 'ul';
      }
      html += `<li>${formatInlineSsr(line.slice(2))}</li>`;
    } else if (!line) {
      closeList();
    } else {
      closeList();
      html += `<p>${formatInlineSsr(line)}</p>`;
    }
  }
  closeList();
  return { html, toc };
}

function buildDynamicSitemapXml(posts, baseUrl) {
  const staticUrls = [
    { loc: `${baseUrl}/`, priority: '1.0' },
    { loc: `${baseUrl}/tools`, priority: '0.8' },
    { loc: `${baseUrl}/about`, priority: '0.5' },
    { loc: `${baseUrl}/contact`, priority: '0.5' },
  ];
  const validPosts = (posts || []).filter((p) => p && String(p.slug || '').trim());
  const entries = [
    ...staticUrls.map((u) => `  <url>\n    <loc>${escapeHtml(u.loc)}</loc>\n    <priority>${u.priority}</priority>\n  </url>`),
    ...validPosts.map((p) => {
      const lastmod = String(p.updatedAt || p.publishedAt || new Date().toISOString()).slice(0, 10);
      return `  <url>\n    <loc>${escapeHtml(`${baseUrl}/post/${encodeURIComponent(p.slug)}`)}</loc>\n    <lastmod>${escapeHtml(lastmod)}</lastmod>\n    <priority>0.8</priority>\n  </url>`;
    }),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`;
}

function buildRssXml(posts, siteCfg, baseUrl) {
  const siteName = siteCfg.siteName || 'KhanScale Pulse';
  const desc = siteCfg.tagline || 'Practical AI workflows, digital business guides, and original tech tutorials.';
  const items = (posts || []).slice(0, 25).map((p) => {
    const link = `${baseUrl}/post/${encodeURIComponent(p.slug)}`;
    const pubDate = new Date(p.publishedAt || Date.now()).toUTCString();
    return `    <item>\n      <title>${escapeHtml(p.title)}</title>\n      <link>${escapeHtml(link)}</link>\n      <guid isPermaLink="true">${escapeHtml(link)}</guid>\n      <category>${escapeHtml(p.category || 'Guides')}</category>\n      <pubDate>${escapeHtml(pubDate)}</pubDate>\n      <description>${escapeHtml(p.summary || p.metaDescription || '')}</description>\n    </item>`;
  }).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n  <channel>\n    <title>${escapeHtml(siteName)}</title>\n    <link>${escapeHtml(baseUrl)}/</link>\n    <description>${escapeHtml(desc)}</description>\n    <language>en-us</language>\n    <atom:link href="${escapeHtml(baseUrl)}/rss.xml" rel="self" type="application/rss+xml" />\n${items}\n  </channel>\n</rss>\n`;
}

function formatDateSsr(iso) {
  try {
    return new Date(iso || Date.now()).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  } catch {
    return '';
  }
}

async function renderSeoHtmlResponse(env, url, routeInfo) {
  const htmlTemplate = await loadStaticText(env, url.origin, '/index.html', '');
  if (!htmlTemplate) return null;

  const siteCfg = await loadStaticJson(env, url.origin, '/data/site-config.json', {});
  const posts = await loadStaticJson(env, url.origin, '/data/posts.json', []);
  const siteName = siteCfg.siteName || 'KhanScale Pulse';
  const tagline = siteCfg.tagline || 'AI Workflows & Digital Growth';
  const baseUrl = (siteCfg.domainUrl || url.origin).replace(/\/+$/, '');

  let html = htmlTemplate
    .replaceAll('./styles.css', '/styles.css')
    .replaceAll('./site.js', '/site.js')
    .replaceAll('./favicon.svg', '/favicon.svg')
    .replaceAll('./site.webmanifest', '/site.webmanifest');

  let pageTitle = `${siteName} — ${tagline}`;
  let pageDesc = 'Practical AI workflows, digital business guides, and original tech tutorials.';
  let canonicalUrl = `${baseUrl}/`;
  let ogType = 'website';
  let ogImage = `${baseUrl}/assets/cover-ai-automation.jpg`;
  let jsonLdNodes = [];
  let status = 200;

  if (routeInfo.type === 'post') {
    const post = (posts || []).find((p) => p.slug === routeInfo.slug);
    if (!post) {
      status = 404;
      pageTitle = `Article Not Found — ${siteName}`;
    } else {
      canonicalUrl = `${baseUrl}/post/${encodeURIComponent(post.slug)}`;
      pageTitle = `${post.title} — ${siteName}`;
      pageDesc = post.metaDescription || post.summary || pageDesc;
      ogType = 'article';
      const coverRel = getCoverImagePathSsr(post);
      ogImage = coverRel.startsWith('http') ? coverRel : `${baseUrl}${coverRel}`;

      const { html: bodyHtml, toc } = renderMarkdownWithTocSsr(post.bodyMarkdown);
      const tocHtml = toc.length >= 2
        ? `<nav class="toc-box" aria-label="Article contents"><strong>In This Guide</strong><ol class="toc-list">${toc.map((t) => `<li><a href="#${t.id}">${t.text}</a></li>`).join('')}</ol></nav>`
        : '';
      const faqsHtml = Array.isArray(post.faqs) && post.faqs.length
        ? `<section class="faq-block"><h2>Frequently Asked Questions</h2>${post.faqs.map((f) => `<div class="faq-item"><strong>${escapeHtml(f.q)}</strong><p style="margin:0" class="muted">${escapeHtml(f.a)}</p></div>`).join('')}</section>`
        : '';
      const authorBox = `
        <div class="author-eeat-box">
          <div class="author-avatar">KP</div>
          <div>
            <strong>${escapeHtml(post.author || `${siteName} Editorial`)}</strong>
            <span class="muted" style="font-size:0.8rem;margin-left:6px">&bull; Reviewed ${escapeHtml(formatDateSsr(post.publishedAt))}</span>
            <p class="muted" style="margin:4px 0 0;font-size:0.86rem">Independent hands-on workflows researched for practical clarity and zero fluff. Questions? Email <a href="mailto:${escapeHtml(siteCfg.contactEmail || 'aliirehman74@gmail.com')}" style="color:var(--accent)">${escapeHtml(siteCfg.contactEmail || 'aliirehman74@gmail.com')}</a>.</p>
          </div>
        </div>`;

      const takeawayBullets = [
        ...(toc.slice(0, 3).map((t) => t.text)),
        ...((post.faqs || []).slice(0, 2).map((f) => `${f.q}: ${f.a}`)),
      ].slice(0, 4);
      const takeawaysHtml = takeawayBullets.length
        ? `<aside class="takeaways-box" aria-label="Key Takeaways"><strong>Key Takeaways (30-Second Brief)</strong><ul>${takeawayBullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul></aside>`
        : '';

      const readerInner = `
        <nav class="article-breadcrumb" aria-label="Breadcrumb">
          <a href="/">Home</a> <span>/</span>
          <span>${escapeHtml(post.category || 'Guide')}</span> <span>/</span>
          <span>${escapeHtml(post.title)}</span>
        </nav>
        <span class="tag-pill">${escapeHtml(post.category || 'Guide')}</span>
        <h1 style="font-size:2.2rem;margin-bottom:10px">${escapeHtml(post.title)}</h1>
        <p class="muted" style="margin-bottom:0">By ${escapeHtml(post.author || 'Editorial Team')} &bull; ${escapeHtml(formatDateSsr(post.publishedAt))} &bull; ${post.readMinutes || 5} min read</p>
        <figure class="article-hero-figure"><img src="${escapeHtml(coverRel)}" alt="${escapeHtml(post.title)}" /><figcaption>${escapeHtml(post.category || 'Guide')} &bull; Visual Concept: ${escapeHtml(getCoverThemeLabelSsr(coverRel, post))}</figcaption></figure>
        <div class="article-lead-callout"><p style="margin:0;font-weight:500">${escapeHtml(post.summary || post.metaDescription || '')}</p></div>
        ${takeawaysHtml}
        ${buildArticleBlueprintFigureSsr(post, toc)}
        ${tocHtml}
        <div class="article-content">${bodyHtml}</div>
        ${faqsHtml}
        ${post.keywords?.length ? `<div style="margin-top:24px;padding-top:16px;border-top:1px solid var(--border);display:flex;flex-wrap:wrap;gap:6px">${post.keywords.map((k) => `<span class="tag-pill">#${escapeHtml(k)}</span>`).join('')}</div>` : ''}
        ${authorBox}
      `;

      const related = [
        ...posts.filter((p) => p.slug !== post.slug && p.category === post.category),
        ...posts.filter((p) => p.slug !== post.slug && p.category !== post.category),
      ].slice(0, 3);
      const relatedInner = related.length
        ? `<div class="section-divider"><h3>Keep Reading</h3></div><div class="related-grid">${related.map((r) => `<article class="post-card"><div><span class="tag-pill">${escapeHtml(r.category || 'Guide')}</span><h3 style="font-size:1.08rem"><a href="/post/${encodeURIComponent(r.slug)}" style="color:inherit;text-decoration:none">${escapeHtml(r.title)}</a></h3></div><div class="post-card-meta"><span>${r.readMinutes || 5} min read &rarr;</span></div></article>`).join('')}</div>`
        : '';

      html = html
        .replace('<section id="view-home" class="page-view active">', '<section id="view-home" class="page-view">')
        .replace('<section id="view-post" class="page-view">', '<section id="view-post" class="page-view active">')
        .replace('<article id="post-reader" class="article-shell"></article>', `<article id="post-reader" class="article-shell">${readerInner}</article>`);
      if (relatedInner) {
        html = html.replace('<section id="related-posts" class="related-section hidden"></section>', `<section id="related-posts" class="related-section">${relatedInner}</section>`);
      }

      jsonLdNodes.push({
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: post.title,
        description: pageDesc,
        image: [ogImage],
        articleSection: post.category || 'Guides',
        keywords: Array.isArray(post.keywords) ? post.keywords.join(', ') : '',
        datePublished: post.publishedAt,
        dateModified: post.publishedAt,
        author: { '@type': 'Organization', name: post.author || siteName },
        publisher: { '@type': 'Organization', name: siteName, url: `${baseUrl}/` },
        mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
      });
      jsonLdNodes.push({
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
          { '@type': 'ListItem', position: 2, name: post.category || 'Guides', item: `${baseUrl}/` },
          { '@type': 'ListItem', position: 3, name: post.title, item: canonicalUrl },
        ],
      });
      if (Array.isArray(post.faqs) && post.faqs.length) {
        jsonLdNodes.push({
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: post.faqs.map((f) => ({
            '@type': 'Question',
            name: f.q,
            acceptedAnswer: { '@type': 'Answer', text: f.a },
          })),
        });
      }
    }
  } else if (routeInfo.type === 'static') {
    const label = routeInfo.route === 'tools' ? 'Free Productivity & AI Workflow Toolkit' : (routeInfo.route.charAt(0).toUpperCase() + routeInfo.route.slice(1));
    canonicalUrl = `${baseUrl}/${routeInfo.route}`;
    pageTitle = `${label} — ${siteName}`;
    pageDesc = routeInfo.route === 'tools'
      ? 'Free AI time-saved calculator, structured AI prompt builder, and freelance hourly rate calculator — no signup required.'
      : `${label} page for ${siteName}: ${tagline}`;
    html = html
      .replace('<section id="view-home" class="page-view active">', '<section id="view-home" class="page-view">')
      .replace(`id="view-${routeInfo.route}" class="page-view`, `id="view-${routeInfo.route}" class="page-view active`);
  }

  if (routeInfo.type === 'home' || status === 404) {
    const cats = Array.isArray(siteCfg.categories) && siteCfg.categories.length
      ? siteCfg.categories
      : ['AI & Automation', 'Online Business', 'Tech Guides', 'Productivity', 'Freelancing', 'Digital Marketing'];
    if (Array.isArray(posts) && posts.length) {
      const [first, ...rest] = posts;
      const firstImg = getCoverImagePathSsr(first);
      const featHtml = `<article class="featured-card"><img class="featured-cover-img" src="${escapeHtml(firstImg)}" alt="${escapeHtml(first.title)}" /><div class="featured-banner"><span class="tag-pill">${escapeHtml(first.category || 'Featured')}</span><h2 style="font-size:1.95rem;margin-bottom:10px"><a href="/post/${encodeURIComponent(first.slug)}" style="color:inherit;text-decoration:none">${escapeHtml(first.title)}</a></h2><p class="featured-meta">By ${escapeHtml(first.author || 'Editorial Team')} &bull; ${escapeHtml(formatDateSsr(first.publishedAt))} &bull; ${first.readMinutes || 5} min read</p></div><div class="featured-body"><p class="muted" style="margin:0;font-size:1rem;line-height:1.65">${escapeHtml(first.summary || first.metaDescription || '')}</p><a href="/post/${encodeURIComponent(first.slug)}" class="read-more-link" style="text-decoration:none">Continue reading &rarr;</a></div></article>`;
      const gridHtml = rest.map((p) => `<article class="post-card"><div><img class="card-thumb-img" src="${escapeHtml(getCoverImagePathSsr(p))}" alt="${escapeHtml(p.title)}" loading="lazy" /><span class="tag-pill">${escapeHtml(p.category || 'Guide')}</span><h3><a href="/post/${encodeURIComponent(p.slug)}" style="color:inherit;text-decoration:none">${escapeHtml(p.title)}</a></h3><p class="muted" style="margin:0">${escapeHtml(p.summary || p.metaDescription || '')}</p></div><div class="post-card-meta"><span>${escapeHtml(formatDateSsr(p.publishedAt))}</span><span>${p.readMinutes || 5} min read &rarr;</span></div></article>`).join('');
      const popHtml = posts.slice(0, 3).map((p, idx) => `<a class="topic-row-btn" href="/post/${encodeURIComponent(p.slug)}" style="text-align:left;align-items:flex-start;gap:8px;text-decoration:none"><span style="font-weight:700;color:var(--accent)">0${idx + 1}</span><span style="flex:1;line-height:1.35">${escapeHtml(p.title)}</span></a>`).join('');
      const totalLabel = `${posts.length} published ${posts.length === 1 ? 'guide' : 'guides'}`;
      html = html
        .replace('<div id="featured-post"></div>', `<div id="featured-post">${featHtml}</div>`)
        .replace('<div id="posts-grid" class="posts-grid"></div>', `<div id="posts-grid" class="posts-grid">${gridHtml}</div>`)
        .replace('<span id="posts-total-label" class="muted" style="font-size:0.82rem"></span>', `<span id="posts-total-label" class="muted" style="font-size:0.82rem">${escapeHtml(totalLabel)}</span>`)
        .replace('<div id="sidebar-popular" class="topic-list"></div>', `<div id="sidebar-popular" class="topic-list">${popHtml}</div>`);
    }
    const catBarHtml = ['ALL', ...cats].map((c) => {
      const href = c === 'ALL' ? '/' : `/?category=${encodeURIComponent(c)}`;
      return `<a class="cat-pill ${c === 'ALL' ? 'active' : ''}" href="${escapeHtml(href)}" onclick="event.preventDefault();setCategory('${escapeHtml(c)}')" style="text-decoration:none">${c === 'ALL' ? 'All Guides' : escapeHtml(c)}</a>`;
    }).join('');
    const topicsHtml = cats.map((c) => {
      const cnt = (posts || []).filter((p) => (p.category || '').toLowerCase() === c.toLowerCase()).length;
      const href = `/?category=${encodeURIComponent(c)}`;
      return `<a class="topic-row-btn" href="${escapeHtml(href)}" onclick="event.preventDefault();setCategory('${escapeHtml(c)}')" style="text-decoration:none"><span>${escapeHtml(c)}</span><span class="topic-count">${cnt}</span></a>`;
    }).join('');
    const footTopicsHtml = [
      `<a class="foot-link" href="/" onclick="event.preventDefault();setCategory('ALL')" style="text-decoration:none">All Guides</a>`,
      ...cats.map((c) => `<a class="foot-link" href="/?category=${encodeURIComponent(c)}" onclick="event.preventDefault();setCategory('${escapeHtml(c)}')" style="text-decoration:none">${escapeHtml(c)}</a>`),
    ].join('');
    html = html
      .replace('<div id="category-bar" class="cat-bar"></div>', `<div id="category-bar" class="cat-bar">${catBarHtml}</div>`)
      .replace('<div id="sidebar-topics" class="topic-list"></div>', `<div id="sidebar-topics" class="topic-list">${topicsHtml}</div>`)
      .replace('<div id="footer-topics" class="footer-col-links"></div>', `<div id="footer-topics" class="footer-col-links">${footTopicsHtml}</div>`);

    jsonLdNodes.push({
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: siteName,
      url: `${baseUrl}/`,
      description: pageDesc,
      publisher: { '@type': 'Organization', name: siteName, email: siteCfg.contactEmail || 'aliirehman74@gmail.com' },
    });
  } else {
    const cats = Array.isArray(siteCfg.categories) && siteCfg.categories.length
      ? siteCfg.categories
      : ['AI & Automation', 'Online Business', 'Tech Guides', 'Productivity', 'Freelancing', 'Digital Marketing'];
    const footTopicsHtml = [
      `<button class="foot-link" onclick="setCategory('ALL')">All Guides</button>`,
      ...cats.map((c) => `<button class="foot-link" onclick="setCategory('${escapeHtml(c)}')">${escapeHtml(c)}</button>`),
    ].join('');
    html = html.replace('<div id="footer-topics" class="footer-col-links"></div>', `<div id="footer-topics" class="footer-col-links">${footTopicsHtml}</div>`);
  }

  const adsenseId = String(siteCfg.adsensePublisherId || '').trim();
  const adsenseHead = /^ca-pub-\d+$/i.test(adsenseId)
    ? `\n  <meta name="google-adsense-account" content="${escapeHtml(adsenseId)}" />\n  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(adsenseId)}" crossorigin="anonymous"></script>`
    : '';

  const ldScripts = jsonLdNodes
    .map((node) => `<script type="application/ld+json">${JSON.stringify(node).replace(/</g, '\\u003c')}</script>`)
    .join('\n  ');

  html = html
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(pageTitle)}</title>`)
    .replace(/<meta name="description" content="[^"]*"\s*\/>/, `<meta name="description" content="${escapeHtml(pageDesc)}" />`)
    .replace(/<link rel="canonical" href="[^"]*"\s*\/>/, `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`)
    .replace(/<meta property="og:type" content="[^"]*"\s*\/>/, `<meta property="og:type" content="${escapeHtml(ogType)}" />`)
    .replace(/<meta property="og:title" content="[^"]*"\s*\/>/, `<meta property="og:title" content="${escapeHtml(pageTitle)}" />`)
    .replace(/<meta property="og:description" content="[^"]*"\s*\/>/, `<meta property="og:description" content="${escapeHtml(pageDesc)}" />`)
    .replace(/<meta property="og:image" content="[^"]*"\s*\/>/, `<meta property="og:image" content="${escapeHtml(ogImage)}" />`)
    .replace('<!--SSR_JSON_LD-->', `${ldScripts}\n  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />${adsenseHead}`);

  return new Response(html, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=60, must-revalidate',
    },
  });
}

function classifyTrendCategory(title) {
  const t = String(title || '').toLowerCase();
  if (/freelanc|upwork|fiverr|client|proposal|invoice|contract|retainer|rate|hourly/.test(t)) return 'Freelancing';
  if (/seo|newsletter|email list|social media|marketing|content strategy|traffic|analytics|conversion|copywriting/.test(t)) return 'Digital Marketing';
  if (/time|habit|notion|calendar|meeting|focus|notes|productivity|inbox|distraction|block|schedule|planning/.test(t)) return 'Productivity';
  if (/shopify|ecommerce|store|adsense|income|business|saas|monetiz/.test(t)) return 'Online Business';
  if (/browser|linux|cloudflare|api|code|app|android|github|software|security|cloud|extension|privacy|backup/.test(t)) return 'Tech Guides';
  return 'AI & Automation';
}

const CATEGORY_AUTOCOMPLETE_SEEDS = {
  'AI & Automation': ['best free ai workflow tools for ', 'how to automate repetitive tasks with '],
  'Online Business': ['how to start a low cost online business ', 'free tools for small ecommerce store '],
  'Tech Guides': ['best free privacy tools for ', 'how to secure your browser and accounts '],
  'Productivity': ['how to organize weekly schedule in ', 'best free focus and distraction blocker '],
  'Freelancing': ['how to find freelance clients without ', 'best free invoicing tools for freelancers '],
  'Digital Marketing': ['how to grow email newsletter from ', 'free seo checklist for new blog '],
};

const CATEGORY_EVERGREEN_IDEAS = {
  'Productivity': [
    'How to Set Up Inbox Zero in Gmail Using Free Labels and Filters',
    'Simple Weekly Planning Routine in Google Calendar for Deep Focus',
    'Free Website Blockers Compared for Distraction-Free Study and Work',
  ],
  'Freelancing': [
    'How to Write Clear Freelance Project Scopes to Prevent Scope Creep',
    'Free Invoice and Payment Tracking Workflow for Solo Freelancers',
    'How New Freelancers Build a Clean Client Onboarding Checklist',
  ],
  'Digital Marketing': [
    'Zero-Cost Email Newsletter Welcome Sequence Guide for New Blogs',
    'Practical On-Page SEO Checklist Before Publishing Any How-To Guide',
    'How to Turn One Long Guide Into a Week of Useful Social Posts',
  ],
  'Online Business': [
    'How Solo Creators Plan Digital Products Without Paid Software',
    'Lean Monthly Expense Tracking System for Micro Online Businesses',
    'Evaluating Free Website Builders vs Custom Workers for Content Sites',
  ],
  'Tech Guides': [
    'Practical Password Manager and 2FA Setup Guide Using Free Tiers',
    'How to Back Up Important Work Files Safely Across Free Cloud Storage',
    'Browser Performance Cleanup Checklist for Faster Daily Research',
  ],
  'AI & Automation': [
    'How Small Agencies Automate Lead Intake Forms With Free Webhooks',
    'Practical Prompt Templates for Editing Clearer Technical Tutorials',
    'Comparing Free Transcription Fallbacks for Podcasts and Interviews',
  ],
};

function topicTokensSsr(str) {
  const stop = new Set(['the', 'and', 'for', 'with', 'how', 'best', 'free', 'tools', 'guide', 'your', 'that', 'this', 'from', 'into', 'using', 'without', '2025', '2026', '2027', 'authoritative', 'complete']);
  return Array.from(new Set(
    String(str || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !stop.has(w))
  ));
}

function hasTopicOverlapSsr(candidateTopic, existingPosts) {
  const cand = topicTokensSsr(candidateTopic);
  if (cand.length < 2) return false;
  const candSet = new Set(cand);
  return (existingPosts || []).some((p) => {
    const pt = topicTokensSsr(p.title || p.slug || '');
    if (!pt.length) return false;
    const shared = pt.filter((w) => candSet.has(w)).length;
    const minLen = Math.min(cand.length, pt.length);
    return minLen > 0 && (shared / minLen) >= 0.5;
  });
}

async function fetchLiveTrendingTopics(posts, preferredCategory = '') {
  const rawSignals = [];
  const prefCat = String(preferredCategory || '').trim();
  const seeds = (prefCat && CATEGORY_AUTOCOMPLETE_SEEDS[prefCat])
    ? CATEGORY_AUTOCOMPLETE_SEEDS[prefCat]
    : ['best free ai tools for ', 'how to organize weekly schedule in '];

  const withTimeout = (p, ms = 3500) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

  await Promise.allSettled([
    ...seeds.map((seed) => withTimeout(fetch('https://suggestqueries.google.com/complete/search?client=firefox&q=' + encodeURIComponent(seed))
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (Array.isArray(j?.[1])) {
          j[1].slice(0, 6).forEach((q) => {
            const formatted = String(q || '').trim().replace(/\b\w/g, (ch) => ch.toUpperCase());
            rawSignals.push({ source: 'Google Search Intent', topic: formatted, category: prefCat || classifyTrendCategory(formatted), boost: prefCat ? 8 : 5 });
          });
        }
      }))),
    withTimeout(fetch('https://trends.google.com/trending/rss?geo=US', { headers: { 'User-Agent': 'KhanScaleBot/1.0' } })
      .then((r) => (r.ok ? r.text() : ''))
      .then((xml) => {
        const matches = [...xml.matchAll(/<item>[\s\S]*?<title>([^<]+)<\/title>/gi)];
        matches.slice(0, 6).forEach((m) => rawSignals.push({ source: 'Google Trends US', topic: m[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim(), boost: 3 }));
      })),
    withTimeout(fetch('https://dev.to/api/articles?top=1&per_page=8', { headers: { 'User-Agent': 'KhanScaleBot/1.0' } })
      .then((r) => (r.ok ? r.json() : []))
      .then((arr) => {
        if (Array.isArray(arr)) arr.slice(0, 6).forEach((a) => { if (a?.title) rawSignals.push({ source: 'Dev.to Top', topic: a.title, boost: 4 }); });
      })),
    withTimeout(fetch('https://www.reddit.com/r/artificial/hot.json?limit=6', { headers: { 'User-Agent': 'KhanScaleBot/1.0' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        (j?.data?.children || []).forEach((c) => {
          if (c?.data?.title && !c.data.stickied) rawSignals.push({ source: 'Reddit AI', topic: c.data.title, boost: 4 });
        });
      })),
  ]);

  const curatedList = [];
  if (prefCat && CATEGORY_EVERGREEN_IDEAS[prefCat]) {
    CATEGORY_EVERGREEN_IDEAS[prefCat].forEach((topic) => {
      curatedList.push({ source: `Curated ${prefCat}`, topic, category: prefCat, boost: 7 });
    });
  }
  for (const [catName, list] of Object.entries(CATEGORY_EVERGREEN_IDEAS)) {
    if (catName === prefCat) continue;
    list.slice(0, 1).forEach((topic) => {
      curatedList.push({ source: 'High-Intent Search', topic, category: catName, boost: 3 });
    });
  }

  const merged = [...rawSignals, ...curatedList];
  const seen = new Set();
  const ranked = [];

  for (const item of merged) {
    const clean = String(item.topic || '').replace(/\s+/g, ' ').trim();
    if (!clean || clean.length < 10) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    if (hasTopicOverlapSsr(clean, posts)) continue;
    seen.add(key);

    const cat = item.category || classifyTrendCategory(clean);
    let score = item.boost || 2;
    if (prefCat && cat.toLowerCase() === prefCat.toLowerCase()) score += 10;
    if (/how to|guide|checklist|workflow|setup|compare|free|template|routine|zero-cost/i.test(clean)) score += 3;
    if (clean.split(/\s+/).length >= 5) score += 2;
    ranked.push({
      source: item.source,
      topic: clean,
      category: cat,
      score,
    });
  }

  ranked.sort((a, b) => b.score - a.score);
  return ranked.slice(0, 12);
}

function expandQueryTermsForGrounding(text) {
  const lower = String(text || '').toLowerCase();
  const rawTokens = lower.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length >= 3);
  const synMap = {
    kaise: ['step', 'setup', 'workflow', 'how', 'connect'],
    kese: ['step', 'setup', 'workflow', 'how', 'connect'],
    free: ['free', 'tier', 'zero', 'cost', 'plan'],
    muft: ['free', 'tier', 'zero', 'cost'],
    paisay: ['free', 'tier', 'cost', 'plan', 'income', 'earnings'],
    paise: ['free', 'tier', 'cost', 'plan', 'income', 'earnings'],
    price: ['free', 'tier', 'cost', 'plan'],
    cost: ['free', 'tier', 'cost', 'plan'],
    waqt: ['time', 'hour', 'hours', 'mins', 'save', 'savings'],
    time: ['time', 'hour', 'hours', 'mins', 'save', 'savings'],
    tool: ['tool', 'otter', 'fireflies', 'zapier', 'notion', 'slack', 'shopify'],
    app: ['tool', 'otter', 'fireflies', 'zapier', 'notion', 'slack'],
    software: ['tool', 'platform', 'automation', 'free'],
    kya: ['summary', 'overview', 'workflow', 'guide'],
    step: ['step', 'setup', 'first', 'workflow', 'schedule'],
    followup: ['step', 'example', 'next', 'tips'],
  };
  const out = new Set(rawTokens);
  for (const tok of rawTokens) {
    if (synMap[tok]) synMap[tok].forEach((s) => out.add(s));
  }
  return Array.from(out);
}

function cleanSnippetText(line) {
  return String(line || '')
    .replace(/^#{1,3}\s+/, '')
    .replace(/^\[workflow:\s*([^\]]+)\]$/i, 'Workflow: $1')
    .replace(/^\[tool:\s*([^|]+)\|([^|]+)\|([^|\]]+).*$/i, '$1 ($2): $3')
    .replace(/\*\*/g, '')
    .replace(/`/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildGroundedInstantReply({ kind, posts, siteCfg, post, authorName, userText, mentionTo }) {
  const siteName = siteCfg.siteName || 'KhanScale Pulse';
  const contactEmail = siteCfg.contactEmail || 'aliirehman74@gmail.com';
  const name = authorName || 'friend';
  const lower = String(userText || '').toLowerCase();
  const isRomanUrdu = /\b(kya|kaise|kese|hai|hy|nahi|ni|kr|kar|batao|btayein|btaye|shukriya|mujay|mujhe|ap|ye|wo|kitna|waqt|paisay|paise|acha|axha|sahi|madad|bhai|yr|yar|chahie|chahiye|chaye|dobara|bhi|say|se|ko|ka|ki|ke|m|mein)\b/i.test(lower);
  const terms = expandQueryTermsForGrounding(lower);

  if (kind === 'comment' && post) {
    const candidates = [];
    (post.faqs || []).forEach((f) => {
      if (f?.q && f?.a) candidates.push({ text: `${f.q} — ${f.a}`, boost: 2 });
    });

    const lines = String(post.bodyMarkdown || '').split('\n');
    let curHeading = '';
    for (const raw of lines) {
      const t = raw.trim();
      if (!t || /^\|[\s\-:|]+\|$/.test(t)) continue;
      if (t.startsWith('## ')) { curHeading = t.slice(3).trim(); continue; }
      if (t.startsWith('### ')) { curHeading = t.slice(4).trim(); continue; }
      let cleaned = '';
      if (t.startsWith('|')) {
        const cells = t.replace(/^\||\|$/g, '').split('|').map((c) => cleanSnippetText(c)).filter(Boolean);
        if (cells.length >= 2) cleaned = cells.join(' — ');
      } else {
        cleaned = cleanSnippetText(t.replace(/^(?:\d+\.|[-*])\s+/, ''));
      }
      if (cleaned.length >= 28) {
        candidates.push({ text: curHeading ? `${curHeading}: ${cleaned}` : cleaned, boost: 1 });
      }
    }

    let best = null;
    let bestScore = 0;
    for (const cand of candidates) {
      const cl = cand.text.toLowerCase();
      let score = 0;
      for (const term of terms) {
        if (term.length >= 3 && cl.includes(term)) score += 2;
      }
      if (score > 0) score += cand.boost;
      if (score > bestScore) {
        bestScore = score;
        best = cand.text;
      }
    }

    const isTopicRequest = /\b(article|guide|post|topic|tutorial|blog|likho|banaye|banao|chaye|chahie|chahiye|cover|write about|new post)\b/i.test(lower);
    if (isTopicRequest && bestScore < 6) {
      return isRomanUrdu
        ? `Bohat acha mashwara @${name}! Mainne aapki yeh article request note kar li hai — is par hum jald ek step-by-step guide website par publish karenge. Tab tak agar is mein kisi specific tool ya step ka quick answer chahiye to isi thread mein zaroor likhein!`
        : `Great suggestion, @${name}! I've noted down this guide request for our upcoming publishing schedule. Meanwhile, reply right here with what specific part you're trying to figure out first and I'll share quick steps to get you started!`;
    }

    const isGreetingOrThanks = /\b(thanks|thank you|shukriya|nice|great|helpful|awesome|good|wow|hello|salam|hi|hey|acha|axha|zabardast|bht|bohat)\b/i.test(lower) && terms.length <= 6;
    if (best && bestScore >= 3) {
      const trimmed = best.length > 260 ? best.slice(0, 257).replace(/\s+\S*$/, '') + '...' : best;
      return isRomanUrdu
        ? `Shukriya @${name} sawal poochne ke liye! Is guide ke mutabiq: ${trimmed} — Agar is step ke bare mein mazeed detail chahiye to isi thread mein dobara reply karein.`
        : `Thanks for asking, @${name}! Directly from this guide — ${trimmed} Feel free to reply right here if you'd like to dig into any specific step!`;
    }

    if (isGreetingOrThanks) {
      const sum = cleanSnippetText(post.summary || post.metaDescription || post.title);
      return isRomanUrdu
        ? `Bohat shukriya @${name}! Khushi hui ke aapko "${post.title}" pasand aaya (${sum}). Agar kisi tool ya step par sawal ho to yahin reply karke zaroor poochein.`
        : `Really appreciate you reading, @${name}! Glad "${post.title}" was useful. If you run into any question trying these steps, just reply right in this thread!`;
    }

    const sum = cleanSnippetText(post.summary || post.metaDescription || '');
    return isRomanUrdu
      ? `Salam @${name}, comment ka shukriya! "${post.title}" mein humne yeh covers kiya hai: ${sum} Agar aapka sawal kisi aur cheez ya step ke bare mein hai to tafseel se isi thread mein likhein — main poora jawab dene ki koshish karunga.`
      : `Thanks for reaching out, @${name}! In "${post.title}", we cover: ${sum} Reply right in this thread with the exact detail you're looking for and I'll walk you through it!`;
  }

  // Contact inquiry grounded across published articles
  let bestPost = null;
  let bestScore = 0;
  for (const p of (posts || [])) {
    const hay = `${p.title} ${p.summary} ${(p.keywords || []).join(' ')} ${p.category}`.toLowerCase();
    let sc = 0;
    for (const term of terms) {
      if (hay.includes(term)) sc += 2;
    }
    if (sc > bestScore) {
      bestScore = sc;
      bestPost = p;
    }
  }
  if (bestPost && bestScore >= 2) {
    return isRomanUrdu
      ? `Salam ${name}, message ka shukriya! Aapke sawal se milti-julti hamari guide "${bestPost.title}" site par mojood hai (${bestPost.summary}). Mazeed baat ke liye yahin follow-up bhej sakte hain ya ${contactEmail} par raabta karein.`
      : `Hi ${name}, thanks for writing in! We actually cover this in "${bestPost.title}" — ${bestPost.summary} Feel free to ask a follow-up below or write directly to ${contactEmail}.`;
  }
  return isRomanUrdu
    ? `Salam ${name}, aapka message "${siteName}" desk ko mil gaya hai. Hamari guides AI workflows, online business aur productivity par hoti hain — agar kisi article ke bare mein poochna ho to yahin follow-up likhein ya ${contactEmail} par email karein.`
    : `Hi ${name}, thanks for contacting ${siteName}! We focus on practical AI workflows, online business systems, and tech guides. Ask any follow-up below or reach our editorial desk directly at ${contactEmail}.`;
}

async function generateStrictHumanReply(env, origin, { kind, postSlug, postTitle, authorName, userText, threadContext = '', mentionTo = '' }) {
  const posts = await loadStaticJson(env, origin, '/data/posts.json', []);
  const siteCfg = await loadStaticJson(env, origin, '/data/site-config.json', {});
  const siteName = siteCfg.siteName || 'KhanScale Pulse';
  const contactEmail = siteCfg.contactEmail || 'aliirehman74@gmail.com';

  let contentScope = '';
  const post = kind === 'comment'
    ? posts.find((p) => p.slug === postSlug || p.title === postTitle)
    : null;
  const siteCatalog = (posts || []).slice(0, 12).map((p) => `- "${p.title}" (${p.category}): ${p.summary}`).join('\n');

  if (kind === 'comment') {
    if (post) {
      const faqText = (post.faqs || []).map((f) => `Q: ${f.q}\nA: ${f.a}`).join('\n');
      contentScope = `CURRENT ARTICLE TITLE: ${post.title}\nCATEGORY: ${post.category}\nSUMMARY: ${post.summary}\nKEYWORDS: ${(post.keywords || []).join(', ')}\nARTICLE BODY:\n${String(post.bodyMarkdown || '').slice(0, 3800)}\n${faqText ? `\nARTICLE FAQS:\n${faqText}` : ''}\n\nOTHER GUIDES ON ${siteName} (plus free tools at /tools):\n${siteCatalog}`;
    } else {
      contentScope = `ARTICLE TITLE: ${postTitle || 'Published Guide'}\n\nALL GUIDES ON ${siteName}:\n${siteCatalog}`;
    }
  } else {
    contentScope = `WEBSITE: ${siteName}\nTAGLINE: ${siteCfg.tagline || ''}\nCONTACT EMAIL: ${contactEmail}\nFREE TOOLS PAGE: /tools (AI Time Calculator, AI Prompt Builder, Freelance Rate Calculator)\nPUBLISHED ARTICLES ON THIS WEBSITE:\n${siteCatalog}`;
  }

  const systemPrompt = [
    `You are the real human writer, mentor, and founder behind "${siteName}" (${contactEmail}).`,
    'HUMAN PERSONALITY & HELPFULNESS RULES:',
    '- Sound 100% like a thoughtful, warm, experienced human replying personally in a comment section—never robotic, stiff, or generic, and NEVER say you are an AI, assistant, or bot.',
    '- Match the reader\'s exact language and tone naturally (English, Urdu, or Roman Urdu).',
    '- Give a COMPLETE, satisfying answer (3 to 5 helpful, natural sentences) so the reader genuinely gets clarity and feels cared for.',
    '- If this is a follow-up in an ongoing thread mentioning someone, continue the exact conversation smoothly.',
    'CONTENT & TOPIC REQUEST GUIDELINES:',
    '- Whenever the question relates to the current article or another published guide/tool on this site, use exact steps and examples from our guides first.',
    '- If the reader asks ANY broader practical question (how-to, tools, career/freelancing/tech advice) OR requests a NEW article topic ("mujay is par article chahiye" / "please write a guide on X"), DO NOT refuse or brush them off! Enthusiastically confirm their topic request is noted for our upcoming posts AND give them a real, genuinely useful mini-answer or actionable steps right away so they leave satisfied.',
    '- Do NOT make up fake claims about features or links that do not exist on this website; keep practical advice honest and accurate.',
  ].join('\n');

  const userPrompt = [
    contentScope,
    threadContext ? `\nCONVERSATION THREAD SO FAR:\n${threadContext}` : '',
    `\nREADER NAME: ${authorName || 'Reader'}${mentionTo ? ` (replying/mentioning @${mentionTo})` : ''}`,
    `READER ${kind === 'comment' ? 'COMMENT' : 'MESSAGE'}:\n${userText}`,
  ].filter(Boolean).join('\n');

  const groqKey = (env.GROQ_API_KEY || '').trim();
  if (groqKey) {
    let models = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3-32b', 'llama-3.3-70b-versatile', 'llama-3.1-8b-instant'];
    try {
      const mRes = await fetch('https://api.groq.com/openai/v1/models', {
        headers: { Authorization: `Bearer ${groqKey}` },
        signal: AbortSignal.timeout(3000),
      });
      if (mRes.ok) {
        const mJson = await mRes.json();
        const live = (mJson.data || []).map((m) => m.id).filter((id) => id && !/whisper|guard|tts|safeguard|prompt-guard|orpheus/i.test(id));
        if (live.length) models = [...new Set([...models.filter((m) => live.includes(m)), ...live])];
      }
    } catch { /* fallback */ }

    for (const model of models.slice(0, 4)) {
      try {
        const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${groqKey}` },
          signal: AbortSignal.timeout(6500),
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
            max_tokens: 480,
            temperature: 0.6,
          }),
        });
        if (res.ok) {
          const j = await res.json();
          const txt = j?.choices?.[0]?.message?.content?.trim();
          if (txt) return txt;
        }
      } catch { /* try next */ }
    }
  }

  const geminiKey = (env.GEMINI_API_KEY || '').trim();
  if (geminiKey) {
    let candidates = ['gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-4-hydrogen', 'gemini-2.5-flash'];
    try {
      const mRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(geminiKey)}`, {
        signal: AbortSignal.timeout(3000),
      });
      if (mRes.ok) {
        const mJson = await mRes.json();
        const live = (mJson.models || [])
          .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent') && !/embed|imagen|veo|tts|audio/i.test(m.name || ''))
          .map((m) => String(m.name).replace(/^models\//, ''));
        if (live.length) candidates = [...new Set([...live.filter((n) => /flash|hydrogen|gemini/i.test(n)), ...candidates])];
      }
    } catch { /* fallback */ }

    for (const model of candidates.slice(0, 4)) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(6500),
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: { temperature: 0.6, maxOutputTokens: 480 },
          }),
        });
        if (res.ok) {
          const j = await res.json();
          const txt = j?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
          if (txt) return txt;
        }
      } catch { /* try next */ }
    }
  }

  return buildGroundedInstantReply({ kind, posts, siteCfg, post, authorName, userText, mentionTo });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/cloudflare-worker.js' || url.pathname === '/.assetsignore') {
      return new Response('Not Found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
    }
    if (request.method === 'OPTIONS') {
      const isPrivate = url.pathname.startsWith('/api/creator/') || url.pathname === '/analytics' || url.pathname === '/reply';
      return isPrivate ? new Response(null, { status: 204 }) : jsonRes({ ok: true });
    }

    if (url.pathname === '/api/public/status' && request.method === 'GET') {
      return jsonRes({
        hasKv: Boolean(env.SITE_KV),
        hasAiKey: Boolean((env.GROQ_API_KEY || '').trim() || (env.GEMINI_API_KEY || '').trim()),
      });
    }

    if (url.pathname === '/api/public/comments' && request.method === 'GET') {
      const inbox = await kvGetJson(env, 'inbox', { comments: [], messages: [], subscribers: [] });
      const postId = url.searchParams.get('postId');
      const postSlug = url.searchParams.get('postSlug');
      const comments = (postId || postSlug)
        ? (inbox.comments || []).filter((c) => c.postId === postId || (postSlug && c.postSlug === postSlug) || c.postSlug === postId)
        : (inbox.comments || []);
      return jsonRes({ comments });
    }

    if (url.pathname === '/api/public/comment' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const author = String(body.author || '').trim().slice(0, 80);
      const text = String(body.text || '').trim().slice(0, 1500);
      const parentId = String(body.parentId || '').trim();
      const mentionTo = String(body.mentionTo || '').trim().slice(0, 80);
      if (!author || !text) return jsonRes({ error: 'Name and comment are required.' }, 400);

      const inbox = await kvGetJson(env, 'inbox', { comments: [], messages: [], subscribers: [] });

      if (parentId) {
        const parent = (inbox.comments || []).find((c) => c.id === parentId);
        const historyLines = parent
          ? [
              `${parent.author}: ${parent.text}`,
              parent.aiReply ? `Editorial: ${parent.aiReply}` : '',
              ...((parent.replies || []).flatMap((r) => [
                `${r.author}${r.mentionTo ? ` (@${r.mentionTo})` : ''}: ${r.text}`,
                r.aiReply ? `Editorial: ${r.aiReply}` : '',
              ])),
            ].filter(Boolean).slice(-8).join('\n')
          : String(body.threadContext || '').trim().slice(0, 2000);

        const aiReply = await generateStrictHumanReply(env, url.origin, {
          kind: 'comment',
          postSlug: body.postSlug || parent?.postSlug || '',
          postTitle: body.postTitle || parent?.postTitle || '',
          authorName: author,
          userText: text,
          threadContext: historyLines,
          mentionTo: mentionTo || parent?.author || 'Editorial',
        });

        const replyItem = {
          id: 'rp_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
          author,
          mentionTo: mentionTo || parent?.author || 'Editorial',
          text,
          aiReply: aiReply || '',
          createdAt: new Date().toISOString(),
        };

        if (parent) {
          parent.replies = [...(parent.replies || []), replyItem];
          const persisted = await kvPutJson(env, 'inbox', inbox);
          return jsonRes({ ok: true, item: parent, replyItem, persisted });
        }
        return jsonRes({ ok: true, item: null, replyItem, persisted: false });
      }

      const aiReply = await generateStrictHumanReply(env, url.origin, {
        kind: 'comment',
        postSlug: body.postSlug,
        postTitle: body.postTitle,
        authorName: author,
        userText: text,
      });

      const item = {
        id: 'cm_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        postId: body.postId || '',
        postSlug: body.postSlug || '',
        postTitle: body.postTitle || '',
        author,
        text,
        aiReply: aiReply || '',
        replies: [],
        createdAt: new Date().toISOString(),
      };
      inbox.comments = [item, ...(inbox.comments || [])].slice(0, 200);
      const persisted = await kvPutJson(env, 'inbox', inbox);
      return jsonRes({ ok: true, item, persisted });
    }

    if (url.pathname === '/api/public/contact' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const name = String(body.name || '').trim().slice(0, 80);
      const email = String(body.email || '').trim().slice(0, 120);
      const message = String(body.message || '').trim().slice(0, 2000);
      const threadContext = String(body.threadContext || '').trim().slice(0, 2000);
      const mentionTo = String(body.mentionTo || '').trim().slice(0, 80);
      if (!name || !email || !message) return jsonRes({ error: 'All fields are required.' }, 400);

      const aiReply = await generateStrictHumanReply(env, url.origin, {
        kind: 'contact',
        authorName: name,
        userText: message,
        threadContext,
        mentionTo,
      });

      const inbox = await kvGetJson(env, 'inbox', { comments: [], messages: [], subscribers: [] });
      const item = {
        id: 'msg_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        name,
        email,
        message,
        aiReply: aiReply || '',
        createdAt: new Date().toISOString(),
      };
      inbox.messages = [item, ...(inbox.messages || [])].slice(0, 200);
      const persisted = await kvPutJson(env, 'inbox', inbox);
      return jsonRes({ ok: true, item, persisted });
    }

    if (url.pathname === '/api/public/subscribe' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const email = String(body.email || '').trim().toLowerCase().slice(0, 120);
      if (!email || !email.includes('@')) return jsonRes({ error: 'Valid email required.' }, 400);

      const inbox = await kvGetJson(env, 'inbox', { comments: [], messages: [], subscribers: [] });
      const list = Array.isArray(inbox.subscribers) ? inbox.subscribers : [];
      if (!list.some((s) => (typeof s === 'string' ? s : s.email) === email)) {
        list.unshift({ email, subscribedAt: new Date().toISOString() });
      }
      inbox.subscribers = list.slice(0, 500);
      const persisted = await kvPutJson(env, 'inbox', inbox);
      return jsonRes({ ok: true, persisted });
    }

    if (url.pathname === '/api/public/react' && (request.method === 'GET' || request.method === 'POST')) {
      const reactions = await kvGetJson(env, 'reactions', {});
      if (request.method === 'GET') {
        const slug = url.searchParams.get('slug') || '';
        return jsonRes({ ok: true, count: reactions[slug] || 0, all: reactions });
      }
      const body = await request.json().catch(() => ({}));
      const slug = String(body.slug || '').trim().slice(0, 160);
      if (!slug) return jsonRes({ error: 'Slug required' }, 400);
      reactions[slug] = (reactions[slug] || 0) + 1;
      const persisted = await kvPutJson(env, 'reactions', reactions);
      return jsonRes({ ok: true, count: reactions[slug], persisted });
    }

    if ((url.pathname === '/api/public/visit' || url.pathname === '/visit') && request.method === 'POST') {
      const cf = request.cf || {};
      const body = await request.json().catch(() => ({}));
      const data = await kvGetJson(env, 'analytics', { totalViews: 0, uniqueVisitors: 0, countries: {}, cities: {}, sources: {}, pageViews: {}, recentVisits: [] });
      const country = cf.country || body.country || 'Unknown';
      const city = cf.city || body.city || 'Unknown';
      const source = body.source || 'Direct';
      const slug = body.page || '/';

      data.totalViews = (data.totalViews || 0) + 1;
      if (body.isNewSession) data.uniqueVisitors = (data.uniqueVisitors || 0) + 1;
      data.countries[country] = (data.countries[country] || 0) + 1;
      data.cities[city] = (data.cities[city] || 0) + 1;
      data.sources[source] = (data.sources[source] || 0) + 1;
      data.pageViews[slug] = (data.pageViews[slug] || 0) + 1;
      data.recentVisits = [{ page: slug, country, city, source, ts: new Date().toISOString() }, ...(data.recentVisits || [])].slice(0, 40);
      const persisted = await kvPutJson(env, 'analytics', data);
      return jsonRes({ ok: true, country, city, persisted });
    }

    if (url.pathname === '/api/creator/verify' && request.method === 'POST') {
      const authErr = checkCreatorAuth(request, env);
      if (authErr) return authErr;
      return authJsonRes({
        ok: true,
        hasKv: Boolean(env.SITE_KV),
        hasAiKey: Boolean((env.GROQ_API_KEY || '').trim() || (env.GEMINI_API_KEY || '').trim()),
      });
    }

    if (url.pathname === '/api/creator/console-ui' && request.method === 'GET') {
      const authErr = checkCreatorAuth(request, env);
      if (authErr) return authErr;
      return authJsonRes({
        ok: true,
        html: CREATOR_CONSOLE_HTML,
      });
    }

    if (url.pathname === '/api/creator/data' && request.method === 'GET') {
      const authErr = checkCreatorAuth(request, env);
      if (authErr) return authErr;
      const analytics = await kvGetJson(env, 'analytics', { totalViews: 0, uniqueVisitors: 0, countries: {}, cities: {}, sources: {}, pageViews: {}, recentVisits: [] });
      const inbox = await kvGetJson(env, 'inbox', { comments: [], messages: [], subscribers: [] });
      return authJsonRes({
        analytics,
        inbox,
        hasKv: Boolean(env.SITE_KV),
        hasAiKey: Boolean((env.GROQ_API_KEY || '').trim() || (env.GEMINI_API_KEY || '').trim()),
      });
    }

    if (url.pathname === '/api/creator/inbox-update' && request.method === 'POST') {
      const authErr = checkCreatorAuth(request, env);
      if (authErr) return authErr;
      const body = await request.json().catch(() => ({}));
      const inbox = await kvGetJson(env, 'inbox', { comments: [], messages: [], subscribers: [] });
      if (body.kind === 'comment') {
        const target = (inbox.comments || []).find((c) => c.id === body.id);
        if (target) target.aiReply = String(body.aiReply || '').trim();
      } else if (body.kind === 'message') {
        const target = (inbox.messages || []).find((m) => m.id === body.id);
        if (target) target.aiReply = String(body.aiReply || '').trim();
      }
      const persisted = await kvPutJson(env, 'inbox', inbox);
      return authJsonRes({ ok: true, inbox, persisted });
    }

    if (url.pathname === '/analytics' && request.method === 'GET') {
      const authErr = checkCreatorAuth(request, env);
      if (authErr) return authErr;
      const analytics = await kvGetJson(env, 'analytics', { totalViews: 0, uniqueVisitors: 0, countries: {}, cities: {}, sources: {}, pageViews: {}, recentVisits: [] });
      return authJsonRes(analytics);
    }

    if (url.pathname === '/reply' && request.method === 'POST') {
      const authErr = checkCreatorAuth(request, env);
      if (authErr) return authErr;
      const body = await request.json().catch(() => ({}));
      const reply = await generateStrictHumanReply(env, url.origin, {
        kind: body.kind || 'comment',
        postSlug: body.postSlug,
        postTitle: body.postTitle,
        authorName: body.authorName,
        userText: body.prompt || body.text || '',
      });
      return authJsonRes({ reply });
    }

    if (url.pathname === '/api/creator/trends' && request.method === 'GET') {
      const authErr = checkCreatorAuth(request, env);
      if (authErr) return authErr;
      const posts = await loadStaticJson(env, url.origin, '/data/posts.json', []);
      const category = String(url.searchParams.get('category') || '').trim();
      const trends = await fetchLiveTrendingTopics(posts, category);
      return authJsonRes({ ok: true, category, trends });
    }

    if (url.pathname === '/api/creator/ping-seo' && request.method === 'POST') {
      const authErr = checkCreatorAuth(request, env);
      if (authErr) return authErr;
      const siteCfg = await loadStaticJson(env, url.origin, '/data/site-config.json', {});
      const posts = await loadStaticJson(env, url.origin, '/data/posts.json', []);
      const baseUrl = (siteCfg.domainUrl || url.origin).replace(/\/+$/, '');
      const allowedOrigin = new URL(baseUrl).origin;
      const host = new URL(baseUrl).hostname;
      const body = await request.json().catch(() => ({}));
      const defaultUrls = [`${baseUrl}/`, `${baseUrl}/tools`, ...posts.slice(0, 20).map((p) => `${baseUrl}/post/${encodeURIComponent(p.slug)}`)];
      const urlList = Array.isArray(body.urls) && body.urls.length
        ? body.urls.map((u) => {
            try {
              const parsed = new URL(String(u));
              return (parsed.origin === allowedOrigin && (parsed.protocol === 'https:' || parsed.protocol === 'http:')) ? parsed.toString() : null;
            } catch {
              return null;
            }
          }).filter(Boolean).slice(0, 50)
        : defaultUrls;
      if (!urlList.length) return authJsonRes({ error: 'No valid same-origin URLs provided.' }, 400);

      let indexNowStatus = 0;
      try {
        const res = await fetch('https://api.indexnow.org/indexnow', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body: JSON.stringify({
            host,
            key: INDEXNOW_KEY,
            keyLocation: `${baseUrl}/${INDEXNOW_KEY}.txt`,
            urlList,
          }),
        });
        indexNowStatus = res.status;
      } catch { /* ignore */ }
      return authJsonRes({ ok: indexNowStatus >= 200 && indexNowStatus < 300, indexNowStatus, submittedCount: urlList.length });
    }

    if (url.pathname === `/${INDEXNOW_KEY}.txt` && request.method === 'GET') {
      return new Response(INDEXNOW_KEY, { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }

    if (url.pathname.endsWith('/google6257457620596156.html') && request.method === 'GET') {
      return new Response('google-site-verification: google6257457620596156.html', {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }

    if (url.pathname === '/ads.txt' && request.method === 'GET') {
      const siteCfg = await loadStaticJson(env, url.origin, '/data/site-config.json', {});
      const pubId = String(siteCfg.adsensePublisherId || '').trim();
      const body = /^ca-pub-\d+$/i.test(pubId)
        ? `google.com, ${pubId.replace(/^ca-/i, '')}, DIRECT, f08c47fec0942fa0\n`
        : '# Google AdSense ads.txt\n# Set adsensePublisherId (ca-pub-...) in website/data/site-config.json after approval.\n';
      return new Response(body, {
        status: 200,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
      });
    }

    if (url.pathname === '/sitemap.xml' && request.method === 'GET') {
      const siteCfg = await loadStaticJson(env, url.origin, '/data/site-config.json', {});
      const posts = await loadStaticJson(env, url.origin, '/data/posts.json', []);
      const baseUrl = (siteCfg.domainUrl || url.origin).replace(/\/+$/, '');
      return new Response(buildDynamicSitemapXml(posts, baseUrl), {
        status: 200,
        headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
      });
    }

    if (url.pathname === '/rss.xml' && request.method === 'GET') {
      const siteCfg = await loadStaticJson(env, url.origin, '/data/site-config.json', {});
      const posts = await loadStaticJson(env, url.origin, '/data/posts.json', []);
      const baseUrl = (siteCfg.domainUrl || url.origin).replace(/\/+$/, '');
      return new Response(buildRssXml(posts, siteCfg, baseUrl), {
        status: 200,
        headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
      });
    }

    if (url.pathname === '/robots.txt' && request.method === 'GET') {
      const siteCfg = await loadStaticJson(env, url.origin, '/data/site-config.json', {});
      const baseUrl = (siteCfg.domainUrl || url.origin).replace(/\/+$/, '');
      return new Response(`User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /analytics\n\nSitemap: ${baseUrl}/sitemap.xml\n`, {
        status: 200,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
      });
    }

    if (url.pathname === '/llms.txt' && request.method === 'GET') {
      const siteCfg = await loadStaticJson(env, url.origin, '/data/site-config.json', {});
      const posts = await loadStaticJson(env, url.origin, '/data/posts.json', []);
      const baseUrl = (siteCfg.domainUrl || url.origin).replace(/\/+$/, '');
      const name = siteCfg.siteName || 'KhanScale Pulse';
      const lines = [
        `# ${name}`,
        `> ${siteCfg.tagline || 'Practical AI Workflows, Digital Growth & Modern Tech Guides'}`,
        '',
        '## Free Interactive Tools',
        `- [Free Productivity & AI Toolkit](${baseUrl}/tools): AI Time Calculator, Prompt Builder, Freelance Rate Calculator`,
        '',
        '## Published Guides',
        ...(posts || []).map((p) => `- [${p.title}](${baseUrl}/post/${encodeURIComponent(p.slug)}): ${p.summary || p.metaDescription || ''}`),
      ];
      return new Response(lines.join('\n') + '\n', {
        status: 200,
        headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
      });
    }

    if (request.method === 'GET') {
      const cleanPath = url.pathname.replace(/\/+$/, '') || '/';
      const postMatch = cleanPath.match(/^\/post\/(.+)$/);
      const querySlug = url.searchParams.get('post');
      if (postMatch || querySlug) {
        const slug = postMatch ? decodeURIComponent(postMatch[1]) : querySlug;
        const ssr = await renderSeoHtmlResponse(env, url, { type: 'post', slug });
        if (ssr) return ssr;
      } else if (cleanPath === '/' || cleanPath === '/index.html') {
        const ssr = await renderSeoHtmlResponse(env, url, { type: 'home' });
        if (ssr) return ssr;
      } else if (['/tools', '/about', '/contact', '/privacy', '/terms', '/disclaimer'].includes(cleanPath)) {
        const ssr = await renderSeoHtmlResponse(env, url, { type: 'static', route: cleanPath.slice(1) });
        if (ssr) return ssr;
      }
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return jsonRes({ status: 'KhanScale Pulse Worker Active' });
  },
};
