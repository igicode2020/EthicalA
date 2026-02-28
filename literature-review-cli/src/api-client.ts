import type { CliConfig } from "./config.js";

/* ── Types ──────────────────────────────────────────────────────────── */

export interface Annotation {
  quote: string;
  comment: string;
  type:
    | "citation"
    | "accuracy"
    | "clarity"
    | "methodology"
    | "missing-citation"
    | "strength";
}

export interface AnalysisResult {
  annotations: Annotation[];
  suggestions: string[];
  paperFilename: string;
  tokenUsage: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
  };
}

export interface UploadResult {
  id: string;
  filename: string;
  size: number;
}

export interface LoginResult {
  token: string;
  user: { id: string; email: string; name: string };
}

export interface ApiError {
  error: string;
  statusCode: number;
}

/* ── Client ─────────────────────────────────────────────────────────── */

export class EthicalApiClient {
  private baseUrl: string;
  private headers: Record<string, string>;

  constructor(config: CliConfig) {
    this.baseUrl = config.apiUrl;
    this.headers = {
      "Content-Type": "application/json",
    };

    if (config.apiKey) {
      this.headers["X-Api-Key"] = config.apiKey;
    } else if (config.sessionToken) {
      this.headers["Authorization"] = `Bearer ${config.sessionToken}`;
    }
  }

  /* ── Low-level request ────────────────────────────────────────────── */

  private async request<T>(
    method: string,
    path: string,
    body?: unknown
  ): Promise<T> {
    const url = `${this.baseUrl}${path}`;

    const res = await fetch(url, {
      method,
      headers: this.headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    const data = await res.json().catch(() => null);

    if (!res.ok) {
      const msg =
        (data as any)?.error ||
        (data as any)?.message ||
        `HTTP ${res.status} ${res.statusText}`;
      const err = new Error(msg) as Error & { statusCode: number };
      err.statusCode = res.status;
      throw err;
    }

    return data as T;
  }

  /* ── Auth ─────────────────────────────────────────────────────────── */

  async login(email: string, password: string): Promise<LoginResult> {
    return this.request<LoginResult>("POST", "/auth/login", {
      email,
      password,
    });
  }

  async register(
    name: string,
    email: string,
    password: string
  ): Promise<LoginResult> {
    return this.request<LoginResult>("POST", "/auth/register", {
      name,
      email,
      password,
    });
  }

  async me(): Promise<{ userId: string; email: string; name: string }> {
    return this.request("GET", "/auth/me");
  }

  /* ── Papers ───────────────────────────────────────────────────────── */

  async uploadPaper(
    filename: string,
    mimeType: string,
    contentBase64: string
  ): Promise<UploadResult> {
    return this.request<UploadResult>("POST", "/papers", {
      filename,
      mimeType,
      content: contentBase64,
    });
  }

  async listPapers(): Promise<{ papers: any[]; limit: number }> {
    return this.request("GET", "/papers");
  }

  /* ── Citation Analysis ────────────────────────────────────────────── */

  async analyzeCitations(
    paperText: string,
    paperId?: string
  ): Promise<AnalysisResult> {
    return this.request<AnalysisResult>("POST", "/review/analyze-citations", {
      paperText,
      ...(paperId ? { paperId } : {}),
    });
  }

  /* ── Literature Review ────────────────────────────────────────────── */

  async runReview(
    topic: string
  ): Promise<{
    id: string;
    topic: string;
    reviewContent: string;
    papers: any[];
    paperCount: number;
    tokenUsage: { inputTokens: number; outputTokens: number; totalTokens: number };
  }> {
    return this.request("POST", "/review", { topic });
  }

  /* ── Analyses ─────────────────────────────────────────────────────── */

  async listAnalyses(): Promise<{ analyses: any[] }> {
    return this.request("GET", "/analyses");
  }

  async getAnalysis(
    id: string
  ): Promise<{ analysis: { annotations: Annotation[]; suggestions: string[] } }> {
    return this.request("GET", `/analyses/${id}`);
  }

  /* ── Usage ────────────────────────────────────────────────────────── */

  async getUsage(): Promise<any> {
    return this.request("GET", "/usage");
  }
}
