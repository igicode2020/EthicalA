import chalk from "chalk";
import type { AnalysisResult } from "./api-client.js";

/* ── Pretty-print analysis to terminal ─────────────────────────────── */

export function printAnalysis(result: AnalysisResult): void {
  const { annotations, suggestions, paperFilename, tokenUsage } = result;

  console.log();
  console.log(
    chalk.bold.cyan("═══════════════════════════════════════════════════════")
  );
  console.log(chalk.bold.cyan("  ETHICAL — Paper Analysis Results"));
  console.log(
    chalk.bold.cyan("═══════════════════════════════════════════════════════")
  );
  console.log();
  console.log(chalk.dim(`  File: ${paperFilename}`));
  console.log(
    chalk.dim(
      `  Tokens used: ${tokenUsage.totalTokens.toLocaleString()} (in: ${tokenUsage.inputTokens.toLocaleString()}, out: ${tokenUsage.outputTokens.toLocaleString()})`
    )
  );
  console.log();

  /* ── Annotations ──────────────────────────────────────────────────── */

  if (annotations.length === 0) {
    console.log(chalk.green("  ✓ No issues found!"));
  } else {
    console.log(
      chalk.bold(`  📝 Annotations (${annotations.length})`)
    );
    console.log();

    for (const [i, ann] of annotations.entries()) {
      const badge = annotationBadge(ann.type);
      console.log(`  ${chalk.dim(`${i + 1}.`)} ${badge}`);
      if (ann.quote) {
        console.log(chalk.italic.gray(`     "${truncate(ann.quote, 120)}"`));
      }
      console.log(`     ${ann.comment}`);
      console.log();
    }
  }

  /* ── Suggestions ──────────────────────────────────────────────────── */

  if (suggestions.length > 0) {
    console.log(chalk.bold(`  💡 Suggestions (${suggestions.length})`));
    console.log();
    for (const [i, s] of suggestions.entries()) {
      console.log(`  ${chalk.dim(`${i + 1}.`)} ${s}`);
    }
    console.log();
  }

  console.log(
    chalk.bold.cyan("═══════════════════════════════════════════════════════")
  );
  console.log();
}

/* ── JSON output ────────────────────────────────────────────────────── */

export function printJson(result: AnalysisResult): void {
  console.log(JSON.stringify(result, null, 2));
}

/* ── Helpers ────────────────────────────────────────────────────────── */

function annotationBadge(type: string): string {
  switch (type) {
    case "citation":
      return chalk.bgBlue.white(` CITATION `);
    case "accuracy":
      return chalk.bgRed.white(` ACCURACY `);
    case "clarity":
      return chalk.bgYellow.black(` CLARITY `);
    case "methodology":
      return chalk.bgMagenta.white(` METHOD `);
    case "missing-citation":
      return chalk.bgRed.white(` MISSING-CITATION `);
    case "strength":
      return chalk.bgGreen.white(` STRENGTH `);
    default:
      return chalk.bgGray.white(` ${type.toUpperCase()} `);
  }
}

function truncate(str: string, max: number): string {
  if (str.length <= max) return str;
  return str.slice(0, max - 3) + "...";
}
