// Cliente HTTP central. Injeta o Bearer token e padroniza o tratamento de erros,
// espelhando os envelopes { message, data } / { error, message } do backend.

const BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080/api/v1";

const TOKEN_KEY = "monday.token";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

interface ApiSuccess<T> {
  message: string;
  data: T;
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  // 401 → sessão expirada: limpa o token e redireciona para login.
  if (res.status === 401) {
    setToken(null);
    if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
      window.location.replace("/login");
    }
  }

  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    /* respostas sem corpo */
  }

  if (!res.ok) {
    const err = json as { error?: string; message?: string } | null;
    throw new ApiError(
      err?.error ?? "error",
      err?.message ?? "Erro inesperado",
      res.status,
    );
  }

  return (json as ApiSuccess<T>)?.data;
}

// upload envia multipart/form-data (campo "file"). Não define Content-Type:
// o browser cuida do boundary automaticamente.
async function upload<T>(path: string, file: File): Promise<T> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const form = new FormData();
  form.append("file", file);

  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers,
    body: form,
  });

  if (res.status === 401) {
    setToken(null);
    if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
      window.location.replace("/login");
    }
  }

  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    /* respostas sem corpo */
  }

  if (!res.ok) {
    const err = json as { error?: string; message?: string } | null;
    throw new ApiError(
      err?.error ?? "error",
      err?.message ?? "Erro inesperado",
      res.status,
    );
  }

  return (json as ApiSuccess<T>)?.data;
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body),
  put: <T>(path: string, body?: unknown) => request<T>("PUT", path, body),
  patch: <T>(path: string, body?: unknown) => request<T>("PATCH", path, body),
  del: <T>(path: string) => request<T>("DELETE", path),
  upload: <T>(path: string, file: File) => upload<T>(path, file),
};

// publicRequest é usado pelas rotas públicas (formulário compartilhado): nunca
// envia o Bearer nem redireciona para /login no 401 (senha incorreta → 401 válido).
async function publicRequest<T>(
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  // Se o visitante estiver logado, envia o token (necessário p/ formulários com
  // "Exigir login"). Não redireciona no 401 — senha/login errados são respostas válidas.
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    /* respostas sem corpo */
  }

  if (!res.ok) {
    const err = json as { error?: string; message?: string } | null;
    throw new ApiError(err?.error ?? "error", err?.message ?? "Erro inesperado", res.status);
  }

  return (json as ApiSuccess<T>)?.data;
}

export const publicApi = {
  get: <T>(path: string) => publicRequest<T>("GET", path),
  post: <T>(path: string, body?: unknown) => publicRequest<T>("POST", path, body),
  // Upload pela rota pública: exige o token do form (header X-Form-Token).
  // Envia multipart/form-data com campo "file"; não envia Content-Type (boundary automático).
  upload: <T>(path: string, file: File, formToken: string) => publicUpload<T>(path, file, formToken),
};

// publicUpload é a versão pública de api.upload. O handler backend identifica a
// conta via token do form (header X-Form-Token). Visitante logado na conta certa
// também passa — o handler valida.
async function publicUpload<T>(path: string, file: File, formToken: string): Promise<T> {
  const headers: Record<string, string> = { "X-Form-Token": formToken };
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const form = new FormData();
  form.append("file", file);

  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers,
    body: form,
  });

  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    /* respostas sem corpo */
  }

  if (!res.ok) {
    const err = json as { error?: string; message?: string } | null;
    throw new ApiError(err?.error ?? "error", err?.message ?? "Erro inesperado", res.status);
  }

  return (json as ApiSuccess<T>)?.data;
}
