"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  deleteAdminPasskey,
  listAdminPasskeys,
  registerAdminPasskey,
} from "../api/admin-passkey-api";
import { adminPasskeyKeys } from "../model/query-keys";

const DEVICE_TYPE_LABEL: Record<string, string> = {
  singleDevice: "이 기기에만 저장",
  multiDevice: "계정으로 동기화",
};

/** 어드민 기기 목록·추가·삭제. 어드민 화면은 확인된 세션에서만 열리므로 추가·삭제 조건을 이미 만족한다. */
export function AdminPasskeyList() {
  const client = useQueryClient();
  const [name, setName] = useState("");
  const list = useQuery({
    queryKey: adminPasskeyKeys.list(),
    queryFn: listAdminPasskeys,
  });
  const refresh = () =>
    client.invalidateQueries({ queryKey: adminPasskeyKeys.all });
  const add = useMutation({
    mutationFn: () => registerAdminPasskey({ name }),
    onSuccess: () => {
      setName("");
      void refresh();
    },
  });
  const remove = useMutation({
    mutationFn: deleteAdminPasskey,
    onSuccess: () => void refresh(),
  });
  const passkeys = list.data?.passkeys ?? [];
  const error = add.error ?? remove.error ?? list.error;

  return (
    <section className="admin-card">
      <h2>어드민 기기</h2>
      <p>
        운영자 계정은 여기 등록된 기기로 확인해야 어드민에 들어올 수 있어요.
        잃어버릴 때를 대비해 기기를 2개 이상 등록해 두세요.
      </p>
      {passkeys.length > 0 && (
        <div className="admin-provider-rows">
          {passkeys.map((p) => (
            <div key={p.id}>
              <span>
                {p.name} · {DEVICE_TYPE_LABEL[p.deviceType] ?? p.deviceType} ·
                마지막 사용{" "}
                {p.lastUsedAt
                  ? new Date(p.lastUsedAt).toLocaleDateString("ko-KR")
                  : "—"}
              </span>
              <button
                className="text-button danger-text"
                disabled={remove.isPending}
                onClick={() => {
                  if (
                    passkeys.length > 1 ||
                    window.confirm(
                      "마지막 기기를 지우면 다음에 복구 키로 다시 등록해야 해요. 지울까요?",
                    )
                  )
                    remove.mutate(p.id);
                }}
              >
                삭제
              </button>
            </div>
          ))}
        </div>
      )}
      <form
        className="input-row"
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate();
        }}
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="새 기기 이름 (예: 내 휴대폰)"
          maxLength={30}
          aria-label="새 기기 이름"
        />
        <button className="button button-secondary" disabled={add.isPending}>
          {add.isPending ? "등록 중…" : "기기 추가"}
        </button>
      </form>
      {error && <p role="alert">{error.message}</p>}
      <p className="field-help">
        휴대폰을 추가하려면 여기서 “기기 추가”를 누른 뒤 브라우저 창에서 다른
        기기(휴대폰) 사용을 고르고 휴대폰으로 QR 코드를 찍으세요. “계정으로
        동기화” 기기는 같은 Apple·Google 계정의 다른 기기에서도 쓸 수 있어요.
      </p>
    </section>
  );
}
