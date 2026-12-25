export class ApiError extends Error {
  constructor(status, message, errors = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
  }
}

let inFlightSlowCount = 0;
const slowListeners = new Set();

function notifySlow() {
  const isSlow = inFlightSlowCount > 0;
  for (const listener of slowListeners) listener(isSlow);
}

export function subscribeSlowServer(listener) {
  slowListeners.add(listener);
  return () => slowListeners.delete(listener);
}

export async function apiRequest(path, { method = 'GET', body, signal, headers } = {}) {
  let slowTimer;
  let markedSlow = false;

  const isHealthCheck = path.startsWith('/health') || path.startsWith('/api/health');
  if (!isHealthCheck) {
    slowTimer = setTimeout(() => {
      markedSlow = true;
      inFlightSlowCount += 1;
      notifySlow();
    }, 2500);
  }

  try {
    const response = await fetch(path, {
      method,
      credentials: 'include',
      signal,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    if (response.status === 204) {
      return null;
    }

    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const data = isJson ? await response.json() : await response.text();

    if (!response.ok) {
      if (isJson && data && typeof data === 'object') {
        const message =
          data.error ||
          (data.errors ? Object.values(data.errors)[0] : null) ||
          `Request failed (${response.status})`;
        throw new ApiError(response.status, message, data.errors || null);
      }
      throw new ApiError(response.status, `Request failed (${response.status})`);
    }

    return data;
  } finally {
    if (slowTimer) clearTimeout(slowTimer);
    if (markedSlow) {
      inFlightSlowCount = Math.max(0, inFlightSlowCount - 1);
      notifySlow();
    }
  }
}

export async function apiDownload(path, fallbackFilename) {
  const response = await fetch(path, { credentials: 'include' });
  if (!response.ok) {
    throw new ApiError(response.status, `Download failed (${response.status})`);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fallbackFilename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function uploadToCloudinary(sig, file) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('api_key', sig.apiKey);
  formData.append('timestamp', String(sig.timestamp));
  formData.append('signature', sig.signature);
  formData.append('folder', sig.folder);
  formData.append('allowed_formats', sig.allowedFormats);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`, {
    method: 'POST',
    body: formData,
    signal: AbortSignal.timeout(30000),
  });

  if (!res.ok) {
    throw new Error('Upload to Cloudinary failed');
  }
  return res.json();
}

export const api = {
  get: (path, opts) => apiRequest(path, { ...opts, method: 'GET' }),
  post: (path, body, opts) => apiRequest(path, { ...opts, method: 'POST', body }),
  put: (path, body, opts) => apiRequest(path, { ...opts, method: 'PUT', body }),
  patch: (path, body, opts) => apiRequest(path, { ...opts, method: 'PATCH', body }),
  del: (path, opts) => apiRequest(path, { ...opts, method: 'DELETE' }),
  download: apiDownload,
  uploadToCloudinary,
};
