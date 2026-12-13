import { inViewport, mockPlaces, type Place } from "@food-map/registration";
import type { PublicStore } from "./store-api";

export type ExternalMode = "mock" | "live";
/** mock이면 키 없이 모의 가게로 동작한다. live면 공공데이터포털에 요청한다. */
export function externalMode(): ExternalMode {
  return process.env.EXTERNAL_API_MODE === "live" ? "live" : "mock";
}

/** live 모드의 공공데이터 서비스 키. mock 모드는 키가 필요 없다. */
export function storeServiceKey(): string | undefined {
  if (externalMode() === "mock") return "mock";
  return process.env.PUBLIC_DATA_SERVICE_KEY?.trim() || undefined;
}

/** 모의 가게의 업종. 검색어(일식·양식·한식)로 찾을 수 있게 한다. */
function mockCuisine(place: Place): string {
  if (place.name.includes("돈카츠")) return "일식";
  if (place.name.includes("파스타")) return "서양식";
  return "한식";
}

/** 공용 모의 장소를 공공데이터 응답 항목 모양으로 바꾼다. */
export function asPublicStore(place: Place): PublicStore {
  return {
    bizesId: place.placeId,
    bizesNm: place.name,
    indsLclsCd: "I2",
    indsMclsNm: mockCuisine(place),
    indsSclsNm: place.category ?? null,
    rdnmAdr: place.address,
    bldMngNo: place.buildingId ?? null,
    bldNm: place.buildingName ?? null,
    flrNo: place.floor ?? null,
    lon: place.location!.longitude,
    lat: place.location!.latitude,
  };
}

const ok = (
  items: PublicStore[],
  totalCount: number,
  pageNo: number,
  numOfRows: number,
) =>
  Response.json({
    header: { resultCode: "00", resultMsg: "NORMAL SERVICE" },
    body: { items, totalCount, pageNo, numOfRows },
  });
const noData = () =>
  Response.json({ header: { resultCode: "03", resultMsg: "NODATA_ERROR" } });

/** 공공데이터포털을 흉내 내는 모의 fetch. 외부 네트워크로는 절대 나가지 않는다. */
export const mockStoreFetch: typeof fetch = async (input) => {
  const url = new URL(
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url,
  );
  if (url.hostname !== "apis.data.go.kr")
    throw new Error("Mock provider forbids external network");
  const operation = url.pathname.split("/").pop();
  const p = url.searchParams;
  const stores = mockPlaces
    .filter((place) => place.location)
    .map(asPublicStore);
  const page = (items: PublicStore[]) => {
    if (!items.length) return noData();
    const pageNo = Number(p.get("pageNo") || 1),
      numOfRows = Number(p.get("numOfRows") || 10);
    return ok(
      items.slice((pageNo - 1) * numOfRows, pageNo * numOfRows),
      items.length,
      pageNo,
      numOfRows,
    );
  };
  const category = p.get("indsLclsCd");
  const byCategory = (items: PublicStore[]) =>
    category ? items.filter((s) => s.indsLclsCd === category) : items;
  if (operation === "storeListInRectangle") {
    const viewport = {
      west: Number(p.get("minx")),
      east: Number(p.get("maxx")),
      south: Number(p.get("miny")),
      north: Number(p.get("maxy")),
    };
    return page(
      byCategory(
        stores.filter((s) =>
          inViewport(
            { latitude: Number(s.lat), longitude: Number(s.lon) },
            viewport,
          ),
        ),
      ),
    );
  }
  if (operation === "storeOne")
    return page(stores.filter((s) => s.bizesId === p.get("key")));
  if (operation === "storeListInBuilding")
    return page(byCategory(stores.filter((s) => s.bldMngNo === p.get("key"))));
  return new Response(
    "<OpenAPI_ServiceResponse><cmmMsgHeader><returnReasonCode>12</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>",
    {
      headers: { "Content-Type": "text/xml" },
    },
  );
};

export function storeFetch(): typeof fetch {
  return externalMode() === "mock" ? mockStoreFetch : fetch;
}
