import { describe, expect, it } from "vitest";
import { extractAnalysisAnswer } from "../answer-analysis";

describe("extractAnalysisAnswer", () => {
  it("解析为空或非选择题时返回 null", () => {
    expect(extractAnalysisAnswer("", "single")).toBeNull();
    expect(extractAnalysisAnswer("故选C。", "judge")).toBeNull();
    expect(extractAnalysisAnswer("故选C。", "fill")).toBeNull();
  });

  it("识别“正确答案 / 参考答案 / 正确选项”等明确结论", () => {
    expect(extractAnalysisAnswer("根据规定，正确答案为A、B、C。", "multiple")).toEqual(["A", "B", "C"]);
    expect(extractAnalysisAnswer("正确答案：D", "single")).toEqual(["D"]);
    expect(extractAnalysisAnswer("参考答案是B", "single")).toEqual(["B"]);
    expect(extractAnalysisAnswer("正确选项为C。", "single")).toEqual(["C"]);
    expect(extractAnalysisAnswer("答案为AB。", "multiple")).toEqual(["A", "B"]);
  });

  it("识别“故选 / 应选 / 选择”等结论表述", () => {
    expect(extractAnalysisAnswer("选项丙符合要求，故选C。", "single")).toEqual(["C"]);
    expect(extractAnalysisAnswer("本题应选D。", "single")).toEqual(["D"]);
    expect(extractAnalysisAnswer("综合判断，选择A、B。", "multiple")).toEqual(["A", "B"]);
  });

  it("识别“A、B、C 均正确/属于”等列举结论", () => {
    expect(extractAnalysisAnswer("故A、B、C属于Ⅰ类违章。", "multiple")).toEqual(["A", "B", "C"]);
    expect(extractAnalysisAnswer("A、B、C均符合要求。", "multiple")).toEqual(["A", "B", "C"]);
  });

  it("不把分类列举当作答案", () => {
    expect(extractAnalysisAnswer("A、B、C类属于Ⅰ类违章。", "multiple")).toBeNull();
    expect(extractAnalysisAnswer("A、B、C级事故应逐级上报。", "multiple")).toBeNull();
  });

  it("不把否定语境当作答案", () => {
    expect(extractAnalysisAnswer("资料未提及选项丁，故不选D。", "multiple")).toBeNull();
    expect(extractAnalysisAnswer("该做法不宜选C。", "single")).toBeNull();
    expect(extractAnalysisAnswer("故排除C、D。", "multiple")).toBeNull();
  });

  it("单选题识别单个“A项正确”，多选题忽略部分正确项", () => {
    expect(extractAnalysisAnswer("A项正确，其余选项均不符合。", "single")).toEqual(["A"]);
    expect(extractAnalysisAnswer("A正确，B也正确。", "multiple")).toBeNull();
  });

  it("多组结论互相矛盾时返回 null", () => {
    expect(extractAnalysisAnswer("正确答案为A。正确答案为B。", "single")).toBeNull();
    expect(extractAnalysisAnswer("故选A。故选C。", "multiple")).toBeNull();
  });
});
