import { FOOD_CATEGORY_CODE } from "./store-api";
import { storeSearchKeys } from "./store-search";

/**
 * 공공데이터 상가(상권)정보 CSV(data.go.kr 15083033)를 읽어 Store 행으로 바꾼다.
 * 헤더 이름으로 열을 찾으므로 열 순서가 바뀌어도 된다. docs/features/store-index.md
 */

/** CSV 헤더(한글) → 공공데이터 API 필드명. API 필드명 헤더도 그대로 받는다. */
const HEADER_ALIASES: Record<string, string> = {
  상가업소번호: "bizesId",
  상호명: "bizesNm",
  지점명: "brchNm",
  상권업종대분류코드: "indsLclsCd",
  상권업종중분류코드: "indsMclsCd",
  상권업종중분류명: "indsMclsNm",
  상권업종소분류코드: "indsSclsCd",
  상권업종소분류명: "indsSclsNm",
  시도코드: "ctprvnCd",
  시도명: "ctprvnNm",
  시군구코드: "signguCd",
  행정동코드: "adongCd",
  행정동명: "adongNm",
  법정동명: "ldongNm",
  지번주소: "lnoAdr",
  도로명주소: "rdnmAdr",
  건물관리번호: "bldMngNo",
  건물명: "bldNm",
  층정보: "flrNo",
  경도: "lon",
  위도: "lat",
};

const REQUIRED_FIELDS = [
  "bizesId",
  "bizesNm",
  "indsLclsCd",
  "ctprvnCd",
  "lon",
  "lat",
] as const;

export type CsvField =
  | (typeof REQUIRED_FIELDS)[number]
  | "brchNm"
  | "indsMclsCd"
  | "indsMclsNm"
  | "indsSclsCd"
  | "indsSclsNm"
  | "ctprvnNm"
  | "signguCd"
  | "adongCd"
  | "adongNm"
  | "ldongNm"
  | "lnoAdr"
  | "rdnmAdr"
  | "bldMngNo"
  | "bldNm"
  | "flrNo";

export type HeaderIndex = Partial<Record<CsvField, number>>;

export class CsvFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CsvFormatError";
  }
}

/** 헤더 행에서 필요한 열의 위치를 찾는다. 필수 열이 없으면 무엇이 없는지 알려준다. */
export function headerIndex(header: string[]): HeaderIndex {
  const index: HeaderIndex = {};
  header.forEach((raw, i) => {
    const name = raw.replace(/^﻿/, "").trim();
    const field = (HEADER_ALIASES[name] ?? name) as CsvField;
    if (index[field] === undefined) index[field] = i;
  });
  const missing = REQUIRED_FIELDS.filter((f) => index[f] === undefined);
  if (missing.length)
    throw new CsvFormatError(
      `CSV에 필요한 열이 없어요: ${missing.join(", ")}. 상가(상권)정보 CSV인지 확인해주세요.`,
    );
  return index;
}

/** Store 테이블에 넣을 값 */
export interface StoreRow {
  id: string;
  name: string;
  branchName: string | null;
  categoryMiddleCode: string | null;
  categoryMiddle: string | null;
  categoryCode: string | null;
  category: string | null;
  sidoCode: string;
  sidoName: string | null;
  sigunguCode: string | null;
  dongCode: string | null;
  dongName: string | null;
  address: string;
  buildingId: string | null;
  buildingName: string | null;
  floor: string | null;
  latitude: number;
  longitude: number;
  nameKey: string;
  searchKey: string;
}

export type RowResult =
  | { kind: "store"; row: StoreRow }
  | { kind: "not-food" }
  | { kind: "invalid"; reason: string };

/** 국내 좌표 범위. 이 밖의 좌표는 잘못된 값으로 본다. */
const KOREA = { south: 32, north: 39.5, west: 124, east: 132.5 };
const STORE_ID = /^[A-Za-z0-9_-]{1,40}$/;

/** CSV 한 행을 Store 행으로 바꾼다. 음식점(I2)이 아니거나 필수 값·좌표가 잘못되면 건너뛴다. */
export function csvRowToStore(cells: string[], index: HeaderIndex): RowResult {
  const get = (field: CsvField) => {
    const i = index[field];
    const value = i === undefined ? "" : (cells[i] ?? "").trim();
    return value || null;
  };
  if (get("indsLclsCd") !== FOOD_CATEGORY_CODE) return { kind: "not-food" };
  const id = get("bizesId"),
    name = get("bizesNm"),
    sidoCode = get("ctprvnCd");
  if (!id || !STORE_ID.test(id)) return { kind: "invalid", reason: "id" };
  if (!name) return { kind: "invalid", reason: "name" };
  if (!sidoCode) return { kind: "invalid", reason: "sido" };
  const latitude = Number(get("lat") ?? NaN),
    longitude = Number(get("lon") ?? NaN);
  if (
    !(latitude >= KOREA.south && latitude <= KOREA.north) ||
    !(longitude >= KOREA.west && longitude <= KOREA.east)
  )
    return { kind: "invalid", reason: "coordinate" };
  const roadAddress = get("rdnmAdr"),
    lotAddress = get("lnoAdr");
  const row: Omit<StoreRow, "nameKey" | "searchKey"> = {
    id,
    name,
    branchName: get("brchNm"),
    categoryMiddleCode: get("indsMclsCd"),
    categoryMiddle: get("indsMclsNm"),
    categoryCode: get("indsSclsCd"),
    category: get("indsSclsNm"),
    sidoCode,
    sidoName: get("ctprvnNm"),
    sigunguCode: get("signguCd"),
    dongCode: get("adongCd"),
    dongName: get("adongNm"),
    address: roadAddress ?? lotAddress ?? "",
    buildingId: get("bldMngNo"),
    buildingName: get("bldNm"),
    floor: get("flrNo"),
    latitude,
    longitude,
  };
  const keys = storeSearchKeys({
    ...row,
    legalDongName: get("ldongNm"),
    roadAddress,
    lotAddress,
  });
  return { kind: "store", row: { ...row, ...keys } };
}

/**
 * 따옴표·쉼표·줄바꿈을 처리하는 스트리밍 CSV 파서(RFC 4180).
 * 조각(chunk) 경계가 따옴표나 줄 중간이어도 이어서 읽는다.
 */
export class CsvParser {
  private field = "";
  private row: string[] = [];
  private quoted = false;
  /** 따옴표 안에서 따옴표를 만났다. 다음 글자가 따옴표면 이스케이프, 아니면 따옴표 끝 */
  private quotePending = false;
  /** 바로 앞 글자가 CR이었다(CRLF의 LF를 건너뛴다) */
  private afterCr = false;

  push(chunk: string): string[][] {
    const rows: string[][] = [];
    for (const ch of chunk) {
      if (this.afterCr) {
        this.afterCr = false;
        if (ch === "\n") continue;
      }
      if (this.quotePending) {
        this.quotePending = false;
        if (ch === '"') {
          this.field += '"';
          continue;
        }
        this.quoted = false;
      }
      if (this.quoted) {
        if (ch === '"') this.quotePending = true;
        else this.field += ch;
        continue;
      }
      if (ch === '"' && this.field === "") this.quoted = true;
      else if (ch === ",") this.endField();
      else if (ch === "\n" || ch === "\r") {
        this.afterCr = ch === "\r";
        const row = this.endRow();
        if (row) rows.push(row);
      } else this.field += ch;
    }
    return rows;
  }

  /** 파일 끝. 마지막 줄에 줄바꿈이 없어도 그 행을 돌려준다. */
  end(): string[][] {
    if (this.quotePending) {
      this.quotePending = false;
      this.quoted = false;
    }
    if (this.quoted)
      throw new CsvFormatError("따옴표가 닫히지 않은 채 파일이 끝났어요.");
    const row = this.endRow();
    return row ? [row] : [];
  }

  private endField() {
    this.row.push(this.field);
    this.field = "";
  }

  private endRow(): string[] | null {
    this.endField();
    const row = this.row;
    this.row = [];
    // 빈 줄은 건너뛴다.
    return row.length === 1 && row[0] === "" ? null : row;
  }
}

/**
 * 파일 앞부분으로 인코딩을 고른다. BOM이 있거나 UTF-8로 깨짐 없이 읽히면 UTF-8, 아니면 EUC-KR(CP949).
 * 앞부분 끝에서 잘린 멀티바이트 글자는 stream 모드라 오류로 보지 않는다.
 */
export function detectEncoding(sample: Uint8Array): "utf-8" | "euc-kr" {
  if (sample[0] === 0xef && sample[1] === 0xbb && sample[2] === 0xbf)
    return "utf-8";
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(sample, { stream: true });
    return "utf-8";
  } catch {
    return "euc-kr";
  }
}

/** 파일 이름에서 기준월(YYYYMM)을 찾는다. 예: …_경기_202609.csv */
export function sourceMonthFromFileName(fileName: string): string | null {
  const match = /(20\d{2})(0[1-9]|1[0-2])(?!\d)/.exec(fileName);
  return match ? `${match[1]}${match[2]}` : null;
}

/**
 * 시도 범위에서 양끝 이만큼은 버린다. 좌표가 잘못 들어간 가게 몇 곳 때문에 범위가 다른 지역까지 커지지 않게 한다.
 * 버려진 가장자리 지역은 공공데이터 API 검색으로 대체된다.
 */
const COVERAGE_TRIM_RATIO = 0.0005;

/** 정렬된 값에서 비율 위치의 값 */
function quantile(sorted: number[], ratio: number): number {
  return sorted[
    Math.min(
      sorted.length - 1,
      Math.max(0, Math.floor(ratio * (sorted.length - 1))),
    )
  ];
}

export function coverageBounds(sido: {
  latitudes: readonly number[];
  longitudes: readonly number[];
}) {
  const lat = [...sido.latitudes].sort((a, b) => a - b);
  const lng = [...sido.longitudes].sort((a, b) => a - b);
  return {
    south: quantile(lat, COVERAGE_TRIM_RATIO),
    north: quantile(lat, 1 - COVERAGE_TRIM_RATIO),
    west: quantile(lng, COVERAGE_TRIM_RATIO),
    east: quantile(lng, 1 - COVERAGE_TRIM_RATIO),
  };
}
