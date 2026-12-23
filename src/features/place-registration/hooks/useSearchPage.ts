"use client";
import { useCallback, useEffect, useRef, useState } from "react";

const HISTORY_MARK = "food-map-search-page";

/**
 * 검색 페이지 열림 상태. 열 때 브라우저 기록을 하나 쌓아서,
 * 휴대폰의 뒤로 가기(제스처·버튼)가 지도 화면을 떠나지 않고 검색 페이지만 닫게 한다.
 */
export function useSearchPage() {
  const [open, setOpen] = useState(false);
  /** 우리가 쌓은 기록이 아직 남아 있는지 */
  const pushed = useRef(false);

  useEffect(() => {
    const onPop = () => {
      pushed.current = false;
      setOpen(false);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const openPage = useCallback(() => {
    if (!pushed.current) {
      window.history.pushState({ [HISTORY_MARK]: true }, "");
      pushed.current = true;
    }
    setOpen(true);
  }, []);

  const closePage = useCallback(() => {
    setOpen(false);
    // 쌓아 둔 기록을 되돌린다. popstate에서 다시 닫혀도 같은 상태라 문제없다.
    if (pushed.current) {
      pushed.current = false;
      window.history.back();
    }
  }, []);

  return { open, openPage, closePage };
}
