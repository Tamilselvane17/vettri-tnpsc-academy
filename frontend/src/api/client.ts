const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, "") || "/api/v1";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem("tnpsc_access_token");
}

export function setStoredTokens(accessToken: string, refreshToken: string) {
  localStorage.setItem("tnpsc_access_token", accessToken);
  localStorage.setItem("tnpsc_refresh_token", refreshToken);
}

export function clearStoredTokens() {
  localStorage.removeItem("tnpsc_access_token");
  localStorage.removeItem("tnpsc_refresh_token");
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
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

  if (response.status === 204) {
    return undefined as T;
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(data.detail || "கோரிக்கை தோல்வியடைந்தது.", response.status);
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
          reject(new ApiError(parsed.detail || "பதிவேற்றம் தோல்வியடைந்தது.", xhr.status));
        }
      } catch {
        reject(new ApiError("பதிலைப் படிக்க முடியவில்லை.", xhr.status));
      }
    };

    xhr.onerror = () => reject(new ApiError("பிணையப் பிழை ஏற்பட்டது.", 0));
    xhr.send(formData);
  });
}

export async function fetchAuthorizedPdfBlobUrl(path: string): Promise<string> {
  const token = getStoredToken();
  const response = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    throw new ApiError("PDF கோப்பைத் திறக்க முடியவில்லை.", response.status);
  }
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}
