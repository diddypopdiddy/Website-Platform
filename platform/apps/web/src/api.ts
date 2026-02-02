export type ApiError = {
  error: string;
  message?: string;
};

export async function apiJson<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    },
    credentials: "include"
  });

  const text = await res.text();
  const data = text ? (JSON.parse(text) as unknown) : null;

  if (!res.ok) {
    const err = (data && typeof data === "object" ? (data as ApiError) : null) ?? { error: "request_failed" };
    const e = new Error(err.error);
    (e as any).status = res.status;
    (e as any).data = err;
    throw e;
  }

  return data as T;
}

