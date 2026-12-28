let siteConfig = {};
let posts = [];
let analytics = { totalViews: 0, uniqueVisitors: 0, countries: {}, cities: {}, sources: {}, pageViews: {}, recentVisits: [] };
let inbox = { comments: [], messages: [], subscribers: [] };
let activeCategory = 'ALL';
let searchQuery = '';
let currentPost = null;

const isLocalServer = window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost';
const SITE_ROOT = window.location.pathname.startsWith('/site/') ? '/site/' : '/';

function postHref(slug) {
  return isLocalServer ? `${SITE_ROOT}?post=${encodeURIComponent(slug)}` : `/post/${encodeURIComponent(slug)}`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function safeHex(col, fallback = '#0f766e') {
  const clean = String(col || '').trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(clean) ? clean : fallback;
}

function sanitizeUrl(rawUrl) {
  const clean = String(rawUrl || '').trim();
  if (/^https?:\/\/[^\s"'<>]+$/i.test(clean)) return clean;
  if (/^\/[a-zA-Z0-9\-_/.?=&%#]*$/.test(clean)) return clean;
  return '';
}

const COVER_THEMES = {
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

const COVER_THEME_LABELS = {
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

function getCoverThemeIdByPath(coverPath) {
  const clean = String(coverPath || '').toLowerCase();
  for (const [id, file] of Object.entries(COVER_THEMES)) {
    if (clean.includes(file)) return id;
  }
  return '';
}

function getCoverThemeId(post) {
  const explicit = String(post?.coverTheme || '').trim().toLowerCase();
  if (explicit && COVER_THEMES[explicit]) return explicit;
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

  const pool = Object.keys(COVER_THEMES);
  const key = String(post?.slug || post?.title || 'guide');
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = ((hash << 5) - hash + key.charCodeAt(i)) | 0;
  return pool[Math.abs(hash) % pool.length];
}

function getCoverImagePath(post) {
  const custom = sanitizeUrl(post?.coverImage);
  if (custom) return custom;
  const prefix = SITE_ROOT === '/site/' ? '/site/' : '/';
  const themeId = getCoverThemeId(post);
  return `${prefix}assets/${COVER_THEMES[themeId] || 'cover-ai-automation.jpg'}`;
}

function getCoverThemeLabel(coverPath, post) {
  const clean = String(coverPath || '').toLowerCase();
  for (const [id, file] of Object.entries(COVER_THEMES)) {
    if (clean.includes(file)) return COVER_THEME_LABELS[id];
  }
  return COVER_THEME_LABELS[getCoverThemeId(post)] || 'Editorial Concept';
}

function topicTokens(str) {
  const stop = new Set(['the', 'and', 'for', 'with', 'how', 'best', 'free', 'tools', 'guide', 'your', 'that', 'this', 'from', 'into', 'using', 'without', '2025', '2026', '2027', 'authoritative', 'complete']);
  return Array.from(new Set(
    String(str || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !stop.has(w))
  ));
}

function hasTopicOverlap(candidateTopic, existingPosts) {
  const cand = topicTokens(candidateTopic);
  if (cand.length < 2) return false;
  const candSet = new Set(cand);
  return (existingPosts || []).some((p) => {
    const pt = topicTokens(p.title || p.slug || '');
    if (!pt.length) return false;
    const shared = pt.filter((w) => candSet.has(w)).length;
    const minLen = Math.min(cand.length, pt.length);
    return minLen > 0 && (shared / minLen) >= 0.5;
  });
}

function getCategoryCoverFallbacks(category) {
  const cat = String(category || '').toLowerCase();
  if (cat.includes('productiv')) return ['calendar-focus', 'inbox-email', 'productivity', 'content-writing', 'developer-workflow'];
  if (cat.includes('freelanc')) return ['freelance-invoice', 'freelance-client', 'calendar-focus', 'content-writing', 'online-business'];
  if (cat.includes('marketing')) return ['digital-marketing', 'online-business', 'content-writing', 'inbox-email', 'ecommerce-support'];
  if (cat.includes('business')) return ['online-business', 'digital-marketing', 'ecommerce-support', 'freelance-invoice', 'content-writing'];
  if (cat.includes('tech')) return ['tech-guides', 'privacy-security', 'ai-security', 'developer-workflow', 'ai-automation'];
  return ['ai-automation', 'developer-workflow', 'content-writing', 'productivity', 'ai-security', 'student-study'];
}

function pickUniqueCoverPathForNewPost(postDraft, requestedTheme = 'auto', existingPostsOverride = null) {
  const prefix = SITE_ROOT === '/site/' ? '/site/' : '/';
  if (requestedTheme && requestedTheme !== 'auto' && COVER_THEMES[requestedTheme]) {
    return `${prefix}assets/${COVER_THEMES[requestedTheme]}`;
  }
  const titleMatchId = getCoverThemeId({ ...postDraft, coverTheme: '' });
  const aiSuggestedId = (postDraft?.coverTheme && COVER_THEMES[postDraft.coverTheme]) ? postDraft.coverTheme : '';
  const preferredId = aiSuggestedId && ['ai-automation', 'tech-guides', 'online-business'].includes(aiSuggestedId)
    ? titleMatchId
    : (titleMatchId || aiSuggestedId);

  // Count usage across ALL existing posts so covers never duplicate unnecessarily
  const allPosts = Array.isArray(existingPostsOverride) ? existingPostsOverride : (posts || []);
  const usageCounts = new Map();
  const lastUsedIndex = new Map();
  allPosts.forEach((p, idx) => {
    const file = getCoverImagePath(p).split('/').pop();
    if (!file) return;
    usageCounts.set(file, (usageCounts.get(file) || 0) + 1);
    if (!lastUsedIndex.has(file)) lastUsedIndex.set(file, idx);
  });

  // 1) Try strongest title-matched cover, then AI suggestion if unused
  const candidateIds = Array.from(new Set([preferredId, titleMatchId, aiSuggestedId].filter((id) => id && COVER_THEMES[id])));
  for (const id of candidateIds) {
    const f = COVER_THEMES[id];
    if (f && !usageCounts.has(f)) return `${prefix}assets/${f}`;
  }
  const preferredFile = COVER_THEMES[preferredId];

  // Try unused covers closely related to the article's category first
  const relatedIds = getCategoryCoverFallbacks(postDraft?.category);
  for (const id of relatedIds) {
    const f = COVER_THEMES[id];
    if (f && !usageCounts.has(f)) return `${prefix}assets/${f}`;
  }

  // Next, pick any remaining unused cover from the full 15-cover pool
  const allFiles = Object.values(COVER_THEMES);
  const unused = allFiles.find((f) => !usageCounts.has(f));
  if (unused) return `${prefix}assets/${unused}`;

  // Only once all 15 covers have been used: choose least-used, then oldest-used
  const ranked = allFiles.slice().sort((a, b) => {
    const countDiff = (usageCounts.get(a) || 0) - (usageCounts.get(b) || 0);
    if (countDiff !== 0) return countDiff;
    const ageDiff = (lastUsedIndex.get(b) ?? -1) - (lastUsedIndex.get(a) ?? -1);
    if (ageDiff !== 0) return ageDiff;
    if (a === preferredFile) return -1;
    if (b === preferredFile) return 1;
    return 0;
  });
  return `${prefix}assets/${ranked[0] || preferredFile || 'cover-ai-automation.jpg'}`;
}

function buildArticleBlueprintFigure(post, toc = []) {
  const wfMatch = String(post?.bodyMarkdown || '').match(/\[workflow:\s*([^\]]+)\]/i);
  let steps = wfMatch
    ? wfMatch[1].split(/\s*(?:->|→)\s*/).map((s) => s.trim()).filter(Boolean)
    : [];
  if (steps.length < 3) {
    steps = (toc || []).map((t) => String(t.text || '').replace(/&[a-z]+;/gi, ' ').trim()).filter(Boolean);
  }
  if (steps.length < 2) return '';
  const nodes = steps.slice(0, 4);
  const accent = safeHex(post?.coverColor || siteConfig.accentColor, '#0f766e');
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

function formatInline(s) {
  return s
    .replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/)[^\s)]+)\)/g, (_, label, url) => {
      const safe = sanitizeUrl(url);
      if (!safe) return label;
      const ext = safe.startsWith('http') ? ' target="_blank" rel="noopener"' : '';
      return `<a href="${safe}"${ext} style="color:var(--accent);font-weight:600">${label}</a>`;
    })
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*]+?)\*(?=$|[\s.,;:!?)]|&)/g, '$1<em>$2</em>');
}

function parseTableCells(row) {
  return row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
}

function renderMarkdownWithToc(md) {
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
    const raw = lines[i];
    const line = raw.trim();

    const wfMatch = line.match(/^\[workflow:\s*(.+)\]$/i);
    if (wfMatch) {
      closeList();
      const steps = wfMatch[1].split(/\s*(?:-&gt;|&rarr;|->)\s*/).map((s) => s.trim()).filter(Boolean);
      if (steps.length >= 2) {
        html += `<div class="workflow-diagram"><span class="workflow-diagram-label">Step-by-Step Workflow</span><div class="wf-steps">${steps.map((st, idx) => `${idx > 0 ? '<span class="wf-arrow">&rarr;</span>' : ''}<div class="wf-step"><small>Step ${idx + 1}</small>${formatInline(st)}</div>`).join('')}</div></div>`;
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
      const tUrl = sanitizeUrl(parts[3] || '');
      const initials = tName.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || 'AI';
      html += `<div class="tool-showcase-card"><div class="tool-showcase-left"><span class="tool-badge">${initials}</span><div><div><strong>${formatInline(tName)}</strong><span class="tool-tier">${formatInline(tTier)}</span></div>${tDesc ? `<p class="muted" style="margin:4px 0 0;font-size:0.88rem">${formatInline(tDesc)}</p>` : ''}</div></div>${tUrl ? `<a class="btn-outline" style="text-decoration:none" href="${tUrl}" target="_blank" rel="noopener nofollow">Visit Tool &rarr;</a>` : ''}</div>`;
      continue;
    }

    const imgMatch = line.match(/^!\[([^\]]*)\]\(((?:https?:\/\/|\/)[^\s)]+)\)$/);
    if (imgMatch) {
      closeList();
      const imgUrl = sanitizeUrl(imgMatch[2]);
      if (imgUrl) {
        html += `<figure class="article-inline-figure"><img src="${imgUrl}" alt="${imgMatch[1]}" loading="lazy" onerror="this.closest('figure').style.display='none'" />${imgMatch[1] ? `<figcaption>${imgMatch[1]}</figcaption>` : ''}</figure>`;
        continue;
      }
    }

    if (line.startsWith('|') && line.includes('|', 1) && i + 1 < lines.length && /^\|?\s*:?-{2,}/.test(lines[i + 1].trim())) {
      closeList();
      const headers = parseTableCells(line);
      i += 2;
      const bodyRows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        bodyRows.push(parseTableCells(lines[i]));
        i++;
      }
      i--;
      html += `<div class="md-table-wrap"><table class="md-table"><thead><tr>${headers.map((h) => `<th>${formatInline(h)}</th>`).join('')}</tr></thead><tbody>${bodyRows.map((r) => `<tr>${headers.map((_, idx) => `<td>${formatInline(r[idx] || '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      continue;
    }

    if (line.startsWith('### ')) {
      closeList();
      html += `<h3>${formatInline(line.slice(4))}</h3>`;
    } else if (line.startsWith('## ')) {
      closeList();
      secIdx++;
      const headingRaw = line.slice(3).trim();
      const id = `sec-${secIdx}`;
      toc.push({ id, text: headingRaw });
      html += `<h2 id="${id}">${formatInline(headingRaw)}</h2>`;
    } else if (/^\d+\.\s+/.test(line)) {
      if (listTag !== 'ol') {
        closeList();
        html += '<ol>';
        listTag = 'ol';
      }
      html += `<li>${formatInline(line.replace(/^\d+\.\s+/, ''))}</li>`;
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      if (listTag !== 'ul') {
        closeList();
        html += '<ul>';
        listTag = 'ul';
      }
      html += `<li>${formatInline(line.slice(2))}</li>`;
    } else if (!line) {
      closeList();
    } else {
      closeList();
      html += `<p>${formatInline(line)}</p>`;
    }
  }
  closeList();
  return { html, toc };
}

function renderMarkdownSafe(md) {
  return renderMarkdownWithToc(md).html;
}

async function fetchJsonSafe(path, fallback) {
  try {
    const res = await fetch(path + '?t=' + Date.now());
    if (!res.ok) return fallback;
    return await res.json();
  } catch {
    return fallback;
  }
}

async function saveSiteFile(file, content) {
  if (!isLocalServer) return false;
  try {
    const res = await fetch('/api/site/files', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ file, content }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function updateThemeButtonIcon() {
  const btn = document.getElementById('btn-theme-toggle');
  if (!btn) return;
  const isDark = document.body.classList.contains('dark-mode');
  btn.innerHTML = isDark ? '&#9728;' : '&#9790;';
  btn.title = isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode';
}

function applySiteConfig() {
  const name = siteConfig.siteName || 'KhanScale Pulse';
  const email = siteConfig.contactEmail || 'aliirehman74@gmail.com';
  const accent = safeHex(siteConfig.accentColor, '#0f766e');
  document.documentElement.style.setProperty('--accent', accent);
  document.getElementById('site-title').textContent = name;
  document.getElementById('site-tagline').textContent = siteConfig.tagline || '';
  document.getElementById('brand-mark').textContent = name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'KP';
  document.getElementById('dyn-contact-email').textContent = email;
  const footMail = document.getElementById('footer-email-link');
  if (footMail) {
    footMail.textContent = email;
    footMail.href = `mailto:${email}`;
  }
  document.querySelectorAll('.dyn-site-name').forEach((el) => { el.textContent = name; });
  document.title = `${name} — ${siteConfig.tagline || 'Guides & Insights'}`;
  document.getElementById('footer-year').textContent = new Date().getFullYear();

  const savedTheme = localStorage.getItem('site_theme_mode_v2') || siteConfig.themeMode || 'light';
  document.body.classList.toggle('dark-mode', savedTheme === 'dark');
  updateThemeButtonIcon();

  const bar = document.getElementById('breaking-bar');
  if (siteConfig.features?.showBreakingBar !== false && siteConfig.announcementBar) {
    document.getElementById('announcement-text').textContent = siteConfig.announcementBar;
    bar.classList.remove('hidden');
  } else {
    bar.classList.add('hidden');
  }

  const nlCard = document.getElementById('newsletter-card');
  if (nlCard) nlCard.classList.toggle('hidden', siteConfig.features?.showNewsletter === false);

  // Inject Google Search Console meta tag if provided
  if (siteConfig.gscVerification && !document.querySelector('meta[name="google-site-verification"]')) {
    const m = document.createElement('meta');
    m.name = 'google-site-verification';
    m.content = siteConfig.gscVerification;
    document.head.appendChild(m);
  }

  // Inject Google Analytics 4 if configured
  if (siteConfig.ga4MeasurementId && !window.__gaLoaded) {
    window.__gaLoaded = true;
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(siteConfig.ga4MeasurementId)}`;
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', siteConfig.ga4MeasurementId);
  }

  // Inject Google AdSense script only when ca-pub ID is configured
  const pubId = (siteConfig.adsensePublisherId || '').trim();
  const slots = ['ad-slot-top', 'ad-slot-sidebar', 'ad-slot-article'];
  if (pubId.startsWith('ca-pub-') && siteConfig.features?.showAdsSlots !== false) {
    if (!window.__adsLoaded) {
      window.__adsLoaded = true;
      const adScript = document.createElement('script');
      adScript.async = true;
      adScript.crossOrigin = 'anonymous';
      adScript.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(pubId)}`;
      document.head.appendChild(adScript);
    }
    slots.forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.classList.remove('hidden');
        el.innerHTML = `<ins class="adsbygoogle" style="display:block" data-ad-client="${escapeHtml(pubId)}" data-ad-format="auto" data-full-width-responsive="true"></ins>`;
      }
    });
  } else {
    slots.forEach((id) => { const el = document.getElementById(id); if (el) el.classList.add('hidden'); });
  }
}

async function detectVisitorGeo() {
  try {
    let data = null;
    if (isLocalServer) {
      const proxyRes = await fetch('/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'https://ipwho.is/', method: 'GET' }),
      });
      if (proxyRes.ok) data = await proxyRes.json();
    } else {
      const r = await fetch('https://ipwho.is/');
      if (r.ok) data = await r.json();
    }
    if (data && data.success !== false && data.country) {
      return { country: data.country, city: data.city || data.region || 'Unknown' };
    }
  } catch { /* fallback below */ }
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local/Browser';
  return { country: tz.split('/')[0] || 'Direct Region', city: tz.split('/').slice(1).join('/') || 'Local' };
}

function detectSource() {
  const ref = (document.referrer || '').toLowerCase();
  if (!ref) return 'Direct';
  if (ref.includes('google.')) return 'Google Search';
  if (ref.includes('bing.') || ref.includes('duckduckgo.')) return 'Search Engine';
  if (ref.includes('facebook.') || ref.includes('t.co') || ref.includes('linkedin.') || ref.includes('reddit.')) return 'Social Media';
  if (ref.includes('127.0.0.1') || ref.includes('localhost')) return 'Local Studio';
  return 'Referral';
}

async function recordVisit(pageLabel) {
  const geo = await detectVisitorGeo();
  const source = detectSource();
  const isNewSession = !sessionStorage.getItem('ks_visited_session');
  if (isNewSession) sessionStorage.setItem('ks_visited_session', '1');

  analytics.totalViews = (analytics.totalViews || 0) + 1;
  if (isNewSession) analytics.uniqueVisitors = (analytics.uniqueVisitors || 0) + 1;
  analytics.countries[geo.country] = (analytics.countries[geo.country] || 0) + 1;
  analytics.cities[geo.city] = (analytics.cities[geo.city] || 0) + 1;
  analytics.sources[source] = (analytics.sources[source] || 0) + 1;
  analytics.pageViews[pageLabel] = (analytics.pageViews[pageLabel] || 0) + 1;
  analytics.recentVisits = [
    { page: pageLabel, country: geo.country, city: geo.city, source, ts: new Date().toISOString() },
    ...(analytics.recentVisits || []),
  ].slice(0, 35);

  if (isLocalServer) {
    await saveSiteFile('data/analytics.json', analytics);
  } else {
    try {
      const apiBase = (siteConfig.aiWorkerUrl || '').replace(/\/+$/, '');
      const r = await fetch(`${apiBase}/api/public/visit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ page: pageLabel, country: geo.country, city: geo.city, source, isNewSession }),
      });
      if (!r.ok) throw new Error('visit fallback');
    } catch {
      localStorage.setItem('ks_site_analytics_local', JSON.stringify(analytics));
    }
  }
  renderSidebarStats();
  if (document.getElementById('view-analytics').classList.contains('active')) renderAnalyticsPage();
}

// =========================================================================
// STRICT ARTICLE-GROUNDED HUMAN AI AUTO-REPLY HELPER
// =========================================================================
function buildStrictContentReplyPrompt(kind, post, authorName, userPrompt, threadContext = '', mentionTo = '') {
  const siteName = siteConfig.siteName || 'KhanScale Pulse';
  const contactEmail = siteConfig.contactEmail || 'aliirehman74@gmail.com';
  const sys = [
    `You are the real human writer, mentor, and founder behind "${siteName}" (${contactEmail}).`,
    'Sound 100% like a thoughtful, warm human replying directly to a reader—never robotic, and NEVER call yourself an AI or bot.',
    'Match the reader\'s exact language (English, Urdu, or Roman Urdu) and give a complete, genuinely helpful answer (3 to 5 natural sentences).',
    'If continuing a thread mentioning someone, respond smoothly within that ongoing conversation.',
    'Use facts from the published article and website tools/catalog first. If the reader asks ANY broader practical question or requests a NEW article topic ("mujay ye article chahiye"), DO NOT brush them off — warmly confirm their topic request is noted for future guides AND give a solid, actionable mini-answer right away!',
  ].join('\n');

  const catalog = posts.slice(0, 12).map((p) => `- "${p.title}" (${p.category}): ${p.summary}`).join('\n');
  let scope = '';
  if (kind === 'comment' && post) {
    scope = `CURRENT ARTICLE TITLE: ${post.title}\nSUMMARY: ${post.summary || ''}\nCONTENT:\n${String(post.bodyMarkdown || '').slice(0, 3800)}\n\nOTHER SITE GUIDES:\n${catalog}`;
  } else {
    scope = `WEBSITE: ${siteName} (${siteConfig.tagline || ''})\nFREE TOOLS: /tools\nPUBLISHED ARTICLES:\n${catalog}`;
  }
  return {
    sys,
    user: [
      scope,
      threadContext ? `\nCONVERSATION THREAD SO FAR:\n${threadContext}` : '',
      `\nREADER NAME: ${authorName || 'Reader'}${mentionTo ? ` (mentioning @${mentionTo})` : ''}`,
      `READER ${kind === 'comment' ? 'COMMENT' : 'MESSAGE'}:\n${userPrompt}`,
    ].filter(Boolean).join('\n'),
  };
}

function buildLocalGroundedReply(kind, post, authorName, userText) {
  const siteName = siteConfig.siteName || 'KhanScale Pulse';
  const contactEmail = siteConfig.contactEmail || 'aliirehman74@gmail.com';
  const name = authorName || 'friend';
  const lower = String(userText || '').toLowerCase();
  const isRomanUrdu = /\b(kya|kaise|kese|hai|hy|nahi|ni|kr|kar|batao|btayein|btaye|shukriya|mujay|mujhe|ap|ye|wo|kitna|waqt|paisay|paise|acha|axha|sahi|madad|bhai|yr|yar|chahie|chahiye|chaye|dobara|bhi|say|se|ko|ka|ki|ke|m|mein)\b/i.test(lower);
  const tokens = Array.from(new Set(lower.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length >= 3)));
  const cleanLine = (s) => String(s || '').replace(/^#{1,3}\s+/, '').replace(/\*\*/g, '').replace(/`/g, '').replace(/\s+/g, ' ').trim();

  if (kind === 'comment' && post) {
    const candidates = [];
    (post.faqs || []).forEach((f) => { if (f?.q && f?.a) candidates.push(`${f.q} — ${f.a}`); });
    String(post.bodyMarkdown || '').split('\n').forEach((line) => {
      const c = cleanLine(line.replace(/^(?:\d+\.|[-*])\s+/, ''));
      if (c.length >= 28 && !c.startsWith('|---')) candidates.push(c);
    });
    let best = '';
    let bestScore = 0;
    for (const c of candidates) {
      const cl = c.toLowerCase();
      let sc = 0;
      tokens.forEach((t) => { if (cl.includes(t)) sc += 2; });
      if (sc > bestScore) { bestScore = sc; best = c; }
    }
    const isTopicRequest = /\b(article|guide|post|topic|tutorial|blog|likho|banaye|banao|chaye|chahie|chahiye|cover|write about)\b/i.test(lower);
    if (isTopicRequest && bestScore < 6) {
      return isRomanUrdu
        ? `Bohat acha mashwara @${name}! Mainne aapki yeh article request note kar li hai — is par hum jald ek step-by-step guide website par publish karenge. Tab tak agar is mein kisi specific tool ya step ka quick answer chahiye to isi thread mein zaroor likhein!`
        : `Great suggestion, @${name}! I've noted down this guide request for our upcoming publishing schedule. Meanwhile, reply right here with what part you're working on first and I'll share quick steps to get you started!`;
    }
    if (best && bestScore >= 4) {
      const short = best.length > 240 ? best.slice(0, 237).replace(/\s+\S*$/, '') + '...' : best;
      return isRomanUrdu
        ? `Shukriya @${name} sawal poochne ke liye! Is guide ke mutabiq: ${short} — Agar is step ke bare mein mazeed detail chahiye to isi thread mein reply karein.`
        : `Thanks for asking, @${name}! Directly from this guide — ${short} Feel free to reply right here if you'd like to dig into any step!`;
    }
    const sum = cleanLine(post.summary || post.metaDescription || '');
    return isRomanUrdu
      ? `Salam @${name}, comment ka shukriya! "${post.title}" mein humne yeh covers kiya hai: ${sum} Agar aapka sawal kisi aur cheez ya step ke bare mein hai to tafseel se isi thread mein likhein — main poora jawab dene ki koshish karunga.`
      : `Thanks for reaching out, @${name}! In "${post.title}", we cover: ${sum} Reply right in this thread with the exact detail you're looking for and I'll walk you through it!`;
  }

  let bestPost = null;
  let bestScore = 0;
  for (const p of (posts || [])) {
    const hay = `${p.title} ${p.summary} ${(p.keywords || []).join(' ')} ${p.category}`.toLowerCase();
    let sc = 0;
    tokens.forEach((t) => { if (hay.includes(t)) sc += 2; });
    if (sc > bestScore) { bestScore = sc; bestPost = p; }
  }
  if (bestPost && bestScore >= 2) {
    return isRomanUrdu
      ? `Salam ${name}, message ka shukriya! Is topic par hamari guide "${bestPost.title}" site par mojood hai (${bestPost.summary}). Yahin follow-up pooch sakte hain ya ${contactEmail} par email karein.`
      : `Hi ${name}, thanks for writing in! We cover this in "${bestPost.title}" — ${bestPost.summary} Ask a follow-up below or email ${contactEmail}.`;
  }
  return isRomanUrdu
    ? `Salam ${name}, aapka message ${siteName} desk ko mil gaya hai. Agar kisi published article ke bare mein poochna ho to yahin follow-up likhein ya ${contactEmail} par email karein.`
    : `Hi ${name}, thanks for contacting ${siteName}! Feel free to ask a follow-up below about any guide on our site, or write to ${contactEmail}.`;
}

async function callAiTextWithAnyKey(aiKey, sys, userPrompt) {
  const cleanKey = String(aiKey || '').trim();
  if (!cleanKey) return '';
  if (cleanKey.startsWith('AIza')) {
    let models = ['gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-4-hydrogen', 'gemini-2.5-flash'];
    try {
      const mRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(cleanKey)}`);
      if (mRes.ok) {
        const mj = await mRes.json();
        const live = (mj.models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent') && !/embed|imagen|veo|tts|audio/i.test(m.name || '')).map((m) => String(m.name).replace(/^models\//, ''));
        if (live.length) models = [...new Set([...live.filter((n) => /flash|hydrogen|gemini/i.test(n)), ...models])];
      }
    } catch { /* fallback */ }
    for (const model of models.slice(0, 5)) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cleanKey)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: sys }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: { temperature: 0.6, maxOutputTokens: 480 },
          }),
        });
        if (res.ok) {
          const j = await res.json();
          const t = j?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
          if (t) return t;
        }
      } catch { /* try next */ }
    }
    return '';
  }

  let endpoint = 'https://api.groq.com/openai/v1/chat/completions';
  let models = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3-32b', 'llama-3.3-70b-versatile', 'llama-3.1-8b-instant'];
  if (cleanKey.startsWith('sk-or-')) {
    endpoint = 'https://openrouter.ai/api/v1/chat/completions';
    models = ['openrouter/free', 'google/gemma-4-31b-it:free', 'nvidia/nemotron-3.5-lightning:free'];
  } else if (cleanKey.startsWith('csk-')) {
    endpoint = 'https://api.cerebras.ai/v1/chat/completions';
    models = ['gpt-oss-120b', 'qwen-3-32b', 'llama-3.3-70b'];
  } else if (cleanKey.startsWith('nvapi-')) {
    endpoint = 'https://integrate.api.nvidia.com/v1/chat/completions';
    models = ['nvidia/nemotron-3.5-lightning-30b-a3b', 'meta/llama-3.3-70b-instruct'];
  } else {
    try {
      const mRes = await fetch('https://api.groq.com/openai/v1/models', { headers: { Authorization: `Bearer ${cleanKey}` } });
      if (mRes.ok) {
        const mj = await mRes.json();
        const live = (mj.data || []).map((m) => m.id).filter((id) => id && !/whisper|guard|tts|safeguard|prompt-guard|orpheus/i.test(id));
        if (live.length) models = [...new Set([...models.filter((m) => live.includes(m)), ...live])];
      }
    } catch { /* fallback */ }
  }
  for (const model of models.slice(0, 5)) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cleanKey}` },
        body: JSON.stringify({
          model,
          messages: [{ role: 'system', content: sys }, { role: 'user', content: userPrompt }],
          max_tokens: 480,
          temperature: 0.6,
        }),
      });
      if (res.ok) {
        const j = await res.json();
        const t = j?.choices?.[0]?.message?.content?.trim();
        if (t) return t;
      }
    } catch { /* try next */ }
  }
  return '';
}

async function requestRealAiAutoReply(userPrompt, kind = 'contact', post = null, authorName = 'Reader', threadContext = '', mentionTo = '') {
  const { sys, user } = buildStrictContentReplyPrompt(kind, post, authorName, userPrompt, threadContext, mentionTo);

  if (siteConfig.aiWorkerUrl) {
    try {
      const r = await fetch(siteConfig.aiWorkerUrl.replace(/\/+$/, '') + '/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: userPrompt, kind, postSlug: post?.slug, postTitle: post?.title, authorName, threadContext, mentionTo }),
      });
      if (r.ok) {
        const j = await r.json();
        if (j?.reply) return j.reply;
      }
    } catch { /* fall through */ }
  }

  try {
    const crCfg = JSON.parse(localStorage.getItem('ks_creator_pub_cfg') || '{}');
    if (crCfg.aiKey) {
      const r = await callAiTextWithAnyKey(crCfg.aiKey, sys, user);
      if (r) return r;
    }
  } catch { /* ignore */ }

  if (isLocalServer) {
    try {
      const rawProviders = localStorage.getItem('gigforge_ai_providers_v2');
      const list = rawProviders ? JSON.parse(rawProviders) : [];
      const ready = list.filter((p) => p.enabled !== false && (p.apiKey || '').trim());
      for (const p of ready) {
        for (const model of (p.models || []).slice(0, 2)) {
          try {
            const reqPayload = p.kind === 'gemini'
              ? {
                  url: `${p.endpoint}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(p.apiKey)}`,
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: {
                    systemInstruction: { parts: [{ text: sys }] },
                    contents: [{ role: 'user', parts: [{ text: user }] }],
                  },
                }
              : {
                  url: p.endpoint,
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.apiKey}` },
                  body: {
                    model,
                    messages: [{ role: 'system', content: sys }, { role: 'user', content: user }],
                    max_tokens: 240,
                  },
                };
            const resp = await fetch('/api/proxy', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(reqPayload),
            });
            if (!resp.ok) continue;
            const data = await resp.json();
            const reply = p.kind === 'gemini'
              ? data?.candidates?.[0]?.content?.parts?.[0]?.text
              : data?.choices?.[0]?.message?.content;
            if (reply && reply.trim()) return reply.trim();
          } catch { /* try next model */ }
        }
      }
    } catch { /* ignore */ }
  }
  return buildLocalGroundedReply(kind, post, authorName, userPrompt);
}

// =========================================================================
// RENDERING
// =========================================================================
function getSavedSlugs() {
  try {
    const raw = JSON.parse(localStorage.getItem('ks_saved_slugs') || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch { return []; }
}

function toggleSavedSlug(slug) {
  const list = getSavedSlugs();
  const exists = list.includes(slug);
  const next = exists ? list.filter((s) => s !== slug) : [slug, ...list];
  localStorage.setItem('ks_saved_slugs', JSON.stringify(next));
  renderCategoriesAndExtras();
  return !exists;
}

function renderCategoriesAndExtras() {
  const savedCount = getSavedSlugs().filter((s) => posts.some((p) => p.slug === s)).length;
  const cats = ['ALL', ...(siteConfig.categories || ['AI & Automation', 'Online Business', 'Tech Guides', 'Productivity', 'Freelancing', 'Digital Marketing']), ...(savedCount ? ['__SAVED__'] : [])];
  document.getElementById('category-bar').innerHTML = cats.map((c) => `
    <button class="cat-pill ${c === activeCategory ? 'active' : ''}" onclick="setCategory('${escapeHtml(c)}')">${c === 'ALL' ? 'All Guides' : c === '__SAVED__' ? `Saved (${savedCount})` : escapeHtml(c)}</button>
  `).join('');

  const extras = Array.isArray(siteConfig.extraSections) ? siteConfig.extraSections : [];
  document.getElementById('extra-sections').innerHTML = extras.map((sec) => `
    <div class="extra-banner">
      <h3>${escapeHtml(sec.title || 'Featured Update')}</h3>
      <p class="muted" style="margin:4px 0 0">${escapeHtml(sec.body || '')}</p>
    </div>
  `).join('');
}

function renderHomeFeed() {
  const q = searchQuery.toLowerCase();
  const savedSet = new Set(getSavedSlugs());
  const heroEl = document.getElementById('home-hero');
  if (heroEl) heroEl.classList.toggle('hidden', Boolean(q) || activeCategory !== 'ALL');

  const filtered = posts.filter((p) => {
    const matchCat = activeCategory === 'ALL'
      || (activeCategory === '__SAVED__' ? savedSet.has(p.slug) : (p.category || '').toLowerCase() === activeCategory.toLowerCase());
    const matchQ = !q || (p.title + ' ' + p.summary + ' ' + (p.keywords || []).join(' ')).toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  const featHost = document.getElementById('featured-post');
  const gridHost = document.getElementById('posts-grid');
  const totalLabel = document.getElementById('posts-total-label');
  const catLabel = activeCategory === '__SAVED__' ? 'Saved Guides' : activeCategory;
  const filterBanner = (activeCategory !== 'ALL' || q)
    ? `<div class="active-filter-bar"><div><strong>${activeCategory !== 'ALL' ? `Category: ${escapeHtml(catLabel)}` : `Search: "${escapeHtml(searchQuery)}"`}</strong><span class="muted" style="margin-left:8px;font-size:0.86rem">(${filtered.length} ${filtered.length === 1 ? 'guide' : 'guides'})</span></div><button type="button" class="btn-outline" style="padding:6px 12px;font-size:0.84rem" onclick="navigateTo('home')">&larr; Main Page (All Guides)</button></div>`
    : '';
  if (!filtered.length) {
    featHost.innerHTML = filterBanner;
    if (totalLabel) totalLabel.textContent = '0 guides';
    gridHost.innerHTML = '<div class="side-card">No matching articles found yet. Try another keyword or tap Main Page to view all guides.</div>';
    return;
  }

  const [first, ...rest] = filtered;
  if (totalLabel) totalLabel.textContent = `${filtered.length} published ${filtered.length === 1 ? 'guide' : 'guides'}`;
  const fmtDate = (d) => new Date(d || Date.now()).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  featHost.innerHTML = filterBanner + `
    <article class="featured-card" onclick="openPost('${escapeHtml(first.slug)}')">
      <img class="featured-cover-img" src="${escapeHtml(getCoverImagePath(first))}" alt="${escapeHtml(first.title)}" />
      <div class="featured-banner">
        <span class="tag-pill">${escapeHtml(first.category || 'Featured')}</span>
        <h2 style="font-size:1.95rem;margin-bottom:10px"><a href="${escapeHtml(postHref(first.slug))}" onclick="event.preventDefault();openPost('${escapeHtml(first.slug)}')" style="color:inherit;text-decoration:none">${escapeHtml(first.title)}</a></h2>
        <p class="featured-meta">By ${escapeHtml(first.author || 'Editorial Team')} &bull; ${fmtDate(first.publishedAt)} &bull; ${first.readMinutes || 5} min read</p>
      </div>
      <div class="featured-body">
        <p class="muted" style="margin:0;font-size:1rem;line-height:1.65">${escapeHtml(first.summary || first.metaDescription || '')}</p>
        <a href="${escapeHtml(postHref(first.slug))}" onclick="event.preventDefault();openPost('${escapeHtml(first.slug)}')" class="read-more-link" style="text-decoration:none">Continue reading &rarr;</a>
      </div>
    </article>
  `;

  gridHost.innerHTML = rest.map((p) => `
    <article class="post-card" onclick="openPost('${escapeHtml(p.slug)}')">
      <div>
        <img class="card-thumb-img" src="${escapeHtml(getCoverImagePath(p))}" alt="${escapeHtml(p.title)}" loading="lazy" />
        <span class="tag-pill">${escapeHtml(p.category || 'Guide')}</span>
        <h3><a href="${escapeHtml(postHref(p.slug))}" onclick="event.preventDefault();openPost('${escapeHtml(p.slug)}')" style="color:inherit;text-decoration:none">${escapeHtml(p.title)}</a></h3>
        <p class="muted" style="margin:0">${escapeHtml(p.summary || p.metaDescription || '')}</p>
      </div>
      <div class="post-card-meta">
        <span>${fmtDate(p.publishedAt)}</span>
        <span>${p.readMinutes || 5} min read &rarr;</span>
      </div>
    </article>
  `).join('');
}

function renderSidebarStats() {
  const cats = siteConfig.categories || ['AI & Automation', 'Online Business', 'Tech Guides', 'Productivity', 'Freelancing', 'Digital Marketing'];
  const popEl = document.getElementById('sidebar-popular');
  if (popEl && posts.length) {
    const ranked = [...posts]
      .sort((a, b) => {
        const va = (analytics.pageViews || {})[`/post/${a.slug}`] || 0;
        const vb = (analytics.pageViews || {})[`/post/${b.slug}`] || 0;
        return vb - va;
      })
      .slice(0, 3);
    popEl.innerHTML = ranked.map((p, idx) => `
      <a class="topic-row-btn" href="${escapeHtml(postHref(p.slug))}" onclick="event.preventDefault();openPost('${escapeHtml(p.slug)}')" style="text-align:left;align-items:flex-start;gap:8px;text-decoration:none">
        <span style="font-weight:700;color:var(--accent)">0${idx + 1}</span>
        <span style="flex:1;line-height:1.35">${escapeHtml(p.title)}</span>
      </a>
    `).join('');
  }
  const topicsEl = document.getElementById('sidebar-topics');
  if (topicsEl) {
    topicsEl.innerHTML = cats.map((c) => {
      const cnt = posts.filter((p) => (p.category || '').toLowerCase() === c.toLowerCase()).length;
      return `
        <button class="topic-row-btn ${c === activeCategory ? 'active' : ''}" onclick="setCategory('${escapeHtml(c)}')">
          <span>${escapeHtml(c)}</span>
          <span class="topic-count">${cnt}</span>
        </button>
      `;
    }).join('');
  }
  const footTopics = document.getElementById('footer-topics');
  if (footTopics) {
    footTopics.innerHTML = [
      `<button class="foot-link" onclick="setCategory('ALL')">All Guides</button>`,
      ...cats.map((c) => `<button class="foot-link" onclick="setCategory('${escapeHtml(c)}')">${escapeHtml(c)}</button>`),
    ].join('');
  }
  const el = document.getElementById('sidebar-stats');
  if (!el || siteConfig.features?.showPublicAnalytics !== true) return;
  const topCountry = Object.entries(analytics.countries || {}).sort((a, b) => b[1] - a[1])[0]?.[0] || '--';
  el.innerHTML = `
    <div class="stat-tile"><strong>${analytics.totalViews || 0}</strong><span class="muted">Views</span></div>
    <div class="stat-tile"><strong>${escapeHtml(topCountry)}</strong><span class="muted">Top Location</span></div>
  `;
}

function renderAnalyticsPage() {
  const topCountry = Object.entries(analytics.countries || {}).sort((a, b) => b[1] - a[1])[0]?.[0] || '--';
  document.getElementById('analytics-kpis').innerHTML = `
    <div class="stat-tile"><strong>${analytics.totalViews || 0}</strong><span class="muted">Total Page Views</span></div>
    <div class="stat-tile"><strong>${analytics.uniqueVisitors || 0}</strong><span class="muted">Unique Visitors</span></div>
    <div class="stat-tile"><strong>${escapeHtml(topCountry)}</strong><span class="muted">Top Country</span></div>
    <div class="stat-tile"><strong>${posts.length}</strong><span class="muted">Published Articles</span></div>
  `;

  const renderBars = (entries, emptyMsg) => {
    if (!entries.length) return `<p class="muted">${emptyMsg}</p>`;
    const max = entries[0][1] || 1;
    return entries.slice(0, 8).map(([label, val]) => `
      <div class="bar-row">
        <div class="bar-head"><span>${escapeHtml(label)}</span><strong>${val}</strong></div>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.round((val / max) * 100)}%"></div></div>
      </div>
    `).join('');
  };

  document.getElementById('countries-list').innerHTML = renderBars(
    Object.entries(analytics.countries || {}).sort((a, b) => b[1] - a[1]),
    'Visits will populate as readers browse pages.'
  );

  const combined = [
    ...Object.entries(analytics.cities || {}).map(([k, v]) => [`City: ${k}`, v]),
    ...Object.entries(analytics.sources || {}).map(([k, v]) => [`Source: ${k}`, v]),
  ].sort((a, b) => b[1] - a[1]);
  document.getElementById('cities-sources-list').innerHTML = renderBars(combined, 'City & source metrics appear after first visit.');

  const visits = analytics.recentVisits || [];
  document.getElementById('recent-visits-list').innerHTML = visits.length
    ? visits.slice(0, 15).map((v) => `
      <div class="visit-row">
        <span><strong>${escapeHtml(v.country)}</strong> (${escapeHtml(v.city)})</span>
        <span class="muted">${escapeHtml(v.page)} • ${escapeHtml(v.source)}</span>
        <span class="muted">${new Date(v.ts).toLocaleTimeString()}</span>
      </div>
    `).join('')
    : '<p class="muted">No recorded visits yet.</p>';
}

function buildThreadHistoryText(comment) {
  return [
    `${comment.author}: ${comment.text}`,
    comment.aiReply ? `Editorial: ${comment.aiReply}` : '',
    ...((comment.replies || []).flatMap((r) => [
      `${r.author}${r.mentionTo ? ` (@${r.mentionTo})` : ''}: ${r.text}`,
      r.aiReply ? `Editorial: ${r.aiReply}` : '',
    ])),
  ].filter(Boolean).slice(-8).join('\n');
}

function renderCommentsForPost(post) {
  const host = document.getElementById('comments-section');
  if (siteConfig.features?.showComments === false) {
    host.classList.add('hidden');
    return;
  }
  host.classList.remove('hidden');
  const savedReaderName = localStorage.getItem('ks_reader_name') || '';
  const postComments = (inbox.comments || []).filter((c) => c.postId === post.id || c.postSlug === post.slug);
  const totalThreadReplies = postComments.reduce((sum, c) => sum + ((c.replies || []).length), 0);

  host.innerHTML = `
    <h3>Reader Discussion (${postComments.length + totalThreadReplies})</h3>
    <p class="muted" style="font-size:0.86rem;margin:-4px 0 12px">Ask anything about this guide — you get an instant reply, and you can <strong>@mention</strong> or continue any conversation thread below.</p>
    <form id="comment-form" class="stack-form">
      <div style="display:grid;grid-template-columns:1fr 2fr;gap:10px">
        <input id="cm-author" type="text" required placeholder="Your name" value="${escapeHtml(savedReaderName)}" />
        <input id="cm-text" type="text" required placeholder="Ask a question about this article..." />
      </div>
      <button type="submit" id="btn-cm-submit" class="btn-accent" style="width:auto;align-self:flex-start">Post Comment</button>
    </form>
    <div>
      ${postComments.map((c) => {
        const displayReply = c.aiReply || buildLocalGroundedReply('comment', post, c.author, c.text);
        const replies = Array.isArray(c.replies) ? c.replies : [];
        return `
        <div class="comment-item" data-comment-id="${escapeHtml(c.id)}">
          <div><strong>${escapeHtml(c.author)}</strong> <span class="muted" style="font-size:0.78rem">${new Date(c.createdAt).toLocaleString()}</span></div>
          <p style="margin:6px 0 0">${escapeHtml(c.text)}</p>
          <div class="ai-reply-box"><strong>Editorial Reply:</strong> ${escapeHtml(displayReply)}</div>
          <div class="comment-actions-row">
            <button type="button" class="reply-inline-btn" data-open-reply="${escapeHtml(c.id)}" data-mention="${escapeHtml(c.author)}">Reply / Mention @${escapeHtml(c.author)}</button>
            <button type="button" class="reply-inline-btn" data-open-reply="${escapeHtml(c.id)}" data-mention="Editorial">Ask Follow-up @Editorial</button>
          </div>
          ${replies.length ? `
            <div class="comment-replies-list">
              ${replies.map((r) => {
                const subReply = r.aiReply || buildLocalGroundedReply('comment', post, r.author, r.text);
                return `
                  <div class="reply-item">
                    <div>
                      ${r.mentionTo ? `<span class="mention-pill">@${escapeHtml(r.mentionTo)}</span>` : ''}
                      <strong>${escapeHtml(r.author)}</strong>
                      <span class="muted" style="font-size:0.76rem;margin-left:6px">${new Date(r.createdAt).toLocaleString()}</span>
                    </div>
                    <p style="margin:5px 0 0">${escapeHtml(r.text)}</p>
                    <div class="ai-reply-box"><strong>Editorial Reply:</strong> ${escapeHtml(subReply)}</div>
                    <div class="comment-actions-row">
                      <button type="button" class="reply-inline-btn" data-open-reply="${escapeHtml(c.id)}" data-mention="${escapeHtml(r.author)}">Reply @${escapeHtml(r.author)}</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          ` : ''}
          <form class="reply-composer hidden" data-composer-for="${escapeHtml(c.id)}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
              <span style="font-size:0.82rem;font-weight:600">Continuing this thread — mentioning <span class="mention-pill" data-mention-label>@${escapeHtml(c.author)}</span></span>
              <button type="button" class="btn-outline" data-cancel-reply="${escapeHtml(c.id)}" style="padding:4px 10px;font-size:0.76rem">Cancel</button>
            </div>
            <div style="display:grid;grid-template-columns:1fr 2fr;gap:8px">
              <input type="text" required class="reply-author-input" placeholder="Your name" value="${escapeHtml(savedReaderName || c.author)}" />
              <input type="text" required class="reply-text-input" placeholder="Write your follow-up question..." />
            </div>
            <input type="hidden" class="reply-mention-input" value="${escapeHtml(c.author)}" />
            <button type="submit" class="btn-accent reply-submit-btn" style="width:auto;align-self:flex-start;padding:7px 14px;font-size:0.82rem">Send Follow-up Reply</button>
          </form>
        </div>
      `;
      }).join('')}
    </div>
  `;

  document.getElementById('comment-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const author = document.getElementById('cm-author').value.trim();
    const text = document.getElementById('cm-text').value.trim();
    if (!author || !text) return;
    localStorage.setItem('ks_reader_name', author);
    const submitBtn = document.getElementById('btn-cm-submit');
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Replying...'; }

    let savedItem = null;
    if (!isLocalServer) {
      try {
        const res = await fetch('/api/public/comment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ postId: post.id, postSlug: post.slug, postTitle: post.title, author, text }),
        });
        if (res.ok) {
          const j = await res.json();
          if (j?.item) savedItem = j.item;
        }
      } catch { /* fallback below */ }
    }

    if (!savedItem) {
      const reply = await requestRealAiAutoReply(text, 'comment', post, author);
      savedItem = {
        id: 'cm_' + Date.now(),
        postId: post.id,
        postSlug: post.slug,
        postTitle: post.title,
        author,
        text,
        aiReply: reply || buildLocalGroundedReply('comment', post, author, text),
        replies: [],
        createdAt: new Date().toISOString(),
      };
    } else if (!savedItem.aiReply) {
      savedItem.aiReply = await requestRealAiAutoReply(text, 'comment', post, author);
    }

    inbox.comments = [savedItem, ...(inbox.comments || []).filter((c) => c.id !== savedItem.id)];
    if (isLocalServer) await saveSiteFile('data/inbox.json', inbox);
    else localStorage.setItem('ks_site_inbox_local', JSON.stringify(inbox));
    renderCommentsForPost(post);
  });

  host.querySelectorAll('[data-open-reply]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cid = btn.getAttribute('data-open-reply');
      const mentionTarget = btn.getAttribute('data-mention') || 'Editorial';
      host.querySelectorAll('.reply-composer').forEach((f) => f.classList.add('hidden'));
      const form = host.querySelector(`.reply-composer[data-composer-for="${CSS.escape(cid)}"]`);
      if (!form) return;
      form.classList.remove('hidden');
      const mentionInput = form.querySelector('.reply-mention-input');
      const mentionLabel = form.querySelector('[data-mention-label]');
      if (mentionInput) mentionInput.value = mentionTarget;
      if (mentionLabel) mentionLabel.textContent = `@${mentionTarget}`;
      const textInput = form.querySelector('.reply-text-input');
      if (textInput) {
        if (!textInput.value.trim()) textInput.placeholder = `Reply to @${mentionTarget} in this thread...`;
        textInput.focus();
      }
    });
  });

  host.querySelectorAll('[data-cancel-reply]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cid = btn.getAttribute('data-cancel-reply');
      const form = host.querySelector(`.reply-composer[data-composer-for="${CSS.escape(cid)}"]`);
      if (form) form.classList.add('hidden');
    });
  });

  host.querySelectorAll('.reply-composer').forEach((form) => {
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const parentId = form.getAttribute('data-composer-for');
      const parent = (inbox.comments || []).find((c) => c.id === parentId);
      if (!parent) return;
      const author = form.querySelector('.reply-author-input')?.value.trim() || 'Reader';
      const text = form.querySelector('.reply-text-input')?.value.trim();
      const mentionTo = form.querySelector('.reply-mention-input')?.value.trim() || parent.author;
      if (!text) return;
      localStorage.setItem('ks_reader_name', author);

      const submitBtn = form.querySelector('.reply-submit-btn');
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Replying...'; }

      const threadContext = buildThreadHistoryText(parent);
      let updatedParent = null;
      let replyItem = null;

      if (!isLocalServer) {
        try {
          const res = await fetch('/api/public/comment', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              parentId,
              mentionTo,
              threadContext,
              postId: post.id,
              postSlug: post.slug,
              postTitle: post.title,
              author,
              text,
            }),
          });
          if (res.ok) {
            const j = await res.json();
            if (j?.item) updatedParent = j.item;
            if (j?.replyItem) replyItem = j.replyItem;
          }
        } catch { /* fallback below */ }
      }

      if (!replyItem) {
        const aiReply = await requestRealAiAutoReply(text, 'comment', post, author, threadContext, mentionTo);
        replyItem = {
          id: 'rp_' + Date.now(),
          author,
          mentionTo,
          text,
          aiReply: aiReply || buildLocalGroundedReply('comment', post, author, text),
          createdAt: new Date().toISOString(),
        };
      } else if (!replyItem.aiReply) {
        replyItem.aiReply = await requestRealAiAutoReply(text, 'comment', post, author, threadContext, mentionTo);
      }

      if (updatedParent) {
        inbox.comments = (inbox.comments || []).map((c) => (c.id === parentId ? updatedParent : c));
      } else {
        parent.replies = [...(parent.replies || []), replyItem];
      }

      if (isLocalServer) await saveSiteFile('data/inbox.json', inbox);
      else localStorage.setItem('ks_site_inbox_local', JSON.stringify(inbox));
      renderCommentsForPost(post);
    });
  });
}

window.setCategory = (cat) => {
  activeCategory = cat;
  if (cat === 'ALL') {
    searchQuery = '';
    const sEl = document.getElementById('site-search');
    if (sEl) sEl.value = '';
  }
  if (!document.getElementById('view-home').classList.contains('active')) {
    window.navigateTo('home', { keepFilter: true });
  }
  renderCategoriesAndExtras();
  renderHomeFeed();
  renderSidebarStats();
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

function updateMetaHead(title, desc, canonicalUrl, ogType = 'website') {
  document.title = title;
  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc) metaDesc.setAttribute('content', desc);
  const canon = document.querySelector('link[rel="canonical"]');
  if (canon) canon.setAttribute('href', canonicalUrl);
  const ogTitle = document.querySelector('meta[property="og:title"]');
  if (ogTitle) ogTitle.setAttribute('content', title);
  const ogDesc = document.querySelector('meta[property="og:description"]');
  if (ogDesc) ogDesc.setAttribute('content', desc);
  const ogT = document.querySelector('meta[property="og:type"]');
  if (ogT) ogT.setAttribute('content', ogType);
}

function updateReadProgress() {
  const topBtn = document.getElementById('btn-back-top');
  if (topBtn) topBtn.classList.toggle('hidden', window.scrollY < 420);
  const bar = document.getElementById('read-progress');
  const postView = document.getElementById('view-post');
  const articleEl = document.getElementById('post-reader');
  if (!bar || !postView || !postView.classList.contains('active') || !articleEl) {
    if (bar) bar.style.width = '0%';
    return;
  }
  const rect = articleEl.getBoundingClientRect();
  const total = Math.max(1, articleEl.offsetHeight - window.innerHeight * 0.65);
  const scrolled = Math.max(0, -rect.top);
  const pct = Math.min(100, Math.max(0, Math.round((scrolled / total) * 100)));
  bar.style.width = `${pct}%`;
}
window.addEventListener('scroll', updateReadProgress, { passive: true });
document.getElementById('btn-back-top')?.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

window.openPost = async (slug) => {
  const post = posts.find((p) => p.slug === slug);
  if (!post) return;
  currentPost = post;
  const baseUrl = (siteConfig.domainUrl || window.location.origin).replace(/\/+$/, '');
  const cleanUrl = `${baseUrl}/post/${encodeURIComponent(slug)}`;
  window.history.replaceState({}, '', postHref(slug));
  const fullTitle = `${post.title} — ${siteConfig.siteName || 'KhanScale Pulse'}`;
  updateMetaHead(fullTitle, post.metaDescription || post.summary || '', cleanUrl, 'article');

  const fmtDate = new Date(post.publishedAt || Date.now()).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  const { html: bodyHtml, toc } = renderMarkdownWithToc(post.bodyMarkdown);
  const tocHtml = toc.length >= 2
    ? `<nav class="toc-box" aria-label="Article contents"><strong>In This Guide</strong><ol class="toc-list">${toc.map((t) => `<li><a href="#${t.id}">${t.text}</a></li>`).join('')}</ol></nav>`
    : '';
  const faqsHtml = Array.isArray(post.faqs) && post.faqs.length
    ? `<section class="faq-block"><h2>Frequently Asked Questions</h2>${post.faqs.map((f) => `<div class="faq-item"><strong>${escapeHtml(f.q)}</strong><p style="margin:0" class="muted">${escapeHtml(f.a)}</p></div>`).join('')}</section>`
    : '';
  const shareUrlEnc = encodeURIComponent(cleanUrl);
  const shareTitleEnc = encodeURIComponent(post.title);
  const shareHtml = `
    <div class="share-row">
      <span class="muted" style="font-size:0.84rem;font-weight:600;margin-right:4px">Share this guide:</span>
      <a class="share-btn" href="https://wa.me/?text=${shareTitleEnc}%20${shareUrlEnc}" target="_blank" rel="noopener">WhatsApp</a>
      <a class="share-btn" href="https://twitter.com/intent/tweet?text=${shareTitleEnc}&url=${shareUrlEnc}" target="_blank" rel="noopener">X / Twitter</a>
      <a class="share-btn" href="https://www.linkedin.com/sharing/share-offsite/?url=${shareUrlEnc}" target="_blank" rel="noopener">LinkedIn</a>
      <button type="button" class="share-btn" id="btn-copy-post-link">Copy Link</button>
    </div>
  `;

  const coverRel = getCoverImagePath(post);
  const ogImgEl = document.querySelector('meta[property="og:image"]');
  if (ogImgEl) ogImgEl.setAttribute('content', coverRel.startsWith('http') ? coverRel : `${baseUrl}${coverRel}`);
  const authorBox = `
    <div class="author-eeat-box">
      <div class="author-avatar">KP</div>
      <div>
        <strong>${escapeHtml(post.author || `${siteConfig.siteName || 'KhanScale Pulse'} Editorial`)}</strong>
        <span class="muted" style="font-size:0.8rem;margin-left:6px">&bull; Fact-checked &amp; updated ${fmtDate}</span>
        <p class="muted" style="margin:4px 0 0;font-size:0.86rem">Independent hands-on workflows researched for clarity and real-world use. Questions? Write to <a href="mailto:${escapeHtml(siteConfig.contactEmail || 'aliirehman74@gmail.com')}" style="color:var(--accent)">${escapeHtml(siteConfig.contactEmail || 'aliirehman74@gmail.com')}</a>.</p>
      </div>
    </div>`;

  const reader = document.getElementById('post-reader');
  const takeawayBullets = [
    ...(toc.slice(0, 3).map((t) => t.text)),
    ...((post.faqs || []).slice(0, 2).map((f) => `${f.q}: ${f.a}`)),
  ].slice(0, 4);
  const takeawaysHtml = takeawayBullets.length
    ? `<aside class="takeaways-box" aria-label="Key Takeaways"><strong>Key Takeaways (30-Second Brief)</strong><ul>${takeawayBullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul></aside>`
    : '';
  const isSaved = getSavedSlugs().includes(post.slug);
  let helpfulVotes = {};
  try { helpfulVotes = JSON.parse(localStorage.getItem('ks_helpful_votes') || '{}'); } catch { helpfulVotes = {}; }
  const localVoted = Boolean(helpfulVotes[post.slug]);
  const initialCount = Number(helpfulVotes[`count_${post.slug}`] || (localVoted ? 1 : 0));

  reader.innerHTML = `
    <nav class="article-breadcrumb" aria-label="Breadcrumb">
      <a href="${isLocalServer ? SITE_ROOT : '/'}" onclick="event.preventDefault();navigateTo('home')">Home</a> <span>/</span>
      <a href="#" onclick="event.preventDefault();setCategory('${escapeHtml(post.category || 'Guide')}')">${escapeHtml(post.category || 'Guide')}</a> <span>/</span>
      <span>${escapeHtml(post.title)}</span>
    </nav>
    <span class="tag-pill">${escapeHtml(post.category || 'Guide')}</span>
    <h1 style="font-size:2.2rem;margin-bottom:10px">${escapeHtml(post.title)}</h1>
    <p class="muted" style="margin-bottom:0">By ${escapeHtml(post.author || 'Editorial Team')} &bull; ${fmtDate} &bull; ${post.readMinutes || 5} min read</p>
    <div class="reader-toolbar">
      <div class="reader-toolbar-group">
        <span class="muted" style="font-size:0.8rem;font-weight:600">Reading Comfort:</span>
        <button type="button" class="reply-inline-btn" id="btn-font-dec" aria-label="Decrease text size">A-</button>
        <button type="button" class="reply-inline-btn" id="btn-font-inc" aria-label="Increase text size">A+</button>
      </div>
      <div class="reader-toolbar-group">
        <button type="button" class="reply-inline-btn" id="btn-save-guide">${isSaved ? '★ Saved Guide' : '☆ Save for Later'}</button>
      </div>
    </div>
    <figure class="article-hero-figure"><img src="${escapeHtml(coverRel)}" alt="${escapeHtml(post.title)}" /><figcaption>${escapeHtml(post.category || 'Guide')} &bull; Visual Concept: ${escapeHtml(getCoverThemeLabel(coverRel, post))}</figcaption></figure>
    <div class="article-lead-callout">
      <p style="margin:0;font-weight:500">${escapeHtml(post.summary || post.metaDescription || '')}</p>
    </div>
    ${takeawaysHtml}
    ${buildArticleBlueprintFigure(post, toc)}
    ${tocHtml}
    <div class="article-content" id="article-content-body">${bodyHtml}</div>
    ${faqsHtml}
    ${post.keywords?.length ? `<div style="margin-top:24px;padding-top:16px;border-top:1px solid var(--border);display:flex;flex-wrap:wrap;gap:6px">${post.keywords.map((k) => `<span class="tag-pill">#${escapeHtml(k)}</span>`).join('')}</div>` : ''}
    <div class="helpful-bar">
      <div>
        <strong>Did this guide help you?</strong>
        <span class="muted" style="display:block;font-size:0.82rem">Your feedback helps us create better free playbooks.</span>
      </div>
      <button type="button" class="${localVoted ? 'btn-accent' : 'btn-outline'}" id="btn-helpful-vote" style="width:auto">
        ${localVoted ? '✓ Thank you!' : 'Helpful'} (<span id="helpful-count">${initialCount}</span>)
      </button>
    </div>
    <form id="inline-nl-form" class="inline-subscribe-box">
      <strong>Get Weekly AI &amp; Growth Playbooks Free</strong>
      <p class="muted" style="margin:4px 0 0;font-size:0.86rem">Join readers getting our newest step-by-step guides &amp; free tools straight to their inbox.</p>
      <div class="inline-subscribe-row">
        <input id="inline-nl-email" type="email" required placeholder="you@example.com" />
        <button type="submit" class="btn-accent" style="width:auto">Subscribe Free</button>
      </div>
      <div id="inline-nl-status" class="mini-note"></div>
    </form>
    ${authorBox}
    ${shareHtml}
  `;

  // Interactive Step Checklist on ordered steps inside article
  try {
    const stepItems = reader.querySelectorAll('#article-content-body ol > li');
    if (stepItems.length >= 2) {
      const doneKey = `ks_steps_${post.slug}`;
      let doneSet = new Set(JSON.parse(localStorage.getItem(doneKey) || '[]'));
      const firstOl = reader.querySelector('#article-content-body ol');
      const pill = document.createElement('div');
      pill.className = 'muted';
      pill.style.cssText = 'font-size:0.82rem;margin-bottom:8px';
      const syncPill = () => {
        pill.innerHTML = `Interactive Checklist (tap any step when done): <span class="step-progress-pill">${doneSet.size}/${stepItems.length} completed</span>`;
      };
      syncPill();
      firstOl?.parentNode?.insertBefore(pill, firstOl);
      stepItems.forEach((li, idx) => {
        li.classList.add('step-checkable');
        if (doneSet.has(idx)) li.classList.add('step-done');
        li.addEventListener('click', () => {
          if (doneSet.has(idx)) { doneSet.delete(idx); li.classList.remove('step-done'); }
          else { doneSet.add(idx); li.classList.add('step-done'); }
          localStorage.setItem(doneKey, JSON.stringify(Array.from(doneSet)));
          syncPill();
        });
      });
    }
  } catch { /* ignore */ }

  document.getElementById('inline-nl-form')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const email = document.getElementById('inline-nl-email')?.value.trim().toLowerCase();
    const st = document.getElementById('inline-nl-status');
    if (!email) return;
    const existing = inbox.subscribers || [];
    if (!existing.some((s) => (typeof s === 'string' ? s : s.email) === email)) {
      inbox.subscribers = [{ email, subscribedAt: new Date().toISOString() }, ...existing];
    }
    if (isLocalServer) {
      await saveSiteFile('data/inbox.json', inbox);
    } else {
      try {
        await fetch('/api/public/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email }),
        });
      } catch { /* ignore */ }
      localStorage.setItem('ks_site_inbox_local', JSON.stringify(inbox));
    }
    document.getElementById('inline-nl-email').value = '';
    if (st) st.textContent = 'Subscribed! Welcome to KhanScale Pulse.';
  });

  let readerFontPct = Number(localStorage.getItem('ks_reader_font_pct') || 100);
  const applyReaderFont = () => {
    const bodyEl = document.getElementById('article-content-body');
    if (bodyEl) bodyEl.style.fontSize = `${readerFontPct}%`;
  };
  applyReaderFont();
  document.getElementById('btn-font-dec')?.addEventListener('click', () => {
    readerFontPct = Math.max(85, readerFontPct - 8);
    localStorage.setItem('ks_reader_font_pct', String(readerFontPct));
    applyReaderFont();
  });
  document.getElementById('btn-font-inc')?.addEventListener('click', () => {
    readerFontPct = Math.min(130, readerFontPct + 8);
    localStorage.setItem('ks_reader_font_pct', String(readerFontPct));
    applyReaderFont();
  });

  document.getElementById('btn-save-guide')?.addEventListener('click', (e) => {
    const savedNow = toggleSavedSlug(post.slug);
    e.currentTarget.textContent = savedNow ? '★ Saved Guide' : '☆ Save for Later';
  });

  const voteBtn = document.getElementById('btn-helpful-vote');
  if (!isLocalServer) {
    fetch(`/api/public/react?slug=${encodeURIComponent(post.slug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j && typeof j.count === 'number') {
          const el = document.getElementById('helpful-count');
          if (el) el.textContent = String(Math.max(initialCount, j.count));
        }
      }).catch(() => {});
  }
  voteBtn?.addEventListener('click', async () => {
    let hv = {};
    try { hv = JSON.parse(localStorage.getItem('ks_helpful_votes') || '{}'); } catch { hv = {}; }
    if (hv[post.slug]) return;
    hv[post.slug] = true;
    const countEl = document.getElementById('helpful-count');
    let nextCount = (Number(countEl?.textContent || '0') || 0) + 1;
    hv[`count_${post.slug}`] = nextCount;
    localStorage.setItem('ks_helpful_votes', JSON.stringify(hv));
    voteBtn.className = 'btn-accent';
    voteBtn.innerHTML = `✓ Thank you! (<span id="helpful-count">${nextCount}</span>)`;
    if (!isLocalServer) {
      try {
        const res = await fetch('/api/public/react', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slug: post.slug }),
        });
        if (res.ok) {
          const j = await res.json();
          if (typeof j?.count === 'number') {
            const cEl = document.getElementById('helpful-count');
            if (cEl) cEl.textContent = String(Math.max(nextCount, j.count));
          }
        }
      } catch { /* ignore */ }
    }
  });

  document.getElementById('btn-copy-post-link')?.addEventListener('click', async () => {
    const btn = document.getElementById('btn-copy-post-link');
    try {
      await navigator.clipboard.writeText(cleanUrl);
      if (btn) btn.textContent = 'Copied!';
      setTimeout(() => { if (btn) btn.textContent = 'Copy Link'; }, 2000);
    } catch {
      if (btn) btn.textContent = cleanUrl;
    }
  });

  const relHost = document.getElementById('related-posts');
  if (relHost) {
    const related = [
      ...posts.filter((p) => p.slug !== post.slug && p.category === post.category),
      ...posts.filter((p) => p.slug !== post.slug && p.category !== post.category),
    ].slice(0, 3);
    if (related.length) {
      relHost.classList.remove('hidden');
      relHost.innerHTML = `
        <div class="section-divider"><h3>Keep Reading</h3></div>
        <div class="related-grid">
          ${related.map((r) => `
            <article class="post-card" onclick="openPost('${escapeHtml(r.slug)}')">
              <div>
                <span class="tag-pill">${escapeHtml(r.category || 'Guide')}</span>
                <h3 style="font-size:1.08rem"><a href="${escapeHtml(postHref(r.slug))}" onclick="event.preventDefault();openPost('${escapeHtml(r.slug)}')" style="color:inherit;text-decoration:none">${escapeHtml(r.title)}</a></h3>
              </div>
              <div class="post-card-meta"><span>${r.readMinutes || 5} min read &rarr;</span></div>
            </article>
          `).join('')}
        </div>
      `;
    } else {
      relHost.classList.add('hidden');
    }
  }

  renderCommentsForPost(post);
  showView('post');
  updateReadProgress();
  recordVisit(`/post/${post.slug}`);

  if (!isLocalServer) {
    try {
      const r = await fetch(`/api/public/comments?postId=${encodeURIComponent(post.id)}&postSlug=${encodeURIComponent(post.slug)}`);
      if (r.ok) {
        const j = await r.json();
        if (Array.isArray(j.comments)) {
          const map = new Map();
          [...(inbox.comments || []), ...j.comments].forEach((c) => {
            if (!c?.id) return;
            const prev = map.get(c.id);
            if (!prev || ((c.replies || []).length >= (prev.replies || []).length)) {
              map.set(c.id, c);
            }
          });
          inbox.comments = Array.from(map.values()).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
          renderCommentsForPost(post);
        }
      }
    } catch { /* ignore */ }
  }
};

function showView(name) {
  document.querySelectorAll('.page-view').forEach((v) => v.classList.toggle('active', v.id === `view-${name}`));
  document.querySelectorAll('.nav-link').forEach((b) => b.classList.toggle('active', b.dataset.route === name));
  if (name !== 'post') {
    const bar = document.getElementById('read-progress');
    if (bar) bar.style.width = '0%';
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

let creatorSessionPin = '';
let creatorConsoleUnlocked = false;

function lockCreatorConsole() {
  creatorSessionPin = '';
  creatorConsoleUnlocked = false;
  pendingDraft = null;
  try {
    sessionStorage.removeItem('ks_creator_unlocked');
    sessionStorage.removeItem('ks_creator_pin_session');
  } catch { /* ignore */ }
  const lockCard = document.getElementById('creator-lock-card');
  const unlockedArea = document.getElementById('creator-unlocked-area');
  if (unlockedArea) {
    unlockedArea.innerHTML = '';
    unlockedArea.classList.add('hidden');
  }
  if (lockCard) lockCard.classList.remove('hidden');
}

function updateCreatorLockUi() {
  const lockCard = document.getElementById('creator-lock-card');
  const unlockedArea = document.getElementById('creator-unlocked-area');
  if (!lockCard || !unlockedArea) return;
  const hasInjectedUi = Boolean(unlockedArea.innerHTML.trim());
  const isUnlocked = creatorConsoleUnlocked && Boolean(creatorSessionPin) && hasInjectedUi;
  lockCard.classList.toggle('hidden', isUnlocked);
  unlockedArea.classList.toggle('hidden', !isUnlocked);
  if (!isUnlocked && hasInjectedUi) unlockedArea.innerHTML = '';
}

window.navigateTo = (route, options = {}) => {
  const baseUrl = (siteConfig.domainUrl || window.location.origin).replace(/\/+$/, '');
  if (route === 'home') {
    window.history.replaceState({}, '', isLocalServer ? SITE_ROOT : '/');
    if (!options.keepFilter) {
      activeCategory = 'ALL';
      searchQuery = '';
      const sEl = document.getElementById('site-search');
      if (sEl) sEl.value = '';
      renderCategoriesAndExtras();
      renderHomeFeed();
      renderSidebarStats();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    updateMetaHead(
      `${siteConfig.siteName || 'KhanScale Pulse'} — ${siteConfig.tagline || 'AI Workflows & Digital Growth'}`,
      'Practical AI workflows, digital business guides, and original tech tutorials.',
      `${baseUrl}/`,
      'website'
    );
  } else if (route !== 'analytics' && route !== 'post') {
    if (!isLocalServer) window.history.replaceState({}, '', `/${route}`);
    const label = route === 'tools' ? 'Free Freelancer AI Time & Earnings Calculator' : (route.charAt(0).toUpperCase() + route.slice(1));
    const desc = route === 'tools'
      ? 'Free interactive calculator to estimate weekly hours saved and extra income recovered with AI workflow automation.'
      : `Learn more about ${siteConfig.siteName || 'KhanScale Pulse'} (${label}).`;
    updateMetaHead(`${label} — ${siteConfig.siteName || 'KhanScale Pulse'}`, desc, `${baseUrl}/${route}`, 'website');
  }
  showView(route);
  if (route === 'analytics') updateCreatorLockUi();
  else if (route === 'tools') updateToolsCalculator();
  else if (route !== 'post') recordVisit(`/${route}`);
};

function updateToolsCalculator() {
  const callsEl = document.getElementById('calc-calls');
  const adminEl = document.getElementById('calc-admin-hrs');
  const rateEl = document.getElementById('calc-rate');
  const pctEl = document.getElementById('calc-auto-pct');
  const pctLbl = document.getElementById('calc-pct-label');
  const resHost = document.getElementById('calc-results');
  const recHost = document.getElementById('calc-recommendation');
  if (!callsEl || !adminEl || !rateEl || !pctEl || !resHost) return;

  const calls = Math.max(0, Number(callsEl.value) || 0);
  const adminHrs = Math.max(0, Number(adminEl.value) || 0);
  const rate = Math.max(1, Number(rateEl.value) || 25);
  const pct = Math.min(85, Math.max(20, Number(pctEl.value) || 65));
  if (pctLbl) pctLbl.textContent = `${pct}%`;

  const noteHours = calls * 0.45;
  const savedPerWeek = Number(((noteHours + adminHrs) * (pct / 100)).toFixed(1));
  const savedPerMonth = Math.round(savedPerWeek * 4.3);
  const monthlyValue = Math.round(savedPerMonth * rate);
  const yearlyValue = monthlyValue * 12;

  resHost.innerHTML = `
    <div class="stat-tile"><strong>${savedPerWeek} hrs</strong><span class="muted">Saved / Week</span></div>
    <div class="stat-tile"><strong>${savedPerMonth} hrs</strong><span class="muted">Saved / Month</span></div>
    <div class="stat-tile"><strong>$${monthlyValue.toLocaleString()}</strong><span class="muted">Monthly Value Recovered</span></div>
    <div class="stat-tile"><strong>$${yearlyValue.toLocaleString()}</strong><span class="muted">Yearly Capacity Value</span></div>
  `;
  if (recHost) {
    const firstPost = posts[0];
    recHost.innerHTML = `<strong>Recommended Next Step:</strong> Reclaiming <strong>${savedPerMonth} hours/month</strong> equals over <strong>${Math.round(savedPerMonth / 8)} full workdays</strong> every month.${firstPost ? ` Read our guide <a href="${escapeHtml(postHref(firstPost.slug))}" onclick="event.preventDefault();openPost('${escapeHtml(firstPost.slug)}')" style="color:var(--accent);font-weight:700">${escapeHtml(firstPost.title)}</a> to automate this workflow for free.` : ''}`;
  }
}

function updatePromptBuilder() {
  const role = document.getElementById('pb-role')?.value || 'Freelancer';
  const goal = document.getElementById('pb-goal')?.value || 'Create a clear step-by-step plan';
  const tone = document.getElementById('pb-tone')?.value || 'Clear, concise, and practical';
  const ctx = document.getElementById('pb-context')?.value.trim() || 'Automate daily workflow using free tools';
  const out = document.getElementById('pb-output');
  if (!out) return;
  out.value = `Act as a senior advisor helping a ${role}.\nTask: ${goal}.\nTopic/Context: "${ctx}".\nRequirements:\n1. Organize the response with crisp headings and bullet points.\n2. Recommend only practical free-tier tools where helpful.\n3. End with a 3-step immediate action checklist.\nTone: ${tone}.`;
}

function updateRateCalculator() {
  const income = Math.max(0, Number(document.getElementById('rc-income')?.value) || 0);
  const expenses = Math.max(0, Number(document.getElementById('rc-expenses')?.value) || 0);
  const hrsWeek = Math.max(1, Number(document.getElementById('rc-hours')?.value) || 25);
  const buffer = Math.min(60, Math.max(0, Number(document.getElementById('rc-buffer')?.value) || 20));
  const host = document.getElementById('rc-results');
  if (!host) return;
  const grossMonthly = (income + expenses) / Math.max(0.4, 1 - buffer / 100);
  const billablePerMonth = hrsWeek * 4.2;
  const hourly = Math.ceil(grossMonthly / billablePerMonth);
  const dayRate = hourly * 7;
  host.innerHTML = `
    <div class="stat-tile"><strong>$${hourly}/hr</strong><span class="muted">Target Hourly Rate</span></div>
    <div class="stat-tile"><strong>$${dayRate.toLocaleString()}</strong><span class="muted">Suggested Day Rate (7h)</span></div>
    <div class="stat-tile"><strong>$${Math.round(grossMonthly).toLocaleString()}</strong><span class="muted">Gross Monthly Revenue Needed</span></div>
  `;
}

['calc-calls', 'calc-admin-hrs', 'calc-rate', 'calc-auto-pct'].forEach((id) => {
  document.getElementById(id)?.addEventListener('input', updateToolsCalculator);
});
['pb-role', 'pb-goal', 'pb-tone', 'pb-context'].forEach((id) => {
  document.getElementById(id)?.addEventListener('input', updatePromptBuilder);
  document.getElementById(id)?.addEventListener('change', updatePromptBuilder);
});
['rc-income', 'rc-expenses', 'rc-hours', 'rc-buffer'].forEach((id) => {
  document.getElementById(id)?.addEventListener('input', updateRateCalculator);
});

window.openToolTab = (target) => {
  window.navigateTo('tools');
  document.querySelectorAll('[data-tool-tab]').forEach((b) => b.classList.toggle('active', b.getAttribute('data-tool-tab') === target));
  ['time', 'prompt', 'rate'].forEach((name) => {
    document.getElementById(`tool-panel-${name}`)?.classList.toggle('hidden', name !== target);
  });
  if (target === 'time') updateToolsCalculator();
  if (target === 'prompt') updatePromptBuilder();
  if (target === 'rate') updateRateCalculator();
};

document.querySelectorAll('[data-tool-tab]').forEach((btn) => {
  btn.addEventListener('click', () => window.openToolTab(btn.getAttribute('data-tool-tab')));
});

document.getElementById('btn-pb-copy')?.addEventListener('click', async () => {
  const txt = document.getElementById('pb-output')?.value || '';
  const btn = document.getElementById('btn-pb-copy');
  try {
    await navigator.clipboard.writeText(txt);
    if (btn) btn.textContent = 'Copied Prompt!';
    setTimeout(() => { if (btn) btn.textContent = 'Copy Prompt'; }, 2000);
  } catch { /* ignore */ }
});

document.getElementById('btn-hero-latest')?.addEventListener('click', () => {
  if (posts.length) window.openPost(posts[0].slug);
});

// Event bindings
document.querySelectorAll('.nav-link').forEach((btn) => btn.addEventListener('click', () => window.navigateTo(btn.dataset.route)));
document.getElementById('nav-brand-link').addEventListener('click', (e) => { e.preventDefault(); window.navigateTo('home'); });
document.getElementById('site-search').addEventListener('input', (e) => {
  searchQuery = e.target.value;
  if (!document.getElementById('view-home').classList.contains('active')) window.navigateTo('home', { keepFilter: true });
  renderHomeFeed();
});
document.getElementById('btn-theme-toggle').addEventListener('click', () => {
  const isDark = document.body.classList.toggle('dark-mode');
  localStorage.setItem('site_theme_mode_v2', isDark ? 'dark' : 'light');
  updateThemeButtonIcon();
});

document.getElementById('newsletter-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const email = document.getElementById('nl-email').value.trim().toLowerCase();
  if (!email) return;
  const existing = inbox.subscribers || [];
  if (!existing.some((s) => (typeof s === 'string' ? s : s.email) === email)) {
    inbox.subscribers = [{ email, subscribedAt: new Date().toISOString() }, ...existing];
  }
  if (isLocalServer) {
    await saveSiteFile('data/inbox.json', inbox);
  } else {
    try {
      await fetch('/api/public/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
    } catch { /* ignore */ }
    localStorage.setItem('ks_site_inbox_local', JSON.stringify(inbox));
  }
  document.getElementById('nl-email').value = '';
  document.getElementById('nl-status').textContent = 'Subscribed! Thanks for joining.';
});

let activeContactThread = [];

function renderContactThread(replyBox, threadWrap, name, email) {
  if (!threadWrap || !activeContactThread.length) return;
  threadWrap.classList.remove('hidden');
  threadWrap.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
      <strong>Conversation Thread (@Editorial Desk)</strong>
      <button type="button" id="btn-ct-reset" class="btn-outline" style="padding:4px 10px;font-size:0.76rem">New Topic</button>
    </div>
    ${activeContactThread.map((m) => `
      <div class="${m.role === 'editorial' ? 'ai-reply-box' : 'reply-item'}">
        ${m.mentionTo ? `<span class="mention-pill">@${escapeHtml(m.mentionTo)}</span>` : ''}
        <strong>${escapeHtml(m.role === 'editorial' ? 'Editorial Desk' : m.author)}:</strong>
        ${escapeHtml(m.text)}
      </div>
    `).join('')}
    <div class="reply-composer" style="margin-top:4px">
      <div style="font-size:0.82rem;font-weight:600">Continue this conversation mentioning <span class="mention-pill">@Editorial</span></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <input id="ct-followup-input" type="text" placeholder="Ask a follow-up question right here..." style="flex:1;min-width:200px" />
        <button type="button" id="btn-ct-followup" class="btn-accent" style="width:auto">Reply in Thread</button>
      </div>
    </div>
  `;

  document.getElementById('btn-ct-reset')?.addEventListener('click', () => {
    activeContactThread = [];
    threadWrap.classList.add('hidden');
    threadWrap.innerHTML = '';
    replyBox?.classList.add('hidden');
    document.getElementById('ct-message')?.focus();
  });

  const sendFollowup = async () => {
    const fInput = document.getElementById('ct-followup-input');
    const fBtn = document.getElementById('btn-ct-followup');
    const followMsg = fInput?.value.trim();
    if (!followMsg) return;
    if (fBtn) { fBtn.disabled = true; fBtn.textContent = 'Replying...'; }

    const threadContext = activeContactThread
      .slice(-8)
      .map((t) => `${t.role === 'editorial' ? 'Editorial' : t.author}: ${t.text}`)
      .join('\n');

    let savedItem = null;
    if (!isLocalServer) {
      try {
        const res = await fetch('/api/public/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, email, message: followMsg, threadContext, mentionTo: 'Editorial' }),
        });
        if (res.ok) {
          const j = await res.json();
          if (j?.item) savedItem = j.item;
        }
      } catch { /* fallback below */ }
    }
    if (!savedItem) {
      const reply = await requestRealAiAutoReply(followMsg, 'contact', null, name, threadContext, 'Editorial');
      savedItem = {
        id: 'msg_' + Date.now(),
        name,
        email,
        message: followMsg,
        aiReply: reply || buildLocalGroundedReply('contact', null, name, followMsg),
        createdAt: new Date().toISOString(),
      };
    } else if (!savedItem.aiReply) {
      savedItem.aiReply = await requestRealAiAutoReply(followMsg, 'contact', null, name, threadContext, 'Editorial');
    }

    inbox.messages = [savedItem, ...(inbox.messages || []).filter((m) => m.id !== savedItem.id)];
    if (isLocalServer) await saveSiteFile('data/inbox.json', inbox);
    else localStorage.setItem('ks_site_inbox_local', JSON.stringify(inbox));

    activeContactThread.push({ role: 'user', author: name, mentionTo: 'Editorial', text: followMsg });
    activeContactThread.push({ role: 'editorial', author: 'Editorial', mentionTo: name, text: savedItem.aiReply });
    renderContactThread(replyBox, threadWrap, name, email);
  };

  document.getElementById('btn-ct-followup')?.addEventListener('click', sendFollowup);
  document.getElementById('ct-followup-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); sendFollowup(); }
  });
}

document.getElementById('contact-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const name = document.getElementById('ct-name').value.trim();
  const email = document.getElementById('ct-email').value.trim();
  const message = document.getElementById('ct-message').value.trim();
  if (!name || !email || !message) return;
  localStorage.setItem('ks_reader_name', name);

  const replyBox = document.getElementById('ct-reply-box');
  const threadWrap = document.getElementById('ct-thread-wrap');
  const submitBtn = document.getElementById('btn-ct-submit');
  if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Sending...'; }
  replyBox.classList.remove('hidden');
  replyBox.textContent = 'Preparing your editorial reply...';

  let savedItem = null;
  if (!isLocalServer) {
    try {
      const res = await fetch('/api/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, message }),
      });
      if (res.ok) {
        const j = await res.json();
        if (j?.item) savedItem = j.item;
      }
    } catch { /* fallback below */ }
  }

  if (!savedItem) {
    const reply = await requestRealAiAutoReply(message, 'contact', null, name);
    savedItem = {
      id: 'msg_' + Date.now(),
      name,
      email,
      message,
      aiReply: reply || buildLocalGroundedReply('contact', null, name, message),
      createdAt: new Date().toISOString(),
    };
  } else if (!savedItem.aiReply) {
    savedItem.aiReply = await requestRealAiAutoReply(message, 'contact', null, name);
  }

  inbox.messages = [savedItem, ...(inbox.messages || []).filter((m) => m.id !== savedItem.id)];
  if (isLocalServer) await saveSiteFile('data/inbox.json', inbox);
  else localStorage.setItem('ks_site_inbox_local', JSON.stringify(inbox));

  replyBox.innerHTML = `<strong>Editorial Reply:</strong> ${escapeHtml(savedItem.aiReply)}`;
  activeContactThread = [
    { role: 'user', author: name, mentionTo: 'Editorial', text: message },
    { role: 'editorial', author: 'Editorial', mentionTo: name, text: savedItem.aiReply },
  ];
  renderContactThread(replyBox, threadWrap, name, email);
  document.getElementById('ct-message').value = '';
  if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Send Message'; }
});

function hydrateCreatorPublisherForm() {
  const catSel = document.getElementById('cr-category');
  if (catSel) {
    const cats = siteConfig.categories || ['AI & Automation', 'Online Business', 'Tech Guides', 'Productivity', 'Freelancing', 'Digital Marketing'];
    catSel.innerHTML = cats.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
  }
  try {
    const saved = JSON.parse(localStorage.getItem('ks_creator_pub_cfg') || '{}');
    const repoEl = document.getElementById('cr-gh-repo');
    if (repoEl) repoEl.value = saved.ghRepo || 'alikhan001411/Upwork';
    // Strip any legacy saved secrets from browser storage so keys remain session-memory only.
    if (saved.aiKey || saved.ghToken) {
      localStorage.setItem('ks_creator_pub_cfg', JSON.stringify({ ghRepo: saved.ghRepo || 'alikhan001411/Upwork' }));
    }
  } catch { /* ignore */ }
}

function parseAiJsonObject(raw) {
  const cleaned = String(raw || '').replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('AI returned unexpected format. Please try again.');
  }
}

function normalizeGeneratedArticle(art, fallbackTopic) {
  if (!art || typeof art !== 'object') return null;
  const rawBody = String(art.bodyMarkdown || art.markdown || art.content || art.article || art.body || '');
  const body = rawBody
    .replace(/\r\n/g, '\n')
    .replace(/\\[ \t]*\n/g, '\n')
    .replace(/\\[ \t]*$/g, '')
    .trim();
  const wordCount = body.split(/\s+/).filter(Boolean).length;
  return {
    ...art,
    title: String(art.title || fallbackTopic || 'Practical Guide').trim(),
    bodyMarkdown: body,
    wordCount,
    coverTheme: COVER_THEMES[String(art.suggestedCoverTheme || '').trim()] ? String(art.suggestedCoverTheme).trim() : '',
  };
}

async function callSingleArticleGeneration(aiKey, prompt) {
  if (aiKey.startsWith('AIza')) {
    let candidates = ['gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-4-hydrogen', 'gemini-2.5-flash'];
    try {
      const mRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(aiKey)}`);
      if (mRes.ok) {
        const mJson = await mRes.json();
        const live = (mJson.models || [])
          .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent') && !/embed|imagen|veo|tts|audio/i.test(m.name || ''))
          .map((m) => String(m.name).replace(/^models\//, ''))
          .filter(Boolean);
        if (live.length) candidates = [...new Set([...live.filter((n) => /flash|hydrogen|gemini/i.test(n)), ...candidates])];
      }
    } catch { /* fallback to defaults */ }

    let lastErr = 'Gemini API error';
    for (const model of candidates.slice(0, 6)) {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(aiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.72 },
        }),
      });
      if (res.ok) {
        const j = await res.json();
        const txt = j?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (txt) return parseAiJsonObject(txt);
      } else {
        const errJ = await res.json().catch(() => ({}));
        lastErr = `Gemini (${res.status}): ${errJ?.error?.message || model}`;
        if (res.status === 401 || res.status === 403) throw new Error(lastErr);
      }
    }
    throw new Error(lastErr);
  }

  let providerName = 'Groq';
  let endpoint = 'https://api.groq.com/openai/v1/chat/completions';
  let models = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3-32b', 'llama-3.3-70b-versatile', 'llama-3.1-8b-instant'];
  if (aiKey.startsWith('sk-or-')) {
    providerName = 'OpenRouter';
    endpoint = 'https://openrouter.ai/api/v1/chat/completions';
    models = ['openrouter/free', 'google/gemma-4-31b-it:free', 'nvidia/nemotron-3.5-lightning:free'];
  } else if (aiKey.startsWith('csk-')) {
    providerName = 'Cerebras';
    endpoint = 'https://api.cerebras.ai/v1/chat/completions';
    models = ['gpt-oss-120b', 'qwen-3-32b', 'llama-3.3-70b'];
  } else if (aiKey.startsWith('nvapi-')) {
    providerName = 'NVIDIA NIM';
    endpoint = 'https://integrate.api.nvidia.com/v1/chat/completions';
    models = ['nvidia/nemotron-3.5-lightning-30b-a3b', 'meta/llama-3.3-70b-instruct'];
  } else {
    try {
      const mRes = await fetch('https://api.groq.com/openai/v1/models', {
        headers: { Authorization: `Bearer ${aiKey}` },
      });
      if (mRes.ok) {
        const mJson = await mRes.json();
        const live = (mJson.data || [])
          .map((m) => m.id)
          .filter((id) => id && !/whisper|guard|tts|safeguard|prompt-guard|orpheus/i.test(id));
        if (live.length) {
          const preferred = models.filter((m) => live.includes(m));
          models = [...new Set([...preferred, ...live])];
        }
      }
    } catch { /* fallback to defaults */ }
  }

  let lastErr = `${providerName} API error`;
  for (const model of models.slice(0, 6)) {
    for (const useJsonFmt of [true, false]) {
      const body = {
        model,
        messages: [
          { role: 'system', content: 'You are a senior human tech & business editor writing original, hands-on, AdSense-ready deep guides. Reply ONLY with raw valid JSON.' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.7,
        max_tokens: 4096,
        ...(useJsonFmt ? { response_format: { type: 'json_object' } } : {}),
      };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiKey}` },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        const j = await res.json();
        const txt = j?.choices?.[0]?.message?.content || '';
        if (txt) return parseAiJsonObject(txt);
      } else {
        const errJ = await res.json().catch(() => ({}));
        const msg = errJ?.error?.message || errJ?.message || model;
        lastErr = `${providerName} (${res.status}): ${msg}`;
        if (res.status === 401 || res.status === 403) throw new Error(lastErr);
        if (res.status === 400 && useJsonFmt && /response_format|json/i.test(msg)) continue;
        break;
      }
    }
  }
  throw new Error(lastErr);
}

async function generateArticleFromBrowser(rawKey, topic, category) {
  const aiKey = String(rawKey || '').trim();
  const targetTopic = String(topic || '').trim() || `Fresh Practical ${category || 'Productivity'} Guide`;
  const existingTitles = posts.slice(0, 25).map((p) => `- ${p.title}`).join('\n');
  const existingLinks = posts.slice(0, 5).map((p) => `- "${p.title}" -> /post/${p.slug}`).join('\n');
  const prompt = [
    'Write a genuinely original, deeply researched, human-sounding 1,150-1,500 word practical guide in English that passes strict Google AdSense helpful-content review.',
    `Category: ${category}`,
    `Topic: ${targetTopic}`,
    existingTitles ? `STRICT ANTI-DUPLICATE RULE: We already published these topics, so take a completely fresh angle and NEVER repeat their phrasing or outline:\n${existingTitles}` : '',
    existingLinks ? `Naturally weave 1 relevant internal markdown link to one of these existing guides:\n${existingLinks}` : '',
    'Editorial quality, factual accuracy & E-E-A-T rules:',
    '- Current year is 2026 (December 2026). NEVER use outdated years like 2022, 2023, or 2024 in keywords, examples, dates, or tables.',
    '- STRICT MATH VERIFICATION: Double-check EVERY number before writing. If the title promises X hours/minutes saved weekly or monthly, every step in the walkthrough MUST sum to that exact total (weekly × 4 = monthly). Verify all call/limit math (e.g., 3 × 30 min × 4 = 360 min/month). Never contradict your own title or table.',
    '- STRICT TOOL ACCURACY: Only cite real, verified tools and official domains (e.g. notion.so, zapier.com, make.com, notebooklm.google.com, perplexity.ai, otter.ai, calendly.com, trello.com, cloudflare.com). NEVER invent non-existent Chrome extensions (e.g., Make.com is a cloud web automation platform, NOT a Chrome extension; Trello for Gmail is a Google Workspace add-on). Remind readers to check official pricing pages since free-tier caps change.',
    '- NEVER use generic AI clichés like "In today\'s fast-paced world", "In today\'s digital landscape", "delve into", "game-changer", "revolutionize", "unlock the power", or "In conclusion". Open with a concrete, specific problem.',
    '- Include a realistic concrete walkthrough example clearly labeled as an illustrative scenario, with honest free-tier limits.',
    '- Include a dedicated "## Real Limitations & Who Should Skip This" section showing honest pros, cons, and edge cases.',
    '- Internal links MUST use the actual article title as link text (e.g. [Guide Title](/post/slug)), NEVER a raw /post/... path as visible link text.',
    '- Include at least 1 official inline source link (e.g. [Google Support](https://support.google.com/...)) in addition to tool cards.',
    'Formatting rules for bodyMarkdown:',
    '- Use clear ## headings, ### subheadings, and a numbered step-by-step action list. Do NOT put trailing backslashes (\\) at the end of lines.',
    '- Include ONE workflow diagram block line with EXACTLY 4 short stages (2-4 words each): [workflow: Stage One -> Stage Two -> Stage Three -> Stage Four]',
    '- Include AT LEAST TWO visual tool showcase lines formatted exactly as: [tool: Tool Name | Free Tier (limits apply) | 1-sentence what it solves | https://official-site.com]',
    '- Include ONE clean Markdown comparison table (| Column | Column | Column |) with concrete verified details.',
    'Return ONLY valid JSON with keys:',
    '- title (fresh, specific, non-clickbait)',
    '- slug',
    '- suggestedCoverTheme (pick the single BEST realistic photo theme matching the article title so readers immediately understand the topic: inbox-email [Gmail/inbox/email filters], calendar-focus [weekly planning/time-blocking/deep focus], freelance-invoice [proposals/invoices/contracts/pricing], freelance-client [solo freelancer/Upwork/client onboarding], digital-marketing [newsletters/audience/social/campaigns], online-business [SEO/analytics/blog growth/revenue], content-writing [writing/outlines/blogging/research/prompts], student-study [students/exams/NotebookLM/studying], ecommerce-support [online stores/Shopify/customer support/orders], productivity [meeting notes/video calls/admin tasks], developer-workflow [Zapier/Make.com/APIs/visual workflows], ai-security [SynthID/watermarking/fact-checking/AI detection], privacy-security [passwords/2FA/passkeys/backups/security], tech-guides [laptop/desk gear/software setup], ai-automation [AI workflows/team collaboration/smart tools])',
    '- metaDescription (145-158 chars)',
    '- summary (2 crisp, concrete sentences)',
    '- readMinutes (integer 6-9)',
    '- keywords (array of 5 specific long-tail search phrases)',
    '- faqs (array of 4 objects with keys "q" and "a")',
    '- bodyMarkdown (complete 1150-1500 word markdown guide, NEVER empty)',
  ].filter(Boolean).join('\n');

  let parsed = normalizeGeneratedArticle(await callSingleArticleGeneration(aiKey, prompt), targetTopic);
  if (!parsed || parsed.wordCount < 550) {
    parsed = normalizeGeneratedArticle(await callSingleArticleGeneration(aiKey, `${prompt}\n\nIMPORTANT: Your previous draft was too short or empty. Ensure "bodyMarkdown" is at least 1,100 words long inside valid JSON.`), targetTopic);
  }
  if (!parsed || parsed.wordCount < 450) {
    throw new Error('AI returned an incomplete draft (too short for AdSense quality). Please tap Publish once more.');
  }
  return parsed;
}

async function pushGithubFileDirect(ownerRepo, token, path, textContent, msg) {
  const apiUrl = `https://api.github.com/repos/${ownerRepo}/contents/${path}`;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };
  let sha;
  const getRes = await fetch(`${apiUrl}?ref=main`, { headers });
  if (getRes.ok) {
    const gJson = await getRes.json();
    sha = gJson?.sha;
  }
  const bytes = new TextEncoder().encode(textContent);
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  const putRes = await fetch(apiUrl, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ message: msg, content: btoa(bin), branch: 'main', ...(sha ? { sha } : {}) }),
  });
  if (!putRes.ok) {
    const err = await putRes.json().catch(() => ({}));
    throw new Error(err.message || `GitHub push failed (${putRes.status})`);
  }
}

function getCreatorAuthHeaders(extra = {}) {
  return { ...extra, ...(creatorSessionPin ? { 'X-Creator-Pin': creatorSessionPin } : {}) };
}

document.getElementById('btn-cr-unlock')?.addEventListener('click', async () => {
  const inputEl = document.getElementById('cr-unlock-input');
  const statusEl = document.getElementById('cr-unlock-status');
  const btn = document.getElementById('btn-cr-unlock');
  const unlockedArea = document.getElementById('creator-unlocked-area');
  const pinInput = inputEl.value.trim();
  if (!pinInput || pinInput.length < 4) {
    if (statusEl) statusEl.textContent = 'Enter at least a 4-character Creator PIN.';
    return;
  }

  if (btn) btn.disabled = true;
  if (statusEl) statusEl.textContent = 'Verifying Creator PIN with server...';
  try {
    const r = await fetch('/api/creator/verify', {
      method: 'POST',
      headers: { 'X-Creator-Pin': pinInput },
    });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      if (statusEl) statusEl.textContent = j.error || (r.status === 503
        ? 'Add a CREATOR_PIN secret in Cloudflare Worker -> Settings -> Variables & Secrets to unlock private data.'
        : 'Incorrect Creator PIN (must match CREATOR_PIN in Cloudflare).');
      return;
    }

    const uiRes = await fetch('/api/creator/console-ui', {
      method: 'GET',
      headers: { 'X-Creator-Pin': pinInput },
    });
    if (!uiRes.ok) {
      if (statusEl) statusEl.textContent = 'Could not load Creator Console interface from server.';
      return;
    }
    const uiData = await uiRes.json().catch(() => ({}));
    if (!uiData.html || !unlockedArea) {
      if (statusEl) statusEl.textContent = 'Creator Console interface was unavailable.';
      return;
    }

    creatorSessionPin = pinInput;
    creatorConsoleUnlocked = true;
    inputEl.value = '';
    if (statusEl) statusEl.textContent = '';
    unlockedArea.innerHTML = uiData.html;
    bindCreatorConsoleEvents();
    updateCreatorLockUi();
    hydrateCreatorPublisherForm();
    loadCreatorDataAndRender();
  } catch {
    if (statusEl) statusEl.textContent = 'Could not reach server verification. Check connection and try again.';
  } finally {
    if (btn) btn.disabled = false;
  }
});

async function fetchLiveTrendsForCreator(preferredCategory = '') {
  const prefCat = String(preferredCategory || '').trim();
  let rawList = [];
  if (!isLocalServer) {
    try {
      const catParam = prefCat ? `&category=${encodeURIComponent(prefCat)}` : '';
      const r = await fetch('/api/creator/trends?t=' + Date.now() + catParam, { headers: getCreatorAuthHeaders() });
      if (r.ok) {
        const j = await r.json();
        if (Array.isArray(j.trends) && j.trends.length) rawList = j.trends;
      }
    } catch { /* fallback below */ }
  }
  const backups = [
    { source: 'Curated Productivity', topic: 'How to Set Up Inbox Zero in Gmail Using Free Labels and Filters', category: 'Productivity', score: 9 },
    { source: 'Curated Productivity', topic: 'Simple Weekly Planning Routine in Google Calendar for Deep Focus', category: 'Productivity', score: 9 },
    { source: 'Curated Productivity', topic: 'Free Website Blockers Compared for Distraction-Free Study and Work', category: 'Productivity', score: 8 },
    { source: 'Curated Freelancing', topic: 'How to Write Clear Freelance Project Scopes to Prevent Scope Creep', category: 'Freelancing', score: 9 },
    { source: 'Curated Freelancing', topic: 'Free Invoice and Payment Tracking Workflow for Solo Freelancers', category: 'Freelancing', score: 9 },
    { source: 'Curated Digital Marketing', topic: 'Zero-Cost Email Newsletter Welcome Sequence Guide for New Blogs', category: 'Digital Marketing', score: 9 },
    { source: 'Curated Digital Marketing', topic: 'Practical On-Page SEO Checklist Before Publishing Any How-To Guide', category: 'Digital Marketing', score: 8 },
    { source: 'Curated Online Business', topic: 'How Solo Creators Plan Digital Products Without Paid Software', category: 'Online Business', score: 9 },
    { source: 'Curated Online Business', topic: 'Lean Monthly Expense Tracking System for Micro Online Businesses', category: 'Online Business', score: 8 },
    { source: 'Curated Tech Guides', topic: 'Practical Password Manager and 2FA Setup Guide Using Free Tiers', category: 'Tech Guides', score: 9 },
    { source: 'Curated Tech Guides', topic: 'How to Back Up Important Work Files Safely Across Free Cloud Storage', category: 'Tech Guides', score: 8 },
    { source: 'Curated AI & Automation', topic: 'How Small Agencies Automate Lead Intake Forms With Free Webhooks', category: 'AI & Automation', score: 9 },
    { source: 'Curated AI & Automation', topic: 'Practical Prompt Templates for Editing Clearer Technical Tutorials', category: 'AI & Automation', score: 8 },
  ];
  const combined = [...rawList, ...backups];
  const seen = new Set();
  const deduped = combined.filter((item) => {
    const k = String(item?.topic || '').trim().toLowerCase();
    if (!k || seen.has(k) || hasTopicOverlap(item.topic, posts)) return false;
    seen.add(k);
    return true;
  });
  if (prefCat) {
    const exact = deduped.filter((item) => String(item.category || '').toLowerCase() === prefCat.toLowerCase());
    if (exact.length) return [...exact, ...deduped.filter((i) => !exact.includes(i))].slice(0, 10);
  }
  return deduped.slice(0, 10);
}

async function pingSearchEnginesNow(newPostSlug = '') {
  if (isLocalServer) return null;
  try {
    const baseUrl = (siteConfig.domainUrl || window.location.origin).replace(/\/+$/, '');
    const urls = newPostSlug
      ? [`${baseUrl}/`, `${baseUrl}/tools`, `${baseUrl}/post/${encodeURIComponent(newPostSlug)}`]
      : [];
    const r = await fetch('/api/creator/ping-seo', {
      method: 'POST',
      headers: getCreatorAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ urls }),
    });
    if (r.ok) return await r.json();
  } catch { /* ignore */ }
  return null;
}

let pendingDraft = null;

function computeHumanVerifyScore() {
  const ids = ['hv-tools', 'hv-claims', 'hv-image'];
  return ids.reduce((acc, id) => acc + (document.getElementById(id)?.checked ? 5 : 0), 0);
}

function resetHumanVerifyBoxes() {
  ['hv-tools', 'hv-claims', 'hv-image'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.checked = false;
  });
  const linkStatus = document.getElementById('qc-links-status');
  if (linkStatus) linkStatus.textContent = '';
}

function runArticleQualityCheck(draft, existingPosts = []) {
  const title = String(draft?.title || '').trim();
  const meta = String(draft?.metaDescription || '').trim();
  const body = String(draft?.bodyMarkdown || '').trim();
  const coverImage = String(draft?.coverImage || '').trim();
  const keywordsStr = Array.isArray(draft?.keywords) ? draft.keywords.join(' ') : '';
  const faqs = Array.isArray(draft?.faqs) ? draft.faqs : [];
  const combinedText = `${title}\n${meta}\n${keywordsStr}\n${body}`;
  const words = body.split(/\s+/).filter(Boolean).length;
  const checks = [];
  let autoScore = 0;
  let blocked = false;
  const blockReasons = [];

  // 1. Article depth & empty/thin hard block (10 pts)
  if (!title || words < 450) {
    blocked = true;
    blockReasons.push(words < 450 ? `Thin/empty draft (${words} words; min 450 to publish)` : 'Title is blank');
    checks.push({ label: 'Empty/Thin Block', status: 'fail', detail: `Blocked: ${words} words. Expand to 450+ genuinely helpful words.` });
  } else if (words >= 800) {
    autoScore += 10;
    checks.push({ label: 'Article Depth', status: 'pass', detail: `${words} words (note: Google has no fixed word-count target; prioritize depth over length).` });
  } else {
    autoScore += 6;
    checks.push({ label: 'Article Depth', status: 'warn', detail: `${words} words — check that every reader question is answered completely.` });
  }

  // 2. Semantic duplicate & topic overlap check (10 pts)
  const titleOverlap = hasTopicOverlap(title, existingPosts);
  const introTokens = new Set(topicTokens(body.slice(0, 500)));
  let introOverlapPost = null;
  if (introTokens.size >= 8) {
    for (const ep of existingPosts || []) {
      const epTokens = new Set(topicTokens(String(ep.bodyMarkdown || '').slice(0, 500)));
      if (epTokens.size < 8) continue;
      let shared = 0;
      for (const t of introTokens) if (epTokens.has(t)) shared++;
      const union = new Set([...introTokens, ...epTokens]).size;
      if (union > 0 && shared / union >= 0.45) {
        introOverlapPost = ep.title;
        break;
      }
    }
  }
  if (titleOverlap || introOverlapPost) {
    blocked = true;
    blockReasons.push(titleOverlap ? 'Duplicate topic/title overlaps existing post' : `Opening text too similar to "${introOverlapPost}"`);
    checks.push({ label: 'Duplicate Check', status: 'fail', detail: titleOverlap ? 'Title overlaps an existing guide — blocked.' : `Intro closely matches "${introOverlapPost}".` });
  } else if (title.length > 0) {
    autoScore += 10;
    checks.push({ label: 'Duplicate Check', status: 'pass', detail: 'Unique title & opening angle vs published guides.' });
  }

  // 3. Outdated years check (8 pts)
  const oldYears = [...new Set(combinedText.match(/\b20(?:19|20|21|22|23|24)\b/g) || [])];
  if (!oldYears.length) {
    autoScore += 8;
    checks.push({ label: '2026 Date Check', status: 'pass', detail: 'No outdated 2019–2024 dates or keywords detected.' });
  } else {
    checks.push({ label: '2026 Date Check', status: 'fail', detail: `Found outdated year(s): ${oldYears.join(', ')}. Update to 2026 or clarify historical context.` });
  }

  // 4. Math & claim sanity check (10 pts)
  const mathIssues = [];
  for (const m of body.matchAll(/(?:^|[^\d×x*])(\d+(?:\s*[×x*]\s*\d+)+)\s*=\s*(\d+)/g)) {
    const factors = m[1].split(/[×x*]/).map((n) => Number(n.trim()));
    const prod = factors.reduce((acc, n) => acc * n, 1);
    if (prod !== Number(m[2])) mathIssues.push(`${m[1].replace(/\s+/g, '')}≠${m[2]}`);
  }
  for (const m of body.matchAll(/(?:^|[^\d+])(\d+(?:\s*\+\s*\d+){2,})\s*=\s*(\d+)/g)) {
    const sum = m[1].split('+').reduce((acc, n) => acc + Number(n.trim()), 0);
    if (sum !== Number(m[2])) mathIssues.push(`${m[1].replace(/\s+/g, '')}≠${m[2]}`);
  }
  const titleHrMatch = title.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)\b/i);
  const titleSaysWeekly = /\b(weekly|per week|a week|each week)\b/i.test(title);
  const bodyMinWeeklyMatch = body.match(/(\d{1,3})\s*(?:minutes?|mins?)\s*(?:\/|per\s+)?week\b/i);
  if (titleHrMatch && titleSaysWeekly && bodyMinWeeklyMatch) {
    const claimedMins = Number(titleHrMatch[1]) * 60;
    const bodyMins = Number(bodyMinWeeklyMatch[1]);
    if (bodyMins > 0 && claimedMins > bodyMins * 1.5) {
      mathIssues.push(`Title claims ${titleHrMatch[1]}h/wk (${claimedMins}m) vs walkthrough ${bodyMins}m/wk`);
    }
  }
  if (!mathIssues.length) {
    autoScore += 10;
    checks.push({ label: 'Math & Claims', status: 'pass', detail: 'No arithmetic or weekly-claim mismatches detected.' });
  } else {
    checks.push({ label: 'Math & Claims', status: 'fail', detail: mathIssues.slice(0, 2).join('; ') });
  }

  // 5. Policy & overclaim check (8 pts)
  const overclaims = [
    { re: /\bverified searches today\b/i, note: 'Autocomplete predictions are not verified daily searches' },
    { re: /\bguaranteed\s+(adsense\s+)?approval\b/i, note: 'Google never guarantees AdSense approval' },
    { re: /\bguaranteed\s+(google\s+)?ranking/i, note: 'Google never guarantees ranking timelines' },
    { re: /\bgoogle requires\s+\d+\s+(articles|posts|words)\b/i, note: 'Google sets no official article/word count minimum' },
  ];
  const hitOverclaims = overclaims.filter((o) => {
    const m = combinedText.match(o.re);
    if (!m) return false;
    const ctx = combinedText.slice(Math.max(0, m.index - 45), m.index + m[0].length + 25);
    return !/\b(not|no|never|myth|avoid|neither|without)\b/i.test(ctx);
  });
  if (!hitOverclaims.length) {
    autoScore += 8;
    checks.push({ label: 'Policy Accuracy', status: 'pass', detail: 'No misleading Google policy or guarantee claims spotted.' });
  } else {
    checks.push({ label: 'Policy Accuracy', status: 'fail', detail: hitOverclaims[0].note });
  }

  // 6. Uncited percentage / stats warning (6 pts)
  const pctMatches = body.match(/\b\d{1,3}(?:\.\d+)?%/g) || [];
  const extInlineLinks = [...body.matchAll(/\[[^\]]+\]\((https:\/\/[^\s)]+)\)/g)].map((m) => m[1]);
  if (!pctMatches.length || extInlineLinks.length >= 1) {
    autoScore += 6;
    checks.push({ label: 'Stats & Citations', status: 'pass', detail: pctMatches.length ? `${pctMatches.length} % figure(s) alongside ${extInlineLinks.length} external link(s) — verify manually.` : 'No unsupported % claims detected.' });
  } else {
    checks.push({ label: 'Stats & Citations', status: 'warn', detail: `Found ${pctMatches.length} % claim(s) (e.g. ${pctMatches[0]}) with no inline source link.` });
  }

  // 7. Official external sources & tool cards (8 pts)
  const toolMatches = [...body.matchAll(/\[tool:[^\]|]+\|[^\]|]+\|[^\]|]+\|\s*(https:\/\/[^\]\s]+)\s*\]/gi)];
  const totalSources = extInlineLinks.length + toolMatches.length;
  if (totalSources >= 2) {
    autoScore += 8;
    checks.push({ label: 'Source & Tool Links', status: 'pass', detail: `${extInlineLinks.length} inline source(s) + ${toolMatches.length} tool card(s). Run link check.` });
  } else if (totalSources === 1) {
    autoScore += 4;
    checks.push({ label: 'Source & Tool Links', status: 'warn', detail: 'Only 1 external HTTPS link — cite official vendor/docs pages.' });
  } else {
    checks.push({ label: 'Source & Tool Links', status: 'fail', detail: 'No verified HTTPS external sources or [tool: ...] cards.' });
  }

  // 8. Visual Guide Map (6 pts)
  const wfMatch = body.match(/\[workflow:\s*([^\]]+)\]/i);
  const wfSteps = wfMatch ? wfMatch[1].split(/\s*(?:->|→)\s*/).map((s) => s.trim()).filter(Boolean) : [];
  if (wfSteps.length >= 3 && wfSteps.length <= 5) {
    autoScore += 6;
    checks.push({ label: 'Visual Guide Map', status: 'pass', detail: `${wfSteps.length} stages ready for SVG + HTML step list.` });
  } else {
    checks.push({ label: 'Visual Guide Map', status: 'warn', detail: 'Add [workflow: Stage 1 -> Stage 2 -> Stage 3 -> Stage 4].' });
  }

  // 9. Cover image presence & uniqueness (5 pts)
  const usedCovers = new Set((existingPosts || []).map((p) => String(p.coverImage || '').split('/').pop()).filter(Boolean));
  const curCoverFile = coverImage.split('/').pop();
  if (!coverImage) {
    checks.push({ label: 'Cover Image', status: 'fail', detail: 'Missing cover image URL/asset.' });
  } else if (curCoverFile && usedCovers.has(curCoverFile)) {
    autoScore += 2;
    checks.push({ label: 'Cover Image', status: 'warn', detail: `Same image (${curCoverFile}) is already used on another article.` });
  } else {
    autoScore += 5;
    checks.push({ label: 'Cover Image', status: 'pass', detail: `Unique cover assigned (${curCoverFile || 'custom URL'}).` });
  }

  // 10. Table & honest limitations (6 pts)
  const hasTable = /\|[\s:-]+\|/.test(body);
  const hasLimits = /limitation|who should skip|pros\s*\*?\*?\s*[\s\S]{0,400}cons/i.test(body);
  if (hasTable && hasLimits) {
    autoScore += 6;
    checks.push({ label: 'Table & Limitations', status: 'pass', detail: 'Includes comparison table and honest limitations.' });
  } else {
    autoScore += (hasTable || hasLimits) ? 3 : 0;
    checks.push({ label: 'Table & Limitations', status: 'warn', detail: !hasLimits ? 'Add a "Real Limitations & Who Should Skip" section.' : 'Consider adding a comparison table.' });
  }

  // 11. SEO meta & clean internal link (5 pts)
  const titleOk = title.length >= 35 && title.length <= 88;
  const metaOk = meta.length >= 120 && meta.length <= 165;
  const internalLinks = [...body.matchAll(/\[([^\]]+)\]\((\/post\/[^\s)]+)\)/g)];
  const hasRawSlugLabel = internalLinks.some((m) => m[1].trim().startsWith('/post/'));
  if (titleOk && metaOk && internalLinks.length >= 1 && !hasRawSlugLabel) {
    autoScore += 5;
    checks.push({ label: 'SEO & Internal Links', status: 'pass', detail: `Title ${title.length}c, meta ${meta.length}c, ${internalLinks.length} clean internal link(s).` });
  } else {
    autoScore += 2;
    checks.push({ label: 'SEO & Internal Links', status: 'warn', detail: hasRawSlugLabel ? 'Replace raw /post/... link text with article title.' : `Check title (${title.length}c), meta (${meta.length}c), internal link (${internalLinks.length}).` });
  }

  // 12. Human tone & FAQs (3 pts)
  const cliches = ["in today's fast-paced", "in today's digital landscape", "delve into", "game-changer", "unlock the power", "in conclusion"];
  const hitCliches = cliches.filter((c) => body.toLowerCase().includes(c));
  if (!hitCliches.length && faqs.length >= 3) {
    autoScore += 3;
    checks.push({ label: 'Tone & FAQs', status: 'pass', detail: `${faqs.length} FAQs, no generic AI clichés.` });
  } else {
    checks.push({ label: 'Tone & FAQs', status: 'warn', detail: hitCliches.length ? `Remove cliché: "${hitCliches[0]}".` : `Only ${faqs.length} FAQ(s) (recommend 3–4).` });
  }

  const maxAuto = 85;
  const clampedAuto = Math.min(maxAuto, Math.max(0, autoScore));
  return { autoScore: clampedAuto, maxAuto, score: clampedAuto, checks, blocked, blockReasons };
}

function updateMetaCounterUi() {
  const metaEl = document.getElementById('cr-rev-meta');
  const cntEl = document.getElementById('cr-rev-meta-count');
  if (!metaEl || !cntEl) return;
  const len = metaEl.value.trim().length;
  cntEl.textContent = `(${len} chars · ideal 120–165)`;
}

function renderDraftReviewPanel(draft, { resetHuman = false } = {}) {
  const card = document.getElementById('cr-draft-review');
  const badge = document.getElementById('qc-score-badge');
  const list = document.getElementById('qc-checks-list');
  const approveBtn = document.getElementById('btn-cr-approve-publish');
  if (!card || !badge || !list || !draft) return;

  if (resetHuman) resetHumanVerifyBoxes();
  const { autoScore, maxAuto, checks, blocked, blockReasons } = runArticleQualityCheck(draft, posts);
  const humanScore = computeHumanVerifyScore();
  const total = autoScore + humanScore;

  badge.className = 'qc-score-badge ' + (blocked ? 'bad' : total >= 85 ? 'good' : total >= 65 ? 'warn' : 'bad');
  badge.textContent = blocked
    ? `Blocked (${autoScore}/${maxAuto}) · Fix Errors`
    : `Auto: ${autoScore}/${maxAuto} · Human: ${humanScore}/15 (${total}/100)`;

  if (approveBtn) {
    approveBtn.disabled = blocked;
    approveBtn.title = blocked ? blockReasons.join('; ') : '';
  }

  list.innerHTML = checks.map((c) => {
    const icon = c.status === 'pass' ? '✓' : c.status === 'warn' ? '!' : '✗';
    return `<li class="${c.status}"><strong>${icon} ${escapeHtml(c.label)}</strong><span>${escapeHtml(c.detail)}</span></li>`;
  }).join('');

  document.getElementById('cr-rev-title').value = draft.title || '';
  document.getElementById('cr-rev-meta').value = draft.metaDescription || '';
  document.getElementById('cr-rev-summary').value = draft.summary || '';
  document.getElementById('cr-rev-body').value = draft.bodyMarkdown || '';
  updateMetaCounterUi();
  card.classList.remove('hidden');
  card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function syncPendingDraftFromInputs() {
  if (!pendingDraft) return null;
  pendingDraft.title = document.getElementById('cr-rev-title').value.trim();
  pendingDraft.metaDescription = document.getElementById('cr-rev-meta').value.trim();
  pendingDraft.summary = document.getElementById('cr-rev-summary').value.trim();
  pendingDraft.bodyMarkdown = document.getElementById('cr-rev-body').value.trim();
  const wc = pendingDraft.bodyMarkdown.split(/\s+/).filter(Boolean).length;
  pendingDraft.readMinutes = Math.max(3, Math.round(wc / 180));
  return pendingDraft;
}

async function runGenerateDraftPipeline({ forcedTopic = '', forcedCategory = '' } = {}) {
  const statusEl = document.getElementById('cr-pub-status');
  const btn = document.getElementById('btn-cr-publish');
  const oneClickBtn = document.getElementById('btn-cr-oneclick-trend');
  const category = forcedCategory || document.getElementById('cr-category').value || 'AI & Automation';
  let topic = forcedTopic || document.getElementById('cr-topic').value.trim();
  const aiKey = document.getElementById('cr-ai-key').value.trim();
  const ghRepo = document.getElementById('cr-gh-repo').value.trim();
  const ghToken = document.getElementById('cr-gh-token').value.trim();
  const imageUrl = (document.getElementById('cr-image-url')?.value || '').trim();
  const coverTheme = (document.getElementById('cr-cover-theme')?.value || 'auto').trim();
  const manualBody = document.getElementById('cr-manual-body').value.trim();

  try {
    localStorage.setItem('ks_creator_pub_cfg', JSON.stringify({ ghRepo }));
  } catch { /* ignore */ }

  if (!aiKey && (!topic || !manualBody)) {
    statusEl.textContent = 'Enter your Free AI Key once above (Groq / Gemini / OpenRouter), or fill in manual topic + content.';
    return;
  }

  if (btn) btn.disabled = true;
  if (oneClickBtn) oneClickBtn.disabled = true;
  try {
    if (!topic && aiKey) {
      statusEl.textContent = `Finding a fresh trending title in "${category}"...`;
      const trends = await fetchLiveTrendsForCreator(category);
      const pick = trends.find((t) => String(t.category || '').toLowerCase() === category.toLowerCase() && !hasTopicOverlap(t.topic, posts))
        || trends.find((t) => !hasTopicOverlap(t.topic, posts));
      if (!pick) {
        statusEl.textContent = `Could not find a unique trend automatically for "${category}". Type a fresh topic or try another category.`;
        return;
      }
      topic = pick.topic;
      const topicEl = document.getElementById('cr-topic');
      if (topicEl) topicEl.value = topic;
    }
    if (topic && hasTopicOverlap(topic, posts)) {
      statusEl.textContent = 'Similar topic is already published on your site! Leave Topic blank to auto-find a fresh title.';
      return;
    }
    statusEl.textContent = aiKey ? `Drafting & fact-checking guide in "${category}" for "${topic}"...` : 'Running quality check on your draft...';
    const art = aiKey
      ? await generateArticleFromBrowser(aiKey, topic, category)
      : {
          title: topic,
          slug: topic.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
          metaDescription: manualBody.replace(/[#*\n]+/g, ' ').trim().slice(0, 150),
          summary: manualBody.replace(/[#*\n]+/g, ' ').trim().slice(0, 180),
          readMinutes: Math.max(3, Math.round(manualBody.split(/\s+/).length / 180)),
          keywords: [category.toLowerCase(), 'guide', 'workflow', '2026'],
          faqs: [],
          bodyMarkdown: manualBody,
        };

    const slug = (art.slug || art.title || 'guide').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + Date.now().toString(36).slice(-4);
    const chosenCover = imageUrl || pickUniqueCoverPathForNewPost({
      title: art.title || topic,
      slug,
      category,
      keywords: art.keywords || [],
      summary: art.summary || '',
      coverTheme: art.coverTheme || (coverTheme !== 'auto' ? coverTheme : ''),
    }, coverTheme);
    const resolvedThemeId = (coverTheme !== 'auto' && COVER_THEMES[coverTheme])
      ? coverTheme
      : (getCoverThemeIdByPath(chosenCover) || art.coverTheme || '');

    pendingDraft = {
      id: 'post_' + Date.now().toString(36),
      slug,
      title: art.title || topic,
      category,
      metaDescription: art.metaDescription || art.summary || '',
      keywords: Array.isArray(art.keywords) ? art.keywords : [],
      author: `${siteConfig.siteName || 'KhanScale Pulse'} Editorial`,
      publishedAt: new Date().toISOString(),
      readMinutes: art.readMinutes || 6,
      coverColor: safeHex(siteConfig.accentColor, '#0f766e'),
      coverImage: chosenCover,
      ...(resolvedThemeId ? { coverTheme: resolvedThemeId } : {}),
      summary: art.summary || art.metaDescription || '',
      bodyMarkdown: art.bodyMarkdown || '',
      faqs: Array.isArray(art.faqs) ? art.faqs : [],
    };

    renderDraftReviewPanel(pendingDraft, { resetHuman: true });
    const qc = runArticleQualityCheck(pendingDraft, posts);
    statusEl.textContent = qc.blocked
      ? `Draft blocked (${qc.autoScore}/${qc.maxAuto}): ${qc.blockReasons.join('; ')}. Fix below before publishing.`
      : `Draft ready! Auto Score: ${qc.autoScore}/${qc.maxAuto}. Complete the 3 human checks below (+15 pts) before publishing live.`;
  } catch (e) {
    statusEl.textContent = 'Error: ' + (e.message || 'Draft generation failed');
  } finally {
    if (btn) btn.disabled = false;
    if (oneClickBtn) oneClickBtn.disabled = false;
  }
}

async function publishApprovedPendingDraft() {
  const statusEl = document.getElementById('cr-pub-status');
  const approveBtn = document.getElementById('btn-cr-approve-publish');
  const draft = syncPendingDraftFromInputs();
  if (!draft) {
    statusEl.textContent = 'No draft ready yet. Generate a draft first.';
    return;
  }
  const ghRepo = document.getElementById('cr-gh-repo').value.trim();
  const ghToken = document.getElementById('cr-gh-token').value.trim();
  if (!isLocalServer && (!ghRepo.includes('/') || !ghToken)) {
    statusEl.textContent = 'Enter GitHub Repo (owner/repo) and GitHub Token above so it can publish live.';
    return;
  }
  const qc = runArticleQualityCheck(draft, posts);
  if (qc.blocked) {
    renderDraftReviewPanel(draft);
    statusEl.textContent = `Cannot publish: ${qc.blockReasons.join('; ')}.`;
    return;
  }
  const totalScore = qc.autoScore + computeHumanVerifyScore();
  renderDraftReviewPanel(draft);
  if (approveBtn) approveBtn.disabled = true;
  try {
    const newPost = { ...draft, publishedAt: new Date().toISOString() };
    posts.unshift(newPost);
    const baseUrl = (siteConfig.domainUrl || window.location.origin).replace(/\/+$/, '');
    const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>${baseUrl}/</loc>\n    <priority>1.0</priority>\n  </url>\n  <url>\n    <loc>${baseUrl}/tools</loc>\n    <priority>0.8</priority>\n  </url>\n  <url>\n    <loc>${baseUrl}/about</loc>\n    <priority>0.5</priority>\n  </url>\n  <url>\n    <loc>${baseUrl}/contact</loc>\n    <priority>0.5</priority>\n  </url>\n${posts.map((p) => `  <url>\n    <loc>${baseUrl}/post/${encodeURIComponent(p.slug)}</loc>\n    <lastmod>${String(p.publishedAt || new Date().toISOString()).slice(0, 10)}</lastmod>\n    <priority>0.8</priority>\n  </url>`).join('\n')}\n</urlset>\n`;

    if (isLocalServer) {
      await saveSiteFile('data/posts.json', posts);
      await saveSiteFile('sitemap.xml', sitemapXml);
    }
    if (ghRepo.includes('/') && ghToken) {
      statusEl.textContent = `Publishing "${newPost.title}" (Score ${totalScore}/100) to GitHub...`;
      await pushGithubFileDirect(ghRepo, ghToken, 'website/data/posts.json', JSON.stringify(posts, null, 2), `feat: publish reviewed article "${newPost.title}"`);
      await pushGithubFileDirect(ghRepo, ghToken, 'website/sitemap.xml', sitemapXml, 'chore: update sitemap.xml');
      await pingSearchEnginesNow(newPost.slug);
    }

    pendingDraft = null;
    resetHumanVerifyBoxes();
    document.getElementById('cr-draft-review')?.classList.add('hidden');
    renderHomeFeed();
    document.getElementById('cr-topic').value = '';
    if (document.getElementById('cr-image-url')) document.getElementById('cr-image-url').value = '';
    if (document.getElementById('cr-cover-theme')) document.getElementById('cr-cover-theme').value = 'auto';
    document.getElementById('cr-manual-body').value = '';
    statusEl.textContent = `Published "${newPost.title}" (Review Score ${totalScore}/100) + notified search engines! Live on Cloudflare in ~20 seconds.`;
  } catch (e) {
    posts = posts.filter((p) => p.id !== draft.id);
    statusEl.textContent = 'Error: ' + (e.message || 'Publish failed');
  } finally {
    if (approveBtn) approveBtn.disabled = false;
  }
}

function bindCreatorConsoleEvents() {
  document.getElementById('btn-cr-lock')?.addEventListener('click', () => {
    lockCreatorConsole();
  });

  document.getElementById('creator-publish-form')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    await runGenerateDraftPipeline();
  });

  document.getElementById('cr-rev-meta')?.addEventListener('input', updateMetaCounterUi);

  document.getElementById('btn-cr-recheck')?.addEventListener('click', () => {
    const draft = syncPendingDraftFromInputs();
    if (!draft) return;
    renderDraftReviewPanel(draft);
    const { autoScore, maxAuto, blocked } = runArticleQualityCheck(draft, posts);
    const human = computeHumanVerifyScore();
    const statusEl = document.getElementById('cr-pub-status');
    if (statusEl) {
      statusEl.textContent = blocked
        ? `Blocked (${autoScore}/${maxAuto}): fix red items before publishing.`
        : `Re-checked! Auto: ${autoScore}/${maxAuto} · Human: ${human}/15 (${autoScore + human}/100).`;
    }
  });

  ['hv-tools', 'hv-claims', 'hv-image'].forEach((id) => {
    document.getElementById(id)?.addEventListener('change', () => {
      if (!pendingDraft) return;
      const draft = syncPendingDraftFromInputs();
      if (draft) renderDraftReviewPanel(draft);
    });
  });

  document.getElementById('btn-cr-check-links')?.addEventListener('click', async () => {
    const draft = syncPendingDraftFromInputs();
    const out = document.getElementById('qc-links-status');
    if (!draft || !out) return;
    const urls = [...new Set([
      ...[...draft.bodyMarkdown.matchAll(/\[[^\]]+\]\((https?:\/\/[^\s)]+)\)/g)].map((m) => m[1]),
      ...[...draft.bodyMarkdown.matchAll(/\[tool:[^\]|]+\|[^\]|]+\|[^\]|]+\|\s*(https?:\/\/[^\]\s]+)\s*\]/gi)].map((m) => m[1]),
    ])];
    if (!urls.length) {
      out.textContent = 'No external links found in this draft.';
      return;
    }
    const insecure = urls.filter((u) => !/^https:\/\//i.test(u));
    const invalid = urls.filter((u) => { try { new URL(u); return false; } catch { return true; } });
    out.textContent = `Checking ${urls.length} external link(s)...`;
    let corsNote = 0;
    let reachOk = 0;
    for (const u of urls.slice(0, 8)) {
      try {
        await fetch(u, { method: 'HEAD', mode: 'no-cors' });
        reachOk++;
      } catch {
        corsNote++;
      }
    }
    const warns = [];
    if (insecure.length) warns.push(`${insecure.length} non-HTTPS link(s)`);
    if (invalid.length) warns.push(`${invalid.length} malformed URL(s)`);
    if (corsNote) warns.push(`${corsNote} could not be reached from browser`);
    out.textContent = warns.length
      ? `Link check flagged: ${warns.join(', ')}. Tap any questionable link manually before publishing.`
      : `Checked ${urls.length} valid HTTPS URL(s) (${reachOk} responded via browser probe). Browser CORS limits status codes—spot-check key pages manually.`;
  });

  document.getElementById('btn-cr-approve-publish')?.addEventListener('click', async () => {
    await publishApprovedPendingDraft();
  });

  document.getElementById('btn-cr-discard-draft')?.addEventListener('click', () => {
    pendingDraft = null;
    resetHumanVerifyBoxes();
    document.getElementById('cr-draft-review')?.classList.add('hidden');
    const statusEl = document.getElementById('cr-pub-status');
    if (statusEl) statusEl.textContent = 'Draft discarded. Pick a new topic anytime.';
  });

  document.getElementById('btn-cr-scan-trends')?.addEventListener('click', async () => {
    const chipsHost = document.getElementById('cr-trend-chips');
    const statusEl = document.getElementById('cr-pub-status');
    const selectedCat = document.getElementById('cr-category')?.value || '';
    if (chipsHost) chipsHost.innerHTML = `<span class="muted">Finding fresh trending titles for <strong>${escapeHtml(selectedCat || 'all categories')}</strong>...</span>`;
    const trends = await fetchLiveTrendsForCreator(selectedCat);
    if (chipsHost) {
      chipsHost.innerHTML = trends.map((t) => `
        <button type="button" class="trend-chip" data-topic="${escapeHtml(t.topic)}" data-cat="${escapeHtml(selectedCat || t.category)}">
          <small>${escapeHtml(t.source)}</small>${escapeHtml(t.topic)}
        </button>
      `).join('');
      chipsHost.querySelectorAll('.trend-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          document.getElementById('cr-topic').value = chip.dataset.topic || '';
          const catSel = document.getElementById('cr-category');
          if (catSel && chip.dataset.cat) catSel.value = chip.dataset.cat;
          if (statusEl) statusEl.textContent = `Selected unique title for "${chip.dataset.cat}". Tap "Generate Draft & Run Quality Check"!`;
        });
      });
    }
  });

  document.getElementById('btn-cr-oneclick-trend')?.addEventListener('click', async () => {
    const statusEl = document.getElementById('cr-pub-status');
    const aiKey = document.getElementById('cr-ai-key').value.trim();
    const selectedCat = document.getElementById('cr-category')?.value || 'Productivity';
    if (!aiKey) {
      if (statusEl) statusEl.textContent = 'First paste your Free AI Key above (Groq / Gemini / OpenRouter).';
      return;
    }
    if (statusEl) statusEl.textContent = `Finding a fresh, non-duplicate trending title in "${selectedCat}"...`;
    const trends = await fetchLiveTrendsForCreator(selectedCat);
    const pick = trends.find((t) => String(t.category || '').toLowerCase() === selectedCat.toLowerCase() && !hasTopicOverlap(t.topic, posts))
      || trends.find((t) => !hasTopicOverlap(t.topic, posts));
    if (!pick) {
      if (statusEl) statusEl.textContent = `No unused auto-title left for "${selectedCat}". Type a custom topic above.`;
      return;
    }
    document.getElementById('cr-topic').value = pick.topic;
    await runGenerateDraftPipeline({ forcedTopic: pick.topic, forcedCategory: selectedCat });
  });

  document.getElementById('btn-cr-ping-seo')?.addEventListener('click', async () => {
    const el = document.getElementById('cr-seo-status');
    if (el) el.textContent = 'Notifying search engines via IndexNow...';
    const res = await pingSearchEnginesNow();
    if (!el) return;
    el.textContent = res?.ok
      ? `Success! Submitted ${res.submittedCount} URLs to IndexNow (Bing / DuckDuckGo / Yandex HTTP ${res.indexNowStatus}).`
      : 'IndexNow ping sent from Edge Worker (also verify once in Google Search Console using the button right next to this).';
  });

  document.getElementById('btn-cr-copy-sitemap')?.addEventListener('click', async () => {
    const el = document.getElementById('cr-seo-status');
    const baseUrl = (siteConfig.domainUrl || window.location.origin).replace(/\/+$/, '');
    const smUrl = `${baseUrl}/sitemap.xml`;
    try {
      await navigator.clipboard.writeText(smUrl);
      if (el) el.textContent = `Copied: ${smUrl}`;
    } catch {
      if (el) el.textContent = `Your Sitemap URL: ${smUrl}`;
    }
  });

  document.getElementById('btn-cr-prepare-digest')?.addEventListener('click', () => {
    const out = document.getElementById('cr-digest-output');
    const el = document.getElementById('cr-seo-status');
    if (!out) return;
    const baseUrl = (siteConfig.domainUrl || window.location.origin).replace(/\/+$/, '');
    const subs = (inbox.subscribers || []).map((s) => (typeof s === 'string' ? s : s.email)).filter(Boolean);
    const top3 = posts.slice(0, 3).map((p, idx) => `${idx + 1}. ${p.title}\n   Read: ${baseUrl}/post/${p.slug}`).join('\n\n');
    out.value = `BCC Recipients (${subs.length}): ${subs.join(', ') || '(No subscribers yet)'}\nSubject: This Week on ${siteConfig.siteName || 'KhanScale Pulse'} — New Practical Guides\n\nHi there,\n\nHere are our latest step-by-step guides published this week:\n\n${top3}\n\nTry our Free Freelancer AI Time Calculator: ${baseUrl}/tools\n\n— ${siteConfig.siteName || 'KhanScale Pulse'} Desk (${siteConfig.contactEmail || 'aliirehman74@gmail.com'})`;
    out.classList.remove('hidden');
    if (el) el.textContent = `Prepared weekly newsletter digest for ${subs.length} subscriber(s). Copy from the box below!`;
  });

  document.getElementById('btn-cr-refresh-inbox')?.addEventListener('click', loadCreatorDataAndRender);
  document.getElementById('btn-cr-autoreply-all')?.addEventListener('click', handleCreatorAutoReplyAll);
}

function renderCreatorInbox(cloudStatus = null) {
  const statusCard = document.getElementById('creator-cloud-status');
  if (statusCard) {
    if (isLocalServer) {
      statusCard.innerHTML = '<strong>Local Studio Connected</strong> — Analytics, comments, messages &amp; subscribers sync to your local folder.';
    } else if (cloudStatus) {
      const kvOk = cloudStatus.hasKv;
      const aiOk = cloudStatus.hasAiKey;
      statusCard.innerHTML = `
        <div><strong>24/7 Cloud Agent &amp; Shared Inbox Status:</strong></div>
        <div class="muted" style="font-size:0.86rem;margin-top:4px">
          Shared Database (<code>SITE_KV</code>): <strong>${kvOk ? 'Connected (Permanent across all devices)' : 'Not bound yet (Instant replies still work, bind KV "SITE_KV" in Cloudflare Settings -> Bindings for cross-phone inbox sync)'}</strong><br/>
          24/7 Instant Auto-Reply Agent: <strong>${aiOk ? 'Full Cloud AI Active (LLM + Instant Grounded Fallback)' : 'Instant Article-Grounded Mode Active (Add GROQ_API_KEY in Cloudflare -> Variables & Secrets to upgrade to full LLM)'}</strong>
        </div>`;
    } else {
      statusCard.innerHTML = '<strong>Cloud Worker Active</strong> — Checking storage &amp; auto-reply status...';
    }
  }

  const comments = inbox.comments || [];
  const messages = inbox.messages || [];
  const subs = inbox.subscribers || [];

  const cc = document.getElementById('cr-comments-count');
  const mc = document.getElementById('cr-messages-count');
  const sc = document.getElementById('cr-subs-count');
  if (cc) cc.textContent = comments.length;
  if (mc) mc.textContent = messages.length;
  if (sc) sc.textContent = subs.length;

  const cHost = document.getElementById('cr-comments-list');
  if (cHost) {
    cHost.innerHTML = comments.length
      ? comments.map((c) => `
        <div class="comment-item">
          <div><strong>${escapeHtml(c.author)}</strong> <span class="muted" style="font-size:0.78rem">on "${escapeHtml(c.postTitle || 'Article')}" • ${new Date(c.createdAt).toLocaleString()}</span></div>
          <p style="margin:4px 0">${escapeHtml(c.text)}</p>
          ${c.aiReply ? `<div class="ai-reply-box"><strong>Editorial Reply:</strong> ${escapeHtml(c.aiReply)}</div>` : `<div class="muted" style="font-size:0.78rem">Pending reply</div>`}
          ${(c.replies || []).length ? `
            <div class="comment-replies-list">
              ${c.replies.map((r) => `
                <div class="reply-item">
                  <div>${r.mentionTo ? `<span class="mention-pill">@${escapeHtml(r.mentionTo)}</span>` : ''}<strong>${escapeHtml(r.author)}</strong></div>
                  <p style="margin:4px 0">${escapeHtml(r.text)}</p>
                  ${r.aiReply ? `<div class="ai-reply-box"><strong>Reply:</strong> ${escapeHtml(r.aiReply)}</div>` : ''}
                </div>
              `).join('')}
            </div>
          ` : ''}
          <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">
            <input type="text" class="cr-manual-input" data-manual-kind="comment" data-manual-id="${escapeHtml(c.id)}" placeholder="Write/update custom reply as author..." style="flex:1;min-width:180px;font-size:0.84rem;padding:6px 10px" />
            <button type="button" class="btn-outline cr-manual-save" data-manual-kind="comment" data-manual-id="${escapeHtml(c.id)}" style="padding:6px 12px;font-size:0.8rem">Save Reply</button>
            <button type="button" class="btn-outline cr-turn-topic" data-topic-text="${escapeHtml(c.text)}" style="padding:6px 12px;font-size:0.8rem">Create Guide from This</button>
          </div>
        </div>
      `).join('')
      : '<p class="muted">No reader comments yet.</p>';
  }

  const mHost = document.getElementById('cr-messages-list');
  if (mHost) {
    mHost.innerHTML = messages.length
      ? messages.map((m) => `
        <div class="comment-item">
          <div><strong>${escapeHtml(m.name)}</strong> <span class="muted" style="font-size:0.78rem">(${escapeHtml(m.email)}) • ${new Date(m.createdAt).toLocaleString()}</span></div>
          <p style="margin:4px 0">${escapeHtml(m.message)}</p>
          ${m.aiReply ? `<div class="ai-reply-box"><strong>Editorial Reply:</strong> ${escapeHtml(m.aiReply)}</div>` : `<div class="muted" style="font-size:0.78rem">Pending reply</div>`}
          <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">
            <input type="text" class="cr-manual-input" data-manual-kind="message" data-manual-id="${escapeHtml(m.id)}" placeholder="Write/update custom reply as author..." style="flex:1;min-width:180px;font-size:0.84rem;padding:6px 10px" />
            <button type="button" class="btn-outline cr-manual-save" data-manual-kind="message" data-manual-id="${escapeHtml(m.id)}" style="padding:6px 12px;font-size:0.8rem">Save Reply</button>
            <button type="button" class="btn-outline cr-turn-topic" data-topic-text="${escapeHtml(m.message)}" style="padding:6px 12px;font-size:0.8rem">Create Guide from This</button>
          </div>
        </div>
      `).join('')
      : '<p class="muted">No contact messages yet.</p>';
  }

  const sHost = document.getElementById('cr-subscribers-list');
  if (sHost) {
    sHost.innerHTML = subs.length
      ? subs.map((s) => {
          const email = typeof s === 'string' ? s : s.email;
          return `<span class="tag-pill">${escapeHtml(email)}</span>`;
        }).join('')
      : '<p class="muted">No subscribers yet.</p>';
  }

  document.querySelectorAll('.cr-turn-topic').forEach((btn) => {
    btn.addEventListener('click', () => {
      const txt = btn.getAttribute('data-topic-text') || '';
      const topicEl = document.getElementById('cr-topic');
      if (topicEl) {
        topicEl.value = txt.slice(0, 160);
        topicEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        topicEl.focus();
      }
    });
  });

  document.querySelectorAll('.cr-manual-save').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const kind = btn.getAttribute('data-manual-kind');
      const id = btn.getAttribute('data-manual-id');
      const input = document.querySelector(`.cr-manual-input[data-manual-kind="${kind}"][data-manual-id="${CSS.escape(id)}"]`);
      const text = input?.value.trim();
      if (!text) return;
      btn.disabled = true;
      btn.textContent = 'Saving...';
      if (kind === 'comment') {
        const target = (inbox.comments || []).find((c) => c.id === id);
        if (target) target.aiReply = text;
      } else {
        const target = (inbox.messages || []).find((m) => m.id === id);
        if (target) target.aiReply = text;
      }
      if (isLocalServer) {
        await saveSiteFile('data/inbox.json', inbox);
      } else {
        localStorage.setItem('ks_site_inbox_local', JSON.stringify(inbox));
        await fetch('/api/creator/inbox-update', {
          method: 'POST',
          headers: getCreatorAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ kind, id, aiReply: text }),
        }).catch(() => {});
      }
      renderCreatorInbox(cloudStatus);
    });
  });
}

async function loadCreatorDataAndRender() {
  let cloudStatus = null;
  if (!isLocalServer) {
    try {
      const r = await fetch('/api/creator/data', { headers: getCreatorAuthHeaders() });
      if (r.status === 401 || r.status === 503) {
        lockCreatorConsole();
        return;
      }
      if (r.ok) {
        const j = await r.json();
        cloudStatus = { hasKv: j.hasKv, hasAiKey: j.hasAiKey };
        if (j.analytics && (j.analytics.totalViews || 0) >= (analytics.totalViews || 0)) {
          analytics = j.analytics;
        }
        if (j.inbox) {
          const mergeById = (a = [], b = []) => {
            const m = new Map();
            [...a, ...b].forEach((x) => { if (x?.id && !m.has(x.id)) m.set(x.id, x); });
            return Array.from(m.values()).sort((x, y) => new Date(y.createdAt) - new Date(x.createdAt));
          };
          inbox.comments = mergeById(j.inbox.comments, inbox.comments);
          inbox.messages = mergeById(j.inbox.messages, inbox.messages);
          const subEmails = new Map();
          [...(j.inbox.subscribers || []), ...(inbox.subscribers || [])].forEach((s) => {
            const em = typeof s === 'string' ? s : s?.email;
            if (em && !subEmails.has(em)) subEmails.set(em, typeof s === 'string' ? { email: em } : s);
          });
          inbox.subscribers = Array.from(subEmails.values());
        }
      }
    } catch { /* fallback to current state */ }
  }
  renderAnalyticsPage();
  renderCreatorInbox(cloudStatus);
}

async function handleCreatorAutoReplyAll() {
  const statusEl = document.getElementById('cr-inbox-status');
  const btn = document.getElementById('btn-cr-autoreply-all');
  if (btn) btn.disabled = true;
  if (statusEl) statusEl.textContent = 'Human Editorial Agent generating strict article-based replies...';
  let replied = 0;
  try {
    for (const c of (inbox.comments || [])) {
      if (c.aiReply) continue;
      const post = posts.find((p) => p.id === c.postId || p.slug === c.postSlug || p.title === c.postTitle);
      const reply = await requestRealAiAutoReply(c.text, 'comment', post, c.author);
      if (reply) {
        c.aiReply = reply;
        replied++;
        if (!isLocalServer) {
          await fetch('/api/creator/inbox-update', {
            method: 'POST',
            headers: getCreatorAuthHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ kind: 'comment', id: c.id, aiReply: reply }),
          }).catch(() => {});
        }
      }
    }
    for (const m of (inbox.messages || [])) {
      if (m.aiReply) continue;
      const reply = await requestRealAiAutoReply(m.message, 'contact', null, m.name);
      if (reply) {
        m.aiReply = reply;
        replied++;
        if (!isLocalServer) {
          await fetch('/api/creator/inbox-update', {
            method: 'POST',
            headers: getCreatorAuthHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ kind: 'message', id: m.id, aiReply: reply }),
          }).catch(() => {});
        }
      }
    }
    if (isLocalServer) await saveSiteFile('data/inbox.json', inbox);
    else localStorage.setItem('ks_site_inbox_local', JSON.stringify(inbox));
    renderCreatorInbox();
    if (statusEl) statusEl.textContent = replied ? `Replied to ${replied} pending item(s)!` : 'No pending replies (or add your AI Key in Quick Publisher below first).';
  } catch (e) {
    if (statusEl) statusEl.textContent = 'Error: ' + (e.message || 'Auto-reply failed');
  } finally {
    if (btn) btn.disabled = false;
  }
}

function handleHashRoute() {
  const h = (window.location.hash || '').toLowerCase();
  if (h === '#creator' || h === '#creator-analytics') {
    window.navigateTo('analytics');
    return true;
  }
  return false;
}

window.addEventListener('hashchange', handleHashRoute);

async function initSite() {
  siteConfig = await fetchJsonSafe(`${SITE_ROOT}data/site-config.json`, {});
  posts = await fetchJsonSafe(`${SITE_ROOT}data/posts.json`, []);
  analytics = await fetchJsonSafe(`${SITE_ROOT}data/analytics.json`, analytics);
  inbox = await fetchJsonSafe(`${SITE_ROOT}data/inbox.json`, inbox);

  if (!isLocalServer) {
    try {
      const localA = localStorage.getItem('ks_site_analytics_local');
      if (localA) analytics = JSON.parse(localA);
      const localI = localStorage.getItem('ks_site_inbox_local');
      if (localI) inbox = JSON.parse(localI);
      if (siteConfig.aiWorkerUrl) {
        const remoteA = await fetchJsonSafe(siteConfig.aiWorkerUrl.replace(/\/+$/, '') + '/analytics', null);
        if (remoteA) analytics = remoteA;
      }
    } catch { /* ignore */ }
  }

  applySiteConfig();
  renderCategoriesAndExtras();
  renderHomeFeed();
  renderSidebarStats();

  const params = new URLSearchParams(window.location.search);
  const querySlug = params.get('post');
  const cleanPath = window.location.pathname.replace(/\/+$/, '');
  const pathMatch = cleanPath.match(/^\/post\/(.+)$/);
  const pathSlug = pathMatch ? decodeURIComponent(pathMatch[1]) : '';
  const slug = pathSlug || querySlug;
  const staticRoute = cleanPath.slice(1);

  if (handleHashRoute()) {
    // Opened Creator Console directly via /#creator
  } else if (slug && posts.some((p) => p.slug === slug)) {
    window.openPost(slug);
  } else if (['tools', 'about', 'contact', 'privacy', 'terms', 'disclaimer'].includes(staticRoute)) {
    window.navigateTo(staticRoute);
  } else {
    recordVisit('/home');
  }
}

initSite();
