// API configuration and a small fetch wrapper.
//
// NEXT_PUBLIC_USE_MOCK_DATA=false  -> call the backend at NEXT_PUBLIC_API_URL
// anything else (default)          -> serve the mock JSON in /data

export const USE_MOCK_DATA = process.env.NEXT_PUBLIC_USE_MOCK_DATA !== "false";

// Modules already served by the backend while the rest stay on mock data,
// e.g. NEXT_PUBLIC_LIVE_APIS=employees
const LIVE_APIS = (process.env.NEXT_PUBLIC_LIVE_APIS ?? "")
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);

/** True when this module should call the backend. */
export const isLive = (module: "employees") =>
  !USE_MOCK_DATA || LIVE_APIS.includes(module);
export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function apiRequest<T>(
  path: string,
  options: { method?: string; body?: unknown } = {}
): Promise<T> {
  if (!API_BASE_URL) {
    throw new ApiError(0, "Backend API URL is not configured.");
  }

  const token =
    typeof window !== "undefined" ? localStorage.getItem("access_token") : null;

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "Unable to reach the server. Please check your connection.");
  }

  // Session expired or token rejected: sign out and go to the login page.
  if (response.status === 401 && typeof window !== "undefined") {
    localStorage.removeItem("access_token");
    localStorage.removeItem("user");
    window.location.href = "/login";
    throw new ApiError(401, "Your session has expired. Please sign in again.");
  }

  if (!response.ok) {
    // FastAPI sends errors as {"detail": "..."}; show that message when present.
    const text = await response.text().catch(() => "");
    let message = text || response.statusText;
    try {
      const parsed = JSON.parse(text);
      if (typeof parsed.detail === "string") {
        message = parsed.detail;
      } else if (Array.isArray(parsed.detail)) {
        // FastAPI validation errors: [{loc: ["body","email"], msg: "..."}]
        message = parsed.detail
          .map((item: { loc?: string[]; msg?: string }) =>
            `${item.loc?.[item.loc.length - 1] ?? "field"}: ${(item.msg ?? "").replace(/^Value error, /, "")}`
          )
          .join("; ");
      }
    } catch {
      // not JSON: keep the raw text
    }
    throw new ApiError(response.status, message);
  }

  return response.status === 204
    ? (undefined as T)
    : ((await response.json()) as T);
}

/** GET a file (e.g. an Excel export) from the backend as a Blob. */
export async function apiDownload(path: string): Promise<Blob> {
  if (!API_BASE_URL) {
    throw new ApiError(0, "Backend API URL is not configured.");
  }
  const token =
    typeof window !== "undefined" ? localStorage.getItem("access_token") : null;

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  } catch {
    throw new ApiError(0, "Unable to reach the server. Please check your connection.");
  }
  if (response.status === 401 && typeof window !== "undefined") {
    localStorage.removeItem("access_token");
    localStorage.removeItem("user");
    window.location.href = "/login";
    throw new ApiError(401, "Your session has expired. Please sign in again.");
  }
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    let message = text || response.statusText;
    try {
      const parsed = JSON.parse(text);
      if (typeof parsed.detail === "string") message = parsed.detail;
    } catch {
      // not JSON
    }
    throw new ApiError(response.status, message);
  }
  return response.blob();
}
