import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";

type VendorSource = {
  sourceName: string;
  type: "ocr_images" | "json_dict";
  path: string;
  version?: string;
  license?: string;
  updatedAt?: string;
};

type WordbookManifestEntry = {
  id: string;
  name: string;
  description?: string;
  file: string;
  isSystem?: boolean;
  defaultLevel: string;
  tag?: string;
};

type OcrWord = {
  text: string;
  count: number;
};

type SenseRecord = {
  partOfSpeech: string | null;
  definitionsEn: string[];
  definitionsZh: string[];
  examples: string[];
};

type ParsedDictionaryEntry = {
  text: string;
  lemma: string;
  partOfSpeech: string | null;
  pronunciation: string | null;
  definitionsEn: string[];
  definitionsZh: string[];
  senses: SenseRecord[];
  cefr: string | null;
};

type MergedWord = {
  text: string;
  lemma: string;
  partOfSpeech: string | null;
  definitionsEn: Set<string>;
  definitionsZh: Set<string>;
  senses: SenseRecord[];
  sourceCoverage: Set<string>;
  ocrCount: number;
  cefr: string | null;
  pronunciation: string | null;
};

type OutputLexiconEntry = {
  text: string;
  lemma: string;
  level: string;
  cefr: string | null;
  partOfSpeech: string | null;
  definitionsEn: string[];
  definitionsZh: string[];
  senses: SenseRecord[];
  sourceCoverage: string[];
  ocrCount: number;
  difficultyScore: number;
  assignedWordbooks: string[];
  pronunciation: string | null;
};

const ROOT = process.cwd();
const VENDOR_MANIFEST_PATH = path.join(ROOT, "data", "sources", "vendor", "manifest.json");
const WORDBOOK_MANIFEST_PATH = path.join(ROOT, "data", "wordbooks", "manifest.json");
const OCR_WORDS_PATH = path.join(ROOT, "data", "sources", "normalized", "remix_ocr_words.json");
const OUTPUT_LEXICON_PATH = path.join(ROOT, "data", "sources", "normalized", "merged_lexicon.json");
const DEFAULT_AIC_DIR = path.join(ROOT, "data", "sources", "vendor", "aictionary", "dictionary");

const BUCKET_PROFILES = [
  { id: "wb_gaokao_core", share: 0.09 },
  { id: "wb_cet4_core", share: 0.13 },
  { id: "wb_oxford_3000", share: 0.12 },
  { id: "wb_cet6_core", share: 0.16 },
  { id: "wb_ielts_core", share: 0.17 },
  { id: "wb_toefl_core", share: 0.16 },
  { id: "wb_kaoyan_core", share: 0.17 },
] as const;

const BUCKET_ORDER = BUCKET_PROFILES.map((item) => item.id);

const CEFR_SCORES: Record<string, number> = {
  A1: 1,
  A2: 2,
  B1: 3,
  B2: 4,
  C1: 5,
  C2: 6,
};

const POS_ALIAS: Record<string, string> = {
  v: "verb",
  vi: "verb",
  vt: "verb",
  n: "noun",
  adj: "adjective",
  adv: "adverb",
  prep: "preposition",
  pron: "pronoun",
  conj: "conjunction",
  interj: "interjection",
  aux: "auxiliary",
  art: "article",
  det: "determiner",
};

const normalizeWord = (value: string): string => {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z' -]/g, "")
    .replace(/\s+/g, " ")
    .trim();
};

const sanitizeField = (value: string): string => {
  return value.replace(/\|/g, "/").replace(/\r?\n/g, " ").trim();
};

const asStringArray = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
  }

  if (typeof value === "string" && value.trim().length > 0) {
    return [value.trim()];
  }

  return [];
};

const pickString = (value: unknown): string | null => {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
};

const dedupe = (values: string[]): string[] => {
  return Array.from(new Set(values.map((item) => item.trim()).filter((item) => item.length > 0)));
};

const normalizePos = (value: string | null): string | null => {
  if (!value) {
    return null;
  }
  const key = value.trim().toLowerCase().replace(/\.$/, "");
  if (!key) {
    return null;
  }
  return POS_ALIAS[key] ?? key;
};

const hasCjk = (value: string): boolean => {
  return /[\u4e00-\u9fff]/.test(value);
};

const parseConciseDefinition = (value: string | null): { partOfSpeech: string | null; zh: string[]; en: string[] } => {
  if (!value) {
    return { partOfSpeech: null, zh: [], en: [] };
  }

  const concise = value.trim();
  if (!concise) {
    return { partOfSpeech: null, zh: [], en: [] };
  }

  const match = concise.match(/^([a-z.\/ ]+)\s+(.+)$/i);
  const inferredPos = match ? normalizePos(match[1]!.replace(/\./g, "").split("/")[0] ?? null) : null;
  const body = match ? match[2]!.trim() : concise;
  const segments = dedupe(
    body
      .split(/[;,，；]/)
      .map((item) => item.trim())
      .filter((item) => item.length > 0),
  );

  const zh: string[] = [];
  const en: string[] = [];
  for (const item of segments) {
    if (hasCjk(item)) {
      zh.push(item);
    } else {
      en.push(item);
    }
  }

  return { partOfSpeech: inferredPos, zh, en };
};

const readJsonFile = async (targetPath: string): Promise<unknown> => {
  const raw = await fs.readFile(targetPath, "utf8");
  return JSON.parse(raw) as unknown;
};

const readVendorManifest = async (): Promise<VendorSource[]> => {
  const payload = await readJsonFile(VENDOR_MANIFEST_PATH).catch(() => []);
  return Array.isArray(payload) ? (payload as VendorSource[]) : [];
};

const resolveAictionaryPath = async (): Promise<string> => {
  const vendorManifest = await readVendorManifest();
  const source = vendorManifest.find((item) => item.type === "json_dict" && item.sourceName.includes("aictionary"));
  if (!source) {
    return DEFAULT_AIC_DIR;
  }
  return path.isAbsolute(source.path) ? source.path : path.join(ROOT, source.path);
};

const readAictionaryObjects = async (sourcePath: string): Promise<Record<string, unknown>[]> => {
  const stats = await fs.stat(sourcePath).catch(() => null);
  if (!stats) {
    return [];
  }

  if (stats.isDirectory()) {
    const files = (await fs.readdir(sourcePath))
      .filter((name) => name.endsWith(".json"))
      .map((name) => path.join(sourcePath, name))
      .sort();

    const result: Record<string, unknown>[] = [];
    for (const filePath of files) {
      const payload = await readJsonFile(filePath).catch(() => null);
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        continue;
      }
      result.push(payload as Record<string, unknown>);
    }
    return result;
  }

  const payload = await readJsonFile(sourcePath).catch(() => null);
  if (!payload) {
    return [];
  }

  return collectObjects(payload);
};

const collectObjects = (payload: unknown): Record<string, unknown>[] => {
  const result: Record<string, unknown>[] = [];
  const stack: unknown[] = [payload];

  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) {
      continue;
    }

    if (Array.isArray(current)) {
      for (const item of current) {
        stack.push(item);
      }
      continue;
    }

    if (typeof current !== "object") {
      continue;
    }

    const record = current as Record<string, unknown>;
    const wordCandidate =
      pickString(record.word) ??
      pickString(record.headword) ??
      pickString(record.term) ??
      pickString(record.text) ??
      pickString(record.vocab);

    if (wordCandidate) {
      result.push(record);
    }

    for (const value of Object.values(record)) {
      if (value && (Array.isArray(value) || typeof value === "object")) {
        stack.push(value);
      }
    }
  }

  return result;
};

const parseMeaningSense = (raw: Record<string, unknown>): SenseRecord | null => {
  const partOfSpeech = normalizePos(pickString(raw.partOfSpeech) ?? pickString(raw.pos));

  const definitionsEn = dedupe(
    [
      ...asStringArray(raw.definitionsEn),
      ...asStringArray(raw.definitionEn),
      ...asStringArray(raw.definition),
      ...asStringArray(raw.explanation_en),
      ...asStringArray(raw.explanationsEn),
      ...asStringArray(raw.text),
    ].filter(Boolean),
  );
  const definitionsZh = dedupe(
    [
      ...asStringArray(raw.definitionsZh),
      ...asStringArray(raw.definitionZh),
      ...asStringArray(raw.translation),
      ...asStringArray(raw.translations),
      ...asStringArray(raw.explanation_cn),
      ...asStringArray(raw.explanationsZh),
    ].filter(Boolean),
  );
  const examples = dedupe(
    [
      ...asStringArray(raw.examples),
      ...asStringArray(raw.example),
      ...asStringArray(raw.example_en),
      ...asStringArray(raw.example_cn),
    ].filter(Boolean),
  );

  if (definitionsEn.length === 0 && definitionsZh.length === 0) {
    return null;
  }

  return {
    partOfSpeech,
    definitionsEn,
    definitionsZh,
    examples,
  };
};

const parseAictionaryEntry = (record: Record<string, unknown>): ParsedDictionaryEntry | null => {
  const text = normalizeWord(
    pickString(record.word) ??
      pickString(record.headword) ??
      pickString(record.term) ??
      pickString(record.text) ??
      pickString(record.vocab) ??
      "",
  );

  if (!text) {
    return null;
  }

  const lemma = normalizeWord(pickString(record.lemma) ?? text) || text;
  const partOfSpeech = normalizePos(pickString(record.partOfSpeech) ?? pickString(record.pos));
  const pronunciation = pickString(record.pronunciation) ?? pickString(record.phonetic);
  const cefrRaw = (pickString(record.cefr) ?? pickString(record.level) ?? pickString(record.difficulty) ?? "").toUpperCase();
  const cefr = CEFR_SCORES[cefrRaw] ? cefrRaw : null;

  const concise = parseConciseDefinition(pickString(record.concise_definition));
  const definitionsEn = dedupe(
    asStringArray(record.definitionsEn)
      .concat(asStringArray(record.definitionEn), asStringArray(record.definition), concise.en),
  );
  const definitionsZh = dedupe(
    asStringArray(record.definitionsZh)
      .concat(asStringArray(record.definitionZh), asStringArray(record.translation), asStringArray(record.translations), concise.zh),
  );

  const senses: SenseRecord[] = [];
  for (const value of [record.definitions, record.senses, record.meanings]) {
    if (!Array.isArray(value)) {
      continue;
    }
    for (const item of value) {
      if (!item || typeof item !== "object") {
        continue;
      }
      const parsed = parseMeaningSense(item as Record<string, unknown>);
      if (parsed) {
        senses.push(parsed);
      }
    }
  }

  if (senses.length === 0) {
    const fallbackSense = parseMeaningSense(record);
    if (fallbackSense) {
      senses.push(fallbackSense);
    }
  }

  const normalizedDefinitionsEn = definitionsEn.length > 0 ? definitionsEn : senses.flatMap((sense) => sense.definitionsEn);
  const normalizedDefinitionsZh = definitionsZh.length > 0 ? definitionsZh : senses.flatMap((sense) => sense.definitionsZh);
  const inferredPos = partOfSpeech ?? senses[0]?.partOfSpeech ?? concise.partOfSpeech ?? null;

  return {
    text,
    lemma,
    partOfSpeech: inferredPos,
    pronunciation,
    definitionsEn: normalizedDefinitionsEn,
    definitionsZh: normalizedDefinitionsZh,
    senses,
    cefr,
  };
};

const mergeSenseRecords = (existing: SenseRecord[], incoming: SenseRecord[]): SenseRecord[] => {
  const merged = new Map<string, SenseRecord>();

  const upsert = (sense: SenseRecord) => {
    const key = (sense.partOfSpeech ?? "unknown").toLowerCase();
    const prev = merged.get(key);
    if (!prev) {
      merged.set(key, {
        partOfSpeech: sense.partOfSpeech,
        definitionsEn: Array.from(new Set(sense.definitionsEn)),
        definitionsZh: Array.from(new Set(sense.definitionsZh)),
        examples: Array.from(new Set(sense.examples)),
      });
      return;
    }

    prev.definitionsEn = Array.from(new Set([...prev.definitionsEn, ...sense.definitionsEn]));
    prev.definitionsZh = Array.from(new Set([...prev.definitionsZh, ...sense.definitionsZh]));
    prev.examples = Array.from(new Set([...prev.examples, ...sense.examples]));
  };

  for (const sense of existing) {
    upsert(sense);
  }
  for (const sense of incoming) {
    upsert(sense);
  }

  return Array.from(merged.values());
};

const inferLevelFromPercentile = (percentile: number): string => {
  if (percentile < 0.2) return "A2";
  if (percentile < 0.6) return "B1";
  if (percentile < 0.92) return "B2";
  return "C1";
};

const computeDifficultyScore = (entry: MergedWord): number => {
  const cefrWeight = (entry.cefr && CEFR_SCORES[entry.cefr] ? CEFR_SCORES[entry.cefr] : 3) * 18;
  const freqSignal = entry.ocrCount > 0 ? Math.max(0, 35 - Math.log2(entry.ocrCount + 1) * 7) : 30;
  const lengthSignal = Math.max(0, entry.text.length - 4) * 2;
  const complexitySignal =
    /[-']/.test(entry.text) || /(tion|sion|ment|ance|ence|ality|ively|ically)$/i.test(entry.text) ? 8 : 0;
  return Math.round(cefrWeight + freqSignal + lengthSignal + complexitySignal);
};

const toOutputEntry = (entry: MergedWord): OutputLexiconEntry => {
  const definitionsEn = Array.from(entry.definitionsEn);
  const definitionsZh = Array.from(entry.definitionsZh);
  const difficultyScore = computeDifficultyScore(entry);

  return {
    text: entry.text,
    lemma: entry.lemma || entry.text,
    level: entry.cefr ?? "",
    cefr: entry.cefr,
    partOfSpeech: entry.partOfSpeech,
    definitionsEn: definitionsEn.length > 0 ? definitionsEn : [`${entry.text} (from external source)`],
    definitionsZh: definitionsZh.length > 0 ? definitionsZh : [`${entry.text}（外部词源）`],
    senses: entry.senses,
    sourceCoverage: Array.from(entry.sourceCoverage).sort(),
    ocrCount: entry.ocrCount,
    difficultyScore,
    assignedWordbooks: [],
    pronunciation: entry.pronunciation,
  };
};

const assignWordbooks = (entries: OutputLexiconEntry[]): Map<string, OutputLexiconEntry[]> => {
  const sorted = [...entries].sort((a, b) => {
    if (a.difficultyScore !== b.difficultyScore) {
      return a.difficultyScore - b.difficultyScore;
    }
    return a.text.localeCompare(b.text);
  });

  const buckets = new Map<string, OutputLexiconEntry[]>();
  for (const id of BUCKET_ORDER) {
    buckets.set(id, []);
  }

  if (sorted.length === 0) {
    return buckets;
  }

  for (let index = 0; index < sorted.length; index += 1) {
    const item = sorted[index]!;
    if (!item.cefr) {
      const percentile = sorted.length <= 1 ? 0 : index / (sorted.length - 1);
      item.level = inferLevelFromPercentile(percentile);
    }
  }

  let offset = 0;
  for (let index = 0; index < BUCKET_PROFILES.length; index += 1) {
    const profile = BUCKET_PROFILES[index]!;
    const isLast = index === BUCKET_PROFILES.length - 1;
    const remaining = sorted.length - offset;
    if (remaining <= 0) {
      break;
    }

    let takeCount: number;
    if (isLast) {
      takeCount = remaining;
    } else {
      const desired = Math.round(sorted.length * profile.share);
      const reserveForRemainingBooks = BUCKET_PROFILES.length - index - 1;
      takeCount = Math.max(1, Math.min(desired, remaining - reserveForRemainingBooks));
    }

    const assigned = sorted.slice(offset, offset + takeCount);
    for (const item of assigned) {
      buckets.get(profile.id)!.push(item);
      item.assignedWordbooks.push(profile.id);
    }
    offset += takeCount;
  }

  return buckets;
};

async function main() {
  const wordbookManifestPayload = await readJsonFile(WORDBOOK_MANIFEST_PATH);
  const wordbookManifest = Array.isArray(wordbookManifestPayload)
    ? (wordbookManifestPayload as WordbookManifestEntry[])
    : [];
  const wordbookById = new Map(wordbookManifest.map((item) => [item.id, item]));

  const ocrPayload = (await readJsonFile(OCR_WORDS_PATH).catch(() => null)) as { words?: OcrWord[] } | null;
  const ocrWords = Array.isArray(ocrPayload?.words) ? ocrPayload!.words : [];

  const aictionaryPath = await resolveAictionaryPath();
  const aictionaryObjects = await readAictionaryObjects(aictionaryPath);
  const parsedAictionaryEntries = aictionaryObjects
    .map((record) => parseAictionaryEntry(record))
    .filter((item): item is ParsedDictionaryEntry => Boolean(item));

  const merged = new Map<string, MergedWord>();

  const upsert = (text: string): MergedWord => {
    const existing = merged.get(text);
    if (existing) {
      return existing;
    }
    const created: MergedWord = {
      text,
      lemma: text,
      partOfSpeech: null,
      definitionsEn: new Set<string>(),
      definitionsZh: new Set<string>(),
      senses: [],
      sourceCoverage: new Set<string>(),
      ocrCount: 0,
      cefr: null,
      pronunciation: null,
    };
    merged.set(text, created);
    return created;
  };

  for (const item of ocrWords) {
    const text = normalizeWord(item.text);
    if (!text) {
      continue;
    }
    const entry = upsert(text);
    entry.sourceCoverage.add("remix_webp_ocr");
    entry.ocrCount += Math.max(1, Number(item.count) || 1);
  }

  for (const item of parsedAictionaryEntries) {
    const entry = upsert(item.text);
    entry.lemma = item.lemma || entry.lemma;
    entry.partOfSpeech = entry.partOfSpeech ?? item.partOfSpeech;
    if (item.cefr) {
      entry.cefr = item.cefr;
    }
    if (item.pronunciation && !entry.pronunciation) {
      entry.pronunciation = item.pronunciation;
    }
    for (const definition of item.definitionsEn) {
      entry.definitionsEn.add(definition);
    }
    for (const definition of item.definitionsZh) {
      entry.definitionsZh.add(definition);
    }
    entry.senses = mergeSenseRecords(entry.senses, item.senses);
    entry.sourceCoverage.add("aictionary_open");
  }

  const outputEntries = Array.from(merged.values()).map((entry) => toOutputEntry(entry));
  const buckets = assignWordbooks(outputEntries);

  for (const bucketId of BUCKET_ORDER) {
    const manifestEntry = wordbookById.get(bucketId);
    if (!manifestEntry) {
      throw new Error(`Wordbook id missing from manifest: ${bucketId}`);
    }
    const filePath = path.join(ROOT, "data", "wordbooks", manifestEntry.file);
    const words = buckets.get(bucketId) ?? [];
    const lines = words
      .slice()
      .sort((a, b) => a.text.localeCompare(b.text))
      .map((word) =>
        [
          sanitizeField(word.text),
          sanitizeField(word.lemma),
          sanitizeField(word.level),
          sanitizeField(word.partOfSpeech ?? ""),
          sanitizeField(word.definitionsZh[0] ?? `${word.text}（外部词源）`),
          sanitizeField(word.definitionsEn[0] ?? `${word.text} (from external source)`),
        ].join("|"),
      );
    await fs.writeFile(filePath, `${lines.join("\n")}\n`, "utf8");
    console.log(`[build-wordbooks] wrote ${path.relative(ROOT, filePath)} (${lines.length} words)`);
  }

  await fs.mkdir(path.dirname(OUTPUT_LEXICON_PATH), { recursive: true });
  await fs.writeFile(
    OUTPUT_LEXICON_PATH,
    JSON.stringify(
      {
        meta: {
          generatedAt: new Date().toISOString(),
          sourceCoverage: {
            remixOcrWords: ocrWords.length,
            aictionaryEntries: parsedAictionaryEntries.length,
          },
          mappingStrategy: "difficulty_percentile_leveling + quota_bucket_partition",
          bucketOrder: BUCKET_ORDER,
        },
        entries: outputEntries.sort((a, b) => a.text.localeCompare(b.text)),
      },
      null,
      2,
    ),
    "utf8",
  );

  console.log(
    `[build-wordbooks] done. merged_words=${outputEntries.length}, output=${path.relative(ROOT, OUTPUT_LEXICON_PATH)}`,
  );
}

export const __internal = {
  parseMeaningSense,
  parseAictionaryEntry,
  parseConciseDefinition,
};

const currentFile = fileURLToPath(import.meta.url);
const entryFile = process.argv[1] ? path.resolve(process.argv[1]) : "";

if (entryFile === currentFile) {
  main().catch((error) => {
    console.error(`[build-wordbooks] failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
