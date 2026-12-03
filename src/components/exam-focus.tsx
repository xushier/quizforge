"use client";

import { createContext, useContext, useEffect } from "react";

export interface ExamFocusOptions {
  /** 是否处于考试作答中。 */
  active: boolean;
  /** 是否隐藏侧边栏与顶栏（防作弊模式）。 */
  hideShell: boolean;
}

/**
 * 考试进行中通知外层布局切换为专注模式：
 * - hideShell 为 true 时隐藏导航并阻止跳转（防作弊）；
 * - hideShell 为 false 时保留导航，仅自动折叠侧边栏。
 */
export const ExamFocusContext = createContext<(options: ExamFocusOptions) => void>(() => {});

export function useExamFocusMode(hideShell = true) {
  const setFocus = useContext(ExamFocusContext);

  useEffect(() => {
    setFocus({ active: true, hideShell });
    return () => setFocus({ active: false, hideShell: false });
  }, [setFocus, hideShell]);
}
