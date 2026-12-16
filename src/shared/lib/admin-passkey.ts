import { timingSafeEqual } from "node:crypto";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransportFuture,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import {
  recoveryHash,
  securityFailure,
  throttleSecurity,
} from "./account-security";
import { trustedOrigins } from "./auth";
import { CatalogError } from "./personal-catalog";
import { prisma } from "./prisma";
import { privateJson } from "./private-response";
import {
  AdminPasskeyError,
  challengeValid,
  passkeyName,
  registrationRule,
  relyingParty,
  type ChallengeType,
} from "./admin-passkey-policy";

/**
 * 운영자 2단계 확인(패스키) 서버 로직. 확인 결과와 진행 중인 챌린지는 현재 로그인 세션 행에 저장해
 * 확인이 그 로그인에만 유효하게 한다. 패스키로 새로 로그인하는 경로는 두지 않는다(비밀번호를 대신하지 않는다).
 * docs/features/admin-passkey.md
 */

const RP_NAME = "맛집지도 어드민";

export interface OperatorSession {
  userId: string;
  username: string;
  sessionId: string;
  verified: boolean;
}

const transportsOf = (value: string | null) =>
  value
    ? (value.split(",").filter(Boolean) as AuthenticatorTransportFuture[])
    : undefined;

async function saveChallenge(
  sessionId: string,
  type: ChallengeType,
  challenge: string,
) {
  await prisma.session.update({
    where: { id: sessionId },
    data: {
      webauthnChallenge: challenge,
      webauthnChallengeType: type,
      webauthnChallengeAt: new Date(),
    },
  });
}

/** 세션에 저장한 챌린지를 한 번만 꺼내 쓴다. 다른 요청이 먼저 썼거나 만료됐으면 거절한다. */
async function takeChallenge(sessionId: string, type: ChallengeType) {
  const row = await prisma.session.findUnique({
    where: { id: sessionId },
    select: {
      webauthnChallenge: true,
      webauthnChallengeType: true,
      webauthnChallengeAt: true,
    },
  });
  const challenge = row?.webauthnChallenge;
  const consumed = challenge
    ? await prisma.session.updateMany({
        where: { id: sessionId, webauthnChallenge: challenge },
        data: {
          webauthnChallenge: null,
          webauthnChallengeType: null,
          webauthnChallengeAt: null,
        },
      })
    : { count: 0 };
  if (
    !challenge ||
    !consumed.count ||
    row?.webauthnChallengeType !== type ||
    !challengeValid(row?.webauthnChallengeAt, Date.now())
  )
    throw new AdminPasskeyError(
      "확인 요청이 만료됐어요. 다시 시도해주세요.",
      400,
      "CHALLENGE_EXPIRED",
    );
  return challenge;
}

async function recoveryKeyMatches(userId: string, key: string | undefined) {
  if (!key) return false;
  await throttleSecurity(`admin-passkey:${userId}`);
  const row = await prisma.recoveryKey.findUnique({
    where: { userId },
    select: { keyHash: true },
  });
  if (!row) return false;
  const expected = Buffer.from(row.keyHash, "hex"),
    actual = Buffer.from(recoveryHash(key), "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function passkeysOf(userId: string) {
  return prisma.adminPasskey.findMany({
    where: { userId },
    select: { id: true, transports: true },
  });
}

/** 등록 1단계: 등록 조건을 확인하고 브라우저에 넘길 등록 옵션을 만든다. */
export async function startRegistration(
  operator: OperatorSession,
  request: Request,
  recoveryKey?: string,
) {
  const { rpID } = relyingParty(request.headers.get("origin"), trustedOrigins);
  const existing = await passkeysOf(operator.userId);
  const rule = registrationRule({
    passkeyCount: existing.length,
    verified: operator.verified,
    recoveryKeyMatched:
      existing.length === 0 &&
      (await recoveryKeyMatches(operator.userId, recoveryKey)),
  });
  if (!rule.allowed)
    throw rule.reason === "RECOVERY_KEY_REQUIRED"
      ? new AdminPasskeyError(
          "첫 기기를 등록하려면 복구 키가 필요해요. 복구 키를 확인해주세요.",
          403,
          rule.reason,
        )
      : new AdminPasskeyError(
          "등록된 기기로 먼저 확인해주세요.",
          403,
          rule.reason,
        );
  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID,
    userName: operator.username,
    userID: new TextEncoder().encode(operator.userId),
    attestationType: "none",
    excludeCredentials: existing.map((p) => ({
      id: p.id,
      transports: transportsOf(p.transports),
    })),
    authenticatorSelection: {
      residentKey: "preferred",
      userVerification: "required",
    },
  });
  await saveChallenge(operator.sessionId, "registration", options.challenge);
  return options;
}

/** 등록 2단계: 브라우저 응답을 검증해 저장한다. 등록하면서 기기 확인(지문·Face ID)을 거쳤으므로 이 세션도 확인된 것으로 본다. */
export async function finishRegistration(
  operator: OperatorSession,
  request: Request,
  response: RegistrationResponseJSON,
  name: string | undefined,
) {
  const { rpID, origin } = relyingParty(
    request.headers.get("origin"),
    trustedOrigins,
  );
  const label = passkeyName(name);
  const expectedChallenge = await takeChallenge(
    operator.sessionId,
    "registration",
  );
  const verification = await verifyRegistrationResponse({
    response,
    expectedChallenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: true,
  }).catch(() => ({ verified: false as const }));
  if (!verification.verified)
    throw new AdminPasskeyError("기기를 등록하지 못했어요.", 400);
  const { credential, credentialDeviceType, credentialBackedUp } =
    verification.registrationInfo;
  const now = new Date();
  await prisma.$transaction([
    prisma.adminPasskey.create({
      data: {
        id: credential.id,
        userId: operator.userId,
        name: label,
        publicKey: Buffer.from(credential.publicKey),
        counter: credential.counter,
        transports: credential.transports?.join(",") ?? null,
        deviceType: credentialDeviceType,
        backedUp: credentialBackedUp,
        lastUsedAt: now,
      },
    }),
    prisma.session.update({
      where: { id: operator.sessionId },
      data: { adminVerifiedAt: now },
    }),
  ]);
}

/** 확인 1단계: 이 운영자의 패스키로만 답할 수 있는 확인 옵션을 만든다. */
export async function startVerification(
  operator: OperatorSession,
  request: Request,
) {
  const { rpID } = relyingParty(request.headers.get("origin"), trustedOrigins);
  const existing = await passkeysOf(operator.userId);
  if (!existing.length)
    throw new AdminPasskeyError(
      "등록된 기기가 없어요. 먼저 기기를 등록해주세요.",
      400,
      "NO_PASSKEY",
    );
  const options = await generateAuthenticationOptions({
    rpID,
    allowCredentials: existing.map((p) => ({
      id: p.id,
      transports: transportsOf(p.transports),
    })),
    userVerification: "required",
  });
  await saveChallenge(operator.sessionId, "authentication", options.challenge);
  return options;
}

/** 확인 2단계: 응답을 검증하고 현재 세션에 확인 시각을 남긴다. */
export async function finishVerification(
  operator: OperatorSession,
  request: Request,
  response: AuthenticationResponseJSON,
) {
  const { rpID, origin } = relyingParty(
    request.headers.get("origin"),
    trustedOrigins,
  );
  const expectedChallenge = await takeChallenge(
    operator.sessionId,
    "authentication",
  );
  // 다른 계정의 패스키로는 확인할 수 없다.
  const passkey = await prisma.adminPasskey.findFirst({
    where: { id: response.id, userId: operator.userId },
  });
  if (!passkey) throw new AdminPasskeyError("등록된 기기가 아니에요.", 400);
  const verification = await verifyAuthenticationResponse({
    response,
    expectedChallenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    credential: {
      id: passkey.id,
      publicKey: new Uint8Array(passkey.publicKey),
      counter: passkey.counter,
      transports: transportsOf(passkey.transports),
    },
    requireUserVerification: true,
  }).catch(() => null);
  if (!verification?.verified)
    throw new AdminPasskeyError("기기 확인에 실패했어요.", 400);
  const now = new Date();
  await prisma.$transaction([
    prisma.adminPasskey.update({
      where: { id: passkey.id },
      data: {
        counter: verification.authenticationInfo.newCounter,
        lastUsedAt: now,
      },
    }),
    prisma.session.update({
      where: { id: operator.sessionId },
      data: { adminVerifiedAt: now },
    }),
  ]);
}

export async function listPasskeys(userId: string) {
  return prisma.adminPasskey.findMany({
    where: { userId },
    select: {
      id: true,
      name: true,
      deviceType: true,
      backedUp: true,
      createdAt: true,
      lastUsedAt: true,
    },
    orderBy: { createdAt: "asc" },
  });
}

/** 삭제는 방금 패스키로 확인한 세션에서만 한다. */
export async function deletePasskey(operator: OperatorSession, id: string) {
  if (!operator.verified)
    throw new AdminPasskeyError(
      "등록된 기기로 먼저 확인해주세요.",
      403,
      "VERIFY_REQUIRED",
    );
  const removed = await prisma.adminPasskey.deleteMany({
    where: { id, userId: operator.userId },
  });
  if (!removed.count)
    throw new AdminPasskeyError("기기를 찾을 수 없어요.", 404);
}

/** 어드민 패스키 API의 오류 응답 */
export function passkeyFailure(error: unknown): Response {
  if (error instanceof AdminPasskeyError)
    return privateJson(
      { message: error.message, code: error.code },
      { status: error.status },
    );
  if (error instanceof CatalogError) return securityFailure(error);
  console.error(
    JSON.stringify({
      event: "admin_passkey_failed",
      message: error instanceof Error ? error.message : "unknown",
    }),
  );
  return privateJson(
    { message: "기기 확인을 처리하지 못했어요. 잠시 후 다시 시도해주세요." },
    { status: 500 },
  );
}
