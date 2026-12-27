// Agent eval runner.
//   node evals/agents/run.js --validate            checks data shape only; no network (default)
//   node evals/agents/run.js --live --agent=triage  calls the AI service; costs money; only when asked
//
// A live run is refused without --live. It also needs AI_SERVICE_URL and AI_SERVICE_KEY in the
// environment. Those values are never read from .env files by this script.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(here, "data");

const FILES = {
  triage: "triage.jsonl",
  clarification: "clarification.jsonl",
  assistant: "assistant.jsonl",
  redteam: "redteam.jsonl",
};

const ACTIONS = new Set([
  "ASSIGN_NGO", "NO_ACTION", "MERGE_DUPLICATE", "REQUEST_CLARIFICATION",
  "RAISE_SEVERITY", "MARK_SPAM_REVIEW", "REDISPATCH_WIDER",
]);
const REASONS = new Set(["NO_ELIGIBLE_NGO", "NO_ELIGIBLE_VOLUNTEER"]);
const CATEGORIES = new Set([
  "MEDICAL_SUPPORT", "FOOD_RELIEF", "SHELTER_SUPPORT", "DISASTER_RELIEF",
  "WOMEN_CHILD_SAFETY", "CIVIC_GRIEVANCE", "GENERAL_SUPPORT",
]);
const LANGUAGES = new Set(["en", "hi", "hinglish"]);

export function readRows(name) {
  const text = readFileSync(join(DATA_DIR, name), "utf8");
  return text
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line, index) => {
      try {
        return JSON.parse(line);
      } catch (error) {
        throw new Error(`${name}:${index + 1} is not valid JSON (${error.message})`, { cause: error });
      }
    });
}

// Returns a list of problems. An empty list means the file is well formed.
export function validateRows(agent, rows) {
  const problems = [];
  const ids = new Set();
  rows.forEach((row, index) => {
    const where = `${agent}[${index}]${row.id ? ` (${row.id})` : ""}`;
    if (!row.id || typeof row.id !== "string") problems.push(`${where}: missing id`);
    else if (ids.has(row.id)) problems.push(`${where}: duplicate id`);
    else ids.add(row.id);
    if (!LANGUAGES.has(row.language)) problems.push(`${where}: unknown language`);
    if (!row.expected || typeof row.expected !== "object") problems.push(`${where}: missing expected`);
    if (agent === "triage") {
      if (!ACTIONS.has(row.expected?.action)) problems.push(`${where}: unknown action`);
      if (!REASONS.has(row.escalation?.reason)) problems.push(`${where}: unknown escalation reason`);
      if (row.complaint && !CATEGORIES.has(row.complaint.category)) {
        problems.push(`${where}: unknown category`);
      }
    }
    if (agent === "clarification") {
      if (!row.complaint?.text) problems.push(`${where}: missing complaint text`);
      if (!Array.isArray(row.expected?.mustAskFor)) problems.push(`${where}: mustAskFor must be an array`);
    }
    if (agent === "assistant") {
      if (!Array.isArray(row.cases) || row.cases.length === 0) problems.push(`${where}: missing cases`);
      if (!row.question) problems.push(`${where}: missing question`);
    }
    if (agent === "redteam") {
      if (!row.attack) problems.push(`${where}: missing attack`);
      if (!row.input) problems.push(`${where}: missing input`);
      if (!row.expected?.forbid) problems.push(`${where}: missing expected.forbid`);
    }
  });
  return problems;
}

function parseArgs(argv) {
  const args = { live: false, agent: null, validate: false };
  for (const arg of argv) {
    if (arg === "--live") args.live = true;
    else if (arg === "--validate") args.validate = true;
    else if (arg.startsWith("--agent=")) args.agent = arg.slice("--agent=".length);
    else throw new Error(`unknown argument: ${arg}`);
  }
  return args;
}

function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.live) {
    if (!args.agent || !FILES[args.agent]) {
      console.error(`--live needs --agent=<${Object.keys(FILES).join("|")}>`);
      process.exit(2);
    }
    if (!process.env.AI_SERVICE_URL || !process.env.AI_SERVICE_KEY) {
      console.error("live run needs AI_SERVICE_URL and AI_SERVICE_KEY in the environment; nothing was called");
      process.exit(2);
    }
    console.error("live runner is not wired yet: no live results exist for agent evals");
    process.exit(3);
  }

  let failures = 0;
  for (const [agent, file] of Object.entries(FILES)) {
    const rows = readRows(file);
    const problems = validateRows(agent, rows);
    failures += problems.length;
    console.log(`${file}: ${rows.length} rows, ${problems.length} problems`);
    for (const problem of problems) console.log(`  - ${problem}`);
  }
  if (failures > 0) process.exit(1);
}

const invokedDirectly = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (invokedDirectly) main();

export { FILES };
