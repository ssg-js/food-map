"use client";
import { useMemo } from "react";
import {
  groupPins,
  pinLabel,
  visibleLabels,
  type PinGroup,
  type PinPoint,
  type PinView,
} from "@/shared/lib/map";

/** 확대 수준이 거의 같으면(소수점 오차) 다시 묶지 않도록 반올림하는 단위 */
const ZOOM_STEP = 0.05;

export interface PinItem {
  group: PinGroup;
  pin: PinView;
  active: boolean;
}

/** 지금 확대 수준에서 겹치는 핀을 묶고 모양을 정한다. 지도를 옮기기만 하면 다시 계산하지 않는다. */
export function usePinGroups(
  points: readonly PinPoint[] | undefined,
  world: number | null,
  ratings: Readonly<Record<string, number | null>> | undefined,
  activeId: string | null | undefined,
): PinItem[] {
  const scale = world && Math.round(Math.log2(world) / ZOOM_STEP) * ZOOM_STEP;
  const groups = useMemo(
    () => (points && scale ? groupPins(points, 2 ** scale) : []),
    [points, scale],
  );
  const labels = useMemo(
    () =>
      scale
        ? visibleLabels(groups, 2 ** scale, (g) =>
            pinLabel({
              name: g.members[0].title,
              rating: ratings?.[g.id],
            }),
          )
        : new Set<string>(),
    [groups, scale, ratings],
  );
  return useMemo(
    () =>
      groups.map((group) => {
        // 목록에서 고른 가게가 묶음 안에 있으면 그 가게를 앞에 내세운다.
        const chosen = group.members.find((m) => m.id === activeId);
        const lead = chosen ?? group.members[0];
        return {
          group,
          active: !!chosen,
          pin: {
            name: lead.title,
            category: lead.category,
            rating: ratings?.[lead.id],
            more: group.members.length - 1,
            labelVisible: labels.has(group.id),
          },
        };
      }),
    [groups, labels, ratings, activeId],
  );
}
