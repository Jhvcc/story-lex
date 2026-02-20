import { AppError, ErrorCode } from "@/lib/errors";
import type { LlmProvider, LlmRepairInput, LlmStoryInput, StoryDraft } from "@/lib/domain/types";
import { createRepairPrompt, createStoryPrompt } from "@/lib/llm/prompt";

const ZHIPU_API_URL = "https://open.bigmodel.cn/api/paas/v4/chat/completions";

type ZhipuContentPart = {
  type?: string;
  text?: string;
};

type ZhipuResponse = {
  choices?: Array<{
    message?: {
      content?: string | ZhipuContentPart[];
    };
  }>;
};

const toTextContent = (content: string | ZhipuContentPart[] | undefined): string | undefined => {
  if (typeof content === "string") {
    return content;
  }

  if (Array.isArray(content)) {
    return content
      .map((part) => part.text ?? "")
      .join("")
      .trim();
  }

  return undefined;
};

const extractJsonCandidate = (content: string): string => {
  const trimmed = content.trim();

  const fencedJsonMatch = trimmed.match(/```json\s*([\s\S]*?)\s*```/i);
  if (fencedJsonMatch?.[1]) {
    return fencedJsonMatch[1].trim();
  }

  const fencedMatch = trimmed.match(/```\s*([\s\S]*?)\s*```/i);
  if (fencedMatch?.[1]) {
    return fencedMatch[1].trim();
  }

  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }

  return trimmed;
};

const parseDraft = (content: string | undefined): StoryDraft => {
  if (!content) {
    throw new AppError(ErrorCode.PROVIDER_UNAVAILABLE, "Zhipu response is empty", 502);
  }

  const candidate = extractJsonCandidate(content);

  try {
    const parsed = JSON.parse(candidate) as StoryDraft;
    if (!Array.isArray(parsed.paragraphs) || parsed.paragraphs.length === 0) {
      throw new Error("paragraphs missing");
    }
    return parsed;
  } catch {
    throw new AppError(ErrorCode.PROVIDER_UNAVAILABLE, "Zhipu response is not valid JSON", 502, {
      rawContentPreview: content.slice(0, 400),
      parsedCandidatePreview: candidate.slice(0, 400),
    });
  }
};

const callZhipu = async (prompt: string, model: string): Promise<StoryDraft> => {
  const apiKey = process.env.ZHIPU_API_KEY;
  const rawTimeoutMs = Number(process.env.LLM_TIMEOUT_MS ?? "30000");
  const requestTimeoutMs = Number.isFinite(rawTimeoutMs) ? Math.max(rawTimeoutMs, 30000) + 2000 : 32000;

  if (!apiKey) {
    throw new AppError(ErrorCode.PROVIDER_UNAVAILABLE, "ZHIPU_API_KEY is not configured", 503);
  }

  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), requestTimeoutMs);

  let response: Response;
  try {
    response = await fetch(ZHIPU_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: "You are a helpful assistant that only returns JSON." },
          { role: "user", content: prompt },
        ],
        temperature: 0.7,
        stream: false,
        response_format: { type: "json_object" },
      }),
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new AppError(ErrorCode.GENERATION_TIMEOUT, "Zhipu request timed out", 504);
    }
    throw error;
  } finally {
    clearTimeout(timeoutHandle);
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new AppError(ErrorCode.PROVIDER_UNAVAILABLE, "Zhipu request failed", 502, {
      status: response.status,
      body: errorText,
      model,
    });
  }

  const data = (await response.json()) as ZhipuResponse;
  const content = toTextContent(data.choices?.[0]?.message?.content);
  return parseDraft(content);
};

export const createZhipuProvider = (): LlmProvider => {
  const model = process.env.LLM_MODEL ?? "glm-4-flash-250414";

  return {
    name: "zhipu",
    model,
    async generateStory(input: LlmStoryInput) {
      return callZhipu(createStoryPrompt(input), model);
    },
    async repairStory(input: LlmRepairInput) {
      return callZhipu(createRepairPrompt(input), model);
    },
  };
};
