/** 핀 하나의 모양: 음식 아이콘, 겹친 수(+N), 이름과 별점. docs/features/map-pins.md */
export interface PinView {
  category?: string;
  name: string;
  rating?: number | null;
  /** 이 핀에 겹쳐 있는 다른 가게 수 */
  more: number;
  labelVisible: boolean;
}

const DEFAULT_ICON = "🍽️";
/** 공공데이터 업종 이름에 들어 있는 말 → 아이콘. 앞에서부터 처음 맞는 것을 쓴다. */
const ICONS: readonly (readonly [RegExp, string])[] = [
  [/카페|커피/, "☕"],
  [/빵|도넛|토스트|샌드위치/, "🥐"],
  [/아이스크림|빙수/, "🍧"],
  [/떡\/한과/, "🍡"],
  [/버거/, "🍔"],
  [/피자/, "🍕"],
  [/치킨|닭/, "🍗"],
  [/카레|돈가스|덮밥/, "🍛"],
  [/회|초밥|복 요리/, "🍣"],
  [/해산물/, "🦐"],
  [/파스타|스테이크|경양식|서양식|패밀리/, "🍝"],
  [/국수|냉면|면 요리|베트남|동남아/, "🍜"],
  [/중국|중식|마라/, "🥟"],
  [/김밥|분식/, "🍙"],
  [/족발|곱창|돼지|소고기|고기/, "🥩"],
  [/주점|맥주|호프/, "🍺"],
  [/국\/탕|찌개/, "🍲"],
  [/백반|한정식|한식/, "🍚"],
];
export function foodIcon(category?: string): string {
  if (!category) return DEFAULT_ICON;
  return ICONS.find(([pattern]) => pattern.test(category))?.[1] ?? DEFAULT_ICON;
}

/** 핀 아래 이름표의 글자. 겹친 수는 핀 위의 +N이 알려주므로 넣지 않는다. */
export const pinLabel = (pin: Pick<PinView, "name" | "rating">) =>
  `${pin.name}${pin.rating ? ` ★${pin.rating.toFixed(1)}` : ""}`;

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
/** 가게 이름은 외부 데이터라 HTML로 해석되지 않게 바꾼다. */
export const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ESCAPES[c]);

/** 핀 안쪽 HTML. 네이버 지도 마커는 문자열만 받으므로 모의 지도도 같은 문자열을 쓴다. */
export function pinHtml(pin: PinView): string {
  const rating = pin.rating
    ? ` <b class="map-pin-rating">★${pin.rating.toFixed(1)}</b>`
    : "";
  return [
    `<span class="map-pin-icon" aria-hidden="true">${foodIcon(pin.category)}</span>`,
    pin.more
      ? `<span class="map-pin-more" aria-hidden="true">+${pin.more}</span>`
      : "",
    `<span class="map-pin-label" data-visible="${pin.labelVisible}"><span class="map-pin-name">${escapeHtml(pin.name)}</span>${rating}</span>`,
  ].join("");
}
