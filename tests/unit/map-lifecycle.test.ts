import assert from "node:assert/strict";
import { test } from "node:test";
import {
  NaverMapProvider,
  markerIcon,
} from "../../src/shared/lib/map/naver-map-provider";
import type {
  NaverLatLng,
  NaverMap,
  NaverMapOptions,
  NaverMapsApi,
  NaverMarker,
  NaverMarkerIcon,
} from "../../src/shared/lib/map/naver-maps-types";

class LatLng implements NaverLatLng {
  constructor(
    private y: number,
    private x: number,
  ) {}
  lat() {
    return this.y;
  }
  lng() {
    return this.x;
  }
}

/** 네이버 지도 API 가짜 구현. 생성된 지도·마커와 등록된 리스너 수를 센다. */
function fakeNaver(onPan: () => void = () => {}) {
  const state = {
    maps: 0,
    listeners: 0,
    markers: [] as FakeMarker[],
    options: [] as NaverMapOptions[],
  };
  class FakeMap implements NaverMap {
    center: NaverLatLng;
    zoom: number;
    constructor(_container: HTMLElement, options: NaverMapOptions) {
      state.maps++;
      state.options.push(options);
      this.center = options.center;
      this.zoom = options.zoom;
    }
    setCenter(center: NaverLatLng) {
      this.center = center;
    }
    getCenter() {
      return this.center;
    }
    setZoom(zoom: number) {
      this.zoom = zoom;
    }
    getZoom() {
      return this.zoom;
    }
    getBounds() {
      return null;
    }
    panTo() {
      onPan();
    }
  }
  class FakeMarker implements NaverMarker {
    icon: NaverMarkerIcon | null;
    z: number;
    constructor(options: { icon?: NaverMarkerIcon; zIndex?: number }) {
      this.icon = options.icon ?? null;
      this.z = options.zIndex ?? 0;
      state.markers.push(this);
    }
    setMap() {}
    setPosition() {}
    setTitle() {}
    setIcon(icon: NaverMarkerIcon) {
      this.icon = icon;
    }
    setZIndex(z: number) {
      this.z = z;
    }
  }
  const api: NaverMapsApi = {
    Map: FakeMap,
    Marker: FakeMarker,
    LatLng,
    LatLngBounds: class {
      constructor(
        private sw: NaverLatLng,
        private ne: NaverLatLng,
      ) {}
      getSW() {
        return this.sw;
      }
      getNE() {
        return this.ne;
      }
    },
    Point: class {
      constructor(
        public x: number,
        public y: number,
      ) {}
    },
    Position: { BOTTOM_LEFT: 10 },
    Event: {
      addListener() {
        state.listeners++;
        return {};
      },
      removeListener() {
        state.listeners--;
      },
    },
  };
  return { api, state };
}

async function withWindow<T>(api: NaverMapsApi, fn: () => Promise<T>) {
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { naver: { maps: api } },
  });
  try {
    return await fn();
  } finally {
    if (original) Object.defineProperty(globalThis, "window", original);
    else Reflect.deleteProperty(globalThis, "window");
  }
}

test("비동기 초기화는 destroy된 지도를 되살리거나 다음 초기화를 덮어쓰지 않는다", async () => {
  const { api, state } = fakeNaver();
  await withWindow(api, async () => {
    const provider = new NaverMapProvider();
    const first = provider.initialize({} as HTMLElement, {
      center: { latitude: 37, longitude: 127 },
      zoom: 13,
    });
    provider.destroy();
    await first;
    assert.equal(state.maps, 0);
    assert.equal(provider.isInitialized(), false);
    const stale = provider.initialize({} as HTMLElement, {
      center: { latitude: 37, longitude: 127 },
      zoom: 13,
    });
    provider.destroy();
    const active = provider.initialize({} as HTMLElement, {
      center: { latitude: 38, longitude: 128 },
      zoom: 14,
    });
    await Promise.all([stale, active]);
    assert.equal(state.maps, 1);
    assert.equal(provider.isInitialized(), true);
    assert.deepEqual(provider.getCenter(), { latitude: 38, longitude: 128 });
    assert.equal(state.listeners, 5, "center·zoom·bounds·idle·click");
    provider.destroy();
    assert.equal(state.listeners, 0);
  });
});

test("마커 강조는 크기와 순서만 바꾸고 카메라를 움직이거나 마커를 다시 만들지 않는다", async () => {
  let cameraMoves = 0;
  const { api, state } = fakeNaver(() => cameraMoves++);
  await withWindow(api, async () => {
    const provider = new NaverMapProvider();
    await provider.initialize({} as HTMLElement, {
      center: { latitude: 37.5, longitude: 127 },
      zoom: 14,
    });
    provider.addMarker({
      id: "a",
      coordinate: { latitude: 37.5, longitude: 127 },
    });
    provider.addMarker({
      id: "b",
      coordinate: { latitude: 37.51, longitude: 127 },
    });
    provider.addMarker({
      id: "me",
      kind: "user-location",
      coordinate: { latitude: 37.52, longitude: 127 },
    });
    provider.highlightMarker("a");
    const [a, b, me] = state.markers;
    assert.match(a.icon!.content, /data-active="true"/);
    assert.match(b.icon!.content, /data-active="false"/);
    assert.ok(a.z > b.z);
    assert.ok(me.z > a.z, "현재 위치는 항상 위에 그린다");
    provider.highlightMarker("me");
    assert.match(
      me.icon!.content,
      /data-active="false"/,
      "현재 위치는 강조하지 않는다",
    );
    assert.equal(state.markers.length, 3);
    assert.equal(cameraMoves, 0);
  });
});

test("핀 아이콘은 중심이 좌표에 오도록 크기의 절반을 기준점으로 쓴다", () => {
  const { api } = fakeNaver();
  for (const [kind, active] of [
    [undefined, false],
    [undefined, true],
    ["user-location", false],
    ["user-location-halo", false],
  ] as const) {
    const icon = markerIcon(api, kind, active);
    const size = Number(icon.content.match(/width:(\d+)px/)![1]);
    assert.deepEqual(
      { x: icon.anchor.x, y: icon.anchor.y },
      { x: size / 2, y: size / 2 },
    );
  }
});

test("지도를 만들 때 정하지 않은 확대 한계는 옵션 키 자체를 넘기지 않는다", async () => {
  // 네이버 지도는 minZoom·maxZoom이 undefined로 들어오면 확대 수준이 null이 되어 빈 지도를 그린다.
  const { api, state } = fakeNaver();
  await withWindow(api, async () => {
    const provider = new NaverMapProvider();
    await provider.initialize({} as HTMLElement, {
      center: { latitude: 37, longitude: 127 },
      zoom: 16,
    });
    assert.equal("minZoom" in state.options[0], false);
    assert.equal("maxZoom" in state.options[0], false);
    // 축척 막대는 켜고, '현재 위치 표시' 버튼과 겹치지 않게 왼쪽 아래에 둔다.
    assert.equal(state.options[0].scaleControl, true);
    assert.deepEqual(state.options[0].scaleControlOptions, {
      position: api.Position.BOTTOM_LEFT,
    });
    provider.destroy();
    await provider.initialize({} as HTMLElement, {
      center: { latitude: 37, longitude: 127 },
      zoom: 16,
      minZoom: 7,
      maxZoom: 19,
    });
    assert.equal(state.options[1].minZoom, 7);
    assert.equal(state.options[1].maxZoom, 19);
    provider.destroy();
  });
});

test("가게 핀은 모양이 바뀔 때만 다시 그리고, 커서 이벤트를 마커 id로 알린다", async () => {
  const { api, state } = fakeNaver();
  const handlers: Record<string, () => void> = {};
  const add = api.Event.addListener.bind(api.Event);
  api.Event.addListener = (target, name, handler) => {
    handlers[name] = handler;
    return add(target, name, handler);
  };
  await withWindow(api, async () => {
    const provider = new NaverMapProvider();
    await provider.initialize({} as HTMLElement, {
      center: { latitude: 37, longitude: 127 },
      zoom: 16,
    });
    const marker = {
      id: "a",
      coordinate: { latitude: 37, longitude: 127 },
      pin: { name: "정희", more: 1, labelVisible: true },
    };
    provider.addMarker(marker);
    const drawn = state.markers[0].icon;
    provider.updateMarker({ ...marker });
    provider.highlightMarker(null);
    // 커서가 올라간 채로 다시 그리면 목록이 깜빡인다.
    assert.equal(state.markers[0].icon, drawn);
    provider.highlightMarker("a");
    assert.match(state.markers[0].icon!.content, /data-active="true"/);
    const events: string[] = [];
    provider.on("marker_over", (e) => events.push(`over ${e.markerId}`));
    provider.on("marker_out", (e) => events.push(`out ${e.markerId}`));
    handlers.mouseover();
    handlers.mouseout();
    assert.deepEqual(events, ["over a", "out a"]);
    provider.destroy();
  });
});
