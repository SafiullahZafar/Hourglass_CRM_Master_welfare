export class ApiError extends Error {
  code: string;
  fieldErrors?: Record<string, string[]>;
  status: number;
  constructor(status: number, code: string, message: string, fieldErrors?: Record<string, string[]>) {
    super(message);
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

function readCsrfCookie(): string {
  const match = document.cookie.match(/(?:^|; )hg_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);
  if (init.body) headers.set("Content-Type", "application/json");
  if (method !== "GET") {
    const csrf = readCsrfCookie();
    if (csrf) headers.set("x-csrf-token", csrf);
  }
  const res = await fetch(`/api${path}`, { ...init, headers, credentials: "include" });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const err = json?.error ?? { code: "UNKNOWN", message: "Request failed" };
    throw new ApiError(res.status, err.code, err.message, err.fieldErrors);
  }
  return json.data as T;
}
