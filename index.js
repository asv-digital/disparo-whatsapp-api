import fs from "fs";
import { parse } from "csv-parse";
import dotenv from "dotenv";

dotenv.config();

const args = parseArgs(process.argv.slice(2));

const CSV_PATH = requiredArg(args, "--csv");
const TEMPLATE_NAME = requiredArg(args, "--template-name").trim();
const LANG = args["--lang"] || "pt_BR";
const TO_COL = args["--to-col"] || "phone";
const PARAMS = splitCsvArg(args["--params"]);
const FIRST_NAME_COL = args["--first-name-col"] || "nome_lead";
const DRY_RUN = Boolean(args["--dry-run"]);
const DEDUPE = Boolean(args["--dedupe"]);
const DEDUPE_REPORT = args["--dedupe-report"] || "";
const ONLY_TO = args["--only-to"] ? normalizePhone(args["--only-to"]) : "";
const HEADER_IMAGE_URL = args["--header-image-url"] || "";
const HEADER_MEDIA_ID = args["--header-media-id"] || "";
const NO_HEADER = Boolean(args["--no-header"]);
const DEBUG = Boolean(args["--debug"]);
const DEBUG_PAYLOAD = Boolean(args["--debug-payload"]);
const PARAM_FORMAT = (args["--param-format"] || "positional").toLowerCase();
const PARAM_NAMES = splitCsvArg(args["--param-names"]);
const EXCLUDE_CSV = args["--exclude-csv"] || "";
const EXCLUDE_COL = args["--exclude-col"] || TO_COL;
const MAX = args["--max"] ? Number(args["--max"]) : null;
const MAX_RETRIES = args["--max-retries"] ? Number(args["--max-retries"]) : 5;

const PHONE_NUMBER_ID = requiredEnv("WHATSAPP_PHONE_NUMBER_ID");
const ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN || process.env.WHATSAPP_API_TOKEN;
if (!ACCESS_TOKEN) fail("Env obrigatorio: WHATSAPP_ACCESS_TOKEN ou WHATSAPP_API_TOKEN");
const GRAPH_API_VERSION = process.env.WHATSAPP_GRAPH_API_VERSION || "v19.0";

const RATE_MPS = Number(process.env.WHATSAPP_RATE_MPS || 80);
const PAIR_MIN_INTERVAL_MS = Number(process.env.WHATSAPP_PAIR_MIN_INTERVAL_MS || 6000);

if (Number.isNaN(RATE_MPS) || RATE_MPS <= 0) fail("WHATSAPP_RATE_MPS deve ser > 0");
if (Number.isNaN(PAIR_MIN_INTERVAL_MS) || PAIR_MIN_INTERVAL_MS < 0) fail("WHATSAPP_PAIR_MIN_INTERVAL_MS invalido");
if (Number.isNaN(MAX_RETRIES) || MAX_RETRIES < 0) fail("--max-retries invalido");
if (MAX !== null && (Number.isNaN(MAX) || MAX <= 0)) fail("--max invalido");
if (!["positional", "named"].includes(PARAM_FORMAT)) fail("--param-format deve ser positional ou named");

const API_URL = `https://graph.facebook.com/${GRAPH_API_VERSION}/${PHONE_NUMBER_ID}/messages`;

const { records: rows, headers } = await readCsv(CSV_PATH, MAX);
const excluded = EXCLUDE_CSV ? await loadExclusions(EXCLUDE_CSV, EXCLUDE_COL) : new Set();
const inferredParams = PARAMS.length > 0 ? PARAMS : ["nome_lead"];
const firstNameCol = headers.includes(FIRST_NAME_COL) ? FIRST_NAME_COL : null;

const seen = new Set();
const duplicates = new Map();
const lastPerRecipient = new Map();

let lastGlobalSentAt = 0;
let ok = 0;
let failed = 0;

for (const row of rows) {
  const toRaw = row[TO_COL];
  if (!toRaw) {
    failed += 1;
    console.error(`[skip] linha sem coluna '${TO_COL}'`);
    continue;
  }

  const to = normalizePhone(toRaw);
  if (!to) {
    failed += 1;
    console.error(`[skip] telefone invalido: ${toRaw}`);
    continue;
  }

  if (excluded.has(to)) {
    console.error(`[skip-excluded] ${to}`);
    continue;
  }

  if (ONLY_TO && to !== ONLY_TO) {
    continue;
  }

  if (DEDUPE) {
    if (seen.has(to)) {
      duplicates.set(to, (duplicates.get(to) || 1) + 1);
      console.error(`[skip-dup] ${to}`);
      continue;
    }
    seen.add(to);
  }

  const parameters = inferredParams
    .map((col, idx) => buildParameter({
      col,
      rawValue: row[col],
      index: idx,
      firstNameCol,
      paramFormat: PARAM_FORMAT,
      paramNames: PARAM_NAMES
    }))
    .filter(Boolean);

  const body = buildTemplatePayload({
    to,
    templateName: TEMPLATE_NAME,
    lang: LANG,
    parameters,
    headerImageUrl: NO_HEADER ? "" : HEADER_IMAGE_URL,
    headerMediaId: NO_HEADER ? "" : HEADER_MEDIA_ID
  });

  if (DRY_RUN || DEBUG_PAYLOAD) {
    console.log(`[dry-run] ${to} -> ${JSON.stringify(body.template)}`);
    if (DEBUG_PAYLOAD) {
      console.log(JSON.stringify(body, null, 2));
    }
    ok += 1;
    if (DRY_RUN) continue;
  }

  const now = Date.now();
  const minInterval = Math.ceil(1000 / RATE_MPS);
  const lastTo = lastPerRecipient.get(to) || 0;
  const waitMs = Math.max(0, (lastGlobalSentAt + minInterval) - now, (lastTo + PAIR_MIN_INTERVAL_MS) - now);
  if (waitMs > 0) await sleep(waitMs);

  try {
    await sendMessage(API_URL, ACCESS_TOKEN, body, MAX_RETRIES);
    ok += 1;
    lastGlobalSentAt = Date.now();
    lastPerRecipient.set(to, lastGlobalSentAt);
    console.log(`[ok] ${to}`);
  } catch (err) {
    failed += 1;
    console.error(`[fail] ${to} -> ${err.message}`);
    if (DEBUG && err.details) {
      console.error(`[debug] ${err.details}`);
    }
  }
}

console.log(`\nConcluido. ok=${ok} fail=${failed}`);
if (DEDUPE && DEDUPE_REPORT) {
  const lines = [];
  for (const [phone, count] of duplicates.entries()) {
    lines.push(`${phone},${count}`);
  }
  fs.writeFileSync(DEDUPE_REPORT, lines.join("\n"));
  console.log(`Duplicados salvos em: ${DEDUPE_REPORT}`);
}

function buildParameter({ col, rawValue, index, firstNameCol, paramFormat, paramNames }) {
  const text = String(formatParam(col, rawValue, firstNameCol));
  if (!text.trim()) return null;

  if (paramFormat === "named") {
    return {
      type: "text",
      text,
      parameter_name: paramNames[index] || col
    };
  }

  return { type: "text", text };
}

function buildTemplatePayload({ to, templateName, lang, parameters, headerImageUrl, headerMediaId }) {
  const template = {
    name: templateName,
    language: { code: lang }
  };

  const components = [];

  if (headerImageUrl || headerMediaId) {
    const image = headerMediaId ? { id: headerMediaId } : { link: headerImageUrl };
    components.push({
      type: "header",
      parameters: [{ type: "image", image }]
    });
  }

  if (parameters.length > 0) {
    components.push({
      type: "body",
      parameters
    });
  }

  if (components.length > 0) {
    template.components = components;
  }

  return {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "template",
    template
  };
}

async function sendMessage(url, token, payload, maxRetries) {
  let attempt = 0;

  while (true) {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(payload)
    });

    const text = await res.text();
    if (res.ok) return;

    const { code, message, details } = parseGraphError(text);
    const canRetry = code === 130429 || code === 131056;

    if (attempt < maxRetries && canRetry) {
      const backoffMs = Math.pow(4, attempt + 1) * 1000;
      await sleep(backoffMs);
      attempt += 1;
      continue;
    }

    const err = new Error(message || text || `HTTP ${res.status}`);
    err.details = details || text;
    throw err;
  }
}

function parseGraphError(text) {
  try {
    const json = JSON.parse(text);
    const err = json?.error;
    return {
      code: err?.code ?? null,
      message: err?.message ?? null,
      details: JSON.stringify(json)
    };
  } catch {
    return { code: null, message: null, details: null };
  }
}

function normalizePhone(value) {
  const digits = String(value).replace(/\D/g, "");
  if (digits.length < 8) return "";
  return digits;
}

function formatParam(col, value, firstNameCol) {
  if (value === undefined || value === null) return "";
  if (firstNameCol && col === firstNameCol) {
    const parts = String(value).trim().split(/\s+/).filter(Boolean);
    return parts[0] || "";
  }
  return String(value);
}

async function readCsv(filePath, max) {
  const records = [];
  let headers = [];
  const stream = fs.createReadStream(filePath);

  const parser = stream.pipe(parse({
    columns: true,
    skip_empty_lines: true,
    bom: true,
    trim: true
  }));

  for await (const record of parser) {
    if (headers.length === 0) headers = Object.keys(record);
    records.push(record);
    if (max && records.length >= max) break;
  }

  return { records, headers };
}

async function loadExclusions(filePath, col) {
  const { records } = await readCsv(filePath, null);
  const set = new Set();
  for (const record of records) {
    const value = record[col] ?? record[col?.trim?.()] ?? "";
    const phone = normalizePhone(value);
    if (phone) set.add(phone);
  }
  return set;
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (!key.startsWith("--")) continue;
    const next = argv[i + 1];
    if (!next || next.startsWith("--")) {
      out[key] = true;
      continue;
    }
    out[key] = next;
    i += 1;
  }
  return out;
}

function splitCsvArg(value) {
  return (value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function requiredArg(map, key) {
  const val = map[key];
  if (!val) fail(`Argumento obrigatorio: ${key}`);
  return val;
}

function requiredEnv(key) {
  const val = process.env[key];
  if (!val) fail(`Env obrigatorio: ${key}`);
  return val;
}

function fail(msg) {
  console.error(msg);
  process.exit(1);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
