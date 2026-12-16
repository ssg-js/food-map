/** 어드민 기기(패스키) 등록·확인·관리 API. WebAuthn 브라우저 코드는 어드민에서만 쓰므로 필요할 때 불러온다. */

export interface AdminPasskey {
  id: string;
  name: string;
  deviceType: string;
  backedUp: boolean;
  createdAt: string;
  lastUsedAt: string | null;
}

export class AdminPasskeyRequestError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message);
    this.name = "AdminPasskeyRequestError";
  }
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(url, {
    ...init,
    cache: "no-store",
    headers: { "Content-Type": "application/json", ...init.headers },
  });
  const body = (await response.json().catch(() => ({}))) as {
    message?: string;
    code?: string;
  };
  if (!response.ok)
    throw new AdminPasskeyRequestError(
      body.message ?? "요청을 처리하지 못했어요.",
      response.status,
      body.code,
    );
  return body as T;
}

const post = <T>(url: string, body: unknown) =>
  request<T>(url, { method: "POST", body: JSON.stringify(body) });

/** 브라우저의 패스키 창을 사용자가 닫거나 시간이 지난 경우 */
function cancelled(error: unknown): never {
  if (error instanceof Error && error.name === "NotAllowedError")
    throw new AdminPasskeyRequestError(
      "기기 확인이 취소됐거나 시간이 지났어요. 다시 시도해주세요.",
      400,
      "CANCELLED",
    );
  if (error instanceof Error && error.name === "InvalidStateError")
    throw new AdminPasskeyRequestError(
      "이 기기는 이미 등록돼 있어요.",
      400,
      "ALREADY_REGISTERED",
    );
  throw error;
}

export async function registerAdminPasskey(input: {
  recoveryKey?: string;
  name?: string;
}) {
  const { startRegistration } = await import("@simplewebauthn/browser");
  const optionsJSON = await post<
    Parameters<typeof startRegistration>[0]["optionsJSON"]
  >("/api/admin/passkeys/register", {
    step: "options",
    recoveryKey: input.recoveryKey || undefined,
  });
  const response = await startRegistration({ optionsJSON }).catch(cancelled);
  await post("/api/admin/passkeys/register", {
    step: "verify",
    name: input.name,
    response,
  });
}

export async function verifyAdminPasskey() {
  const { startAuthentication } = await import("@simplewebauthn/browser");
  const optionsJSON = await post<
    Parameters<typeof startAuthentication>[0]["optionsJSON"]
  >("/api/admin/verify", { step: "options" });
  const response = await startAuthentication({ optionsJSON }).catch(cancelled);
  await post("/api/admin/verify", { step: "verify", response });
}

export function listAdminPasskeys() {
  return request<{ verified: boolean; passkeys: AdminPasskey[] }>(
    "/api/admin/passkeys",
  );
}

export function deleteAdminPasskey(id: string) {
  return request(`/api/admin/passkeys/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
