const API_BASE = process.env.NEXT_PUBLIC_API_URL;

export function apiUrl(path: string) {
  if (!API_BASE) {
    throw new Error("NEXT_PUBLIC_API_URL não está configurada");
  }

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${API_BASE.replace(/\/$/, "")}${normalizedPath}`;
  if (typeof window === "undefined" ||
      /^\/respostas(?:\/|$)/.test(window.location.pathname) ||
      !/^\/(centros|regionais|summaries|answers|dashboard-projections)(?:\/|\?|$)/.test(normalizedPath)) {
    return url;
  }

  try {
    const session = JSON.parse(window.localStorage.getItem("user") || "null");
    if (Array.isArray(session?.groups) && session.groups.includes("admin")) {
      const requestUrl = new URL(url);
      requestUrl.searchParams.set("includeTest", "true");
      return requestUrl.toString();
    }
  } catch {
    return url;
  }
  return url;
}

export async function apiFetch(path: string, options?: RequestInit) {
  const url = apiUrl(path);
  return fetch(url, options);
}
