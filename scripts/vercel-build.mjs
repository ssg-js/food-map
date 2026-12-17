// Vercel 빌드 진입점. docs/deployment/README.md §6
// production은 운영 설정 검사(build:production)까지 통과해야 하고,
// preview는 운영 비밀값이 없으므로 검사 없이 Prisma client 생성과 Next 빌드만 한다.
// preview도 서버 시작 시 운영 검사는 하지 않는다(src/instrumentation.ts는 production만 검사).
import { spawnSync } from "node:child_process";

const production = process.env.VERCEL_ENV === "production";
const steps = production
  ? [["npm", ["run", "build:production"]]]
  : [
      ["npm", ["run", "db:generate"]],
      ["npm", ["run", "build"]],
    ];
console.log(
  `Vercel ${production ? "production" : "preview"} 빌드: ${steps.map(([, args]) => args.join(" ")).join(" → ")}`,
);
for (const [command, args] of steps) {
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
