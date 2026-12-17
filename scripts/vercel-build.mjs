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
// preview에 DB가 연결되지 않았어도 빌드는 되게 한다. prisma generate는 DB에 접속하지 않지만
// prisma.config.ts가 DATABASE_URL을 요구한다. 이 주소로는 어떤 조회도 성공하지 않는다.
const PREVIEW_PLACEHOLDER_DATABASE_URL =
  "postgresql://preview:preview@127.0.0.1:1/no-database";
const env =
  !production && !process.env.DATABASE_URL
    ? { ...process.env, DATABASE_URL: PREVIEW_PLACEHOLDER_DATABASE_URL }
    : process.env;
if (env !== process.env)
  console.log("preview에 DATABASE_URL이 없어 빌드용 자리표시 주소를 씁니다.");
for (const [command, args] of steps) {
  const result = spawnSync(command, args, { stdio: "inherit", env });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
