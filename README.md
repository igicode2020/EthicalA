# Ethical — AI-Powered Academic Literature Review Platform

A monorepo containing three packages that together form a full-stack platform for AI-powered academic literature reviews, citation analysis, and paper quality feedback. Powered by **Claude (Anthropic)**, **Semantic Scholar**, and **arXiv**.

---

## Repository Structure

```
Ethical/
├── literature-review-agent/   # Next.js web application (frontend + API routes)
├── literature-review-api/     # Serverless REST API (AWS Lambda)
├── literature-review-cli/     # Command-line interface (npm package)
└── README.md                  # ← You are here
```

---

## `literature-review-agent` — Web Application

The full-featured browser-based UI for running literature reviews, uploading papers, and analyzing citations interactively. Deployed on **Vercel**.

### What It Does

- Enter a research topic and get a structured, AI-generated literature review with real cited papers
- Upload PDFs or DOCX files and get annotation-level feedback on citations, methodology, accuracy, and clarity
- Manage saved conversations, papers, and analyses through a dashboard
- Streaming responses via Server-Sent Events (SSE) for real-time review generation
- User authentication with registration, login, and session management

### Tools & Technologies

| Category | Tools |
|---|---|
| **Framework** | [Next.js 16](https://nextjs.org/) (App Router) |
| **Language** | TypeScript |
| **UI** | React 18, Tailwind CSS, Lucide icons, class-variance-authority |
| **AI** | [Anthropic Claude SDK](https://docs.anthropic.com/) (`@anthropic-ai/sdk`) |
| **Database** | MongoDB (via `mongodb` driver) |
| **Auth** | bcryptjs (password hashing), jose (JWT/session tokens) |
| **File Parsing** | pdfjs-dist (PDF), mammoth (DOCX), xml2js (XML/arXiv) |
| **Charts** | Recharts |
| **Markdown** | react-markdown |
| **Deployment** | Vercel |

### Getting Started

```bash
cd literature-review-agent
npm install
npm run dev          # http://localhost:3000
```

---

## `literature-review-api` — Serverless REST API

A headless REST API built on **AWS Lambda + API Gateway** for developers who want to integrate literature review capabilities into their own tools, scripts, and automation pipelines. This is the backend-only counterpart to the web app.

### What It Does

- **Literature reviews** — POST a topic, get back a structured review with cited papers (synchronous JSON)
- **Citation analysis** — Submit paper text and receive annotation-level feedback
- **Standalone search** — Query Semantic Scholar and arXiv directly
- **Batch reviews** — Submit up to 5 topics in one request with optional webhook notifications
- **Custom workflows** — Chain multi-step pipelines (search → filter → analyze → review → notify)
- **API key auth** — Create and manage multiple API keys for programmatic access
- **Usage analytics** — Track token consumption per request, per key, per day

### Tools & Technologies

| Category | Tools |
|---|---|
| **Runtime** | Node.js 20 on AWS Lambda |
| **Framework** | [Serverless Framework 4](https://www.serverless.com/) |
| **Language** | TypeScript (bundled with esbuild) |
| **AI** | [Anthropic Claude SDK](https://docs.anthropic.com/) (`@anthropic-ai/sdk`) |
| **Database** | MongoDB (via `mongodb` driver) |
| **Auth** | bcryptjs, MongoDB-backed sessions + API keys |
| **Infra** | AWS Lambda, API Gateway, serverless-offline (local dev) |
| **XML Parsing** | xml2js (arXiv API responses) |
| **Build** | esbuild (via serverless-esbuild) |
| **Env** | dotenv, dotenv-cli |

### Getting Started

```bash
cd literature-review-api
npm install
cp .env.example .env.local     # Add MONGODB_URI and ANTHROPIC_API_KEY
npm run dev                     # http://localhost:3001 (serverless-offline)
npm run deploy                  # Deploy to AWS (dev stage)
```

---

## `literature-review-cli` — Command-Line Interface

An npm-installable CLI for analyzing academic papers and running literature reviews directly from the terminal. Connects to the Ethical API as a client.

### What It Does

- **Analyze papers** — Point it at a PDF or DOCX and get citation annotations, methodology feedback, and quality suggestions
- **Run reviews** — Generate a full literature review on any topic from the command line
- **Manage account** — Login, view uploaded papers, past analyses, and token usage
- **Machine-readable output** — `--json` flag on every command for scripting and piping
- **Programmatic import** — Use as a library in your own Node.js/TypeScript projects

### Tools & Technologies

| Category | Tools |
|---|---|
| **Language** | TypeScript (ESM) |
| **CLI Framework** | [Commander.js](https://github.com/tj/commander.js/) |
| **Prompts** | [Inquirer.js](https://github.com/SBoudrias/Inquirer.js/) (interactive file picker, login) |
| **File Parsing** | pdf-parse (PDF), mammoth (DOCX) |
| **Output** | [Chalk](https://github.com/chalk/chalk) (colored output), [Ora](https://github.com/sindresorhus/ora) (spinners) |
| **Env** | dotenv |
| **Runtime** | Node.js 18+ |

### Getting Started

```bash
# Install globally
npm install -g @ethical/literature-review-cli

# Or run from source
cd literature-review-cli
npm install
npm run dev -- analyze paper.pdf
```

---

## How They Fit Together

```
┌──────────────────────────┐
│   literature-review-cli  │──── calls ────┐
│   (Terminal)             │               │
└──────────────────────────┘               ▼
                                  ┌─────────────────────────┐
┌──────────────────────────┐      │  literature-review-api   │
│  literature-review-agent │      │  (AWS Lambda)            │
│  (Vercel / Browser)      │      │                          │
│                          │      │  • Auth & API keys       │
│  • Has its own API       │      │  • Search, Review, Batch │
│    routes (Next.js)      │      │  • Workflows, Webhooks   │
│  • Streaming SSE reviews │      │  • Usage tracking        │
│  • Paper upload UI       │      └─────────────────────────┘
└──────────────────────────┘               ▲
                                           │
                              Any HTTP client (curl, Python,
                              Node.js, Postman, etc.)
```

- The **web app** is self-contained — it has its own Next.js API routes that talk directly to MongoDB and Claude
- The **API** is a standalone serverless backend for programmatic/headless access
- The **CLI** is a thin client that calls the API

---

## Shared Infrastructure

- **MongoDB** — All three packages use MongoDB for persistence (users, sessions, papers, analyses, usage tracking)
- **Anthropic Claude** — AI backbone for literature review generation and citation analysis
- **Semantic Scholar + arXiv** — Academic paper search and metadata retrieval

## License

MIT
