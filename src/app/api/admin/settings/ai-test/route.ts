import { fail, ok, readJson, requireApiAdmin } from "@/lib/api";
import { testAIConnection } from "@/lib/ai";
import { getAIConfig, setSettings } from "@/lib/settings";

export const maxDuration = 60;

export async function POST(request: Request) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;

  const body = await readJson<{
    provider?: "openai" | "anthropic";
    baseUrl?: string;
    apiKey?: string;
    model?: string;
  }>(request);

  let config = await getAIConfig();
  if (body.apiKey || body.baseUrl || body.provider || body.model) {
    const provider = body.provider === "anthropic" ? "anthropic" : "openai";
    const apiKey = (body.apiKey || "").trim() || config?.apiKey || "";
    if (!apiKey) return fail("请先填写 API Key");
    config = {
      provider,
      baseUrl:
        (body.baseUrl || "").trim() ||
        (provider === "anthropic" ? "https://api.anthropic.com" : "https://api.openai.com"),
      apiKey,
      model: (body.model || "").trim() || (provider === "anthropic" ? "claude-sonnet-4-20250514" : "gpt-4o-mini"),
      visionModel: "",
      temperature: 0.2,
      extractPrompt: "",
      analysisPrompt: "",
    };
  }

  if (!config) return fail("请先保存 AI 配置（API Key 必填）");

  try {
    const reply = await testAIConnection(config);
    return ok({ ok: true, reply: reply.slice(0, 200), model: config.model });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "AI 连接测试失败");
  }
}

/** 保存临时填写的配置并测试 */
export async function PUT(request: Request) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;

  const body = await readJson<Record<string, string>>(request);
  const values: Record<string, string> = {};
  for (const key of ["ai.provider", "ai.baseUrl", "ai.apiKey", "ai.model", "ai.visionModel"]) {
    if (typeof body[key] === "string") values[key] = body[key];
  }
  if (Object.keys(values).length === 0) return fail("没有可保存的配置");
  await setSettings(values);
  return ok({ ok: true });
}
