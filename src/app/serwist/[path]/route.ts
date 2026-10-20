import { createSerwistRoute } from "@serwist/turbopack";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";

const gitRevision = spawnSync("git", ["rev-parse", "HEAD"], { encoding: "utf-8" }).stdout.trim();
const revision = process.env.VERCEL_GIT_COMMIT_SHA || gitRevision || randomUUID();

export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute({
  additionalPrecacheEntries: [{ url: "/~offline", revision }],
  swSrc: "src/app/sw.ts",
  useNativeEsbuild: true,
});
