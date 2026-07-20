export interface E2EEnvConfig {
  email: string;
  password: string;
  apiBaseUrl: string;
}

const DEFAULT_API_BASE_URL = "https://api.zodo.ca/api/v1";

export function getE2EEnv(): E2EEnvConfig {
  return {
    email: process.env.E2E_LOGIN_EMAIL?.trim() || "",
    password: process.env.E2E_LOGIN_PASSWORD?.trim() || "",
    apiBaseUrl: (process.env.E2E_API_BASE_URL || DEFAULT_API_BASE_URL).replace(/\/+$/, ""),
  };
}

export function hasE2ELoginEnv(): boolean {
  const config = getE2EEnv();
  return Boolean(config.email && config.password);
}
