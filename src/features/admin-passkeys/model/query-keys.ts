/** 어드민 기기(패스키) 서버 상태의 query key */
export const adminPasskeyKeys = {
  all: ["admin-passkeys"] as const,
  list: () => [...adminPasskeyKeys.all, "list"] as const,
};
