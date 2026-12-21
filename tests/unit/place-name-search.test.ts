import { test } from "node:test";
import assert from "node:assert/strict";
import {
  REGION_ALIASES,
  REGION_MIN_HALF_SPAN,
  dongRegionName,
  pickRegion,
  regionsFromGroups,
  stationColumns,
  stationFromCells,
  stationRegionName,
  type RegionGroup,
  type RegionRow,
} from "../../src/shared/lib/public-data/search-region";
import { normalizeSearchText } from "../../src/shared/lib/public-data/store-search";

/** 지명 검색 규칙: 지역 이름 정리, 묶음 합치기, 역 CSV, 같은 이름 고르기. docs/features/place-name-search.md */

test("행정동 이름은 사람들이 부르는 동 이름으로 바꾼다", () => {
  for (const [raw, name] of [
    ["역삼1동", "역삼동"],
    ["성수1가1동", "성수동"],
    ["상계3·4동", "상계동"],
    ["종로1·2·3·4가동", "종로동"],
    ["신당동", "신당동"],
    ["가양1동", "가양동"],
    ["명동", "명동"],
    ["을지로동", "을지로동"],
    ["봉담읍", "봉담읍"],
  ])
    assert.equal(dongRegionName(raw), name, raw);
});

test("역 이름은 괄호를 빼고 끝에 역을 붙인다", () => {
  assert.equal(stationRegionName("강남"), "강남역");
  assert.equal(stationRegionName("서울역"), "서울역");
  assert.equal(stationRegionName("신촌(경의중앙선)"), "신촌역");
});

const group = (over: Partial<RegionGroup>): RegionGroup => ({
  kind: "DONG",
  rawName: "성수1가1동",
  scope: "11200",
  count: 10,
  latitude: 37.545,
  longitude: 127.055,
  south: 37.54,
  west: 127.05,
  north: 37.55,
  east: 127.06,
  ...over,
});

test("같은 동의 행정동 번호별 묶음은 하나로 합치고, 가게가 적은 지역과 한 글자 이름은 버린다", () => {
  const rows = regionsFromGroups([
    group({}),
    group({ rawName: "성수2가3동", count: 30, latitude: 37.541, east: 127.07 }),
    group({ rawName: "성수1동", scope: "41000", count: 2 }),
    group({ kind: "ROAD", rawName: "로", count: 50 }),
  ]);
  assert.equal(rows.length, 1);
  const [seongsu] = rows;
  assert.equal(seongsu.nameKey, "성수동");
  assert.equal(seongsu.storeCount, 40);
  assert.ok(
    Math.abs(seongsu.latitude - (37.545 * 10 + 37.541 * 30) / 40) < 1e-9,
  );
  assert.equal(seongsu.east, 127.07);
});

test("좁은 지역은 최소 범위(약 700m)로 넓힌다", () => {
  const [tiny] = regionsFromGroups([
    group({ south: 37.545, north: 37.545, west: 127.055, east: 127.055 }),
  ]);
  assert.ok(
    Math.abs(tiny.north - tiny.south - 2 * REGION_MIN_HALF_SPAN.latitude) <
      1e-9,
  );
});

test("역 CSV는 표준데이터와 서울교통공사 머리글을 모두 읽고, 좌표가 없거나 한국 밖이면 건너뛴다", () => {
  const standard = stationColumns([
    "\uFEFF역번호",
    "역사명",
    "노선번호",
    "노선명",
    "영문역사명",
    "역위도",
    "역경도",
  ]);
  assert.deepEqual(standard, { name: 1, line: 3, latitude: 5, longitude: 6 });
  const seoul = stationColumns(["호선", "역명", "위도", "경도"]);
  const row = stationFromCells(["2호선", "강남", "37.4979", "127.0276"], seoul);
  assert.equal(row?.nameKey, "강남역");
  assert.equal(row?.scope, "2호선");
  assert.equal(row?.kind, "STATION");
  assert.equal(stationFromCells(["2호선", "강남", "", ""], seoul), null);
  assert.equal(stationFromCells(["2호선", "강남", "0", "0"], seoul), null);
  assert.throws(() => stationColumns(["이름", "x", "y"]), /역사명/);
});

const region = (over: Partial<RegionRow>): RegionRow => ({
  nameKey: "신사동",
  name: "신사동",
  kind: "DONG",
  scope: "11680",
  latitude: 37.5163,
  longitude: 127.0203,
  south: 37.51,
  west: 127.01,
  north: 37.52,
  east: 127.03,
  storeCount: 500,
  ...over,
});

test("처음으로 지명에 해당하는 단어를 쓰고, 같은 이름이면 지도 중심에 가까운 곳을 고른다", () => {
  const gangnam = region({});
  const eunpyeong = region({
    scope: "11380",
    latitude: 37.5986,
    longitude: 126.9105,
  });
  const rows = [gangnam, eunpyeong];
  assert.equal(
    pickRegion(["짬뽕", "신사동"], rows, { latitude: 37.6, longitude: 126.91 })
      ?.region,
    eunpyeong,
  );
  assert.equal(
    pickRegion(["신사동"], rows, { latitude: 37.5, longitude: 127.02 })?.region,
    gangnam,
  );
  assert.equal(pickRegion(["짬뽕"], rows, gangnam), null);
});

test("별칭은 사람이 고른 것만 쓰고, 상호에 흔한 짧은 단어는 지명이 되지 않는다", () => {
  const station = region({
    nameKey: "홍대입구역",
    name: "홍대입구역",
    kind: "STATION",
  });
  assert.equal(
    pickRegion(["홍대", "파스타"], [station], station)?.term,
    "홍대",
  );
  for (const word of ["중앙", "본", "해장", "맛집"])
    assert.equal(REGION_ALIASES[word], undefined, word);
  for (const [alias, targets] of Object.entries(REGION_ALIASES)) {
    assert.equal(
      normalizeSearchText(alias),
      alias,
      `별칭은 정규화한 모양: ${alias}`,
    );
    assert.ok(
      targets.every((t) => normalizeSearchText(t) === t),
      alias,
    );
  }
});
