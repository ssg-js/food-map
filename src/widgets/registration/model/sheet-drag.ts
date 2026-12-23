/**
 * 모바일 결과 시트를 손가락으로 끌 때의 계산. 화면 요소와 상관없는 순수 함수만 둔다.
 * docs/features/map-sheet-drag.md
 */

/** 이 거리(px)보다 덜 움직이면 끌기가 아니라 손가락 떨림으로 본다. */
export const SHEET_DRAG_START_DISTANCE = 6;
/** 이동 거리의 이 비율을 넘기면 손을 뗀 방향으로 접거나 펼친다. */
export const SHEET_SETTLE_RATIO = 0.25;
/** 이 속도(px/ms)보다 빠르게 튕기면 거리가 짧아도 그 방향으로 접거나 펼친다. */
export const SHEET_FLICK_VELOCITY = 0.5;
/** 끝을 넘어 끌 때 따라오는 비율(고무줄처럼 조금만). */
const OVERSCROLL_RESISTANCE = 0.2;

/**
 * 손가락을 따라 움직인 시트 위치(펼친 위치 0 기준 아래로 px)를 구한다.
 * 0(다 펼침)~travel(다 접힘) 밖으로는 조금만 따라온다.
 */
export function sheetDragOffset(
  collapsed: boolean,
  deltaY: number,
  travel: number,
): number {
  const raw = (collapsed ? travel : 0) + deltaY;
  if (raw < 0) return raw * OVERSCROLL_RESISTANCE;
  if (raw > travel) return travel + (raw - travel) * OVERSCROLL_RESISTANCE;
  return raw;
}

/**
 * 손을 뗐을 때 접힐지 정한다.
 * deltaY: 끈 거리(아래 +), velocityY: 마지막 속도(px/ms, 아래 +), travel: 펼침~접힘 거리.
 */
export function settleSheetCollapsed({
  collapsed,
  deltaY,
  velocityY,
  travel,
}: {
  collapsed: boolean;
  deltaY: number;
  velocityY: number;
  travel: number;
}): boolean {
  if (velocityY >= SHEET_FLICK_VELOCITY) return true;
  if (velocityY <= -SHEET_FLICK_VELOCITY) return false;
  const threshold = travel * SHEET_SETTLE_RATIO;
  if (!collapsed && deltaY > threshold) return true;
  if (collapsed && deltaY < -threshold) return false;
  return collapsed;
}
