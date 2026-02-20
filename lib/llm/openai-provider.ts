import { AppError, ErrorCode } from "@/lib/errors";
import type { LlmProvider, LlmRepairInput, LlmStoryInput, StoryDraft } from "@/lib/domain/types";
import { createRepairPrompt, createStoryPrompt } from "@/lib/llm/prompt";

const OPENAI_API_URL = "https://api.openai.com/v1/chat/completions";

type OpenAIResponse = {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
};

const parseDraft = (content: string | undefined): StoryDraft => {
  if (!content) {
    throw new AppError(ErrorCode.PROVIDER_UNAVAILABLE, "OpenAI response is empty", 502);
  }

  try {
    const parsed = JSON.parse(content) as StoryDraft;
    if (!Array.isArray(parsed.paragraphs) || parsed.paragraphs.length === 0) {
      throw new Error("paragraphs missing");
    }
    return parsed;
  } catch {
    throw new AppError(ErrorCode.PROVIDER_UNAVAILABLE, "OpenAI response is not valid JSON", 502, {
      content,
    });
  }
};

const callOpenAI = async (prompt: string, model: string): Promise<StoryDraft> => {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    throw new AppError(ErrorCode.PROVIDER_UNAVAILABLE, "OPENAI_API_KEY is not configured", 503);
  }

  const response = await fetch(OPENAI_API_URL, {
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
      response_format: { type: "json_object" },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new AppError(ErrorCode.PROVIDER_UNAVAILABLE, "OpenAI request failed", 502, {
      status: response.status,
      body: errorText,
    });
  }

  const data = (await response.json()) as OpenAIResponse;
  return parseDraft(data.choices?.[0]?.message?.content);
};

export const createOpenAIProvider = (): LlmProvider => {
  const model = process.env.LLM_MODEL ?? "gpt-4.1-mini";

  return {
    name: "openai",
    model,
    async generateStory(input: LlmStoryInput) {
      return callOpenAI(createStoryPrompt(input), model);
    },
    async repairStory(input: LlmRepairInput) {
      return callOpenAI(createRepairPrompt(input), model);
    },
  };
};
