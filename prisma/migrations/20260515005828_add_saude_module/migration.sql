-- CreateEnum
CREATE TYPE "TipoRefeicao" AS ENUM ('CAFE_DA_MANHA', 'LANCHE_MANHA', 'ALMOCO', 'LANCHE_TARDE', 'JANTAR', 'CEIA');

-- CreateEnum
CREATE TYPE "LocalRefeicao" AS ENUM ('CASA', 'FORA');

-- CreateEnum
CREATE TYPE "TipoExercicio" AS ENUM ('CARDIO', 'MUSCULACAO', 'FLEXIBILIDADE', 'OUTRO');

-- AlterEnum
ALTER TYPE "OrigemContaVariavel" ADD VALUE 'REFEICAO';

-- CreateTable
CREATE TABLE "Alimento" (
    "id" SERIAL NOT NULL,
    "nome" TEXT NOT NULL,
    "calorias" DECIMAL(8,2) NOT NULL,
    "proteina" DECIMAL(7,2) NOT NULL,
    "carboidrato" DECIMAL(7,2) NOT NULL,
    "gordura" DECIMAL(7,2) NOT NULL,
    "acucar" DECIMAL(7,2),
    "gorduraSat" DECIMAL(7,2),
    "gorduraTrans" DECIMAL(7,2),
    "fibra" DECIMAL(7,2),
    "sodio" DECIMAL(8,2),
    "calcio" DECIMAL(8,2),
    "ferro" DECIMAL(8,2),
    "potassio" DECIMAL(8,2),
    "magnesio" DECIMAL(8,2),
    "zinco" DECIMAL(8,2),
    "vitaminaA" DECIMAL(8,2),
    "vitaminaC" DECIMAL(8,2),
    "vitaminaD" DECIMAL(8,2),
    "vitaminaE" DECIMAL(8,2),
    "vitaminaB6" DECIMAL(8,2),
    "vitaminaB12" DECIMAL(8,2),
    "folato" DECIMAL(8,2),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Alimento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CatalogoExercicio" (
    "id" SERIAL NOT NULL,
    "nome" TEXT NOT NULL,
    "tipo" "TipoExercicio" NOT NULL,
    "caloriasMinuto" DECIMAL(6,2),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CatalogoExercicio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MedidaCorporal" (
    "id" SERIAL NOT NULL,
    "data" TIMESTAMP(3) NOT NULL,
    "peso" DECIMAL(5,2) NOT NULL,
    "gordura" DECIMAL(5,2),
    "cintura" DECIMAL(5,1),
    "observacao" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MedidaCorporal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MetaSaude" (
    "id" SERIAL NOT NULL,
    "descricao" TEXT,
    "pesoAlvo" DECIMAL(5,2),
    "gorduraAlvo" DECIMAL(5,2),
    "massaMagraAlvo" DECIMAL(5,2),
    "caloriasAlvo" INTEGER,
    "dataInicio" TIMESTAMP(3) NOT NULL,
    "dataAlvo" TIMESTAMP(3),
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MetaSaude_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Refeicao" (
    "id" SERIAL NOT NULL,
    "data" TIMESTAMP(3) NOT NULL,
    "tipo" "TipoRefeicao" NOT NULL,
    "local" "LocalRefeicao" NOT NULL DEFAULT 'CASA',
    "observacao" TEXT,
    "contaVariavelId" INTEGER,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Refeicao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefeicaoItem" (
    "id" SERIAL NOT NULL,
    "refeicaoId" INTEGER NOT NULL,
    "alimentoId" INTEGER NOT NULL,
    "quantidade" DECIMAL(8,2) NOT NULL,
    "calorias" DECIMAL(7,2) NOT NULL,
    "proteina" DECIMAL(7,2) NOT NULL,
    "carboidrato" DECIMAL(7,2) NOT NULL,
    "gordura" DECIMAL(7,2) NOT NULL,

    CONSTRAINT "RefeicaoItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExercicioLog" (
    "id" SERIAL NOT NULL,
    "data" TIMESTAMP(3) NOT NULL,
    "exercicioId" INTEGER,
    "descricao" TEXT NOT NULL,
    "tipo" "TipoExercicio" NOT NULL,
    "duracao" INTEGER NOT NULL,
    "calorias" INTEGER NOT NULL,
    "observacao" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExercicioLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Alimento_nome_key" ON "Alimento"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "CatalogoExercicio_nome_key" ON "CatalogoExercicio"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "Refeicao_contaVariavelId_key" ON "Refeicao"("contaVariavelId");

-- AddForeignKey
ALTER TABLE "Refeicao" ADD CONSTRAINT "Refeicao_contaVariavelId_fkey" FOREIGN KEY ("contaVariavelId") REFERENCES "ContaVariavel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefeicaoItem" ADD CONSTRAINT "RefeicaoItem_refeicaoId_fkey" FOREIGN KEY ("refeicaoId") REFERENCES "Refeicao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefeicaoItem" ADD CONSTRAINT "RefeicaoItem_alimentoId_fkey" FOREIGN KEY ("alimentoId") REFERENCES "Alimento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExercicioLog" ADD CONSTRAINT "ExercicioLog_exercicioId_fkey" FOREIGN KEY ("exercicioId") REFERENCES "CatalogoExercicio"("id") ON DELETE SET NULL ON UPDATE CASCADE;
