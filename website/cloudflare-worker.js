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

async function loadStaticJson(env, origin, assetPath, fallback) {
  if (!env.ASSETS) return fallback;
  try {
    const res = await env.ASSETS.fetch(new Request(new URL(assetPath, origin).toString()));
    if (res.ok) return await res.json();
  } catch { /* ignore */ }
  return fallback;
}

async function generateStrictHumanReply(env, origin, { kind, postSlug, postTitle, authorName, userText }) {
  const posts = await loadStaticJson(env, origin, '/data/posts.json', []);
  const siteCfg = await loadStaticJson(env, origin, '/data/site-config.json', {});
  const siteName = siteCfg.siteName || 'KhanScale Pulse';
  const contactEmail = siteCfg.contactEmail || 'aliirehman74@gmail.com';

  let contentScope = '';
  if (kind === 'comment') {
    const post = posts.find((p) => p.slug === postSlug || p.title === postTitle);
    if (post) {
      const faqText = (post.faqs || []).map((f) => `Q: ${f.q}\nA: ${f.a}`).join('\n');
      contentScope = `CURRENT ARTICLE TITLE: ${post.title}\nCATEGORY: ${post.category}\nSUMMARY: ${post.summary}\nKEYWORDS: ${(post.keywords || []).join(', ')}\nARTICLE BODY:\n${String(post.bodyMarkdown || '').slice(0, 4500)}\n${faqText ? `\nARTICLE FAQS:\n${faqText}` : ''}`;
    } else {
      contentScope = `ARTICLE TITLE: ${postTitle || 'Published Guide'}`;
    }
  } else {
    const catalog = posts.slice(0, 10).map((p) => `- "${p.title}" (${p.category}): ${p.summary}`).join('\n');
    contentScope = `WEBSITE: ${siteName}\nTAGLINE: ${siteCfg.tagline || ''}\nCONTACT EMAIL: ${contactEmail}\nPUBLISHED ARTICLES ON THIS WEBSITE:\n${catalog}`;
  }

  const systemPrompt = [
    `You are the real human editorial writer and founder behind "${siteName}" (editorial email: ${contactEmail}).`,
    'STYLE RULES:',
    '- Write warmly, naturally, and conversationally like a real human author replying directly to a reader. Never sound robotic, corporate, or templated, and NEVER say you are an AI, assistant, or bot.',
    '- Match the reader\'s exact language (English, Urdu, or Roman Urdu). Keep replies concise (2 to 4 natural sentences).',
    'STRICT CONTENT GROUNDING RULES:',
    '- Answer ONLY based on the facts, steps, and topics covered in the published article/website context provided below.',
    '- Do NOT invent outside claims, statistics, prices, services, or off-topic advice not present in our published content.',
    '- If the reader asks about something NOT covered in the article/website, politely acknowledge them like a real human author, state briefly what this guide focuses on, and invite them to reply or email ' + contactEmail + ' if they\'d like a dedicated follow-up guide.',
  ].join('\n');

  const userPrompt = `${contentScope}\n\nREADER NAME: ${authorName || 'Reader'}\nREADER ${kind === 'comment' ? 'COMMENT' : 'MESSAGE'}:\n${userText}`;

  const groqKey = (env.GROQ_API_KEY || '').trim();
  if (groqKey) {
    let models = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3-32b', 'llama-3.3-70b-versatile', 'llama-3.1-8b-instant'];
    try {
      const mRes = await fetch('https://api.groq.com/openai/v1/models', { headers: { Authorization: `Bearer ${groqKey}` } });
      if (mRes.ok) {
        const mJson = await mRes.json();
        const live = (mJson.data || []).map((m) => m.id).filter((id) => id && !/whisper|guard|tts|safeguard|prompt-guard|orpheus/i.test(id));
        if (live.length) models = [...new Set([...models.filter((m) => live.includes(m)), ...live])];
      }
    } catch { /* fallback */ }

    for (const model of models.slice(0, 5)) {
      try {
        const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${groqKey}` },
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
            max_tokens: 240,
            temperature: 0.55,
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
      const mRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(geminiKey)}`);
      if (mRes.ok) {
        const mJson = await mRes.json();
        const live = (mJson.models || [])
          .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent') && !/embed|imagen|veo|tts|audio/i.test(m.name || ''))
          .map((m) => String(m.name).replace(/^models\//, ''));
        if (live.length) candidates = [...new Set([...live.filter((n) => /flash|hydrogen|gemini/i.test(n)), ...candidates])];
      }
    } catch { /* fallback */ }

    for (const model of candidates.slice(0, 5)) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: { temperature: 0.55, maxOutputTokens: 240 },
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

  return '';
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return jsonRes({ ok: true });

    if (url.pathname === '/api/public/status' && request.method === 'GET') {
      return jsonRes({
        hasKv: Boolean(env.SITE_KV),
        hasAiKey: Boolean((env.GROQ_API_KEY || '').trim() || (env.GEMINI_API_KEY || '').trim()),
      });
    }

    if (url.pathname === '/api/public/comments' && request.method === 'GET') {
      const inbox = await kvGetJson(env, 'inbox', { comments: [], messages: [], subscribers: [] });
      const postId = url.searchParams.get('postId');
      const comments = postId
        ? (inbox.comments || []).filter((c) => c.postId === postId || c.postSlug === postId)
        : (inbox.comments || []);
      return jsonRes({ comments });
    }

    if (url.pathname === '/api/public/comment' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const author = String(body.author || '').trim().slice(0, 80);
      const text = String(body.text || '').trim().slice(0, 1500);
      if (!author || !text) return jsonRes({ error: 'Name and comment are required.' }, 400);

      const aiReply = await generateStrictHumanReply(env, url.origin, {
        kind: 'comment',
        postSlug: body.postSlug,
        postTitle: body.postTitle,
        authorName: author,
        userText: text,
      });

      const inbox = await kvGetJson(env, 'inbox', { comments: [], messages: [], subscribers: [] });
      const item = {
        id: 'cm_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        postId: body.postId || '',
        postSlug: body.postSlug || '',
        postTitle: body.postTitle || '',
        author,
        text,
        aiReply: aiReply || '',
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
      if (!name || !email || !message) return jsonRes({ error: 'All fields are required.' }, 400);

      const aiReply = await generateStrictHumanReply(env, url.origin, {
        kind: 'contact',
        authorName: name,
        userText: message,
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

    if (url.pathname === '/api/creator/data' && request.method === 'GET') {
      if (env.CREATOR_PIN && request.headers.get('X-Creator-Pin') !== env.CREATOR_PIN) {
        return jsonRes({ error: 'Unauthorized' }, 401);
      }
      const analytics = await kvGetJson(env, 'analytics', { totalViews: 0, uniqueVisitors: 0, countries: {}, cities: {}, sources: {}, pageViews: {}, recentVisits: [] });
      const inbox = await kvGetJson(env, 'inbox', { comments: [], messages: [], subscribers: [] });
      return jsonRes({
        analytics,
        inbox,
        hasKv: Boolean(env.SITE_KV),
        hasAiKey: Boolean((env.GROQ_API_KEY || '').trim() || (env.GEMINI_API_KEY || '').trim()),
      });
    }

    if (url.pathname === '/api/creator/inbox-update' && request.method === 'POST') {
      if (env.CREATOR_PIN && request.headers.get('X-Creator-Pin') !== env.CREATOR_PIN) {
        return jsonRes({ error: 'Unauthorized' }, 401);
      }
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
      return jsonRes({ ok: true, inbox, persisted });
    }

    if (url.pathname === '/analytics' && request.method === 'GET') {
      const analytics = await kvGetJson(env, 'analytics', { totalViews: 0, uniqueVisitors: 0, countries: {}, cities: {}, sources: {}, pageViews: {}, recentVisits: [] });
      return jsonRes(analytics);
    }

    if (url.pathname === '/reply' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const reply = await generateStrictHumanReply(env, url.origin, {
        kind: body.kind || 'comment',
        postSlug: body.postSlug,
        postTitle: body.postTitle,
        authorName: body.authorName,
        userText: body.prompt || body.text || '',
      });
      return jsonRes({ reply });
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return jsonRes({ status: 'KhanScale Pulse Worker Active' });
  },
};
