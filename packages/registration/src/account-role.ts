/**
 * 계정 권한. DB `User.role`(Prisma enum `Role`)과 같은 값을 쓴다.
 * - PENDING: 가입 처리 중(계정 생성 직후 잠깐). 로그인할 수 없다.
 * - USER: 일반 사용자.
 * - OPERATOR: 관리자. 서비스는 테스트 계정으로 쓰고, 어드민은 패스키로 한 번 더 확인한 뒤 연다.
 * - QUARANTINED: 격리(이전 공용 데이터 보관용). 로그인할 수 없다.
 * 문서: docs/features/admin-entry.md
 */
export const ACCOUNT_ROLES = ["PENDING", "USER", "OPERATOR", "QUARANTINED"] as const;
export type AccountRole = (typeof ACCOUNT_ROLES)[number];

/** 서비스에 로그인할 수 있는 권한. */
export const ACTIVE_ACCOUNT_ROLES = ["USER", "OPERATOR"] as const satisfies readonly AccountRole[];

/** 어드민 진입 경로. 서버가 운영자인지와 패스키 확인을 다시 검사한다. */
export const ADMIN_ENTRY_PATH = "/admin";

/** 관리자 계정이 서비스를 쓸 때 보여주는 표시. 실제 사용자 데이터와 구분된 테스트 계정임을 알린다. */
export const OPERATOR_ACCOUNT_BADGE = "관리자 · 테스트 계정";

export function isOperatorRole(role: string | null | undefined): boolean {
  return role === "OPERATOR";
}

export function isActiveAccountRole(role: string | null | undefined): boolean {
  return (ACTIVE_ACCOUNT_ROLES as readonly string[]).includes(role ?? "");
}
