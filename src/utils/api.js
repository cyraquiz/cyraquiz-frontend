import { resolveServerUrl } from "./url";

const BASE = resolveServerUrl();

let warmUpTriggered = false;

export function warmUpBackend() {
  if (warmUpTriggered || typeof window === "undefined" || !BASE) return;
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(BASE);
  if (isLocal) return;
  warmUpTriggered = true;

  const ping = () => {
    fetch(`${BASE}/health`, { method: "GET", keepalive: true }).catch(() => {});
  };

  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(ping, { timeout: 1500 });
  } else {
    window.setTimeout(ping, 400);
  }
}

export function getToken() {
  return sessionStorage.getItem("token");
}

export async function apiFetch(path, options = {}) {
  const token = getToken();
  const { headers: extraHeaders, ...rest } = options;
  const headers = {
    "Content-Type": "application/json",
    ...(token ? { token } : {}),
    ...extraHeaders,
  };
  const response = await fetch(`${BASE}${path}`, { ...rest, headers });
  if ((response.status === 401 || response.status === 403) && token) {
    window.dispatchEvent(new CustomEvent("auth:expired"));
  }
  return response;
}

export async function apiUpload(path, formData) {
  const token = getToken();
  const headers = token ? { token } : {};
  return fetch(`${BASE}${path}`, { method: "POST", headers, body: formData });
}
