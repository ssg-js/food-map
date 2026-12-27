-- 공공지도: 닉네임·저장 목록 공개 여부, 가게 리뷰·별점, 팔로우. docs/features/public-map.md
-- 저장 목록은 기본 공개다(2026-12-27 사용자 결정). 기존 계정에도 적용된다.
ALTER TABLE "User" ADD COLUMN "nickname" TEXT;
ALTER TABLE "User" ADD COLUMN "nicknameKey" TEXT;
ALTER TABLE "User" ADD COLUMN "publicSaves" BOOLEAN NOT NULL DEFAULT true;
CREATE UNIQUE INDEX "User_nicknameKey_key" ON "User"("nicknameKey");

CREATE INDEX "Restaurant_storeId_idx" ON "Restaurant"("storeId");

CREATE TABLE "Review" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "text" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Review_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Review_rating_check" CHECK ("rating" BETWEEN 1 AND 5)
);
CREATE UNIQUE INDEX "Review_userId_storeId_key" ON "Review"("userId", "storeId");
CREATE INDEX "Review_storeId_updatedAt_idx" ON "Review"("storeId", "updatedAt");
ALTER TABLE "Review" ADD CONSTRAINT "Review_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "Follow" (
    "followerId" TEXT NOT NULL,
    "followeeId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Follow_pkey" PRIMARY KEY ("followerId", "followeeId"),
    CONSTRAINT "Follow_not_self_check" CHECK ("followerId" <> "followeeId")
);
CREATE INDEX "Follow_followeeId_idx" ON "Follow"("followeeId");
ALTER TABLE "Follow" ADD CONSTRAINT "Follow_followerId_fkey" FOREIGN KEY ("followerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Follow" ADD CONSTRAINT "Follow_followeeId_fkey" FOREIGN KEY ("followeeId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
