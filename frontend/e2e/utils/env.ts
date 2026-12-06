export interface E2EEnvConfig {
  baseUrl: string;
  email: string;
  password: string;
  apiBaseUrl: string;
}

const DEFAULT_BASE_URL = "http://127.0.0.1:4173";
const DEFAULT_API_BASE_URL = "https://api.zodo.ca/api/v1";

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

export function getE2EEnv(): E2EEnvConfig {
  return {
    baseUrl: trimTrailingSlash(process.env.E2E_BASE_URL || process.env.PLAYWRIGHT_BASE_URL || DEFAULT_BASE_URL),
    email: process.env.E2E_LOGIN_EMAIL?.trim() || "",
    password: process.env.E2E_LOGIN_PASSWORD?.trim() || "",
    apiBaseUrl: trimTrailingSlash(process.env.E2E_API_BASE_URL || DEFAULT_API_BASE_URL),
  };
}

export function hasE2ELoginEnv(): boolean {
  const config = getE2EEnv();
  return Boolean(config.email && config.password);
}
