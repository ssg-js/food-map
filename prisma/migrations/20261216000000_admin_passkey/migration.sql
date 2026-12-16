-- 운영자 2단계 확인(어드민 기기 패스키). docs/features/admin-passkey.md
ALTER TABLE "Session" ADD COLUMN "adminVerifiedAt" TIMESTAMP(3),
ADD COLUMN "webauthnChallenge" TEXT,
ADD COLUMN "webauthnChallengeType" TEXT,
ADD COLUMN "webauthnChallengeAt" TIMESTAMP(3);

CREATE TABLE "AdminPasskey" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "publicKey" BYTEA NOT NULL,
    "counter" INTEGER NOT NULL,
    "transports" TEXT,
    "deviceType" TEXT NOT NULL,
    "backedUp" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),

    CONSTRAINT "AdminPasskey_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AdminPasskey_userId_idx" ON "AdminPasskey"("userId");

ALTER TABLE "AdminPasskey" ADD CONSTRAINT "AdminPasskey_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
