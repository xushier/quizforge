import type { Option } from "./types";

/**
 * 选项乱序后，解析里引用的原始选项字母（如“故选 B”）需要映射为当前展示的字母，
 * 否则解析中的答案与界面上的选项标签会对不上。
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

  return text
    .replace(
      /(故选|应选|选择|选|正确答案(?:为|是)?|答案(?:为|是)?)([:：]?)\s*([A-H](?:\s*[、,，/和与]\s*[A-H])*)/g,
      (_match, prefix: string, separator: string, letters: string) =>
        prefix + separator + letters.replace(/[A-H]/g, (letter) => mapLetter(letter))
    )
    .replace(/选项\s*([A-H])(?![A-Za-z])/g, (_match, letter: string) => `选项${mapLetter(letter)}`)
    .replace(/([A-H])\s*项(?![A-Za-z])/g, (_match, letter: string) => `${mapLetter(letter)}项`)
    .replace(/[（(]([A-H])[）)]/g, (_match, letter: string) => `（${mapLetter(letter)}）`)
    .replace(
      /^(\s*)([A-H])(?=[.、．:：])/gm,
      (_match, space: string, letter: string) => `${space}${mapLetter(letter)}`
    );
}
