const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.0-flash'];
const GROQ_MODEL = 'llama-3.1-8b-instant';
const GEMINI_TIMEOUT_MS = 18000;
const GROQ_TIMEOUT_MS = 15000;

function sanitizeReason(reason, secrets = []) {
  let text = String(reason || 'Request failed')
    .replace(/([?&]key=)[^&\s]+/gi, '$1[REDACTED]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]');
  for (const secret of secrets) {
    if (secret) text = text.split(secret).join('[REDACTED]');
  }
  return text.replace(/\s+/g, ' ').trim().slice(0, 180) || 'Request failed';
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function toTextOnlyGroqMessages(groqMessages, systemPrompt, contents) {
  if (Array.isArray(groqMessages) && groqMessages.length) {
    return groqMessages
      .filter((m) => m && ['system', 'user', 'assistant'].includes(m.role))
      .map((m) => ({
        role: m.role,
        content: typeof m.content === 'string'
          ? m.content
          : Array.isArray(m.content)
          ? m.content.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('\n').trim()
          : String(m.content || '')
      }))
      .filter((m) => m.content.trim().length > 0);
  }
  const fallback = [];
  if (typeof systemPrompt === 'string' && systemPrompt.trim()) {
    fallback.push({ role: 'system', content: systemPrompt.trim() });
  }
  if (Array.isArray(contents)) {
    for (const item of contents) {
      const text = (item?.parts || [])
        .map((p) => (typeof p?.text === 'string' ? p.text : ''))
        .join('\n')
        .trim();
      if (text) {
        fallback.push({
          role: item.role === 'model' ? 'assistant' : 'user',
          content: text
        });
      }
    }
  }
  return fallback;
}

export default async function handler(req, res) {
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const groqKey = (process.env.GROQ_API_KEY || '').trim();
  const secrets = [geminiKey, groqKey];

  if (req.method === 'GET') {
    return res.status(200).json({
      ok: true,
      hasGemini: Boolean(geminiKey),
      hasGroq: Boolean(groqKey)
    });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: 'Invalid JSON body' });
    }
  }

  const { contents, systemPrompt, groqMessages } = body || {};

  let geminiStatus = null;
  let geminiReason = null;
  let groqStatus = null;
  let groqReason = null;

  // 1. Primary: Gemini (tries 2.5-flash, falls back to 2.0-flash on 404)
  if (!geminiKey) {
    geminiReason = 'Not configured';
  } else if (!Array.isArray(contents) || !contents.length) {
    geminiReason = 'Missing contents';
  } else {
    const payload = { contents };
    if (typeof systemPrompt === 'string' && systemPrompt.trim()) {
      payload.systemInstruction = { parts: [{ text: systemPrompt }] };
    }
    for (const model of GEMINI_MODELS) {
      try {
        const response = await fetchWithTimeout(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': geminiKey
            },
            body: JSON.stringify(payload)
          },
          GEMINI_TIMEOUT_MS
        );
        geminiStatus = response.status;
        const data = await response.json().catch(() => null);
        if (response.ok) {
          const text = data?.candidates?.[0]?.content?.parts
            ?.map((part) => (typeof part?.text === 'string' ? part.text : ''))
            .join('\n')
            .trim();
          if (text) {
            return res.status(200).json({ text, engine: 'GEMINI' });
          }
          geminiReason = 'Empty response';
          break;
        }
        geminiReason = sanitizeReason(data?.error?.message || `HTTP ${response.status}`, secrets);
        if (response.status !== 404) break;
      } catch (error) {
        geminiReason = error?.name === 'AbortError'
          ? 'Request timed out'
          : sanitizeReason(error?.message || 'Request failed', secrets);
        break;
      }
    }
  }

  // 2. Fallback: Groq llama-3.3-70b-versatile (text-only)
  const textOnlyMessages = toTextOnlyGroqMessages(groqMessages, systemPrompt, contents);
  if (!groqKey) {
    groqReason = 'Not configured';
  } else if (!textOnlyMessages.length) {
    groqReason = 'Missing messages';
  } else {
    try {
      const response = await fetchWithTimeout(
        'https://api.groq.com/openai/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqKey}`
          },
          body: JSON.stringify({
            model: GROQ_MODEL,
            messages: textOnlyMessages
          })
        },
        GROQ_TIMEOUT_MS
      );
      groqStatus = response.status;
      const data = await response.json().catch(() => null);
      if (response.ok) {
        const text = data?.choices?.[0]?.message?.content?.trim();
        if (text) {
          return res.status(200).json({ text, engine: 'GROQ' });
        }
        groqReason = 'Empty response';
      } else {
        groqReason = sanitizeReason(data?.error?.message || `HTTP ${response.status}`, secrets);
      }
    } catch (error) {
      groqReason = error?.name === 'AbortError'
        ? 'Request timed out'
        : sanitizeReason(error?.message || 'Request failed', secrets);
    }
  }

  return res.status(502).json({
    error: 'Upstream AI providers unavailable',
    geminiStatus,
    groqStatus,
    geminiReason,
    groqReason
  });
}
