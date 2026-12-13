-- 가게 정보 출처를 Google Places에서 공공데이터(소상공인 상가정보)로 바꾼다.
-- 공공데이터는 저장할 수 있으므로 저장 시점의 가게 정보를 함께 남긴다.
-- 기존 Google Place ID 행은 지우지 않고 이전 장소로 남긴다(googlePlaceId는 읽기 전용).
ALTER TABLE "Restaurant" ALTER COLUMN "googlePlaceId" DROP NOT NULL;

ALTER TABLE "Restaurant"
  ADD COLUMN "storeId" TEXT,
  ADD COLUMN "name" TEXT,
  ADD COLUMN "address" TEXT,
  ADD COLUMN "latitude" DOUBLE PRECISION,
  ADD COLUMN "longitude" DOUBLE PRECISION,
  ADD COLUMN "category" TEXT,
  ADD COLUMN "buildingId" TEXT,
  ADD COLUMN "buildingName" TEXT,
  ADD COLUMN "floor" TEXT,
  ADD COLUMN "snapshotAt" TIMESTAMP(3);

-- 한 계정이 같은 가게를 두 번 저장하지 않는다. storeId가 없는 이전 행(NULL)은 여러 개 있어도 된다.
CREATE UNIQUE INDEX "Restaurant_ownerId_storeId_key" ON "Restaurant"("ownerId", "storeId");

-- 공공데이터 행은 가게 번호와 저장 시점 정보가 함께 있어야 한다.
ALTER TABLE "Restaurant" ADD CONSTRAINT "Restaurant_store_snapshot_check" CHECK (
  "storeId" IS NULL
  OR ("name" IS NOT NULL AND "latitude" IS NOT NULL AND "longitude" IS NOT NULL AND "snapshotAt" IS NOT NULL)
);
-- 가게 출처는 둘 중 하나는 있어야 한다.
ALTER TABLE "Restaurant" ADD CONSTRAINT "Restaurant_place_source_check" CHECK (
  "storeId" IS NOT NULL OR "googlePlaceId" IS NOT NULL
);
