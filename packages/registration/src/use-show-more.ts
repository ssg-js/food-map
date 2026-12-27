"use client";
import { useState } from "react";
import { SEARCH_LIST_STEP } from "./search-results";

/** 긴 목록을 나눠 보여준다. 목록이 바뀌면(새 검색) 처음 수로 돌아간다. */
export function useShowMore<T>(items: readonly T[], step = SEARCH_LIST_STEP) {
  const [state, setState] = useState({ items, count: step });
  if (state.items !== items) setState({ items, count: step });
  const count = state.items === items ? state.count : step;
  return {
    visible: items.slice(0, count),
    remaining: Math.max(0, items.length - count),
    showMore: () => setState({ items, count: count + step }),
  };
}
