/*
  Warnings:

  - A unique constraint covering the columns `[movimentacaoId]` on the table `ReceitaLancamento` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE "ContaFixa" DROP CONSTRAINT "ContaFixa_bancoId_fkey";

-- AlterTable
ALTER TABLE "Banco" ADD COLUMN     "saldoReal" DECIMAL(12,2),
ADD COLUMN     "saldoRealEm" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "ContaFixa" ADD COLUMN     "mesReferencia" TEXT,
ALTER COLUMN "bancoId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Movimentacao" ADD COLUMN     "deletadoEm" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "ReceitaLancamento" ADD COLUMN     "deletadoEm" TIMESTAMP(3),
ADD COLUMN     "movimentacaoId" INTEGER;

-- CreateTable
CREATE TABLE "sessions" (
    "sid" VARCHAR NOT NULL,
    "sess" JSON NOT NULL,
    "expire" TIMESTAMP(6) NOT NULL,

    CONSTRAINT "session_pkey" PRIMARY KEY ("sid")
);

-- CreateIndex
CREATE INDEX "IDX_session_expire" ON "sessions"("expire");

-- CreateIndex
CREATE UNIQUE INDEX "ReceitaLancamento_movimentacaoId_key" ON "ReceitaLancamento"("movimentacaoId");

-- AddForeignKey
ALTER TABLE "ReceitaLancamento" ADD CONSTRAINT "ReceitaLancamento_movimentacaoId_fkey" FOREIGN KEY ("movimentacaoId") REFERENCES "Movimentacao"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContaFixa" ADD CONSTRAINT "ContaFixa_bancoId_fkey" FOREIGN KEY ("bancoId") REFERENCES "Banco"("id") ON DELETE SET NULL ON UPDATE CASCADE;
