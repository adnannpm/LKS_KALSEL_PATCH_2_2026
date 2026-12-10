const base = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');

export async function api(path, { token, method = 'GET', body, query, signal, paginated = false } = {}) {
  const params = new URLSearchParams(Object.entries(query ?? {}).filter(([, value]) => value !== ''));
  const response = await fetch(base + path + (params.size ? '?' + params : ''), {
    method,
    signal,
    headers: {
      Accept: 'application/json',
      ...(body && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.message || 'Permintaan gagal. Coba lagi.');
    error.fields = payload.errors ?? {};
    error.status = response.status;
    throw error;
  }
  return paginated ? payload : payload.data ?? null;
}

export function formatMoney(amount, code) {
  return code + ' ' + new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(amount);
}

export function formatDate(date) {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(date));
}

export function today() {
  const date = new Date();
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((value) => String(value).padStart(2, '0')).join('-');
}
