"use client";

/** 팔로우한 사람들의 맛집을 지도에 켜고 끄는 칩 */
export function FollowingChip({
  active,
  disabled,
  onToggle,
}: {
  active: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className={`map-chip${active ? " is-selected" : ""}`}
      aria-pressed={active}
      disabled={disabled}
      onClick={onToggle}
    >
      팔로잉
    </button>
  );
}
