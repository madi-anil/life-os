export async function fetchServerHealth() {
  const res = await fetch('/api/health');
  if (!res.ok) throw new Error(`Health check failed (${res.status})`);
  return await res.json();
}

export async function analyzeDocument(file, text, prompt) {
  let content = String(text || '');
  let filename = 'Inline Note';
  if (file) {
    filename = file.name || 'Document';
    const isTextLike =
      file.type.startsWith('text/') ||
      /\.(txt|md|csv|json|log)$/i.test(filename);
    if (!isTextLike) {
      throw new Error(
        'Upload TXT, MD, CSV, or paste document text directly (binary PDF/DOCX requires server upload).',
      );
    }
    content = await file.text();
  }

  const res = await fetch('/api/ai/analyze-doc', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: content, prompt }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Document analysis failed (${res.status})`);
  return {
    analysis: data.analysis || '',
    model: data.model || 'gemini-helium',
    filename: data.filename || filename,
  };
}

export async function runDecisionTriage(text) {
  const res = await fetch('/api/ai/decide', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Decision triage failed (${res.status})`);
  return data;
}

export async function runSemanticSearch(query, documents) {
  const res = await fetch('/api/ai/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, documents }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Semantic search failed (${res.status})`);
  return data.results || [];
}

export async function synthesizeSpeechWav(text, voice, expressive) {
  const res = await fetch('/api/ai/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voice, expressive }),
  });
  if (!res.ok) {
    let message = `TTS failed (${res.status})`;
    try {
      const errData = await res.json();
      if (errData.error) message = errData.error;
    } catch {
      // ignore json parse error
    }
    throw new Error(message);
  }
  return await res.blob();
}

export async function fetchAuditLogsFromServer(limit, offset, moderatorToken = '') {
  const headers = moderatorToken ? { Authorization: `Bearer ${moderatorToken}` } : {};
  const res = await fetch(
    `/api/moderator/circle-audit-logs?limit=${encodeURIComponent(String(limit))}&offset=${encodeURIComponent(String(offset))}`,
    { headers },
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Audit fetch failed (${res.status})`);
  return { items: data.items || [], total: data.total || 0 };
}

export async function generateMorningBrief(input) {
  const res = await fetch('/api/ai/morning-brief', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Morning Brief failed (${res.status})`);
  return {
    model: data.model || 'gemini-helium',
    cards: Array.isArray(data.cards) ? data.cards : [],
  };
}
