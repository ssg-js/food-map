"use client";
import type {
  Category,
  CategoryKind,
  RegistrationController,
} from "@food-map/registration";
import { Icon } from "@/shared/ui/icon";
import { CategoryGroups } from "./CategoryGroups";

const KIND_LABELS: Record<CategoryKind, string> = {
  PURPOSE: "방문 목적",
  FOOD: "음식 종류",
  DISH: "대표 메뉴",
  UNCLASSIFIED: "분류 전",
};
const KIND_ORDER: readonly CategoryKind[] = [
  "PURPOSE",
  "FOOD",
  "DISH",
  "UNCLASSIFIED",
];

function Feedback({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="feedback feedback-error" role="alert">
      <Icon name="info" />
      <span>{message}</span>
      {onRetry && (
        <button type="button" className="text-button" onClick={onRetry}>
          다시 시도
        </button>
      )}
    </div>
  );
}

/** 저장된 카테고리를 종류별로 묶어 보여준다. */
function SavedCategories({ categories }: { categories: Category[] }) {
  if (!categories.length)
    return <p className="field-help">연결된 카테고리가 없어요.</p>;
  return (
    <dl className="place-detail-categories">
      {KIND_ORDER.map((kind) => {
        const items = categories.filter((c) => c.kind === kind);
        if (!items.length) return null;
        return (
          <div key={kind}>
            <dt>{KIND_LABELS[kind]}</dt>
            <dd>
              {items.map((c) => (
                <span className="catalog-tag" key={c.id}>
                  {c.name}
                </span>
              ))}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/**
 * 선택한 장소의 정보 카드.
 * 기본 정보와 저장 여부를 먼저 보여주고, 저장한 곳은 카테고리를, 저장하지 않은 곳은 바로 저장할 수 있는 버튼을 둔다.
 * 카테고리 고르기는 버튼을 누른 뒤에만 펼친다.
 */
export function PlaceDetailCard({ flow }: { flow: RegistrationController }) {
  const place = flow.selectedPlace;
  if (!place) return null;
  const saved = flow.savedRestaurant;
  const checking = saved === undefined;
  const justSaved = flow.save.isSuccess && !flow.editing;
  return (
    <article className="place-detail" aria-labelledby="place-detail-title">
      <button
        type="button"
        className="text-button place-detail-back"
        onClick={flow.clearSelection}
        disabled={flow.busy}
      >
        ← 목록으로
      </button>
      <header>
        <p className="eyebrow">
          {checking
            ? "선택한 장소"
            : saved
              ? "저장한 맛집"
              : "아직 저장하지 않은 곳"}
        </p>
        <h2 id="place-detail-title">{place.name}</h2>
        <p className="place-detail-address">{place.address}</p>
        <p className="provider-credit">
          장소 정보 제공{" "}
          <span className="google-maps-credit" translate="no">
            Google Maps
          </span>
          {place.attributions?.map((a) =>
            a.providerUri?.startsWith("https://") ? (
              <a
                key={a.providerUri}
                href={a.providerUri}
                target="_blank"
                rel="noreferrer"
              >
                {a.provider ?? a.providerUri}
              </a>
            ) : a.provider ? (
              <span key={a.provider}>{a.provider}</span>
            ) : null,
          )}
        </p>
      </header>

      {justSaved && (
        <div className="save-success" role="status">
          <span className="success-icon">
            <Icon name="check" />
          </span>
          <div>
            <strong>맛집으로 저장했어요</strong>
            <p>
              카테고리 {flow.save.data?.categories.length ?? 0}개를 연결했어요.
            </p>
          </div>
        </div>
      )}

      {flow.existing.isError ? (
        <Feedback
          message={flow.existing.error.message}
          onRetry={flow.retryExisting}
        />
      ) : checking ? (
        <p className="field-help" role="status">
          저장한 곳인지 확인하고 있어요.
        </p>
      ) : !flow.editing ? (
        <section className="place-detail-status" aria-label="저장 상태">
          {saved ? (
            <>
              <SavedCategories categories={saved.categories} />
              <button
                type="button"
                className="button button-secondary place-detail-action"
                onClick={flow.startEditing}
                disabled={flow.busy}
              >
                카테고리 수정
              </button>
            </>
          ) : (
            <>
              <p className="field-help">
                목적·음식 종류·대표 메뉴로 분류해 두면 나중에 지도에서 다시 찾을
                수 있어요.
              </p>
              <button
                type="button"
                className="button button-primary place-detail-action"
                onClick={flow.startEditing}
                disabled={flow.busy}
              >
                카테고리 골라 저장
              </button>
            </>
          )}
        </section>
      ) : (
        <section className="place-detail-editor" aria-label="카테고리 선택">
          <div className="section-heading">
            <h3>카테고리 선택</h3>
            <span className="selection-count">
              {flow.selectedCategoryIds.length}개 선택
            </span>
          </div>
          <p className="field-help">
            목적·음식 종류·대표 메뉴 중 하나 이상 선택해주세요.
          </p>
          {flow.categories.isPending && (
            <div className="loading-state" role="status">
              <span className="spinner" />
              카테고리를 불러오고 있어요
            </div>
          )}
          {flow.categories.isError && (
            <Feedback
              message={flow.categories.error.message}
              onRetry={() => {
                void flow.categories.refetch();
              }}
            />
          )}
          {flow.categories.isSuccess && <CategoryGroups flow={flow} />}
          {flow.newCategoryName.trim() && (
            <p className="field-help">
              입력한 카테고리를 추가하거나 취소한 뒤 저장해주세요.
            </p>
          )}
          {flow.validationMessage && (
            <p className="feedback" role="status">
              {flow.validationMessage}
            </p>
          )}
          {flow.createCategory.isError && (
            <Feedback message={flow.createCategory.error.message} />
          )}
          {flow.save.isError && <Feedback message={flow.save.error.message} />}
          <div className="place-detail-buttons">
            <button
              type="button"
              className="button button-secondary"
              onClick={flow.cancelEditing}
              disabled={flow.busy}
            >
              취소
            </button>
            <button
              type="button"
              className="button button-primary save-button"
              onClick={flow.savePlace}
              disabled={!flow.canSave}
            >
              {flow.save.isPending ? (
                <>
                  <span className="spinner" />
                  저장 중이에요
                </>
              ) : saved ? (
                "변경 저장"
              ) : (
                "맛집으로 저장"
              )}
            </button>
          </div>
        </section>
      )}
    </article>
  );
}
