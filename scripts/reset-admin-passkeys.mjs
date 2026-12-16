/**
 * 운영자가 어드민 기기(패스키)를 모두 잃어버렸을 때 쓰는 최후 수단. 웹에는 이 경로를 두지 않는다.
 * 해당 운영자의 패스키와 모든 세션의 어드민 확인을 지운다. 이후 복구 키로 첫 기기를 다시 등록한다.
 *
 *   npm run admin:reset-passkeys -- <아이디>
 *   npm run admin:reset-passkeys -- <아이디> --allow-remote   # 운영 DB(승인된 절차에서만)
 *
 * docs/features/admin-passkey.md
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const args = process.argv.slice(2);
const allowRemote = args.includes("--allow-remote");
const username = args.find((a) => !a.startsWith("--"));
if (!username) {
  console.error(
    "운영자 아이디를 지정해주세요. 예: npm run admin:reset-passkeys -- myid",
  );
  process.exit(1);
}

let url = new URL(process.env.DATABASE_URL ?? "");
if (url.protocol === "prisma+postgres:")
  url = new URL(
    JSON.parse(
      Buffer.from(
        url.searchParams.get("api_key") ?? "",
        "base64url",
      ).toString(),
    ).databaseUrl,
  );
if (!["localhost", "127.0.0.1"].includes(url.hostname) && !allowRemote) {
  console.error(
    "로컬 DB가 아니에요. 운영 DB라면 --allow-remote를 붙여 다시 실행하세요.",
  );
  process.exit(1);
}

const db = new PrismaClient({ datasourceUrl: url.toString() });
try {
  const user = await db.user.findFirst({
    where: { username, role: "OPERATOR" },
    select: { id: true },
  });
  if (!user) throw new Error("해당 아이디의 운영자가 없어요.");
  const [removed] = await db.$transaction([
    db.adminPasskey.deleteMany({ where: { userId: user.id } }),
    db.session.updateMany({
      where: { userId: user.id },
      data: {
        adminVerifiedAt: null,
        webauthnChallenge: null,
        webauthnChallengeType: null,
        webauthnChallengeAt: null,
      },
    }),
  ]);
  console.log(
    `어드민 기기 ${removed.count}개를 지웠어요. 어드민에서 복구 키로 첫 기기를 다시 등록하세요.`,
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
