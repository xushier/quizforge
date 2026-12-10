import type { Option } from "./types";

/**
 * 选项乱序后，解析里引用的原始选项字母（如“故选 B”“故 A、B、C 属于…”“答案为 AB”）
 * 需要映射为当前展示的字母，否则解析中的答案与界面上的选项标签会对不上。
 *
 * 解析统一基于原始选项顺序生成，因此这里把字母按原始顺序解释；
 * 多选题常见的列举、连写等引用形式也需要一并映射。
 */
export function remapAnalysisLetters(
  text: string,
  options: Option[],
  optionOrder?: string[]
): string {
  if (!text || !optionOrder || optionOrder.length === 0) return text;

  const byKey = new Map(options.map((option) => [option.key.toUpperCase(), option]));
  const displayKeyMap = new Map<string, string>();
  optionOrder.forEach((key, index) => {
    const option = byKey.get(key.toUpperCase());
    if (option) displayKeyMap.set(option.key.toUpperCase(), "ABCDEFGH"[index] || option.key);
  });
  if (displayKeyMap.size === 0) return text;

  const mapLetter = (letter: string) => displayKeyMap.get(letter.toUpperCase()) ?? letter;
  const mapLetters = (letters: string) => letters.replace(/[A-H]/g, mapLetter);

  // 一条正则覆盖多种引用形态，保证每个字母只映射一次：
  // 1. 故选/答案等前缀后的单个或多个选项字母（含“答案为AB”这种连写）
  // 2. “选项A、B、C”这类列举
  // 3. 独立的字母列举（如“故排除C、D”），排除“A、B、C类/级/相”这类分类表述
  // 4. 连写字母 + 正确/错误等结论（如“ABC正确”）
  // 5. 单字母 + 正确/错误等结论
  // 6. A项、（A）、行首 A. 等直接引用
  const letterGroup = "[A-H]+(?:\\s*[、,，/和与]\\s*[A-H]+)*";
  const pattern = new RegExp(
    [
      `(?:故选|应选|选择|选|正确答案(?:为|是)?|答案(?:为|是)?|正确选项(?:为|是)?)[：:，,\\s]*${letterGroup}`,
      `选项\\s*${letterGroup}`,
      `[A-H](?:\\s*[、,，/和与]\\s*[A-H])+(?![A-Za-z类级相]|[、,，/和与]\\s*[A-H]\\s*(?:[、,，/和与]\\s*[A-H]\\s*)*[类级相])`,
      `(?<![A-Za-z])[A-H]{2,}(?![A-Za-z])(?=\\s*(?:项|正确|错误|对|错|均|都|皆|全|符合|不符合|属于|不属于))`,
      `(?<![A-Za-z])[A-H](?=\\s*(?:正确|错误|对|错|符合|不符合|属于|不属于))`,
      `(?<![A-Za-z])[A-H]\\s*项(?![A-Za-z])`,
      `[（(][A-H][）)]`,
      `^\\s*[A-H](?=[.．:：]|、(?![A-H]))`,
    ].join("|"),
    "gm"
  );

  return text.replace(pattern, (match) => mapLetters(match));
}
