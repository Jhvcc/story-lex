import { execFile } from "child_process";
import { promises as fs } from "fs";
import { promisify } from "util";
import os from "os";
import path from "path";

const execFileAsync = promisify(execFile);

type VendorSource = {
  sourceName: string;
  type: "ocr_images" | "json_dict";
  path: string;
  version?: string;
  license?: string;
  updatedAt?: string;
};

type OcrWordRecord = {
  text: string;
  count: number;
  sampleFiles: string[];
};

const ROOT = process.cwd();
const VENDOR_MANIFEST_PATH = path.join(ROOT, "data", "sources", "vendor", "manifest.json");
const DEFAULT_REMIX_WEBP_DIR = path.join(ROOT, "data", "sources", "vendor", "remix-words-funny", "webp");
const OUTPUT_PATH = path.join(ROOT, "data", "sources", "normalized", "remix_ocr_words.json");
const OCR_LANG = process.env.OCR_LANG ?? "eng";
const TESSERACT_BIN = process.env.OCR_TESSERACT_BIN ?? "tesseract";
const SIPS_BIN = process.env.OCR_IMAGE_PREPROCESS_BIN ?? "sips";

const STOPWORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "by",
  "for",
  "from",
  "in",
  "is",
  "it",
  "of",
  "on",
  "or",
  "that",
  "the",
  "to",
  "with",
]);

const normalizeToken = (value: string): string => {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z' -]/g, "")
    .replace(/\s+/g, " ")
    .replace(/^-+|-+$/g, "")
    .trim();
};

const tokenize = (value: string): string[] => {
  const candidates = value.toLowerCase().match(/[a-z][a-z' -]{1,24}/g) ?? [];
  const normalized = candidates.map((item) => normalizeToken(item)).filter(Boolean);
  return normalized.filter((item) => !STOPWORDS.has(item) && item.length > 1);
};

const commandExists = async (command: string): Promise<boolean> => {
  try {
    await execFileAsync(command, ["--version"], { timeout: 10_000 });
    return true;
  } catch {
    return false;
  }
};

const readVendorManifest = async (): Promise<VendorSource[]> => {
  const raw = await fs.readFile(VENDOR_MANIFEST_PATH, "utf8").catch(() => "[]");
  const parsed = JSON.parse(raw) as unknown;
  if (!Array.isArray(parsed)) {
    return [];
  }
  return parsed.filter((item): item is VendorSource => Boolean(item && typeof item === "object")) as VendorSource[];
};

const resolveRemixDir = async (): Promise<string> => {
  const sources = await readVendorManifest();
  const remix = sources.find((item) => item.type === "ocr_images" && item.sourceName.includes("remix"));
  if (!remix) {
    return DEFAULT_REMIX_WEBP_DIR;
  }
  return path.isAbsolute(remix.path) ? remix.path : path.join(ROOT, remix.path);
};

const collectWebpFiles = async (dir: string): Promise<string[]> => {
  const files: string[] = [];
  const stack = [dir];

  while (stack.length > 0) {
    const current = stack.pop()!;
    const entries = await fs.readdir(current, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
        continue;
      }
      if (entry.isFile() && fullPath.toLowerCase().endsWith(".webp")) {
        files.push(fullPath);
      }
    }
  }

  return files.sort();
};

const runOcr = async (imagePath: string, canUseSips: boolean): Promise<string> => {
  if (!canUseSips) {
    const { stdout } = await execFileAsync(TESSERACT_BIN, [imagePath, "stdout", "--psm", "6", "-l", OCR_LANG], {
      timeout: 20_000,
      maxBuffer: 4 * 1024 * 1024,
    });
    return stdout ?? "";
  }

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "storylex-ocr-"));
  const outputPngPath = path.join(tempDir, `${path.basename(imagePath, path.extname(imagePath))}.png`);

  try {
    await execFileAsync(SIPS_BIN, ["-s", "format", "png", imagePath, "--out", outputPngPath], {
      timeout: 20_000,
      maxBuffer: 4 * 1024 * 1024,
    });
    const { stdout } = await execFileAsync(TESSERACT_BIN, [outputPngPath, "stdout", "--psm", "6", "-l", OCR_LANG], {
      timeout: 20_000,
      maxBuffer: 4 * 1024 * 1024,
    });
    return stdout ?? "";
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
};

async function main() {
  const remixDir = await resolveRemixDir();
  const files = await collectWebpFiles(remixDir);

  if (files.length === 0) {
    throw new Error(`No webp files found in ${remixDir}`);
  }

  const tesseractAvailable = await commandExists(TESSERACT_BIN);
  const sipsAvailable = await commandExists(SIPS_BIN);

  if (!tesseractAvailable) {
    console.warn(`[extract-remix] tesseract not found. Falling back to filename-only extraction.`);
  }

  const wordMap = new Map<string, { count: number; sampleFiles: Set<string> }>();

  for (let index = 0; index < files.length; index += 1) {
    const file = files[index]!;
    const relativeFile = path.relative(ROOT, file);
    const filenameTokens = tokenize(path.basename(file, path.extname(file)).replace(/[_\-]+/g, " "));

    const mergedTokens = new Set<string>(filenameTokens);
    if (tesseractAvailable) {
      try {
        const ocrText = await runOcr(file, sipsAvailable);
        for (const token of tokenize(ocrText)) {
          mergedTokens.add(token);
        }
      } catch (error) {
        console.warn(`[extract-remix] OCR failed on ${relativeFile}: ${error instanceof Error ? error.message : "unknown"}`);
      }
    }

    for (const token of mergedTokens) {
      const prev = wordMap.get(token);
      if (!prev) {
        wordMap.set(token, {
          count: 1,
          sampleFiles: new Set([relativeFile]),
        });
      } else {
        prev.count += 1;
        if (prev.sampleFiles.size < 6) {
          prev.sampleFiles.add(relativeFile);
        }
      }
    }

    if ((index + 1) % 50 === 0 || index === files.length - 1) {
      console.log(`[extract-remix] processed ${index + 1}/${files.length}`);
    }
  }

  const words: OcrWordRecord[] = Array.from(wordMap.entries())
    .map(([text, value]) => ({
      text,
      count: value.count,
      sampleFiles: Array.from(value.sampleFiles.values()),
    }))
    .sort((a, b) => (b.count !== a.count ? b.count - a.count : a.text.localeCompare(b.text)));

  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await fs.writeFile(
    OUTPUT_PATH,
    JSON.stringify(
      {
        meta: {
          source: "remix-words-funny",
          extractor: "ocr+filename",
          tesseractAvailable,
          sipsAvailable,
          processedFiles: files.length,
          generatedAt: new Date().toISOString(),
        },
        words,
      },
      null,
      2,
    ),
    "utf8",
  );

  console.log(`[extract-remix] done. unique_words=${words.length}, output=${path.relative(ROOT, OUTPUT_PATH)}`);
}

main().catch((error) => {
  console.error(`[extract-remix] failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
