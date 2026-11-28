/*
  Warnings:

  - A unique constraint covering the columns `[school_id,teacher_id,date,groupconfig_id,subject_id,periodstudy_id,schedule_id]` on the table `StudentPresence` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "StudentPresence_school_id_teacher_id_date_groupconfig_id_su_key";

-- AlterTable
ALTER TABLE "StudentPresence" ADD COLUMN     "periodstudy_id" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "StudentPresence_school_id_teacher_id_date_groupconfig_id_su_key" ON "StudentPresence"("school_id", "teacher_id", "date", "groupconfig_id", "subject_id", "periodstudy_id", "schedule_id");

-- AddForeignKey
ALTER TABLE "StudentPresence" ADD CONSTRAINT "StudentPresence_periodstudy_id_fkey" FOREIGN KEY ("periodstudy_id") REFERENCES "Periodstudy"("id") ON DELETE SET NULL ON UPDATE CASCADE;
