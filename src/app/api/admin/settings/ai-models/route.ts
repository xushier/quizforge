import { fail, ok, readJson, requireApiAdmin } from "@/lib/api";
import { getAIConfig } from "@/lib/settings";

export const maxDuration = 30;

/** 从当前填写的服务商接口读取可用模型列表。 */
export async function POST(request: Request) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;

  const body = await readJson<{
    provider?: "openai" | "anthropic";
    baseUrl?: string;
    apiKey?: string;
  }>(request);

  const saved = await getAIConfig();
  const provider = body.provider === "anthropic" ? "anthropic" : "openai";
  const apiKey = (body.apiKey || "").trim() || saved?.apiKey || "";
  const baseUrl =
    (body.baseUrl || "").trim() ||
    (provider === "anthropic" ? "https://api.anthropic.com" : "https://api.openai.com");

  if (!apiKey) return fail("请先填写 API Key");

  const trimmed = baseUrl.replace(/\/+$/, "");
  const url =
    provider === "anthropic"
      ? `${trimmed}${trimmed.includes("/v1") ? "/models" : "/v1/models"}`
      : `${trimmed}/models`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);

  try {
    const response = await fetch(url, {
      method: "GET",
      headers:
        provider === "anthropic"
          ? { "x-api-key": apiKey, "anthropic-version": "2023-06-01" }
          : { authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      return fail(`读取模型列表失败 (${response.status})：${detail.slice(0, 300)}`);
    }
    const data = (await response.json()) as {
      data?: Array<{ id?: string; name?: string }>;
      models?: Array<{ id?: string; name?: string }>;
    };
    const list = Array.isArray(data.data) ? data.data : Array.isArray(data.models) ? data.models : [];
    const models = Array.from(
      new Set(
        list
          .map((item) => (item.id || item.name || "").trim())
          .filter((id) => id.length > 0)
      )
    ).sort((a, b) => a.localeCompare(b));

    if (models.length === 0) return fail("接口未返回可用模型");
    return ok({ models });
  } catch (error) {
    const message =
      error instanceof Error && error.name === "AbortError"
        ? "读取模型列表超时，请检查接口地址"
        : error instanceof Error
          ? error.message
          : "读取模型列表失败";
    return fail(message);
  } finally {
    clearTimeout(timer);
  }
}
