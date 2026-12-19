"use client";
import { useQueryClient } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * 누름·기다림 피드백. docs/features/press-feedback.md
 * - 누르는 순간: 버튼·링크·탭에 data-pressed를 잠깐 붙여 살짝 눌리는 모양을 보인다.
 *   iOS Safari는 :active를 거의 보여주지 않아, 짧은 탭에도 최소 시간 동안 남긴다.
 * - 응답을 기다리는 동안: 버튼을 누른 직후 시작된 요청이 끝날 때까지 버튼에 data-busy(작은 스피너)를 붙인다.
 *   요청은 두 곳에서 알아챈다. TanStack Query의 조회·변경(공용 API 클라이언트)과,
 *   화면 코드가 직접 부르는 fetch("/api/…")(로그인·로그아웃 등).
 * - 화면 이동 중: 다른 화면으로 가는 링크를 누르면 맨 위에 진행 막대를 보인다(html[data-navigating]).
 */
const PRESSABLE =
  'button, a[href], [role="tab"], [role="button"], summary, label.category-chip';
/** 아주 짧은 탭도 눈에 보이도록 남겨 두는 최소 시간 */
const MIN_PRESS_MS = 140;
/** 누른 뒤 이 시간 안에 시작된 요청만 그 버튼의 요청으로 본다 */
const PRESS_TO_REQUEST_MS = 400;
/** 이보다 빨리 끝나는 요청은 스피너를 보이지 않는다(깜빡임 방지) */
const BUSY_DELAY_MS = 120;
/** 화면 이동이 끝났다는 신호를 놓쳐도 진행 막대가 영원히 남지 않게 한다 */
const NAVIGATION_TIMEOUT_MS = 10_000;

function isApiRequest(input: RequestInfo | URL): boolean {
  const raw =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.href
        : input.url;
  const url = new URL(raw, window.location.href);
  return (
    url.origin === window.location.origin && url.pathname.startsWith("/api/")
  );
}

export function PressFeedback() {
  const pathname = usePathname();
  const client = useQueryClient();

  // 새 화면이 그려지면 진행 막대를 끝낸다.
  useEffect(() => {
    document.documentElement.removeAttribute("data-navigating");
  }, [pathname]);

  // 문서 전체에 한 번만 붙이는 이벤트와 요청 추적. 화면을 떠날 때 원래대로 돌린다.
  useEffect(() => {
    const root = document.documentElement;
    let navigationTimer: number | undefined;
    let lastPress: { element: HTMLElement; at: number } | null = null;
    const pending = new Map<HTMLElement, { count: number; timer?: number }>();

    function pressable(target: EventTarget | null): HTMLElement | null {
      return target instanceof Element
        ? (target.closest(PRESSABLE) as HTMLElement | null)
        : null;
    }

    function onPointerDown(event: PointerEvent) {
      if (event.button !== 0) return;
      const element = pressable(event.target);
      if (!element || element.matches(":disabled")) return;
      const startedAt = performance.now();
      element.setAttribute("data-pressed", "");
      const release = () => {
        const wait = Math.max(
          0,
          MIN_PRESS_MS - (performance.now() - startedAt),
        );
        window.setTimeout(() => element.removeAttribute("data-pressed"), wait);
        window.removeEventListener("pointerup", release);
        window.removeEventListener("pointercancel", release);
      };
      window.addEventListener("pointerup", release);
      window.addEventListener("pointercancel", release);
    }

    function onClick(event: MouseEvent) {
      const element = pressable(event.target);
      if (!element) return;
      if (element.matches('button, [role="button"]')) {
        lastPress = { element, at: performance.now() };
        return;
      }
      if (!(element instanceof HTMLAnchorElement)) return;
      const modified =
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
      if (modified || event.defaultPrevented) return;
      if (element.target && element.target !== "_self") return;
      if (element.hasAttribute("download")) return;
      const url = new URL(element.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname) return;
      root.setAttribute("data-navigating", "");
      window.clearTimeout(navigationTimer);
      navigationTimer = window.setTimeout(
        () => root.removeAttribute("data-navigating"),
        NAVIGATION_TIMEOUT_MS,
      );
    }

    function begin(element: HTMLElement) {
      const entry = pending.get(element) ?? { count: 0 };
      entry.count += 1;
      if (entry.count === 1) {
        entry.timer = window.setTimeout(() => {
          if (element.isConnected) element.setAttribute("data-busy", "");
        }, BUSY_DELAY_MS);
      }
      pending.set(element, entry);
    }

    function end(element: HTMLElement) {
      const entry = pending.get(element);
      if (!entry) return;
      entry.count -= 1;
      if (entry.count > 0) return;
      window.clearTimeout(entry.timer);
      pending.delete(element);
      element.removeAttribute("data-busy");
      // 가입 → 로그인처럼 이어지는 요청도 같은 버튼의 기다림으로 이어 붙인다.
      lastPress = { element, at: performance.now() };
    }

    // TanStack Query로 보내는 요청: 누른 직후 조회·변경이 시작되면, 모두 끝날 때까지 기다림으로 본다.
    let queryBusyElement: HTMLElement | null = null;
    const onQueryActivity = () => {
      const active = client.isFetching() + client.isMutating();
      if (active === 0) {
        if (queryBusyElement) end(queryBusyElement);
        queryBusyElement = null;
        return;
      }
      const press = lastPress;
      if (
        !queryBusyElement &&
        press &&
        performance.now() - press.at < PRESS_TO_REQUEST_MS
      ) {
        queryBusyElement = press.element;
        begin(press.element);
      }
    };
    const unsubscribeQueries = client
      .getQueryCache()
      .subscribe(onQueryActivity);
    const unsubscribeMutations = client
      .getMutationCache()
      .subscribe(onQueryActivity);

    const originalFetch = window.fetch;
    window.fetch = function trackedFetch(input, init) {
      const request = originalFetch.call(window, input, init);
      const press = lastPress;
      if (
        press &&
        performance.now() - press.at < PRESS_TO_REQUEST_MS &&
        isApiRequest(input)
      ) {
        begin(press.element);
        const done = () => end(press.element);
        request.then(done, done);
      }
      return request;
    };

    document.addEventListener("pointerdown", onPointerDown, { passive: true });
    document.addEventListener("click", onClick, { capture: true });
    return () => {
      unsubscribeQueries();
      unsubscribeMutations();
      window.fetch = originalFetch;
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("click", onClick, { capture: true });
      window.clearTimeout(navigationTimer);
      pending.forEach((entry, element) => {
        window.clearTimeout(entry.timer);
        element.removeAttribute("data-busy");
      });
    };
  }, [client]);

  return null;
}
