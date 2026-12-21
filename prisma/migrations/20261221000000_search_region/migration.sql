-- 지명 검색용 지역표. 내용은 npm run regions:build로 채운다(배포 후 한 번, 가게·역 데이터를 다시 적재할 때마다).
CREATE TYPE "SearchRegionKind" AS ENUM ('SIGUNGU', 'DONG', 'ROAD', 'STATION');

CREATE TABLE "SearchRegion" (
    "id" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "SearchRegionKind" NOT NULL,
    "scope" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "south" DOUBLE PRECISION NOT NULL,
    "west" DOUBLE PRECISION NOT NULL,
    "north" DOUBLE PRECISION NOT NULL,
    "east" DOUBLE PRECISION NOT NULL,
    "storeCount" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SearchRegion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SearchRegion_kind_nameKey_scope_key" ON "SearchRegion"("kind", "nameKey", "scope");
CREATE INDEX "SearchRegion_nameKey_idx" ON "SearchRegion"("nameKey");
