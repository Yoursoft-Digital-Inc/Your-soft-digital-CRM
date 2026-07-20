interface TaskRecord {
  id: string | number;
  title?: string;
  [key: string]: unknown;
}

interface ClientRecord {
  id?: string | number;
  clientName?: string;
  name?: string;
  [key: string]: unknown;
}

interface QuoteRecord {
  id: string;
  title?: string;
  [key: string]: unknown;
}

async function readJson(response: Response): Promise<unknown> {
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    const text = await response.text();
    throw new Error(`Expected JSON response but received: ${text.slice(0, 200)}`);
  }
  return response.json();
}

export class ZodoApiClient {
  constructor(
    private readonly token: string,
    private readonly apiBaseUrl: string,
  ) {}

  async findTaskByTitle(title: string): Promise<TaskRecord | null> {
    const tasks = await this.get<TaskRecord[]>("/tasks");
    return tasks.find((task) => String(task.title || "").trim() === title) || null;
  }

  async updateTask(id: string | number, payload: Record<string, unknown>): Promise<void> {
    await this.send(`/tasks/${id}`, "PUT", payload);
  }

  async deleteTask(id: string | number): Promise<void> {
    await this.send(`/tasks/${id}`, "DELETE");
  }

  async findClientByName(name: string): Promise<ClientRecord | null> {
    const clients = await this.get<ClientRecord[]>("/clients");
    return clients.find((client) => {
      const recordName = client.clientName || client.name;
      return String(recordName || "").trim() === name;
    }) || null;
  }

  async updateClient(id: string | number, payload: Record<string, unknown>): Promise<void> {
    await this.send(`/clients/${id}`, "PUT", payload);
  }

  async deleteClient(id: string | number): Promise<void> {
    await this.send(`/clients/${id}`, "DELETE");
  }

  async findQuoteByTitle(title: string): Promise<QuoteRecord | null> {
    const payload = await this.get<{ data?: QuoteRecord[]; meta?: unknown } | QuoteRecord[]>("/quotes?limit=100");
    const quotes = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : [];
    return quotes.find((quote) => String(quote.title || "").trim() === title) || null;
  }

  async updateQuote(id: string, payload: Record<string, unknown>): Promise<void> {
    await this.send(`/quotes/${id}`, "PUT", payload);
  }

  async deleteQuote(id: string): Promise<void> {
    await this.send(`/quotes/${id}`, "DELETE");
  }

  async tryCleanup(label: string, cleanup: () => Promise<void>): Promise<string | null> {
    try {
      await cleanup();
      return null;
    } catch (error) {
      return `${label}: ${error instanceof Error ? error.message : String(error)}`;
    }
  }

  private async get<T>(path: string): Promise<T> {
    const response = await fetch(`${this.apiBaseUrl}${path}`, {
      headers: this.buildHeaders(),
    });

    if (!response.ok) {
      throw new Error(`GET ${path} failed with ${response.status}`);
    }

    const payload = await readJson(response);
    if (Array.isArray(payload)) return payload as T;
    if (typeof payload === "object" && payload !== null && Array.isArray((payload as { data?: unknown }).data)) {
      return (payload as { data: unknown[] }).data as T;
    }
    return payload as T;
  }

  private async send(path: string, method: string, payload?: Record<string, unknown>): Promise<void> {
    const response = await fetch(`${this.apiBaseUrl}${path}`, {
      method,
      headers: this.buildHeaders(),
      body: payload ? JSON.stringify(payload) : undefined,
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`${method} ${path} failed with ${response.status}: ${text.slice(0, 200)}`);
    }
  }

  private buildHeaders(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.token}`,
      "Content-Type": "application/json",
    };
  }
}

export async function createApiClientFromPage(page: { evaluate: <T>(fn: () => T) => Promise<T> }, apiBaseUrl: string) {
  const token = await page.evaluate(() =>
    localStorage.getItem("accessToken")
      || localStorage.getItem("token")
      || localStorage.getItem("authToken")
      || "",
  );

  if (!token) {
    throw new Error("No auth token found in localStorage for API-assisted cleanup.");
  }

  return new ZodoApiClient(token, apiBaseUrl);
}
