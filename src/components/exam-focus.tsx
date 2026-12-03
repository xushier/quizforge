"use client";

import { createContext, useContext, useEffect } from "react";

/** 考试进行中通知外层布局切换为专注模式（隐藏导航并阻止跳转）。 */
export const ExamFocusContext = createContext<(focus: boolean) => void>(() => {});

export function useExamFocusMode() {
  const setFocus = useContext(ExamFocusContext);

  useEffect(() => {
    setFocus(true);
    return () => setFocus(false);
  }, [setFocus]);
}
