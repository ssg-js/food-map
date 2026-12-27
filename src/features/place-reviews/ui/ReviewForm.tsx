"use client";
import { useState } from "react";
import {
  RATING_MAX,
  REVIEW_TEXT_MAX_LENGTH,
  type Review,
} from "@food-map/registration";

/** 별점(필수)과 한 줄 리뷰(선택) 입력 */
export function ReviewForm({
  initial,
  pending,
  error,
  onSubmit,
  onCancel,
}: {
  initial: Review | null;
  pending: boolean;
  error?: string;
  onSubmit: (input: { rating: number; text: string }) => void;
  onCancel: () => void;
}) {
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [text, setText] = useState(initial?.text ?? "");
  return (
    <form
      className="review-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (rating) onSubmit({ rating, text });
      }}
    >
      <fieldset className="review-stars">
        <legend>별점</legend>
        {Array.from({ length: RATING_MAX }, (_, i) => i + 1).map((value) => (
          <label key={value} className={value <= rating ? "is-on" : undefined}>
            <input
              type="radio"
              name="rating"
              value={value}
              checked={rating === value}
              onChange={() => setRating(value)}
            />
            <span aria-hidden="true">★</span>
            <span className="visually-hidden">{value}점</span>
          </label>
        ))}
      </fieldset>
      <label className="review-text-field">
        리뷰(선택)
        <textarea
          value={text}
          maxLength={REVIEW_TEXT_MAX_LENGTH}
          rows={3}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <p className="field-help">별점과 리뷰는 닉네임과 함께 모두에게 보여요.</p>
      {error && (
        <p className="feedback feedback-error" role="alert">
          {error}
        </p>
      )}
      <div className="place-detail-buttons">
        <button
          type="button"
          className="button button-secondary"
          onClick={onCancel}
          disabled={pending}
        >
          취소
        </button>
        <button
          type="submit"
          className="button button-primary"
          disabled={!rating || pending}
        >
          {pending ? "저장 중이에요" : "리뷰 저장"}
        </button>
      </div>
    </form>
  );
}
