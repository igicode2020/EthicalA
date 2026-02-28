#!/usr/bin/env node

import { Command } from "commander";
import chalk from "chalk";
import ora from "ora";
import inquirer from "inquirer";
import { resolve, basename } from "path";
import { existsSync, statSync } from "fs";
import { readdir } from "fs/promises";
import { loadConfig, saveGlobalConfig, isConfigured, CONFIG_FILE } from "./config.js";
import { EthicalApiClient } from "./api-client.js";
import { extractText } from "./extractor.js";
import { printAnalysis, printJson } from "./formatter.js";

const program = new Command();

program
  .name("ethical")
  .description(
    "Ethical CLI — Analyze academic papers for citations, methodology, and clarity"
  )
  .version("1.0.0");

/* ════════════════════════════════════════════════════════════════════ */
/*  init — First-time setup (API URL + API key)                        */
/* ════════════════════════════════════════════════════════════════════ */

async function runInit(): Promise<void> {
  console.log();
  console.log(
    chalk.bold.cyan("  ╔═══════════════════════════════════════════╗")
  );
  console.log(
    chalk.bold.cyan("  ║      ETHICAL — First-Time Setup           ║")
  );
  console.log(
    chalk.bold.cyan("  ╚═══════════════════════════════════════════╝")
  );
  console.log();

  const answers = await inquirer.prompt([
    {
      type: "input",
      name: "apiUrl",
      message: "API server URL:",
      default: "https://your-api-gateway-url.amazonaws.com/dev",
      validate: (input: string) => {
        if (!input) return "URL is required";
        if (!/^https?:\/\/.+/.test(input)) return "Must be a valid http(s) URL";
        return true;
      },
    },
    {
      type: "list",
      name: "authMethod",
      message: "How would you like to authenticate?",
      choices: [
        { name: "API Key (recommended)", value: "apikey" },
        { name: "Login with email & password", value: "login" },
      ],
    },
  ]);

  const configValues: Record<string, string> = {
    ETHICAL_API_URL: answers.apiUrl.replace(/\/+$/, ""),
  };

  if (answers.authMethod === "apikey") {
    const { apiKey } = await inquirer.prompt([
      {
        type: "password",
        name: "apiKey",
        message: "API Key (starts with elr_):",
        mask: "*",
        validate: (input: string) => {
          if (!input) return "API key is required";
          return true;
        },
      },
    ]);
    configValues.ETHICAL_API_KEY = apiKey;
  } else {
    // Login flow — get email & password, call the API, save the session token
    const { email, password } = await inquirer.prompt([
      { type: "input", name: "email", message: "Email:" },
      { type: "password", name: "password", message: "Password:", mask: "*" },
    ]);

    const { EthicalApiClient } = await import("./api-client.js");
    const client = new EthicalApiClient({
      apiUrl: configValues.ETHICAL_API_URL,
    });

    const spinner = ora("Logging in...").start();
    try {
      const result = await client.login(email, password);
      spinner.succeed(`Logged in as ${chalk.bold(result.user.name)}`);
      configValues.ETHICAL_SESSION_TOKEN = result.token;
    } catch (err: any) {
      spinner.fail(`Login failed: ${err.message}`);
      process.exit(1);
    }
  }

  // Verify connection
  const { EthicalApiClient } = await import("./api-client.js");
  const testClient = new EthicalApiClient({
    apiUrl: configValues.ETHICAL_API_URL,
    apiKey: configValues.ETHICAL_API_KEY,
    sessionToken: configValues.ETHICAL_SESSION_TOKEN,
  });

  const verifySpinner = ora("Verifying connection...").start();
  try {
    const user = await testClient.me();
    verifySpinner.succeed(
      `Connected as ${chalk.bold(user.name)} (${user.email})`
    );
  } catch (err: any) {
    verifySpinner.fail(`Connection failed: ${err.message}`);
    console.log(chalk.yellow("\n  Config saved anyway — you can re-run 'ethical init' to fix it."));
  }

  // Save to global config
  saveGlobalConfig(configValues);

  console.log();
  console.log(chalk.green(`  ✓ Configuration saved to ${CONFIG_FILE}`));
  console.log(chalk.dim("    You can re-run 'ethical init' anytime to update."));
  console.log();
}

program
  .command("init")
  .description("Set up the CLI with your API URL and API key")
  .action(async () => {
    await runInit();
  });

/* ════════════════════════════════════════════════════════════════════ */
/*  analyze — Main command: analyze a PDF or DOCX file                 */
/* ════════════════════════════════════════════════════════════════════ */

program
  .command("analyze")
  .description("Analyze a PDF or DOCX paper for citation accuracy and quality")
  .argument("[file]", "Path to a .pdf or .docx file (interactive picker if omitted)")
  .option("-j, --json", "Output raw JSON instead of formatted results")
  .option("-o, --output <path>", "Write JSON results to a file")
  .option("--upload", "Also upload the paper to your Ethical account")
  .action(async (fileArg: string | undefined, opts) => {
    try {
      const config = loadConfig();
      const client = new EthicalApiClient(config);

      // ── Resolve file ──────────────────────────────────────────────
      let filePath: string;

      if (fileArg) {
        filePath = resolve(fileArg);
      } else {
        filePath = await interactiveFilePicker();
      }

      if (!existsSync(filePath)) {
        console.error(chalk.red(`File not found: ${filePath}`));
        process.exit(1);
      }

      const fileName = basename(filePath);
      const fileSizeMB = (statSync(filePath).size / (1024 * 1024)).toFixed(2);

      console.log();
      console.log(
        chalk.cyan("  📄 Paper: ") + chalk.bold(fileName) + chalk.dim(` (${fileSizeMB} MB)`)
      );
      console.log(chalk.cyan("  🌐 API:   ") + chalk.dim(config.apiUrl));
      console.log();

      // ── Extract text ──────────────────────────────────────────────
      const spinner = ora("Extracting text from document...").start();
      let extracted;
      try {
        extracted = await extractText(filePath);
        spinner.succeed(
          `Text extracted (${extracted.text.length.toLocaleString()} characters)`
        );
      } catch (err: any) {
        spinner.fail("Failed to extract text");
        console.error(chalk.red(`  ${err.message}`));
        process.exit(1);
      }

      // ── Optional upload ───────────────────────────────────────────
      if (opts.upload) {
        const uploadSpinner = ora("Uploading paper to Ethical...").start();
        try {
          const uploaded = await client.uploadPaper(
            fileName,
            extracted.mimeType,
            extracted.base64
          );
          uploadSpinner.succeed(`Uploaded (ID: ${uploaded.id})`);
        } catch (err: any) {
          uploadSpinner.warn(`Upload skipped: ${err.message}`);
        }
      }

      // ── Analyze ───────────────────────────────────────────────────
      const analyzeSpinner = ora(
        "Analyzing paper (this may take 30-60 seconds)..."
      ).start();

      let result;
      try {
        result = await client.analyzeCitations(extracted.text);
        analyzeSpinner.succeed("Analysis complete!");
      } catch (err: any) {
        analyzeSpinner.fail("Analysis failed");
        console.error(chalk.red(`  ${err.message}`));
        process.exit(1);
      }

      // ── Output ────────────────────────────────────────────────────
      if (opts.output) {
        const { writeFile } = await import("fs/promises");
        await writeFile(
          resolve(opts.output),
          JSON.stringify(result, null, 2),
          "utf-8"
        );
        console.log(chalk.green(`\n  ✓ Results saved to ${opts.output}`));
      }

      if (opts.json) {
        printJson(result);
      } else if (!opts.output) {
        printAnalysis(result);
      }
    } catch (err: any) {
      console.error(chalk.red(`\nError: ${err.message}`));
      process.exit(1);
    }
  });

/* ════════════════════════════════════════════════════════════════════ */
/*  review — Run a literature review on a topic                        */
/* ════════════════════════════════════════════════════════════════════ */

program
  .command("review")
  .description("Run an AI-powered literature review on a topic")
  .argument("<topic>", "Research topic to review")
  .option("-j, --json", "Output raw JSON instead of formatted text")
  .option("-o, --output <path>", "Write results to a file")
  .action(async (topic: string, opts) => {
    try {
      const config = loadConfig();
      const client = new EthicalApiClient(config);

      console.log();
      console.log(chalk.cyan("  🔬 Topic: ") + chalk.bold(topic));
      console.log();

      const spinner = ora(
        "Running literature review (this may take 1-2 minutes)..."
      ).start();

      let result;
      try {
        result = await client.runReview(topic);
        spinner.succeed(
          `Review complete — ${result.paperCount} papers found`
        );
      } catch (err: any) {
        spinner.fail("Review failed");
        console.error(chalk.red(`  ${err.message}`));
        process.exit(1);
      }

      if (opts.output) {
        const { writeFile } = await import("fs/promises");
        await writeFile(
          resolve(opts.output),
          JSON.stringify(result, null, 2),
          "utf-8"
        );
        console.log(chalk.green(`\n  ✓ Results saved to ${opts.output}`));
      }

      if (opts.json) {
        console.log(JSON.stringify(result, null, 2));
      } else if (!opts.output) {
        console.log();
        console.log(
          chalk.bold.cyan(
            "═══════════════════════════════════════════════════════"
          )
        );
        console.log(chalk.bold.cyan("  ETHICAL — Literature Review"));
        console.log(
          chalk.bold.cyan(
            "═══════════════════════════════════════════════════════"
          )
        );
        console.log();
        console.log(result.reviewContent);
        console.log();
        console.log(chalk.dim(`  Papers: ${result.paperCount}`));
        console.log(
          chalk.dim(
            `  Tokens: ${result.tokenUsage.totalTokens.toLocaleString()}`
          )
        );
        console.log(
          chalk.bold.cyan(
            "═══════════════════════════════════════════════════════"
          )
        );
        console.log();
      }
    } catch (err: any) {
      console.error(chalk.red(`\nError: ${err.message}`));
      process.exit(1);
    }
  });

/* ════════════════════════════════════════════════════════════════════ */
/*  login — Authenticate and save session token                        */
/* ════════════════════════════════════════════════════════════════════ */

program
  .command("login")
  .description("Login to your Ethical account and display the session token")
  .option("-e, --email <email>", "Account email")
  .option("-p, --password <password>", "Account password")
  .action(async (opts) => {
    try {
      const apiUrl = process.env.ETHICAL_API_URL;
      if (!apiUrl) {
        console.error(
          chalk.red(
            "ETHICAL_API_URL is not set. Add it to your .env file first."
          )
        );
        process.exit(1);
      }

      let email = opts.email;
      let password = opts.password;

      if (!email || !password) {
        const answers = await inquirer.prompt([
          ...(!email
            ? [{ type: "input", name: "email", message: "Email:" }]
            : []),
          ...(!password
            ? [{ type: "password", name: "password", message: "Password:" }]
            : []),
        ]);
        email = email || answers.email;
        password = password || answers.password;
      }

      const client = new EthicalApiClient({
        apiUrl: apiUrl.replace(/\/+$/, ""),
      });

      const spinner = ora("Logging in...").start();
      const result = await client.login(email, password);
      spinner.succeed(`Logged in as ${chalk.bold(result.user.name)}`);

      console.log();
      console.log(chalk.cyan("  Session token (add to .env):"));
      console.log(
        chalk.yellow(`  ETHICAL_SESSION_TOKEN=${result.token}`)
      );
      console.log();
    } catch (err: any) {
      console.error(chalk.red(`\nLogin failed: ${err.message}`));
      process.exit(1);
    }
  });

/* ════════════════════════════════════════════════════════════════════ */
/*  whoami — Show current user                                         */
/* ════════════════════════════════════════════════════════════════════ */

program
  .command("whoami")
  .description("Show the currently authenticated user")
  .action(async () => {
    try {
      const config = loadConfig();
      const client = new EthicalApiClient(config);

      const spinner = ora("Checking auth...").start();
      const user = await client.me();
      spinner.succeed(`Authenticated as ${chalk.bold(user.name)} (${user.email})`);
    } catch (err: any) {
      console.error(chalk.red(`\nAuth check failed: ${err.message}`));
      process.exit(1);
    }
  });

/* ════════════════════════════════════════════════════════════════════ */
/*  papers — List uploaded papers                                      */
/* ════════════════════════════════════════════════════════════════════ */

program
  .command("papers")
  .description("List your uploaded papers")
  .option("-j, --json", "Output raw JSON")
  .action(async (opts) => {
    try {
      const config = loadConfig();
      const client = new EthicalApiClient(config);

      const spinner = ora("Fetching papers...").start();
      const result = await client.listPapers();
      spinner.stop();

      if (opts.json) {
        console.log(JSON.stringify(result, null, 2));
        return;
      }

      console.log();
      if (result.papers.length === 0) {
        console.log(chalk.dim("  No papers uploaded yet."));
      } else {
        console.log(
          chalk.bold(`  📄 Papers (${result.papers.length}/${result.limit})`)
        );
        console.log();
        for (const p of result.papers) {
          console.log(
            `  ${chalk.cyan(p.id)}  ${p.filename}  ${chalk.dim(
              new Date(p.createdAt).toLocaleDateString()
            )}`
          );
        }
      }
      console.log();
    } catch (err: any) {
      console.error(chalk.red(`\nError: ${err.message}`));
      process.exit(1);
    }
  });

/* ════════════════════════════════════════════════════════════════════ */
/*  analyses — List past analyses                                      */
/* ════════════════════════════════════════════════════════════════════ */

program
  .command("analyses")
  .description("List your past paper analyses")
  .option("-j, --json", "Output raw JSON")
  .action(async (opts) => {
    try {
      const config = loadConfig();
      const client = new EthicalApiClient(config);

      const spinner = ora("Fetching analyses...").start();
      const result = await client.listAnalyses();
      spinner.stop();

      if (opts.json) {
        console.log(JSON.stringify(result, null, 2));
        return;
      }

      console.log();
      if (result.analyses.length === 0) {
        console.log(chalk.dim("  No analyses yet."));
      } else {
        console.log(
          chalk.bold(`  📊 Analyses (${result.analyses.length})`)
        );
        console.log();
        for (const a of result.analyses) {
          console.log(
            `  ${chalk.cyan(a.id)}  ${a.paperFilename}  ${chalk.dim(
              new Date(a.createdAt).toLocaleDateString()
            )}`
          );
        }
      }
      console.log();
    } catch (err: any) {
      console.error(chalk.red(`\nError: ${err.message}`));
      process.exit(1);
    }
  });

/* ════════════════════════════════════════════════════════════════════ */
/*  usage — Show token usage                                           */
/* ════════════════════════════════════════════════════════════════════ */

program
  .command("usage")
  .description("Show your API token usage")
  .option("-j, --json", "Output raw JSON")
  .action(async (opts) => {
    try {
      const config = loadConfig();
      const client = new EthicalApiClient(config);

      const spinner = ora("Fetching usage...").start();
      const result = await client.getUsage();
      spinner.stop();

      if (opts.json) {
        console.log(JSON.stringify(result, null, 2));
        return;
      }

      console.log();
      console.log(chalk.bold("  📈 Token Usage"));
      console.log();
      console.log(JSON.stringify(result, null, 2));
      console.log();
    } catch (err: any) {
      console.error(chalk.red(`\nError: ${err.message}`));
      process.exit(1);
    }
  });

/* ════════════════════════════════════════════════════════════════════ */
/*  Interactive file picker                                            */
/* ════════════════════════════════════════════════════════════════════ */

async function interactiveFilePicker(): Promise<string> {
  const cwd = process.cwd();

  // Find PDF and DOCX files in the current directory
  const entries = await readdir(cwd, { withFileTypes: true });
  const papers = entries
    .filter(
      (e) =>
        e.isFile() &&
        (e.name.endsWith(".pdf") || e.name.endsWith(".docx"))
    )
    .map((e) => e.name);

  if (papers.length === 0) {
    console.log(
      chalk.yellow(
        "\n  No .pdf or .docx files found in the current directory."
      )
    );
    const { filePath } = await inquirer.prompt([
      {
        type: "input",
        name: "filePath",
        message: "Enter the full path to your paper:",
        validate: (input: string) => {
          if (!input) return "Please enter a file path";
          if (!existsSync(resolve(input)))
            return "File not found";
          return true;
        },
      },
    ]);
    return resolve(filePath);
  }

  const { selected } = await inquirer.prompt([
    {
      type: "list",
      name: "selected",
      message: "Select a paper to analyze:",
      choices: [
        ...papers.map((p) => ({
          name: `📄 ${p}`,
          value: p,
        })),
        new (inquirer as any).Separator(),
        { name: "📂 Enter a different path...", value: "__other__" },
      ],
    },
  ]);

  if (selected === "__other__") {
    const { filePath } = await inquirer.prompt([
      {
        type: "input",
        name: "filePath",
        message: "Enter the full path to your paper:",
        validate: (input: string) => {
          if (!input) return "Please enter a file path";
          if (!existsSync(resolve(input)))
            return "File not found";
          return true;
        },
      },
    ]);
    return resolve(filePath);
  }

  return resolve(cwd, selected);
}

/* ════════════════════════════════════════════════════════════════════ */
/*  Parse & run                                                        */
/* ════════════════════════════════════════════════════════════════════ */

// Show help if no command given, auto-detect first run
if (process.argv.length <= 2) {
  if (!isConfigured()) {
    // First run — launch setup automatically
    await runInit();
  } else {
    console.log();
    console.log(
      chalk.bold.cyan("  ╔═══════════════════════════════════════════╗")
    );
    console.log(
      chalk.bold.cyan("  ║        ETHICAL — Literature Review CLI    ║")
    );
    console.log(
      chalk.bold.cyan("  ╚═══════════════════════════════════════════╝")
    );
    console.log();
    program.outputHelp();
  }
} else {
  program.parse();
}
