export async function apiRequest<T = Record<string, unknown>>(
  url: string,
  options?: RequestInit
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const response = await fetch(url, {
      ...options,
      headers: {
        ...(options?.body && !(options.body instanceof FormData)
          ? { "content-type": "application/json" }
          : {}),
        ...(options?.headers || {}),
      },
    });
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      return { ok: false, error: String(data.error || `请求失败 (${response.status})`) };
    }
    return { ok: true, data: data as T };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "网络请求失败" };
  }
}

export async function toggleFavorite(questionId: string) {
  return apiRequest<{ favorite: boolean }>("/api/favorites", {
    method: "POST",
    body: JSON.stringify({ questionId }),
  });
}

export async function submitReport(questionId: string, reason: string) {
  return apiRequest("/api/reports", {
    method: "POST",
    body: JSON.stringify({ questionId, reason }),
  });
}
