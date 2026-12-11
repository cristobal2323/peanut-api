-- TrufaNet: huellas de trufa como vectores (pgvector)
CREATE EXTENSION IF NOT EXISTS vector;

-- CreateTable
CREATE TABLE "NosePrint" (
    "id" TEXT NOT NULL,
    "dogId" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "embedding" vector(512) NOT NULL,
    "modelVersion" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NosePrint_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NosePrint_dogId_idx" ON "NosePrint"("dogId");

-- CreateIndex
CREATE INDEX "NosePrint_modelVersion_idx" ON "NosePrint"("modelVersion");

-- AddForeignKey
ALTER TABLE "NosePrint" ADD CONSTRAINT "NosePrint_dogId_fkey" FOREIGN KEY ("dogId") REFERENCES "Dog"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Supabase expone el esquema public por su API: sin RLS la tabla seria legible con la clave publica.
-- El backend se conecta como dueno de la tabla, asi que no le afecta.
ALTER TABLE "NosePrint" ENABLE ROW LEVEL SECURITY;
