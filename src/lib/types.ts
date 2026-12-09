import type { QuestionType } from "./constants";

export interface Option {
  key: string;
  text: string;
}

export interface AnalysisSource {
  documentId: string;
  title: string;
  position: number;
}

export interface PracticeConfig {
  mode: "recite" | "practice" | "mock";
  bankIds: string[];
  shuffleQuestions: boolean;
  limit: number;
  shuffleOptions: boolean;
  sections?: ExamSection[];
  duration?: number;
  allowEarlySubmit?: boolean;
  antiCheat?: boolean;
  optionOrders?: Record<string, string[]>;
  /** 答完本题后立即判题并展示答案与解析 */
  instantFeedback?: boolean;
  /** 组卷来源：错题专项练习 / 每日一练 */
  source?: "wrong" | "daily";
  dailyDate?: string;
}

export interface ExamSection {
  type: QuestionType;
  count: number;
  score: number;
}

export interface ExamConfig {
  sections: ExamSection[];
  duration: number;
  allowEarlySubmit: boolean;
  shuffleOptions: boolean;
  antiCheat?: boolean;
  shuffleQuestions?: boolean;
}

export interface QaScoreConfig {
  excellentThreshold: number;
  goodThreshold: number;
  fairThreshold: number;
  passThreshold: number;
  excellentScore: number;
  goodScore: number;
  fairScore: number;
  passScore: number;
  failScore: number;
}

export interface QuestionDTO {
  id: string;
  bankId: string;
  bankName?: string;
  type: QuestionType;
  content: string;
  options: Option[];
  analysis?: string;
  analysisSources?: AnalysisSource[];
  answer?: unknown;
  difficulty: number;
  tags: string[];
  favorite?: boolean;
  wrongCount?: number;
  optionOrder?: string[];
  score?: number;
}

export interface ImportDraft {
  row?: number;
  type: QuestionType;
  content: string;
  options: Option[];
  answer: unknown;
  analysis: string;
  difficulty: number;
  tags: string[];
  error?: string;
}

export interface ImportPreviewItem {
  draft: ImportDraft;
  fingerprint: string;
  status: "new" | "duplicate" | "conflict";
  existingId?: string;
  existingAnswer?: string;
}

export interface GradeDetail {
  questionId: string;
  type: QuestionType;
  correct: boolean;
  ratio: number;
  score: number;
  maxScore: number;
  userAnswer: unknown;
  correctAnswer: unknown;
  analysis: string;
  similarity?: number;
  level?: "excellent" | "good" | "fair" | "pass" | "fail";
}

export interface AttemptResult {
  totalScore: number;
  maxScore: number;
  correctCount: number;
  answeredCount: number;
  questionCount: number;
  details: GradeDetail[];
}

export interface ParsedQuestion {
  id: string;
  type: string;
  content: string;
  options: string;
  answer: string;
  analysis: string;
  score: number;
}
