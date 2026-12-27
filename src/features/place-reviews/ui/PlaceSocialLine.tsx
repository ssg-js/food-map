import type { PlaceSocial } from "@food-map/registration";

const LINE_KEYWORDS = 3;

/** 목록 한 줄에 붙는 요약: 별점, 저장한 사람 수, 많이 붙은 키워드. 아무 기록이 없으면 보이지 않는다. */
export function PlaceSocialLine({ social }: { social?: PlaceSocial }) {
  if (!social || (!social.reviewCount && !social.savedCount)) return null;
  return (
    <span className="social-line">
      {social.rating !== null && (
        <span
          aria-label={`별점 ${social.rating}점, 리뷰 ${social.reviewCount}개`}
        >
          <span className="social-star" aria-hidden="true">
            ★
          </span>{" "}
          {social.rating.toFixed(1)} ({social.reviewCount})
        </span>
      )}
      {social.savedCount > 0 && <span>저장 {social.savedCount}명</span>}
      {social.keywords.slice(0, LINE_KEYWORDS).map((k) => (
        <span key={`${k.kind}-${k.name}`} className="social-keyword">
          #{k.name}
        </span>
      ))}
    </span>
  );
}
