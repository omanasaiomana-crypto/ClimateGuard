import type { ZodType } from "zod";
import type { Role } from "./types";
import { mockFetch, ApiError } from "../mocks/mockApi";

import { getApiBaseUrl } from "./runtimeUrls";

export { ApiError };

const API_BASE = getApiBaseUrl();
const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === "true";

let activeRole: Role = "Operator";

export function setApiRole(role: Role) {
  activeRole = role;
}

export function getApiRole(): Role {
  return activeRole;
}

interface RequestOptions {
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

async function handleResponse<T>(
  res: Response,
  schema?: ZodType<T>,
  path?: string
): Promise<T> {
  const isJson = res.headers.get("content-type")?.includes("application/json");
  const isXml =
    res.headers.get("content-type")?.includes("application/xml") ||
    res.headers.get("content-type")?.includes("text/xml");

  if (!res.ok) {
    let detail = `Request failed with status ${res.status}`;
    try {
      if (isJson) {
        const body = await res.json();
        detail = body.detail || JSON.stringify(body);
      } else {
        detail = await res.text();
      }
    } catch {
      // ignore
    }
    throw new ApiError(res.status, detail);
  }

  let data: unknown;
  if (isXml) {
    data = await res.text();
  } else if (isJson) {
    data = await res.json();
  } else {
    data = await res.text();
  }

  if (schema) {
    const parseResult = schema.safeParse(data);
    if (!parseResult.success) {
      console.error(
        `[Zod Contract Validation Warning] Endpoint: ${path || "unknown"}:`,
        parseResult.error.format()
      );
    }
  }

  return data as T;
}

export async function apiGet<T>(
  path: string,
  schema?: ZodType<T>,
  options?: RequestOptions
): Promise<T> {
  if (USE_MOCKS) {
    const data = await mockFetch<T>(path, {
      method: "GET",
      headers: { "X-Role": activeRole, ...options?.headers },
    });
    if (schema) {
      const parseResult = schema.safeParse(data);
      if (!parseResult.success) {
        console.error(
          `[Zod Mock Contract Validation Warning] Endpoint: ${path}:`,
          parseResult.error.format()
        );
      }
    }
    return data;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method: "GET",
    headers: {
      "X-Role": activeRole,
      Accept: "application/json",
      ...options?.headers,
    },
    signal: options?.signal,
  });

  return handleResponse(res, schema, path);
}

export async function apiPost<T>(
  path: string,
  body?: unknown,
  schema?: ZodType<T>,
  options?: RequestOptions
): Promise<T> {
  if (USE_MOCKS) {
    const data = await mockFetch<T>(path, {
      method: "POST",
      body,
      headers: { "X-Role": activeRole, ...options?.headers },
    });
    if (schema) {
      const parseResult = schema.safeParse(data);
      if (!parseResult.success) {
        console.error(
          `[Zod Mock Contract Validation Warning] Endpoint: ${path}:`,
          parseResult.error.format()
        );
      }
    }
    return data;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: {
      "X-Role": activeRole,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...options?.headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: options?.signal,
  });

  return handleResponse(res, schema, path);
}

export async function apiPatch<T>(
  path: string,
  body?: unknown,
  schema?: ZodType<T>,
  options?: RequestOptions
): Promise<T> {
  if (USE_MOCKS) {
    const data = await mockFetch<T>(path, {
      method: "PATCH",
      body,
      headers: { "X-Role": activeRole, ...options?.headers },
    });
    if (schema) {
      const parseResult = schema.safeParse(data);
      if (!parseResult.success) {
        console.error(
          `[Zod Mock Contract Validation Warning] Endpoint: ${path}:`,
          parseResult.error.format()
        );
      }
    }
    return data;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method: "PATCH",
    headers: {
      "X-Role": activeRole,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...options?.headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: options?.signal,
  });

  return handleResponse(res, schema, path);
}

export async function apiPostForm<T>(
  path: string,
  formData: FormData,
  schema?: ZodType<T>,
  options?: RequestOptions
): Promise<T> {
  if (USE_MOCKS) {
    const plainObj: Record<string, unknown> = {};
    formData.forEach((val, key) => {
      plainObj[key] = val;
    });
    const data = await mockFetch<T>(path, {
      method: "POST",
      body: plainObj,
      headers: { "X-Role": activeRole, ...options?.headers },
    });
    if (schema) {
      const parseResult = schema.safeParse(data);
      if (!parseResult.success) {
        console.error(
          `[Zod Mock Contract Validation Warning] Endpoint: ${path}:`,
          parseResult.error.format()
        );
      }
    }
    return data;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: {
      "X-Role": activeRole,
      ...options?.headers,
    },
    body: formData,
    signal: options?.signal,
  });

  return handleResponse(res, schema, path);
}
