import { AppError, ErrorCode } from "@/lib/errors";
import type { LlmProvider } from "@/lib/domain/types";
import { createMockProvider } from "@/lib/llm/mock-provider";
import { createOpenAIProvider } from "@/lib/llm/openai-provider";
import { createZhipuProvider } from "@/lib/llm/zhipu-provider";

export const getLlmProvider = (): LlmProvider => {
  const provider = (process.env.LLM_PROVIDER ?? "mock").toLowerCase();

  if (provider === "mock") {
    return createMockProvider();
  }

  if (provider === "openai") {
    return createOpenAIProvider();
  }

  if (provider === "zhipu" || provider === "zhipuai" || provider === "bigmodel") {
    return createZhipuProvider();
  }

  throw new AppError(ErrorCode.PROVIDER_UNAVAILABLE, `Unsupported LLM provider: ${provider}`, 500);
};
