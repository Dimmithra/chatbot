/**
 * Centralized API Gateway client for all Client (UI) -> Service requests.
 *
 * When NEXT_PUBLIC_API_GATEWAY_URL is unset, requests use same-origin paths
 * (routed through the API Gateway when it fronts the UI). When set (e.g.
 * http://localhost:8080), all UI API calls are directed to that gateway URL.
 */

export function getGatewayBaseUrl(): string {
  const configured = (process.env.NEXT_PUBLIC_API_GATEWAY_URL || "").trim();
  if (!configured) return "";

  if (
    typeof window !== "undefined" &&
    !["localhost", "127.0.0.1"].includes(window.location.hostname) &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(configured)
  ) {
    return "";
  }

  return configured.replace(/\/+$/, "");
}

export function buildGatewayUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const base = getGatewayBaseUrl();
  return `${base}${normalizedPath}`;
}

export async function gatewayFetch(
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has("x-client-source")) {
    headers.set("x-client-source", "web-ui");
  }

  return fetch(buildGatewayUrl(path), {
    credentials: "include",
    ...init,
    headers,
  });
}

function jsonRequest(
  method: string,
  path: string,
  body?: unknown,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  return gatewayFetch(path, {
    ...init,
    method,
    headers,
    body:
      body === undefined
        ? init.body
        : typeof body === "string"
        ? body
        : JSON.stringify(body),
  });
}

export const apiGateway = {
  url: buildGatewayUrl,
  fetch: gatewayFetch,

  get(path: string, init?: RequestInit): Promise<Response> {
    return gatewayFetch(path, { ...init, method: "GET" });
  },

  post(path: string, body?: unknown, init?: RequestInit): Promise<Response> {
    return jsonRequest("POST", path, body, init);
  },

  put(path: string, body?: unknown, init?: RequestInit): Promise<Response> {
    return jsonRequest("PUT", path, body, init);
  },

  patch(path: string, body?: unknown, init?: RequestInit): Promise<Response> {
    return jsonRequest("PATCH", path, body, init);
  },

  delete(path: string, init?: RequestInit): Promise<Response> {
    return gatewayFetch(path, { ...init, method: "DELETE" });
  },

  sendBeacon(path: string, payload: unknown): void {
    const url = buildGatewayUrl(path);
    const body = JSON.stringify(payload);
    if (typeof navigator !== "undefined" && navigator.sendBeacon) {
      const blob = new Blob([body], { type: "application/json" });
      navigator.sendBeacon(url, blob);
      return;
    }
    void gatewayFetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    });
  },
};

