/*
  Warnings:

  - A unique constraint covering the columns `[name,school_id]` on the table `Period` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[name,school_id]` on the table `Service` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[name,school_id]` on the table `Testtype` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "Group_name_key";

-- DropIndex
DROP INDEX "Period_name_key";

-- DropIndex
DROP INDEX "Service_name_key";

-- DropIndex
DROP INDEX "Testtype_name_key";

-- CreateIndex
CREATE UNIQUE INDEX "Period_name_school_id_key" ON "Period"("name", "school_id");

-- CreateIndex
CREATE UNIQUE INDEX "Service_name_school_id_key" ON "Service"("name", "school_id");

-- CreateIndex
CREATE UNIQUE INDEX "Testtype_name_school_id_key" ON "Testtype"("name", "school_id");
