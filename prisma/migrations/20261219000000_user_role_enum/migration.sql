-- User.role: 자유 문자열 → enum. 정의되지 않은 권한 값이 저장되지 않게 DB가 막는다.
-- 기존 값은 PENDING/USER/OPERATOR/QUARANTINED뿐이다. 다른 값이 있으면 캐스트가 실패해 마이그레이션 전체가 롤백된다.
CREATE TYPE "Role" AS ENUM ('PENDING', 'USER', 'OPERATOR', 'QUARANTINED');

ALTER TABLE "User" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "User" ALTER COLUMN "role" TYPE "Role" USING ("role"::"Role");
ALTER TABLE "User" ALTER COLUMN "role" SET DEFAULT 'USER';
