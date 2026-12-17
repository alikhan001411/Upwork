// Optional 100% Free Cloudflare Worker for 24/7 Live Visitor Geo Analytics & AI Auto-Replies
// Deploy free at https://dash.cloudflare.com -> Workers & Pages -> Create Worker
// Bind a KV namespace named `SITE_KV` and optionally set `GROQ_API_KEY` or `GEMINI_API_KEY` in Worker Secrets.

export default {
  async fetch(request, env) {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });

    const url = new URL(request.url);
    if (url.pathname === '/visit' && request.method === 'POST') {
      const cf = request.cf || {};
      const body = await request.json().catch(() => ({}));
      const raw = (await env.SITE_KV?.get('analytics')) || '{"totalViews":0,"countries":{},"cities":{},"sources":{},"pageViews":{},"recentVisits":[]}';
      const data = JSON.parse(raw);
      const country = cf.country || body.country || 'Unknown';
      const city = cf.city || body.city || 'Unknown';
      data.totalViews = (data.totalViews || 0) + 1;
      data.countries[country] = (data.countries[country] || 0) + 1;
      data.cities[city] = (data.cities[city] || 0) + 1;
      const slug = body.page || '/';
      data.pageViews[slug] = (data.pageViews[slug] || 0) + 1;
      data.recentVisits = [{ page: slug, country, city, source: body.source || 'Direct', ts: new Date().toISOString() }, ...(data.recentVisits || [])].slice(0, 40);
      await env.SITE_KV?.put('analytics', JSON.stringify(data));
      return new Response(JSON.stringify({ ok: true, country, city }), { headers: { ...cors, 'Content-Type': 'application/json' } });
    }

    if (url.pathname === '/analytics' && request.method === 'GET') {
      const raw = (await env.SITE_KV?.get('analytics')) || '{"totalViews":0,"countries":{},"cities":{},"sources":{},"pageViews":{},"recentVisits":[]}';
      return new Response(raw, { headers: { ...cors, 'Content-Type': 'application/json' } });
    }

    if (url.pathname === '/reply' && request.method === 'POST') {
      const { prompt, context } = await request.json().catch(() => ({}));
      if (!env.GROQ_API_KEY) {
        return new Response(JSON.stringify({ reply: null, note: 'Set GROQ_API_KEY secret in Cloudflare Worker for 24/7 cloud replies.' }), {
          headers: { ...cors, 'Content-Type': 'application/json' },
        });
      }
      const aiRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.GROQ_API_KEY}` },
        body: JSON.stringify({
          model: 'llama-3.3-70b-versatile',
          messages: [
            { role: 'system', content: 'You are a helpful, friendly human site editor replying concisely to a blog comment or contact message.' },
            { role: 'user', content: `Context: ${context || ''}\nVisitor wrote: ${prompt || ''}` },
          ],
          max_tokens: 220,
        }),
      });
      const json = await aiRes.json();
      const reply = json?.choices?.[0]?.message?.content || '';
      return new Response(JSON.stringify({ reply }), { headers: { ...cors, 'Content-Type': 'application/json' } });
    }

    return new Response(JSON.stringify({ status: 'GigForge Site Worker Ready' }), { headers: { ...cors, 'Content-Type': 'application/json' } });
  },
};
