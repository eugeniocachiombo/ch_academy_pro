/*
  Warnings:

  - A unique constraint covering the columns `[code,school_id]` on the table `Testtype` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `code` to the `Testtype` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Testtype" ADD COLUMN     "code" TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Testtype_code_school_id_key" ON "Testtype"("code", "school_id");
