/*
  Warnings:

  - You are about to drop the column `register_id` on the `Test` table. All the data in the column will be lost.
  - You are about to drop the column `value` on the `Test` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[name,school_id,groupconfig_id,subject_id,periodstudy_id,testtype_id,year_id]` on the table `Test` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `groupconfig_id` to the `Test` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "Test" DROP CONSTRAINT "Test_register_id_fkey";

-- DropForeignKey
ALTER TABLE "Test" DROP CONSTRAINT "Test_school_id_fkey";

-- DropForeignKey
ALTER TABLE "Test" DROP CONSTRAINT "Test_subject_id_fkey";

-- DropIndex
DROP INDEX "Test_name_school_id_register_id_subject_id_periodstudy_id_t_key";

-- AlterTable
ALTER TABLE "Test" DROP COLUMN "register_id",
DROP COLUMN "value",
ADD COLUMN     "created_by" INTEGER,
ADD COLUMN     "date" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "groupconfig_id" INTEGER NOT NULL,
ADD COLUMN     "max_value" DECIMAL(65,30),
ADD COLUMN     "registerId" INTEGER,
ALTER COLUMN "school_id" DROP NOT NULL;

-- CreateTable
CREATE TABLE "TestList" (
    "id" SERIAL NOT NULL,
    "test_id" INTEGER NOT NULL,
    "student_id" INTEGER NOT NULL,
    "score" DECIMAL(65,30) NOT NULL,
    "school_id" INTEGER,
    "createdAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3),

    CONSTRAINT "TestList_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TestList_test_id_student_id_key" ON "TestList"("test_id", "student_id");

-- CreateIndex
CREATE UNIQUE INDEX "Test_name_school_id_groupconfig_id_subject_id_periodstudy_i_key" ON "Test"("name", "school_id", "groupconfig_id", "subject_id", "periodstudy_id", "testtype_id", "year_id");

-- AddForeignKey
ALTER TABLE "Test" ADD CONSTRAINT "Test_groupconfig_id_fkey" FOREIGN KEY ("groupconfig_id") REFERENCES "Groupconfig"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Test" ADD CONSTRAINT "Test_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "Subject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Test" ADD CONSTRAINT "Test_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "School"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Test" ADD CONSTRAINT "Test_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Test" ADD CONSTRAINT "Test_registerId_fkey" FOREIGN KEY ("registerId") REFERENCES "Register"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TestList" ADD CONSTRAINT "TestList_test_id_fkey" FOREIGN KEY ("test_id") REFERENCES "Test"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TestList" ADD CONSTRAINT "TestList_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TestList" ADD CONSTRAINT "TestList_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "School"("id") ON DELETE SET NULL ON UPDATE CASCADE;
