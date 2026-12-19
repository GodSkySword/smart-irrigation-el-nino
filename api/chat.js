const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

function setCors(req, res) {
  const origin = req.headers.origin;
  const host = req.headers.host;
  const vercelOrigin = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null;
  const allowedOrigins = new Set([
    vercelOrigin,
    host ? `https://${host}` : null,
    host ? `http://${host}` : null,
    'https://smart-irrigation-el-nino.vercel.app'
  ].filter(Boolean));

  res.setHeader('Vary', 'Origin');
  if (!origin) return true;
  if (!allowedOrigins.has(origin)) return false;

  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  return true;
}

function stripBinaryImageData(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+/gi, '[image omitted]')
    .replace(/\b[A-Za-z0-9+/]{256,}={0,2}\b/g, '[binary data omitted]');
}

function sanitizeGroqMessages(messages) {
  if (!Array.isArray(messages)) return [];
  return messages
    .filter((message) => message && ['system', 'user', 'assistant'].includes(message.role))
    .map((message) => {
      const content = typeof message.content === 'string'
        ? stripBinaryImageData(message.content)
        : Array.isArray(message.content)
        ? message.content
          .filter((part) => part && typeof part.text === 'string')
          .map((part) => stripBinaryImageData(part.text))
          .join('\n')
        : '';
      return { role: message.role, content };
    })
    .filter((message) => message.content.trim());
}

async function postJson(url, body, headers = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    return await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: controller.signal
    });
  } finally {
    clearTimeout(timeout);
  }
}

async function geminiReply(contents, systemPrompt, debug) {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    debug.geminiStatus = 'NOT_CONFIGURED';
    debug.geminiError = 'Not configured';
    return null;
  }
  try {
    const response = await postJson(
      `${GEMINI_URL}?key=${encodeURIComponent(key)}`,
      { systemInstruction: { parts: [{ text: systemPrompt }] }, contents }
    );
    debug.geminiStatus = response.status;
    if (!response.ok) {
      debug.geminiError = `HTTP ${response.status}`;
      return null;
    }
    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts
      ?.map((part) => part.text || '')
      .join('\n')
      .trim();
    if (!text) {
      debug.geminiError = 'Empty response';
      return null;
    }
    return text ? { text, engine: 'GEMINI' } : null;
  } catch (error) {
    debug.geminiStatus = error?.name === 'AbortError' ? 'TIMEOUT' : 'ERROR';
    debug.geminiError = error?.name === 'AbortError' ? 'Request timed out' : 'Request failed';
    return null;
  }
}

async function groqReply(messages, debug) {
  const key = process.env.GROQ_API_KEY?.trim();
  if (!key) {
    debug.groqStatus = 'NOT_CONFIGURED';
    debug.groqError = 'Not configured';
    return null;
  }
  try {
    const response = await postJson(
      GROQ_URL,
      { model: 'llama-3.3-70b-versatile', messages: sanitizeGroqMessages(messages) },
      { Authorization: `Bearer ${key}` }
    );
    debug.groqStatus = response.status;
    if (!response.ok) {
      debug.groqError = `HTTP ${response.status}`;
      return null;
    }
    const data = await response.json();
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) {
      debug.groqError = 'Empty response';
      return null;
    }
    return text ? { text, engine: 'GROQ' } : null;
  } catch (error) {
    debug.groqStatus = error?.name === 'AbortError' ? 'TIMEOUT' : 'ERROR';
    debug.groqError = error?.name === 'AbortError' ? 'Request timed out' : 'Request failed';
    return null;
  }
}

module.exports = async function handler(req, res) {
  if (!setCors(req, res)) {
    return res.status(403).json({ error: 'CORS_ORIGIN_DENIED' });
  }
  if (req.method === 'GET') {
    return res.status(200).json({
      ok: true,
      hasGemini: Boolean(process.env.GEMINI_API_KEY),
      hasGroq: Boolean(process.env.GROQ_API_KEY)
    });
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: 'INVALID_REQUEST' });
    }
  }
  if (
    !body
    || !Array.isArray(body.contents)
    || typeof body.systemPrompt !== 'string'
    || !Array.isArray(body.groqMessages)
  ) {
    return res.status(400).json({ error: 'INVALID_REQUEST' });
  }

  const debug = {
    geminiStatus: null,
    groqStatus: null,
    geminiError: null,
    groqError: null
  };
  const gemini = await geminiReply(body.contents, body.systemPrompt, debug);
  if (gemini) return res.status(200).json(gemini);

  const groq = await groqReply(body.groqMessages, debug);
  if (groq) return res.status(200).json(groq);

  return res.status(502).json({ error: 'AI_UNAVAILABLE', debug });
};
