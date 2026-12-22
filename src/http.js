// Retry only with the original ID and timestamp, including after a lost response.
export async function postProductEvent(endpoint, payload, onFailure) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await postJson(endpoint, payload);
    } catch (error) {
      if (attempt || (error.status && error.status < 500 && error.status !== 408)) {
        onFailure?.(error);
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 350));
    }
  }
}

export async function postJson(endpoint, body) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(payload.error || `Endpoint returned HTTP ${response.status}.`);
    error.status = response.status;
    throw error;
  }

  return payload;
}

export async function fetchJson(endpoint, options) {
  const response = await fetch(endpoint, options);
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(payload.error || `Endpoint returned HTTP ${response.status}.`);
    error.status = response.status;
    throw error;
  }

  return payload;
}
