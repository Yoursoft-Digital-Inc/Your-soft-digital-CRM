import { toast } from "@/hooks/use-toast";

export const BLOCKED_MESSAGE = "This action is disabled in demo mode. Start a free trial to use it with your real customers.";

export function isDemoPath(pathname: string): boolean {
  return pathname === "/demo" || pathname.startsWith("/demo/");
}

export function showDemoBlockedToast(title = "Demo mode") {
  toast({
    title,
    description: BLOCKED_MESSAGE,
    variant: "destructive",
  });
}

const DEMO_FETCH_GUARD_KEY = "__zodoDemoFetchGuardInstalled";

function isApiRequest(input: RequestInfo | URL): boolean {
  try {
    const rawUrl = input instanceof Request ? input.url : input.toString();
    const url = new URL(rawUrl, window.location.origin);
    return url.pathname === "/api" || url.pathname.startsWith("/api/");
  } catch {
    return false;
  }
}

function requestMethod(input: RequestInfo | URL, init?: RequestInit): string {
  if (init?.method) return init.method.toUpperCase();
  if (input instanceof Request) return input.method.toUpperCase();
  return "GET";
}

/**
 * Last-resort network isolation for public demo routes. Demo pages should use
 * local sample state, but this prevents a missed fetch call from ever reaching
 * a production API host.
 */
export function installDemoFetchGuard(): void {
  if (typeof window === "undefined" || typeof window.fetch !== "function") return;

  const guardedWindow = window as typeof window & Record<string, unknown>;
  if (guardedWindow[DEMO_FETCH_GUARD_KEY]) return;
  guardedWindow[DEMO_FETCH_GUARD_KEY] = true;

  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    if (!isDemoPath(window.location.pathname) || !isApiRequest(input)) {
      return nativeFetch(input, init);
    }

    const method = requestMethod(input, init);
    if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
      showDemoBlockedToast("Demo action blocked");
      throw new Error(BLOCKED_MESSAGE);
    }

    return new Response(JSON.stringify({
      success: true,
      data: [],
      meta: { page: 1, limit: 0, total: 0, totalPages: 0 },
      demo: true,
      message: "Sample data only",
    }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "X-Zodo-Demo-Response": "true",
      },
    });
  };
}
