import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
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
};

export default nextConfig;
