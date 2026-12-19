const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, "") || "/api/v1";

export class ApiError extends Error {
  status: number;
  requires2FA: boolean;
  constructor(message: string, status: number, requires2FA = false) {
    super(message);
    this.status = status;
    this.requires2FA = requires2FA;
  }
}

function extractApiErrorMessage(detail: unknown, fallback: string): string {
  if (typeof detail === "string" && detail.trim()) {
    return detail.replace(/^Value error,\s*/i, "");
  }
  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object" && "msg" in item) {
          return String((item as { msg: unknown }).msg).replace(/^Value error,\s*/i, "");
        }
        return "";
      })
      .filter(Boolean);
    if (messages.length > 0) return messages.join(" ");
  }
  if (detail && typeof detail === "object" && "msg" in detail) {
    return String((detail as { msg: unknown }).msg).replace(/^Value error,\s*/i, "");
  }
  return fallback;
}

export function getStoredToken(): string | null {
  return localStorage.getItem("tnpsc_access_token");
}

export function getStoredRefreshToken(): string | null {
  return localStorage.getItem("tnpsc_refresh_token");
}

export function setStoredTokens(accessToken: string, refreshToken: string) {
  localStorage.setItem("tnpsc_access_token", accessToken);
  localStorage.setItem("tnpsc_refresh_token", refreshToken);
}

export function clearStoredTokens() {
  localStorage.removeItem("tnpsc_access_token");
  localStorage.removeItem("tnpsc_refresh_token");
}

let refreshInFlight: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;
  const refreshToken = getStoredRefreshToken();
  if (!refreshToken) return null;

  refreshInFlight = (async () => {
    try {
      const response = await fetch(`${API_BASE}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      if (!response.ok) {
        clearStoredTokens();
        return null;
      }
      const data = await response.json();
      if (data.access_token && data.refresh_token) {
        setStoredTokens(data.access_token, data.refresh_token);
        return data.access_token as string;
      }
      return null;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

const SKIP_REFRESH_PATHS = new Set(["/auth/login", "/auth/register", "/auth/refresh"]);

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  allowRetry = true
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (response.status === 401 && allowRetry && !SKIP_REFRESH_PATHS.has(path)) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      return apiRequest<T>(path, options, false);
    }
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const requires2FA = response.headers.get("X-2FA-Required") === "true";
    throw new ApiError(
      extractApiErrorMessage(data.detail, "கோரிக்கை தோல்வியடைந்தது."),
      response.status,
      requires2FA
    );
  }
  return data as T;
}

export function uploadWithProgress<T>(
  path: string,
  formData: FormData,
  method: "POST" | "PUT",
  onProgress: (percent: number) => void
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, `${API_BASE}${path}`);
    const token = getStoredToken();
    if (token) {
      xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      try {
        const parsed = xhr.responseText ? JSON.parse(xhr.responseText) : {};
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed as T);
        } else {
          reject(new ApiError(extractApiErrorMessage(parsed.detail, "பதிவேற்றம் தோல்வியடைந்தது."), xhr.status));
        }
      } catch {
        reject(new ApiError("பதிலைப் படிக்க முடியவில்லை.", xhr.status));
      }
    };

    xhr.onerror = () => reject(new ApiError("பிணையப் பிழை ஏற்பட்டது.", 0));
    xhr.send(formData);
  });
}

export async function fetchAuthorizedPdfBlobUrl(path: string, allowRetry = true): Promise<string> {
  const token = getStoredToken();
  const response = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (response.status === 401 && allowRetry) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      return fetchAuthorizedPdfBlobUrl(path, false);
    }
  }
  if (!response.ok) {
    throw new ApiError("ஆவணத்தைத் திறக்க முடியவில்லை.", response.status);
  }
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}
