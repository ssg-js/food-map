"use client";
import { useEffect, useRef } from "react";
import { Icon } from "@/shared/ui/icon";
import { SEARCH_PLACEHOLDER } from "./MapSearchBar";

/**
 * 검색 페이지. 지도 위 검색창을 누르면 그 자리에 입력칸이 고정된 채로 화면을 덮고,
 * 아래에 최근 검색어를 보여준다. 검색하거나 뒤로 가면 지도로 돌아간다.
 */
export function SearchPage({
  value,
  onChange,
  onSubmit,
  onClose,
  canSubmit,
  searching,
  recent,
  onRemoveRecent,
  onClearRecent,
}: {
  value: string;
  onChange: (value: string) => void;
  /** 검색어를 제출한다. query가 있으면 그 글자로(최근 검색어) 찾는다. */
  onSubmit: (query?: string) => void;
  onClose: () => void;
  canSubmit: boolean;
  searching: boolean;
  recent: readonly string[];
  onRemoveRecent: (query: string) => void;
  onClearRecent: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <>
      {/* 데스크톱에서 지도 쪽을 누르면 닫는다. 모바일은 검색 페이지가 화면을 덮어 보이지 않는다. */}
      <div
        className="search-page-backdrop"
        aria-hidden="true"
        onClick={onClose}
      />
      <div
        className="search-page"
        role="dialog"
        aria-modal="true"
        aria-label="검색 페이지"
      >
        <form
          className="search-page-bar"
          role="search"
          aria-label="맛집 장소 검색"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          <button
            type="button"
            className="search-page-back"
            onClick={onClose}
            aria-label="검색 닫기"
          >
            <Icon name="back" width={22} height={22} />
          </button>
          <label htmlFor="place-search" className="visually-hidden">
            장소 검색
          </label>
          <input
            id="place-search"
            ref={inputRef}
            type="search"
            enterKeyHint="search"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder={SEARCH_PLACEHOLDER}
            autoComplete="off"
            aria-describedby="search-help"
            maxLength={200}
          />
          <button
            type="submit"
            className="search-page-submit"
            disabled={!canSubmit}
          >
            {searching ? (
              <span className="spinner" aria-label="검색 중" />
            ) : (
              "검색"
            )}
          </button>
        </form>
        <div className="search-page-body">
          <p className="field-help" id="search-help">
            동네·역 이름을 함께 쓰면 그곳에서, 없으면 지금 지도에서 찾아요(예:
            성수동 짬뽕, 강남역 돈카츠).
          </p>
          <section
            aria-labelledby="recent-search-title"
            className="recent-searches"
          >
            <div className="recent-searches-heading">
              <h2 id="recent-search-title">최근 검색</h2>
              {recent.length > 0 && (
                <button
                  type="button"
                  className="text-button"
                  onClick={onClearRecent}
                >
                  전체 삭제
                </button>
              )}
            </div>
            {recent.length === 0 ? (
              <p className="small-muted">최근 검색어가 없어요.</p>
            ) : (
              <ul className="recent-search-list">
                {recent.map((q) => (
                  <li key={q}>
                    <button
                      type="button"
                      className="recent-search-item"
                      onClick={() => onSubmit(q)}
                    >
                      <Icon name="clock" width={18} height={18} />
                      <span>{q}</span>
                    </button>
                    <button
                      type="button"
                      className="recent-search-remove"
                      onClick={() => onRemoveRecent(q)}
                      aria-label={`최근 검색어 ${q} 삭제`}
                    >
                      <Icon name="close" width={16} height={16} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
