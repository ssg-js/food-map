import type { Place } from "./api";
/** 가상의 계약 테스트용 가게. 실제 공공데이터나 사용자의 보관함에서 가져오지 않았다. */
export const mockPlaces: Place[] = [
  {
    placeId: "mock-seongsu-cutlet",
    name: "모의 돈카츠 성수점",
    address: "서울 성동구 모의길 12 (테스트 데이터)",
    location: { latitude: 37.5445, longitude: 127.0557 },
    category: "돈가스 전문점",
    buildingId: "1120011400100120000000001",
  },
  {
    placeId: "mock-gangnam-noodle",
    name: "모의 평양냉면 강남점",
    address: "서울 강남구 모의로 24 (테스트 데이터)",
    location: { latitude: 37.4979, longitude: 127.0276 },
    category: "냉면 전문점",
    buildingId: "1168010100100240000000001",
  },
  {
    placeId: "mock-seongsu-pasta",
    name: "모의 파스타 성수점",
    address: "서울 성동구 모의길 36 (테스트 데이터)",
    location: { latitude: 37.5465, longitude: 127.0517 },
    category: "파스타 전문점",
    buildingId: "1120011400100360000000001",
  },
];
