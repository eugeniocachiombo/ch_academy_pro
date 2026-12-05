/*
  Warnings:

  - You are about to drop the column `periodtest_id` on the `Test` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[name,school_id,register_id,subject_id,periodstudy_id,testtype_id,year_id]` on the table `Test` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `periodstudy_id` to the `Test` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "Test" DROP CONSTRAINT "Test_periodtest_id_fkey";

-- DropIndex
DROP INDEX "Test_name_school_id_register_id_subject_id_testtype_id_peri_key";

-- AlterTable
ALTER TABLE "Test" DROP COLUMN "periodtest_id",
ADD COLUMN     "periodstudy_id" INTEGER NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Test_name_school_id_register_id_subject_id_periodstudy_id_t_key" ON "Test"("name", "school_id", "register_id", "subject_id", "periodstudy_id", "testtype_id", "year_id");

-- AddForeignKey
ALTER TABLE "Test" ADD CONSTRAINT "Test_periodstudy_id_fkey" FOREIGN KEY ("periodstudy_id") REFERENCES "Periodstudy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
