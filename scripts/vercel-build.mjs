// Vercel 빌드 진입점. docs/deployment/README.md §6, docs/adr/2026-12-18-migrate-on-production-deploy.md
// production: 운영 설정 검사 → Prisma client 생성 → Next 빌드 → 운영 DB 마이그레이션 적용.
//   마이그레이션은 빌드가 성공한 뒤 마지막에 실행한다. 빌드가 실패하면 DB를 건드리지 않고,
//   마이그레이션이 실패하면 빌드 명령이 실패해 새 배포가 운영으로 승격되지 않는다.
//   `prisma migrate deploy`는 적용 기록(_prisma_migrations)에 없는 파일만 실행하므로
//   스키마 변경이 없는 배포에서는 아무것도 바꾸지 않고 끝난다.
// preview: 운영 비밀값이 없으므로 검사 없이 Prisma client 생성과 Next 빌드만 한다. DB는 바꾸지 않는다.
//   preview도 서버 시작 시 운영 검사는 하지 않는다(src/instrumentation.ts는 production만 검사).
import { spawnSync } from "node:child_process";

const production = process.env.VERCEL_ENV === "production";

// 마이그레이션은 연결 풀(pgbouncer)이 아닌 직접 연결로 실행한다. Prisma가 동시 실행을 막는
// advisory lock은 트랜잭션 단위 연결 풀에서 동작하지 않는다. Neon 연결이 넣어주는 이름 순서로 찾는다.
const DIRECT_DATABASE_URL_NAMES = ["DATABASE_URL_UNPOOLED", "POSTGRES_URL_NON_POOLING"];

// preview에 DB가 연결되지 않았어도 빌드는 되게 한다. prisma generate는 DB에 접속하지 않지만
// prisma.config.ts가 DATABASE_URL을 요구한다. 이 주소로는 어떤 조회도 성공하지 않는다.
const PREVIEW_PLACEHOLDER_DATABASE_URL =
  "postgresql://preview:preview@127.0.0.1:1/no-database";

function run(label, args, env = process.env) {
  console.log(`\n▶ ${label}: npm ${args.join(" ")}`);
  const result = spawnSync("npm", args, { stdio: "inherit", env });
  if (result.status !== 0) {
    console.error(`✖ ${label} 실패`);
    process.exit(result.status ?? 1);
  }
}

function migrationEnv() {
  const name = DIRECT_DATABASE_URL_NAMES.find((key) => process.env[key]);
  if (!name) {
    console.error(
      `✖ 마이그레이션용 직접 연결 주소가 없습니다. Production 환경변수에 ${DIRECT_DATABASE_URL_NAMES.join(" 또는 ")}를 연결하세요.`,
    );
    process.exit(1);
  }
  // 주소 값은 출력하지 않는다. 어떤 변수를 썼는지만 남긴다.
  console.log(`마이그레이션 연결: ${name}`);
  return { ...process.env, DATABASE_URL: process.env[name] };
}

if (production) {
  console.log("Vercel production 빌드: 운영 검사 → client 생성 → 빌드 → 마이그레이션");
  // 직접 연결 주소가 없으면 빌드 전에 바로 멈춘다.
  const envForMigration = migrationEnv();
  run("운영 설정 검사·빌드", ["run", "build:production"]);
  run("운영 DB 마이그레이션", ["run", "db:deploy"], envForMigration);
} else {
  console.log("Vercel preview 빌드: client 생성 → 빌드 (DB 변경 없음)");
  const env = process.env.DATABASE_URL
    ? process.env
    : { ...process.env, DATABASE_URL: PREVIEW_PLACEHOLDER_DATABASE_URL };
  if (env !== process.env)
    console.log("preview에 DATABASE_URL이 없어 빌드용 자리표시 주소를 씁니다.");
  run("Prisma client 생성", ["run", "db:generate"], env);
  run("Next 빌드", ["run", "build"], env);
}
