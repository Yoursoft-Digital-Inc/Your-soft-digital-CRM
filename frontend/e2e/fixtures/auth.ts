import { test as base, expect, type Page } from "@playwright/test";

import { AppShellPage } from "../page-objects/app-shell-page";
import { LoginPage } from "../page-objects/login-page";
import { getE2EEnv, hasE2ELoginEnv } from "../utils/env";
import { ErrorCollector } from "../utils/runtime-issues";

export const AUTH_FILE = "e2e/.auth/user.json";

export interface AuthenticatedFixtures {
  appShell: AppShellPage;
  errorCollector: ErrorCollector;
}

export const test = base.extend<AuthenticatedFixtures>({
  storageState: AUTH_FILE,

  appShell: async ({ page }, runFixture) => {
    await runFixture(new AppShellPage(page));
  },

  errorCollector: async ({ page }, runFixture) => {
    const collector = new ErrorCollector(page);
    collector.bind();
    await runFixture(collector);
  },
});

export { expect };

interface AuthPayload {
  success?: boolean;
  message?: string;
  data?: {
    token?: string;
    tokens?: {
      accessToken?: string;
      refreshToken?: string;
    };
    user?: unknown;
    employee?: unknown;
    tenant?: Record<string, unknown>;
    permissions?: unknown;
    sidebarModules?: unknown;
  };
}

export async function loginAndPersistState(page: Page): Promise<void> {
  base.skip(!hasE2ELoginEnv(), "Set E2E_LOGIN_EMAIL and E2E_LOGIN_PASSWORD to run authenticated CRM coverage.");

  const env = getE2EEnv();
  const loginPage = new LoginPage(page);
  const appShell = new AppShellPage(page);

  try {
    await loginPage.login(env.email, env.password);
    await loginPage.expectLoggedIn();
  } catch {
    await seedAuthenticatedStorageFromApi(page, env);
  }

  await appShell.waitForShell();
  await page.context().storageState({ path: AUTH_FILE });
}

async function seedAuthenticatedStorageFromApi(
  page: Page,
  env: ReturnType<typeof getE2EEnv>,
): Promise<void> {
  const response = await fetch(`${env.apiBaseUrl}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: env.email.toLowerCase(),
      password: env.password,
    }),
  });

  const payload = (await response.json()) as AuthPayload;
  const accessToken = payload.data?.tokens?.accessToken || payload.data?.token;

  if (!response.ok || !payload.success || !accessToken) {
    throw new Error(payload.message || `API login failed with HTTP ${response.status}`);
  }

  await page.goto("/login", { waitUntil: "commit" });
  await page.evaluate((auth) => {
    const tenant = auth.tenant || {};
    const allFeatures = [
      "calendar",
      "tasks",
      "leads",
      "clients",
      "finance",
      "letterbox",
      "support",
      "chat",
      "projects",
      "kanban",
      "timeTracking",
      "files",
      "team",
      "roofEstimator",
      "analytics",
      "reports",
      "aiAssistant",
    ];
    const tenantFeatures = Array.isArray(tenant.enabledFeatures) ? tenant.enabledFeatures : allFeatures;

    localStorage.setItem("accessToken", auth.accessToken);
    localStorage.setItem("token", auth.accessToken);
    if (auth.refreshToken) localStorage.setItem("refreshToken", auth.refreshToken);
    localStorage.setItem("user", JSON.stringify(auth.user ?? null));
    localStorage.setItem("employee", JSON.stringify(auth.employee ?? null));
    localStorage.setItem("tenant", JSON.stringify(tenant));
    localStorage.setItem("permissions", JSON.stringify(auth.permissions ?? []));
    localStorage.setItem("sidebarModules", JSON.stringify(auth.sidebarModules ?? []));
    localStorage.setItem("availableFeatures", JSON.stringify(tenantFeatures));
    localStorage.setItem("enabledFeatures", JSON.stringify(tenantFeatures));
    localStorage.setItem("onboardingCompleted", tenant.onboardingCompleted === false ? "false" : "true");
  }, {
    accessToken,
    refreshToken: payload.data?.tokens?.refreshToken,
    user: payload.data?.user,
    employee: payload.data?.employee,
    tenant: payload.data?.tenant,
    permissions: payload.data?.permissions,
    sidebarModules: payload.data?.sidebarModules,
  });

  await page.goto("/dashboard", { waitUntil: "commit" });
}
