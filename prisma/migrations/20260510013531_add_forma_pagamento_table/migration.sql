/*
  Warnings:

  - You are about to drop the column `formaPagamento` on the `Compra` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Compra" DROP COLUMN "formaPagamento",
ADD COLUMN     "formaPagamentoId" INTEGER;

-- AlterTable
ALTER TABLE "ContaFixa" ADD COLUMN     "formaPagamentoId" INTEGER;

-- AlterTable
ALTER TABLE "ContaVariavel" ADD COLUMN     "formaPagamentoId" INTEGER;

-- DropEnum
DROP TYPE "FormaPagamento";

-- CreateTable
CREATE TABLE "FormaPagamento" (
    "id" SERIAL NOT NULL,
    "nome" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FormaPagamento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FormaPagamento_nome_key" ON "FormaPagamento"("nome");

-- AddForeignKey
ALTER TABLE "ContaFixa" ADD CONSTRAINT "ContaFixa_formaPagamentoId_fkey" FOREIGN KEY ("formaPagamentoId") REFERENCES "FormaPagamento"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContaVariavel" ADD CONSTRAINT "ContaVariavel_formaPagamentoId_fkey" FOREIGN KEY ("formaPagamentoId") REFERENCES "FormaPagamento"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Compra" ADD CONSTRAINT "Compra_formaPagamentoId_fkey" FOREIGN KEY ("formaPagamentoId") REFERENCES "FormaPagamento"("id") ON DELETE SET NULL ON UPDATE CASCADE;
