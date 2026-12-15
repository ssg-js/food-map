-- 공공데이터 상가(상권)정보 음식점 적재 테이블과 적재 범위. docs/features/store-index.md
CREATE TABLE "Store" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "branchName" TEXT,
    "categoryMiddleCode" TEXT,
    "categoryMiddle" TEXT,
    "categoryCode" TEXT,
    "category" TEXT,
    "sidoCode" TEXT NOT NULL,
    "sigunguCode" TEXT,
    "dongCode" TEXT,
    "dongName" TEXT,
    "address" TEXT NOT NULL,
    "buildingId" TEXT,
    "buildingName" TEXT,
    "floor" TEXT,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "nameKey" TEXT NOT NULL,
    "searchKey" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sourceMonth" TEXT NOT NULL,
    "importedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Store_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StoreCoverage" (
    "sidoCode" TEXT NOT NULL,
    "sidoName" TEXT NOT NULL,
    "south" DOUBLE PRECISION NOT NULL,
    "west" DOUBLE PRECISION NOT NULL,
    "north" DOUBLE PRECISION NOT NULL,
    "east" DOUBLE PRECISION NOT NULL,
    "storeCount" INTEGER NOT NULL,
    "sourceMonth" TEXT NOT NULL,
    "importedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoreCoverage_pkey" PRIMARY KEY ("sidoCode")
);

CREATE INDEX "Store_active_latitude_longitude_idx" ON "Store"("active", "latitude", "longitude");
CREATE INDEX "Store_buildingId_idx" ON "Store"("buildingId");
CREATE INDEX "Store_sidoCode_importedAt_idx" ON "Store"("sidoCode", "importedAt");
