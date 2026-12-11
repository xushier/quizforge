import { beforeEach, describe, expect, it, vi } from "vitest";

const { findMany } = vi.hoisted(() => ({ findMany: vi.fn() }));

vi.mock("../db", () => ({ prisma: { question: { findMany } } }));

import { inspectBankQuality } from "../question-quality";

const OPTIONS = JSON.stringify([
  { key: "A", text: "选项甲" },
  { key: "B", text: "选项乙" },
  { key: "C", text: "选项丙" },
  { key: "D", text: "选项丁" },
]);

function makeQuestion(overrides: Record<string, unknown> = {}) {
  return {
    id: "q1",
    bankId: "bank-1",
    type: "single",
    content: "示例题目",
    options: OPTIONS,
    answer: JSON.stringify("B"),
    analysis: "故选B。",
    status: "active",
    fingerprint: "",
    ...overrides,
  };
}

function issueKinds(row: { issues: Array<{ kind: string }> }) {
  return row.issues.map((issue) => issue.kind);
}

describe("inspectBankQuality", () => {
  beforeEach(() => {
    findMany.mockReset();
  });

  it("答案与解析一致时不报“答案与解析不一致”", async () => {
    findMany.mockResolvedValue([
      makeQuestion({ answer: JSON.stringify("C"), analysis: "选项丙符合要求，故选C。" }),
      makeQuestion({
        id: "q2",
        content: "示例题目二",
        type: "multiple",
        answer: JSON.stringify(["A", "B", "C"]),
        analysis: "A、B、C均符合要求，故选A、B、C。",
      }),
    ]);

    const report = await inspectBankQuality("bank-1");

    expect(report.rows).toHaveLength(0);
    expect(report.summary.answer_analysis).toBe(0);
  });

  it("解析结论与答案不一致时给出 warning 标识", async () => {
    findMany.mockResolvedValue([
      makeQuestion({ answer: JSON.stringify("B"), analysis: "选项丙符合要求，故选C。" }),
    ]);

    const report = await inspectBankQuality("bank-1");

    expect(report.rows).toHaveLength(1);
    expect(report.rows[0].issues).toContainEqual({
      level: "warning",
      kind: "answer_analysis",
      message: "解析结论为 C，与答案 B 不一致",
    });
    expect(report.summary.answer_analysis).toBe(1);
    expect(report.issueCount).toBe(1);
  });

  it("多选题答案与解析列举一致时不误报", async () => {
    findMany.mockResolvedValue([
      makeQuestion({
        type: "multiple",
        answer: JSON.stringify(["A", "B", "C"]),
        analysis: "根据第九条，故A、B、C属于Ⅰ类违章。",
      }),
    ]);

    const report = await inspectBankQuality("bank-1");

    expect(report.rows).toHaveLength(0);
    expect(report.summary.answer_analysis).toBe(0);
  });

  it("解析只排除某个选项时不误报", async () => {
    findMany.mockResolvedValue([
      makeQuestion({
        type: "multiple",
        answer: JSON.stringify(["A", "B", "C"]),
        analysis: "资料未提及选项丁，故不选D。",
      }),
    ]);

    const report = await inspectBankQuality("bank-1");

    expect(issueKinds({ issues: report.rows[0]?.issues ?? [] })).not.toContain("answer_analysis");
  });

  it("答案不在选项中时只报选项异常，不重复报解析不一致", async () => {
    findMany.mockResolvedValue([
      makeQuestion({ answer: JSON.stringify("E"), analysis: "故选E。" }),
    ]);

    const report = await inspectBankQuality("bank-1");

    expect(issueKinds(report.rows[0])).toContain("option");
    expect(issueKinds(report.rows[0])).not.toContain("answer_analysis");
    expect(report.summary.answer_analysis).toBe(0);
  });

  it("缺少解析时提示 missing_analysis", async () => {
    findMany.mockResolvedValue([makeQuestion({ analysis: "" })]);

    const report = await inspectBankQuality("bank-1");

    expect(issueKinds(report.rows[0])).toContain("missing_analysis");
    expect(report.summary.missing_analysis).toBe(1);
  });

  it("相同题干但答案不同时提示 conflict", async () => {
    findMany.mockResolvedValue([
      makeQuestion({ id: "q1", content: "相同题干", answer: JSON.stringify("A") }),
      makeQuestion({ id: "q2", content: "相同题干", answer: JSON.stringify("B") }),
    ]);

    const report = await inspectBankQuality("bank-1");

    expect(report.summary.conflict).toBe(2);
    expect(report.rows.every((row) => issueKinds(row).includes("conflict"))).toBe(true);
  });

  it("填空题空格数与答案数不一致时提示选项异常", async () => {
    findMany.mockResolvedValue([
      makeQuestion({
        type: "fill",
        content: "第一空____，第二空____。",
        options: "[]",
        answer: JSON.stringify(["答案一"]),
        analysis: "参考解析。",
      }),
    ]);

    const report = await inspectBankQuality("bank-1");

    expect(report.rows[0].issues).toContainEqual({
      level: "warning",
      kind: "option",
      message: "空格数（2）与答案数（1）不一致",
    });
  });
});
