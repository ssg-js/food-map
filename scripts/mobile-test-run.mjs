import { spawnSync } from "node:child_process";
function run(args) {
  const r = spawnSync(process.execPath, args, { stdio: "inherit" });
  if (r.status !== 0) throw new Error(`Check failed: ${args.join(" ")}`);
}
let prepared = false;
try {
  // 3200 서버는 apps/mobile/dist-web을 그대로 내보내므로, 매번 현재 소스로 다시 만든다.
  // 예전 번들로 테스트하면 최근 화면 변경을 못 따라가 실패하거나 잘못 통과한다.
  run(["scripts/sync-mobile-core.mjs"]);
  run(["scripts/mobile-qa-export.mjs"]);
  run(["scripts/product-test-prepare.mjs"]);
  prepared = true;
  run(["node_modules/next/dist/bin/next", "build"]);
  run([
    "node_modules/@playwright/test/cli.js",
    "test",
    "--config",
    "playwright.mobile.config.ts",
  ]);
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  if (prepared) run(["scripts/product-test-cleanup.mjs"]);
}
