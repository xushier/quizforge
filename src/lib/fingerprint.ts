import { createHash } from "crypto";
import type { Option } from "./types";
import { normalizeTextForCompare } from "./utils";

/**
 * 题目判重指纹：题型 + 规范化题干 + 排序后的选项。
 * 答案不参与，因此题干相同而答案不同会被判定为冲突。
 */
export function questionFingerprint(type: string, content: string, options: Option[]): string {
  const normalizedContent = normalizeTextForCompare(content);
  const normalizedOptions = (options || [])
    .map((option) => `${option.key.trim().toUpperCase()}:${normalizeTextForCompare(option.text)}`)
    .sort()
    .join("|");
  return createHash("sha256")
    .update(`${type}|${normalizedContent}|${normalizedOptions}`)
    .digest("hex");
}
