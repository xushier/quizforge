import type { NextConfig } from "next";
import pkg from "./package.json";

const nextConfig: NextConfig = {
  output: "standalone",
  env: {
    NEXT_PUBLIC_APP_VERSION: pkg.version,
  },
  serverExternalPackages: ["@prisma/client", "pdf-parse", "exceljs", "mammoth", "web-push"],
  eslint: { ignoreDuringBuilds: true },
  outputFileTracingIncludes: {
    "/**/*": [
      "./node_modules/.prisma/client/**/*",
      "./node_modules/@prisma/client/**/*",
      // exceljs 的深层依赖使用 module-sync 条件导出，standalone 追踪会漏掉 .mjs 文件
      "./node_modules/async-function/**/*",
      "./node_modules/generator-function/**/*",
    ],
  },
  webpack: (config, { nextRuntime }) => {
    // instrumentation 会被同时编译到 Edge 运行时；定时提醒调度器只应在 Node 运行，
    // 这里显式裁掉该模块，避免 web-push 依赖的 Node 内置模块（http 等）导致 Edge 编译失败。
    if (nextRuntime === "edge") {
      config.resolve.alias = {
        ...(config.resolve.alias as Record<string, string | false>),
        "./lib/exam-reminders": false,
      };
    }
    return config;
  },
};

export default nextConfig;
