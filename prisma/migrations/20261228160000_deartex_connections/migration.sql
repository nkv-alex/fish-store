CREATE TABLE "DeartexConnection" (
    "id" TEXT NOT NULL,
    "ip" TEXT NOT NULL,
    "label" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeartexConnection_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DeartexConnection_ip_key" ON "DeartexConnection"("ip");
CREATE INDEX "DeartexConnection_isActive_idx" ON "DeartexConnection"("isActive");
