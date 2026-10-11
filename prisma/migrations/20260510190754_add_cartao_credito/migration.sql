-- CreateEnum
CREATE TYPE "TipoLancamentoCartao" AS ENUM ('RECORRENTE', 'PARCELADO', 'UNICO');

-- AlterTable
ALTER TABLE "ContaFixa" ADD COLUMN     "cartaoId" INTEGER;

-- CreateTable
CREATE TABLE "CartaoCredito" (
    "id" SERIAL NOT NULL,
    "nome" TEXT NOT NULL,
    "limite" DECIMAL(12,2) NOT NULL,
    "diaVencimento" INTEGER NOT NULL,
    "bancoId" INTEGER,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletadoEm" TIMESTAMP(3),

    CONSTRAINT "CartaoCredito_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LancamentoCartao" (
    "id" SERIAL NOT NULL,
    "cartaoId" INTEGER NOT NULL,
    "descricao" TEXT NOT NULL,
    "valor" DECIMAL(12,2) NOT NULL,
    "tipo" "TipoLancamentoCartao" NOT NULL,
    "totalParcelas" INTEGER,
    "mesInicio" TEXT NOT NULL,
    "categoriaId" INTEGER,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletadoEm" TIMESTAMP(3),

    CONSTRAINT "LancamentoCartao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CartaoCredito_nome_key" ON "CartaoCredito"("nome");

-- AddForeignKey
ALTER TABLE "ContaFixa" ADD CONSTRAINT "ContaFixa_cartaoId_fkey" FOREIGN KEY ("cartaoId") REFERENCES "CartaoCredito"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CartaoCredito" ADD CONSTRAINT "CartaoCredito_bancoId_fkey" FOREIGN KEY ("bancoId") REFERENCES "Banco"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LancamentoCartao" ADD CONSTRAINT "LancamentoCartao_cartaoId_fkey" FOREIGN KEY ("cartaoId") REFERENCES "CartaoCredito"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LancamentoCartao" ADD CONSTRAINT "LancamentoCartao_categoriaId_fkey" FOREIGN KEY ("categoriaId") REFERENCES "Categoria"("id") ON DELETE SET NULL ON UPDATE CASCADE;
