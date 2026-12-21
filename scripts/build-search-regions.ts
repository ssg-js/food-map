/**
 * 지명 검색용 지역표(SearchRegion)를 만든다.
 *
 *   npm run regions:build                                   # 적재된 가게로 구·동·도로 지역을 다시 만든다
 *   npm run regions:build -- --stations data/stations.csv   # 도시철도 역 CSV로 역 지역도 바꾼다
 *
 * - 가게를 다시 적재(stores:import)한 뒤에 실행한다. 지역은 가게 좌표로 만든다.
 * - 역 CSV: 국가철도공단 도시광역철도 역사정보(역사명·노선명·역위도·역경도) 또는 서울교통공사 역 좌표(역명·호선·위도·경도)
 * - 기본은 로컬 DB만 허용한다. 다른 DB에 넣으려면 --allow-remote를 붙인다.
 * docs/features/place-name-search.md
 */
import "dotenv/config";
import { readFile } from "node:fs/promises";
import { PrismaClient } from "@prisma/client";
import {
  CsvParser,
  detectEncoding,
} from "../src/shared/lib/public-data/store-csv";
import {
  rebuildStoreRegions,
  replaceRegions,
} from "../src/shared/lib/public-data/region-build";
import {
  stationColumns,
  stationFromCells,
  type RegionRow,
} from "../src/shared/lib/public-data/search-region";

interface Options {
  stations: string | null;
  allowRemote: boolean;
}

function parseArgs(argv: string[]): Options {
  const options: Options = { stations: null, allowRemote: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--allow-remote") options.allowRemote = true;
    else if (arg === "--stations") options.stations = argv[++i] ?? null;
    else throw new Error(`알 수 없는 옵션이에요: ${arg}`);
  }
  return options;
}

/** prisma dev(prisma+postgres) URL이면 실제 PostgreSQL URL을 꺼낸다. stores:import와 같은 방식이다. */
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
      "로컬 DB가 아니에요. 운영 DB에 넣으려면 --allow-remote를 붙여 다시 실행하세요.",
    );
  return url.toString();
}

/** 역 CSV를 읽는다. 같은 역이 여러 노선이면 노선마다 한 행이고, 검색할 때 가까운 쪽을 고른다. */
async function readStations(file: string): Promise<RegionRow[]> {
  const bytes = await readFile(file);
  const text = new TextDecoder(
    detectEncoding(bytes.subarray(0, 64 * 1024)),
  ).decode(bytes);
  const parser = new CsvParser();
  const rows = [...parser.push(text), ...parser.end()];
  const [header, ...body] = rows;
  if (!header) throw new Error("역 CSV가 비어 있어요.");
  const columns = stationColumns(header);
  const stations = body.flatMap((cells) => {
    const row = stationFromCells(cells, columns);
    return row ? [row] : [];
  });
  console.log(
    `  역 CSV ${body.length.toLocaleString()}줄 중 ${stations.length.toLocaleString()}곳을 읽었어요.`,
  );
  return stations;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const db = new PrismaClient({
    datasourceUrl: databaseUrl(options.allowRemote),
  });
  try {
    const started = Date.now();
    if (options.stations) {
      const stations = await readStations(options.stations);
      await replaceRegions(db, ["STATION"], stations);
    }
    const counts = await rebuildStoreRegions(db);
    const stations = await db.searchRegion.count({
      where: { kind: "STATION" },
    });
    console.log(
      `지역표: 구 ${counts.sigungu.toLocaleString()} · 동 ${counts.dong.toLocaleString()} · 도로 ${counts.road.toLocaleString()} · 역 ${stations.toLocaleString()} (${((Date.now() - started) / 1000).toFixed(1)}초)`,
    );
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
