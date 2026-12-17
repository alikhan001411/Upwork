const STORAGE_KEY = 'gigforge_desktop_state_v1';
const LEGACY_GEMINI_KEY_STORAGE = 'gigforge_gemini_api_key';
const PROVIDERS_STORAGE_KEY = 'gigforge_ai_providers_v2';

const DEFAULT_PROVIDERS = [
  {
    id: 'gemini',
    name: 'Google Gemini',
    badge: 'Free Tier • Multimodal',
    kind: 'gemini',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta',
    keyUrl: 'https://aistudio.google.com/apikey',
    enabled: true,
    apiKey: '',
    models: [
      'gemini-3.5-flash-lite',
      'gemini-3.6-flash',
      'gemini-3.8-flash',
      'gemini-4-hydrogen',
    ],
  },
  {
    id: 'groq',
    name: 'GroqCloud',
    badge: 'Free • Ultra-Fast LPU',
    kind: 'openai',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    modelsUrl: 'https://api.groq.com/openai/v1/models',
    keyUrl: 'https://console.groq.com/keys',
    enabled: true,
    apiKey: '',
    models: [
      'openai/gpt-oss-120b',
      'openai/gpt-oss-20b',
      'qwen/qwen3.8-27b',
      'llama-3.3-70b-versatile',
      'llama-3.1-8b-instant',
    ],
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    badge: 'Free :free Models',
    kind: 'openai',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    keyUrl: 'https://openrouter.ai/keys',
    enabled: true,
    apiKey: '',
    models: [
      'openrouter/free',
      'google/gemma-4-31b-it:free',
      'nvidia/nemotron-3.5-lightning:free',
      'z-ai/glm-5.3:free',
      'nvidia/nemotron-3-ultra-550b-a55b:free',
    ],
  },
  {
    id: 'cerebras',
    name: 'Cerebras Inference',
    badge: 'Free • Fastest Chips',
    kind: 'openai',
    endpoint: 'https://api.cerebras.ai/v1/chat/completions',
    keyUrl: 'https://cloud.cerebras.ai/',
    enabled: true,
    apiKey: '',
    models: [
      'gpt-oss-120b',
      'qwen-3.8-27b',
      'inkling-2-small',
    ],
  },
  {
    id: 'sambanova',
    name: 'SambaNova Cloud',
    badge: 'Free • High Speed',
    kind: 'openai',
    endpoint: 'https://api.sambanovacloud.com/api/v1/chat/completions',
    keyUrl: 'https://cloud.sambanova.ai/apis',
    enabled: true,
    apiKey: '',
    models: [
      'gpt-oss-120b',
      'gemma-4-31B-it',
      'GLM-5.3',
      'MiniMax-M3.1-Flash',
    ],
  },
  {
    id: 'nvidia',
    name: 'NVIDIA NIM',
    badge: 'Free Credits • Fast',
    kind: 'openai',
    endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions',
    keyUrl: 'https://build.nvidia.com/',
    enabled: true,
    apiKey: '',
    models: [
      'nvidia/nemotron-3.5-lightning-30b-a3b',
      'nvidia/nemotron-3-ultra-550b-a55b',
      'nvidia/nemotron-3.5-super-vl-120b-a12b',
    ],
  },
  {
    id: 'cohere',
    name: 'Cohere',
    badge: 'Free Trial Tier',
    kind: 'openai',
    endpoint: 'https://api.cohere.ai/compatibility/v1/chat/completions',
    keyUrl: 'https://dashboard.cohere.com/api-keys',
    enabled: true,
    apiKey: '',
    models: [
      'command-a-03-2025',
      'command-r-plus-08-2024',
      'command-r-08-2024',
    ],
  },
];

const defaultState = {
  platform: 'FIVERR',
  trends: [],
  analyses: [],
  profile: null,
  proposals: [],
  gigs: [],
  logos: [],
  products: [],
  schedules: [],
  threads: [],
  selectedThreadId: null,
};

let state = loadState();
let providers = loadProviders();
let lastActiveEngine = '';
let busy = false;

function cloneDefaults() {
  return DEFAULT_PROVIDERS.map((p) => ({ ...p, models: [...p.models] }));
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...defaultState, ...JSON.parse(raw) } : { ...defaultState };
  } catch {
    return { ...defaultState };
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function loadProviders() {
  const legacyGeminiKey = (localStorage.getItem(LEGACY_GEMINI_KEY_STORAGE) || '').trim();
  let list = cloneDefaults();
  try {
    const raw = localStorage.getItem(PROVIDERS_STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      if (Array.isArray(saved) && saved.length) {
        const byId = new Map(cloneDefaults().map((d) => [d.id, d]));
        const merged = [];
        for (const item of saved) {
          const def = byId.get(item.id);
          if (!def) continue;
          byId.delete(item.id);
          merged.push({
            ...def,
            enabled: item.enabled !== false,
            apiKey: String(item.apiKey || '').trim(),
            models: Array.isArray(item.models) && item.models.length
              ? item.models.map((m) => String(m).trim()).filter(Boolean)
              : [...def.models],
          });
        }
        for (const rem of byId.values()) merged.push(rem);
        list = merged;
      }
    }
  } catch {
    list = cloneDefaults();
  }
  const geminiEntry = list.find((p) => p.id === 'gemini');
  if (geminiEntry && !geminiEntry.apiKey && legacyGeminiKey) {
    geminiEntry.apiKey = legacyGeminiKey;
    geminiEntry.enabled = true;
  }
  return list;
}

function saveProviders() {
  const payload = providers.map((p) => ({
    id: p.id,
    enabled: Boolean(p.enabled),
    apiKey: (p.apiKey || '').trim(),
    models: p.models,
  }));
  localStorage.setItem(PROVIDERS_STORAGE_KEY, JSON.stringify(payload));
  const gem = providers.find((p) => p.id === 'gemini');
  if (gem) localStorage.setItem(LEGACY_GEMINI_KEY_STORAGE, (gem.apiKey || '').trim());
}

function uid() {
  return 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function safeHex(val, fallback) {
  const clean = String(val || '').trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(clean) ? clean : fallback;
}

function safePathD(d) {
  const clean = String(d || '').trim();
  if (!clean) return '';
  return /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s\-+]+$/.test(clean) ? clean : '';
}

function showBanner(msg, isError = false) {
  const el = document.getElementById('status-banner');
  el.textContent = msg;
  el.classList.remove('hidden', 'error');
  if (isError) el.classList.add('error');
}

function clearBanner() {
  document.getElementById('status-banner').classList.add('hidden');
}

function getReadyProviders() {
  return providers.filter((p) => p.enabled && (p.apiKey || '').trim().length > 0);
}

function updateKeyIndicator() {
  const ready = getReadyProviders();
  const dot = document.getElementById('key-dot');
  const label = document.getElementById('key-btn-label');
  const engineLabel = document.getElementById('active-engine-label');
  const hasAny = ready.length > 0;
  dot.classList.toggle('on', hasAny);
  dot.classList.toggle('off', !hasAny);
  label.textContent = `AI Engines (${ready.length}/${providers.length})`;
  if (lastActiveEngine) {
    engineLabel.textContent = `${state.platform} • ${lastActiveEngine}`;
  } else if (hasAny) {
    engineLabel.textContent = `${state.platform} • Ready (${ready[0].name})`;
  } else {
    engineLabel.textContent = 'Add 1 or more free API keys (top right)';
  }
}

function updatePlatformUi() {
  const isFiverr = state.platform === 'FIVERR';
  document.getElementById('plat-fiverr').classList.toggle('active', isFiverr);
  document.getElementById('plat-upwork').classList.toggle('active', !isFiverr);
  document.getElementById('hero-heading').textContent = isFiverr
    ? 'Fiverr Auto-Trend & Launch Command'
    : 'Upwork Growth & Launch Command';
  document.getElementById('hero-sub').textContent = isFiverr
    ? 'No topic needed! AI hunts what is selling fast on Fiverr today, builds your Gig + Logo + 1280x769 Cover + Digital Product, and notifies you at the best 24h publish time.'
    : 'Analyze Upwork demand, build gigs, 1280x769 covers, client logos & digital products with 24h publish alerts.';
  document.getElementById('profile-notice').textContent = isFiverr
    ? 'Updating an existing Fiverr account safely: GigForge crafts your Fiverr Tagline, SEO Bio, 15 Skills, and step-by-step update guide so you boost rank without risking your old account.'
    : 'Upwork protects accounts from external auto-edits. GigForge builds your SEO-optimized setup so you can copy & paste straight into Upwork in 1 click.';
  const profBtn = document.getElementById('btn-open-platform-profile');
  profBtn.textContent = isFiverr ? 'Open Fiverr Profile' : 'Open Upwork Profile';
  profBtn.href = state.profile?.profileUrl || (isFiverr ? 'https://www.fiverr.com/users/seller_dashboard' : 'https://www.upwork.com/nx/find-work/');
  const browseBtn = document.getElementById('btn-browse-jobs');
  browseBtn.textContent = isFiverr ? 'Open Fiverr Dashboard' : 'Browse Upwork Jobs';
  browseBtn.href = isFiverr ? 'https://www.fiverr.com/users/seller_dashboard' : 'https://www.upwork.com/nx/find-work/';
  updateKeyIndicator();
}

// =========================================================================
// MULTI-PROVIDER AI CLIENT + FAILOVER (7 FREE/FAST APIS)
// =========================================================================
async function proxiedFetch(url, { method = 'POST', headers = {}, body = undefined } = {}) {
  const useLocalProxy = window.location.protocol === 'http:' || window.location.protocol === 'https:';
  if (!useLocalProxy) {
    const directRes = await fetch(url, {
      method,
      headers,
      body: body != null ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
    });
    const text = await directRes.text();
    let json = null;
    try { json = JSON.parse(text); } catch { json = null; }
    return { ok: directRes.ok, status: directRes.status, text, json };
  }
  const proxyRes = await fetch('/api/proxy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, method, headers, body }),
  });
  const text = await proxyRes.text();
  let json = null;
  try { json = JSON.parse(text); } catch { json = null; }
  return { ok: proxyRes.ok, status: proxyRes.status, text, json };
}

function describeSchema(schema) {
  if (!schema || !schema.properties) return '{}';
  const obj = {};
  for (const [key, def] of Object.entries(schema.properties)) {
    if (def.type === 'INTEGER') obj[key] = 0;
    else if (def.type === 'BOOLEAN') obj[key] = false;
    else if (def.type === 'ARRAY') {
      obj[key] = def.items?.type === 'OBJECT' ? [describeSchemaObj(def.items)] : ['string'];
    } else if (def.type === 'OBJECT') {
      obj[key] = describeSchemaObj(def);
    } else {
      obj[key] = 'string';
    }
  }
  return JSON.stringify(obj);
}

function describeSchemaObj(schema) {
  if (!schema || !schema.properties) return {};
  const obj = {};
  for (const [key, def] of Object.entries(schema.properties)) {
    if (def.type === 'INTEGER') obj[key] = 0;
    else if (def.type === 'BOOLEAN') obj[key] = false;
    else if (def.type === 'ARRAY') obj[key] = ['string'];
    else obj[key] = 'string';
  }
  return obj;
}

function extractAndParseJson(rawText) {
  let cleaned = String(rawText || '').trim();
  if (!cleaned) throw new Error('Empty model output.');
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) cleaned = fenceMatch[1].trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('Model did not return valid JSON.');
  }
}

async function callGeminiModel(provider, model, promptText, systemInstruction, responseSchema) {
  const url = `${provider.endpoint}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(provider.apiKey)}`;
  const res = await proxiedFetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: {
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: 'user', parts: [{ text: promptText }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema,
      },
    },
  });
  if (!res.ok) throw new Error(res.json?.error?.message || `HTTP ${res.status}`);
  const rawText = res.json?.candidates?.[0]?.content?.parts?.[0]?.text;
  return extractAndParseJson(rawText);
}

async function discoverGeminiModels(provider) {
  try {
    const url = `${provider.endpoint}/models?key=${encodeURIComponent(provider.apiKey)}`;
    const res = await proxiedFetch(url, { method: 'GET', headers: {} });
    if (!res.ok || !Array.isArray(res.json?.models)) return [];
    return res.json.models
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter((name) => name && !name.includes('2.5') && !name.includes('embedding') && !name.includes('tts') && !name.includes('image') && !name.includes('robotics'))
      .sort((a, b) => {
        const score = (x) => (x.includes('flash') ? 2 : 0) + (x.includes('4') ? 3 : x.includes('3') ? 2 : 0);
        return score(b) - score(a);
      })
      .slice(0, 4);
  } catch {
    return [];
  }
}

async function discoverGroqModels(provider) {
  if (!provider.modelsUrl) return [];
  try {
    const res = await proxiedFetch(provider.modelsUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${provider.apiKey}` },
    });
    if (!res.ok || !Array.isArray(res.json?.data)) return [];
    return res.json.data
      .map((m) => m.id)
      .filter((id) => id && !id.includes('whisper') && !id.includes('guard') && !id.includes('tts') && !id.includes('playai'))
      .slice(0, 4);
  } catch {
    return [];
  }
}

async function callOpenAiModel(provider, model, promptText, systemInstruction, responseSchema) {
  const schemaExample = describeSchema(responseSchema);
  const fullSystem = `${systemInstruction}\n\nIMPORTANT: Respond ONLY with a single valid JSON object matching this exact structure and types (no markdown, no explanation):\n${schemaExample}`;
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${provider.apiKey}`,
  };
  if (provider.id === 'openrouter') {
    headers['HTTP-Referer'] = window.location.origin || 'http://127.0.0.1:4321';
    headers['X-Title'] = 'GigForge';
  }
  const basePayload = {
    model,
    messages: [
      { role: 'system', content: fullSystem },
      { role: 'user', content: promptText },
    ],
    temperature: 0.7,
    max_tokens: 4096,
  };
  let res = await proxiedFetch(provider.endpoint, {
    method: 'POST',
    headers,
    body: { ...basePayload, response_format: { type: 'json_object' } },
  });
  if (!res.ok && res.status === 400) {
    const errText = JSON.stringify(res.json || res.text || '').toLowerCase();
    if (errText.includes('response_format') || errText.includes('json_object') || errText.includes('unsupported')) {
      res = await proxiedFetch(provider.endpoint, { method: 'POST', headers, body: basePayload });
    }
  }
  if (!res.ok) {
    const msg = res.json?.error?.message || res.json?.message || res.text?.slice(0, 220) || `HTTP ${res.status}`;
    throw new Error(msg);
  }
  const rawText = res.json?.choices?.[0]?.message?.content;
  return extractAndParseJson(rawText);
}

async function callAiJson(promptText, systemInstruction, responseSchema, statusPrefix = '') {
  const ready = getReadyProviders();
  if (!ready.length) {
    openProvidersModal();
    throw new Error('Add at least 1 API key (Gemini, Groq, OpenRouter, etc.) via AI Engines top-right.');
  }
  const errors = [];
  for (const provider of ready) {
    const tried = new Set();
    for (const model of provider.models) {
      tried.add(model);
      try {
        showBanner(`${statusPrefix ? statusPrefix + ' • ' : ''}Using ${provider.name} (${model})...`);
        const result = provider.kind === 'gemini'
          ? await callGeminiModel(provider, model, promptText, systemInstruction, responseSchema)
          : await callOpenAiModel(provider, model, promptText, systemInstruction, responseSchema);
        lastActiveEngine = `${provider.name} • ${model}`;
        updateKeyIndicator();
        return result;
      } catch (err) {
        errors.push(`${provider.name} [${model}]: ${err.message}`);
      }
    }
    let discovered = [];
    if (provider.id === 'gemini') discovered = await discoverGeminiModels(provider);
    else if (provider.id === 'groq') discovered = await discoverGroqModels(provider);
    for (const model of discovered) {
      if (tried.has(model)) continue;
      try {
        showBanner(`${statusPrefix ? statusPrefix + ' • ' : ''}Auto-switching to ${provider.name} (${model})...`);
        const result = provider.kind === 'gemini'
          ? await callGeminiModel(provider, model, promptText, systemInstruction, responseSchema)
          : await callOpenAiModel(provider, model, promptText, systemInstruction, responseSchema);
        lastActiveEngine = `${provider.name} • ${model}`;
        updateKeyIndicator();
        return result;
      } catch (err) {
        errors.push(`${provider.name} [${model}]: ${err.message}`);
      }
    }
  }
  const summary = errors.slice(0, 3).join(' | ');
  throw new Error(`All configured AI engines failed. ${summary}${errors.length > 3 ? ` (+${errors.length - 3} more)` : ''}`);
}

// =========================================================================
// SCHEMAS
// =========================================================================
const SCHEMAS = {
  trendHunt: {
    type: 'OBJECT',
    properties: {
      trends: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            niche: { type: 'STRING' },
            category: { type: 'STRING' },
            demandScore: { type: 'INTEGER' },
            competitionLevel: { type: 'STRING' },
            avgGigPrice: { type: 'STRING' },
            whyHotNow: { type: 'STRING' },
            idealBuyerType: { type: 'STRING' },
            bestPublishOffsetMinutes: { type: 'INTEGER' },
            peakWindowReason: { type: 'STRING' },
            sampleLogoBrand: { type: 'STRING' },
            sampleLogoBrief: { type: 'STRING' },
          },
        },
      },
    },
    required: ['trends'],
  },
  market: {
    type: 'OBJECT',
    properties: {
      niche: { type: 'STRING' },
      targetAudience: { type: 'STRING' },
      demandScore: { type: 'INTEGER' },
      competitionLevel: { type: 'STRING' },
      avgHourlyRate: { type: 'STRING' },
      avgProjectBudget: { type: 'STRING' },
      summary: { type: 'STRING' },
      bestPublishOffsetMinutes: { type: 'INTEGER' },
      peakWindowReason: { type: 'STRING' },
      painPoints: { type: 'ARRAY', items: { type: 'STRING' } },
      marketingHooks: { type: 'ARRAY', items: { type: 'STRING' } },
      recommendedKeywords: { type: 'ARRAY', items: { type: 'STRING' } },
    },
    required: ['niche', 'demandScore', 'competitionLevel', 'summary'],
  },
  profile: {
    type: 'OBJECT',
    properties: {
      tagline: { type: 'STRING' },
      optimizedTitle: { type: 'STRING' },
      optimizedOverview: { type: 'STRING' },
      recommendedHourlyRate: { type: 'STRING' },
      specializedProfiles: { type: 'ARRAY', items: { type: 'STRING' } },
      topSkills: { type: 'ARRAY', items: { type: 'STRING' } },
      setupChecklist: { type: 'ARRAY', items: { type: 'STRING' } },
    },
    required: ['optimizedTitle', 'optimizedOverview'],
  },
  proposal: {
    type: 'OBJECT',
    properties: {
      roiScore: { type: 'INTEGER' },
      recommendedBid: { type: 'STRING' },
      coverLetter: { type: 'STRING' },
      milestonePlan: { type: 'ARRAY', items: { type: 'STRING' } },
      buyerInsights: { type: 'ARRAY', items: { type: 'STRING' } },
    },
    required: ['roiScore', 'coverLetter'],
  },
  gig: {
    type: 'OBJECT',
    properties: {
      title: { type: 'STRING' },
      category: { type: 'STRING' },
      subcategory: { type: 'STRING' },
      hookLine: { type: 'STRING' },
      description: { type: 'STRING' },
      deliverables: { type: 'ARRAY', items: { type: 'STRING' } },
      seoTags: { type: 'ARRAY', items: { type: 'STRING' } },
      buyerRequirements: { type: 'ARRAY', items: { type: 'STRING' } },
      faqs: { type: 'ARRAY', items: { type: 'STRING' } },
      starterPriceUsd: { type: 'INTEGER' },
      standardPriceUsd: { type: 'INTEGER' },
      premiumPriceUsd: { type: 'INTEGER' },
      deliveryDays: { type: 'INTEGER' },
      conversionScore: { type: 'INTEGER' },
    },
    required: ['title', 'hookLine', 'description', 'starterPriceUsd', 'standardPriceUsd', 'premiumPriceUsd'],
  },
  logo: {
    type: 'OBJECT',
    properties: {
      brandName: { type: 'STRING' },
      tagline: { type: 'STRING' },
      layoutStyle: { type: 'STRING' },
      primaryColor: { type: 'STRING' },
      secondaryColor: { type: 'STRING' },
      accentColor: { type: 'STRING' },
      fontFamily: { type: 'STRING' },
      iconShapePaths: { type: 'ARRAY', items: { type: 'STRING' } },
      brandRationale: { type: 'STRING' },
      suggestedPriceUsd: { type: 'INTEGER' },
    },
    required: ['brandName', 'primaryColor', 'secondaryColor', 'iconShapePaths'],
  },
  product: {
    type: 'OBJECT',
    properties: {
      title: { type: 'STRING' },
      productType: { type: 'STRING' },
      summary: { type: 'STRING' },
      fullContent: { type: 'STRING' },
      highlights: { type: 'ARRAY', items: { type: 'STRING' } },
      suggestedPriceUsd: { type: 'INTEGER' },
    },
    required: ['title', 'fullContent', 'suggestedPriceUsd'],
  },
  concierge: {
    type: 'OBJECT',
    properties: {
      replyText: { type: 'STRING' },
      requirementSummary: { type: 'STRING' },
      stage: { type: 'STRING' },
      shouldAutoBuildProduct: { type: 'BOOLEAN' },
      productTitle: { type: 'STRING' },
      productType: { type: 'STRING' },
      productSummary: { type: 'STRING' },
      productFullContent: { type: 'STRING' },
      productPriceUsd: { type: 'INTEGER' },
      shouldAutoBuildLogo: { type: 'BOOLEAN' },
      logoBrandName: { type: 'STRING' },
      logoBrief: { type: 'STRING' },
      paymentOfferText: { type: 'STRING' },
    },
    required: ['replyText', 'requirementSummary', 'stage', 'shouldAutoBuildProduct'],
  },
};

// =========================================================================
// CRISP VECTOR LOGO SVG + 2048px PNG + 1280x769 FIVERR GIG COVER ENGINE
// =========================================================================
function buildLogoSvg(logo, theme = 'dark') {
  const brand = escapeHtml(logo.brandName || 'Brand');
  const tag = escapeHtml(logo.tagline || '');
  const pCol = safeHex(logo.primaryColor, '#10e58c');
  const sCol = safeHex(logo.secondaryColor, '#059669');
  const aCol = safeHex(logo.accentColor, '#f59e0b');
  const textCol = theme === 'light' ? '#0f172a' : '#f8fafc';
  const subCol = theme === 'light' ? '#475569' : '#94a3b8';
  const gradId = 'g_' + (logo.id || 'x').replace(/[^a-zA-Z0-9]/g, '');

  const rawPaths = Array.isArray(logo.iconShapePaths) ? logo.iconShapePaths : [];
  const validPaths = rawPaths.map(safePathD).filter(Boolean).slice(0, 6);
  const pathsMarkup = validPaths.length
    ? validPaths.map((d, idx) => `<path d="${d}" fill="${idx === 0 ? `url(#${gradId})` : idx === 1 ? aCol : '#ffffff'}" fill-opacity="${idx === 2 ? '0.88' : '1'}" />`).join('')
    : `<rect x="14" y="14" width="72" height="72" rx="20" fill="url(#${gradId})" />
       <path d="M35 64 L50 30 L65 64 L56 64 L50 48 L44 64 Z" fill="#ffffff" />
       <circle cx="50" cy="24" r="5" fill="${aCol}" />`;

  const style = (logo.layoutStyle || 'minimal').toLowerCase();
  if (style === 'emblem' || style === 'monogram') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 220" width="360" height="220">
      <defs>
        <linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${pCol}" />
          <stop offset="100%" stop-color="${sCol}" />
        </linearGradient>
      </defs>
      <g transform="translate(130, 18)">
        <rect x="0" y="0" width="100" height="100" rx="24" fill="url(#${gradId})" fill-opacity="0.14" stroke="url(#${gradId})" stroke-width="2.5"/>
        <g transform="translate(0,0)">${pathsMarkup}</g>
      </g>
      <text x="180" y="156" text-anchor="middle" fill="${textCol}" font-family="Space Grotesk, Segoe UI, sans-serif" font-weight="700" font-size="28" letter-spacing="0.5">${brand}</text>
      ${tag ? `<text x="180" y="182" text-anchor="middle" fill="${subCol}" font-family="Plus Jakarta Sans, Segoe UI, sans-serif" font-weight="600" font-size="12" letter-spacing="2.2">${tag.toUpperCase()}</text>` : ''}
    </svg>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 140" width="420" height="140">
    <defs>
      <linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${pCol}" />
        <stop offset="100%" stop-color="${sCol}" />
      </linearGradient>
    </defs>
    <g transform="translate(20, 20)">
      <rect x="0" y="0" width="100" height="100" rx="24" fill="url(#${gradId})" fill-opacity="0.15" stroke="url(#${gradId})" stroke-width="2"/>
      ${pathsMarkup}
    </g>
    <text x="138" y="72" fill="${textCol}" font-family="Space Grotesk, Segoe UI, sans-serif" font-weight="700" font-size="30" letter-spacing="-0.3">${brand}</text>
    ${tag ? `<text x="140" y="98" fill="${subCol}" font-family="Plus Jakarta Sans, Segoe UI, sans-serif" font-weight="600" font-size="12.5" letter-spacing="1.6">${tag.toUpperCase()}</text>` : ''}
  </svg>`;
}

function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 3) {
  const words = String(text || '').split(/\s+/);
  let line = '';
  let linesDrawn = 0;
  for (let i = 0; i < words.length; i++) {
    const testLine = line ? line + ' ' + words[i] : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, y);
      y += lineHeight;
      linesDrawn++;
      if (linesDrawn >= maxLines - 1) {
        const rest = words.slice(i).join(' ');
        ctx.fillText(rest.length > 42 ? rest.slice(0, 39) + '...' : rest, x, y);
        return y + lineHeight;
      }
      line = words[i];
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, y);
    y += lineHeight;
  }
  return y;
}

function renderGigCoverDataUrl(gig, platform = 'FIVERR') {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 769;
  const ctx = canvas.getContext('2d');

  // Rich emerald-slate studio backdrop
  const bg = ctx.createLinearGradient(0, 0, 1280, 769);
  bg.addColorStop(0, '#07130f');
  bg.addColorStop(0.55, '#0d1f18');
  bg.addColorStop(1, '#091119');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1280, 769);

  // Accent glow circles
  const glow = ctx.createRadialGradient(1040, 190, 20, 1040, 190, 460);
  glow.addColorStop(0, 'rgba(16, 229, 140, 0.28)');
  glow.addColorStop(1, 'rgba(16, 229, 140, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1280, 769);

  // Decorative subtle grid
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 1280; x += 64) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 769); ctx.stroke();
  }
  for (let y = 0; y < 769; y += 64) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1280, y); ctx.stroke();
  }

  // Top badge pill
  ctx.fillStyle = 'rgba(16, 229, 140, 0.16)';
  ctx.strokeStyle = '#10e58c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(72, 64, 330, 48, 24);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#10e58c';
  ctx.font = '700 20px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`${platform} PRO STUDIO KIT`, 98, 96);

  // Headline (clean & readable)
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 54px "Segoe UI", Arial, sans-serif';
  const cleanTitle = String(gig.title || 'High-Converting Digital Service').replace(/^I will\s+/i, '');
  const nextY = wrapCanvasText(ctx, cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1), 72, 195, 760, 68, 3);

  // Hook subtitle
  ctx.fillStyle = '#94b8a8';
  ctx.font = '500 26px "Segoe UI", Arial, sans-serif';
  const afterHookY = wrapCanvasText(ctx, gig.hookLine || 'Fast delivery • Custom tailored • Ready to launch', 72, nextY + 18, 760, 36, 2);

  // Deliverables checkmarks
  const delivs = (gig.deliverables || []).slice(0, 3);
  let dy = Math.max(afterHookY + 34, 470);
  ctx.font = '600 24px "Segoe UI", Arial, sans-serif';
  for (const d of delivs) {
    ctx.fillStyle = '#10e58c';
    ctx.fillText('✔', 72, dy);
    ctx.fillStyle = '#e2f1ea';
    const shortD = String(d).length > 52 ? String(d).slice(0, 49) + '...' : String(d);
    ctx.fillText(shortD, 112, dy);
    dy += 44;
  }

  // Right-side visual showcase card
  ctx.fillStyle = 'rgba(15, 23, 20, 0.92)';
  ctx.strokeStyle = 'rgba(16, 229, 140, 0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(880, 140, 330, 480, 28);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f59e0b';
  ctx.font = '700 20px "Segoe UI", Arial, sans-serif';
  ctx.fillText('STARTER FROM', 920, 205);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 72px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`$${gig.starterPriceUsd || 45}`, 920, 285);

  ctx.fillStyle = '#94b8a8';
  ctx.font = '600 22px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`Delivery: ${gig.deliveryDays || 2} Days`, 920, 345);
  ctx.fillText('100% Custom Work', 920, 385);
  ctx.fillText('Commercial Rights', 920, 425);

  // CTA pill inside card
  ctx.fillStyle = '#10e58c';
  ctx.beginPath();
  ctx.roundRect(920, 490, 250, 62, 16);
  ctx.fill();
  ctx.fillStyle = '#032215';
  ctx.font = '800 24px "Segoe UI", Arial, sans-serif';
  ctx.fillText('ORDER NOW  →', 958, 530);

  // Bottom bar
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '600 20px "Segoe UI", Arial, sans-serif';
  ctx.fillText('FAST DELIVERY  •  HUMAN QUALITY  •  24/7 SUPPORT', 72, 708);

  return canvas.toDataURL('image/png');
}

window.downloadLogoSvg = (id) => {
  const logo = state.logos.find((l) => l.id === id);
  if (!logo) return;
  const svg = buildLogoSvg(logo, 'dark');
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${(logo.brandName || 'logo').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.svg`;
  a.click();
  showBanner('Vector SVG Logo downloaded!');
};

window.downloadLogoPng = (id, theme = 'transparent') => {
  const logo = state.logos.find((l) => l.id === id);
  if (!logo) return;
  const svgStr = buildLogoSvg(logo, theme === 'light' ? 'light' : 'dark');
  const img = new Image();
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = Math.round(2048 * (img.height / img.width));
    const ctx = canvas.getContext('2d');
    if (theme === 'dark') {
      ctx.fillStyle = '#090e0c';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else if (theme === 'light') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${(logo.brandName || 'logo').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${theme}-2048px.png`;
    a.click();
    showBanner(`High-Res 2048px PNG (${theme}) downloaded!`);
  };
  img.src = url;
};

window.downloadGigCover = (id) => {
  const gig = state.gigs.find((g) => g.id === id);
  if (!gig) return;
  const dataUrl = gig.coverDataUrl || renderGigCoverDataUrl(gig, gig.platform || state.platform);
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `fiverr-gig-cover-${gig.id}.png`;
  a.click();
  showBanner('1280x769 Gig Cover PNG downloaded — ready to upload to Fiverr Gallery!');
};

// =========================================================================
// 24-HOUR SMART PUBLISH SCHEDULER & BROWSER NOTIFICATIONS
// =========================================================================
function playAlertChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(990, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
  } catch { /* ignore autoplay restriction */ }
}

function requestDesktopNotifications(silent = false) {
  if (!('Notification' in window)) {
    if (!silent) showBanner('Browser notifications not supported here — in-app alerts still work.', true);
    return;
  }
  if (Notification.permission === 'granted') {
    if (!silent) showBanner('Desktop alerts are already ON! You will be notified at peak Fiverr hours.');
    return;
  }
  Notification.requestPermission().then((perm) => {
    if (perm === 'granted') {
      showBanner('Desktop alerts enabled! You will get a popup + chime at the best 24h publish time.');
      new Notification('GigForge Alerts Active', { body: 'You will be notified when your Fiverr peak publish window opens.' });
    } else if (!silent) {
      showBanner('Notification permission denied — in-app alerts & chime will still work while this tab is open.', true);
    }
  });
}

function scheduleGigPublish(title, niche, offsetMinutes, peakReason) {
  const clampedMins = Math.max(1, Math.min(1440, Number(offsetMinutes) || 120));
  const targetTimeMs = Date.now() + clampedMins * 60 * 1000;
  const item = {
    id: uid(),
    title,
    niche,
    platform: state.platform,
    targetTimeMs,
    peakReason: peakReason || 'Peak US/UK Fiverr buyer browsing hours for maximum first-day impressions.',
    notified: false,
    completed: false,
  };
  state.schedules.unshift(item);
  state.schedules = state.schedules.slice(0, 12);
  saveState();
  renderSchedules();
}

function firePublishNotification(item) {
  playAlertChime();
  const body = `Time to publish on ${item.platform}: "${item.title}" — ${item.peakReason}`;
  showBanner(`PEAK WINDOW NOW! ${body}`);
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(`GigForge: Publish Your ${item.platform} Gig Now!`, { body });
  }
}

function formatCountdown(ms) {
  if (ms <= 0) return 'PUBLISH NOW!';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

function tickSchedules() {
  let changed = false;
  const now = Date.now();
  for (const s of state.schedules) {
    if (!s.completed && !s.notified && now >= s.targetTimeMs) {
      s.notified = true;
      changed = true;
      firePublishNotification(s);
    }
  }
  if (changed) saveState();
  renderSchedules();
}

window.deleteSchedule = (id) => { state.schedules = state.schedules.filter((s) => s.id !== id); saveState(); renderSchedules(); };
window.markSchedulePublished = (id) => {
  const s = state.schedules.find((x) => x.id === id);
  if (s) { s.completed = true; saveState(); renderSchedules(); showBanner('Marked published! Check Analytics.'); }
};

// =========================================================================
// MULTI-PROVIDER MODAL CONTROLS
// =========================================================================
function syncProviderInputsFromDom() {
  providers.forEach((p, idx) => {
    const enabledEl = document.getElementById(`prov-en-${idx}`);
    const keyEl = document.getElementById(`prov-key-${idx}`);
    const modelsEl = document.getElementById(`prov-mod-${idx}`);
    if (enabledEl) p.enabled = enabledEl.checked;
    if (keyEl) p.apiKey = keyEl.value.trim();
    if (modelsEl) {
      const parsed = modelsEl.value.split(',').map((s) => s.trim()).filter(Boolean);
      if (parsed.length) p.models = parsed;
    }
  });
}

function renderProvidersModal() {
  const host = document.getElementById('providers-list');
  host.innerHTML = providers.map((p, idx) => {
    const hasKey = Boolean((p.apiKey || '').trim());
    return `
      <div class="provider-card ${hasKey && p.enabled ? 'configured' : ''}">
        <div class="provider-head">
          <div class="provider-title">
            <input id="prov-en-${idx}" class="provider-toggle" type="checkbox" ${p.enabled ? 'checked' : ''} title="Enable or disable this API" />
            <span>#${idx + 1} ${escapeHtml(p.name)}</span>
            <span class="pill ${hasKey ? '' : 'amber'}">${hasKey ? 'Key Saved' : 'No Key'}</span>
            <span class="pill">${escapeHtml(p.badge)}</span>
          </div>
          <div class="btn-row">
            <button class="btn btn-ghost btn-sm" onclick="moveProvider(${idx}, -1)" ${idx === 0 ? 'disabled' : ''}>&#9650;</button>
            <button class="btn btn-ghost btn-sm" onclick="moveProvider(${idx}, 1)" ${idx === providers.length - 1 ? 'disabled' : ''}>&#9660;</button>
            <a class="btn btn-outline btn-sm" href="${escapeHtml(p.keyUrl)}" target="_blank" rel="noopener">Get Free Key</a>
            <button class="btn btn-outline btn-sm" onclick="testProvider(${idx})">Test</button>
          </div>
        </div>
        <div class="two-col">
          <div class="field-row">
            <label>API Key (stored locally on your PC)</label>
            <input id="prov-key-${idx}" type="password" value="${escapeHtml(p.apiKey || '')}" placeholder="Paste ${escapeHtml(p.name)} API key..." />
          </div>
          <div class="field-row">
            <label>Models Failover Order (comma-separated)</label>
            <input id="prov-mod-${idx}" type="text" value="${escapeHtml(p.models.join(', '))}" />
          </div>
        </div>
        <div id="prov-status-${idx}" class="muted" style="margin-top:6px;font-size:0.8rem"></div>
      </div>
    `;
  }).join('');
}

function openProvidersModal() {
  renderProvidersModal();
  document.getElementById('key-modal').classList.remove('hidden');
}

window.moveProvider = (idx, dir) => {
  syncProviderInputsFromDom();
  const target = idx + dir;
  if (target < 0 || target >= providers.length) return;
  const [moved] = providers.splice(idx, 1);
  providers.splice(target, 0, moved);
  saveProviders();
  renderProvidersModal();
  updateKeyIndicator();
};

window.testProvider = async (idx) => {
  syncProviderInputsFromDom();
  const p = providers[idx];
  const statusEl = document.getElementById(`prov-status-${idx}`);
  if (!p.apiKey) {
    statusEl.style.color = 'var(--danger)';
    statusEl.textContent = 'Paste an API key first, then click Test.';
    return;
  }
  saveProviders();
  updateKeyIndicator();
  statusEl.style.color = 'var(--secondary)';
  statusEl.textContent = `Testing ${p.models[0] || 'model'}...`;
  const testSchema = { type: 'OBJECT', properties: { ok: { type: 'STRING' } } };
  const testPrompt = 'Reply with JSON {"ok":"ready"}';
  const errors = [];
  for (const model of p.models) {
    try {
      statusEl.textContent = `Trying ${model}...`;
      if (p.kind === 'gemini') await callGeminiModel(p, model, testPrompt, 'Return valid JSON.', testSchema);
      else await callOpenAiModel(p, model, testPrompt, 'Return valid JSON.', testSchema);
      statusEl.style.color = 'var(--primary)';
      statusEl.textContent = `Connected! Working model: ${model}`;
      lastActiveEngine = `${p.name} • ${model}`;
      updateKeyIndicator();
      return;
    } catch (err) {
      errors.push(`${model}: ${err.message}`);
    }
  }
  if (p.id === 'gemini' || p.id === 'groq') {
    const disc = p.id === 'gemini' ? await discoverGeminiModels(p) : await discoverGroqModels(p);
    for (const model of disc) {
      if (p.models.includes(model)) continue;
      try {
        statusEl.textContent = `Trying discovered ${model}...`;
        if (p.kind === 'gemini') await callGeminiModel(p, model, testPrompt, 'Return valid JSON.', testSchema);
        else await callOpenAiModel(p, model, testPrompt, 'Return valid JSON.', testSchema);
        p.models = [model, ...p.models.filter((m) => m !== model)];
        saveProviders();
        const modInput = document.getElementById(`prov-mod-${idx}`);
        if (modInput) modInput.value = p.models.join(', ');
        statusEl.style.color = 'var(--primary)';
        statusEl.textContent = `Connected via auto-discovered model: ${model}`;
        lastActiveEngine = `${p.name} • ${model}`;
        updateKeyIndicator();
        return;
      } catch (err) {
        errors.push(`${model}: ${err.message}`);
      }
    }
  }
  statusEl.style.color = 'var(--danger)';
  statusEl.textContent = `Failed: ${errors[0] || 'Unknown error'}`;
};

// =========================================================================
// RENDERING
// =========================================================================
function copyText(txt, notice = 'Copied to clipboard!') {
  navigator.clipboard.writeText(txt).then(() => showBanner(notice)).catch(() => showBanner(notice));
}

function renderAll() {
  renderAnalytics();
  renderSchedules();
  renderTrends();
  renderAnalyses();
  renderProfile();
  renderProposals();
  renderGigs();
  renderLogos();
  renderProducts();
  renderChats();
}

function renderAnalytics() {
  const pubGigs = state.gigs.filter((g) => g.status === 'PUBLISHED').length;
  const delivProds = state.products.filter((p) => p.status === 'DELIVERED').length;
  const avgDemand = state.analyses.length
    ? Math.round(state.analyses.reduce((s, a) => s + (a.demandScore || 0), 0) / state.analyses.length)
    : 0;
  document.getElementById('analytics-strip').innerHTML = `
    <div class="metric-box"><div class="metric-val">${pubGigs}/${state.gigs.length}</div><div class="metric-lbl">GIGS LIVE</div></div>
    <div class="metric-box"><div class="metric-val">${state.logos.length}</div><div class="metric-lbl">LOGOS BUILT</div></div>
    <div class="metric-box"><div class="metric-val">${delivProds}/${state.products.length}</div><div class="metric-lbl">PRODUCTS</div></div>
    <div class="metric-box"><div class="metric-val">${avgDemand ? avgDemand + '%' : '--'}</div><div class="metric-lbl">AVG DEMAND</div></div>
  `;
}

function renderSchedules() {
  const host = document.getElementById('schedule-list');
  if (!state.schedules.length) {
    host.innerHTML = '<div class="muted">No publish alerts queued yet. Run <strong>Auto-Hunt</strong> or <strong>1-Click Full Launch</strong> to schedule the best 24h peak buyer hour.</div>';
    return;
  }
  const now = Date.now();
  host.innerHTML = state.schedules.map((s) => {
    const due = now >= s.targetTimeMs && !s.completed;
    const localTime = new Date(s.targetTimeMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const countdown = s.completed ? 'PUBLISHED' : formatCountdown(s.targetTimeMs - now);
    return `
      <div class="schedule-item ${due ? 'due' : ''}">
        <div>
          <div class="pill-row">
            <span class="pill">${escapeHtml(s.platform || 'FIVERR')}</span>
            <span class="pill amber">${escapeHtml(localTime)} • ${escapeHtml(countdown)}</span>
          </div>
          <strong>${escapeHtml(s.title)}</strong>
          <div class="muted" style="font-size:0.8rem">${escapeHtml(s.peakReason || '')}</div>
        </div>
        <div class="btn-row">
          <a class="btn btn-outline btn-sm" href="${s.platform === 'UPWORK' ? 'https://www.upwork.com/nx/project-catalog/' : 'https://www.fiverr.com/users/seller_dashboard'}" target="_blank" rel="noopener">Open ${s.platform === 'UPWORK' ? 'Upwork' : 'Fiverr'}</a>
          ${!s.completed ? `<button class="btn btn-primary btn-sm" onclick="markSchedulePublished('${s.id}')">Done</button>` : ''}
          <button class="btn btn-danger btn-sm" onclick="deleteSchedule('${s.id}')">X</button>
        </div>
      </div>
    `;
  }).join('');
}

function renderTrends() {
  const sec = document.getElementById('trends-section');
  const grid = document.getElementById('trends-grid');
  if (!state.trends.length) {
    sec.classList.add('hidden');
    return;
  }
  sec.classList.remove('hidden');
  grid.innerHTML = state.trends.map((t, idx) => `
    <div class="trend-card">
      <div>
        <div class="pill-row">
          <span class="pill">DEMAND ${t.demandScore || 90}/100</span>
          <span class="pill amber">${escapeHtml(t.competitionLevel || 'Low')} COMP</span>
          <span class="pill">${escapeHtml(t.avgGigPrice || '$50-$180')}</span>
        </div>
        <h3>${escapeHtml(t.niche)}</h3>
        <p class="muted" style="margin-top:6px">${escapeHtml(t.whyHotNow || '')}</p>
        <div class="hook-box" style="font-size:0.82rem"><strong>24h Best Time:</strong> ${escapeHtml(t.peakWindowReason || 'US/UK Buyer Peak')}</div>
      </div>
      <div class="btn-row">
        <button class="btn btn-primary btn-sm" onclick="launchFromTrend(${idx})">&#9889; Auto-Build All (Gig + Cover + Logo + Product)</button>
      </div>
    </div>
  `).join('');
}

function renderAnalyses() {
  const host = document.getElementById('analyses-list');
  if (!state.analyses.length) {
    host.innerHTML = '<div class="card empty-state">Click <strong>Auto-Hunt 3 Hot Niches</strong> above (no typing required!) to discover what is selling fastest right now.</div>';
    return;
  }
  host.innerHTML = state.analyses.map((a) => `
    <div class="card">
      <div class="card-head">
        <div>
          <h3>${escapeHtml(a.niche)}</h3>
          <p class="muted">${escapeHtml(a.targetAudience || '')}</p>
        </div>
        <button class="btn btn-danger btn-sm" onclick="deleteAnalysis('${a.id}')">Delete</button>
      </div>
      <div class="pill-row">
        <span class="pill">DEMAND ${a.demandScore || 0}/100</span>
        <span class="pill amber">${escapeHtml(a.competitionLevel || 'Low')} COMP</span>
        ${a.avgProjectBudget ? `<span class="pill">${escapeHtml(a.avgProjectBudget)}</span>` : ''}
      </div>
      <p>${escapeHtml(a.summary)}</p>
      ${a.marketingHooks?.[0] ? `<div class="hook-box"><strong>Hook:</strong> "${escapeHtml(a.marketingHooks[0])}"</div>` : ''}
      <div class="btn-row">
        <button class="btn btn-outline btn-sm" onclick="forgeGigFromAnalysis('${a.id}')">Forge Gig + Cover</button>
      </div>
    </div>
  `).join('');
}

function renderProfile() {
  const host = document.getElementById('profile-result');
  const p = state.profile;
  if (!p) { host.innerHTML = ''; return; }
  if (p.profileUrl) document.getElementById('btn-open-platform-profile').href = p.profileUrl;
  host.innerHTML = `
    <div class="card">
      <div class="card-head">
        <div>
          <span class="pill">${escapeHtml(p.platform || state.platform)} • RATE ${escapeHtml(p.recommendedHourlyRate || '$35/hr')}</span>
          <h3 style="margin-top:8px;color:var(--primary)">${escapeHtml(p.optimizedTitle)}</h3>
          ${p.tagline ? `<p class="muted"><strong>One-Line Tagline:</strong> ${escapeHtml(p.tagline)}</p>` : ''}
        </div>
        <button class="btn btn-outline btn-sm" onclick="copyProfileOverview()">Copy Bio</button>
      </div>
      <div class="pre-box" style="margin-top:10px">${escapeHtml(p.optimizedOverview)}</div>
      ${p.topSkills?.length ? `<h4 style="margin:12px 0 6px">Top SEO Skills (Add to Profile)</h4><div class="pill-row">${p.topSkills.map((s) => `<span class="pill">${escapeHtml(s)}</span>`).join('')}</div>` : ''}
      ${p.setupChecklist?.length ? `<h4 style="margin:12px 0 4px">Profile Update Checklist</h4><ul style="margin:0;padding-left:18px">${p.setupChecklist.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}</ul>` : ''}
    </div>
  `;
}

function renderProposals() {
  const host = document.getElementById('proposals-list');
  if (!state.proposals.length) {
    host.innerHTML = '<div class="card empty-state">Paste any client brief or job post above to score profit and draft a human reply.</div>';
    return;
  }
  host.innerHTML = state.proposals.map((pr) => `
    <div class="card">
      <div class="card-head">
        <div>
          <div class="pill-row">
            <span class="pill">SCORE ${pr.roiScore || 0}/100</span>
            ${pr.recommendedBid ? `<span class="pill amber">QUOTE ${escapeHtml(pr.recommendedBid)}</span>` : ''}
          </div>
          <h3>${escapeHtml(pr.jobTitle)}</h3>
        </div>
        <button class="btn btn-danger btn-sm" onclick="deleteProposal('${pr.id}')">Delete</button>
      </div>
      <div class="pre-box" style="margin:10px 0">${escapeHtml(pr.coverLetter)}</div>
      <button class="btn btn-outline btn-sm" onclick="copyProposal('${pr.id}')">Copy Offer</button>
    </div>
  `).join('');
}

function renderGigs() {
  const host = document.getElementById('gigs-list');
  if (!state.gigs.length) {
    host.innerHTML = '<div class="card empty-state">No gigs yet. Run Auto-Hunt or 1-Click Full Launch in Trend Hunter!</div>';
    return;
  }
  host.innerHTML = state.gigs.map((g) => {
    const plat = g.platform || state.platform;
    const openHref = plat === 'UPWORK' ? 'https://www.upwork.com/nx/project-catalog/' : 'https://www.fiverr.com/users/seller_dashboard';
    const coverSrc = g.coverDataUrl || renderGigCoverDataUrl(g, plat);
    return `
      <div class="card">
        <div class="card-head">
          <div>
            <div class="pill-row">
              <span class="pill">${escapeHtml(plat)} • ${escapeHtml(g.status || 'DRAFT')}</span>
              <span class="pill amber">CONV ${g.conversionScore || 90}%</span>
              ${g.category ? `<span class="pill">${escapeHtml(g.category)}${g.subcategory ? ' > ' + escapeHtml(g.subcategory) : ''}</span>` : ''}
            </div>
            <h3>${escapeHtml(g.title)}</h3>
          </div>
          <button class="btn btn-danger btn-sm" onclick="deleteGig('${g.id}')">Delete</button>
        </div>
        ${g.seoTags?.length ? `<div class="pill-row" style="margin-top:8px"><span class="muted" style="font-size:0.78rem">Tags:</span> ${g.seoTags.map((t) => `<span class="pill">${escapeHtml(t)}</span>`).join('')}</div>` : ''}
        <img class="cover-preview" src="${coverSrc}" alt="1280x769 Gig Cover Preview" />
        <div class="hook-box">"${escapeHtml(g.hookLine)}"</div>
        <div class="pre-box">${escapeHtml(g.description)}</div>
        <div class="tiers">
          <div><div class="muted">BASIC / STARTER</div><div class="price">$${g.starterPriceUsd || 0}</div></div>
          <div><div class="muted">STANDARD</div><div class="price">$${g.standardPriceUsd || 0}</div></div>
          <div><div class="muted">PREMIUM</div><div class="price">$${g.premiumPriceUsd || 0}</div></div>
        </div>
        <div class="btn-row">
          <button class="btn btn-primary btn-sm" onclick="downloadGigCover('${g.id}')">Download 1280x769 Cover PNG</button>
          <button class="btn btn-outline btn-sm" onclick="copyGig('${g.id}')">Copy Full Listing</button>
          <a class="btn btn-outline btn-sm" href="${openHref}" target="_blank" rel="noopener">Open ${plat === 'UPWORK' ? 'Upwork' : 'Fiverr'}</a>
          ${g.status !== 'PUBLISHED' ? `<button class="btn btn-outline btn-sm" onclick="publishGig('${g.id}')">Mark Live</button>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

function renderLogos() {
  const host = document.getElementById('logos-list');
  if (!state.logos.length) {
    host.innerHTML = '<div class="card empty-state">No logos generated yet. Enter a brand above or run Auto-Hunt &amp; Launch to build high-res SVG/PNG logos automatically.</div>';
    return;
  }
  host.innerHTML = state.logos.map((l) => `
    <div class="card">
      <div class="card-head">
        <div>
          <div class="pill-row">
            <span class="pill">${escapeHtml((l.layoutStyle || 'minimal').toUpperCase())}</span>
            <span class="pill amber">VALUE $${l.suggestedPriceUsd || 75}</span>
          </div>
          <h3>${escapeHtml(l.brandName)}</h3>
          ${l.tagline ? `<p class="muted">${escapeHtml(l.tagline)}</p>` : ''}
        </div>
        <button class="btn btn-danger btn-sm" onclick="deleteLogo('${l.id}')">Delete</button>
      </div>
      <div class="logo-preview-grid">
        <div class="logo-stage dark">${buildLogoSvg(l, 'dark')}</div>
        <div class="logo-stage light">${buildLogoSvg(l, 'light')}</div>
      </div>
      <div class="swatch-row">
        <span class="swatch"><span class="swatch-box" style="background:${safeHex(l.primaryColor, '#10e58c')}"></span>${escapeHtml(safeHex(l.primaryColor, '#10e58c'))}</span>
        <span class="swatch"><span class="swatch-box" style="background:${safeHex(l.secondaryColor, '#059669')}"></span>${escapeHtml(safeHex(l.secondaryColor, '#059669'))}</span>
        <span class="swatch"><span class="swatch-box" style="background:${safeHex(l.accentColor, '#f59e0b')}"></span>${escapeHtml(safeHex(l.accentColor, '#f59e0b'))}</span>
      </div>
      ${l.brandRationale ? `<p class="muted" style="margin-bottom:10px">${escapeHtml(l.brandRationale)}</p>` : ''}
      <div class="btn-row">
        <button class="btn btn-primary btn-sm" onclick="downloadLogoSvg('${l.id}')">Download Vector SVG</button>
        <button class="btn btn-outline btn-sm" onclick="downloadLogoPng('${l.id}', 'transparent')">PNG Transparent (2048px)</button>
        <button class="btn btn-outline btn-sm" onclick="downloadLogoPng('${l.id}', 'light')">PNG White BG</button>
        <button class="btn btn-outline btn-sm" onclick="downloadLogoPng('${l.id}', 'dark')">PNG Dark BG</button>
      </div>
    </div>
  `).join('');
}

function renderProducts() {
  const host = document.getElementById('products-list');
  if (!state.products.length) {
    host.innerHTML = '<div class="card empty-state">No digital products yet. Build one above or let Auto-Launch / Client AI create it for you.</div>';
    return;
  }
  host.innerHTML = state.products.map((p) => `
    <div class="card">
      <div class="card-head">
        <div>
          <div class="pill-row">
            <span class="pill">${escapeHtml(p.productType || 'Digital Product')}</span>
            <span class="pill amber">$${p.suggestedPriceUsd || 0} • ${escapeHtml(p.status || 'READY')}</span>
          </div>
          <h3>${escapeHtml(p.title)}</h3>
          ${p.targetClient ? `<p class="muted">Client: ${escapeHtml(p.targetClient)}</p>` : ''}
        </div>
        <button class="btn btn-danger btn-sm" onclick="deleteProduct('${p.id}')">Delete</button>
      </div>
      <p class="muted">${escapeHtml(p.summary || '')}</p>
      <div class="pre-box" style="margin:10px 0">${escapeHtml(p.fullContent)}</div>
      <div class="btn-row">
        <button class="btn btn-outline btn-sm" onclick="copyProduct('${p.id}')">Copy Content</button>
        <button class="btn btn-primary btn-sm" onclick="printProductPdf('${p.id}')">Save / Print PDF</button>
        ${p.status !== 'DELIVERED' ? `<button class="btn btn-outline btn-sm" onclick="deliverProduct('${p.id}')">Mark Delivered</button>` : ''}
      </div>
    </div>
  `).join('');
}

function renderChats() {
  const list = document.getElementById('threads-list');
  const main = document.getElementById('chat-main');
  if (!state.threads.length) {
    list.innerHTML = '<p class="muted">No chats yet.</p>';
    main.innerHTML = '<div class="empty-state">Click <strong>+ New</strong> to start a client chat with human-tone AI + auto-logo/product building.</div>';
    return;
  }
  list.innerHTML = state.threads.map((t) => `
    <div class="thread-item ${t.id === state.selectedThreadId ? 'active' : ''}" onclick="selectThread('${t.id}')">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <strong>${escapeHtml(t.clientName)}</strong>
        <span class="pill">${t.controlMode === 'HUMAN_MANUAL' ? 'HUMAN' : 'AI AUTO'}</span>
      </div>
      <div class="muted" style="font-size:0.78rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(t.lastMessage || '')}</div>
    </div>
  `).join('');

  const t = state.threads.find((x) => x.id === state.selectedThreadId) || state.threads[0];
  state.selectedThreadId = t.id;
  const isManual = t.controlMode === 'HUMAN_MANUAL';
  main.innerHTML = `
    <div class="card-head" style="border-bottom:1px solid var(--border);padding-bottom:10px">
      <div>
        <h3>${escapeHtml(t.clientName)}</h3>
        <div class="muted">${escapeHtml(t.requirementSummary || t.gigTitle || '')}</div>
      </div>
      <div class="btn-row">
        <button class="btn btn-outline btn-sm" onclick="toggleThreadMode('${t.id}')">${isManual ? 'Mode: Human Only' : 'Mode: AI Auto'}</button>
        <button class="btn btn-outline btn-sm" onclick="sendCustomOffer('${t.id}')">$ Custom Offer</button>
        <button class="btn btn-danger btn-sm" onclick="deleteThread('${t.id}')">Delete</button>
      </div>
    </div>
    <div id="chat-scroll" class="chat-messages">
      ${t.messages.map((m) => `
        <div class="bubble ${m.sender === 'CLIENT' ? 'client' : m.sender === 'HUMAN' ? 'human' : 'agent'}">
          <div class="bubble-meta">${m.sender === 'CLIENT' ? escapeHtml(t.clientName) : m.sender === 'HUMAN' ? 'You (Manual)' : 'AI (Human Tone)'}</div>
          <div>${escapeHtml(m.text)}</div>
          ${m.generatedProductTitle ? `<div style="margin-top:8px"><button class="btn btn-primary btn-sm" onclick="switchTab('products')">Open Product: ${escapeHtml(m.generatedProductTitle)}</button></div>` : ''}
          ${m.generatedLogoName ? `<div style="margin-top:8px"><button class="btn btn-primary btn-sm" onclick="switchTab('studio')">Open Logo: ${escapeHtml(m.generatedLogoName)}</button></div>` : ''}
          ${m.paymentOfferText ? `<div class="hook-box" style="margin-top:8px">${escapeHtml(m.paymentOfferText)}</div>` : ''}
        </div>
      `).join('')}
    </div>
    <div style="border-top:1px solid var(--border);padding-top:10px">
      <div class="btn-row" style="margin-bottom:8px">
        <select id="chat-sender-role" style="width:auto">
          <option value="HUMAN" ${isManual ? 'selected' : ''}>Reply as You (Manual)</option>
          <option value="CLIENT" ${!isManual ? 'selected' : ''}>Client Incoming Message</option>
        </select>
        <button class="btn btn-outline btn-sm" onclick="triggerAiReply('${t.id}')">Let AI Reply Now</button>
      </div>
      <div class="input-with-mic">
        <input id="chat-input" type="text" placeholder="Type reply or client message..." />
        <button class="btn btn-primary" onclick="submitChatMessage('${t.id}')">Send</button>
      </div>
    </div>
  `;
  const scroller = document.getElementById('chat-scroll');
  if (scroller) scroller.scrollTop = scroller.scrollHeight;
  const chatInput = document.getElementById('chat-input');
  if (chatInput) {
    chatInput.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && !ev.shiftKey) {
        ev.preventDefault();
        window.submitChatMessage(t.id);
      }
    });
  }
}

function switchTab(name) {
  document.querySelectorAll('.nav-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${name}`));
}

// =========================================================================
// CORE AI WORKFLOWS
// =========================================================================
async function generateAndSaveLogo(brandName, brief, style = 'minimal', statusPrefix = 'Designing high-res Logo') {
  const logo = await callAiJson(
    `Design a clean agency-grade vector logo concept for brand "${brandName}". Brief: ${brief}. Preferred style: ${style}.\nIn iconShapePaths, return 1 to 3 clean geometric SVG <path d="..."> strings positioned inside a 100x100 viewBox (coordinates between 10 and 90). Return hex colors with strong contrast.`,
    'You are a Top-Rated Fiverr Brand Identity & Logo Designer.',
    SCHEMAS.logo,
    statusPrefix
  );
  const entry = { id: uid(), ...logo, brandName: logo.brandName || brandName, layoutStyle: logo.layoutStyle || style };
  state.logos.unshift(entry);
  saveState();
  renderAll();
  return entry;
}

async function runFullLaunchPipeline(nicheInput, goalInput = '', trendMeta = null) {
  const nowStr = new Date().toString();
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const plat = state.platform;

  let chosenNiche = (nicheInput || '').trim();
  if (!chosenNiche) {
    const hunt = await callAiJson(
      `Current local date/time: ${nowStr} (${tz}). Platform: ${plat}.\nFind the single hottest, lowest-competition, fast-selling ${plat} niche right now that delivers digital files, logos, copy, chatbots, or automations. Goal: ${goalInput || 'Fast orders from US/UK/EU buyers'}.`,
      `You are an elite ${plat} Marketplace Trend Hunter.`,
      SCHEMAS.trendHunt,
      'Step 1/5 Picking hottest market niche'
    );
    const top = hunt.trends?.[0];
    if (!top) throw new Error('Could not determine a trending niche.');
    trendMeta = top;
    chosenNiche = top.niche;
    state.trends = hunt.trends || [];
  }

  const analysis = await callAiJson(
    `Current time: ${nowStr} (${tz}). Platform: ${plat}. Analyze buyer demand, marketing hooks, and best publish offset (in minutes from now, between 30 and 1440) for: "${chosenNiche}". Goal: ${goalInput}`,
    `You are an elite ${plat} Market Strategist.`,
    SCHEMAS.market,
    'Step 2/5 Analyzing market & peak publish hour'
  );
  state.analyses.unshift({ id: uid(), ...analysis });
  saveState(); renderAll();

  const gigPrompt = plat === 'FIVERR'
    ? `Create a top-converting Fiverr Gig for niche "${analysis.niche}". Title MUST start with "I will" and stay under 80 chars. Include exact Fiverr category, subcategory, 5 seoTags (each max 20 chars), 3 packages (starter/standard/premium), buyerRequirements, and 3 FAQs. Summary: ${analysis.summary}`
    : `Create a high-converting Upwork Project Catalog gig for "${analysis.niche}". Summary: ${analysis.summary}`;

  const gig = await callAiJson(
    gigPrompt,
    `You are a Top 1% ${plat} Seller & Copywriter.`,
    SCHEMAS.gig,
    `Step 3/5 Building ${plat} Gig + 1280x769 Cover`
  );
  const gigId = uid();
  const gigEntry = { id: gigId, platform: plat, status: 'DRAFT', ...gig };
  gigEntry.coverDataUrl = renderGigCoverDataUrl(gigEntry, plat);
  state.gigs.unshift(gigEntry);
  saveState(); renderAll();

  const offsetMins = trendMeta?.bestPublishOffsetMinutes || analysis.bestPublishOffsetMinutes || 120;
  const peakReason = trendMeta?.peakWindowReason || analysis.peakWindowReason || 'US/UK buyer peak hours for maximum Fiverr clicks.';
  scheduleGigPublish(gigEntry.title, analysis.niche, offsetMins, peakReason);

  const product = await callAiJson(
    `Build a complete, ready-to-deliver sample/flagship Digital Product PDF for gig "${gigEntry.title}". Deliverables: ${(gigEntry.deliverables || []).join(', ')}`,
    'You are a senior digital product architect.',
    SCHEMAS.product,
    'Step 4/5 Building Digital Product PDF'
  );
  state.products.unshift({ id: uid(), status: 'READY', ...product });
  saveState(); renderAll();

  const logoBrand = trendMeta?.sampleLogoBrand || 'KhanScale Studio';
  const logoBrief = trendMeta?.sampleLogoBrief || `${analysis.niche} — modern premium brand identity`;
  await generateAndSaveLogo(logoBrand, logoBrief, 'minimal', 'Step 5/5 Designing Brand Logo');
}

// Global inline handlers
window.deleteAnalysis = (id) => { state.analyses = state.analyses.filter((x) => x.id !== id); saveState(); renderAll(); };
window.deleteProposal = (id) => { state.proposals = state.proposals.filter((x) => x.id !== id); saveState(); renderAll(); };
window.deleteGig = (id) => { state.gigs = state.gigs.filter((x) => x.id !== id); saveState(); renderAll(); };
window.deleteLogo = (id) => { state.logos = state.logos.filter((x) => x.id !== id); saveState(); renderAll(); };
window.deleteProduct = (id) => { state.products = state.products.filter((x) => x.id !== id); saveState(); renderAll(); };
window.deleteThread = (id) => {
  state.threads = state.threads.filter((x) => x.id !== id);
  if (state.selectedThreadId === id) state.selectedThreadId = state.threads[0]?.id || null;
  saveState(); renderAll();
};
window.publishGig = (id) => {
  const g = state.gigs.find((x) => x.id === id);
  if (g) { g.status = 'PUBLISHED'; saveState(); renderAll(); showBanner('Gig marked as Published!'); }
};
window.deliverProduct = (id) => {
  const p = state.products.find((x) => x.id === id);
  if (p) { p.status = 'DELIVERED'; saveState(); renderAll(); showBanner('Product marked Delivered!'); }
};
window.copyProfileOverview = () => state.profile && copyText(`${state.profile.tagline ? state.profile.tagline + '\n\n' : ''}${state.profile.optimizedTitle}\n\n${state.profile.optimizedOverview}`, 'Profile bio copied!');
window.copyProposal = (id) => { const p = state.proposals.find((x) => x.id === id); if (p) copyText(p.coverLetter, 'Offer copied!'); };
window.copyGig = (id) => {
  const g = state.gigs.find((x) => x.id === id);
  if (!g) return;
  const tags = g.seoTags?.length ? `\nTags: ${g.seoTags.join(', ')}` : '';
  const faqs = g.faqs?.length ? `\n\nFAQs:\n${g.faqs.join('\n')}` : '';
  const reqs = g.buyerRequirements?.length ? `\n\nBuyer Requirements:\n${g.buyerRequirements.join('\n')}` : '';
  copyText(`${g.title}\nCategory: ${g.category || ''} > ${g.subcategory || ''}${tags}\n\n${g.hookLine}\n\n${g.description}\n\nBasic $${g.starterPriceUsd} | Standard $${g.standardPriceUsd} | Premium $${g.premiumPriceUsd}${reqs}${faqs}`, 'Complete Gig listing copied!');
};
window.copyProduct = (id) => { const p = state.products.find((x) => x.id === id); if (p) copyText(`${p.title}\n\n${p.fullContent}`, 'Product copied!'); };
window.printProductPdf = (id) => {
  const p = state.products.find((x) => x.id === id);
  if (!p) return;
  document.getElementById('print-area').textContent = `${p.title}\nFormat: ${p.productType} | Value: $${p.suggestedPriceUsd}\n\n${p.summary}\n\n${p.fullContent}`;
  window.print();
};
window.selectThread = (id) => { state.selectedThreadId = id; saveState(); renderChats(); };
window.toggleThreadMode = (id) => {
  const t = state.threads.find((x) => x.id === id);
  if (!t) return;
  t.controlMode = t.controlMode === 'HUMAN_MANUAL' ? 'AI_AUTO' : 'HUMAN_MANUAL';
  saveState(); renderChats();
};
window.sendCustomOffer = (id) => {
  const t = state.threads.find((x) => x.id === id);
  if (!t) return;
  const amt = prompt(`Enter ${state.platform} Custom Offer / Milestone amount (USD):`, '85');
  if (!amt) return;
  const cleanAmt = amt.replace(/[^0-9]/g, '') || '85';
  const offer = state.platform === 'FIVERR'
    ? `Fiverr Custom Offer: $${cleanAmt} USD — Complete custom package with source files & revisions`
    : `Upwork Milestone Offer: $${cleanAmt} USD (Escrow) — Full custom deliverable`;
  t.messages.push({ id: uid(), sender: 'HUMAN', text: `I've prepared your custom scope (${offer}). Once you accept the offer here, I'll start right away and deliver cleanly.`, paymentOfferText: offer });
  t.lastMessage = offer;
  saveState(); renderChats();
};
window.switchTab = switchTab;

window.launchFromTrend = async (idx) => {
  const trend = state.trends[idx];
  if (!trend || busy) return;
  busy = true;
  requestDesktopNotifications(true);
  try {
    await runFullLaunchPipeline(trend.niche, trend.whyHotNow, trend);
    showBanner(`Full Launch Ready via ${lastActiveEngine}! Check Gigs, Logos & Covers, Products, and 24h Publish Alert.`);
  } catch (e) { showBanner(e.message, true); } finally { busy = false; }
};

window.forgeGigFromAnalysis = async (id) => {
  const analysis = state.analyses.find((x) => x.id === id);
  if (!analysis || busy) return;
  busy = true;
  try {
    const plat = state.platform;
    const gig = await callAiJson(
      `Create a high-converting ${plat} gig for niche "${analysis.niche}". Include seoTags, deliverables, 3 pricing tiers, and FAQs. Summary: ${analysis.summary}`,
      `You are a Top 1% ${plat} Copywriter.`,
      SCHEMAS.gig,
      `Forging ${plat} Gig + 1280x769 Cover`
    );
    const entry = { id: uid(), platform: plat, status: 'DRAFT', ...gig };
    entry.coverDataUrl = renderGigCoverDataUrl(entry, plat);
    state.gigs.unshift(entry);
    scheduleGigPublish(entry.title, analysis.niche, analysis.bestPublishOffsetMinutes || 120, analysis.peakWindowReason);
    saveState(); renderAll(); switchTab('gigs');
    showBanner(`New ${plat} gig + 1280x769 Cover created via ${lastActiveEngine}!`);
  } catch (e) { showBanner(e.message, true); } finally { busy = false; }
};

async function runConciergeTurn(thread, newClientMessage) {
  const historyText = thread.messages.slice(-10).map((m) => `${m.sender}: ${m.text}`).join('\n');
  const res = await callAiJson(
    `Platform: ${state.platform}\nClient: ${thread.clientName}\nGig: ${thread.gigTitle}\nRecent chat:\n${historyText}\n${newClientMessage ? 'CLIENT: ' + newClientMessage : ''}`,
    `Reply naturally like a real senior ${state.platform} freelancer (no robotic AI phrases). Match the client language (English, Urdu, or Roman Urdu). If client asks for a logo/brand kit and details are clear, set shouldAutoBuildLogo=true and fill logoBrandName & logoBrief. If they need a digital product/copy/bot/spec, set shouldAutoBuildProduct=true and fill productFullContent. Always suggest a polite ${state.platform} Custom Offer in paymentOfferText when ready to close.`,
    SCHEMAS.concierge,
    'Drafting human-tone reply'
  );
  let builtTitle = '';
  let builtLogoName = '';
  if (res.shouldAutoBuildProduct && res.productFullContent && res.productTitle) {
    state.products.unshift({
      id: uid(),
      title: res.productTitle,
      productType: res.productType || 'Custom Deliverable',
      targetClient: thread.clientName,
      summary: res.productSummary || '',
      fullContent: res.productFullContent,
      suggestedPriceUsd: res.productPriceUsd || 95,
      status: 'READY',
    });
    builtTitle = res.productTitle;
  }
  if (res.shouldAutoBuildLogo && res.logoBrandName) {
    const logoEntry = await generateAndSaveLogo(
      res.logoBrandName,
      res.logoBrief || thread.gigTitle || res.requirementSummary,
      'minimal',
      'Auto-creating client logo'
    );
    builtLogoName = logoEntry.brandName;
  }
  thread.messages.push({
    id: uid(),
    sender: 'AGENT',
    text: res.replyText,
    generatedProductTitle: builtTitle,
    generatedLogoName: builtLogoName,
    paymentOfferText: res.paymentOfferText || '',
  });
  thread.requirementSummary = res.requirementSummary || thread.requirementSummary;
  thread.lastMessage = res.replyText;
  saveState(); renderAll();
}

window.triggerAiReply = async (id) => {
  const t = state.threads.find((x) => x.id === id);
  if (!t || busy) return;
  busy = true;
  try {
    await runConciergeTurn(t, null);
    showBanner(`Reply sent via ${lastActiveEngine}`);
  } catch (e) { showBanner(e.message, true); } finally { busy = false; }
};

window.submitChatMessage = async (id) => {
  const t = state.threads.find((x) => x.id === id);
  const input = document.getElementById('chat-input');
  const role = document.getElementById('chat-sender-role').value;
  const text = (input?.value || '').trim();
  if (!t || !text || busy) return;
  input.value = '';
  t.messages.push({ id: uid(), sender: role, text });
  t.lastMessage = text;
  saveState(); renderChats();
  if (role === 'CLIENT' && t.controlMode !== 'HUMAN_MANUAL') {
    busy = true;
    try {
      await runConciergeTurn(t, text);
      clearBanner();
    } catch (e) { showBanner(e.message, true); } finally { busy = false; }
  }
};

// =========================================================================
// EVENT BINDINGS
// =========================================================================
document.getElementById('plat-fiverr').addEventListener('click', () => { state.platform = 'FIVERR'; saveState(); updatePlatformUi(); renderAll(); });
document.getElementById('plat-upwork').addEventListener('click', () => { state.platform = 'UPWORK'; saveState(); updatePlatformUi(); renderAll(); });
document.getElementById('btn-enable-notif').addEventListener('click', () => requestDesktopNotifications(false));
document.getElementById('btn-test-notif').addEventListener('click', () => {
  requestDesktopNotifications(true);
  scheduleGigPublish('TEST: Publish Your Trending Gig Now!', 'Live Alert Test', 0.05, 'Triggered 3-second test notification.');
  showBanner('Test alert scheduled! Watch for notification & sound in 3 seconds...');
});

document.querySelectorAll('.nav-tab').forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));
document.querySelectorAll('.subtab').forEach((btn) => btn.addEventListener('click', () => {
  document.querySelectorAll('.subtab').forEach((b) => b.classList.toggle('active', b === btn));
  document.querySelectorAll('.subpanel').forEach((p) => p.classList.toggle('active', p.id === `subtab-${btn.dataset.subtab}`));
}));
document.querySelectorAll('#niche-presets .chip').forEach((c) => c.addEventListener('click', () => {
  document.getElementById('market-niche').value = c.dataset.niche;
}));

document.getElementById('btn-open-key').addEventListener('click', openProvidersModal);
document.getElementById('btn-close-key').addEventListener('click', () => document.getElementById('key-modal').classList.add('hidden'));
document.getElementById('btn-reset-models').addEventListener('click', () => {
  syncProviderInputsFromDom();
  const defById = new Map(DEFAULT_PROVIDERS.map((d) => [d.id, d.models]));
  providers.forEach((p) => { const dm = defById.get(p.id); if (dm) p.models = [...dm]; });
  saveProviders(); renderProvidersModal();
  showBanner('Reset all providers to latest 2026 default fast models.');
});
document.getElementById('btn-save-key').addEventListener('click', () => {
  syncProviderInputsFromDom(); saveProviders(); updateKeyIndicator();
  document.getElementById('key-modal').classList.add('hidden');
  const ready = getReadyProviders();
  showBanner(ready.length ? `Saved ${ready.length} active AI engine(s)! Order: ${ready.map((p) => p.name).join(' -> ')}` : 'Settings saved. Add at least 1 API key.');
});

document.getElementById('btn-export-json').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'gigforge-backup.json';
  a.click();
});

document.getElementById('btn-auto-hunt').addEventListener('click', async () => {
  if (busy) return;
  busy = true;
  requestDesktopNotifications(true);
  try {
    const nowStr = new Date().toString();
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const plat = state.platform;
    const hunt = await callAiJson(
      `Current local date/time: ${nowStr} (Timezone: ${tz}). Platform: ${plat}.\nDiscover 3 distinct, high-demand, low-competition ${plat} niches selling fastest right now where an AI freelancer can deliver high quality (Logos & Brand Kits, AI Chatbots/Agents, Shopify CRO, or n8n Automations). Include exact bestPublishOffsetMinutes (between 45 and 1440 minutes from now) aligned with US/UK/EU buyer rush hours, and a sample brand name & brief for a logo.`,
      `You are a Top 1% ${plat} Trend & Market Intelligence Analyst.`,
      SCHEMAS.trendHunt,
      `Hunting live ${plat} trends`
    );
    state.trends = (hunt.trends || []).slice(0, 3);
    saveState(); renderAll();
    showBanner(`Found 3 hot ${plat} opportunities via ${lastActiveEngine}! Click Auto-Build All on any card.`);
  } catch (e) { showBanner(e.message, true); } finally { busy = false; }
});

document.getElementById('btn-autopilot').addEventListener('click', async () => {
  if (busy) return;
  busy = true;
  requestDesktopNotifications(true);
  const niche = document.getElementById('market-niche').value.trim();
  const goal = document.getElementById('market-goal').value.trim();
  try {
    await runFullLaunchPipeline(niche, goal, null);
    showBanner(`1-Click Full Launch complete via ${lastActiveEngine}! Gig + 1280x769 Cover + Logo + Product + 24h Alert ready.`);
  } catch (e) { showBanner(e.message, true); } finally { busy = false; }
});

document.getElementById('btn-analyze-only').addEventListener('click', async () => {
  const niche = document.getElementById('market-niche').value.trim() || 'Modern Minimalist Brand Logo & AI Identity Kit';
  const goal = document.getElementById('market-goal').value.trim();
  if (busy) return;
  busy = true;
  try {
    const plat = state.platform;
    const a = await callAiJson(
      `Platform: ${plat}. Local time: ${new Date().toString()}. Analyze market demand, hooks & best publish offset in minutes (30-1440) for: ${niche}. Goal: ${goal}`,
      `You are an elite ${plat} Market Strategist.`,
      SCHEMAS.market,
      `Analyzing ${plat} niche`
    );
    state.analyses.unshift({ id: uid(), ...a });
    saveState(); renderAll();
    showBanner(`Market analysis saved via ${lastActiveEngine}!`);
  } catch (e) { showBanner(e.message, true); } finally { busy = false; }
});

document.getElementById('btn-optimize-profile').addEventListener('click', async () => {
  const name = document.getElementById('prof-name').value.trim() || 'KhanScale Studio';
  const url = document.getElementById('prof-url').value.trim();
  const niche = document.getElementById('prof-niche').value.trim() || state.trends[0]?.niche || state.analyses[0]?.niche || 'Logo Design, Shopify AI Chatbots & Automation';
  const bio = document.getElementById('prof-bio').value.trim();
  if (busy) return;
  busy = true;
  try {
    const plat = state.platform;
    const prompt = plat === 'FIVERR'
      ? `Optimize an existing Fiverr seller profile safely for: Name=${name}, URL=${url}, Target Niche=${niche}, Account Notes=${bio}. Provide a 70-char Fiverr one-line tagline, SEO Title, natural human Fiverr Description (max 600 chars), 15 Fiverr search skills, and a safe update checklist.`
      : `Optimize an Upwork profile for Name=${name}, URL=${url}, Niche=${niche}, Bio=${bio}.`;
    const p = await callAiJson(prompt, `You are a Top-Rated ${plat} Profile Optimizer.`, SCHEMAS.profile, `Optimizing ${plat} profile`);
    state.profile = { ...p, platform: plat, profileUrl: url, primaryNiche: niche, freelancerName: name };
    saveState(); renderAll();
    showBanner(`${plat} profile update blueprint ready via ${lastActiveEngine}!`);
  } catch (e) { showBanner(e.message, true); } finally { busy = false; }
});

document.getElementById('btn-analyze-proposal').addEventListener('click', async () => {
  const jobTitle = document.getElementById('prop-title').value.trim();
  const jobDescription = document.getElementById('prop-desc').value.trim();
  const budget = document.getElementById('prop-budget').value.trim();
  if (!jobTitle || !jobDescription || busy) return showBanner('Enter job/brief title and description.', true);
  busy = true;
  try {
    const pr = await callAiJson(
      `Platform: ${state.platform}\nTitle: ${jobTitle}\nBudget: ${budget}\nDescription:\n${jobDescription}`,
      'Write a human, non-robotic client offer/proposal & score profitability 0-100.',
      SCHEMAS.proposal,
      'Scoring & writing offer'
    );
    state.proposals.unshift({ id: uid(), jobTitle, ...pr });
    saveState(); renderAll();
    showBanner(`Offer ready via ${lastActiveEngine}!`);
  } catch (e) { showBanner(e.message, true); } finally { busy = false; }
});

document.getElementById('btn-forge-gig').addEventListener('click', async () => {
  let topic = document.getElementById('custom-gig-topic').value.trim();
  if (busy) return;
  busy = true;
  try {
    const plat = state.platform;
    if (!topic) topic = state.trends[0]?.niche || 'Minimalist Business Logo & Full Brand Identity Kit';
    const gig = await callAiJson(
      `Create a top-converting ${plat} gig for: ${topic}. Include 5 seoTags, deliverables, 3 tiers, buyerRequirements & FAQs.`,
      `You are a Top 1% ${plat} Copywriter.`,
      SCHEMAS.gig,
      `Crafting ${plat} gig + 1280x769 cover`
    );
    const entry = { id: uid(), platform: plat, status: 'DRAFT', ...gig };
    entry.coverDataUrl = renderGigCoverDataUrl(entry, plat);
    state.gigs.unshift(entry);
    scheduleGigPublish(entry.title, topic, 90, 'US/UK buyer rush window');
    document.getElementById('custom-gig-topic').value = '';
    saveState(); renderAll();
    showBanner(`${plat} Gig + 1280x769 Cover created via ${lastActiveEngine}!`);
  } catch (e) { showBanner(e.message, true); } finally { busy = false; }
});

document.getElementById('btn-generate-logo').addEventListener('click', async () => {
  const brand = document.getElementById('logo-brand').value.trim();
  const brief = document.getElementById('logo-brief').value.trim();
  const style = document.getElementById('logo-style').value;
  if (!brand || busy) return showBanner('Enter a brand/business name first.', true);
  busy = true;
  try {
    await generateAndSaveLogo(brand, brief || 'Modern premium business identity', style, 'Designing Vector Logo');
    showBanner(`Logo & Brand Kit built via ${lastActiveEngine}! Download SVG or 2048px PNG below.`);
  } catch (e) { showBanner(e.message, true); } finally { busy = false; }
});

document.getElementById('btn-build-product').addEventListener('click', async () => {
  const brief = document.getElementById('prod-brief').value.trim();
  const type = document.getElementById('prod-type').value;
  const targetClient = document.getElementById('prod-client').value.trim();
  if (!brief || busy) return showBanner('Describe the product to build.', true);
  busy = true;
  try {
    const p = await callAiJson(
      `Format: ${type}\nTarget: ${targetClient}\nBrief: ${brief}`,
      'You are a senior digital product architect.',
      SCHEMAS.product,
      'Building digital product'
    );
    state.products.unshift({ id: uid(), status: 'READY', targetClient, ...p });
    document.getElementById('prod-brief').value = '';
    saveState(); renderAll();
    showBanner(`Digital product built via ${lastActiveEngine}!`);
  } catch (e) { showBanner(e.message, true); } finally { busy = false; }
});

// Thread modal & presets
const PRESETS = {
  logo: ['Olivia Bennett', 'Minimalist Brand Logo & Kit', 'Hi! I am launching a skincare brand called "Velora Botanics" and need a clean luxury logo + color palette. What do you need from me?'],
  shopify: ['Elena Vance', 'AI Customer Support Chatbot', 'Hi! I run a skincare Shopify store and want an AI chatbot for order tracking and product recommendations.'],
  urdu: ['Hamza Tariq', 'Logo + Shopify Landing Copy', 'Salam! Mujhe apne clothing brand "Zayra Studio" ke liye ek modern logo aur store copy chahiye. Kitne din mein milega?'],
};
document.querySelectorAll('#client-presets .chip').forEach((c) => c.addEventListener('click', () => {
  const [n, g, m] = PRESETS[c.dataset.preset];
  document.getElementById('new-client-name').value = n;
  document.getElementById('new-client-gig').value = g;
  document.getElementById('new-client-msg').value = m;
}));
document.getElementById('btn-new-thread').addEventListener('click', () => document.getElementById('thread-modal').classList.remove('hidden'));
document.getElementById('btn-close-thread-modal').addEventListener('click', () => document.getElementById('thread-modal').classList.add('hidden'));
document.getElementById('btn-create-thread').addEventListener('click', async () => {
  const name = document.getElementById('new-client-name').value.trim();
  const gig = document.getElementById('new-client-gig').value.trim();
  const msg = document.getElementById('new-client-msg').value.trim();
  if (!name || !msg || busy) return;
  document.getElementById('thread-modal').classList.add('hidden');
  const thread = { id: uid(), clientName: name, gigTitle: gig, requirementSummary: '', controlMode: 'AI_AUTO', lastMessage: msg, messages: [{ id: uid(), sender: 'CLIENT', text: msg }] };
  state.threads.unshift(thread);
  state.selectedThreadId = thread.id;
  saveState(); renderChats();
  busy = true;
  try {
    await runConciergeTurn(thread, msg);
    showBanner(`Auto-reply generated via ${lastActiveEngine}`);
  } catch (e) { showBanner(e.message, true); } finally { busy = false; }
});

// Browser voice recognition
document.querySelectorAll('.btn-mic').forEach((btn) => btn.addEventListener('click', () => {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) return showBanner('Voice input works in Chrome/Edge browsers.', true);
  const rec = new SpeechRec();
  rec.lang = 'en-US';
  rec.onresult = (ev) => {
    const target = document.getElementById(btn.dataset.target);
    if (target) target.value = ev.results[0][0].transcript;
  };
  rec.onerror = () => showBanner('Microphone permission denied or unavailable.', true);
  rec.start();
}));

// Init
saveProviders();
updatePlatformUi();
renderAll();
setInterval(tickSchedules, 1000);
