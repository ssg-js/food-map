/**
 * 공공데이터 상가(상권)정보 CSV를 Store 테이블에 적재한다(음식점 I2만).
 *
 *   npm run stores:import -- data/stores/서울_202609.csv data/stores/경기_202609.csv
 *   npm run stores:import -- --month 202609 data/stores/*.csv
 *
 * - 상가업소번호 기준으로 넣거나 고친다(upsert). 다시 실행해도 결과가 같다.
 * - 한 시도를 다 읽으면, 이번 파일에 없던 그 시도의 가게를 비활성(폐업·이전 추정)으로 바꾼다. 행은 지우지 않는다.
 * - 시도마다 좌표 범위와 가게 수를 StoreCoverage에 기록한다. 이 범위 안의 검색은 DB에서 처리한다.
 * - 기본은 로컬 DB만 허용한다. 다른 DB에 적재하려면 --allow-remote를 붙인다.
 * docs/features/store-index.md
 */
import "dotenv/config";
import { createReadStream } from "node:fs";
import { basename } from "node:path";
import { Prisma, PrismaClient } from "@prisma/client";
import {
  CsvFormatError,
  CsvParser,
  coverageBounds,
  csvRowToStore,
  detectEncoding,
  headerIndex,
  sourceMonthFromFileName,
  type HeaderIndex,
  type StoreRow,
} from "../src/shared/lib/public-data/store-csv";

/** 한 번에 넣는 행 수. 22열 × 1000행 = 22,000개 파라미터(PostgreSQL 한도 65,535 이하) */
const BATCH_SIZE = 1000;
const ENCODING_SAMPLE_BYTES = 64 * 1024;

interface Options {
  files: string[];
  month: string | null;
  allowRemote: boolean;
}

function parseArgs(argv: string[]): Options {
  const options: Options = { files: [], month: null, allowRemote: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--allow-remote") options.allowRemote = true;
    else if (arg === "--month") options.month = argv[++i] ?? null;
    else options.files.push(arg);
  }
  if (!options.files.length)
    throw new Error(
      "적재할 CSV 파일을 지정해주세요. 예: npm run stores:import -- data/stores/*.csv",
    );
  if (options.month !== null && !/^20\d{2}(0[1-9]|1[0-2])$/.test(options.month))
    throw new Error("--month는 YYYYMM 형식이어야 해요.");
  return options;
}

/** prisma dev(prisma+postgres) URL이면 실제 PostgreSQL URL을 꺼낸다. 다른 로컬 스크립트와 같은 방식이다. */
function databaseUrl(allowRemote: boolean): string {
  const raw = process.env.DATABASE_URL;
  if (!raw) throw new Error("DATABASE_URL이 없어요.");
  let url = new URL(raw);
  if (url.protocol === "prisma+postgres:")
    url = new URL(
      JSON.parse(
        Buffer.from(
          url.searchParams.get("api_key") ?? "",
          "base64url",
        ).toString(),
      ).databaseUrl,
    );
  if (!["localhost", "127.0.0.1"].includes(url.hostname) && !allowRemote)
    throw new Error(
      "로컬 DB가 아니에요. 운영 DB에 적재하려면 --allow-remote를 붙여 다시 실행하세요.",
    );
  return url.toString();
}

const COLUMNS = [
  "id",
  "name",
  "branchName",
  "categoryMiddleCode",
  "categoryMiddle",
  "categoryCode",
  "category",
  "sidoCode",
  "sigunguCode",
  "dongCode",
  "dongName",
  "address",
  "buildingId",
  "buildingName",
  "floor",
  "latitude",
  "longitude",
  "nameKey",
  "searchKey",
  "sourceMonth",
  "importedAt",
] as const;

async function upsert(
  db: PrismaClient,
  rows: StoreRow[],
  month: string,
  importedAt: Date,
) {
  if (!rows.length) return;
  const values = rows.map(
    (r) =>
      Prisma.sql`(${Prisma.join([
        r.id,
        r.name,
        r.branchName,
        r.categoryMiddleCode,
        r.categoryMiddle,
        r.categoryCode,
        r.category,
        r.sidoCode,
        r.sigunguCode,
        r.dongCode,
        r.dongName,
        r.address,
        r.buildingId,
        r.buildingName,
        r.floor,
        r.latitude,
        r.longitude,
        r.nameKey,
        r.searchKey,
        month,
        importedAt,
      ])}, true)`,
  );
  const columns = Prisma.raw(COLUMNS.map((c) => `"${c}"`).join(", "));
  const updates = Prisma.raw(
    [...COLUMNS.filter((c) => c !== "id"), "active"]
      .map((c) => `"${c}" = EXCLUDED."${c}"`)
      .join(", "),
  );
  await db.$executeRaw`
    INSERT INTO "Store" (${columns}, "active") VALUES ${Prisma.join(values)}
    ON CONFLICT ("id") DO UPDATE SET ${updates}`;
}

interface SidoStats {
  month: string;
  name: string | null;
  latitudes: number[];
  longitudes: number[];
}

/** 파일 하나를 읽어 가게를 넣고, 시도별 범위·가게 수를 sidos에 더한다. */
async function importFile(
  db: PrismaClient,
  file: string,
  monthOption: string | null,
  importedAt: Date,
  sidos: Map<string, SidoStats>,
) {
  const month =
    monthOption ??
    sourceMonthFromFileName(basename(file)) ??
    importedAt.toISOString().slice(0, 7).replace("-", "");
  const stats = { rows: 0, food: 0, invalid: new Map<string, number>() };
  const parser = new CsvParser();
  let decoder: TextDecoder | null = null;
  let index: HeaderIndex | null = null;
  let batch: StoreRow[] = [];

  const flush = async () => {
    await upsert(db, batch, month, importedAt);
    batch = [];
  };
  const handle = async (cells: string[]) => {
    if (!index) {
      index = headerIndex(cells);
      return;
    }
    stats.rows++;
    const result = csvRowToStore(cells, index);
    if (result.kind === "not-food") return;
    if (result.kind === "invalid") {
      stats.invalid.set(
        result.reason,
        (stats.invalid.get(result.reason) ?? 0) + 1,
      );
      return;
    }
    const { row } = result;
    stats.food++;
    const sido = sidos.get(row.sidoCode) ?? {
      month,
      name: row.sidoName,
      latitudes: [],
      longitudes: [],
    };
    sido.latitudes.push(row.latitude);
    sido.longitudes.push(row.longitude);
    sidos.set(row.sidoCode, sido);
    batch.push(row);
    if (batch.length >= BATCH_SIZE) await flush();
  };

  for await (const chunk of createReadStream(file, {
    highWaterMark: ENCODING_SAMPLE_BYTES,
  })) {
    const bytes = chunk as Buffer;
    if (!decoder) {
      const encoding = detectEncoding(bytes);
      decoder = new TextDecoder(encoding);
      console.log(`  인코딩: ${encoding}`);
    }
    for (const cells of parser.push(decoder.decode(bytes, { stream: true })))
      await handle(cells);
  }
  for (const cells of parser.push(decoder?.decode() ?? "")) await handle(cells);
  for (const cells of parser.end()) await handle(cells);
  await flush();
  if (!index) throw new CsvFormatError("빈 파일이에요.");

  const invalid = [...stats.invalid].map(([k, v]) => `${k} ${v}`).join(", ");
  console.log(
    `  전체 ${stats.rows.toLocaleString()}행 중 음식점 ${stats.food.toLocaleString()}행` +
      (invalid ? ` · 건너뜀: ${invalid}` : ""),
  );
}

/** 이번 실행에 없던 가게를 비활성으로 바꾸고 시도별 적재 범위를 기록한다. */
async function finishSidos(
  db: PrismaClient,
  sidos: Map<string, SidoStats>,
  importedAt: Date,
) {
  for (const [sidoCode, sido] of sidos) {
    const bounds = coverageBounds(sido);
    const stores = sido.latitudes.length;
    // 이번 적재에 없던 그 시도의 가게는 비활성으로 바꾼다(폐업·이전·번호 변경 추정).
    const deactivated = await db.$executeRaw`
      UPDATE "Store" SET "active" = false
      WHERE "sidoCode" = ${sidoCode} AND "active" = true AND "importedAt" < ${importedAt}`;
    await db.storeCoverage.upsert({
      where: { sidoCode },
      create: {
        sidoCode,
        sidoName: sido.name ?? sidoCode,
        ...bounds,
        storeCount: stores,
        sourceMonth: sido.month,
        importedAt,
      },
      update: {
        sidoName: sido.name ?? sidoCode,
        ...bounds,
        storeCount: stores,
        sourceMonth: sido.month,
        importedAt,
      },
    });
    console.log(
      `  ${sido.name ?? sidoCode}: 음식점 ${stores.toLocaleString()}곳 적재, 비활성 ${deactivated.toLocaleString()}곳`,
    );
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const url = new URL(databaseUrl(options.allowRemote));
  url.searchParams.set("connection_limit", "1");
  const db = new PrismaClient({ datasourceUrl: url.toString() });
  try {
    // 한 실행의 모든 파일이 같은 적재 시각을 쓴다. 한 시도가 여러 파일로 나뉘어 있어도 함께 지정하면 된다.
    const importedAt = new Date();
    const sidos = new Map<string, SidoStats>();
    const started = Date.now();
    for (const file of options.files) {
      console.log(`${basename(file)} 읽는 중`);
      await importFile(db, file, options.month, importedAt, sidos);
    }
    await finishSidos(db, sidos, importedAt);
    console.log(`완료 · ${((Date.now() - started) / 1000).toFixed(1)}초`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
