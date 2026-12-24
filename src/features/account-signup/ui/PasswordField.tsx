"use client";
import type { FieldHint } from "@food-map/registration";
import { Icon } from "@/shared/ui/icon";
import { useId, useState } from "react";

/**
 * 보기 버튼과 바로 보이는 안내가 붙은 비밀번호 칸.
 * 버튼을 눌러도 입력 칸의 포커스(모바일 키보드)가 유지된다.
 */
export function PasswordField({
  name,
  label,
  value,
  onChange,
  onFocus,
  hint,
  minLength,
  maxLength,
}: {
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onFocus?: () => void;
  hint: FieldHint | null;
  minLength: number;
  maxLength: number;
}) {
  const [visible, setVisible] = useState(false);
  const id = useId(),
    hintId = `${id}-hint`;
  return (
    <div className="account-field">
      <label htmlFor={id}>{label}</label>
      <div className="password-field">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          required
          minLength={minLength}
          maxLength={maxLength}
          autoComplete="new-password"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={onFocus}
          aria-describedby={hint ? hintId : undefined}
          aria-invalid={hint?.tone === "error" || undefined}
        />
        <button
          type="button"
          className="password-toggle"
          aria-label={visible ? `${label} 숨기기` : `${label} 보기`}
          aria-pressed={visible}
          aria-controls={id}
          // 누르는 순간 포커스가 버튼으로 옮겨 가 키보드가 닫히지 않게 한다.
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => setVisible((v) => !v)}
        >
          <Icon name={visible ? "eyeOff" : "eye"} width={20} height={20} />
        </button>
      </div>
      {/* 안내 칸은 늘 두고 내용만 바꾼다. 화면 읽기 프로그램이 바뀐 안내를 읽어 준다. */}
      <p
        id={hintId}
        className={`field-hint${hint ? ` is-${hint.tone}` : ""}`}
        aria-live="polite"
      >
        {hint?.tone === "ok" && <Icon name="check" width={14} height={14} />}
        {hint?.text}
      </p>
    </div>
  );
}
