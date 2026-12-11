/**
 * 从解析文本中识别“解析认为正确的选项字母”，用于提示答案与解析可能不一致。
 *
 * 只识别结论性表述（正确答案 / 故选 / “A、B、C 正确”等），
 * 不做语义推断，因此结果仅作为人工复核线索。
 */

const STRONG_GROUP = "[A-H]+(?:\\s*[、,，/和与]\\s*[A-H]+)*";
const LIST_GROUP = "[A-H](?:\\s*[、,，/和与]\\s*[A-H])+";

function toLetters(raw: string): string[] {
  return [...new Set(raw.match(/[A-H]/g) || [])].sort();
}

function collect(patterns: RegExp[], text: string): string[] {
  const claims = new Set<string>();
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const letters = toLetters(match[1] || "");
      if (letters.length > 0) claims.add(letters.join(""));
    }
  }
  return [...claims];
}

/** 返回解析给出的一组选项字母；无法确定或结论互相矛盾时返回 null。 */
export function extractAnalysisAnswer(analysis: string, type: string): string[] | null {
  if (!analysis.trim() || (type !== "single" && type !== "multiple")) return null;

  const strong = collect(
    [
      new RegExp(`正确答案(?:为|是)?\\s*[:：]?\\s*(${STRONG_GROUP})`, "g"),
      new RegExp(`(?:参考)?答案(?:为|是)\\s*[:：]?\\s*(${STRONG_GROUP})`, "g"),
      new RegExp(`(?:正确选项|应选项)(?:为|是)?\\s*[:：]?\\s*(${STRONG_GROUP})`, "g"),
      new RegExp(`(?<!不)(?<!勿)(?<!未)(?<!不[宜应可])(?:故选|应选|选择)\\s*[:：]?\\s*(${STRONG_GROUP})`, "g"),
    ],
    analysis
  );
  if (strong.length > 0) {
    return strong.length === 1 ? strong[0].split("") : null;
  }

  const list = collect(
    [
      new RegExp(
        `(?<![A-Za-z])(${LIST_GROUP})(?![A-Za-z类级相]|[、,，/和与]\\s*[A-H]\\s*(?:[、,，/和与]\\s*[A-H]\\s*)*[类级相])\\s*(?:[一二两三四五六七八九十]+)?(?:项|选项)?\\s*(?:均|都|皆|全)?\\s*(?:正确|符合|属于)`,
        "g"
      ),
    ],
    analysis
  );
  if (list.length > 0) {
    return list.length === 1 ? list[0].split("") : null;
  }

  // 多选题里单说“A 正确”只代表 A 是正确项之一，不能当成本题完整答案
  if (type !== "single") return null;

  const single = collect(
    [
      new RegExp(
        `(?:选项\\s*)?(?<![A-Za-z])([A-H])(?![A-Za-z])\\s*(?:项|选项)?\\s*(?:正确|符合)`,
        "g"
      ),
    ],
    analysis
  );
  return single.length === 1 ? single[0].split("") : null;
}
