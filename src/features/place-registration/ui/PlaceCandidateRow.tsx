import type { ReactNode } from "react";
import type { Place } from "@food-map/registration";
import { Icon } from "@/shared/ui/icon";
export function PlaceCandidateRow({
  place,
  selected,
  disabled,
  onSelect,
  extra,
}: {
  place: Place;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
  /** 가게 정보 아래에 붙일 내용(별점·키워드 등) */
  extra?: ReactNode;
}) {
  return (
    <>
      <button
        type="button"
        className={`candidate-row${selected ? " is-selected" : ""}`}
        aria-pressed={selected}
        disabled={disabled}
        onClick={onSelect}
      >
        <span className="candidate-copy">
          <span className="candidate-name">{place.name}</span>
          <span className="candidate-address">{place.address}</span>
          {place.category && (
            <span className="candidate-category">{place.category}</span>
          )}
          {extra}
        </span>
        <span className="candidate-check">
          {selected && <Icon name="check" width={16} height={16} />}
        </span>
      </button>
    </>
  );
}
