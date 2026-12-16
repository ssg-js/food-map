/**
 * 운영자 2단계 확인(패스키) 규칙. DB·네트워크 없는 순수 함수만 둔다.
 * docs/features/admin-passkey.md
 */

/** 패스키로 확인한 뒤 어드민을 쓸 수 있는 시간 */
export const ADMIN_VERIFY_TTL_MS = 10 * 60_000;
/** 등록·확인 챌린지가 유효한 시간 */
export const CHALLENGE_TTL_MS = 5 * 60_000;
export const PASSKEY_NAME_MAX = 30;
export const DEFAULT_PASSKEY_NAME = "어드민 기기";

export type ChallengeType = "registration" | "authentication";

export class AdminPasskeyError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message);
    this.name = "AdminPasskeyError";
  }
}

export function isAdminVerified(
  verifiedAt: Date | null | undefined,
  now: number,
): boolean {
  if (!verifiedAt) return false;
  const elapsed = now - verifiedAt.getTime();
  return elapsed >= 0 && elapsed < ADMIN_VERIFY_TTL_MS;
}

export function challengeValid(
  issuedAt: Date | null | undefined,
  now: number,
): boolean {
  if (!issuedAt) return false;
  const elapsed = now - issuedAt.getTime();
  return elapsed >= 0 && elapsed < CHALLENGE_TTL_MS;
}

/**
 * 새 패스키를 등록할 수 있는지.
 * - 첫 패스키: 비밀번호만으로는 안 되고 복구 키가 맞아야 한다(비밀번호를 훔친 사람이 자기 기기를 등록하지 못하게).
 * - 두 번째부터: 이미 등록한 패스키로 방금 확인한 세션이어야 한다.
 */
export function registrationRule(input: {
  passkeyCount: number;
  verified: boolean;
  recoveryKeyMatched: boolean;
}):
  | { allowed: true }
  | { allowed: false; reason: "RECOVERY_KEY_REQUIRED" | "VERIFY_REQUIRED" } {
  if (input.passkeyCount === 0)
    return input.recoveryKeyMatched
      ? { allowed: true }
      : { allowed: false, reason: "RECOVERY_KEY_REQUIRED" };
  return input.verified
    ? { allowed: true }
    : { allowed: false, reason: "VERIFY_REQUIRED" };
}

/** 패스키 이름: 앞뒤 공백을 지우고 비어 있으면 기본 이름 */
export function passkeyName(raw: string | undefined): string {
  const name = (raw ?? "").trim().replace(/\s+/g, " ");
  if (name.length > PASSKEY_NAME_MAX)
    throw new AdminPasskeyError(
      `기기 이름은 ${PASSKEY_NAME_MAX}자 이하로 입력해주세요.`,
      400,
    );
  return name || DEFAULT_PASSKEY_NAME;
}

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

/**
 * 패스키가 묶일 사이트(RP)를 요청의 Origin으로 정한다. Origin은 신뢰하는 출처 목록에 있어야 한다.
 * 브라우저는 IP 주소를 RP ID로 받지 않으므로 localhost나 도메인 주소에서만 쓸 수 있다.
 */
export function relyingParty(
  originHeader: string | null,
  trustedOrigins: readonly string[],
): { rpID: string; origin: string } {
  if (!originHeader || !trustedOrigins.includes(originHeader))
    throw new AdminPasskeyError("허용되지 않은 요청이에요.", 403);
  const { hostname } = new URL(originHeader);
  if (IPV4.test(hostname) || hostname.startsWith("["))
    throw new AdminPasskeyError(
      "패스키는 IP 주소가 아닌 localhost나 도메인 주소에서만 쓸 수 있어요.",
      400,
      "PASSKEY_IP_ORIGIN",
    );
  return { rpID: hostname, origin: originHeader };
}
