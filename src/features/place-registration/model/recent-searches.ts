import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/** 기기에 남기는 최근 검색어 수 */
export const RECENT_SEARCH_LIMIT = 10;
const STORAGE_KEY = "food-map:recent-searches";

/** 같은 검색어(공백 차이 무시)는 하나만 두고 맨 앞으로 올린 뒤, 최대 개수로 자른다. */
export function addRecentSearch(
  list: readonly string[],
  query: string,
  limit = RECENT_SEARCH_LIMIT,
): string[] {
  const q = query.trim().replace(/\s+/g, " ");
  if (!q) return [...list];
  return [q, ...list.filter((item) => item !== q)].slice(0, limit);
}

interface RecentSearchState {
  /** 계정별 최근 검색어. 한 기기를 여러 계정이 써도 섞이지 않는다. */
  byOwner: Record<string, string[]>;
  add: (ownerId: string, query: string) => void;
  remove: (ownerId: string, query: string) => void;
  clear: (ownerId: string) => void;
}

/**
 * 최근 검색어. 서버에 보내지 않고 이 기기(localStorage)에만 남긴다.
 * 검색 기록은 개인 정보에 가깝고, 다른 기기와 맞출 필요가 없어서다.
 */
export const useRecentSearchStore = create<RecentSearchState>()(
  persist(
    (set) => ({
      byOwner: {},
      add: (ownerId, query) =>
        set((s) => ({
          byOwner: {
            ...s.byOwner,
            [ownerId]: addRecentSearch(s.byOwner[ownerId] ?? [], query),
          },
        })),
      remove: (ownerId, query) =>
        set((s) => ({
          byOwner: {
            ...s.byOwner,
            [ownerId]: (s.byOwner[ownerId] ?? []).filter((q) => q !== query),
          },
        })),
      clear: (ownerId) =>
        set((s) => {
          const next = { ...s.byOwner };
          delete next[ownerId];
          return { byOwner: next };
        }),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ byOwner: s.byOwner }),
    },
  ),
);

const EMPTY: readonly string[] = [];

/** 이 계정의 최근 검색어와 바꾸는 함수 */
export function useRecentSearches(ownerId: string) {
  const items = useRecentSearchStore((s) => s.byOwner[ownerId] ?? EMPTY);
  const add = useRecentSearchStore((s) => s.add);
  const remove = useRecentSearchStore((s) => s.remove);
  const clear = useRecentSearchStore((s) => s.clear);
  return {
    items,
    add: (q: string) => add(ownerId, q),
    remove: (q: string) => remove(ownerId, q),
    clear: () => clear(ownerId),
  };
}
