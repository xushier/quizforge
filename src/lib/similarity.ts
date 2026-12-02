import { normalizeTextForCompare } from "./utils";

function bigrams(value: string): Map<string, number> {
  const map = new Map<string, number>();
  if (value.length === 1) {
    map.set(value, 1);
    return map;
  }
  for (let i = 0; i < value.length - 1; i++) {
    const gram = value.slice(i, i + 2);
    map.set(gram, (map.get(gram) || 0) + 1);
  }
  return map;
}

function diceCoefficient(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const aGrams = bigrams(a);
  const bGrams = bigrams(b);
  let intersection = 0;
  let aTotal = 0;
  let bTotal = 0;
  for (const count of aGrams.values()) aTotal += count;
  for (const count of bGrams.values()) bTotal += count;
  for (const [gram, count] of aGrams) {
    const other = bGrams.get(gram);
    if (other) intersection += Math.min(count, other);
  }
  return (2 * intersection) / (aTotal + bTotal);
}

function lcsRatio(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const limit = 700;
  const left = a.length > limit ? a.slice(0, limit) : a;
  const right = b.length > limit ? b.slice(0, limit) : b;
  const prev = new Array<number>(right.length + 1).fill(0);
  const curr = new Array<number>(right.length + 1).fill(0);
  for (let i = 1; i <= left.length; i++) {
    for (let j = 1; j <= right.length; j++) {
      if (left[i - 1] === right[j - 1]) curr[j] = prev[j - 1] + 1;
      else curr[j] = Math.max(prev[j], curr[j - 1]);
    }
    for (let j = 0; j <= right.length; j++) prev[j] = curr[j];
    curr.fill(0);
  }
  return prev[right.length] / Math.max(left.length, right.length);
}

/**
 * 问答题相似度（0-100）。
 * 采用字符二元组 Dice 系数 + 最长公共子序列比例混合计算，
 * 对中文文本无需分词依赖。
 */
export function textSimilarity(userAnswer: string, reference: string): number {
  const a = normalizeTextForCompare(userAnswer || "");
  const b = normalizeTextForCompare(reference || "");
  if (!a || !b) return 0;
  if (a === b) return 100;
  if (a.includes(b) || b.includes(a)) {
    const ratio = Math.min(a.length, b.length) / Math.max(a.length, b.length);
    return Math.round(clampSimilarity(85 + ratio * 15));
  }
  const dice = diceCoefficient(a, b);
  const lcs = lcsRatio(a, b);
  return Math.round(clampSimilarity((dice * 0.6 + lcs * 0.4) * 100));
}

function clampSimilarity(value: number): number {
  return Math.max(0, Math.min(100, value));
}
