export interface ApiErrorPayload {
  success: false;
  error?: {
    code?: string;
    message?: string;
  };
}

interface ApiSuccess<T> {
  success: true;
  data: T;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

let accessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

function csrfToken() {
  return document.cookie
    .split("; ")
    .find((entry) => entry.startsWith("laundryku_csrf="))
    ?.split("=")[1] ?? null;
}

async function refreshAccessToken() {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    const token = csrfToken();
    const response = await fetch("/api/v1/auth/refresh", {
      method: "POST",
      credentials: "include",
      headers: token ? { "X-CSRF-Token": token } : {}
    });
    if (!response.ok) {
      const hadSession = accessToken !== null;
      accessToken = null;
      if (hadSession) {
        window.dispatchEvent(new Event("laundryku:session-expired"));
      }
      return null;
    }
    const body = await response.json() as ApiSuccess<{ accessToken: string }>;
    accessToken = body.data.accessToken;
    return accessToken;
  })().finally(() => {
    refreshPromise = null;
  });
  return refreshPromise;
}

async function send<T>(path: string, init: RequestInit, retryUnauthorized: boolean): Promise<T> {
  const headers = new Headers(init.headers);
  const method = (init.method ?? "GET").toUpperCase();
  const csrf = csrfToken();
  if (method !== "GET" && method !== "HEAD" && csrf) {
    headers.set("X-CSRF-Token", csrf);
  }
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  const response = await fetch(path, {
    ...init,
    method,
    credentials: "include",
    headers
  });

  if (response.status === 401 && retryUnauthorized) {
    const replacement = await refreshAccessToken();
    if (replacement) {
      return send<T>(path, init, false);
    }
  }

  if (response.status === 204) return undefined as T;
  const body = await response.json() as ApiSuccess<T> | ApiErrorPayload;
  if (!response.ok || !body.success) {
    const apiError = body.success ? undefined : body.error;
    throw new ApiError(
      apiError?.message ?? "Permintaan gagal. Silakan coba kembali.",
      response.status,
      apiError?.code
    );
  }
  return body.data;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const publicAuthPaths = [
    "/api/v1/auth/login",
    "/api/v1/auth/register-company",
    "/api/v1/auth/refresh",
    "/api/v1/auth/password-recovery/request",
    "/api/v1/auth/password-recovery/reset"
  ];
  if (!accessToken && !publicAuthPaths.includes(path)) {
    await refreshAccessToken();
  }
  return send<T>(path, init, true);
}

export function apiGet<T>(path: string): Promise<T> {
  return apiRequest<T>(path);
}

export function apiPost<T>(path: string, data?: unknown): Promise<T> {
  return apiRequest<T>(path, {
    method: "POST",
    headers: data === undefined ? undefined : { "Content-Type": "application/json" },
    body: data === undefined ? undefined : JSON.stringify(data)
  });
}

export function apiPatch<T>(path: string, data: unknown): Promise<T> {
  return apiRequest<T>(path, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
  });
}
