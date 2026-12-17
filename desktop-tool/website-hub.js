(() => {
  const GH_STORAGE_KEY = 'gigforge_github_publish_v1';

  let webConfig = {};
  let webPosts = [];
  let webAnalytics = { totalViews: 0, uniqueVisitors: 0, countries: {}, cities: {}, sources: {}, pageViews: {}, recentVisits: [] };
  let webInbox = { comments: [], messages: [], subscribers: [] };
  let liveSignals = [];
  let pendingAgentPlan = null;

  const WEB_SCHEMAS = {
    seoArticle: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING' },
        slug: { type: 'STRING' },
        category: { type: 'STRING' },
        metaDescription: { type: 'STRING' },
        keywords: { type: 'ARRAY', items: { type: 'STRING' } },
        readMinutes: { type: 'INTEGER' },
        coverColor: { type: 'STRING' },
        summary: { type: 'STRING' },
        bodyMarkdown: { type: 'STRING' },
        originalityCheckNote: { type: 'STRING' },
        faqs: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              q: { type: 'STRING' },
              a: { type: 'STRING' },
            },
          },
        },
      },
      required: ['title', 'slug', 'metaDescription', 'summary', 'bodyMarkdown'],
    },
    growthAgent: {
      type: 'OBJECT',
      properties: {
        diagnosisReply: { type: 'STRING' },
        adsenseScorePercent: { type: 'INTEGER' },
        hasConfigChanges: { type: 'BOOLEAN' },
        siteName: { type: 'STRING' },
        tagline: { type: 'STRING' },
        accentColor: { type: 'STRING' },
        themeMode: { type: 'STRING' },
        announcementBar: { type: 'STRING' },
        addCategory: { type: 'STRING' },
        extraSectionTitle: { type: 'STRING' },
        extraSectionBody: { type: 'STRING' },
        recommendedArticleTopic: { type: 'STRING' },
      },
      required: ['diagnosisReply', 'adsenseScorePercent', 'hasConfigChanges'],
    },
    replyDraft: {
      type: 'OBJECT',
      properties: {
        replyText: { type: 'STRING' },
      },
      required: ['replyText'],
    },
  };

  async function readSiteFile(name, fallback) {
    try {
      const res = await fetch(`/api/site/files?name=${encodeURIComponent(name)}&t=${Date.now()}`);
      if (!res.ok) return fallback;
      return await res.json();
    } catch {
      return fallback;
    }
  }

  async function writeSiteFile(file, content) {
    const res = await fetch('/api/site/files', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ file, content }),
    });
    if (!res.ok) throw new Error(`Failed saving ${file}`);
  }

  function buildSitemapXml(postsList, domainUrl) {
    const base = String(domainUrl || '').trim().replace(/\/+$/, '');
    const prefix = base && base.startsWith('http') ? base : '.';
    const urls = [
      `  <url>\n    <loc>${prefix}/</loc>\n    <priority>1.0</priority>\n  </url>`,
      `  <url>\n    <loc>${prefix}/tools</loc>\n    <priority>0.8</priority>\n  </url>`,
      `  <url>\n    <loc>${prefix}/about</loc>\n    <priority>0.5</priority>\n  </url>`,
      `  <url>\n    <loc>${prefix}/contact</loc>\n    <priority>0.5</priority>\n  </url>`,
      ...postsList.map((p) => `  <url>\n    <loc>${prefix}/post/${encodeURIComponent(p.slug)}</loc>\n    <lastmod>${String(p.publishedAt || new Date().toISOString()).slice(0, 10)}</lastmod>\n    <priority>0.8</priority>\n  </url>`),
    ];
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
  }

  function buildAdsTxt(pubId) {
    const clean = String(pubId || '').trim().replace(/^ca-/, '');
    if (!clean.startsWith('pub-')) {
      return '# Google AdSense ads.txt\n# Add your ca-pub ID in GigForge -> Website & SEO -> Publish Free & AdSense\n';
    }
    return `google.com, ${clean}, DIRECT, f08c47fec0942fa0\n`;
  }

  async function loadAllWebsiteData() {
    webConfig = await readSiteFile('data/site-config.json', webConfig);
    webPosts = await readSiteFile('data/posts.json', []);
    webAnalytics = await readSiteFile('data/analytics.json', webAnalytics);
    webInbox = await readSiteFile('data/inbox.json', webInbox);
    syncSettingsForm();
    renderWebPosts();
    renderWebAnalyticsAdmin();
  }

  function syncSettingsForm() {
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
    setVal('cfg-site-name', webConfig.siteName);
    setVal('cfg-domain-url', webConfig.domainUrl);
    setVal('cfg-adsense-id', webConfig.adsensePublisherId);
    setVal('cfg-ga4-id', webConfig.ga4MeasurementId);
    setVal('cfg-gsc-code', webConfig.gscVerification);
    setVal('cfg-worker-url', webConfig.aiWorkerUrl);

    const catSel = document.getElementById('web-cat-select');
    if (catSel && Array.isArray(webConfig.categories) && webConfig.categories.length) {
      catSel.innerHTML = webConfig.categories.map((c) => `<option>${escapeHtml(c)}</option>`).join('');
    }

    try {
      const gh = JSON.parse(localStorage.getItem(GH_STORAGE_KEY) || '{}');
      setVal('gh-owner', gh.owner);
      setVal('gh-repo', gh.repo);
      setVal('gh-branch', gh.branch || 'main');
      setVal('gh-base-dir', gh.baseDir !== undefined ? gh.baseDir : 'website');
      setVal('gh-token', gh.token);
      const autoEl = document.getElementById('gh-auto-sync');
      if (autoEl) autoEl.checked = gh.autoSync !== false;
    } catch { /* ignore */ }
  }

  function renderWebPosts() {
    const countEl = document.getElementById('web-posts-count');
    const host = document.getElementById('web-posts-list');
    if (!host) return;
    if (countEl) countEl.textContent = webPosts.length;
    if (!webPosts.length) {
      host.innerHTML = '<div class="card empty-state">No articles yet. Click Research &amp; Publish Original SEO Article above!</div>';
      return;
    }
    host.innerHTML = webPosts.map((p) => `
      <div class="card">
        <div class="card-head">
          <div>
            <div class="pill-row">
              <span class="pill">${escapeHtml(p.category || 'Guide')}</span>
              <span class="pill amber">${p.readMinutes || 5} min read • /?post=${escapeHtml(p.slug)}</span>
            </div>
            <h3>${escapeHtml(p.title)}</h3>
            <p class="muted">${escapeHtml(p.metaDescription || p.summary || '')}</p>
          </div>
          <div class="btn-row">
            <a class="btn btn-outline btn-sm" href="/site/?post=${encodeURIComponent(p.slug)}" target="_blank" rel="noopener">Read Live</a>
            <button class="btn btn-danger btn-sm" onclick="deleteWebPost('${escapeHtml(p.id)}')">Delete</button>
          </div>
        </div>
        ${p.keywords?.length ? `<div class="pill-row" style="margin-top:8px">${p.keywords.map((k) => `<span class="pill">${escapeHtml(k)}</span>`).join('')}</div>` : ''}
      </div>
    `).join('');
  }

  function renderWebAnalyticsAdmin() {
    const kpiHost = document.getElementById('web-admin-kpis');
    const locHost = document.getElementById('web-admin-locations');
    const inboxHost = document.getElementById('web-admin-inbox');
    if (!kpiHost || !locHost || !inboxHost) return;

    const pendingCount = (webInbox.comments || []).filter((c) => !c.aiReply).length + (webInbox.messages || []).filter((m) => !m.aiReply).length;
    const countryCount = Object.keys(webAnalytics.countries || {}).length;

    kpiHost.innerHTML = `
      <div class="metric-box"><div class="metric-val">${webAnalytics.totalViews || 0}</div><div class="metric-lbl">SITE VIEWS</div></div>
      <div class="metric-box"><div class="metric-val">${webAnalytics.uniqueVisitors || 0}</div><div class="metric-lbl">UNIQUE VISITORS</div></div>
      <div class="metric-box"><div class="metric-val">${countryCount}</div><div class="metric-lbl">COUNTRIES</div></div>
      <div class="metric-box"><div class="metric-val">${pendingCount}</div><div class="metric-lbl">PENDING REPLIES</div></div>
    `;

    const cEntries = Object.entries(webAnalytics.countries || {}).sort((a, b) => b[1] - a[1]);
    const cityEntries = Object.entries(webAnalytics.cities || {}).sort((a, b) => b[1] - a[1]);
    locHost.innerHTML = cEntries.length
      ? [
          ...cEntries.slice(0, 6).map(([k, v]) => `<div class="schedule-item"><span><strong>Country:</strong> ${escapeHtml(k)}</span><span class="pill">${v} views</span></div>`),
          ...cityEntries.slice(0, 5).map(([k, v]) => `<div class="schedule-item"><span><strong>City:</strong> ${escapeHtml(k)}</span><span class="pill amber">${v} views</span></div>`),
        ].join('')
      : '<div class="muted">Open the Live Website once to record your first real location visit.</div>';

    const items = [
      ...(webInbox.comments || []).map((c) => ({ type: 'Comment', who: c.author, ctx: c.postTitle, text: c.text, reply: c.aiReply, ts: c.createdAt })),
      ...(webInbox.messages || []).map((m) => ({ type: 'Contact', who: `${m.name} (${m.email})`, ctx: 'Contact Form', text: m.message, reply: m.aiReply, ts: m.createdAt })),
      ...(webInbox.subscribers || []).map((s) => {
        const email = typeof s === 'string' ? s : s.email;
        const ts = typeof s === 'object' && s.subscribedAt ? s.subscribedAt : new Date().toISOString();
        return { type: 'Subscriber', who: email, ctx: 'Weekly Trend Brief', text: 'Subscribed to newsletter', reply: '', ts };
      }),
    ].sort((a, b) => new Date(b.ts) - new Date(a.ts));

    inboxHost.innerHTML = items.length
      ? items.slice(0, 12).map((it) => `
        <div class="provider-card">
          <div class="pill-row">
            <span class="pill">${escapeHtml(it.type)}</span>
            ${it.type === 'Subscriber' ? '' : `<span class="pill amber">${it.reply ? 'Replied' : 'Pending'}</span>`}
          </div>
          <strong>${escapeHtml(it.who)}</strong> <span class="muted">(${escapeHtml(it.ctx || '')})</span>
          <p style="margin:4px 0">${escapeHtml(it.text)}</p>
          ${it.reply ? `<div class="hook-box" style="font-size:0.84rem"><strong>Reply:</strong> ${escapeHtml(it.reply)}</div>` : ''}
        </div>
      `).join('')
      : '<div class="muted">No visitor comments, messages, or subscribers yet.</div>';
  }

  // =========================================================================
  // LIVE GOOGLE + REDDIT + DEV.TO MULTI-PLATFORM TREND SCANNER
  // =========================================================================
  async function scanLiveSignals(optionalSeed = '') {
    const signals = [];
    const fetches = [
      proxiedFetch('https://trends.google.com/trending/rss?geo=US', { method: 'GET' })
        .then((r) => {
          if (!r.ok || !r.text) return;
          const doc = new DOMParser().parseFromString(r.text, 'text/xml');
          doc.querySelectorAll('item > title').forEach((n, idx) => {
            if (idx < 6 && n.textContent) signals.push({ source: 'Google Trends US', topic: n.textContent.trim() });
          });
        }).catch(() => {}),
      proxiedFetch('https://trends.google.com/trending/rss?geo=PK', { method: 'GET' })
        .then((r) => {
          if (!r.ok || !r.text) return;
          const doc = new DOMParser().parseFromString(r.text, 'text/xml');
          doc.querySelectorAll('item > title').forEach((n, idx) => {
            if (idx < 4 && n.textContent) signals.push({ source: 'Google Trends PK', topic: n.textContent.trim() });
          });
        }).catch(() => {}),
      proxiedFetch('https://www.reddit.com/r/technology/hot.json?limit=6', { method: 'GET' })
        .then((r) => {
          const children = r.json?.data?.children || [];
          children.forEach((c) => {
            if (c?.data?.title && !c.data.stickied) signals.push({ source: 'Reddit Tech', topic: c.data.title });
          });
        }).catch(() => {}),
      proxiedFetch('https://dev.to/api/articles?top=1&per_page=6', { method: 'GET' })
        .then((r) => {
          if (Array.isArray(r.json)) {
            r.json.forEach((a) => { if (a?.title) signals.push({ source: 'Dev.to Top', topic: a.title }); });
          }
        }).catch(() => {}),
    ];

    if (optionalSeed) {
      fetches.push(
        proxiedFetch(`https://suggestqueries.google.com/complete/search?client=firefox&q=${encodeURIComponent(optionalSeed)}`, { method: 'GET' })
          .then((r) => {
            if (Array.isArray(r.json?.[1])) {
              r.json[1].slice(0, 6).forEach((kw) => signals.push({ source: 'Google Autocomplete', topic: kw }));
            }
          }).catch(() => {})
      );
    }

    await Promise.all(fetches);
    liveSignals = signals;
    renderLiveSignals();
    return signals;
  }

  function renderLiveSignals() {
    const box = document.getElementById('web-live-signals');
    const chips = document.getElementById('web-signals-chips');
    if (!box || !chips) return;
    if (!liveSignals.length) {
      box.classList.add('hidden');
      return;
    }
    box.classList.remove('hidden');
    chips.innerHTML = liveSignals.slice(0, 14).map((s, idx) => `
      <button class="chip" onclick="pickSignalAndPublish(${idx})">[${escapeHtml(s.source)}] ${escapeHtml(s.topic.slice(0, 56))}</button>
    `).join('');
  }

  async function runSeoArticlePublisher(forcedTopic = '') {
    const rawTopic = (forcedTopic || document.getElementById('web-topic-input').value || '').trim();
    const category = document.getElementById('web-cat-select').value;

    if (!liveSignals.length) {
      showBanner('Scanning live Google Trends, Reddit & Dev.to first...');
      await scanLiveSignals(rawTopic || 'AI automation tools');
    }

    let googleSuggestions = [];
    const suggestQuery = rawTopic || liveSignals[0]?.topic || 'AI productivity tools 2026';
    try {
      const sgRes = await proxiedFetch(`https://suggestqueries.google.com/complete/search?client=firefox&q=${encodeURIComponent(suggestQuery)}`, { method: 'GET' });
      if (Array.isArray(sgRes.json?.[1])) googleSuggestions = sgRes.json[1].slice(0, 8);
    } catch { /* ignore */ }

    const signalsText = liveSignals.slice(0, 10).map((s) => `- [${s.source}] ${s.topic}`).join('\n');
    const existingTitles = webPosts.slice(0, 8).map((p) => p.title).join(' | ');
    const existingLinks = webPosts.slice(0, 5).map((p) => `- "${p.title}" -> /post/${p.slug}`).join('\n');

    const article = await callAiJson(
      `Today: ${new Date().toDateString()}.\nPreferred Category: ${category}.\nUser Topic (blank means pick best evergreen/trending angle from Live Signals for high Google AdSense RPM): "${rawTopic}"\n\nLive Multi-Platform Signals:\n${signalsText}\n\nGoogle Search Autocomplete Keywords:\n${googleSuggestions.join(', ')}\n\nExisting Internal Links to weave 1 relevant link naturally:\n${existingLinks || 'None yet'}\n\nAlready Published (DO NOT duplicate): ${existingTitles}\n\nWrite a 100% original, deeply helpful, non-copyrighted, human-sounding 1000-1350 word SEO guide in clean Markdown (##, ###, bullet points, comparison table, 1 [workflow: Step 1 -> Step 2 -> Step 3 -> Step 4] block, 2 [tool: Name | Free Tier | Key Benefit | https://...] cards, practical examples, 4 FAQs). Slug must be lowercase hyphenated URL-safe. Include 4-6 long-tail SEO keywords.`,
      'You are an Elite Google SEO Editor & AdSense Content Strategist. Never copy or paraphrase existing news sites verbatim; synthesize an original practical tutorial.',
      WEB_SCHEMAS.seoArticle,
      'Writing original SEO article'
    );

    const cleanSlug = (article.slug || article.title || 'seo-guide')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') + '-' + Date.now().toString(36).slice(-4);

    const newPost = {
      id: uid(),
      slug: cleanSlug,
      title: article.title,
      category: article.category || category,
      metaDescription: article.metaDescription,
      keywords: article.keywords || googleSuggestions.slice(0, 5),
      author: webConfig.siteName ? `${webConfig.siteName} Editorial` : 'Editorial Team',
      publishedAt: new Date().toISOString(),
      readMinutes: article.readMinutes || 6,
      coverColor: safeHex(article.coverColor, webConfig.accentColor || '#10e58c'),
      summary: article.summary,
      bodyMarkdown: article.bodyMarkdown,
      faqs: article.faqs || [],
    };

    webPosts.unshift(newPost);
    await writeSiteFile('data/posts.json', webPosts);
    const sitemapText = buildSitemapXml(webPosts, webConfig.domainUrl);
    await writeSiteFile('sitemap.xml', sitemapText);
    document.getElementById('web-topic-input').value = '';
    renderWebPosts();
    const synced = await autoSyncLiveUpdates(['posts', 'sitemap']);
    showBanner(`Published "${newPost.title}"${synced ? ' (LIVE on GitHub!)' : ' locally (/site/) + sitemap.xml updated!'}`);
  }

  window.pickSignalAndPublish = async (idx) => {
    const sig = liveSignals[idx];
    if (!sig || busy) return;
    document.getElementById('web-topic-input').value = sig.topic;
    busy = true;
    try {
      await runSeoArticlePublisher(sig.topic);
    } catch (e) { showBanner(e.message, true); } finally { busy = false; }
  };

  window.deleteWebPost = async (id) => {
    webPosts = webPosts.filter((p) => p.id !== id);
    await writeSiteFile('data/posts.json', webPosts);
    await writeSiteFile('sitemap.xml', buildSitemapXml(webPosts, webConfig.domainUrl));
    renderWebPosts();
    showBanner('Article removed and sitemap.xml updated.');
  };

  // =========================================================================
  // WEBSITE GROWTH & UPDATE AGENT
  // =========================================================================
  function renderPendingAgentActions() {
    const box = document.getElementById('web-agent-pending');
    if (!box) return;
    if (!pendingAgentPlan) {
      box.classList.add('hidden');
      box.innerHTML = '';
      return;
    }
    const p = pendingAgentPlan;
    const changes = [];
    if (p.siteName) changes.push(`Site Name -> ${p.siteName}`);
    if (p.tagline) changes.push(`Tagline -> ${p.tagline}`);
    if (p.accentColor) changes.push(`Accent Color -> ${p.accentColor}`);
    if (p.themeMode) changes.push(`Theme -> ${p.themeMode}`);
    if (p.announcementBar) changes.push(`Announcement -> "${p.announcementBar}"`);
    if (p.addCategory) changes.push(`New Category -> ${p.addCategory}`);
    if (p.extraSectionTitle) changes.push(`New Section -> ${p.extraSectionTitle}`);

    if (!changes.length && !p.recommendedArticleTopic) {
      box.classList.add('hidden');
      return;
    }
    box.classList.remove('hidden');
    box.innerHTML = `
      <div><strong>Agent Proposed Website Updates (AdSense Readiness: ${p.adsenseScorePercent || 65}%):</strong></div>
      ${changes.length ? `<div class="muted" style="margin:4px 0">${escapeHtml(changes.join(' • '))}</div>` : ''}
      <div class="btn-row" style="margin-top:8px">
        ${changes.length ? `<button class="btn btn-primary btn-sm" onclick="applyAgentConfigPatch()">Apply Changes to Live Website</button>` : ''}
        ${p.recommendedArticleTopic ? `<button class="btn btn-outline btn-sm" onclick="publishAgentSuggestedArticle()">Auto-Write Boost Article: "${escapeHtml(p.recommendedArticleTopic.slice(0, 38))}"</button>` : ''}
      </div>
    `;
  }

  window.applyAgentConfigPatch = async () => {
    if (!pendingAgentPlan) return;
    const p = pendingAgentPlan;
    if (p.siteName) webConfig.siteName = p.siteName;
    if (p.tagline) webConfig.tagline = p.tagline;
    if (p.accentColor && /^#[0-9a-fA-F]{3,8}$/.test(p.accentColor.trim())) webConfig.accentColor = p.accentColor.trim();
    if (p.themeMode === 'light' || p.themeMode === 'dark') webConfig.themeMode = p.themeMode;
    if (p.announcementBar) webConfig.announcementBar = p.announcementBar;
    if (p.addCategory) {
      webConfig.categories = [...new Set([...(webConfig.categories || []), p.addCategory.trim()])];
    }
    if (p.extraSectionTitle && p.extraSectionBody) {
      webConfig.extraSections = [{ title: p.extraSectionTitle, body: p.extraSectionBody }, ...(webConfig.extraSections || [])].slice(0, 3);
    }
    await writeSiteFile('data/site-config.json', webConfig);
    syncSettingsForm();
    pendingAgentPlan = { ...p, siteName: '', tagline: '', accentColor: '', themeMode: '', announcementBar: '', addCategory: '', extraSectionTitle: '' };
    renderPendingAgentActions();
    const synced = await autoSyncLiveUpdates(['config']);
    showBanner(`Website updated live${synced ? ' & pushed to GitHub!' : '! Open /site/ to see the new design & features.'}`);
  };

  window.publishAgentSuggestedArticle = async () => {
    if (!pendingAgentPlan?.recommendedArticleTopic || busy) return;
    busy = true;
    try {
      await runSeoArticlePublisher(pendingAgentPlan.recommendedArticleTopic);
    } catch (e) { showBanner(e.message, true); } finally { busy = false; }
  };

  // =========================================================================
  // GITHUB PAGES 1-CLICK AUTO-PUBLISH
  // =========================================================================
  async function pushFileToGitHub(owner, repo, branch, token, repoPath, textContent) {
    const apiBase = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${repoPath}`;
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
    };
    let sha = undefined;
    const check = await proxiedFetch(`${apiBase}?ref=${encodeURIComponent(branch)}`, { method: 'GET', headers });
    if (check.ok && check.json?.sha) sha = check.json.sha;

    const b64 = btoa(unescape(encodeURIComponent(textContent)));
    const putRes = await proxiedFetch(apiBase, {
      method: 'PUT',
      headers,
      body: {
        message: `chore: publish site update (${repoPath}) via GigForge`,
        content: b64,
        branch,
        ...(sha ? { sha } : {}),
      },
    });
    if (!putRes.ok) {
      throw new Error(putRes.json?.message || `GitHub push failed for ${repoPath} (${putRes.status})`);
    }
  }

  function joinRepoPath(baseDir, relPath) {
    const cleanBase = String(baseDir || '').trim().replace(/^\/+|\/+$/g, '');
    return cleanBase ? `${cleanBase}/${relPath}` : relPath;
  }

  async function autoSyncLiveUpdates(parts = ['posts', 'sitemap', 'config']) {
    try {
      const gh = JSON.parse(localStorage.getItem(GH_STORAGE_KEY) || '{}');
      const autoEl = document.getElementById('gh-auto-sync');
      const autoEnabled = autoEl ? autoEl.checked : gh.autoSync !== false;
      if (!autoEnabled || !gh.owner || !gh.repo || !gh.token) return false;
      const branch = gh.branch || 'main';
      const baseDir = gh.baseDir !== undefined ? gh.baseDir : 'website';
      if (parts.includes('posts')) {
        showBanner('Syncing new article LIVE to GitHub Pages...');
        await pushFileToGitHub(gh.owner, gh.repo, branch, gh.token, joinRepoPath(baseDir, 'data/posts.json'), JSON.stringify(webPosts, null, 2));
      }
      if (parts.includes('sitemap')) {
        await pushFileToGitHub(gh.owner, gh.repo, branch, gh.token, joinRepoPath(baseDir, 'sitemap.xml'), buildSitemapXml(webPosts, webConfig.domainUrl));
      }
      if (parts.includes('config')) {
        await pushFileToGitHub(gh.owner, gh.repo, branch, gh.token, joinRepoPath(baseDir, 'data/site-config.json'), JSON.stringify(webConfig, null, 2));
      }
      return true;
    } catch {
      return false;
    }
  }

  // =========================================================================
  // BINDINGS
  // =========================================================================
  document.querySelectorAll('[data-websub]').forEach((btn) => btn.addEventListener('click', () => {
    document.querySelectorAll('[data-websub]').forEach((b) => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.websubpanel').forEach((p) => p.classList.toggle('active', p.id === `websub-${btn.dataset.websub}`));
    if (btn.dataset.websub === 'analytics') loadAllWebsiteData();
  }));

  document.querySelectorAll('.nav-tab[data-tab="website"]').forEach((btn) => btn.addEventListener('click', loadAllWebsiteData));

  document.getElementById('btn-scan-web-trends')?.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    try {
      showBanner('Scanning real Google Trends, Reddit & Dev.to...');
      const seed = document.getElementById('web-topic-input').value.trim();
      const found = await scanLiveSignals(seed);
      showBanner(`Scanned ${found.length} live topics across Google, Reddit & Dev.to!`);
    } catch (e) { showBanner(e.message, true); } finally { busy = false; }
  });

  document.getElementById('btn-auto-publish-article')?.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    try {
      await runSeoArticlePublisher('');
    } catch (e) { showBanner(e.message, true); } finally { busy = false; }
  });

  document.querySelectorAll('#web-agent-prompts .chip').forEach((c) => c.addEventListener('click', () => {
    document.getElementById('web-agent-input').value = c.dataset.prompt;
  }));

  document.getElementById('btn-ask-web-agent')?.addEventListener('click', async () => {
    const q = document.getElementById('web-agent-input').value.trim();
    if (!q || busy) return;
    busy = true;
    try {
      await loadAllWebsiteData();
      const context = {
        siteConfig,
        totalPosts: webPosts.length,
        recentTitles: webPosts.slice(0, 6).map((p) => p.title),
        analytics,
        pendingCommentsAndMessages: (webInbox.comments?.length || 0) + (webInbox.messages?.length || 0),
      };
      const res = await callAiJson(
        `User Request: "${q}"\n\nLive Website Telemetry & Config:\n${JSON.stringify(context)}\n\nIf the user asks to change look/theme/features/categories or fix low traffic, set hasConfigChanges=true and populate only the fields that should change (leave unchanged fields as empty strings). Suggest a high-RPM recommendedArticleTopic if helpful. Check Google AdSense readiness (15+ articles, About/Contact/Privacy/Terms, ads.txt, original content). Reply clearly in the user's language (English/Roman Urdu).`,
        'You are a Senior Website Growth Engineer, Technical SEO & Google AdSense Specialist.',
        WEB_SCHEMAS.growthAgent,
        'Website Agent analyzing & planning'
      );
      document.getElementById('web-agent-chat').textContent = res.diagnosisReply;
      pendingAgentPlan = res;
      renderPendingAgentActions();
      document.getElementById('web-agent-input').value = '';
      clearBanner();
    } catch (e) { showBanner(e.message, true); } finally { busy = false; }
  });

  document.getElementById('btn-refresh-web-data')?.addEventListener('click', loadAllWebsiteData);

  document.getElementById('btn-autoreply-inbox')?.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    try {
      await loadAllWebsiteData();
      let count = 0;
      const strictSys = [
        `You are the real human editorial writer behind "${webConfig.siteName || 'KhanScale Pulse'}" (${webConfig.contactEmail || 'aliirehman74@gmail.com'}).`,
        'Write warmly and naturally like a real human author—never robotic and NEVER call yourself an AI or bot.',
        'Match the visitor\'s language (English, Urdu, or Roman Urdu) in 2-4 concise sentences.',
        'STRICT RULE: Answer ONLY using facts from our published article/website context provided. If asked something outside our article, politely state what our guide covers and invite them to email or ask about our topics.',
      ].join('\n');

      for (const c of (webInbox.comments || [])) {
        if (c.aiReply) continue;
        const post = webPosts.find((p) => p.id === c.postId || p.title === c.postTitle);
        const articleScope = post
          ? `ARTICLE TITLE: ${post.title}\nSUMMARY: ${post.summary}\nCONTENT:\n${String(post.bodyMarkdown || '').slice(0, 3500)}`
          : `ARTICLE TITLE: ${c.postTitle}`;
        const r = await callAiJson(
          `${articleScope}\n\nReader ${c.author} commented: ${c.text}`,
          strictSys,
          WEB_SCHEMAS.replyDraft,
          'Replying to comment'
        );
        c.aiReply = r.replyText;
        count++;
      }
      for (const m of (webInbox.messages || [])) {
        if (m.aiReply) continue;
        const catalog = webPosts.slice(0, 10).map((p) => `- "${p.title}": ${p.summary}`).join('\n');
        const r = await callAiJson(
          `PUBLISHED ARTICLES:\n${catalog}\n\nContact message from ${m.name}: ${m.message}`,
          strictSys,
          WEB_SCHEMAS.replyDraft,
          'Replying to contact message'
        );
        m.aiReply = r.replyText;
        count++;
      }
      await writeSiteFile('data/inbox.json', webInbox);
      renderWebAnalyticsAdmin();
      showBanner(count ? `Human Editorial Agent replied to ${count} reader message(s)/comment(s)!` : 'No pending comments or messages right now.');
    } catch (e) { showBanner(e.message, true); } finally { busy = false; }
  });

  document.getElementById('btn-save-site-settings')?.addEventListener('click', async () => {
    webConfig.siteName = document.getElementById('cfg-site-name').value.trim() || 'KhanScale Pulse';
    webConfig.domainUrl = document.getElementById('cfg-domain-url').value.trim();
    webConfig.adsensePublisherId = document.getElementById('cfg-adsense-id').value.trim();
    webConfig.ga4MeasurementId = document.getElementById('cfg-ga4-id').value.trim();
    webConfig.gscVerification = document.getElementById('cfg-gsc-code').value.trim();
    webConfig.aiWorkerUrl = document.getElementById('cfg-worker-url').value.trim();
    await writeSiteFile('data/site-config.json', webConfig);
    await writeSiteFile('ads.txt', buildAdsTxt(webConfig.adsensePublisherId));
    await writeSiteFile('sitemap.xml', buildSitemapXml(webPosts, webConfig.domainUrl));
    showBanner('Website, AdSense, ads.txt & sitemap.xml saved!');
  });

  document.getElementById('btn-push-github-site')?.addEventListener('click', async () => {
    if (busy) return;
    const owner = document.getElementById('gh-owner').value.trim();
    const repo = document.getElementById('gh-repo').value.trim();
    const branch = document.getElementById('gh-branch').value.trim() || 'main';
    const baseDir = document.getElementById('gh-base-dir')?.value ?? 'website';
    const token = document.getElementById('gh-token').value.trim();
    const autoSync = document.getElementById('gh-auto-sync')?.checked !== false;
    if (!owner || !repo || !token) return showBanner('Enter GitHub Username, Repo Name, and Token.', true);
    localStorage.setItem(GH_STORAGE_KEY, JSON.stringify({ owner, repo, branch, baseDir, token, autoSync }));
    busy = true;
    try {
      await loadAllWebsiteData();
      const staticFiles = ['index.html', 'styles.css', 'site.js', 'robots.txt', 'ads.txt', 'sitemap.xml'];
      for (const path of staticFiles) {
        showBanner(`Pushing ${path} to GitHub (${owner}/${repo})...`);
        const res = await fetch(`/site/${path}`);
        if (res.ok) {
          const text = await res.text();
          await pushFileToGitHub(owner, repo, branch, token, joinRepoPath(baseDir, path), text);
        }
      }
      await pushFileToGitHub(owner, repo, branch, token, joinRepoPath(baseDir, 'data/site-config.json'), JSON.stringify(webConfig, null, 2));
      await pushFileToGitHub(owner, repo, branch, token, joinRepoPath(baseDir, 'data/posts.json'), JSON.stringify(webPosts, null, 2));
      await pushFileToGitHub(owner, repo, branch, token, joinRepoPath(baseDir, 'data/analytics.json'), JSON.stringify(webAnalytics, null, 2));
      await pushFileToGitHub(owner, repo, branch, token, joinRepoPath(baseDir, 'data/inbox.json'), JSON.stringify(webInbox, null, 2));
      showBanner(`Published live to GitHub (${owner}/${repo}/${baseDir || ''})!`);
    } catch (e) { showBanner(e.message, true); } finally { busy = false; }
  });

  loadAllWebsiteData();
})();
