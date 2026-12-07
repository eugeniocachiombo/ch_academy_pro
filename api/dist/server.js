// server.ts
import "dotenv/config";
import express from "express";
import cors from "cors";

// services/user.service.ts
import bcrypt2 from "bcrypt";

// services/crypto.service.ts
import CryptoJS from "crypto-js";
var CRYPTO_SECRET_KEY = String(process.env.CRYPTO_SECRET_KEY || "secret");
var CryptoService = class {
  encryptId(text) {
    const encryptedText = CryptoJS.AES.encrypt(String(text), CRYPTO_SECRET_KEY).toString();
    return encodeURIComponent(encryptedText);
  }
  decryptId(text) {
    const safeText = decodeURIComponent(text);
    const bytes = CryptoJS.AES.decrypt(safeText, CRYPTO_SECRET_KEY);
    const decryptedText = bytes.toString(CryptoJS.enc.Utf8);
    return Number(decryptedText) || 0;
  }
};
var crypto_service_default = new CryptoService();

// repository/base/crud.errors.ts
var CrudError = class extends Error {
  constructor(code, message) {
    super(message || code);
    this.code = code;
    this.name = "CrudError";
  }
  code;
};

// services/base.service.ts
var BaseService = class {
  constructor(repository, defaultModel, schemas, options = {}) {
    this.repository = repository;
    this.defaultModel = defaultModel;
    this.schemas = schemas;
    this.options = options;
  }
  repository;
  defaultModel;
  schemas;
  options;
  getModel(model) {
    const activeModel = model || this.defaultModel;
    if (!activeModel) throw new CrudError("INVALID_MODEL", "Nenhum modelo Prisma foi especificado.");
    return activeModel;
  }
  parseId(id) {
    const rawId = typeof id === "string" && id.length > 20 ? crypto_service_default.decryptId(id) : id;
    return typeof rawId === "number" ? rawId : /^\d+$/.test(String(rawId)) ? Number(rawId) : rawId;
  }
  mode(m) {
    const specific = this.options.modes?.[m];
    if (specific) return specific;
    if (m === this.defaultModel) return this.options.tenant ?? "scoped";
    return "scoped";
  }
  requireSchool(ctx) {
    if (ctx.schoolId === void 0 || ctx.schoolId === null) throw new CrudError("SCHOOL_REQUIRED");
    return ctx.schoolId;
  }
  readScope(m, ctx, where = {}) {
    if (ctx.isSuperAdmin) return where;
    const mode = this.mode(m);
    if (mode === "global") return where;
    const schoolId = this.requireSchool(ctx);
    if (mode === "scoped") return { AND: [where, { school_id: schoolId }] };
    return { AND: [where, { OR: [{ school_id: schoolId }, { school_id: null }] }] };
  }
  writeScope(m, ctx, where = {}) {
    if (ctx.isSuperAdmin) return where;
    if (this.mode(m) === "global") throw new CrudError("FORBIDDEN");
    return { AND: [where, { school_id: this.requireSchool(ctx) }] };
  }
  prepareData(m, ctx, data, isCreate, internal = false) {
    const mode = this.mode(m);
    const { school_id: fromClient, ...rest } = data ?? {};
    if (mode === "global") {
      if (!ctx.isSuperAdmin && !internal) throw new CrudError("FORBIDDEN");
      return rest;
    }
    if (!isCreate) return rest;
    if (ctx.isSuperAdmin) {
      const target = fromClient !== void 0 ? fromClient : ctx.schoolId ?? null;
      if (mode === "scoped" && target === null) throw new CrudError("SCHOOL_REQUIRED");
      return { ...rest, school_id: target };
    }
    return { ...rest, school_id: this.requireSchool(ctx) };
  }
  async beforeCreate(data, _ctx) {
    return data;
  }
  async beforeUpdate(data, _ctx) {
    return data;
  }
  async create(ctx, data, model, customSchema) {
    const m = this.getModel(model);
    const schema = customSchema || this.schemas?.create;
    let validated = schema ? await schema.parseAsync(data) : data;
    validated = await this.beforeCreate(validated, ctx);
    const preparedData = this.prepareData(m, ctx, validated, true);
    return await this.repository.create({ data: preparedData }, m);
  }
  async list(ctx, options = {}, model) {
    const m = this.getModel(model);
    const { where, orderBy, include, select } = options;
    const defaultInclude = this.defaultModel === m ? this.options.include : void 0;
    return await this.repository.findMany({
      where: this.readScope(m, ctx, where),
      ...orderBy && { orderBy },
      ...(include || defaultInclude) && { include: { ...defaultInclude, ...include } },
      ...select && { select }
    }, m);
  }
  async find(ctx, id, options = {}, model) {
    const m = this.getModel(model);
    const parsedId = this.parseId(id);
    const item = await this.repository.findFirst({
      where: this.readScope(m, ctx, { id: parsedId }),
      ...options.include && { include: options.include },
      ...options.select && { select: options.select }
    }, m);
    if (!item) throw new CrudError("NOT_FOUND");
    return item;
  }
  async update(ctx, id, data, model, customSchema) {
    const m = this.getModel(model);
    const parsedId = this.parseId(id);
    const found = await this.repository.findFirst({
      where: this.writeScope(m, ctx, { id: parsedId }),
      select: { id: true }
    }, m);
    if (!found) throw new CrudError("NOT_FOUND");
    const schema = customSchema || this.schemas?.update;
    let validated = schema ? await schema.parseAsync(data) : data;
    validated = await this.beforeUpdate(validated, ctx);
    const preparedData = this.prepareData(m, ctx, validated, false);
    return await this.repository.update({
      where: { id: parsedId },
      data: preparedData
    }, m);
  }
  async remove(ctx, id, model) {
    const m = this.getModel(model);
    const parsedId = this.parseId(id);
    const found = await this.repository.findFirst({
      where: this.writeScope(m, ctx, { id: parsedId }),
      select: { id: true }
    }, m);
    if (!found) throw new CrudError("NOT_FOUND");
    return await this.repository.delete({ where: { id: parsedId } }, m);
  }
};

// lib/prisma.ts
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";

// generated/prisma/client.ts
import * as path from "node:path";
import { fileURLToPath } from "node:url";

// generated/prisma/internal/class.ts
import * as runtime from "@prisma/client/runtime/client";
var config = {
  "previewFeatures": [],
  "clientVersion": "7.9.1",
  "engineVersion": "e922089b7d7502aff4249d5da3420f6fa55fc6ad",
  "activeProvider": "postgresql",
  "inlineSchema": 'model Class {\n  id   Int    @id @default(autoincrement())\n  name String @unique\n\n  school_id Int?\n  school    School?  @relation(fields: [school_id], references: [id])\n  editable  Boolean? @default(true)\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n\n  groupconfigs   Groupconfig[]\n  class_subjects ClassSubject[]\n  classcourses   Classcourse[]\n  serviceprices  Serviceprice[]\n}\n\nmodel ClassSubject {\n  id         Int  @id @default(autoincrement())\n  subject_id Int\n  class_id   Int\n  school_id  Int?\n\n  subject Subject @relation(fields: [subject_id], references: [id], onDelete: Cascade)\n  class   Class   @relation(fields: [class_id], references: [id], onDelete: Cascade)\n  school  School? @relation(fields: [school_id], references: [id])\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n\n  @@unique([subject_id, class_id, school_id])\n}\n\nmodel Classcourse {\n  id        Int @id @default(autoincrement())\n  course_id Int\n  class_id  Int\n\n  school_id Int?\n\n  school School? @relation(fields: [school_id], references: [id])\n  course Course  @relation(fields: [course_id], references: [id], onDelete: Cascade)\n  class  Class   @relation(fields: [class_id], references: [id], onDelete: Cascade)\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n\n  @@unique([course_id, class_id, school_id])\n}\n\nmodel Course {\n  id          Int      @id @default(autoincrement())\n  name        String   @unique\n  code        String   @unique\n  description String?\n  editable    Boolean? @default(true)\n\n  school_id Int?\n  school    School? @relation(fields: [school_id], references: [id])\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n\n  groupconfigs  Groupconfig[]\n  classcourses  Classcourse[]\n  serviceprices Serviceprice[]\n}\n\nmodel Degree {\n  id       Int      @id @default(autoincrement())\n  name     String   @unique\n  editable Boolean? @default(true)\n\n  school_id Int?\n  school    School? @relation(fields: [school_id], references: [id])\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n\n  teachers Teacher[]\n}\n\nmodel Department {\n  id   Int    @id @default(autoincrement())\n  name String\n\n  school_id Int?\n  school    School?  @relation(fields: [school_id], references: [id])\n  editable  Boolean? @default(true)\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n\n  positions Position[]\n  employees Employee[]\n}\n\nmodel Employee {\n  id Int @id @default(autoincrement())\n\n  person_id Int\n  person    Person @relation(fields: [person_id], references: [id])\n\n  department_id Int?\n  department    Department? @relation(fields: [department_id], references: [id])\n\n  position_id Int?\n  position    Position? @relation(fields: [position_id], references: [id])\n\n  school_id Int?\n  school    School? @relation(fields: [school_id], references: [id])\n\n  createdAt         DateTime?          @default(now())\n  updatedAt         DateTime?          @updatedAt\n  employeePositions EmployeePosition[]\n}\n\nmodel EmployeePosition {\n  id Int @id @default(autoincrement())\n\n  employee_id Int\n  employee    Employee @relation(fields: [employee_id], references: [id], onDelete: Cascade)\n\n  position_id Int\n  position    Position @relation(fields: [position_id], references: [id])\n\n  is_primary Boolean   @default(false)\n  active     Boolean   @default(true)\n  start_date DateTime? @default(now())\n  end_date   DateTime?\n\n  school_id Int?\n  school    School? @relation(fields: [school_id], references: [id])\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n\n  @@unique([employee_id, position_id])\n}\n\nmodel Group {\n  id   Int    @id @default(autoincrement())\n  name String\n\n  school_id Int?\n  school    School? @relation(fields: [school_id], references: [id])\n\n  createdAt    DateTime?     @default(now())\n  updatedAt    DateTime?     @updatedAt\n  groupconfigs Groupconfig[]\n\n  @@unique([name, school_id])\n}\n\nmodel Groupconfig {\n  id             Int    @id @default(autoincrement())\n  name           String\n  total_slots    Int    @default(0)\n  total_enrolled Int    @default(0)\n  group_id       Int\n  year_id        Int\n  course_id      Int?\n  class_id       Int\n  period_id      Int\n  room_id        Int\n  school_id      Int?\n\n  group  Group   @relation(fields: [group_id], references: [id], onDelete: Cascade)\n  year   Year    @relation(fields: [year_id], references: [id], onDelete: Cascade)\n  course Course? @relation(fields: [course_id], references: [id], onDelete: Cascade)\n  class  Class   @relation(fields: [class_id], references: [id], onDelete: Cascade)\n  period Period  @relation(fields: [period_id], references: [id], onDelete: Cascade)\n  room   Room    @relation(fields: [room_id], references: [id], onDelete: Cascade)\n  school School? @relation(fields: [school_id], references: [id])\n\n  createdAt         DateTime?          @default(now())\n  updatedAt         DateTime?          @updatedAt\n  registers         Register[]\n  teacherocupations Teacherocupation[]\n  schedules         Schedule[]\n  studentPresences  StudentPresence[]\n  tests             Test[]\n\n  @@unique([year_id, course_id, class_id, period_id, room_id])\n}\n\nmodel Municipality {\n  id          Int       @id @default(autoincrement())\n  name        String\n  province_id Int\n  createdAt   DateTime  @default(now())\n  updatedAt   DateTime? @updatedAt\n\n  province Province  @relation(fields: [province_id], references: [id], onDelete: Cascade)\n  schools  School[]\n  students Student[]\n}\n\nmodel Parent {\n  id        Int     @id @default(autoincrement())\n  fullname  String\n  phone     String\n  phonealt  String?\n  ocupation String?\n  user_id   Int     @unique\n\n  school_id Int?\n  school    School? @relation(fields: [school_id], references: [id])\n\n  user User @relation(fields: [user_id], references: [id], onDelete: Cascade)\n\n  createdAt      DateTime?       @default(now())\n  updatedAt      DateTime?       @updatedAt\n  studentparents Studentparent[]\n}\n\nenum ServicePriceStatus {\n  PENDING\n  PAID\n  LATE\n}\n\nmodel Payment {\n  id        Int @id @default(autoincrement())\n  refnumber Int @unique @default(autoincrement())\n\n  register_id     Int\n  serviceprice_id Int\n  paymethod_id    Int\n\n  month    String\n  value    Decimal\n  taxlimit Decimal\n  descount Int\n  tax      Int\n  total    Decimal\n\n  school_id Int?\n  status    ServicePriceStatus @default(PENDING)\n\n  register     Register     @relation(fields: [register_id], references: [id])\n  serviceprice Serviceprice @relation(fields: [serviceprice_id], references: [id])\n  paymethod    Paymethod    @relation(fields: [paymethod_id], references: [id])\n  school       School?      @relation(fields: [school_id], references: [id])\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n\n  @@unique([register_id, serviceprice_id, month, school_id])\n}\n\nmodel Paymethod {\n  id   Int    @id @default(autoincrement())\n  name String @unique\n\n  school_id Int?\n  school    School? @relation(fields: [school_id], references: [id])\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n  payments  Payment[]\n}\n\nmodel Period {\n  id          Int     @id @default(autoincrement())\n  name        String\n  description String?\n  starthour   String?\n  endhour     String?\n\n  school_id Int?\n  school    School? @relation(fields: [school_id], references: [id])\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n\n  groupconfigs Groupconfig[]\n\n  @@unique([name, school_id])\n}\n\nmodel Periodstudy {\n  id        Int      @id @default(autoincrement())\n  name      String\n  editable  Boolean? @default(true)\n  isCurrent Boolean  @default(false)\n\n  school_id Int?\n  school    School? @relation(fields: [school_id], references: [id])\n\n  createdAt        DateTime?         @default(now())\n  updatedAt        DateTime?         @updatedAt\n  periodtests      Periodtest[]\n  studentPresences StudentPresence[]\n  tests            Test[]\n\n  @@unique([name, school_id])\n}\n\nmodel Periodtest {\n  id             Int       @id @default(autoincrement())\n  name           String\n  school_id      Int?\n  year_id        Int\n  periodstudy_id Int\n  startdate      DateTime\n  enddate        DateTime?\n  testtype_id    Int?\n\n  school      School?     @relation(fields: [school_id], references: [id])\n  year        Year        @relation(fields: [year_id], references: [id])\n  testtype    Testtype?   @relation(fields: [testtype_id], references: [id])\n  periodstudy Periodstudy @relation(fields: [periodstudy_id], references: [id])\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n\n  @@unique([name, school_id, year_id])\n}\n\nmodel Permition {\n  id          Int      @id @default(autoincrement())\n  name        String   @unique\n  description String?\n  editable    Boolean? @default(true)\n\n  school_id Int?\n  school    School? @relation(fields: [school_id], references: [id])\n\n  createdAt      DateTime?       @default(now())\n  updatedAt      DateTime?       @updatedAt\n  rolePermitions RolePermition[]\n}\n\nmodel Person {\n  id                Int      @id @default(autoincrement())\n  firstname         String\n  middlename        String?\n  lastname          String\n  birthday          DateTime @db.Date()\n  gender            String\n  bi_number         String\n  nif               String?\n  phone             String?\n  alternative_phone String?\n  email             String?  @unique\n  province          String?\n  municipality      String?\n  neighborhood      String?\n  street            String?\n  house_number      String?\n\n  users User[]\n\n  createdAt DateTime?  @default(now())\n  updatedAt DateTime?  @updatedAt\n  employees Employee[]\n}\n\nmodel Position {\n  id   Int    @id @default(autoincrement())\n  name String\n\n  department_id Int?\n  department    Department? @relation(fields: [department_id], references: [id])\n\n  school_id Int?\n  school    School?  @relation(fields: [school_id], references: [id])\n  editable  Boolean? @default(true)\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n\n  employees         Employee[]\n  employeePositions EmployeePosition[]\n}\n\nenum PresenceStatus {\n  PRESENT\n  ABSENT\n  JUSTIFICATED\n}\n\nmodel Presence {\n  id          Int      @id @default(autoincrement())\n  name        String?\n  school_id   Int?\n  register_id Int\n  subject_id  Int\n  date        DateTime\n\n  status PresenceStatus @default(PRESENT)\n\n  school   School?  @relation(fields: [school_id], references: [id])\n  register Register @relation(fields: [register_id], references: [id])\n  subject  Subject  @relation(fields: [subject_id], references: [id])\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n\n  @@unique([register_id, subject_id, date])\n}\n\nmodel Province {\n  id        Int       @id @default(autoincrement())\n  name      String\n  createdAt DateTime  @default(now()) @map("created_at")\n  updatedAt DateTime? @updatedAt @map("updated_at")\n\n  municipalities Municipality[]\n  schools        School[]\n  students       Student[]\n}\n\nenum RegisterStatus {\n  ACTIVE\n  TRANSFER\n  GIVEUP\n  CONCLUD\n  CANCELED\n}\n\nmodel Register {\n  id             Int            @id @default(autoincrement())\n  registnum      Int            @unique @default(autoincrement())\n  student_id     Int\n  groupconfig_id Int\n  year_id        Int\n  date           DateTime?\n  status         RegisterStatus @default(ACTIVE)\n  school_id      Int?\n\n  year        Year        @relation(fields: [year_id], references: [id], onDelete: Cascade)\n  student     Student     @relation(fields: [student_id], references: [id], onDelete: Cascade)\n  groupconfig Groupconfig @relation(fields: [groupconfig_id], references: [id], onDelete: Cascade)\n  school      School?     @relation(fields: [school_id], references: [id])\n\n  createdAt DateTime?  @default(now())\n  updatedAt DateTime?  @updatedAt\n  presences Presence[]\n  tests     Test[]\n  payments  Payment[]\n\n  @@unique([year_id, student_id, groupconfig_id])\n}\n\nmodel Role {\n  id          Int      @id @default(autoincrement())\n  name        String   @unique\n  description String?\n  school_id   Int?\n  editable    Boolean? @default(true)\n\n  school School? @relation(fields: [school_id], references: [id])\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n\n  userRoles      UserRole[]\n  rolePermitions RolePermition[]\n}\n\nmodel RolePermition {\n  id           Int       @id @default(autoincrement())\n  role_id      Int\n  role         Role      @relation(fields: [role_id], references: [id], onDelete: Cascade)\n  editable     Boolean?  @default(true)\n  permition_id Int\n  permition    Permition @relation(fields: [permition_id], references: [id], onDelete: Cascade)\n\n  school_id Int?\n  school    School? @relation(fields: [school_id], references: [id])\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n\n  @@unique([role_id, permition_id, school_id])\n}\n\nmodel Room {\n  id        Int     @id @default(autoincrement())\n  name      String\n  school_id Int?\n  school    School? @relation(fields: [school_id], references: [id])\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n\n  groupconfigs Groupconfig[]\n\n  @@unique([name, school_id])\n}\n\nmodel Schedule {\n  id             Int       @id @default(autoincrement())\n  groupconfig_id Int\n  subject_id     Int\n  teacher_id     Int\n  year_id        Int\n  day_of_week    DayOfWeek\n  start_time     String\n  end_time       String\n  school_id      Int?\n\n  groupconfig Groupconfig @relation(fields: [groupconfig_id], references: [id], onDelete: Cascade)\n  subject     Subject     @relation(fields: [subject_id], references: [id], onDelete: Cascade)\n  teacher     Teacher     @relation(fields: [teacher_id], references: [id], onDelete: Cascade)\n  year        Year        @relation(fields: [year_id], references: [id], onDelete: Cascade)\n  school      School?     @relation(fields: [school_id], references: [id])\n\n  createdAt        DateTime?         @default(now())\n  updatedAt        DateTime?         @updatedAt\n  studentPresences StudentPresence[]\n\n  @@unique([groupconfig_id, year_id, day_of_week, start_time])\n}\n\nenum DayOfWeek {\n  MONDAY\n  TUESDAY\n  WEDNESDAY\n  THURSDAY\n  FRIDAY\n  SATURDAY\n}\n\ngenerator client {\n  provider = "prisma-client"\n  output   = "../generated/prisma"\n}\n\ndatasource db {\n  provider = "postgresql"\n}\n\nmodel School {\n  id                Int       @id @default(autoincrement())\n  name              String    @unique\n  republic          String?\n  minister          String?\n  fullname          String?\n  registed_by       Int?\n  nif               String?\n  alternative_phone String?\n  email             String?\n  province_id       Int?\n  municipality_id   Int?\n  created_at        DateTime  @default(now())\n  updated_at        DateTime? @updatedAt\n\n  municipality         Municipality?         @relation(fields: [municipalityId], references: [id])\n  municipalityId       Int?\n  province             Province?             @relation(fields: [provinceId], references: [id])\n  provinceId           Int?\n  classcourses         Classcourse[]\n  courses              Course[]\n  groups               Group[]\n  groupconfigs         Groupconfig[]\n  parents              Parent[]\n  periods              Period[]\n  permitions           Permition[]\n  registers            Register[]\n  roles                Role[]\n  rooms                Room[]\n  students             Student[]\n  studentparents       Studentparent[]\n  class_subjects       ClassSubject[]\n  teachers             Teacher[]\n  teacherocupations    Teacherocupation[]\n  users                User[]\n  userRoles            UserRole[]\n  years                Year[]\n  periodstudies        Periodstudy[]\n  periodtests          Periodtest[]\n  presences            Presence[]\n  tests                Test[]\n  testtypes            Testtype[]\n  payments             Payment[]\n  paymethods           Paymethod[]\n  services             Service[]\n  serviceprices        Serviceprice[]\n  rolePermitions       RolePermition[]\n  classes              Class[]\n  degrees              Degree[]\n  subjects             Subject[]\n  schedules            Schedule[]\n  departments          Department[]\n  employees            Employee[]\n  positions            Position[]\n  employeePositions    EmployeePosition[]\n  studentPresences     StudentPresence[]\n  studentPresenceLists StudentPresenceList[]\n  testLists            TestList[]\n}\n\nmodel Service {\n  id   Int    @id @default(autoincrement())\n  name String\n\n  school_id Int?\n  school    School? @relation(fields: [school_id], references: [id])\n\n  createdAt     DateTime?      @default(now())\n  updatedAt     DateTime?      @updatedAt\n  serviceprices Serviceprice[]\n\n  @@unique([name, school_id])\n}\n\nmodel Serviceprice {\n  id         Int     @id @default(autoincrement())\n  school_id  Int?\n  year_id    Int\n  service_id Int\n  course_id  Int\n  class_id   Int\n  value      Decimal\n\n  school  School? @relation(fields: [school_id], references: [id])\n  year    Year    @relation(fields: [year_id], references: [id])\n  service Service @relation(fields: [service_id], references: [id])\n  course  Course  @relation(fields: [course_id], references: [id])\n  class   Class   @relation(fields: [class_id], references: [id])\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n  payments  Payment[]\n\n  @@unique([school_id, year_id, service_id, course_id, class_id])\n}\n\nmodel Student {\n  id              Int             @id @default(autoincrement())\n  processnum      String          @unique\n  user_id         Int             @unique\n  user            User            @relation(fields: [user_id], references: [id], onDelete: Cascade)\n  province_id     String?\n  municipality_id String?\n  address         String?\n  fathername      String?\n  mothername      String?\n  phone           String?\n  origin_school   String?\n  createdAt       DateTime?       @default(now())\n  updatedAt       DateTime?       @updatedAt\n  municipality    Municipality?   @relation(fields: [municipalityId], references: [id])\n  municipalityId  Int?\n  province        Province?       @relation(fields: [provinceId], references: [id])\n  provinceId      Int?\n  studentparents  Studentparent[]\n  registers       Register[]\n\n  school_id            Int?\n  school               School?               @relation(fields: [school_id], references: [id])\n  studentPresenceLists StudentPresenceList[]\n  testLists            TestList[]\n}\n\nmodel StudentPresence {\n  id             Int       @id @default(autoincrement())\n  date           DateTime? @default(now())\n  groupconfig_id Int\n  teacher_id     Int\n  subject_id     Int\n  periodstudy_id Int?\n  schedule_id    Int?\n  school_id      Int?\n  created_by     Int?\n\n  groupconfig Groupconfig  @relation(fields: [groupconfig_id], references: [id], onDelete: Cascade)\n  teacher     Teacher      @relation(fields: [teacher_id], references: [id], onDelete: Cascade)\n  subject     Subject      @relation(fields: [subject_id], references: [id], onDelete: Cascade)\n  periodstudy Periodstudy? @relation(fields: [periodstudy_id], references: [id], onDelete: SetNull)\n  schedule    Schedule?    @relation(fields: [schedule_id], references: [id], onDelete: SetNull)\n  school      School?      @relation(fields: [school_id], references: [id])\n  author      User?        @relation("StudentPresenceAuthor", fields: [created_by], references: [id], onDelete: SetNull)\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n\n  student_presence_lists StudentPresenceList[]\n\n  @@unique([school_id, teacher_id, date, groupconfig_id, subject_id, periodstudy_id, schedule_id])\n}\n\nmodel StudentPresenceList {\n  id                  Int            @id @default(autoincrement())\n  student_presence_id Int\n  student_id          Int\n  status              PresenceStatus @default(PRESENT)\n  school_id           Int?\n\n  student_presence StudentPresence @relation(fields: [student_presence_id], references: [id], onDelete: Cascade)\n  student          Student         @relation(fields: [student_id], references: [id], onDelete: Cascade)\n  school           School?         @relation(fields: [school_id], references: [id])\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n\n  @@unique([student_presence_id, student_id])\n}\n\nmodel Studentparent {\n  id         Int  @id @default(autoincrement())\n  student_id Int\n  parent_id  Int\n  school_id  Int?\n\n  student Student @relation(fields: [student_id], references: [id], onDelete: Cascade)\n  parent  Parent  @relation(fields: [parent_id], references: [id], onDelete: Cascade)\n  school  School? @relation(fields: [school_id], references: [id])\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n\n  @@unique([student_id, parent_id, school_id])\n}\n\nmodel Subject {\n  id          Int      @id @default(autoincrement())\n  code        String\n  name        String\n  description String?\n  editable    Boolean? @default(true)\n\n  school_id Int?\n  school    School? @relation(fields: [school_id], references: [id])\n\n  createdAt DateTime @default(now())\n  updatedAt DateTime @updatedAt\n\n  teacherocupations Teacherocupation[]\n  class_subjects    ClassSubject[]\n  presences         Presence[]\n  tests             Test[]\n  schedules         Schedule[]\n  studentPresences  StudentPresence[]\n\n  @@unique([name, school_id])\n  @@unique([code, school_id])\n}\n\nmodel Teacher {\n  id         Int     @id @default(autoincrement())\n  codenumber String\n  user_id    Int     @unique\n  degree_id  Int\n  specialty  String?\n  school_id  Int?\n\n  user   User    @relation(fields: [user_id], references: [id], onDelete: Cascade)\n  degree Degree  @relation(fields: [degree_id], references: [id], onDelete: Cascade)\n  school School? @relation(fields: [school_id], references: [id])\n\n  createdAt         DateTime?          @default(now())\n  updatedAt         DateTime?          @updatedAt\n  teacherocupations Teacherocupation[]\n  schedules         Schedule[]\n  studentPresences  StudentPresence[]\n}\n\nmodel Teacherocupation {\n  id             Int  @id @default(autoincrement())\n  teacher_id     Int\n  subject_id     Int\n  year_id        Int\n  groupconfig_id Int\n  school_id      Int?\n\n  teacher     Teacher     @relation(fields: [teacher_id], references: [id], onDelete: Cascade)\n  subject     Subject     @relation(fields: [subject_id], references: [id], onDelete: Cascade)\n  year        Year        @relation(fields: [year_id], references: [id], onDelete: Cascade)\n  groupconfig Groupconfig @relation(fields: [groupconfig_id], references: [id], onDelete: SetNull)\n  school      School?     @relation(fields: [school_id], references: [id])\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n\n  @@unique([teacher_id, subject_id, year_id, groupconfig_id])\n}\n\nmodel Test {\n  id             Int       @id @default(autoincrement())\n  name           String\n  date           DateTime? @default(now())\n  max_value      Decimal?\n  groupconfig_id Int\n  subject_id     Int\n  testtype_id    Int\n  periodstudy_id Int\n  year_id        Int\n  school_id      Int?\n  created_by     Int?\n\n  groupconfig Groupconfig @relation(fields: [groupconfig_id], references: [id], onDelete: Cascade)\n  subject     Subject     @relation(fields: [subject_id], references: [id], onDelete: Cascade)\n  testtype    Testtype    @relation(fields: [testtype_id], references: [id])\n  periodstudy Periodstudy @relation(fields: [periodstudy_id], references: [id])\n  year        Year        @relation(fields: [year_id], references: [id])\n  school      School?     @relation(fields: [school_id], references: [id])\n  author      User?       @relation(fields: [created_by], references: [id])\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n\n  test_lists TestList[]\n  register   Register?  @relation(fields: [registerId], references: [id])\n  registerId Int?\n\n  @@unique([name, school_id, groupconfig_id, subject_id, periodstudy_id, testtype_id, year_id])\n}\n\nmodel TestList {\n  id         Int     @id @default(autoincrement())\n  test_id    Int\n  student_id Int\n  score      Decimal\n  school_id  Int?\n\n  test    Test    @relation(fields: [test_id], references: [id], onDelete: Cascade)\n  student Student @relation(fields: [student_id], references: [id], onDelete: Cascade)\n  school  School? @relation(fields: [school_id], references: [id])\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n\n  @@unique([test_id, student_id])\n}\n\nmodel Testtype {\n  id        Int      @id @default(autoincrement())\n  code      String\n  name      String\n  school_id Int?\n  editable  Boolean? @default(true)\n\n  school      School?      @relation(fields: [school_id], references: [id])\n  periodtests Periodtest[]\n  tests       Test[]\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n\n  @@unique([name, school_id])\n  @@unique([code, school_id])\n}\n\nenum UserStatus {\n  ACTIVE\n  INDEBT\n  GIVEUP\n  BLOCKED\n}\n\nmodel User {\n  id        Int        @id @default(autoincrement())\n  name      String\n  username  String     @unique @default("empty")\n  email     String?\n  password  String     @default("empty")\n  status    UserStatus @default(ACTIVE)\n  person_id Int?\n  school_id Int?\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n\n  person                    Person?           @relation(fields: [person_id], references: [id], onDelete: Cascade)\n  studentschool             School?           @relation(fields: [school_id], references: [id])\n  userRoles                 UserRole[]\n  student                   Student?\n  parent                    Parent?\n  teacher                   Teacher?\n  student_presences_created StudentPresence[] @relation("StudentPresenceAuthor")\n  tests                     Test[]\n}\n\nmodel UserRole {\n  id        Int      @id @default(autoincrement())\n  user_id   Int\n  role_id   Int\n  school_id Int?\n  editable  Boolean? @default(true)\n\n  user   User    @relation(fields: [user_id], references: [id], onDelete: Cascade)\n  role   Role    @relation(fields: [role_id], references: [id], onDelete: Cascade)\n  school School? @relation(fields: [school_id], references: [id])\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n\n  @@unique([user_id, role_id, school_id])\n}\n\nmodel Year {\n  id        Int       @id @default(autoincrement())\n  name      String\n  startdate DateTime?\n  enddate   DateTime?\n  isCurrent Boolean   @default(false)\n  school_id Int?\n\n  school School? @relation(fields: [school_id], references: [id])\n\n  createdAt DateTime? @default(now())\n  updatedAt DateTime? @updatedAt\n\n  groupconfigs      Groupconfig[]\n  registers         Register[]\n  teacherocupations Teacherocupation[]\n  periodtests       Periodtest[]\n  serviceprices     Serviceprice[]\n  tests             Test[]\n  schedules         Schedule[]\n\n  @@unique([name, school_id])\n}\n',
  "runtimeDataModel": {
    "models": {},
    "enums": {},
    "types": {}
  },
  "parameterizationSchema": {
    "strings": [],
    "graph": ""
  }
};
config.runtimeDataModel = JSON.parse('{"models":{"Class":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"name","kind":"scalar","type":"String"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"school","kind":"object","type":"School","relationName":"ClassToSchool"},{"name":"editable","kind":"scalar","type":"Boolean"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"groupconfigs","kind":"object","type":"Groupconfig","relationName":"ClassToGroupconfig"},{"name":"class_subjects","kind":"object","type":"ClassSubject","relationName":"ClassToClassSubject"},{"name":"classcourses","kind":"object","type":"Classcourse","relationName":"ClassToClasscourse"},{"name":"serviceprices","kind":"object","type":"Serviceprice","relationName":"ClassToServiceprice"}],"dbName":null},"ClassSubject":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"subject_id","kind":"scalar","type":"Int"},{"name":"class_id","kind":"scalar","type":"Int"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"subject","kind":"object","type":"Subject","relationName":"ClassSubjectToSubject"},{"name":"class","kind":"object","type":"Class","relationName":"ClassToClassSubject"},{"name":"school","kind":"object","type":"School","relationName":"ClassSubjectToSchool"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"}],"dbName":null},"Classcourse":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"course_id","kind":"scalar","type":"Int"},{"name":"class_id","kind":"scalar","type":"Int"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"school","kind":"object","type":"School","relationName":"ClasscourseToSchool"},{"name":"course","kind":"object","type":"Course","relationName":"ClasscourseToCourse"},{"name":"class","kind":"object","type":"Class","relationName":"ClassToClasscourse"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"}],"dbName":null},"Course":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"name","kind":"scalar","type":"String"},{"name":"code","kind":"scalar","type":"String"},{"name":"description","kind":"scalar","type":"String"},{"name":"editable","kind":"scalar","type":"Boolean"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"school","kind":"object","type":"School","relationName":"CourseToSchool"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"groupconfigs","kind":"object","type":"Groupconfig","relationName":"CourseToGroupconfig"},{"name":"classcourses","kind":"object","type":"Classcourse","relationName":"ClasscourseToCourse"},{"name":"serviceprices","kind":"object","type":"Serviceprice","relationName":"CourseToServiceprice"}],"dbName":null},"Degree":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"name","kind":"scalar","type":"String"},{"name":"editable","kind":"scalar","type":"Boolean"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"school","kind":"object","type":"School","relationName":"DegreeToSchool"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"teachers","kind":"object","type":"Teacher","relationName":"DegreeToTeacher"}],"dbName":null},"Department":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"name","kind":"scalar","type":"String"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"school","kind":"object","type":"School","relationName":"DepartmentToSchool"},{"name":"editable","kind":"scalar","type":"Boolean"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"positions","kind":"object","type":"Position","relationName":"DepartmentToPosition"},{"name":"employees","kind":"object","type":"Employee","relationName":"DepartmentToEmployee"}],"dbName":null},"Employee":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"person_id","kind":"scalar","type":"Int"},{"name":"person","kind":"object","type":"Person","relationName":"EmployeeToPerson"},{"name":"department_id","kind":"scalar","type":"Int"},{"name":"department","kind":"object","type":"Department","relationName":"DepartmentToEmployee"},{"name":"position_id","kind":"scalar","type":"Int"},{"name":"position","kind":"object","type":"Position","relationName":"EmployeeToPosition"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"school","kind":"object","type":"School","relationName":"EmployeeToSchool"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"employeePositions","kind":"object","type":"EmployeePosition","relationName":"EmployeeToEmployeePosition"}],"dbName":null},"EmployeePosition":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"employee_id","kind":"scalar","type":"Int"},{"name":"employee","kind":"object","type":"Employee","relationName":"EmployeeToEmployeePosition"},{"name":"position_id","kind":"scalar","type":"Int"},{"name":"position","kind":"object","type":"Position","relationName":"EmployeePositionToPosition"},{"name":"is_primary","kind":"scalar","type":"Boolean"},{"name":"active","kind":"scalar","type":"Boolean"},{"name":"start_date","kind":"scalar","type":"DateTime"},{"name":"end_date","kind":"scalar","type":"DateTime"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"school","kind":"object","type":"School","relationName":"EmployeePositionToSchool"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"}],"dbName":null},"Group":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"name","kind":"scalar","type":"String"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"school","kind":"object","type":"School","relationName":"GroupToSchool"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"groupconfigs","kind":"object","type":"Groupconfig","relationName":"GroupToGroupconfig"}],"dbName":null},"Groupconfig":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"name","kind":"scalar","type":"String"},{"name":"total_slots","kind":"scalar","type":"Int"},{"name":"total_enrolled","kind":"scalar","type":"Int"},{"name":"group_id","kind":"scalar","type":"Int"},{"name":"year_id","kind":"scalar","type":"Int"},{"name":"course_id","kind":"scalar","type":"Int"},{"name":"class_id","kind":"scalar","type":"Int"},{"name":"period_id","kind":"scalar","type":"Int"},{"name":"room_id","kind":"scalar","type":"Int"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"group","kind":"object","type":"Group","relationName":"GroupToGroupconfig"},{"name":"year","kind":"object","type":"Year","relationName":"GroupconfigToYear"},{"name":"course","kind":"object","type":"Course","relationName":"CourseToGroupconfig"},{"name":"class","kind":"object","type":"Class","relationName":"ClassToGroupconfig"},{"name":"period","kind":"object","type":"Period","relationName":"GroupconfigToPeriod"},{"name":"room","kind":"object","type":"Room","relationName":"GroupconfigToRoom"},{"name":"school","kind":"object","type":"School","relationName":"GroupconfigToSchool"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"registers","kind":"object","type":"Register","relationName":"GroupconfigToRegister"},{"name":"teacherocupations","kind":"object","type":"Teacherocupation","relationName":"GroupconfigToTeacherocupation"},{"name":"schedules","kind":"object","type":"Schedule","relationName":"GroupconfigToSchedule"},{"name":"studentPresences","kind":"object","type":"StudentPresence","relationName":"GroupconfigToStudentPresence"},{"name":"tests","kind":"object","type":"Test","relationName":"GroupconfigToTest"}],"dbName":null},"Municipality":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"name","kind":"scalar","type":"String"},{"name":"province_id","kind":"scalar","type":"Int"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"province","kind":"object","type":"Province","relationName":"MunicipalityToProvince"},{"name":"schools","kind":"object","type":"School","relationName":"MunicipalityToSchool"},{"name":"students","kind":"object","type":"Student","relationName":"MunicipalityToStudent"}],"dbName":null},"Parent":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"fullname","kind":"scalar","type":"String"},{"name":"phone","kind":"scalar","type":"String"},{"name":"phonealt","kind":"scalar","type":"String"},{"name":"ocupation","kind":"scalar","type":"String"},{"name":"user_id","kind":"scalar","type":"Int"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"school","kind":"object","type":"School","relationName":"ParentToSchool"},{"name":"user","kind":"object","type":"User","relationName":"ParentToUser"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"studentparents","kind":"object","type":"Studentparent","relationName":"ParentToStudentparent"}],"dbName":null},"Payment":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"refnumber","kind":"scalar","type":"Int"},{"name":"register_id","kind":"scalar","type":"Int"},{"name":"serviceprice_id","kind":"scalar","type":"Int"},{"name":"paymethod_id","kind":"scalar","type":"Int"},{"name":"month","kind":"scalar","type":"String"},{"name":"value","kind":"scalar","type":"Decimal"},{"name":"taxlimit","kind":"scalar","type":"Decimal"},{"name":"descount","kind":"scalar","type":"Int"},{"name":"tax","kind":"scalar","type":"Int"},{"name":"total","kind":"scalar","type":"Decimal"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"status","kind":"enum","type":"ServicePriceStatus"},{"name":"register","kind":"object","type":"Register","relationName":"PaymentToRegister"},{"name":"serviceprice","kind":"object","type":"Serviceprice","relationName":"PaymentToServiceprice"},{"name":"paymethod","kind":"object","type":"Paymethod","relationName":"PaymentToPaymethod"},{"name":"school","kind":"object","type":"School","relationName":"PaymentToSchool"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"}],"dbName":null},"Paymethod":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"name","kind":"scalar","type":"String"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"school","kind":"object","type":"School","relationName":"PaymethodToSchool"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"payments","kind":"object","type":"Payment","relationName":"PaymentToPaymethod"}],"dbName":null},"Period":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"name","kind":"scalar","type":"String"},{"name":"description","kind":"scalar","type":"String"},{"name":"starthour","kind":"scalar","type":"String"},{"name":"endhour","kind":"scalar","type":"String"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"school","kind":"object","type":"School","relationName":"PeriodToSchool"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"groupconfigs","kind":"object","type":"Groupconfig","relationName":"GroupconfigToPeriod"}],"dbName":null},"Periodstudy":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"name","kind":"scalar","type":"String"},{"name":"editable","kind":"scalar","type":"Boolean"},{"name":"isCurrent","kind":"scalar","type":"Boolean"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"school","kind":"object","type":"School","relationName":"PeriodstudyToSchool"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"periodtests","kind":"object","type":"Periodtest","relationName":"PeriodstudyToPeriodtest"},{"name":"studentPresences","kind":"object","type":"StudentPresence","relationName":"PeriodstudyToStudentPresence"},{"name":"tests","kind":"object","type":"Test","relationName":"PeriodstudyToTest"}],"dbName":null},"Periodtest":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"name","kind":"scalar","type":"String"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"year_id","kind":"scalar","type":"Int"},{"name":"periodstudy_id","kind":"scalar","type":"Int"},{"name":"startdate","kind":"scalar","type":"DateTime"},{"name":"enddate","kind":"scalar","type":"DateTime"},{"name":"testtype_id","kind":"scalar","type":"Int"},{"name":"school","kind":"object","type":"School","relationName":"PeriodtestToSchool"},{"name":"year","kind":"object","type":"Year","relationName":"PeriodtestToYear"},{"name":"testtype","kind":"object","type":"Testtype","relationName":"PeriodtestToTesttype"},{"name":"periodstudy","kind":"object","type":"Periodstudy","relationName":"PeriodstudyToPeriodtest"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"}],"dbName":null},"Permition":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"name","kind":"scalar","type":"String"},{"name":"description","kind":"scalar","type":"String"},{"name":"editable","kind":"scalar","type":"Boolean"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"school","kind":"object","type":"School","relationName":"PermitionToSchool"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"rolePermitions","kind":"object","type":"RolePermition","relationName":"PermitionToRolePermition"}],"dbName":null},"Person":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"firstname","kind":"scalar","type":"String"},{"name":"middlename","kind":"scalar","type":"String"},{"name":"lastname","kind":"scalar","type":"String"},{"name":"birthday","kind":"scalar","type":"DateTime"},{"name":"gender","kind":"scalar","type":"String"},{"name":"bi_number","kind":"scalar","type":"String"},{"name":"nif","kind":"scalar","type":"String"},{"name":"phone","kind":"scalar","type":"String"},{"name":"alternative_phone","kind":"scalar","type":"String"},{"name":"email","kind":"scalar","type":"String"},{"name":"province","kind":"scalar","type":"String"},{"name":"municipality","kind":"scalar","type":"String"},{"name":"neighborhood","kind":"scalar","type":"String"},{"name":"street","kind":"scalar","type":"String"},{"name":"house_number","kind":"scalar","type":"String"},{"name":"users","kind":"object","type":"User","relationName":"PersonToUser"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"employees","kind":"object","type":"Employee","relationName":"EmployeeToPerson"}],"dbName":null},"Position":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"name","kind":"scalar","type":"String"},{"name":"department_id","kind":"scalar","type":"Int"},{"name":"department","kind":"object","type":"Department","relationName":"DepartmentToPosition"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"school","kind":"object","type":"School","relationName":"PositionToSchool"},{"name":"editable","kind":"scalar","type":"Boolean"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"employees","kind":"object","type":"Employee","relationName":"EmployeeToPosition"},{"name":"employeePositions","kind":"object","type":"EmployeePosition","relationName":"EmployeePositionToPosition"}],"dbName":null},"Presence":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"name","kind":"scalar","type":"String"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"register_id","kind":"scalar","type":"Int"},{"name":"subject_id","kind":"scalar","type":"Int"},{"name":"date","kind":"scalar","type":"DateTime"},{"name":"status","kind":"enum","type":"PresenceStatus"},{"name":"school","kind":"object","type":"School","relationName":"PresenceToSchool"},{"name":"register","kind":"object","type":"Register","relationName":"PresenceToRegister"},{"name":"subject","kind":"object","type":"Subject","relationName":"PresenceToSubject"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"}],"dbName":null},"Province":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"name","kind":"scalar","type":"String"},{"name":"createdAt","kind":"scalar","type":"DateTime","dbName":"created_at"},{"name":"updatedAt","kind":"scalar","type":"DateTime","dbName":"updated_at"},{"name":"municipalities","kind":"object","type":"Municipality","relationName":"MunicipalityToProvince"},{"name":"schools","kind":"object","type":"School","relationName":"ProvinceToSchool"},{"name":"students","kind":"object","type":"Student","relationName":"ProvinceToStudent"}],"dbName":null},"Register":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"registnum","kind":"scalar","type":"Int"},{"name":"student_id","kind":"scalar","type":"Int"},{"name":"groupconfig_id","kind":"scalar","type":"Int"},{"name":"year_id","kind":"scalar","type":"Int"},{"name":"date","kind":"scalar","type":"DateTime"},{"name":"status","kind":"enum","type":"RegisterStatus"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"year","kind":"object","type":"Year","relationName":"RegisterToYear"},{"name":"student","kind":"object","type":"Student","relationName":"RegisterToStudent"},{"name":"groupconfig","kind":"object","type":"Groupconfig","relationName":"GroupconfigToRegister"},{"name":"school","kind":"object","type":"School","relationName":"RegisterToSchool"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"presences","kind":"object","type":"Presence","relationName":"PresenceToRegister"},{"name":"tests","kind":"object","type":"Test","relationName":"RegisterToTest"},{"name":"payments","kind":"object","type":"Payment","relationName":"PaymentToRegister"}],"dbName":null},"Role":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"name","kind":"scalar","type":"String"},{"name":"description","kind":"scalar","type":"String"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"editable","kind":"scalar","type":"Boolean"},{"name":"school","kind":"object","type":"School","relationName":"RoleToSchool"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"userRoles","kind":"object","type":"UserRole","relationName":"RoleToUserRole"},{"name":"rolePermitions","kind":"object","type":"RolePermition","relationName":"RoleToRolePermition"}],"dbName":null},"RolePermition":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"role_id","kind":"scalar","type":"Int"},{"name":"role","kind":"object","type":"Role","relationName":"RoleToRolePermition"},{"name":"editable","kind":"scalar","type":"Boolean"},{"name":"permition_id","kind":"scalar","type":"Int"},{"name":"permition","kind":"object","type":"Permition","relationName":"PermitionToRolePermition"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"school","kind":"object","type":"School","relationName":"RolePermitionToSchool"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"}],"dbName":null},"Room":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"name","kind":"scalar","type":"String"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"school","kind":"object","type":"School","relationName":"RoomToSchool"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"groupconfigs","kind":"object","type":"Groupconfig","relationName":"GroupconfigToRoom"}],"dbName":null},"Schedule":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"groupconfig_id","kind":"scalar","type":"Int"},{"name":"subject_id","kind":"scalar","type":"Int"},{"name":"teacher_id","kind":"scalar","type":"Int"},{"name":"year_id","kind":"scalar","type":"Int"},{"name":"day_of_week","kind":"enum","type":"DayOfWeek"},{"name":"start_time","kind":"scalar","type":"String"},{"name":"end_time","kind":"scalar","type":"String"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"groupconfig","kind":"object","type":"Groupconfig","relationName":"GroupconfigToSchedule"},{"name":"subject","kind":"object","type":"Subject","relationName":"ScheduleToSubject"},{"name":"teacher","kind":"object","type":"Teacher","relationName":"ScheduleToTeacher"},{"name":"year","kind":"object","type":"Year","relationName":"ScheduleToYear"},{"name":"school","kind":"object","type":"School","relationName":"ScheduleToSchool"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"studentPresences","kind":"object","type":"StudentPresence","relationName":"ScheduleToStudentPresence"}],"dbName":null},"School":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"name","kind":"scalar","type":"String"},{"name":"republic","kind":"scalar","type":"String"},{"name":"minister","kind":"scalar","type":"String"},{"name":"fullname","kind":"scalar","type":"String"},{"name":"registed_by","kind":"scalar","type":"Int"},{"name":"nif","kind":"scalar","type":"String"},{"name":"alternative_phone","kind":"scalar","type":"String"},{"name":"email","kind":"scalar","type":"String"},{"name":"province_id","kind":"scalar","type":"Int"},{"name":"municipality_id","kind":"scalar","type":"Int"},{"name":"created_at","kind":"scalar","type":"DateTime"},{"name":"updated_at","kind":"scalar","type":"DateTime"},{"name":"municipality","kind":"object","type":"Municipality","relationName":"MunicipalityToSchool"},{"name":"municipalityId","kind":"scalar","type":"Int"},{"name":"province","kind":"object","type":"Province","relationName":"ProvinceToSchool"},{"name":"provinceId","kind":"scalar","type":"Int"},{"name":"classcourses","kind":"object","type":"Classcourse","relationName":"ClasscourseToSchool"},{"name":"courses","kind":"object","type":"Course","relationName":"CourseToSchool"},{"name":"groups","kind":"object","type":"Group","relationName":"GroupToSchool"},{"name":"groupconfigs","kind":"object","type":"Groupconfig","relationName":"GroupconfigToSchool"},{"name":"parents","kind":"object","type":"Parent","relationName":"ParentToSchool"},{"name":"periods","kind":"object","type":"Period","relationName":"PeriodToSchool"},{"name":"permitions","kind":"object","type":"Permition","relationName":"PermitionToSchool"},{"name":"registers","kind":"object","type":"Register","relationName":"RegisterToSchool"},{"name":"roles","kind":"object","type":"Role","relationName":"RoleToSchool"},{"name":"rooms","kind":"object","type":"Room","relationName":"RoomToSchool"},{"name":"students","kind":"object","type":"Student","relationName":"SchoolToStudent"},{"name":"studentparents","kind":"object","type":"Studentparent","relationName":"SchoolToStudentparent"},{"name":"class_subjects","kind":"object","type":"ClassSubject","relationName":"ClassSubjectToSchool"},{"name":"teachers","kind":"object","type":"Teacher","relationName":"SchoolToTeacher"},{"name":"teacherocupations","kind":"object","type":"Teacherocupation","relationName":"SchoolToTeacherocupation"},{"name":"users","kind":"object","type":"User","relationName":"SchoolToUser"},{"name":"userRoles","kind":"object","type":"UserRole","relationName":"SchoolToUserRole"},{"name":"years","kind":"object","type":"Year","relationName":"SchoolToYear"},{"name":"periodstudies","kind":"object","type":"Periodstudy","relationName":"PeriodstudyToSchool"},{"name":"periodtests","kind":"object","type":"Periodtest","relationName":"PeriodtestToSchool"},{"name":"presences","kind":"object","type":"Presence","relationName":"PresenceToSchool"},{"name":"tests","kind":"object","type":"Test","relationName":"SchoolToTest"},{"name":"testtypes","kind":"object","type":"Testtype","relationName":"SchoolToTesttype"},{"name":"payments","kind":"object","type":"Payment","relationName":"PaymentToSchool"},{"name":"paymethods","kind":"object","type":"Paymethod","relationName":"PaymethodToSchool"},{"name":"services","kind":"object","type":"Service","relationName":"SchoolToService"},{"name":"serviceprices","kind":"object","type":"Serviceprice","relationName":"SchoolToServiceprice"},{"name":"rolePermitions","kind":"object","type":"RolePermition","relationName":"RolePermitionToSchool"},{"name":"classes","kind":"object","type":"Class","relationName":"ClassToSchool"},{"name":"degrees","kind":"object","type":"Degree","relationName":"DegreeToSchool"},{"name":"subjects","kind":"object","type":"Subject","relationName":"SchoolToSubject"},{"name":"schedules","kind":"object","type":"Schedule","relationName":"ScheduleToSchool"},{"name":"departments","kind":"object","type":"Department","relationName":"DepartmentToSchool"},{"name":"employees","kind":"object","type":"Employee","relationName":"EmployeeToSchool"},{"name":"positions","kind":"object","type":"Position","relationName":"PositionToSchool"},{"name":"employeePositions","kind":"object","type":"EmployeePosition","relationName":"EmployeePositionToSchool"},{"name":"studentPresences","kind":"object","type":"StudentPresence","relationName":"SchoolToStudentPresence"},{"name":"studentPresenceLists","kind":"object","type":"StudentPresenceList","relationName":"SchoolToStudentPresenceList"},{"name":"testLists","kind":"object","type":"TestList","relationName":"SchoolToTestList"}],"dbName":null},"Service":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"name","kind":"scalar","type":"String"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"school","kind":"object","type":"School","relationName":"SchoolToService"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"serviceprices","kind":"object","type":"Serviceprice","relationName":"ServiceToServiceprice"}],"dbName":null},"Serviceprice":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"year_id","kind":"scalar","type":"Int"},{"name":"service_id","kind":"scalar","type":"Int"},{"name":"course_id","kind":"scalar","type":"Int"},{"name":"class_id","kind":"scalar","type":"Int"},{"name":"value","kind":"scalar","type":"Decimal"},{"name":"school","kind":"object","type":"School","relationName":"SchoolToServiceprice"},{"name":"year","kind":"object","type":"Year","relationName":"ServicepriceToYear"},{"name":"service","kind":"object","type":"Service","relationName":"ServiceToServiceprice"},{"name":"course","kind":"object","type":"Course","relationName":"CourseToServiceprice"},{"name":"class","kind":"object","type":"Class","relationName":"ClassToServiceprice"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"payments","kind":"object","type":"Payment","relationName":"PaymentToServiceprice"}],"dbName":null},"Student":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"processnum","kind":"scalar","type":"String"},{"name":"user_id","kind":"scalar","type":"Int"},{"name":"user","kind":"object","type":"User","relationName":"StudentToUser"},{"name":"province_id","kind":"scalar","type":"String"},{"name":"municipality_id","kind":"scalar","type":"String"},{"name":"address","kind":"scalar","type":"String"},{"name":"fathername","kind":"scalar","type":"String"},{"name":"mothername","kind":"scalar","type":"String"},{"name":"phone","kind":"scalar","type":"String"},{"name":"origin_school","kind":"scalar","type":"String"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"municipality","kind":"object","type":"Municipality","relationName":"MunicipalityToStudent"},{"name":"municipalityId","kind":"scalar","type":"Int"},{"name":"province","kind":"object","type":"Province","relationName":"ProvinceToStudent"},{"name":"provinceId","kind":"scalar","type":"Int"},{"name":"studentparents","kind":"object","type":"Studentparent","relationName":"StudentToStudentparent"},{"name":"registers","kind":"object","type":"Register","relationName":"RegisterToStudent"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"school","kind":"object","type":"School","relationName":"SchoolToStudent"},{"name":"studentPresenceLists","kind":"object","type":"StudentPresenceList","relationName":"StudentToStudentPresenceList"},{"name":"testLists","kind":"object","type":"TestList","relationName":"StudentToTestList"}],"dbName":null},"StudentPresence":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"date","kind":"scalar","type":"DateTime"},{"name":"groupconfig_id","kind":"scalar","type":"Int"},{"name":"teacher_id","kind":"scalar","type":"Int"},{"name":"subject_id","kind":"scalar","type":"Int"},{"name":"periodstudy_id","kind":"scalar","type":"Int"},{"name":"schedule_id","kind":"scalar","type":"Int"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"created_by","kind":"scalar","type":"Int"},{"name":"groupconfig","kind":"object","type":"Groupconfig","relationName":"GroupconfigToStudentPresence"},{"name":"teacher","kind":"object","type":"Teacher","relationName":"StudentPresenceToTeacher"},{"name":"subject","kind":"object","type":"Subject","relationName":"StudentPresenceToSubject"},{"name":"periodstudy","kind":"object","type":"Periodstudy","relationName":"PeriodstudyToStudentPresence"},{"name":"schedule","kind":"object","type":"Schedule","relationName":"ScheduleToStudentPresence"},{"name":"school","kind":"object","type":"School","relationName":"SchoolToStudentPresence"},{"name":"author","kind":"object","type":"User","relationName":"StudentPresenceAuthor"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"student_presence_lists","kind":"object","type":"StudentPresenceList","relationName":"StudentPresenceToStudentPresenceList"}],"dbName":null},"StudentPresenceList":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"student_presence_id","kind":"scalar","type":"Int"},{"name":"student_id","kind":"scalar","type":"Int"},{"name":"status","kind":"enum","type":"PresenceStatus"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"student_presence","kind":"object","type":"StudentPresence","relationName":"StudentPresenceToStudentPresenceList"},{"name":"student","kind":"object","type":"Student","relationName":"StudentToStudentPresenceList"},{"name":"school","kind":"object","type":"School","relationName":"SchoolToStudentPresenceList"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"}],"dbName":null},"Studentparent":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"student_id","kind":"scalar","type":"Int"},{"name":"parent_id","kind":"scalar","type":"Int"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"student","kind":"object","type":"Student","relationName":"StudentToStudentparent"},{"name":"parent","kind":"object","type":"Parent","relationName":"ParentToStudentparent"},{"name":"school","kind":"object","type":"School","relationName":"SchoolToStudentparent"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"}],"dbName":null},"Subject":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"code","kind":"scalar","type":"String"},{"name":"name","kind":"scalar","type":"String"},{"name":"description","kind":"scalar","type":"String"},{"name":"editable","kind":"scalar","type":"Boolean"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"school","kind":"object","type":"School","relationName":"SchoolToSubject"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"teacherocupations","kind":"object","type":"Teacherocupation","relationName":"SubjectToTeacherocupation"},{"name":"class_subjects","kind":"object","type":"ClassSubject","relationName":"ClassSubjectToSubject"},{"name":"presences","kind":"object","type":"Presence","relationName":"PresenceToSubject"},{"name":"tests","kind":"object","type":"Test","relationName":"SubjectToTest"},{"name":"schedules","kind":"object","type":"Schedule","relationName":"ScheduleToSubject"},{"name":"studentPresences","kind":"object","type":"StudentPresence","relationName":"StudentPresenceToSubject"}],"dbName":null},"Teacher":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"codenumber","kind":"scalar","type":"String"},{"name":"user_id","kind":"scalar","type":"Int"},{"name":"degree_id","kind":"scalar","type":"Int"},{"name":"specialty","kind":"scalar","type":"String"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"user","kind":"object","type":"User","relationName":"TeacherToUser"},{"name":"degree","kind":"object","type":"Degree","relationName":"DegreeToTeacher"},{"name":"school","kind":"object","type":"School","relationName":"SchoolToTeacher"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"teacherocupations","kind":"object","type":"Teacherocupation","relationName":"TeacherToTeacherocupation"},{"name":"schedules","kind":"object","type":"Schedule","relationName":"ScheduleToTeacher"},{"name":"studentPresences","kind":"object","type":"StudentPresence","relationName":"StudentPresenceToTeacher"}],"dbName":null},"Teacherocupation":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"teacher_id","kind":"scalar","type":"Int"},{"name":"subject_id","kind":"scalar","type":"Int"},{"name":"year_id","kind":"scalar","type":"Int"},{"name":"groupconfig_id","kind":"scalar","type":"Int"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"teacher","kind":"object","type":"Teacher","relationName":"TeacherToTeacherocupation"},{"name":"subject","kind":"object","type":"Subject","relationName":"SubjectToTeacherocupation"},{"name":"year","kind":"object","type":"Year","relationName":"TeacherocupationToYear"},{"name":"groupconfig","kind":"object","type":"Groupconfig","relationName":"GroupconfigToTeacherocupation"},{"name":"school","kind":"object","type":"School","relationName":"SchoolToTeacherocupation"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"}],"dbName":null},"Test":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"name","kind":"scalar","type":"String"},{"name":"date","kind":"scalar","type":"DateTime"},{"name":"max_value","kind":"scalar","type":"Decimal"},{"name":"groupconfig_id","kind":"scalar","type":"Int"},{"name":"subject_id","kind":"scalar","type":"Int"},{"name":"testtype_id","kind":"scalar","type":"Int"},{"name":"periodstudy_id","kind":"scalar","type":"Int"},{"name":"year_id","kind":"scalar","type":"Int"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"created_by","kind":"scalar","type":"Int"},{"name":"groupconfig","kind":"object","type":"Groupconfig","relationName":"GroupconfigToTest"},{"name":"subject","kind":"object","type":"Subject","relationName":"SubjectToTest"},{"name":"testtype","kind":"object","type":"Testtype","relationName":"TestToTesttype"},{"name":"periodstudy","kind":"object","type":"Periodstudy","relationName":"PeriodstudyToTest"},{"name":"year","kind":"object","type":"Year","relationName":"TestToYear"},{"name":"school","kind":"object","type":"School","relationName":"SchoolToTest"},{"name":"author","kind":"object","type":"User","relationName":"TestToUser"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"test_lists","kind":"object","type":"TestList","relationName":"TestToTestList"},{"name":"register","kind":"object","type":"Register","relationName":"RegisterToTest"},{"name":"registerId","kind":"scalar","type":"Int"}],"dbName":null},"TestList":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"test_id","kind":"scalar","type":"Int"},{"name":"student_id","kind":"scalar","type":"Int"},{"name":"score","kind":"scalar","type":"Decimal"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"test","kind":"object","type":"Test","relationName":"TestToTestList"},{"name":"student","kind":"object","type":"Student","relationName":"StudentToTestList"},{"name":"school","kind":"object","type":"School","relationName":"SchoolToTestList"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"}],"dbName":null},"Testtype":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"code","kind":"scalar","type":"String"},{"name":"name","kind":"scalar","type":"String"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"editable","kind":"scalar","type":"Boolean"},{"name":"school","kind":"object","type":"School","relationName":"SchoolToTesttype"},{"name":"periodtests","kind":"object","type":"Periodtest","relationName":"PeriodtestToTesttype"},{"name":"tests","kind":"object","type":"Test","relationName":"TestToTesttype"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"}],"dbName":null},"User":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"name","kind":"scalar","type":"String"},{"name":"username","kind":"scalar","type":"String"},{"name":"email","kind":"scalar","type":"String"},{"name":"password","kind":"scalar","type":"String"},{"name":"status","kind":"enum","type":"UserStatus"},{"name":"person_id","kind":"scalar","type":"Int"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"person","kind":"object","type":"Person","relationName":"PersonToUser"},{"name":"studentschool","kind":"object","type":"School","relationName":"SchoolToUser"},{"name":"userRoles","kind":"object","type":"UserRole","relationName":"UserToUserRole"},{"name":"student","kind":"object","type":"Student","relationName":"StudentToUser"},{"name":"parent","kind":"object","type":"Parent","relationName":"ParentToUser"},{"name":"teacher","kind":"object","type":"Teacher","relationName":"TeacherToUser"},{"name":"student_presences_created","kind":"object","type":"StudentPresence","relationName":"StudentPresenceAuthor"},{"name":"tests","kind":"object","type":"Test","relationName":"TestToUser"}],"dbName":null},"UserRole":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"user_id","kind":"scalar","type":"Int"},{"name":"role_id","kind":"scalar","type":"Int"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"editable","kind":"scalar","type":"Boolean"},{"name":"user","kind":"object","type":"User","relationName":"UserToUserRole"},{"name":"role","kind":"object","type":"Role","relationName":"RoleToUserRole"},{"name":"school","kind":"object","type":"School","relationName":"SchoolToUserRole"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"}],"dbName":null},"Year":{"fields":[{"name":"id","kind":"scalar","type":"Int"},{"name":"name","kind":"scalar","type":"String"},{"name":"startdate","kind":"scalar","type":"DateTime"},{"name":"enddate","kind":"scalar","type":"DateTime"},{"name":"isCurrent","kind":"scalar","type":"Boolean"},{"name":"school_id","kind":"scalar","type":"Int"},{"name":"school","kind":"object","type":"School","relationName":"SchoolToYear"},{"name":"createdAt","kind":"scalar","type":"DateTime"},{"name":"updatedAt","kind":"scalar","type":"DateTime"},{"name":"groupconfigs","kind":"object","type":"Groupconfig","relationName":"GroupconfigToYear"},{"name":"registers","kind":"object","type":"Register","relationName":"RegisterToYear"},{"name":"teacherocupations","kind":"object","type":"Teacherocupation","relationName":"TeacherocupationToYear"},{"name":"periodtests","kind":"object","type":"Periodtest","relationName":"PeriodtestToYear"},{"name":"serviceprices","kind":"object","type":"Serviceprice","relationName":"ServicepriceToYear"},{"name":"tests","kind":"object","type":"Test","relationName":"TestToYear"},{"name":"schedules","kind":"object","type":"Schedule","relationName":"ScheduleToYear"}],"dbName":null}},"enums":{},"types":{}}');
config.parameterizationSchema = {
  strings: JSON.parse('["where","orderBy","cursor","municipalities","schools","users","person","school","department","employees","employee","position","employeePositions","_count","positions","studentschool","user","userRoles","role","rolePermitions","permition","student","parent","studentparents","teachers","degree","teacher","teacherocupations","subject","class","class_subjects","groupconfigs","group","year","course","classcourses","serviceprices","service","register","serviceprice","payments","paymethod","period","room","registers","groupconfig","periodtests","testtype","periodstudy","author","test","test_lists","tests","studentPresences","schedule","student_presence","student_presence_lists","schedules","presences","student_presences_created","municipality","province","studentPresenceLists","testLists","students","courses","groups","parents","periods","permitions","roles","rooms","years","periodstudies","testtypes","paymethods","services","classes","degrees","subjects","departments","Class.findUnique","Class.findUniqueOrThrow","Class.findFirst","Class.findFirstOrThrow","Class.findMany","data","Class.createOne","Class.createMany","Class.createManyAndReturn","Class.updateOne","Class.updateMany","Class.updateManyAndReturn","create","update","Class.upsertOne","Class.deleteOne","Class.deleteMany","having","_avg","_sum","_min","_max","Class.groupBy","Class.aggregate","ClassSubject.findUnique","ClassSubject.findUniqueOrThrow","ClassSubject.findFirst","ClassSubject.findFirstOrThrow","ClassSubject.findMany","ClassSubject.createOne","ClassSubject.createMany","ClassSubject.createManyAndReturn","ClassSubject.updateOne","ClassSubject.updateMany","ClassSubject.updateManyAndReturn","ClassSubject.upsertOne","ClassSubject.deleteOne","ClassSubject.deleteMany","ClassSubject.groupBy","ClassSubject.aggregate","Classcourse.findUnique","Classcourse.findUniqueOrThrow","Classcourse.findFirst","Classcourse.findFirstOrThrow","Classcourse.findMany","Classcourse.createOne","Classcourse.createMany","Classcourse.createManyAndReturn","Classcourse.updateOne","Classcourse.updateMany","Classcourse.updateManyAndReturn","Classcourse.upsertOne","Classcourse.deleteOne","Classcourse.deleteMany","Classcourse.groupBy","Classcourse.aggregate","Course.findUnique","Course.findUniqueOrThrow","Course.findFirst","Course.findFirstOrThrow","Course.findMany","Course.createOne","Course.createMany","Course.createManyAndReturn","Course.updateOne","Course.updateMany","Course.updateManyAndReturn","Course.upsertOne","Course.deleteOne","Course.deleteMany","Course.groupBy","Course.aggregate","Degree.findUnique","Degree.findUniqueOrThrow","Degree.findFirst","Degree.findFirstOrThrow","Degree.findMany","Degree.createOne","Degree.createMany","Degree.createManyAndReturn","Degree.updateOne","Degree.updateMany","Degree.updateManyAndReturn","Degree.upsertOne","Degree.deleteOne","Degree.deleteMany","Degree.groupBy","Degree.aggregate","Department.findUnique","Department.findUniqueOrThrow","Department.findFirst","Department.findFirstOrThrow","Department.findMany","Department.createOne","Department.createMany","Department.createManyAndReturn","Department.updateOne","Department.updateMany","Department.updateManyAndReturn","Department.upsertOne","Department.deleteOne","Department.deleteMany","Department.groupBy","Department.aggregate","Employee.findUnique","Employee.findUniqueOrThrow","Employee.findFirst","Employee.findFirstOrThrow","Employee.findMany","Employee.createOne","Employee.createMany","Employee.createManyAndReturn","Employee.updateOne","Employee.updateMany","Employee.updateManyAndReturn","Employee.upsertOne","Employee.deleteOne","Employee.deleteMany","Employee.groupBy","Employee.aggregate","EmployeePosition.findUnique","EmployeePosition.findUniqueOrThrow","EmployeePosition.findFirst","EmployeePosition.findFirstOrThrow","EmployeePosition.findMany","EmployeePosition.createOne","EmployeePosition.createMany","EmployeePosition.createManyAndReturn","EmployeePosition.updateOne","EmployeePosition.updateMany","EmployeePosition.updateManyAndReturn","EmployeePosition.upsertOne","EmployeePosition.deleteOne","EmployeePosition.deleteMany","EmployeePosition.groupBy","EmployeePosition.aggregate","Group.findUnique","Group.findUniqueOrThrow","Group.findFirst","Group.findFirstOrThrow","Group.findMany","Group.createOne","Group.createMany","Group.createManyAndReturn","Group.updateOne","Group.updateMany","Group.updateManyAndReturn","Group.upsertOne","Group.deleteOne","Group.deleteMany","Group.groupBy","Group.aggregate","Groupconfig.findUnique","Groupconfig.findUniqueOrThrow","Groupconfig.findFirst","Groupconfig.findFirstOrThrow","Groupconfig.findMany","Groupconfig.createOne","Groupconfig.createMany","Groupconfig.createManyAndReturn","Groupconfig.updateOne","Groupconfig.updateMany","Groupconfig.updateManyAndReturn","Groupconfig.upsertOne","Groupconfig.deleteOne","Groupconfig.deleteMany","Groupconfig.groupBy","Groupconfig.aggregate","Municipality.findUnique","Municipality.findUniqueOrThrow","Municipality.findFirst","Municipality.findFirstOrThrow","Municipality.findMany","Municipality.createOne","Municipality.createMany","Municipality.createManyAndReturn","Municipality.updateOne","Municipality.updateMany","Municipality.updateManyAndReturn","Municipality.upsertOne","Municipality.deleteOne","Municipality.deleteMany","Municipality.groupBy","Municipality.aggregate","Parent.findUnique","Parent.findUniqueOrThrow","Parent.findFirst","Parent.findFirstOrThrow","Parent.findMany","Parent.createOne","Parent.createMany","Parent.createManyAndReturn","Parent.updateOne","Parent.updateMany","Parent.updateManyAndReturn","Parent.upsertOne","Parent.deleteOne","Parent.deleteMany","Parent.groupBy","Parent.aggregate","Payment.findUnique","Payment.findUniqueOrThrow","Payment.findFirst","Payment.findFirstOrThrow","Payment.findMany","Payment.createOne","Payment.createMany","Payment.createManyAndReturn","Payment.updateOne","Payment.updateMany","Payment.updateManyAndReturn","Payment.upsertOne","Payment.deleteOne","Payment.deleteMany","Payment.groupBy","Payment.aggregate","Paymethod.findUnique","Paymethod.findUniqueOrThrow","Paymethod.findFirst","Paymethod.findFirstOrThrow","Paymethod.findMany","Paymethod.createOne","Paymethod.createMany","Paymethod.createManyAndReturn","Paymethod.updateOne","Paymethod.updateMany","Paymethod.updateManyAndReturn","Paymethod.upsertOne","Paymethod.deleteOne","Paymethod.deleteMany","Paymethod.groupBy","Paymethod.aggregate","Period.findUnique","Period.findUniqueOrThrow","Period.findFirst","Period.findFirstOrThrow","Period.findMany","Period.createOne","Period.createMany","Period.createManyAndReturn","Period.updateOne","Period.updateMany","Period.updateManyAndReturn","Period.upsertOne","Period.deleteOne","Period.deleteMany","Period.groupBy","Period.aggregate","Periodstudy.findUnique","Periodstudy.findUniqueOrThrow","Periodstudy.findFirst","Periodstudy.findFirstOrThrow","Periodstudy.findMany","Periodstudy.createOne","Periodstudy.createMany","Periodstudy.createManyAndReturn","Periodstudy.updateOne","Periodstudy.updateMany","Periodstudy.updateManyAndReturn","Periodstudy.upsertOne","Periodstudy.deleteOne","Periodstudy.deleteMany","Periodstudy.groupBy","Periodstudy.aggregate","Periodtest.findUnique","Periodtest.findUniqueOrThrow","Periodtest.findFirst","Periodtest.findFirstOrThrow","Periodtest.findMany","Periodtest.createOne","Periodtest.createMany","Periodtest.createManyAndReturn","Periodtest.updateOne","Periodtest.updateMany","Periodtest.updateManyAndReturn","Periodtest.upsertOne","Periodtest.deleteOne","Periodtest.deleteMany","Periodtest.groupBy","Periodtest.aggregate","Permition.findUnique","Permition.findUniqueOrThrow","Permition.findFirst","Permition.findFirstOrThrow","Permition.findMany","Permition.createOne","Permition.createMany","Permition.createManyAndReturn","Permition.updateOne","Permition.updateMany","Permition.updateManyAndReturn","Permition.upsertOne","Permition.deleteOne","Permition.deleteMany","Permition.groupBy","Permition.aggregate","Person.findUnique","Person.findUniqueOrThrow","Person.findFirst","Person.findFirstOrThrow","Person.findMany","Person.createOne","Person.createMany","Person.createManyAndReturn","Person.updateOne","Person.updateMany","Person.updateManyAndReturn","Person.upsertOne","Person.deleteOne","Person.deleteMany","Person.groupBy","Person.aggregate","Position.findUnique","Position.findUniqueOrThrow","Position.findFirst","Position.findFirstOrThrow","Position.findMany","Position.createOne","Position.createMany","Position.createManyAndReturn","Position.updateOne","Position.updateMany","Position.updateManyAndReturn","Position.upsertOne","Position.deleteOne","Position.deleteMany","Position.groupBy","Position.aggregate","Presence.findUnique","Presence.findUniqueOrThrow","Presence.findFirst","Presence.findFirstOrThrow","Presence.findMany","Presence.createOne","Presence.createMany","Presence.createManyAndReturn","Presence.updateOne","Presence.updateMany","Presence.updateManyAndReturn","Presence.upsertOne","Presence.deleteOne","Presence.deleteMany","Presence.groupBy","Presence.aggregate","Province.findUnique","Province.findUniqueOrThrow","Province.findFirst","Province.findFirstOrThrow","Province.findMany","Province.createOne","Province.createMany","Province.createManyAndReturn","Province.updateOne","Province.updateMany","Province.updateManyAndReturn","Province.upsertOne","Province.deleteOne","Province.deleteMany","Province.groupBy","Province.aggregate","Register.findUnique","Register.findUniqueOrThrow","Register.findFirst","Register.findFirstOrThrow","Register.findMany","Register.createOne","Register.createMany","Register.createManyAndReturn","Register.updateOne","Register.updateMany","Register.updateManyAndReturn","Register.upsertOne","Register.deleteOne","Register.deleteMany","Register.groupBy","Register.aggregate","Role.findUnique","Role.findUniqueOrThrow","Role.findFirst","Role.findFirstOrThrow","Role.findMany","Role.createOne","Role.createMany","Role.createManyAndReturn","Role.updateOne","Role.updateMany","Role.updateManyAndReturn","Role.upsertOne","Role.deleteOne","Role.deleteMany","Role.groupBy","Role.aggregate","RolePermition.findUnique","RolePermition.findUniqueOrThrow","RolePermition.findFirst","RolePermition.findFirstOrThrow","RolePermition.findMany","RolePermition.createOne","RolePermition.createMany","RolePermition.createManyAndReturn","RolePermition.updateOne","RolePermition.updateMany","RolePermition.updateManyAndReturn","RolePermition.upsertOne","RolePermition.deleteOne","RolePermition.deleteMany","RolePermition.groupBy","RolePermition.aggregate","Room.findUnique","Room.findUniqueOrThrow","Room.findFirst","Room.findFirstOrThrow","Room.findMany","Room.createOne","Room.createMany","Room.createManyAndReturn","Room.updateOne","Room.updateMany","Room.updateManyAndReturn","Room.upsertOne","Room.deleteOne","Room.deleteMany","Room.groupBy","Room.aggregate","Schedule.findUnique","Schedule.findUniqueOrThrow","Schedule.findFirst","Schedule.findFirstOrThrow","Schedule.findMany","Schedule.createOne","Schedule.createMany","Schedule.createManyAndReturn","Schedule.updateOne","Schedule.updateMany","Schedule.updateManyAndReturn","Schedule.upsertOne","Schedule.deleteOne","Schedule.deleteMany","Schedule.groupBy","Schedule.aggregate","School.findUnique","School.findUniqueOrThrow","School.findFirst","School.findFirstOrThrow","School.findMany","School.createOne","School.createMany","School.createManyAndReturn","School.updateOne","School.updateMany","School.updateManyAndReturn","School.upsertOne","School.deleteOne","School.deleteMany","School.groupBy","School.aggregate","Service.findUnique","Service.findUniqueOrThrow","Service.findFirst","Service.findFirstOrThrow","Service.findMany","Service.createOne","Service.createMany","Service.createManyAndReturn","Service.updateOne","Service.updateMany","Service.updateManyAndReturn","Service.upsertOne","Service.deleteOne","Service.deleteMany","Service.groupBy","Service.aggregate","Serviceprice.findUnique","Serviceprice.findUniqueOrThrow","Serviceprice.findFirst","Serviceprice.findFirstOrThrow","Serviceprice.findMany","Serviceprice.createOne","Serviceprice.createMany","Serviceprice.createManyAndReturn","Serviceprice.updateOne","Serviceprice.updateMany","Serviceprice.updateManyAndReturn","Serviceprice.upsertOne","Serviceprice.deleteOne","Serviceprice.deleteMany","Serviceprice.groupBy","Serviceprice.aggregate","Student.findUnique","Student.findUniqueOrThrow","Student.findFirst","Student.findFirstOrThrow","Student.findMany","Student.createOne","Student.createMany","Student.createManyAndReturn","Student.updateOne","Student.updateMany","Student.updateManyAndReturn","Student.upsertOne","Student.deleteOne","Student.deleteMany","Student.groupBy","Student.aggregate","StudentPresence.findUnique","StudentPresence.findUniqueOrThrow","StudentPresence.findFirst","StudentPresence.findFirstOrThrow","StudentPresence.findMany","StudentPresence.createOne","StudentPresence.createMany","StudentPresence.createManyAndReturn","StudentPresence.updateOne","StudentPresence.updateMany","StudentPresence.updateManyAndReturn","StudentPresence.upsertOne","StudentPresence.deleteOne","StudentPresence.deleteMany","StudentPresence.groupBy","StudentPresence.aggregate","StudentPresenceList.findUnique","StudentPresenceList.findUniqueOrThrow","StudentPresenceList.findFirst","StudentPresenceList.findFirstOrThrow","StudentPresenceList.findMany","StudentPresenceList.createOne","StudentPresenceList.createMany","StudentPresenceList.createManyAndReturn","StudentPresenceList.updateOne","StudentPresenceList.updateMany","StudentPresenceList.updateManyAndReturn","StudentPresenceList.upsertOne","StudentPresenceList.deleteOne","StudentPresenceList.deleteMany","StudentPresenceList.groupBy","StudentPresenceList.aggregate","Studentparent.findUnique","Studentparent.findUniqueOrThrow","Studentparent.findFirst","Studentparent.findFirstOrThrow","Studentparent.findMany","Studentparent.createOne","Studentparent.createMany","Studentparent.createManyAndReturn","Studentparent.updateOne","Studentparent.updateMany","Studentparent.updateManyAndReturn","Studentparent.upsertOne","Studentparent.deleteOne","Studentparent.deleteMany","Studentparent.groupBy","Studentparent.aggregate","Subject.findUnique","Subject.findUniqueOrThrow","Subject.findFirst","Subject.findFirstOrThrow","Subject.findMany","Subject.createOne","Subject.createMany","Subject.createManyAndReturn","Subject.updateOne","Subject.updateMany","Subject.updateManyAndReturn","Subject.upsertOne","Subject.deleteOne","Subject.deleteMany","Subject.groupBy","Subject.aggregate","Teacher.findUnique","Teacher.findUniqueOrThrow","Teacher.findFirst","Teacher.findFirstOrThrow","Teacher.findMany","Teacher.createOne","Teacher.createMany","Teacher.createManyAndReturn","Teacher.updateOne","Teacher.updateMany","Teacher.updateManyAndReturn","Teacher.upsertOne","Teacher.deleteOne","Teacher.deleteMany","Teacher.groupBy","Teacher.aggregate","Teacherocupation.findUnique","Teacherocupation.findUniqueOrThrow","Teacherocupation.findFirst","Teacherocupation.findFirstOrThrow","Teacherocupation.findMany","Teacherocupation.createOne","Teacherocupation.createMany","Teacherocupation.createManyAndReturn","Teacherocupation.updateOne","Teacherocupation.updateMany","Teacherocupation.updateManyAndReturn","Teacherocupation.upsertOne","Teacherocupation.deleteOne","Teacherocupation.deleteMany","Teacherocupation.groupBy","Teacherocupation.aggregate","Test.findUnique","Test.findUniqueOrThrow","Test.findFirst","Test.findFirstOrThrow","Test.findMany","Test.createOne","Test.createMany","Test.createManyAndReturn","Test.updateOne","Test.updateMany","Test.updateManyAndReturn","Test.upsertOne","Test.deleteOne","Test.deleteMany","Test.groupBy","Test.aggregate","TestList.findUnique","TestList.findUniqueOrThrow","TestList.findFirst","TestList.findFirstOrThrow","TestList.findMany","TestList.createOne","TestList.createMany","TestList.createManyAndReturn","TestList.updateOne","TestList.updateMany","TestList.updateManyAndReturn","TestList.upsertOne","TestList.deleteOne","TestList.deleteMany","TestList.groupBy","TestList.aggregate","Testtype.findUnique","Testtype.findUniqueOrThrow","Testtype.findFirst","Testtype.findFirstOrThrow","Testtype.findMany","Testtype.createOne","Testtype.createMany","Testtype.createManyAndReturn","Testtype.updateOne","Testtype.updateMany","Testtype.updateManyAndReturn","Testtype.upsertOne","Testtype.deleteOne","Testtype.deleteMany","Testtype.groupBy","Testtype.aggregate","User.findUnique","User.findUniqueOrThrow","User.findFirst","User.findFirstOrThrow","User.findMany","User.createOne","User.createMany","User.createManyAndReturn","User.updateOne","User.updateMany","User.updateManyAndReturn","User.upsertOne","User.deleteOne","User.deleteMany","User.groupBy","User.aggregate","UserRole.findUnique","UserRole.findUniqueOrThrow","UserRole.findFirst","UserRole.findFirstOrThrow","UserRole.findMany","UserRole.createOne","UserRole.createMany","UserRole.createManyAndReturn","UserRole.updateOne","UserRole.updateMany","UserRole.updateManyAndReturn","UserRole.upsertOne","UserRole.deleteOne","UserRole.deleteMany","UserRole.groupBy","UserRole.aggregate","Year.findUnique","Year.findUniqueOrThrow","Year.findFirst","Year.findFirstOrThrow","Year.findMany","Year.createOne","Year.createMany","Year.createManyAndReturn","Year.updateOne","Year.updateMany","Year.updateManyAndReturn","Year.upsertOne","Year.deleteOne","Year.deleteMany","Year.groupBy","Year.aggregate","AND","OR","NOT","id","name","startdate","enddate","isCurrent","school_id","createdAt","updatedAt","equals","in","notIn","lt","lte","gt","gte","not","contains","startsWith","endsWith","user_id","role_id","editable","username","email","password","UserStatus","status","person_id","code","test_id","student_id","score","date","max_value","groupconfig_id","subject_id","testtype_id","periodstudy_id","year_id","created_by","registerId","teacher_id","codenumber","degree_id","specialty","description","parent_id","student_presence_id","PresenceStatus","schedule_id","processnum","province_id","municipality_id","address","fathername","mothername","phone","origin_school","municipalityId","provinceId","service_id","course_id","class_id","value","republic","minister","fullname","registed_by","nif","alternative_phone","created_at","updated_at","DayOfWeek","day_of_week","start_time","end_time","permition_id","registnum","RegisterStatus","every","some","none","register_id","department_id","firstname","middlename","lastname","birthday","gender","bi_number","neighborhood","street","house_number","starthour","endhour","refnumber","serviceprice_id","paymethod_id","month","taxlimit","descount","tax","total","ServicePriceStatus","phonealt","ocupation","total_slots","total_enrolled","group_id","period_id","room_id","employee_id","position_id","is_primary","active","start_date","end_date","name_school_id","code_school_id","student_presence_id_student_id","test_id_student_id","name_school_id_groupconfig_id_subject_id_periodstudy_id_testtype_id_year_id","name_school_id_year_id","school_id_teacher_id_date_groupconfig_id_subject_id_periodstudy_id_schedule_id","groupconfig_id_year_id_day_of_week_start_time","year_id_student_id_groupconfig_id","register_id_serviceprice_id_month_school_id","school_id_year_id_service_id_course_id_class_id","course_id_class_id_school_id","year_id_course_id_class_id_period_id_room_id","register_id_subject_id_date","subject_id_class_id_school_id","teacher_id_subject_id_year_id_groupconfig_id","student_id_parent_id_school_id","role_id_permition_id_school_id","user_id_role_id_school_id","employee_id_position_id","is","isNot","connectOrCreate","upsert","createMany","set","disconnect","delete","connect","updateMany","deleteMany","increment","decrement","multiply","divide"]'),
  graph: "iyHOA7AFDgcAAJkMACAeAACfDAAgHwAAqAwAICMAAKkMACAkAACqDAAgiQYAAKcMADCKBgAAzAIAEIsGAACnDAAwjAYCAAAAAY0GAQAAAAGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGhBiAAmAwAIQEAAAABACA7BQAA_wsAIAkAAIAMACAMAACUDQAgDgAAmgwAIBEAALwMACATAAC9DAAgFwAAwwwAIBgAAKYMACAbAACeDAAgHgAAnwwAIB8AAKgMACAjAACpDAAgJAAAqgwAICgAAK4MACAsAAC4DAAgLgAAsgwAIDQAAKEMACA1AACjDAAgOQAAogwAIDoAAKAMACA8AACfDQAgPQAAoA0AID4AAOMMACA_AADZDAAgQAAA-QsAIEEAAKINACBCAACjDQAgQwAApA0AIEQAAKUNACBFAACmDQAgRgAApw0AIEcAAKgNACBIAACpDQAgSQAAqg0AIEoAAKsNACBLAACsDQAgTAAArQ0AIE0AAK4NACBOAACvDQAgTwAAsA0AIFAAALENACCJBgAAoQ0AMIoGAAADABCLBgAAoQ0AMIwGAgCkDAAhjQYBAPQLACGjBgEA_gsAIb8GAgCXDAAhwAYCAJcMACHGBgIAlwwAIccGAgCXDAAhzAYBAP4LACHNBgEA_gsAIc4GAQD-CwAhzwYCAJcMACHQBgEA_gsAIdEGAQD-CwAh0gZAAPULACHTBkAA9gsAIQEAAAADACALBAAA-AsAID0AALMNACBAAAD5CwAgiQYAALINADCKBgAABQAQiwYAALINADCMBgIApAwAIY0GAQD0CwAhkgZAAPULACGTBkAA9gsAIb8GAgCkDAAhAQAAAAUAIAQEAACbGgAgPQAA5BsAIEAAAJwaACCTBgAAtA0AIAsEAAD4CwAgPQAAsw0AIEAAAPkLACCJBgAAsg0AMIoGAAAFABCLBgAAsg0AMIwGAgAAAAGNBgEA9AsAIZIGQAD1CwAhkwZAAPYLACG_BgIApAwAIQMAAAAFACABAAAHADACAAAIACA1BQAAwhoAIAkAAMMaACAMAADhGwAgDgAAsxsAIBEAAMEbACATAADCGwAgFwAAxBsAIBgAALobACAbAAC0GwAgHgAAtRsAIB8AALsbACAjAAC8GwAgJAAAvRsAICgAAL4bACAsAADAGwAgLgAAvxsAIDQAALcbACA1AAC5GwAgOQAAuBsAIDoAALYbACA8AADjGwAgPQAA5BsAID4AANEbACA_AADNGwAgQAAAnBoAIEEAAOUbACBCAADmGwAgQwAA5xsAIEQAAOgbACBFAADpGwAgRgAA6hsAIEcAAOsbACBIAADsGwAgSQAA7RsAIEoAAO4bACBLAADvGwAgTAAA8BsAIE0AAPEbACBOAADyGwAgTwAA8xsAIFAAAPQbACCjBgAAtA0AIL8GAAC0DQAgwAYAALQNACDGBgAAtA0AIMcGAAC0DQAgzAYAALQNACDNBgAAtA0AIM4GAAC0DQAgzwYAALQNACDQBgAAtA0AINEGAAC0DQAg0wYAALQNACA7BQAA_wsAIAkAAIAMACAMAACUDQAgDgAAmgwAIBEAALwMACATAAC9DAAgFwAAwwwAIBgAAKYMACAbAACeDAAgHgAAnwwAIB8AAKgMACAjAACpDAAgJAAAqgwAICgAAK4MACAsAAC4DAAgLgAAsgwAIDQAAKEMACA1AACjDAAgOQAAogwAIDoAAKAMACA8AACfDQAgPQAAoA0AID4AAOMMACA_AADZDAAgQAAA-QsAIEEAAKINACBCAACjDQAgQwAApA0AIEQAAKUNACBFAACmDQAgRgAApw0AIEcAAKgNACBIAACpDQAgSQAAqg0AIEoAAKsNACBLAACsDQAgTAAArQ0AIE0AAK4NACBOAACvDQAgTwAAsA0AIFAAALENACCJBgAAoQ0AMIoGAAADABCLBgAAoQ0AMIwGAgAAAAGNBgEAAAABowYBAP4LACG_BgIAlwwAIcAGAgCXDAAhxgYCAJcMACHHBgIAlwwAIcwGAQD-CwAhzQYBAP4LACHOBgEA_gsAIc8GAgCXDAAh0AYBAP4LACHRBgEA_gsAIdIGQAD1CwAh0wZAAPYLACEDAAAAAwAgAQAACgAwAgAACwAgGgcAAJkMACAQAADCDAAgFwAAwwwAICwAALgMACA8AACfDQAgPQAAoA0AID4AAOMMACA_AADZDAAgiQYAAJ4NADCKBgAADQAQiwYAAJ4NADCMBgIApAwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIZ8GAgCkDAAhvgYBAPQLACG_BgEA_gsAIcAGAQD-CwAhwQYBAP4LACHCBgEA_gsAIcMGAQD-CwAhxAYBAP4LACHFBgEA_gsAIcYGAgCXDAAhxwYCAJcMACEUBwAAshsAIBAAAMMbACAXAADEGwAgLAAAwBsAIDwAAOMbACA9AADkGwAgPgAA0RsAID8AAM0bACCRBgAAtA0AIJIGAAC0DQAgkwYAALQNACC_BgAAtA0AIMAGAAC0DQAgwQYAALQNACDCBgAAtA0AIMMGAAC0DQAgxAYAALQNACDFBgAAtA0AIMYGAAC0DQAgxwYAALQNACAaBwAAmQwAIBAAAMIMACAXAADDDAAgLAAAuAwAIDwAAJ8NACA9AACgDQAgPgAA4wwAID8AANkMACCJBgAAng0AMIoGAAANABCLBgAAng0AMIwGAgAAAAGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGfBgIAAAABvgYBAAAAAb8GAQD-CwAhwAYBAP4LACHBBgEA_gsAIcIGAQD-CwAhwwYBAP4LACHEBgEA_gsAIcUGAQD-CwAhxgYCAJcMACHHBgIAlwwAIQMAAAANACABAAAOADACAAAPACAXBQAA_wsAIAkAAIAMACA8AQD-CwAhPQEA_gsAIYkGAAD9CwAwigYAABEAEIsGAAD9CwAwjAYCAKQMACGSBkAA9gsAIZMGQAD2CwAhowYBAP4LACHEBgEA_gsAIdAGAQD-CwAh0QYBAP4LACHgBgEA9AsAIeEGAQD-CwAh4gYBAPQLACHjBkAA9QsAIeQGAQD0CwAh5QYBAPQLACHmBgEA_gsAIecGAQD-CwAh6AYBAP4LACEBAAAAEQAgFQYAAJoNACAPAACZDAAgEQAAvAwAIBUAAJsNACAWAACcDQAgGgAAnQ0AIDQAAKEMACA7AACjDAAgiQYAAJgNADCKBgAAEwAQiwYAAJgNADCMBgIApAwAIY0GAQD0CwAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhogYBAPQLACGjBgEA_gsAIaQGAQD0CwAhpgYAAJkNpgYipwYCAJcMACENBgAA4hsAIA8AALIbACARAADBGwAgFQAAxhsAIBYAANsbACAaAADPGwAgNAAAtxsAIDsAALkbACCRBgAAtA0AIJIGAAC0DQAgkwYAALQNACCjBgAAtA0AIKcGAAC0DQAgFQYAAJoNACAPAACZDAAgEQAAvAwAIBUAAJsNACAWAACcDQAgGgAAnQ0AIDQAAKEMACA7AACjDAAgiQYAAJgNADCKBgAAEwAQiwYAAJgNADCMBgIAAAABjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGiBgEAAAABowYBAP4LACGkBgEA9AsAIaYGAACZDaYGIqcGAgCXDAAhAwAAABMAIAEAABQAMAIAABUAIA8GAACWDQAgBwAAmQwAIAgAAJMNACALAACXDQAgDAAAlA0AIIkGAACVDQAwigYAABcAEIsGAACVDQAwjAYCAKQMACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGnBgIApAwAId8GAgCXDAAh_AYCAJcMACEKBgAA4hsAIAcAALIbACAIAADgGwAgCwAA3xsAIAwAAOEbACCRBgAAtA0AIJIGAAC0DQAgkwYAALQNACDfBgAAtA0AIPwGAAC0DQAgDwYAAJYNACAHAACZDAAgCAAAkw0AIAsAAJcNACAMAACUDQAgiQYAAJUNADCKBgAAFwAQiwYAAJUNADCMBgIAAAABkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhpwYCAKQMACHfBgIAlwwAIfwGAgCXDAAhAwAAABcAIAEAABgAMAIAABkAIAwHAACZDAAgCQAAgAwAIA4AAJoMACCJBgAAlgwAMIoGAAAbABCLBgAAlgwAMIwGAgCkDAAhjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGhBiAAmAwAIQEAAAAbACABAAAAAwAgDgcAAJkMACAIAACTDQAgCQAAgAwAIAwAAJQNACCJBgAAkg0AMIoGAAAeABCLBgAAkg0AMIwGAgCkDAAhjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGhBiAAmAwAId8GAgCXDAAhCQcAALIbACAIAADgGwAgCQAAwxoAIAwAAOEbACCRBgAAtA0AIJIGAAC0DQAgkwYAALQNACChBgAAtA0AIN8GAAC0DQAgDgcAAJkMACAIAACTDQAgCQAAgAwAIAwAAJQNACCJBgAAkg0AMIoGAAAeABCLBgAAkg0AMIwGAgAAAAGNBgEA9AsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaEGIACYDAAh3wYCAJcMACEDAAAAHgAgAQAAHwAwAgAAIAAgAQAAABsAIAEAAAADACADAAAAFwAgAQAAGAAwAgAAGQAgEAcAAJkMACAKAACQDQAgCwAAkQ0AIIkGAACPDQAwigYAACUAEIsGAACPDQAwjAYCAKQMACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACH7BgIApAwAIfwGAgCkDAAh_QYgALUMACH-BiAAtQwAIf8GQAD2CwAhgAdAAPYLACEIBwAAshsAIAoAAN4bACALAADfGwAgkQYAALQNACCSBgAAtA0AIJMGAAC0DQAg_wYAALQNACCABwAAtA0AIBEHAACZDAAgCgAAkA0AIAsAAJENACCJBgAAjw0AMIoGAAAlABCLBgAAjw0AMIwGAgAAAAGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACH7BgIApAwAIfwGAgCkDAAh_QYgALUMACH-BiAAtQwAIf8GQAD2CwAhgAdAAPYLACGUBwAAjg0AIAMAAAAlACABAAAmADACAAAnACABAAAAAwAgAQAAABcAIAEAAAAlACADAAAAFwAgAQAAGAAwAgAAGQAgAQAAAB4AIAEAAAAXACABAAAAHgAgAQAAAAMAIAMAAAAlACABAAAmADACAAAnACABAAAAJQAgAQAAABMAIAEAAAAXACABAAAAAwAgDQcAAJkMACAQAADCDAAgEgAAig0AIIkGAACNDQAwigYAADYAEIsGAACNDQAwjAYCAKQMACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGfBgIApAwAIaAGAgCkDAAhoQYgAJgMACEHBwAAshsAIBAAAMMbACASAADcGwAgkQYAALQNACCSBgAAtA0AIJMGAAC0DQAgoQYAALQNACAOBwAAmQwAIBAAAMIMACASAACKDQAgiQYAAI0NADCKBgAANgAQiwYAAI0NADCMBgIAAAABkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhnwYCAKQMACGgBgIApAwAIaEGIACYDAAhkwcAAIwNACADAAAANgAgAQAANwAwAgAAOAAgAQAAAAMAIAMAAAA2ACABAAA3ADACAAA4ACANBwAAmQwAIBIAAIoNACAUAACLDQAgiQYAAIkNADCKBgAAPAAQiwYAAIkNADCMBgIApAwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaAGAgCkDAAhoQYgAJgMACHYBgIApAwAIQcHAACyGwAgEgAA3BsAIBQAAN0bACCRBgAAtA0AIJIGAAC0DQAgkwYAALQNACChBgAAtA0AIA4HAACZDAAgEgAAig0AIBQAAIsNACCJBgAAiQ0AMIoGAAA8ABCLBgAAiQ0AMIwGAgAAAAGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGgBgIApAwAIaEGIACYDAAh2AYCAKQMACGSBwAAiA0AIAMAAAA8ACABAAA9ADACAAA-ACABAAAAAwAgAwAAADwAIAEAAD0AMAIAAD4AIAEAAAA8ACABAAAAAwAgAQAAADYAIAEAAAA8ACABAAAAAwAgAQAAAA0AIA8HAACZDAAgEAAAwgwAIBcAAMMMACCJBgAAwQwAMIoGAABIABCLBgAAwQwAMIwGAgCkDAAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhnwYCAKQMACHEBgEA9AsAIc4GAQD0CwAh9AYBAP4LACH1BgEA_gsAIQEAAABIACABAAAAAwAgDAcAAJkMACAVAADLDAAgFgAAhw0AIIkGAACGDQAwigYAAEsAEIsGAACGDQAwjAYCAKQMACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGqBgIApAwAIboGAgCkDAAhBgcAALIbACAVAADGGwAgFgAA2xsAIJEGAAC0DQAgkgYAALQNACCTBgAAtA0AIA0HAACZDAAgFQAAywwAIBYAAIcNACCJBgAAhg0AMIoGAABLABCLBgAAhg0AMIwGAgAAAAGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGqBgIApAwAIboGAgCkDAAhkQcAAIUNACADAAAASwAgAQAATAAwAgAATQAgAQAAAAMAIAEAAABLACARBwAAmQwAIBAAAMIMACAZAACEDQAgGwAAngwAIDUAAKMMACA5AACiDAAgiQYAAIMNADCKBgAAUQAQiwYAAIMNADCMBgIApAwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIZ8GAgCkDAAhtgYBAPQLACG3BgIApAwAIbgGAQD-CwAhAQAAAFEAIAEAAAADACAKBwAAshsAIBAAAMMbACAZAADaGwAgGwAAtBsAIDUAALkbACA5AAC4GwAgkQYAALQNACCSBgAAtA0AIJMGAAC0DQAguAYAALQNACARBwAAmQwAIBAAAMIMACAZAACEDQAgGwAAngwAIDUAAKMMACA5AACiDAAgiQYAAIMNADCKBgAAUQAQiwYAAIMNADCMBgIAAAABkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhnwYCAAAAAbYGAQD0CwAhtwYCAKQMACG4BgEA_gsAIQMAAABRACABAABUADACAABVACABAAAAUQAgAQAAAAMAIBAHAACZDAAgGgAA4AwAIBwAANQMACAhAADXDAAgLQAA0wwAIIkGAACCDQAwigYAAFkAEIsGAACCDQAwjAYCAKQMACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGuBgIApAwAIa8GAgCkDAAhsgYCAKQMACG1BgIApAwAIQgHAACyGwAgGgAAzxsAIBwAAMkbACAhAADMGwAgLQAAyBsAIJEGAAC0DQAgkgYAALQNACCTBgAAtA0AIBEHAACZDAAgGgAA4AwAIBwAANQMACAhAADXDAAgLQAA0wwAIIkGAACCDQAwigYAAFkAEIsGAACCDQAwjAYCAAAAAZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIa4GAgCkDAAhrwYCAKQMACGyBgIApAwAIbUGAgCkDAAhkAcAAIENACADAAAAWQAgAQAAWgAwAgAAWwAgAQAAAAMAIAMAAABZACABAABaADACAABbACAMBwAAmQwAIBwAANQMACAdAAD0DAAgiQYAAIANADCKBgAAXwAQiwYAAIANADCMBgIApAwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIa8GAgCkDAAhygYCAKQMACEGBwAAshsAIBwAAMkbACAdAADWGwAgkQYAALQNACCSBgAAtA0AIJMGAAC0DQAgDQcAAJkMACAcAADUDAAgHQAA9AwAIIkGAACADQAwigYAAF8AEIsGAACADQAwjAYCAAAAAZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIa8GAgCkDAAhygYCAKQMACGPBwAA_wwAIAMAAABfACABAABgADACAABhACABAAAAAwAgDwcAAJkMACAcAADUDAAgJgAA7QwAIIkGAAD-DAAwigYAAGQAEIsGAAD-DAAwjAYCAKQMACGNBgEA_gsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaYGAADJDL0GIqwGQAD1CwAhrwYCAKQMACHeBgIApAwAIQcHAACyGwAgHAAAyRsAICYAAM4bACCNBgAAtA0AIJEGAAC0DQAgkgYAALQNACCTBgAAtA0AIBAHAACZDAAgHAAA1AwAICYAAO0MACCJBgAA_gwAMIoGAABkABCLBgAA_gwAMIwGAgAAAAGNBgEA_gsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaYGAADJDL0GIqwGQAD1CwAhrwYCAKQMACHeBgIApAwAIY4HAAD9DAAgAwAAAGQAIAEAAGUAMAIAAGYAIAEAAAADACABAAAAAwAgHAcAAJkMACAbAACeDAAgHQAA9AwAICAAAPkMACAhAADXDAAgIgAA-gwAICoAAPsMACArAAD8DAAgLAAAuAwAIDQAAKEMACA1AACjDAAgOQAAogwAIIkGAAD4DAAwigYAAGoAEIsGAAD4DAAwjAYCAKQMACGNBgEA9AsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIbIGAgCkDAAhyQYCAJcMACHKBgIApAwAIfYGAgCkDAAh9wYCAKQMACH4BgIApAwAIfkGAgCkDAAh-gYCAKQMACEQBwAAshsAIBsAALQbACAdAADWGwAgIAAA1xsAICEAAMwbACAiAADVGwAgKgAA2BsAICsAANkbACAsAADAGwAgNAAAtxsAIDUAALkbACA5AAC4GwAgkQYAALQNACCSBgAAtA0AIJMGAAC0DQAgyQYAALQNACAdBwAAmQwAIBsAAJ4MACAdAAD0DAAgIAAA-QwAICEAANcMACAiAAD6DAAgKgAA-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gAAyQy9BiKqBgIApAwAIbsGAgCkDAAhBgcAALIbACAVAADGGwAgNwAAxRsAIJEGAAC0DQAgkgYAALQNACCTBgAAtA0AIA4HAACZDAAgFQAAywwAIDcAAMoMACCJBgAAyAwAMIoGAADGAQAQiwYAAMgMADCMBgIAAAABkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhpgYAAMkMvQYiqgYCAKQMACG7BgIApAwAIYMHAADHDAAgAwAAAMYBACABAADHAQAwAgAAyAEAIAEAAAADACABAAAAxgEAIAEAAACfAQAgAwAAAJ8BACABAACgAQAwAgAAoQEAIAMAAACvAQAgAQAAsAEAMAIAALEBACABAAAAlQEAIAEAAABZACABAAAAmgEAIAEAAACfAQAgAQAAAK8BACADAAAAlQEAIAEAAJYBADACAACXAQAgAwAAAFkAIAEAAFoAMAIAAFsAIAMAAACmAQAgAQAApwEAMAIAAKgBACADAAAAegAgAQAAewAwAgAAfAAgAwAAAK8BACABAACwAQAwAgAAsQEAIAMAAACaAQAgAQAAmwEAMAIAAJwBACABAAAAagAgAQAAAJUBACABAAAAWQAgAQAAAKYBACABAAAAegAgAQAAAK8BACABAAAAmgEAIAEAAAADACADAAAAZAAgAQAAZQAwAgAAZgAgAwAAAK8BACABAACwAQAwAgAAsQEAIAMAAACCAQAgAQAAgwEAMAIAAIQBACABAAAAZAAgAQAAAK8BACABAAAAggEAIAMAAACvAQAgAQAAsAEAMAIAALEBACADAAAAmgEAIAEAAJsBADACAACcAQAgAwAAAJ8BACABAACgAQAwAgAAoQEAIAEAAABZACABAAAAXwAgAQAAAGQAIAEAAACvAQAgAQAAAJoBACABAAAAnwEAIAEAAAADACADAAAAmgEAIAEAAJsBADACAACcAQAgAwAAAJ8BACABAACgAQAwAgAAoQEAIAEAAABZACABAAAAmgEAIAEAAACfAQAgAwAAAJ8BACABAACgAQAwAgAAoQEAIAMAAACvAQAgAQAAsAEAMAIAALEBACABAAAANgAgAQAAAJ8BACABAAAArwEAIAEAAAAFACAKAwAA9wsAIAQAAPgLACBAAAD5CwAgiQYAAPMLADCKBgAA_QEAEIsGAADzCwAwjAYCAKQMACGNBgEA9AsAIZIGQAD1CwAhkwZAAPYLACEBAAAA_QEAIAMAAABLACABAABMADACAABNACADAAAAlQEAIAEAAJYBADACAACXAQAgAQAAAAMAIAMAAADGAQAgAQAAxwEAMAIAAMgBACADAAAAtQEAIAEAALYBADACAAC3AQAgAQAAAEsAIAEAAACVAQAgAQAAAMYBACABAAAAtQEAIAEAAAAFACABAAAAAwAgAQAAAA0AIAMAAAADACABAAAKADACAAALACADAAAADQAgAQAADgAwAgAADwAgAQAAAAMAIAEAAAANACABAAAA_QEAIAMAAAB1ACABAAB2ADACAAB3ACAJBwAAshsAIB8AALsbACAjAAC8GwAgJAAAvRsAIJEGAAC0DQAgkgYAALQNACCTBgAAtA0AIKEGAAC0DQAguQYAALQNACAPBwAAmQwAIB8AAKgMACAjAACpDAAgJAAAqgwAIIkGAADGDAAwigYAAHEAEIsGAADGDAAwjAYCAAAAAY0GAQAAAAGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGhBiAAmAwAIagGAQAAAAG5BgEA_gsAIQMAAABxACABAACRAgAwAgAAkgIAIAoHAACZDAAgHwAAqAwAIIkGAADFDAAwigYAAJQCABCLBgAAxQwAMIwGAgCkDAAhjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACEFBwAAshsAIB8AALsbACCRBgAAtA0AIJIGAAC0DQAgkwYAALQNACALBwAAmQwAIB8AAKgMACCJBgAAxQwAMIoGAACUAgAQiwYAAMUMADCMBgIAAAABjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGBBwAAxAwAIAMAAACUAgAgAQAAlQIAMAIAAJYCACADAAAAagAgAQAAawAwAgAAbAAgCAcAALIbACAQAADDGwAgFwAAxBsAIJEGAAC0DQAgkgYAALQNACCTBgAAtA0AIPQGAAC0DQAg9QYAALQNACAPBwAAmQwAIBAAAMIMACAXAADDDAAgiQYAAMEMADCKBgAASAAQiwYAAMEMADCMBgIAAAABkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhnwYCAAAAAcQGAQD0CwAhzgYBAPQLACH0BgEA_gsAIfUGAQD-CwAhAwAAAEgAIAEAAJkCADACAACaAgAgDQcAAJkMACAfAACoDAAgiQYAAMAMADCKBgAAnAIAEIsGAADADAAwjAYCAKQMACGNBgEA9AsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIbkGAQD-CwAh6QYBAP4LACHqBgEA_gsAIQgHAACyGwAgHwAAuxsAIJEGAAC0DQAgkgYAALQNACCTBgAAtA0AILkGAAC0DQAg6QYAALQNACDqBgAAtA0AIA4HAACZDAAgHwAAqAwAIIkGAADADAAwigYAAJwCABCLBgAAwAwAMIwGAgAAAAGNBgEA9AsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIbkGAQD-CwAh6QYBAP4LACHqBgEA_gsAIYEHAAC_DAAgAwAAAJwCACABAACdAgAwAgAAngIAIAwHAACZDAAgEwAAvQwAIIkGAAC-DAAwigYAAKACABCLBgAAvgwAMIwGAgCkDAAhjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGhBiAAmAwAIbkGAQD-CwAhBwcAALIbACATAADCGwAgkQYAALQNACCSBgAAtA0AIJMGAAC0DQAgoQYAALQNACC5BgAAtA0AIAwHAACZDAAgEwAAvQwAIIkGAAC-DAAwigYAAKACABCLBgAAvgwAMIwGAgAAAAGNBgEAAAABkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhoQYgAJgMACG5BgEA_gsAIQMAAACgAgAgAQAAoQIAMAIAAKICACADAAAAlQEAIAEAAJYBADACAACXAQAgDQcAAJkMACARAAC8DAAgEwAAvQwAIIkGAAC7DAAwigYAAKUCABCLBgAAuwwAMIwGAgCkDAAhjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGhBiAAmAwAIbkGAQD-CwAhCAcAALIbACARAADBGwAgEwAAwhsAIJEGAAC0DQAgkgYAALQNACCTBgAAtA0AIKEGAAC0DQAguQYAALQNACANBwAAmQwAIBEAALwMACATAAC9DAAgiQYAALsMADCKBgAApQIAEIsGAAC7DAAwjAYCAAAAAY0GAQAAAAGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGhBiAAmAwAIbkGAQD-CwAhAwAAAKUCACABAACmAgAwAgAApwIAIAoHAACZDAAgHwAAqAwAIIkGAAC6DAAwigYAAKkCABCLBgAAugwAMIwGAgCkDAAhjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACEFBwAAshsAIB8AALsbACCRBgAAtA0AIJIGAAC0DQAgkwYAALQNACALBwAAmQwAIB8AAKgMACCJBgAAugwAMIoGAACpAgAQiwYAALoMADCMBgIAAAABjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGBBwAAuQwAIAMAAACpAgAgAQAAqgIAMAIAAKsCACADAAAADQAgAQAADgAwAgAADwAgAwAAAEsAIAEAAEwAMAIAAE0AIAMAAABfACABAABgADACAABhACADAAAAUQAgAQAAVAAwAgAAVQAgAwAAAFkAIAEAAFoAMAIAAFsAIAMAAAATACABAAAUADACAAAVACADAAAANgAgAQAANwAwAgAAOAAgEwcAAJkMACAbAACeDAAgHwAAqAwAICQAAKoMACAsAAC4DAAgLgAAsgwAIDQAAKEMACA5AACiDAAgiQYAALcMADCKBgAAtAIAEIsGAAC3DAAwjAYCAKQMACGNBgEA9AsAIY4GQAD2CwAhjwZAAPYLACGQBiAAtQwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIQ0HAACyGwAgGwAAtBsAIB8AALsbACAkAAC9GwAgLAAAwBsAIC4AAL8bACA0AAC3GwAgOQAAuBsAII4GAAC0DQAgjwYAALQNACCRBgAAtA0AIJIGAAC0DQAgkwYAALQNACAUBwAAmQwAIBsAAJ4MACAfAACoDAAgJAAAqgwAICwAALgMACAuAACyDAAgNAAAoQwAIDkAAKIMACCJBgAAtwwAMIoGAAC0AgAQiwYAALcMADCMBgIAAAABjQYBAPQLACGOBkAA9gsAIY8GQAD2CwAhkAYgALUMACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGBBwAAtgwAIAMAAAC0AgAgAQAAtQIAMAIAALYCACAIBwAAshsAIC4AAL8bACA0AAC3GwAgNQAAuRsAIJEGAAC0DQAgkgYAALQNACCTBgAAtA0AIKEGAAC0DQAgDwcAAJkMACAuAACyDAAgNAAAoQwAIDUAAKMMACCJBgAAtAwAMIoGAACjAQAQiwYAALQMADCMBgIAAAABjQYBAPQLACGQBiAAtQwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaEGIACYDAAhgQcAALMMACADAAAAowEAIAEAALgCADACAAC5AgAgAwAAAKYBACABAACnAQAwAgAAqAEAIAMAAABkACABAABlADACAABmACADAAAArwEAIAEAALABADACAACxAQAgBwcAALIbACAuAAC_GwAgNAAAtxsAIJEGAAC0DQAgkgYAALQNACCTBgAAtA0AIKEGAAC0DQAgDwcAAJkMACAuAACyDAAgNAAAoQwAIIkGAACxDAAwigYAAKsBABCLBgAAsQwAMIwGAgAAAAGNBgEA9AsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaEGIACYDAAhqAYBAPQLACGBBwAArwwAIIIHAACwDAAgAwAAAKsBACABAAC-AgAwAgAAvwIAIAMAAACCAQAgAQAAgwEAMAIAAIQBACAKBwAAmQwAICgAAK4MACCJBgAArQwAMIoGAADCAgAQiwYAAK0MADCMBgIApAwAIY0GAQD0CwAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhBQcAALIbACAoAAC-GwAgkQYAALQNACCSBgAAtA0AIJMGAAC0DQAgCgcAAJkMACAoAACuDAAgiQYAAK0MADCKBgAAwgIAEIsGAACtDAAwjAYCAAAAAY0GAQAAAAGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACEDAAAAwgIAIAEAAMMCADACAADEAgAgCgcAAJkMACAkAACqDAAgiQYAAKwMADCKBgAAxgIAEIsGAACsDAAwjAYCAKQMACGNBgEA9AsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIQUHAACyGwAgJAAAvRsAIJEGAAC0DQAgkgYAALQNACCTBgAAtA0AIAsHAACZDAAgJAAAqgwAIIkGAACsDAAwigYAAMYCABCLBgAArAwAMIwGAgAAAAGNBgEA9AsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIYEHAACrDAAgAwAAAMYCACABAADHAgAwAgAAyAIAIAMAAAB6ACABAAB7ADACAAB8ACADAAAAPAAgAQAAPQAwAgAAPgAgDgcAAJkMACAeAACfDAAgHwAAqAwAICMAAKkMACAkAACqDAAgiQYAAKcMADCKBgAAzAIAEIsGAACnDAAwjAYCAKQMACGNBgEA9AsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaEGIACYDAAhCQcAALIbACAeAAC1GwAgHwAAuxsAICMAALwbACAkAAC9GwAgkQYAALQNACCSBgAAtA0AIJMGAAC0DQAgoQYAALQNACADAAAAzAIAIAEAAM0CADACAAABACALBwAAmQwAIBgAAKYMACCJBgAApQwAMIoGAADPAgAQiwYAAKUMADCMBgIApAwAIY0GAQD0CwAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhoQYgAJgMACEGBwAAshsAIBgAALobACCRBgAAtA0AIJIGAAC0DQAgkwYAALQNACChBgAAtA0AIAsHAACZDAAgGAAApgwAIIkGAAClDAAwigYAAM8CABCLBgAApQwAMIwGAgAAAAGNBgEAAAABkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhoQYgAJgMACEDAAAAzwIAIAEAANACADACAADRAgAgEgcAAJkMACAbAACeDAAgHgAAnwwAIDQAAKEMACA1AACjDAAgOQAAogwAIDoAAKAMACCJBgAAnQwAMIoGAADTAgAQiwYAAJ0MADCMBgIApAwAIY0GAQD0CwAhkQYCAJcMACGSBkAA9QsAIZMGQAD1CwAhoQYgAJgMACGoBgEA9AsAIbkGAQD-CwAhCgcAALIbACAbAAC0GwAgHgAAtRsAIDQAALcbACA1AAC5GwAgOQAAuBsAIDoAALYbACCRBgAAtA0AIKEGAAC0DQAguQYAALQNACAUBwAAmQwAIBsAAJ4MACAeAACfDAAgNAAAoQwAIDUAAKMMACA5AACiDAAgOgAAoAwAIIkGAACdDAAwigYAANMCABCLBgAAnQwAMIwGAgAAAAGNBgEA9AsAIZEGAgCXDAAhkgZAAPULACGTBkAA9QsAIaEGIACYDAAhqAYBAPQLACG5BgEA_gsAIYEHAACbDAAgggcAAJwMACADAAAA0wIAIAEAANQCADACAADVAgAgAwAAAJoBACABAACbAQAwAgAAnAEAIAcHAACyGwAgCQAAwxoAIA4AALMbACCRBgAAtA0AIJIGAAC0DQAgkwYAALQNACChBgAAtA0AIAwHAACZDAAgCQAAgAwAIA4AAJoMACCJBgAAlgwAMIoGAAAbABCLBgAAlgwAMIwGAgAAAAGNBgEA9AsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaEGIACYDAAhAwAAABsAIAEAANgCADACAADZAgAgAwAAABcAIAEAABgAMAIAABkAIAMAAAAeACABAAAfADACAAAgACADAAAAJQAgAQAAJgAwAgAAJwAgAwAAAJ8BACABAACgAQAwAgAAoQEAIAMAAADGAQAgAQAAxwEAMAIAAMgBACADAAAAtQEAIAEAALYBADACAAC3AQAgAQAAAHUAIAEAAABxACABAAAAlAIAIAEAAABqACABAAAASAAgAQAAAJwCACABAAAAoAIAIAEAAACVAQAgAQAAAKUCACABAAAAqQIAIAEAAAANACABAAAASwAgAQAAAF8AIAEAAABRACABAAAAWQAgAQAAABMAIAEAAAA2ACABAAAAtAIAIAEAAACjAQAgAQAAAKYBACABAAAAZAAgAQAAAK8BACABAAAAqwEAIAEAAACCAQAgAQAAAMICACABAAAAxgIAIAEAAAB6ACABAAAAPAAgAQAAAMwCACABAAAAzwIAIAEAAADTAgAgAQAAAJoBACABAAAAGwAgAQAAABcAIAEAAAAeACABAAAAJQAgAQAAAJ8BACABAAAAxgEAIAEAAAC1AQAgAwAAAGoAIAEAAGsAMAIAAGwAIAMAAABfACABAABgADACAABhACADAAAAdQAgAQAAdgAwAgAAdwAgAwAAAHoAIAEAAHsAMAIAAHwAIAEAAABqACABAAAAXwAgAQAAAHUAIAEAAAB6ACABAAAAAQAgAwAAAMwCACABAADNAgAwAgAAAQAgAwAAAMwCACABAADNAgAwAgAAAQAgAwAAAMwCACABAADNAgAwAgAAAQAgCwcAALEbACAeAADNFQAgHwAAzBUAICMAAM4VACAkAADPFQAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGhBiAAAAABAVYAAJQDACAGjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGhBiAAAAABAVYAAJYDADABVgAAlgMAMAEAAAADACALBwAAsBsAIB4AAJkVACAfAACYFQAgIwAAmhUAICQAAJsVACCMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhoQYgAKsQACECAAAAAQAgVgAAmgMAIAaMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhoQYgAKsQACECAAAAzAIAIFYAAJwDACACAAAAzAIAIFYAAJwDACABAAAAAwAgAwAAAAEAIF0AAJQDACBeAACaAwAgAQAAAAEAIAEAAADMAgAgCQ0AAKsbACBjAACsGwAgZAAArxsAIGUAAK4bACBmAACtGwAgkQYAALQNACCSBgAAtA0AIJMGAAC0DQAgoQYAALQNACAJiQYAAJUMADCKBgAApAMAEIsGAACVDAAwjAYCALILACGNBgEAswsAIZEGAgC2CwAhkgZAALQLACGTBkAAtAsAIaEGIADECwAhAwAAAMwCACABAACjAwAwYgAApAMAIAMAAADMAgAgAQAAzQIAMAIAAAEAIAEAAABhACABAAAAYQAgAwAAAF8AIAEAAGAAMAIAAGEAIAMAAABfACABAABgADACAABhACADAAAAXwAgAQAAYAAwAgAAYQAgCQcAANwSACAcAAC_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-FAAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaEGIACrEAAhAgAAANECACBWAAD6AwAgBowGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGhBiAAqxAAIQIAAADPAgAgVgAA_AMAIAIAAADPAgAgVgAA_AMAIAEAAAADACADAAAA0QIAIF0AAPQDACBeAAD6AwAgAQAAANECACABAAAAzwIAIAkNAACTGwAgYwAAlBsAIGQAAJcbACBlAACWGwAgZgAAlRsAIJEGAAC0DQAgkgYAALQNACCTBgAAtA0AIKEGAAC0DQAgCYkGAACRDAAwigYAAIQEABCLBgAAkQwAMIwGAgCyCwAhjQYBALMLACGRBgIAtgsAIZIGQAC0CwAhkwZAALQLACGhBiAAxAsAIQMAAADPAgAgAQAAgwQAMGIAAIQEACADAAAAzwIAIAEAANACADACAADRAgAgAQAAANkCACABAAAA2QIAIAMAAAAbACABAADYAgAwAgAA2QIAIAMAAAAbACABAADYAgAwAgAA2QIAIAMAAAAbACABAADYAgAwAgAA2QIAIAkHAACSGwAgCQAA3RQAIA4AANwUACCMBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaEGIAAAAAEBVgAAjAQAIAaMBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaEGIAAAAAEBVgAAjgQAMAFWAACOBAAwAQAAAAMAIAkHAACRGwAgCQAAxhQAIA4AAMUUACCMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhoQYgAKsQACECAAAA2QIAIFYAAJIEACAGjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaEGIACrEAAhAgAAABsAIFYAAJQEACACAAAAGwAgVgAAlAQAIAEAAAADACADAAAA2QIAIF0AAIwEACBeAACSBAAgAQAAANkCACABAAAAGwAgCQ0AAIwbACBjAACNGwAgZAAAkBsAIGUAAI8bACBmAACOGwAgkQYAALQNACCSBgAAtA0AIJMGAAC0DQAgoQYAALQNACAJiQYAAJAMADCKBgAAnAQAEIsGAACQDAAwjAYCALILACGNBgEAswsAIZEGAgC2CwAhkgZAALQLACGTBkAAtAsAIaEGIADECwAhAwAAABsAIAEAAJsEADBiAACcBAAgAwAAABsAIAEAANgCADACAADZAgAgAQAAABkAIAEAAAAZACADAAAAFwAgAQAAGAAwAgAAGQAgAwAAABcAIAEAABgAMAIAABkAIAMAAAAXACABAAAYADACAAAZACAMBgAApxQAIAcAAKkUACAIAACoFAAgCwAAuRQAIAwAAKoUACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABpwYCAAAAAd8GAgAAAAH8BgIAAAABAVYAAKQEACAHjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAacGAgAAAAHfBgIAAAAB_AYCAAAAAQFWAACmBAAwAVYAAKYEADABAAAAGwAgAQAAAB4AIAEAAAADACAMBgAAmRQAIAcAAJsUACAIAACaFAAgCwAAtxQAIAwAAJwUACCMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIacGAgC9DQAh3wYCAL4NACH8BgIAvg0AIQIAAAAZACBWAACsBAAgB4wGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhpwYCAL0NACHfBgIAvg0AIfwGAgC-DQAhAgAAABcAIFYAAK4EACACAAAAFwAgVgAArgQAIAEAAAAbACABAAAAHgAgAQAAAAMAIAMAAAAZACBdAACkBAAgXgAArAQAIAEAAAAZACABAAAAFwAgCg0AAIcbACBjAACIGwAgZAAAixsAIGUAAIobACBmAACJGwAgkQYAALQNACCSBgAAtA0AIJMGAAC0DQAg3wYAALQNACD8BgAAtA0AIAqJBgAAjwwAMIoGAAC4BAAQiwYAAI8MADCMBgIAsgsAIZEGAgC2CwAhkgZAALQLACGTBkAAtAsAIacGAgCyCwAh3wYCALYLACH8BgIAtgsAIQMAAAAXACABAAC3BAAwYgAAuAQAIAMAAAAXACABAAAYADACAAAZACABAAAAJwAgAQAAACcAIAMAAAAlACABAAAmADACAAAnACADAAAAJQAgAQAAJgAwAgAAJwAgAwAAACUAIAEAACYAMAIAACcAIA0HAACNFAAgCgAA8xMAIAsAAPQTACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAAB-wYCAAAAAfwGAgAAAAH9BiAAAAAB_gYgAAAAAf8GQAAAAAGAB0AAAAABAVYAAMAEACAKjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAfsGAgAAAAH8BgIAAAAB_QYgAAAAAf4GIAAAAAH_BkAAAAABgAdAAAAAAQFWAADCBAAwAVYAAMIEADABAAAAAwAgDQcAAIsUACAKAADwEwAgCwAA8RMAIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAh-wYCAL0NACH8BgIAvQ0AIf0GIAC8DQAh_gYgALwNACH_BkAAuw0AIYAHQAC7DQAhAgAAACcAIFYAAMYEACAKjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACH7BgIAvQ0AIfwGAgC9DQAh_QYgALwNACH-BiAAvA0AIf8GQAC7DQAhgAdAALsNACECAAAAJQAgVgAAyAQAIAIAAAAlACBWAADIBAAgAQAAAAMAIAMAAAAnACBdAADABAAgXgAAxgQAIAEAAAAnACABAAAAJQAgCg0AAIIbACBjAACDGwAgZAAAhhsAIGUAAIUbACBmAACEGwAgkQYAALQNACCSBgAAtA0AIJMGAAC0DQAg_wYAALQNACCABwAAtA0AIA2JBgAAjgwAMIoGAADQBAAQiwYAAI4MADCMBgIAsgsAIZEGAgC2CwAhkgZAALQLACGTBkAAtAsAIfsGAgCyCwAh_AYCALILACH9BiAAtQsAIf4GIAC1CwAh_wZAALQLACGAB0AAtAsAIQMAAAAlACABAADPBAAwYgAA0AQAIAMAAAAlACABAAAmADACAAAnACABAAAAlgIAIAEAAACWAgAgAwAAAJQCACABAACVAgAwAgAAlgIAIAMAAACUAgAgAQAAlQIAMAIAAJYCACADAAAAlAIAIAEAAJUCADACAACWAgAgBwcAAIEbACAfAADZGAAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAEBVgAA2AQAIAWMBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAQFWAADaBAAwAVYAANoEADABAAAAAwAgBwcAAIAbACAfAADOGAAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIQIAAACWAgAgVgAA3gQAIAWMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhAgAAAJQCACBWAADgBAAgAgAAAJQCACBWAADgBAAgAQAAAAMAIAMAAACWAgAgXQAA2AQAIF4AAN4EACABAAAAlgIAIAEAAACUAgAgCA0AAPsaACBjAAD8GgAgZAAA_xoAIGUAAP4aACBmAAD9GgAgkQYAALQNACCSBgAAtA0AIJMGAAC0DQAgCIkGAACNDAAwigYAAOgEABCLBgAAjQwAMIwGAgCyCwAhjQYBALMLACGRBgIAtgsAIZIGQAC0CwAhkwZAALQLACEDAAAAlAIAIAEAAOcEADBiAADoBAAgAwAAAJQCACABAACVAgAwAgAAlgIAIAEAAABsACABAAAAbAAgAwAAAGoAIAEAAGsAMAIAAGwAIAMAAABqACABAABrADACAABsACADAAAAagAgAQAAawAwAgAAbAAgGQcAAJgQACAbAACaEAAgHQAAlRAAICAAAJMQACAhAADKFQAgIgAAlBAAICoAAJYQACArAACXEAAgLAAAmRAAIDQAAJ0QACA1AACcEAAgOQAAmxAAIIwGAgAAAAGNBgEAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABsgYCAAAAAckGAgAAAAHKBgIAAAAB9gYCAAAAAfcGAgAAAAH4BgIAAAAB-QYCAAAAAfoGAgAAAAEBVgAA8AQAIA2MBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAbIGAgAAAAHJBgIAAAABygYCAAAAAfYGAgAAAAH3BgIAAAAB-AYCAAAAAfkGAgAAAAH6BgIAAAABAVYAAPIEADABVgAA8gQAMAEAAABxACABAAAAAwAgGQcAANcPACAbAADZDwAgHQAA1A8AICAAANIPACAhAADIFQAgIgAA0w8AICoAANUPACArAADWDwAgLAAA2A8AIDQAANwPACA1AADbDwAgOQAA2g8AIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGyBgIAvQ0AIckGAgC-DQAhygYCAL0NACH2BgIAvQ0AIfcGAgC9DQAh-AYCAL0NACH5BgIAvQ0AIfoGAgC9DQAhAgAAAGwAIFYAAPcEACANjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIbIGAgC9DQAhyQYCAL4NACHKBgIAvQ0AIfYGAgC9DQAh9wYCAL0NACH4BgIAvQ0AIfkGAgC9DQAh-gYCAL0NACECAAAAagAgVgAA-QQAIAIAAABqACBWAAD5BAAgAQAAAHEAIAEAAAADACADAAAAbAAgXQAA8AQAIF4AAPcEACABAAAAbAAgAQAAAGoAIAkNAAD2GgAgYwAA9xoAIGQAAPoaACBlAAD5GgAgZgAA-BoAIJEGAAC0DQAgkgYAALQNACCTBgAAtA0AIMkGAAC0DQAgEIkGAACMDAAwigYAAIIFABCLBgAAjAwAMIwGAgCyCwAhjQYBALMLACGRBgIAtgsAIZIGQAC0CwAhkwZAALQLACGyBgIAsgsAIckGAgC2CwAhygYCALILACH2BgIAsgsAIfcGAgCyCwAh-AYCALILACH5BgIAsgsAIfoGAgCyCwAhAwAAAGoAIAEAAIEFADBiAACCBQAgAwAAAGoAIAEAAGsAMAIAAGwAIAEAAAAIACABAAAACAAgAwAAAAUAIAEAAAcAMAIAAAgAIAMAAAAFACABAAAHADACAAAIACADAAAABQAgAQAABwAwAgAACAAgCAQAAJUaACA9AAD1GgAgQAAAlhoAIIwGAgAAAAGNBgEAAAABkgZAAAAAAZMGQAAAAAG_BgIAAAABAVYAAIoFACAFjAYCAAAAAY0GAQAAAAGSBkAAAAABkwZAAAAAAb8GAgAAAAEBVgAAjAUAMAFWAACMBQAwCAQAAIAaACA9AAD0GgAgQAAAgRoAIIwGAgC9DQAhjQYBALoNACGSBkAA6g4AIZMGQAC7DQAhvwYCAL0NACECAAAACAAgVgAAjwUAIAWMBgIAvQ0AIY0GAQC6DQAhkgZAAOoOACGTBkAAuw0AIb8GAgC9DQAhAgAAAAUAIFYAAJEFACACAAAABQAgVgAAkQUAIAMAAAAIACBdAACKBQAgXgAAjwUAIAEAAAAIACABAAAABQAgBg0AAO8aACBjAADwGgAgZAAA8xoAIGUAAPIaACBmAADxGgAgkwYAALQNACAIiQYAAIsMADCKBgAAmAUAEIsGAACLDAAwjAYCALILACGNBgEAswsAIZIGQADaCwAhkwZAALQLACG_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_EQAgLwAA7Q4AIDAAAO4OACCMBgIAvQ0AIY0GAQC6DQAhjgZAAOoOACGPBkAAuw0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIbAGAgC-DQAhsQYCAL0NACGyBgIAvQ0AIQIAAACoAQAgVgAAnwYAIAqMBgIAvQ0AIY0GAQC6DQAhjgZAAOoOACGPBkAAuw0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIbAGAgC-DQAhsQYCAL0NACGyBgIAvQ0AIQIAAACmAQAgVgAAoQYAIAIAAACmAQAgVgAAoQYAIAEAAAADACABAAAAqwEAIAMAAACoAQAgXQAAmAYAIF4AAJ8GACABAAAAqAEAIAEAAACmAQAgCg0AAMsaACBjAADMGgAgZAAAzxoAIGUAAM4aACBmAADNGgAgjwYAALQNACCRBgAAtA0AIJIGAAC0DQAgkwYAALQNACCwBgAAtA0AIA2JBgAAggwAMIoGAACqBgAQiwYAAIIMADCMBgIAsgsAIY0GAQCzCwAhjgZAANoLACGPBkAAtAsAIZEGAgC2CwAhkgZAALQLACGTBkAAtAsAIbAGAgC2CwAhsQYCALILACGyBgIAsgsAIQMAAACmAQAgAQAAqQYAMGIAAKoGACADAAAApgEAIAEAAKcBADACAACoAQAgAQAAAKICACABAAAAogIAIAMAAACgAgAgAQAAoQIAMAIAAKICACADAAAAoAIAIAEAAKECADACAACiAgAgAwAAAKACACABAAChAgAwAgAAogIAIAkHAADKGgAgEwAAlBgAIIwGAgAAAAGNBgEAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABoQYgAAAAAbkGAQAAAAEBVgAAsgYAIAeMBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaEGIAAAAAG5BgEAAAABAVYAALQGADABVgAAtAYAMAEAAAADACAJBwAAyRoAIBMAAIkYACCMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhoQYgAKsQACG5BgEAuQ8AIQIAAACiAgAgVgAAuAYAIAeMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhoQYgAKsQACG5BgEAuQ8AIQIAAACgAgAgVgAAugYAIAIAAACgAgAgVgAAugYAIAEAAAADACADAAAAogIAIF0AALIGACBeAAC4BgAgAQAAAKICACABAAAAoAIAIAoNAADEGgAgYwAAxRoAIGQAAMgaACBlAADHGgAgZgAAxhoAIJEGAAC0DQAgkgYAALQNACCTBgAAtA0AIKEGAAC0DQAguQYAALQNACAKiQYAAIEMADCKBgAAwgYAEIsGAACBDAAwjAYCALILACGNBgEAswsAIZEGAgC2CwAhkgZAALQLACGTBkAAtAsAIaEGIADECwAhuQYBAMgLACEDAAAAoAIAIAEAAMEGADBiAADCBgAgAwAAAKACACABAAChAgAwAgAAogIAIBcFAAD_CwAgCQAAgAwAIDwBAP4LACE9AQD-CwAhiQYAAP0LADCKBgAAEQAQiwYAAP0LADCMBgIAAAABkgZAAPYLACGTBkAA9gsAIaMGAQAAAAHEBgEA_gsAIdAGAQD-CwAh0QYBAP4LACHgBgEA9AsAIeEGAQD-CwAh4gYBAPQLACHjBkAA9QsAIeQGAQD0CwAh5QYBAPQLACHmBgEA_gsAIecGAQD-CwAh6AYBAP4LACEBAAAAxQYAIAEAAADFBgAgDgUAAMIaACAJAADDGgAgPAAAtA0AID0AALQNACCSBgAAtA0AIJMGAAC0DQAgowYAALQNACDEBgAAtA0AINAGAAC0DQAg0QYAALQNACDhBgAAtA0AIOYGAAC0DQAg5wYAALQNACDoBgAAtA0AIAMAAAARACABAADIBgAwAgAAxQYAIAMAAAARACABAADIBgAwAgAAxQYAIAMAAAARACABAADIBgAwAgAAxQYAIBQFAADAGgAgCQAAwRoAIDwBAAAAAT0BAAAAAYwGAgAAAAGSBkAAAAABkwZAAAAAAaMGAQAAAAHEBgEAAAAB0AYBAAAAAdEGAQAAAAHgBgEAAAAB4QYBAAAAAeIGAQAAAAHjBkAAAAAB5AYBAAAAAeUGAQAAAAHmBgEAAAAB5wYBAAAAAegGAQAAAAEBVgAAzAYAIBI8AQAAAAE9AQAAAAGMBgIAAAABkgZAAAAAAZMGQAAAAAGjBgEAAAABxAYBAAAAAdAGAQAAAAHRBgEAAAAB4AYBAAAAAeEGAQAAAAHiBgEAAAAB4wZAAAAAAeQGAQAAAAHlBgEAAAAB5gYBAAAAAecGAQAAAAHoBgEAAAABAVYAAM4GADABVgAAzgYAMBQFAACsGgAgCQAArRoAIDwBALkPACE9AQC5DwAhjAYCAL0NACGSBkAAuw0AIZMGQAC7DQAhowYBALkPACHEBgEAuQ8AIdAGAQC5DwAh0QYBALkPACHgBgEAug0AIeEGAQC5DwAh4gYBALoNACHjBkAA6g4AIeQGAQC6DQAh5QYBALoNACHmBgEAuQ8AIecGAQC5DwAh6AYBALkPACECAAAAxQYAIFYAANEGACASPAEAuQ8AIT0BALkPACGMBgIAvQ0AIZIGQAC7DQAhkwZAALsNACGjBgEAuQ8AIcQGAQC5DwAh0AYBALkPACHRBgEAuQ8AIeAGAQC6DQAh4QYBALkPACHiBgEAug0AIeMGQADqDgAh5AYBALoNACHlBgEAug0AIeYGAQC5DwAh5wYBALkPACHoBgEAuQ8AIQIAAAARACBWAADTBgAgAgAAABEAIFYAANMGACADAAAAxQYAIF0AAMwGACBeAADRBgAgAQAAAMUGACABAAAAEQAgEQ0AAKcaACA8AAC0DQAgPQAAtA0AIGMAAKgaACBkAACrGgAgZQAAqhoAIGYAAKkaACCSBgAAtA0AIJMGAAC0DQAgowYAALQNACDEBgAAtA0AINAGAAC0DQAg0QYAALQNACDhBgAAtA0AIOYGAAC0DQAg5wYAALQNACDoBgAAtA0AIBU8AQDICwAhPQEAyAsAIYkGAAD8CwAwigYAANoGABCLBgAA_AsAMIwGAgCyCwAhkgZAALQLACGTBkAAtAsAIaMGAQDICwAhxAYBAMgLACHQBgEAyAsAIdEGAQDICwAh4AYBALMLACHhBgEAyAsAIeIGAQCzCwAh4wZAANoLACHkBgEAswsAIeUGAQCzCwAh5gYBAMgLACHnBgEAyAsAIegGAQDICwAhAwAAABEAIAEAANkGADBiAADaBgAgAwAAABEAIAEAAMgGADACAADFBgAgAQAAACAAIAEAAAAgACADAAAAHgAgAQAAHwAwAgAAIAAgAwAAAB4AIAEAAB8AMAIAACAAIAMAAAAeACABAAAfADACAAAgACALBwAA2hQAIAgAAKwUACAJAACtFAAgDAAArhQAIIwGAgAAAAGNBgEAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABoQYgAAAAAd8GAgAAAAEBVgAA4gYAIAeMBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaEGIAAAAAHfBgIAAAABAVYAAOQGADABVgAA5AYAMAEAAAAbACABAAAAAwAgCwcAANgUACAIAACAFAAgCQAAgRQAIAwAAIIUACCMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhoQYgAKsQACHfBgIAvg0AIQIAAAAgACBWAADpBgAgB4wGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGhBiAAqxAAId8GAgC-DQAhAgAAAB4AIFYAAOsGACACAAAAHgAgVgAA6wYAIAEAAAAbACABAAAAAwAgAwAAACAAIF0AAOIGACBeAADpBgAgAQAAACAAIAEAAAAeACAKDQAAohoAIGMAAKMaACBkAACmGgAgZQAApRoAIGYAAKQaACCRBgAAtA0AIJIGAAC0DQAgkwYAALQNACChBgAAtA0AIN8GAAC0DQAgCokGAAD7CwAwigYAAPQGABCLBgAA-wsAMIwGAgCyCwAhjQYBALMLACGRBgIAtgsAIZIGQAC0CwAhkwZAALQLACGhBiAAxAsAId8GAgC2CwAhAwAAAB4AIAEAAPMGADBiAAD0BgAgAwAAAB4AIAEAAB8AMAIAACAAIAEAAABmACABAAAAZgAgAwAAAGQAIAEAAGUAMAIAAGYAIAMAAABkACABAABlADACAABmACADAAAAZAAgAQAAZQAwAgAAZgAgDAcAAL4PACAcAAC_DwAgJgAAzBIAIIwGAgAAAAGNBgEAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABpgYAAAC9BgKsBkAAAAABrwYCAAAAAd4GAgAAAAEBVgAA_AYAIAmMBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaYGAAAAvQYCrAZAAAAAAa8GAgAAAAHeBgIAAAABAVYAAP4GADABVgAA_gYAMAEAAAADACAMBwAAuw8AIBwAALwPACAmAADKEgAgjAYCAL0NACGNBgEAuQ8AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaYGAAD0Db0GIqwGQADqDgAhrwYCAL0NACHeBgIAvQ0AIQIAAABmACBWAACCBwAgCYwGAgC9DQAhjQYBALkPACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGmBgAA9A29BiKsBkAA6g4AIa8GAgC9DQAh3gYCAL0NACECAAAAZAAgVgAAhAcAIAIAAABkACBWAACEBwAgAQAAAAMAIAMAAABmACBdAAD8BgAgXgAAggcAIAEAAABmACABAAAAZAAgCQ0AAJ0aACBjAACeGgAgZAAAoRoAIGUAAKAaACBmAACfGgAgjQYAALQNACCRBgAAtA0AIJIGAAC0DQAgkwYAALQNACAMiQYAAPoLADCKBgAAjAcAEIsGAAD6CwAwjAYCALILACGNBgEAyAsAIZEGAgC2CwAhkgZAALQLACGTBkAAtAsAIaYGAADfC70GIqwGQADaCwAhrwYCALILACHeBgIAsgsAIQMAAABkACABAACLBwAwYgAAjAcAIAMAAABkACABAABlADACAABmACAKAwAA9wsAIAQAAPgLACBAAAD5CwAgiQYAAPMLADCKBgAA_QEAEIsGAADzCwAwjAYCAAAAAY0GAQD0CwAhkgZAAPULACGTBkAA9gsAIQEAAACPBwAgAQAAAI8HACAEAwAAmhoAIAQAAJsaACBAAACcGgAgkwYAALQNACADAAAA_QEAIAEAAJIHADACAACPBwAgAwAAAP0BACABAACSBwAwAgAAjwcAIAMAAAD9AQAgAQAAkgcAMAIAAI8HACAHAwAAlxoAIAQAAJgaACBAAACZGgAgjAYCAAAAAY0GAQAAAAGSBkAAAAABkwZAAAAAAQFWAACWBwAgBIwGAgAAAAGNBgEAAAABkgZAAAAAAZMGQAAAAAEBVgAAmAcAMAFWAACYBwAwBwMAAN0ZACAEAADeGQAgQAAA3xkAIIwGAgC9DQAhjQYBALoNACGSBkAA6g4AIZMGQAC7DQAhAgAAAI8HACBWAACbBwAgBIwGAgC9DQAhjQYBALoNACGSBkAA6g4AIZMGQAC7DQAhAgAAAP0BACBWAACdBwAgAgAAAP0BACBWAACdBwAgAwAAAI8HACBdAACWBwAgXgAAmwcAIAEAAACPBwAgAQAAAP0BACAGDQAA2BkAIGMAANkZACBkAADcGQAgZQAA2xkAIGYAANoZACCTBgAAtA0AIAeJBgAA8gsAMIoGAACkBwAQiwYAAPILADCMBgIAsgsAIY0GAQCzCwAhkgZAANoLACGTBkAAtAsAIQMAAAD9AQAgAQAAowcAMGIAAKQHACADAAAA_QEAIAEAAJIHADACAACPBwAgAQAAAJcBACABAAAAlwEAIAMAAACVAQAgAQAAlgEAMAIAAJcBACADAAAAlQEAIAEAAJYBADACAACXAQAgAwAAAJUBACABAACWAQAwAgAAlwEAIBEHAADDDwAgFQAAwQ8AICEAAJEQACAoAADGDwAgLQAAwg8AIDQAAMUPACA6AADEDwAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaYGAAAA2wYCqgYCAAAAAawGQAAAAAGuBgIAAAABsgYCAAAAAdkGAgAAAAEBVgAArAcAIAqMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABpgYAAADbBgKqBgIAAAABrAZAAAAAAa4GAgAAAAGyBgIAAAAB2QYCAAAAAQFWAACuBwAwAVYAAK4HADABAAAAAwAgEQcAAJUPACAVAACTDwAgIQAAjxAAICgAAJgPACAtAACUDwAgNAAAlw8AIDoAAJYPACCMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaYGAACRD9sGIqoGAgC9DQAhrAZAALsNACGuBgIAvQ0AIbIGAgC9DQAh2QYCAL0NACECAAAAlwEAIFYAALIHACAKjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGmBgAAkQ_bBiKqBgIAvQ0AIawGQAC7DQAhrgYCAL0NACGyBgIAvQ0AIdkGAgC9DQAhAgAAAJUBACBWAAC0BwAgAgAAAJUBACBWAAC0BwAgAQAAAAMAIAMAAACXAQAgXQAArAcAIF4AALIHACABAAAAlwEAIAEAAACVAQAgCQ0AANMZACBjAADUGQAgZAAA1xkAIGUAANYZACBmAADVGQAgkQYAALQNACCSBgAAtA0AIJMGAAC0DQAgrAYAALQNACANiQYAAO4LADCKBgAAvAcAEIsGAADuCwAwjAYCALILACGRBgIAtgsAIZIGQAC0CwAhkwZAALQLACGmBgAA7wvbBiKqBgIAsgsAIawGQAC0CwAhrgYCALILACGyBgIAsgsAIdkGAgCyCwAhAwAAAJUBACABAAC7BwAwYgAAvAcAIAMAAACVAQAgAQAAlgEAMAIAAJcBACABAAAApwIAIAEAAACnAgAgAwAAAKUCACABAACmAgAwAgAApwIAIAMAAAClAgAgAQAApgIAMAIAAKcCACADAAAApQIAIAEAAKYCADACAACnAgAgCgcAANIZACARAADzFwAgEwAA9BcAIIwGAgAAAAGNBgEAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABoQYgAAAAAbkGAQAAAAEBVgAAxAcAIAeMBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaEGIAAAAAG5BgEAAAABAVYAAMYHADABVgAAxgcAMAEAAAADACAKBwAA0RkAIBEAANwXACATAADdFwAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaEGIACrEAAhuQYBALkPACECAAAApwIAIFYAAMoHACAHjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaEGIACrEAAhuQYBALkPACECAAAApQIAIFYAAMwHACACAAAApQIAIFYAAMwHACABAAAAAwAgAwAAAKcCACBdAADEBwAgXgAAygcAIAEAAACnAgAgAQAAAKUCACAKDQAAzBkAIGMAAM0ZACBkAADQGQAgZQAAzxkAIGYAAM4ZACCRBgAAtA0AIJIGAAC0DQAgkwYAALQNACChBgAAtA0AILkGAAC0DQAgCokGAADtCwAwigYAANQHABCLBgAA7QsAMIwGAgCyCwAhjQYBALMLACGRBgIAtgsAIZIGQAC0CwAhkwZAALQLACGhBiAAxAsAIbkGAQDICwAhAwAAAKUCACABAADTBwAwYgAA1AcAIAMAAAClAgAgAQAApgIAMAIAAKcCACABAAAAPgAgAQAAAD4AIAMAAAA8ACABAAA9ADACAAA-ACADAAAAPAAgAQAAPQAwAgAAPgAgAwAAADwAIAEAAD0AMAIAAD4AIAoHAADoFwAgEgAA3hUAIBQAAN8VACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABoAYCAAAAAaEGIAAAAAHYBgIAAAABAVYAANwHACAHjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaAGAgAAAAGhBiAAAAAB2AYCAAAAAQFWAADeBwAwAVYAAN4HADABAAAAAwAgCgcAAOYXACASAADbFQAgFAAA3BUAIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhoAYCAL0NACGhBiAAqxAAIdgGAgC9DQAhAgAAAD4AIFYAAOIHACAHjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGgBgIAvQ0AIaEGIACrEAAh2AYCAL0NACECAAAAPAAgVgAA5AcAIAIAAAA8ACBWAADkBwAgAQAAAAMAIAMAAAA-ACBdAADcBwAgXgAA4gcAIAEAAAA-ACABAAAAPAAgCQ0AAMcZACBjAADIGQAgZAAAyxkAIGUAAMoZACBmAADJGQAgkQYAALQNACCSBgAAtA0AIJMGAAC0DQAgoQYAALQNACAKiQYAAOwLADCKBgAA7AcAEIsGAADsCwAwjAYCALILACGRBgIAtgsAIZIGQAC0CwAhkwZAALQLACGgBgIAsgsAIaEGIADECwAh2AYCALILACEDAAAAPAAgAQAA6wcAMGIAAOwHACADAAAAPAAgAQAAPQAwAgAAPgAgAQAAAKsCACABAAAAqwIAIAMAAACpAgAgAQAAqgIAMAIAAKsCACADAAAAqQIAIAEAAKoCADACAACrAgAgAwAAAKkCACABAACqAgAwAgAAqwIAIAcHAADGGQAgHwAA0BcAIIwGAgAAAAGNBgEAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABAVYAAPQHACAFjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAEBVgAA9gcAMAFWAAD2BwAwAQAAAAMAIAcHAADFGQAgHwAAxRcAIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACECAAAAqwIAIFYAAPoHACAFjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIQIAAACpAgAgVgAA_AcAIAIAAACpAgAgVgAA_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_AADJEwAgQAAArRMAIEEAAKQTACBCAAClEwAgQwAApxMAIEQAAKgTACBFAACpEwAgRgAAqxMAIEcAAKwTACBIAAC0EwAgSQAAtRMAIEoAALkTACBLAAC7EwAgTAAAvBMAIE0AAL8TACBOAADAEwAgTwAAwRMAIFAAAMMTACCMBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHHBgIAvg0AIcwGAQC5DwAhzQYBALkPACHOBgEAuQ8AIc8GAgC-DQAh0AYBALkPACHRBgEAuQ8AIdIGQADqDgAh0wZAALsNACECAAAACwAgVgAAqwgAIA-MBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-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_BgEAAAABwAYBAAAAAcEGAQAAAAHCBgEAAAABwwYBAAAAAcQGAQAAAAHFBgEAAAABxgYCAAAAAccGAgAAAAEBVgAA7ggAIA-MBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABnwYCAAAAAb4GAQAAAAG_BgEAAAABwAYBAAAAAcEGAQAAAAHCBgEAAAABwwYBAAAAAcQGAQAAAAHFBgEAAAABxgYCAAAAAccGAgAAAAEBVgAA8AgAMAFWAADwCAAwAQAAAAUAIAEAAAD9AQAgAQAAAAMAIBcHAACeEQAgEAAAgRMAIBcAAJwRACAsAACdEQAgPAAAmhEAID0AAJsRACA-AACfEQAgPwAAoBEAIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhnwYCAL0NACG-BgEAug0AIb8GAQC5DwAhwAYBALkPACHBBgEAuQ8AIcIGAQC5DwAhwwYBALkPACHEBgEAuQ8AIcUGAQC5DwAhxgYCAL4NACHHBgIAvg0AIQIAAAAPACBWAAD2CAAgD4wGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhnwYCAL0NACG-BgEAug0AIb8GAQC5DwAhwAYBALkPACHBBgEAuQ8AIcIGAQC5DwAhwwYBALkPACHEBgEAuQ8AIcUGAQC5DwAhxgYCAL4NACHHBgIAvg0AIQIAAAANACBWAAD4CAAgAgAAAA0AIFYAAPgIACABAAAABQAgAQAAAP0BACABAAAAAwAgAwAAAA8AIF0AAO4IACBeAAD2CAAgAQAAAA8AIAEAAAANACARDQAA_BIAIGMAAP0SACBkAACAEwAgZQAA_xIAIGYAAP4SACCRBgAAtA0AIJIGAAC0DQAgkwYAALQNACC_BgAAtA0AIMAGAAC0DQAgwQYAALQNACDCBgAAtA0AIMMGAAC0DQAgxAYAALQNACDFBgAAtA0AIMYGAAC0DQAgxwYAALQNACASiQYAAOMLADCKBgAAggkAEIsGAADjCwAwjAYCALILACGRBgIAtgsAIZIGQAC0CwAhkwZAALQLACGfBgIAsgsAIb4GAQCzCwAhvwYBAMgLACHABgEAyAsAIcEGAQDICwAhwgYBAMgLACHDBgEAyAsAIcQGAQDICwAhxQYBAMgLACHGBgIAtgsAIccGAgC2CwAhAwAAAA0AIAEAAIEJADBiAACCCQAgAwAAAA0AIAEAAA4AMAIAAA8AIAEAAAChAQAgAQAAAKEBACADAAAAnwEAIAEAAKABADACAAChAQAgAwAAAJ8BACABAACgAQAwAgAAoQEAIAMAAACfAQAgAQAAoAEAMAIAAKEBACATBwAAgA4AIBoAAP0NACAcAAD-DQAgLQAA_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-DgAgHAAA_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_AgAgAwAAAKsBACABAAC-AgAwAgAAvwIAIAMAAACrAQAgAQAAvgIAMAIAAL8CACADAAAAqwEAIAEAAL4CADACAAC_AgAgCgcAAIISACAuAACDEgAgNAAAhBIAIIwGAgAAAAGNBgEAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABoQYgAAAAAagGAQAAAAEBVgAA1AoAIAeMBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaEGIAAAAAGoBgEAAAABAVYAANYKADABVgAA1goAMAEAAAADACAKBwAA6xEAIC4AAOwRACA0AADtEQAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaEGIACrEAAhqAYBALoNACECAAAAvwIAIFYAANoKACAHjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaEGIACrEAAhqAYBALoNACECAAAAqwEAIFYAANwKACACAAAAqwEAIFYAANwKACABAAAAAwAgAwAAAL8CACBdAADUCgAgXgAA2goAIAEAAAC_AgAgAQAAAKsBACAJDQAA5hEAIGMAAOcRACBkAADqEQAgZQAA6REAIGYAAOgRACCRBgAAtA0AIJIGAAC0DQAgkwYAALQNACChBgAAtA0AIAqJBgAAzgsAMIoGAADkCgAQiwYAAM4LADCMBgIAsgsAIY0GAQCzCwAhkQYCALYLACGSBkAAtAsAIZMGQAC0CwAhoQYgAMQLACGoBgEAswsAIQMAAACrAQAgAQAA4woAMGIAAOQKACADAAAAqwEAIAEAAL4CADACAAC_AgAgAQAAABUAIAEAAAAVACADAAAAEwAgAQAAFAAwAgAAFQAgAwAAABMAIAEAABQAMAIAABUAIAMAAAATACABAAAUADACAAAVACASBgAA3hEAIA8AAN8RACARAADgEQAgFQAA4REAIBYAAOIRACAaAADjEQAgNAAA5REAIDsAAOQRACCMBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaIGAQAAAAGjBgEAAAABpAYBAAAAAaYGAAAApgYCpwYCAAAAAQFWAADsCgAgCowGAgAAAAGNBgEAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABogYBAAAAAaMGAQAAAAGkBgEAAAABpgYAAACmBgKnBgIAAAABAVYAAO4KADABVgAA7goAMAEAAAARACABAAAAAwAgEgYAALgQACAPAAC5EAAgEQAAuhAAIBUAALsQACAWAAC8EAAgGgAAvRAAIDQAAL8QACA7AAC-EAAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaIGAQC6DQAhowYBALkPACGkBgEAug0AIaYGAAC3EKYGIqcGAgC-DQAhAgAAABUAIFYAAPMKACAKjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaIGAQC6DQAhowYBALkPACGkBgEAug0AIaYGAAC3EKYGIqcGAgC-DQAhAgAAABMAIFYAAPUKACACAAAAEwAgVgAA9QoAIAEAAAARACABAAAAAwAgAwAAABUAIF0AAOwKACBeAADzCgAgAQAAABUAIAEAAAATACAKDQAAshAAIGMAALMQACBkAAC2EAAgZQAAtRAAIGYAALQQACCRBgAAtA0AIJIGAAC0DQAgkwYAALQNACCjBgAAtA0AIKcGAAC0DQAgDYkGAADHCwAwigYAAP4KABCLBgAAxwsAMIwGAgCyCwAhjQYBALMLACGRBgIAtgsAIZIGQAC0CwAhkwZAALQLACGiBgEAswsAIaMGAQDICwAhpAYBALMLACGmBgAAyQumBiKnBgIAtgsAIQMAAAATACABAAD9CgAwYgAA_goAIAMAAAATACABAAAUADACAAAVACABAAAAOAAgAQAAADgAIAMAAAA2ACABAAA3ADACAAA4ACADAAAANgAgAQAANwAwAgAAOAAgAwAAADYAIAEAADcAMAIAADgAIAoHAACxEAAgEAAArxAAIBIAALAQACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABnwYCAAAAAaAGAgAAAAGhBiAAAAABAVYAAIYLACAHjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAZ8GAgAAAAGgBgIAAAABoQYgAAAAAQFWAACICwAwAVYAAIgLADABAAAAAwAgCgcAAK4QACAQAACsEAAgEgAArRAAIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhnwYCAL0NACGgBgIAvQ0AIaEGIACrEAAhAgAAADgAIFYAAIwLACAHjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGfBgIAvQ0AIaAGAgC9DQAhoQYgAKsQACECAAAANgAgVgAAjgsAIAIAAAA2ACBWAACOCwAgAQAAAAMAIAMAAAA4ACBdAACGCwAgXgAAjAsAIAEAAAA4ACABAAAANgAgCQ0AAKYQACBjAACnEAAgZAAAqhAAIGUAAKkQACBmAACoEAAgkQYAALQNACCSBgAAtA0AIJMGAAC0DQAgoQYAALQNACAKiQYAAMMLADCKBgAAlgsAEIsGAADDCwAwjAYCALILACGRBgIAtgsAIZIGQAC0CwAhkwZAALQLACGfBgIAsgsAIaAGAgCyCwAhoQYgAMQLACEDAAAANgAgAQAAlQsAMGIAAJYLACADAAAANgAgAQAANwAwAgAAOAAgAQAAALYCACABAAAAtgIAIAMAAAC0AgAgAQAAtQIAMAIAALYCACADAAAAtAIAIAEAALUCADACAAC2AgAgAwAAALQCACABAAC1AgAwAgAAtgIAIBAHAACeEAAgGwAAoRAAIB8AAJ8QACAkAACjEAAgLAAAoBAAIC4AAKIQACA0AACkEAAgOQAApRAAIIwGAgAAAAGNBgEAAAABjgZAAAAAAY8GQAAAAAGQBiAAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABAVYAAJ4LACAIjAYCAAAAAY0GAQAAAAGOBkAAAAABjwZAAAAAAZAGIAAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAEBVgAAoAsAMAFWAACgCwAwAQAAAAMAIBAHAAC_DQAgGwAAwg0AIB8AAMANACAkAADEDQAgLAAAwQ0AIC4AAMMNACA0AADFDQAgOQAAxg0AIIwGAgC9DQAhjQYBALoNACGOBkAAuw0AIY8GQAC7DQAhkAYgALwNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACECAAAAtgIAIFYAAKQLACAIjAYCAL0NACGNBgEAug0AIY4GQAC7DQAhjwZAALsNACGQBiAAvA0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIQIAAAC0AgAgVgAApgsAIAIAAAC0AgAgVgAApgsAIAEAAAADACADAAAAtgIAIF0AAJ4LACBeAACkCwAgAQAAALYCACABAAAAtAIAIAoNAAC1DQAgYwAAtg0AIGQAALkNACBlAAC4DQAgZgAAtw0AII4GAAC0DQAgjwYAALQNACCRBgAAtA0AIJIGAAC0DQAgkwYAALQNACALiQYAALELADCKBgAArgsAEIsGAACxCwAwjAYCALILACGNBgEAswsAIY4GQAC0CwAhjwZAALQLACGQBiAAtQsAIZEGAgC2CwAhkgZAALQLACGTBkAAtAsAIQMAAAC0AgAgAQAArQsAMGIAAK4LACADAAAAtAIAIAEAALUCADACAAC2AgAgC4kGAACxCwAwigYAAK4LABCLBgAAsQsAMIwGAgCyCwAhjQYBALMLACGOBkAAtAsAIY8GQAC0CwAhkAYgALULACGRBgIAtgsAIZIGQAC0CwAhkwZAALQLACENDQAAuwsAIGMAAMILACBkAAC7CwAgZQAAuwsAIGYAALsLACCUBgIAAAABlQYCAAAABJYGAgAAAASXBgIAAAABmAYCAAAAAZkGAgAAAAGaBgIAAAABmwYCAMELACEODQAAuwsAIGUAAMALACBmAADACwAglAYBAAAAAZUGAQAAAASWBgEAAAAElwYBAAAAAZgGAQAAAAGZBgEAAAABmgYBAAAAAZsGAQC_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_BgIAtgsAIcAGAgC2CwAhxgYCALYLACHHBgIAtgsAIcwGAQDICwAhzQYBAMgLACHOBgEAyAsAIc8GAgC2CwAh0AYBAMgLACHRBgEAyAsAIdIGQADaCwAh0wZAALQLACEOiQYAAOcLADCKBgAAnAgAEIsGAADnCwAwjAYCALILACGRBgIAtgsAIZIGQAC0CwAhkwZAALQLACGuBgIAsgsAIa8GAgCyCwAhsgYCALILACG1BgIAsgsAIdUGAADoC9UGItYGAQCzCwAh1wYBALMLACEHDQAAuwsAIGUAAOoLACBmAADqCwAglAYAAADVBgKVBgAAANUGCJYGAAAA1QYImwYAAOkL1QYiBw0AALsLACBlAADqCwAgZgAA6gsAIJQGAAAA1QYClQYAAADVBgiWBgAAANUGCJsGAADpC9UGIgSUBgAAANUGApUGAAAA1QYIlgYAAADVBgibBgAA6gvVBiIIiQYAAOsLADCKBgAAhAgAEIsGAADrCwAwjAYCALILACGNBgEAswsAIZEGAgC2CwAhkgZAALQLACGTBkAAtAsAIQqJBgAA7AsAMIoGAADsBwAQiwYAAOwLADCMBgIAsgsAIZEGAgC2CwAhkgZAALQLACGTBkAAtAsAIaAGAgCyCwAhoQYgAMQLACHYBgIAsgsAIQqJBgAA7QsAMIoGAADUBwAQiwYAAO0LADCMBgIAsgsAIY0GAQCzCwAhkQYCALYLACGSBkAAtAsAIZMGQAC0CwAhoQYgAMQLACG5BgEAyAsAIQ2JBgAA7gsAMIoGAAC8BwAQiwYAAO4LADCMBgIAsgsAIZEGAgC2CwAhkgZAALQLACGTBkAAtAsAIaYGAADvC9sGIqoGAgCyCwAhrAZAALQLACGuBgIAsgsAIbIGAgCyCwAh2QYCALILACEHDQAAuwsAIGUAAPELACBmAADxCwAglAYAAADbBgKVBgAAANsGCJYGAAAA2wYImwYAAPAL2wYiBw0AALsLACBlAADxCwAgZgAA8QsAIJQGAAAA2wYClQYAAADbBgiWBgAAANsGCJsGAADwC9sGIgSUBgAAANsGApUGAAAA2wYIlgYAAADbBgibBgAA8QvbBiIHiQYAAPILADCKBgAApAcAEIsGAADyCwAwjAYCALILACGNBgEAswsAIZIGQADaCwAhkwZAALQLACEKAwAA9wsAIAQAAPgLACBAAAD5CwAgiQYAAPMLADCKBgAA_QEAEIsGAADzCwAwjAYCAKQMACGNBgEA9AsAIZIGQAD1CwAhkwZAAPYLACELlAYBAAAAAZUGAQAAAASWBgEAAAAElwYBAAAAAZgGAQAAAAGZBgEAAAABmgYBAAAAAZsGAQDACwAhnAYBAAAAAZ0GAQAAAAGeBgEAAAABCJQGQAAAAAGVBkAAAAAElgZAAAAABJcGQAAAAAGYBkAAAAABmQZAAAAAAZoGQAAAAAGbBkAA3AsAIQiUBkAAAAABlQZAAAAABZYGQAAAAAWXBkAAAAABmAZAAAAAAZkGQAAAAAGaBkAAAAABmwZAAL4LACED2wYAAAUAINwGAAAFACDdBgAABQAgA9sGAAADACDcBgAAAwAg3QYAAAMAIAPbBgAADQAg3AYAAA0AIN0GAAANACAMiQYAAPoLADCKBgAAjAcAEIsGAAD6CwAwjAYCALILACGNBgEAyAsAIZEGAgC2CwAhkgZAALQLACGTBkAAtAsAIaYGAADfC70GIqwGQADaCwAhrwYCALILACHeBgIAsgsAIQqJBgAA-wsAMIoGAAD0BgAQiwYAAPsLADCMBgIAsgsAIY0GAQCzCwAhkQYCALYLACGSBkAAtAsAIZMGQAC0CwAhoQYgAMQLACHfBgIAtgsAIRU8AQDICwAhPQEAyAsAIYkGAAD8CwAwigYAANoGABCLBgAA_AsAMIwGAgCyCwAhkgZAALQLACGTBkAAtAsAIaMGAQDICwAhxAYBAMgLACHQBgEAyAsAIdEGAQDICwAh4AYBALMLACHhBgEAyAsAIeIGAQCzCwAh4wZAANoLACHkBgEAswsAIeUGAQCzCwAh5gYBAMgLACHnBgEAyAsAIegGAQDICwAhFwUAAP8LACAJAACADAAgPAEA_gsAIT0BAP4LACGJBgAA_QsAMIoGAAARABCLBgAA_QsAMIwGAgCkDAAhkgZAAPYLACGTBkAA9gsAIaMGAQD-CwAhxAYBAP4LACHQBgEA_gsAIdEGAQD-CwAh4AYBAPQLACHhBgEA_gsAIeIGAQD0CwAh4wZAAPULACHkBgEA9AsAIeUGAQD0CwAh5gYBAP4LACHnBgEA_gsAIegGAQD-CwAhC5QGAQAAAAGVBgEAAAAFlgYBAAAABZcGAQAAAAGYBgEAAAABmQYBAAAAAZoGAQAAAAGbBgEAzQsAIZwGAQAAAAGdBgEAAAABngYBAAAAAQPbBgAAEwAg3AYAABMAIN0GAAATACAD2wYAABcAINwGAAAXACDdBgAAFwAgCokGAACBDAAwigYAAMIGABCLBgAAgQwAMIwGAgCyCwAhjQYBALMLACGRBgIAtgsAIZIGQAC0CwAhkwZAALQLACGhBiAAxAsAIbkGAQDICwAhDYkGAACCDAAwigYAAKoGABCLBgAAggwAMIwGAgCyCwAhjQYBALMLACGOBkAA2gsAIY8GQAC0CwAhkQYCALYLACGSBkAAtAsAIZMGQAC0CwAhsAYCALYLACGxBgIAsgsAIbIGAgCyCwAhCokGAACDDAAwigYAAJAGABCLBgAAgwwAMIwGAgCyCwAhjQYBALMLACGQBiAAtQsAIZEGAgC2CwAhkgZAALQLACGTBkAAtAsAIaEGIADECwAhC4kGAACEDAAwigYAAPgFABCLBgAAhAwAMIwGAgCyCwAhjQYBALMLACGRBgIAtgsAIZIGQAC0CwAhkwZAALQLACG5BgEAyAsAIekGAQDICwAh6gYBAMgLACEIiQYAAIUMADCKBgAA4AUAEIsGAACFDAAwjAYCALILACGNBgEAswsAIZEGAgC2CwAhkgZAALQLACGTBkAAtAsAIRKJBgAAhgwAMIoGAADIBQAQiwYAAIYMADCMBgIAsgsAIZEGAgC2CwAhkgZAALQLACGTBkAAtAsAIaYGAACHDPQGIssGEADQCwAh3gYCALILACHrBgIAsgsAIewGAgCyCwAh7QYCALILACHuBgEAswsAIe8GEADQCwAh8AYCALILACHxBgIAsgsAIfIGEADQCwAhBw0AALsLACBlAACJDAAgZgAAiQwAIJQGAAAA9AYClQYAAAD0BgiWBgAAAPQGCJsGAACIDPQGIgcNAAC7CwAgZQAAiQwAIGYAAIkMACCUBgAAAPQGApUGAAAA9AYIlgYAAAD0BgibBgAAiAz0BiIElAYAAAD0BgKVBgAAAPQGCJYGAAAA9AYImwYAAIkM9AYiDIkGAACKDAAwigYAALAFABCLBgAAigwAMIwGAgCyCwAhkQYCALYLACGSBkAAtAsAIZMGQAC0CwAhnwYCALILACHEBgEAswsAIc4GAQCzCwAh9AYBAMgLACH1BgEAyAsAIQiJBgAAiwwAMIoGAACYBQAQiwYAAIsMADCMBgIAsgsAIY0GAQCzCwAhkgZAANoLACGTBkAAtAsAIb8GAgCyCwAhEIkGAACMDAAwigYAAIIFABCLBgAAjAwAMIwGAgCyCwAhjQYBALMLACGRBgIAtgsAIZIGQAC0CwAhkwZAALQLACGyBgIAsgsAIckGAgC2CwAhygYCALILACH2BgIAsgsAIfcGAgCyCwAh-AYCALILACH5BgIAsgsAIfoGAgCyCwAhCIkGAACNDAAwigYAAOgEABCLBgAAjQwAMIwGAgCyCwAhjQYBALMLACGRBgIAtgsAIZIGQAC0CwAhkwZAALQLACENiQYAAI4MADCKBgAA0AQAEIsGAACODAAwjAYCALILACGRBgIAtgsAIZIGQAC0CwAhkwZAALQLACH7BgIAsgsAIfwGAgCyCwAh_QYgALULACH-BiAAtQsAIf8GQAC0CwAhgAdAALQLACEKiQYAAI8MADCKBgAAuAQAEIsGAACPDAAwjAYCALILACGRBgIAtgsAIZIGQAC0CwAhkwZAALQLACGnBgIAsgsAId8GAgC2CwAh_AYCALYLACEJiQYAAJAMADCKBgAAnAQAEIsGAACQDAAwjAYCALILACGNBgEAswsAIZEGAgC2CwAhkgZAALQLACGTBkAAtAsAIaEGIADECwAhCYkGAACRDAAwigYAAIQEABCLBgAAkQwAMIwGAgCyCwAhjQYBALMLACGRBgIAtgsAIZIGQAC0CwAhkwZAALQLACGhBiAAxAsAIQuJBgAAkgwAMIoGAADsAwAQiwYAAJIMADCMBgIAsgsAIY0GAQCzCwAhkQYCALYLACGSBkAAtAsAIZMGQAC0CwAhoQYgAMQLACGoBgEAswsAIbkGAQDICwAhCYkGAACTDAAwigYAANQDABCLBgAAkwwAMIwGAgCyCwAhkQYCALYLACGSBkAAtAsAIZMGQAC0CwAhyQYCALILACHKBgIAsgsAIQmJBgAAlAwAMIoGAAC8AwAQiwYAAJQMADCMBgIAsgsAIZEGAgC2CwAhkgZAALQLACGTBkAAtAsAIa8GAgCyCwAhygYCALILACEJiQYAAJUMADCKBgAApAMAEIsGAACVDAAwjAYCALILACGNBgEAswsAIZEGAgC2CwAhkgZAALQLACGTBkAAtAsAIaEGIADECwAhDAcAAJkMACAJAACADAAgDgAAmgwAIIkGAACWDAAwigYAABsAEIsGAACWDAAwjAYCAKQMACGNBgEA9AsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaEGIACYDAAhCJQGAgAAAAGVBgIAAAAFlgYCAAAABZcGAgAAAAGYBgIAAAABmQYCAAAAAZoGAgAAAAGbBgIAuAsAIQKUBiAAAAABmwYgAMYLACE9BQAA_wsAIAkAAIAMACAMAACUDQAgDgAAmgwAIBEAALwMACATAAC9DAAgFwAAwwwAIBgAAKYMACAbAACeDAAgHgAAnwwAIB8AAKgMACAjAACpDAAgJAAAqgwAICgAAK4MACAsAAC4DAAgLgAAsgwAIDQAAKEMACA1AACjDAAgOQAAogwAIDoAAKAMACA8AACfDQAgPQAAoA0AID4AAOMMACA_AADZDAAgQAAA-QsAIEEAAKINACBCAACjDQAgQwAApA0AIEQAAKUNACBFAACmDQAgRgAApw0AIEcAAKgNACBIAACpDQAgSQAAqg0AIEoAAKsNACBLAACsDQAgTAAArQ0AIE0AAK4NACBOAACvDQAgTwAAsA0AIFAAALENACCJBgAAoQ0AMIoGAAADABCLBgAAoQ0AMIwGAgCkDAAhjQYBAPQLACGjBgEA_gsAIb8GAgCXDAAhwAYCAJcMACHGBgIAlwwAIccGAgCXDAAhzAYBAP4LACHNBgEA_gsAIc4GAQD-CwAhzwYCAJcMACHQBgEA_gsAIdEGAQD-CwAh0gZAAPULACHTBkAA9gsAIZUHAAADACCWBwAAAwAgA9sGAAAeACDcBgAAHgAg3QYAAB4AIAKNBgEAAAABkQYCAAAAAQKRBgIAAAABqAYBAAAAARIHAACZDAAgGwAAngwAIB4AAJ8MACA0AAChDAAgNQAAowwAIDkAAKIMACA6AACgDAAgiQYAAJ0MADCKBgAA0wIAEIsGAACdDAAwjAYCAKQMACGNBgEA9AsAIZEGAgCXDAAhkgZAAPULACGTBkAA9QsAIaEGIACYDAAhqAYBAPQLACG5BgEA_gsAIQPbBgAAWQAg3AYAAFkAIN0GAABZACAD2wYAAF8AINwGAABfACDdBgAAXwAgA9sGAABkACDcBgAAZAAg3QYAAGQAIAPbBgAArwEAINwGAACvAQAg3QYAAK8BACAD2wYAAJoBACDcBgAAmgEAIN0GAACaAQAgA9sGAACfAQAg3AYAAJ8BACDdBgAAnwEAIAiUBgIAAAABlQYCAAAABJYGAgAAAASXBgIAAAABmAYCAAAAAZkGAgAAAAGaBgIAAAABmwYCALsLACELBwAAmQwAIBgAAKYMACCJBgAApQwAMIoGAADPAgAQiwYAAKUMADCMBgIApAwAIY0GAQD0CwAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhoQYgAJgMACED2wYAAFEAINwGAABRACDdBgAAUQAgDgcAAJkMACAeAACfDAAgHwAAqAwAICMAAKkMACAkAACqDAAgiQYAAKcMADCKBgAAzAIAEIsGAACnDAAwjAYCAKQMACGNBgEA9AsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaEGIACYDAAhA9sGAABqACDcBgAAagAg3QYAAGoAIAPbBgAAdQAg3AYAAHUAIN0GAAB1ACAD2wYAAHoAINwGAAB6ACDdBgAAegAgAo0GAQAAAAGRBgIAAAABCgcAAJkMACAkAACqDAAgiQYAAKwMADCKBgAAxgIAEIsGAACsDAAwjAYCAKQMACGNBgEA9AsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIQoHAACZDAAgKAAArgwAIIkGAACtDAAwigYAAMICABCLBgAArQwAMIwGAgCkDAAhjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACED2wYAAIIBACDcBgAAggEAIN0GAACCAQAgAo0GAQAAAAGRBgIAAAABApEGAgAAAAGoBgEAAAABDQcAAJkMACAuAACyDAAgNAAAoQwAIIkGAACxDAAwigYAAKsBABCLBgAAsQwAMIwGAgCkDAAhjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGhBiAAmAwAIagGAQD0CwAhA9sGAACmAQAg3AYAAKYBACDdBgAApgEAIAKNBgEAAAABkQYCAAAAAQ4HAACZDAAgLgAAsgwAIDQAAKEMACA1AACjDAAgiQYAALQMADCKBgAAowEAEIsGAAC0DAAwjAYCAKQMACGNBgEA9AsAIZAGIAC1DAAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhoQYgAJgMACEClAYgAAAAAZsGIAC8CwAhAo0GAQAAAAGRBgIAAAABEwcAAJkMACAbAACeDAAgHwAAqAwAICQAAKoMACAsAAC4DAAgLgAAsgwAIDQAAKEMACA5AACiDAAgiQYAALcMADCKBgAAtAIAEIsGAAC3DAAwjAYCAKQMACGNBgEA9AsAIY4GQAD2CwAhjwZAAPYLACGQBiAAtQwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIQPbBgAAlQEAINwGAACVAQAg3QYAAJUBACACjQYBAAAAAZEGAgAAAAEKBwAAmQwAIB8AAKgMACCJBgAAugwAMIoGAACpAgAQiwYAALoMADCMBgIApAwAIY0GAQD0CwAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhDQcAAJkMACARAAC8DAAgEwAAvQwAIIkGAAC7DAAwigYAAKUCABCLBgAAuwwAMIwGAgCkDAAhjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGhBiAAmAwAIbkGAQD-CwAhA9sGAAA2ACDcBgAANgAg3QYAADYAIAPbBgAAPAAg3AYAADwAIN0GAAA8ACAMBwAAmQwAIBMAAL0MACCJBgAAvgwAMIoGAACgAgAQiwYAAL4MADCMBgIApAwAIY0GAQD0CwAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhoQYgAJgMACG5BgEA_gsAIQKNBgEAAAABkQYCAAAAAQ0HAACZDAAgHwAAqAwAIIkGAADADAAwigYAAJwCABCLBgAAwAwAMIwGAgCkDAAhjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACG5BgEA_gsAIekGAQD-CwAh6gYBAP4LACEPBwAAmQwAIBAAAMIMACAXAADDDAAgiQYAAMEMADCKBgAASAAQiwYAAMEMADCMBgIApAwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIZ8GAgCkDAAhxAYBAPQLACHOBgEA9AsAIfQGAQD-CwAh9QYBAP4LACEXBgAAmg0AIA8AAJkMACARAAC8DAAgFQAAmw0AIBYAAJwNACAaAACdDQAgNAAAoQwAIDsAAKMMACCJBgAAmA0AMIoGAAATABCLBgAAmA0AMIwGAgCkDAAhjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGiBgEA9AsAIaMGAQD-CwAhpAYBAPQLACGmBgAAmQ2mBiKnBgIAlwwAIZUHAAATACCWBwAAEwAgA9sGAABLACDcBgAASwAg3QYAAEsAIAKNBgEAAAABkQYCAAAAAQoHAACZDAAgHwAAqAwAIIkGAADFDAAwigYAAJQCABCLBgAAxQwAMIwGAgCkDAAhjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACEPBwAAmQwAIB8AAKgMACAjAACpDAAgJAAAqgwAIIkGAADGDAAwigYAAHEAEIsGAADGDAAwjAYCAKQMACGNBgEA9AsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaEGIACYDAAhqAYBAPQLACG5BgEA_gsAIQKqBgIAAAABuwYCAAAAAQ0HAACZDAAgFQAAywwAIDcAAMoMACCJBgAAyAwAMIoGAADGAQAQiwYAAMgMADCMBgIApAwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaYGAADJDL0GIqoGAgCkDAAhuwYCAKQMACEElAYAAAC9BgKVBgAAAL0GCJYGAAAAvQYImwYAAOELvQYiGAcAAJkMACAaAADgDAAgHAAA1AwAIC0AANMMACAwAADhDAAgMQAA2AwAIDYAAOIMACA4AADjDAAgiQYAAN8MADCKBgAAnwEAEIsGAADfDAAwjAYCAKQMACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGsBkAA9gsAIa4GAgCkDAAhrwYCAKQMACGxBgIAlwwAIbMGAgCXDAAhtQYCAKQMACG9BgIAlwwAIZUHAACfAQAglgcAAJ8BACAcBwAAmQwAIBAAAMIMACAXAADDDAAgLAAAuAwAIDwAAJ8NACA9AACgDQAgPgAA4wwAID8AANkMACCJBgAAng0AMIoGAAANABCLBgAAng0AMIwGAgCkDAAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhnwYCAKQMACG-BgEA9AsAIb8GAQD-CwAhwAYBAP4LACHBBgEA_gsAIcIGAQD-CwAhwwYBAP4LACHEBgEA_gsAIcUGAQD-CwAhxgYCAJcMACHHBgIAlwwAIZUHAAANACCWBwAADQAgAqkGAgAAAAGqBgIAAAABDQcAAJkMACAVAADLDAAgMgAAzwwAIIkGAADNDAAwigYAALUBABCLBgAAzQwAMIwGAgCkDAAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhqQYCAKQMACGqBgIApAwAIasGEADODAAhCJQGEAAAAAGVBhAAAAAElgYQAAAABJcGEAAAAAGYBhAAAAABmQYQAAAAAZoGEAAAAAGbBhAA0gsAIRwHAACZDAAgHAAA1AwAICEAANcMACAmAADaDAAgLQAA0wwAIC8AANUMACAwAADWDAAgMQAA2AwAIDMAANkMACCJBgAA0QwAMIoGAACvAQAQiwYAANEMADCMBgIApAwAIY0GAQD0CwAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhrAZAAPYLACGtBhAA0gwAIa4GAgCkDAAhrwYCAKQMACGwBgIApAwAIbEGAgCkDAAhsgYCAKQMACGzBgIAlwwAIbQGAgCXDAAhlQcAAK8BACCWBwAArwEAIAeNBgEAAAABkQYCAAAAAa4GAgAAAAGvBgIAAAABsAYCAAAAAbEGAgAAAAGyBgIAAAABGgcAAJkMACAcAADUDAAgIQAA1wwAICYAANoMACAtAADTDAAgLwAA1QwAIDAAANYMACAxAADYDAAgMwAA2QwAIIkGAADRDAAwigYAAK8BABCLBgAA0QwAMIwGAgCkDAAhjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGsBkAA9gsAIa0GEADSDAAhrgYCAKQMACGvBgIApAwAIbAGAgCkDAAhsQYCAKQMACGyBgIApAwAIbMGAgCXDAAhtAYCAJcMACEIlAYQAAAAAZUGEAAAAAWWBhAAAAAFlwYQAAAAAZgGEAAAAAGZBhAAAAABmgYQAAAAAZsGEADWCwAhHgcAAJkMACAbAACeDAAgHQAA9AwAICAAAPkMACAhAADXDAAgIgAA-gwAICoAAPsMACArAAD8DAAgLAAAuAwAIDQAAKEMACA1AACjDAAgOQAAogwAIIkGAAD4DAAwigYAAGoAEIsGAAD4DAAwjAYCAKQMACGNBgEA9AsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIbIGAgCkDAAhyQYCAJcMACHKBgIApAwAIfYGAgCkDAAh9wYCAKQMACH4BgIApAwAIfkGAgCkDAAh-gYCAKQMACGVBwAAagAglgcAAGoAIBQHAACZDAAgGwAAngwAIB4AAJ8MACA0AAChDAAgNQAAowwAIDkAAKIMACA6AACgDAAgiQYAAJ0MADCKBgAA0wIAEIsGAACdDAAwjAYCAKQMACGNBgEA9AsAIZEGAgCXDAAhkgZAAPULACGTBkAA9QsAIaEGIACYDAAhqAYBAPQLACG5BgEA_gsAIZUHAADTAgAglgcAANMCACAPBwAAmQwAIC4AALIMACA0AAChDAAgiQYAALEMADCKBgAAqwEAEIsGAACxDAAwjAYCAKQMACGNBgEA9AsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaEGIACYDAAhqAYBAPQLACGVBwAAqwEAIJYHAACrAQAgEAcAAJkMACAuAACyDAAgNAAAoQwAIDUAAKMMACCJBgAAtAwAMIoGAACjAQAQiwYAALQMADCMBgIApAwAIY0GAQD0CwAhkAYgALUMACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGhBiAAmAwAIZUHAACjAQAglgcAAKMBACAVBwAAmQwAIBsAAJ4MACAfAACoDAAgJAAAqgwAICwAALgMACAuAACyDAAgNAAAoQwAIDkAAKIMACCJBgAAtwwAMIoGAAC0AgAQiwYAALcMADCMBgIApAwAIY0GAQD0CwAhjgZAAPYLACGPBkAA9gsAIZAGIAC1DAAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhlQcAALQCACCWBwAAtAIAIBcGAACaDQAgDwAAmQwAIBEAALwMACAVAACbDQAgFgAAnA0AIBoAAJ0NACA0AAChDAAgOwAAowwAIIkGAACYDQAwigYAABMAEIsGAACYDQAwjAYCAKQMACGNBgEA9AsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaIGAQD0CwAhowYBAP4LACGkBgEA9AsAIaYGAACZDaYGIqcGAgCXDAAhlQcAABMAIJYHAAATACAD2wYAALUBACDcBgAAtQEAIN0GAAC1AQAgFgcAAJkMACAVAADLDAAgIQAA1wwAICgAAK4MACAtAADTDAAgNAAAoQwAIDoAAKAMACCJBgAA6AwAMIoGAACVAQAQiwYAAOgMADCMBgIApAwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaYGAADpDNsGIqoGAgCkDAAhrAZAAPYLACGuBgIApAwAIbIGAgCkDAAh2QYCAKQMACGVBwAAlQEAIJYHAACVAQAgA40GAQAAAAGRBgIAAAABsgYCAAAAAREHAACZDAAgIQAA1wwAIC8AAN0MACAwAADWDAAgiQYAANwMADCKBgAApgEAEIsGAADcDAAwjAYCAKQMACGNBgEA9AsAIY4GQAD1CwAhjwZAAPYLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGwBgIAlwwAIbEGAgCkDAAhsgYCAKQMACEPBwAAmQwAIC4AALIMACA0AAChDAAgiQYAALEMADCKBgAAqwEAEIsGAACxDAAwjAYCAKQMACGNBgEA9AsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaEGIACYDAAhqAYBAPQLACGVBwAAqwEAIJYHAACrAQAgB5EGAgAAAAGsBkAAAAABrgYCAAAAAa8GAgAAAAGxBgIAAAABtQYCAAAAAb0GAgAAAAEWBwAAmQwAIBoAAOAMACAcAADUDAAgLQAA0wwAIDAAAOEMACAxAADYDAAgNgAA4gwAIDgAAOMMACCJBgAA3wwAMIoGAACfAQAQiwYAAN8MADCMBgIApAwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIawGQAD2CwAhrgYCAKQMACGvBgIApAwAIbEGAgCXDAAhswYCAJcMACG1BgIApAwAIb0GAgCXDAAhEwcAAJkMACAQAADCDAAgGQAAhA0AIBsAAJ4MACA1AACjDAAgOQAAogwAIIkGAACDDQAwigYAAFEAEIsGAACDDQAwjAYCAKQMACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGfBgIApAwAIbYGAQD0CwAhtwYCAKQMACG4BgEA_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_gsAIeoGAQD-CwAhlQcAAJwCACCWBwAAnAIAIAwHAACZDAAgHwAAqAwAIIkGAAC6DAAwigYAAKkCABCLBgAAugwAMIwGAgCkDAAhjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGVBwAAqQIAIJYHAACpAgAgA6wGQAAAAAGvBgIAAAAB3gYCAAAAAQ8HAACZDAAgHAAA1AwAICYAAO0MACCJBgAA_gwAMIoGAABkABCLBgAA_gwAMIwGAgCkDAAhjQYBAP4LACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGmBgAAyQy9BiKsBkAA9QsAIa8GAgCkDAAh3gYCAKQMACEDkQYCAAAAAa8GAgAAAAHKBgIAAAABDAcAAJkMACAcAADUDAAgHQAA9AwAIIkGAACADQAwigYAAF8AEIsGAACADQAwjAYCAKQMACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGvBgIApAwAIcoGAgCkDAAhBK4GAgAAAAGvBgIAAAABsgYCAAAAAbUGAgAAAAEQBwAAmQwAIBoAAOAMACAcAADUDAAgIQAA1wwAIC0AANMMACCJBgAAgg0AMIoGAABZABCLBgAAgg0AMIwGAgCkDAAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhrgYCAKQMACGvBgIApAwAIbIGAgCkDAAhtQYCAKQMACERBwAAmQwAIBAAAMIMACAZAACEDQAgGwAAngwAIDUAAKMMACA5AACiDAAgiQYAAIMNADCKBgAAUQAQiwYAAIMNADCMBgIApAwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIZ8GAgCkDAAhtgYBAPQLACG3BgIApAwAIbgGAQD-CwAhDQcAAJkMACAYAACmDAAgiQYAAKUMADCKBgAAzwIAEIsGAAClDAAwjAYCAKQMACGNBgEA9AsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaEGIACYDAAhlQcAAM8CACCWBwAAzwIAIAORBgIAAAABqgYCAAAAAboGAgAAAAEMBwAAmQwAIBUAAMsMACAWAACHDQAgiQYAAIYNADCKBgAASwAQiwYAAIYNADCMBgIApAwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaoGAgCkDAAhugYCAKQMACERBwAAmQwAIBAAAMIMACAXAADDDAAgiQYAAMEMADCKBgAASAAQiwYAAMEMADCMBgIApAwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIZ8GAgCkDAAhxAYBAPQLACHOBgEA9AsAIfQGAQD-CwAh9QYBAP4LACGVBwAASAAglgcAAEgAIAORBgIAAAABoAYCAAAAAdgGAgAAAAENBwAAmQwAIBIAAIoNACAUAACLDQAgiQYAAIkNADCKBgAAPAAQiwYAAIkNADCMBgIApAwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaAGAgCkDAAhoQYgAJgMACHYBgIApAwAIQ8HAACZDAAgEQAAvAwAIBMAAL0MACCJBgAAuwwAMIoGAAClAgAQiwYAALsMADCMBgIApAwAIY0GAQD0CwAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhoQYgAJgMACG5BgEA_gsAIZUHAAClAgAglgcAAKUCACAOBwAAmQwAIBMAAL0MACCJBgAAvgwAMIoGAACgAgAQiwYAAL4MADCMBgIApAwAIY0GAQD0CwAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhoQYgAJgMACG5BgEA_gsAIZUHAACgAgAglgcAAKACACADkQYCAAAAAZ8GAgAAAAGgBgIAAAABDQcAAJkMACAQAADCDAAgEgAAig0AIIkGAACNDQAwigYAADYAEIsGAACNDQAwjAYCAKQMACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGfBgIApAwAIaAGAgCkDAAhoQYgAJgMACEC-wYCAAAAAfwGAgAAAAEQBwAAmQwAIAoAAJANACALAACRDQAgiQYAAI8NADCKBgAAJQAQiwYAAI8NADCMBgIApAwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIfsGAgCkDAAh_AYCAKQMACH9BiAAtQwAIf4GIAC1DAAh_wZAAPYLACGAB0AA9gsAIREGAACWDQAgBwAAmQwAIAgAAJMNACALAACXDQAgDAAAlA0AIIkGAACVDQAwigYAABcAEIsGAACVDQAwjAYCAKQMACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGnBgIApAwAId8GAgCXDAAh_AYCAJcMACGVBwAAFwAglgcAABcAIBAHAACZDAAgCAAAkw0AIAkAAIAMACAMAACUDQAgiQYAAJINADCKBgAAHgAQiwYAAJINADCMBgIApAwAIY0GAQD0CwAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhoQYgAJgMACHfBgIAlwwAIZUHAAAeACCWBwAAHgAgDgcAAJkMACAIAACTDQAgCQAAgAwAIAwAAJQNACCJBgAAkg0AMIoGAAAeABCLBgAAkg0AMIwGAgCkDAAhjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGhBiAAmAwAId8GAgCXDAAhDgcAAJkMACAJAACADAAgDgAAmgwAIIkGAACWDAAwigYAABsAEIsGAACWDAAwjAYCAKQMACGNBgEA9AsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaEGIACYDAAhlQcAABsAIJYHAAAbACAD2wYAACUAINwGAAAlACDdBgAAJQAgDwYAAJYNACAHAACZDAAgCAAAkw0AIAsAAJcNACAMAACUDQAgiQYAAJUNADCKBgAAFwAQiwYAAJUNADCMBgIApAwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIacGAgCkDAAh3wYCAJcMACH8BgIAlwwAIRkFAAD_CwAgCQAAgAwAIDwBAP4LACE9AQD-CwAhiQYAAP0LADCKBgAAEQAQiwYAAP0LADCMBgIApAwAIZIGQAD2CwAhkwZAAPYLACGjBgEA_gsAIcQGAQD-CwAh0AYBAP4LACHRBgEA_gsAIeAGAQD0CwAh4QYBAP4LACHiBgEA9AsAIeMGQAD1CwAh5AYBAPQLACHlBgEA9AsAIeYGAQD-CwAh5wYBAP4LACHoBgEA_gsAIZUHAAARACCWBwAAEQAgEAcAAJkMACAIAACTDQAgCQAAgAwAIAwAAJQNACCJBgAAkg0AMIoGAAAeABCLBgAAkg0AMIwGAgCkDAAhjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGhBiAAmAwAId8GAgCXDAAhlQcAAB4AIJYHAAAeACAVBgAAmg0AIA8AAJkMACARAAC8DAAgFQAAmw0AIBYAAJwNACAaAACdDQAgNAAAoQwAIDsAAKMMACCJBgAAmA0AMIoGAAATABCLBgAAmA0AMIwGAgCkDAAhjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGiBgEA9AsAIaMGAQD-CwAhpAYBAPQLACGmBgAAmQ2mBiKnBgIAlwwAIQSUBgAAAKYGApUGAAAApgYIlgYAAACmBgibBgAAywumBiIZBQAA_wsAIAkAAIAMACA8AQD-CwAhPQEA_gsAIYkGAAD9CwAwigYAABEAEIsGAAD9CwAwjAYCAKQMACGSBkAA9gsAIZMGQAD2CwAhowYBAP4LACHEBgEA_gsAIdAGAQD-CwAh0QYBAP4LACHgBgEA9AsAIeEGAQD-CwAh4gYBAPQLACHjBkAA9QsAIeQGAQD0CwAh5QYBAPQLACHmBgEA_gsAIecGAQD-CwAh6AYBAP4LACGVBwAAEQAglgcAABEAIBwHAACZDAAgEAAAwgwAIBcAAMMMACAsAAC4DAAgPAAAnw0AID0AAKANACA-AADjDAAgPwAA2QwAIIkGAACeDQAwigYAAA0AEIsGAACeDQAwjAYCAKQMACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGfBgIApAwAIb4GAQD0CwAhvwYBAP4LACHABgEA_gsAIcEGAQD-CwAhwgYBAP4LACHDBgEA_gsAIcQGAQD-CwAhxQYBAP4LACHGBgIAlwwAIccGAgCXDAAhlQcAAA0AIJYHAAANACARBwAAmQwAIBAAAMIMACAXAADDDAAgiQYAAMEMADCKBgAASAAQiwYAAMEMADCMBgIApAwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIZ8GAgCkDAAhxAYBAPQLACHOBgEA9AsAIfQGAQD-CwAh9QYBAP4LACGVBwAASAAglgcAAEgAIBMHAACZDAAgEAAAwgwAIBkAAIQNACAbAACeDAAgNQAAowwAIDkAAKIMACCJBgAAgw0AMIoGAABRABCLBgAAgw0AMIwGAgCkDAAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhnwYCAKQMACG2BgEA9AsAIbcGAgCkDAAhuAYBAP4LACGVBwAAUQAglgcAAFEAIBoHAACZDAAgEAAAwgwAIBcAAMMMACAsAAC4DAAgPAAAnw0AID0AAKANACA-AADjDAAgPwAA2QwAIIkGAACeDQAwigYAAA0AEIsGAACeDQAwjAYCAKQMACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGfBgIApAwAIb4GAQD0CwAhvwYBAP4LACHABgEA_gsAIcEGAQD-CwAhwgYBAP4LACHDBgEA_gsAIcQGAQD-CwAhxQYBAP4LACHGBgIAlwwAIccGAgCXDAAhDQQAAPgLACA9AACzDQAgQAAA-QsAIIkGAACyDQAwigYAAAUAEIsGAACyDQAwjAYCAKQMACGNBgEA9AsAIZIGQAD1CwAhkwZAAPYLACG_BgIApAwAIZUHAAAFACCWBwAABQAgDAMAAPcLACAEAAD4CwAgQAAA-QsAIIkGAADzCwAwigYAAP0BABCLBgAA8wsAMIwGAgCkDAAhjQYBAPQLACGSBkAA9QsAIZMGQAD2CwAhlQcAAP0BACCWBwAA_QEAIDsFAAD_CwAgCQAAgAwAIAwAAJQNACAOAACaDAAgEQAAvAwAIBMAAL0MACAXAADDDAAgGAAApgwAIBsAAJ4MACAeAACfDAAgHwAAqAwAICMAAKkMACAkAACqDAAgKAAArgwAICwAALgMACAuAACyDAAgNAAAoQwAIDUAAKMMACA5AACiDAAgOgAAoAwAIDwAAJ8NACA9AACgDQAgPgAA4wwAID8AANkMACBAAAD5CwAgQQAAog0AIEIAAKMNACBDAACkDQAgRAAApQ0AIEUAAKYNACBGAACnDQAgRwAAqA0AIEgAAKkNACBJAACqDQAgSgAAqw0AIEsAAKwNACBMAACtDQAgTQAArg0AIE4AAK8NACBPAACwDQAgUAAAsQ0AIIkGAAChDQAwigYAAAMAEIsGAAChDQAwjAYCAKQMACGNBgEA9AsAIaMGAQD-CwAhvwYCAJcMACHABgIAlwwAIcYGAgCXDAAhxwYCAJcMACHMBgEA_gsAIc0GAQD-CwAhzgYBAP4LACHPBgIAlwwAIdAGAQD-CwAh0QYBAP4LACHSBkAA9QsAIdMGQAD2CwAhA9sGAABxACDcBgAAcQAg3QYAAHEAIAPbBgAAlAIAINwGAACUAgAg3QYAAJQCACAD2wYAAEgAINwGAABIACDdBgAASAAgA9sGAACcAgAg3AYAAJwCACDdBgAAnAIAIAPbBgAAoAIAINwGAACgAgAg3QYAAKACACAD2wYAAKUCACDcBgAApQIAIN0GAAClAgAgA9sGAACpAgAg3AYAAKkCACDdBgAAqQIAIAPbBgAAtAIAINwGAAC0AgAg3QYAALQCACAD2wYAAKMBACDcBgAAowEAIN0GAACjAQAgA9sGAACrAQAg3AYAAKsBACDdBgAAqwEAIAPbBgAAwgIAINwGAADCAgAg3QYAAMICACAD2wYAAMYCACDcBgAAxgIAIN0GAADGAgAgA9sGAADMAgAg3AYAAMwCACDdBgAAzAIAIAPbBgAAzwIAINwGAADPAgAg3QYAAM8CACAD2wYAANMCACDcBgAA0wIAIN0GAADTAgAgA9sGAAAbACDcBgAAGwAg3QYAABsAIAsEAAD4CwAgPQAAsw0AIEAAAPkLACCJBgAAsg0AMIoGAAAFABCLBgAAsg0AMIwGAgCkDAAhjQYBAPQLACGSBkAA9QsAIZMGQAD2CwAhvwYCAKQMACEMAwAA9wsAIAQAAPgLACBAAAD5CwAgiQYAAPMLADCKBgAA_QEAEIsGAADzCwAwjAYCAKQMACGNBgEA9AsAIZIGQAD1CwAhkwZAAPYLACGVBwAA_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_CAAIJsHAAADACCcBwAAAwAgnQcAAAsAIAtdAADYDQAwXgAA3Q0AMJcHAADZDQAwmAcAANoNADCZBwAA2w0AIJoHAADcDQAwmwcAANwNADCcBwAA3A0AMJ0HAADcDQAwngcAAN4NADCfBwAA3w0AMBEHAACADgAgGgAA_Q0AIBwAAP4NACAtAAD8DQAgMAAA_w0AIDEAAIEOACA4AACCDgAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAawGQAAAAAGuBgIAAAABrwYCAAAAAbEGAgAAAAGzBgIAAAABtQYCAAAAAQIAAAChAQAgXQAA-w0AIAMAAAChAQAgXQAA-w0AIF4AAOINACABVgAA-yAAMBcHAACZDAAgGgAA4AwAIBwAANQMACAtAADTDAAgMAAA4QwAIDEAANgMACA2AADiDAAgOAAA4wwAIIkGAADfDAAwigYAAJ8BABCLBgAA3wwAMIwGAgAAAAGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGsBkAA9gsAIa4GAgCkDAAhrwYCAKQMACGxBgIAlwwAIbMGAgCXDAAhtQYCAKQMACG9BgIAlwwAIYcHAADeDAAgAgAAAKEBACBWAADiDQAgAgAAAOANACBWAADhDQAgDokGAADfDQAwigYAAOANABCLBgAA3w0AMIwGAgCkDAAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhrAZAAPYLACGuBgIApAwAIa8GAgCkDAAhsQYCAJcMACGzBgIAlwwAIbUGAgCkDAAhvQYCAJcMACEOiQYAAN8NADCKBgAA4A0AEIsGAADfDQAwjAYCAKQMACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGsBkAA9gsAIa4GAgCkDAAhrwYCAKQMACGxBgIAlwwAIbMGAgCXDAAhtQYCAKQMACG9BgIAlwwAIQqMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIawGQAC7DQAhrgYCAL0NACGvBgIAvQ0AIbEGAgC-DQAhswYCAL4NACG1BgIAvQ0AIREHAADnDQAgGgAA5A0AIBwAAOUNACAtAADjDQAgMAAA5g0AIDEAAOgNACA4AADpDQAgjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGsBkAAuw0AIa4GAgC9DQAhrwYCAL0NACGxBgIAvg0AIbMGAgC-DQAhtQYCAL0NACEFXQAA3CAAIF4AAPkgACCXBwAA3SAAIJgHAAD4IAAgnQcAAGwAIAVdAADaIAAgXgAA9iAAIJcHAADbIAAgmAcAAPUgACCdBwAAVQAgBV0AANggACBeAADzIAAglwcAANkgACCYBwAA8iAAIJ0HAADVAgAgB10AANYgACBeAADwIAAglwcAANcgACCYBwAA7yAAIJsHAACjAQAgnAcAAKMBACCdBwAAuQIAIAddAADUIAAgXgAA7SAAIJcHAADVIAAgmAcAAOwgACCbBwAAAwAgnAcAAAMAIJ0HAAALACAHXQAA0iAAIF4AAOogACCXBwAA0yAAIJgHAADpIAAgmwcAABMAIJwHAAATACCdBwAAFQAgC10AAOoNADBeAADvDQAwlwcAAOsNADCYBwAA7A0AMJkHAADtDQAgmgcAAO4NADCbBwAA7g0AMJwHAADuDQAwnQcAAO4NADCeBwAA8A0AMJ8HAADxDQAwCAcAAPoNACAVAAD5DQAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaYGAAAAvQYCqgYCAAAAAQIAAADIAQAgXQAA-A0AIAMAAADIAQAgXQAA-A0AIF4AAPUNACABVgAA6CAAMA4HAACZDAAgFQAAywwAIDcAAMoMACCJBgAAyAwAMIoGAADGAQAQiwYAAMgMADCMBgIAAAABkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhpgYAAMkMvQYiqgYCAKQMACG7BgIApAwAIYMHAADHDAAgAgAAAMgBACBWAAD1DQAgAgAAAPINACBWAADzDQAgCokGAADxDQAwigYAAPINABCLBgAA8Q0AMIwGAgCkDAAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhpgYAAMkMvQYiqgYCAKQMACG7BgIApAwAIQqJBgAA8Q0AMIoGAADyDQAQiwYAAPENADCMBgIApAwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaYGAADJDL0GIqoGAgCkDAAhuwYCAKQMACEGjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGmBgAA9A29BiKqBgIAvQ0AIQGaBwAAAL0GAggHAAD3DQAgFQAA9g0AIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhpgYAAPQNvQYiqgYCAL0NACEFXQAA4CAAIF4AAOYgACCXBwAA4SAAIJgHAADlIAAgnQcAAA8AIAddAADeIAAgXgAA4yAAIJcHAADfIAAgmAcAAOIgACCbBwAAAwAgnAcAAAMAIJ0HAAALACAIBwAA-g0AIBUAAPkNACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABpgYAAAC9BgKqBgIAAAABA10AAOAgACCXBwAA4SAAIJ0HAAAPACADXQAA3iAAIJcHAADfIAAgnQcAAAsAIBEHAACADgAgGgAA_Q0AIBwAAP4NACAtAAD8DQAgMAAA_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_AgAgBV0AAKEgACBeAAC-IAAglwcAAKIgACCYBwAAvSAAIJ0HAAC5AgAgB10AAJ8gACBeAAC7IAAglwcAAKAgACCYBwAAuiAAIJsHAAADACCcBwAAAwAgnQcAAAsAIAddAACdIAAgXgAAuCAAIJcHAACeIAAgmAcAALcgACCbBwAAEwAgnAcAABMAIJ0HAAAVACALXQAAnQ4AMF4AAKIOADCXBwAAng4AMJgHAACfDgAwmQcAAKAOACCaBwAAoQ4AMJsHAAChDgAwnAcAAKEOADCdBwAAoQ4AMJ4HAACjDgAwnwcAAKQOADAHXQAAmyAAIF4AALUgACCXBwAAnCAAIJgHAAC0IAAgmwcAAJUBACCcBwAAlQEAIJ0HAACXAQAgCAcAAK0OACAVAACsDgAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaoGAgAAAAGrBhAAAAABAgAAALcBACBdAACrDgAgAwAAALcBACBdAACrDgAgXgAAqA4AIAFWAACzIAAwDgcAAJkMACAVAADLDAAgMgAAzwwAIIkGAADNDAAwigYAALUBABCLBgAAzQwAMIwGAgAAAAGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGpBgIApAwAIaoGAgCkDAAhqwYQAM4MACGEBwAAzAwAIAIAAAC3AQAgVgAAqA4AIAIAAAClDgAgVgAApg4AIAqJBgAApA4AMIoGAAClDgAQiwYAAKQOADCMBgIApAwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIakGAgCkDAAhqgYCAKQMACGrBhAAzgwAIQqJBgAApA4AMIoGAAClDgAQiwYAAKQOADCMBgIApAwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIakGAgCkDAAhqgYCAKQMACGrBhAAzgwAIQaMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaoGAgC9DQAhqwYQAKcOACEFmgcQAAAAAaAHEAAAAAGhBxAAAAABogcQAAAAAaMHEAAAAAEIBwAAqg4AIBUAAKkOACCMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaoGAgC9DQAhqwYQAKcOACEFXQAAqyAAIF4AALEgACCXBwAArCAAIJgHAACwIAAgnQcAAA8AIAddAACpIAAgXgAAriAAIJcHAACqIAAgmAcAAK0gACCbBwAAAwAgnAcAAAMAIJ0HAAALACAIBwAArQ4AIBUAAKwOACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABqgYCAAAAAasGEAAAAAEDXQAAqyAAIJcHAACsIAAgnQcAAA8AIANdAACpIAAglwcAAKogACCdBwAACwAgFQcAALMOACAcAACwDgAgJgAAtg4AIC0AAK8OACAvAACxDgAgMAAAsg4AIDEAALQOACAzAAC1DgAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGsBkAAAAABrQYQAAAAAa4GAgAAAAGvBgIAAAABsAYCAAAAAbEGAgAAAAGzBgIAAAABtAYCAAAAAQNdAACnIAAglwcAAKggACCdBwAAbAAgA10AAKUgACCXBwAApiAAIJ0HAADVAgAgA10AAKMgACCXBwAApCAAIJ0HAAC_AgAgA10AAKEgACCXBwAAoiAAIJ0HAAC5AgAgA10AAJ8gACCXBwAAoCAAIJ0HAAALACADXQAAnSAAIJcHAACeIAAgnQcAABUAIARdAACdDgAwlwcAAJ4OADCZBwAAoA4AIJ0HAAChDgAwA10AAJsgACCXBwAAnCAAIJ0HAACXAQAgDQcAANsOACAdAADeDgAgIgAA3Q4AICUAANwOACAoAADfDgAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAcgGAgAAAAHJBgIAAAABygYCAAAAAcsGEAAAAAECAAAAfAAgXQAA2g4AIAMAAAB8ACBdAADaDgAgXgAAwQ4AIAFWAACaIAAwEwcAAJkMACAdAAD0DAAgIQAA1wwAICIAAPMMACAlAADyDAAgKAAArgwAIIkGAADxDAAwigYAAHoAEIsGAADxDAAwjAYCAAAAAZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIbIGAgCkDAAhyAYCAKQMACHJBgIApAwAIcoGAgCkDAAhywYQAM4MACGLBwAA8AwAIAIAAAB8ACBWAADBDgAgAgAAAL8OACBWAADADgAgDIkGAAC-DgAwigYAAL8OABCLBgAAvg4AMIwGAgCkDAAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhsgYCAKQMACHIBgIApAwAIckGAgCkDAAhygYCAKQMACHLBhAAzgwAIQyJBgAAvg4AMIoGAAC_DgAQiwYAAL4OADCMBgIApAwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIbIGAgCkDAAhyAYCAKQMACHJBgIApAwAIcoGAgCkDAAhywYQAM4MACEIjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACHIBgIAvQ0AIckGAgC9DQAhygYCAL0NACHLBhAApw4AIQ0HAADCDgAgHQAAxQ4AICIAAMQOACAlAADDDgAgKAAAxg4AIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhyAYCAL0NACHJBgIAvQ0AIcoGAgC9DQAhywYQAKcOACEHXQAA_B8AIF4AAJggACCXBwAA_R8AIJgHAACXIAAgmwcAAAMAIJwHAAADACCdBwAACwAgBV0AAPofACBeAACVIAAglwcAAPsfACCYBwAAlCAAIJ0HAADIAgAgBV0AAPgfACBeAACSIAAglwcAAPkfACCYBwAAkSAAIJ0HAACSAgAgBV0AAPYfACBeAACPIAAglwcAAPcfACCYBwAAjiAAIJ0HAAABACALXQAAxw4AMF4AAMwOADCXBwAAyA4AMJgHAADJDgAwmQcAAMoOACCaBwAAyw4AMJsHAADLDgAwnAcAAMsOADCdBwAAyw4AMJ4HAADNDgAwnwcAAM4OADARBwAA2Q4AICYAANcOACApAADYDgAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaYGAAAA9AYCywYQAAAAAd4GAgAAAAHrBgIAAAAB7QYCAAAAAe4GAQAAAAHvBhAAAAAB8AYCAAAAAfEGAgAAAAHyBhAAAAABAgAAAIQBACBdAADWDgAgAwAAAIQBACBdAADWDgAgXgAA0g4AIAFWAACNIAAwFwcAAJkMACAmAADtDAAgJwAA7gwAICkAAO8MACCJBgAA6wwAMIoGAACCAQAQiwYAAOsMADCMBgIAAAABkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhpgYAAOwM9AYiywYQAM4MACHeBgIApAwAIesGAgAAAAHsBgIApAwAIe0GAgCkDAAh7gYBAPQLACHvBhAAzgwAIfAGAgCkDAAh8QYCAKQMACHyBhAAzgwAIYoHAADqDAAgAgAAAIQBACBWAADSDgAgAgAAAM8OACBWAADQDgAgEokGAADODgAwigYAAM8OABCLBgAAzg4AMIwGAgCkDAAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhpgYAAOwM9AYiywYQAM4MACHeBgIApAwAIesGAgCkDAAh7AYCAKQMACHtBgIApAwAIe4GAQD0CwAh7wYQAM4MACHwBgIApAwAIfEGAgCkDAAh8gYQAM4MACESiQYAAM4OADCKBgAAzw4AEIsGAADODgAwjAYCAKQMACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGmBgAA7Az0BiLLBhAAzgwAId4GAgCkDAAh6wYCAKQMACHsBgIApAwAIe0GAgCkDAAh7gYBAPQLACHvBhAAzgwAIfAGAgCkDAAh8QYCAKQMACHyBhAAzgwAIQ6MBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaYGAADRDvQGIssGEACnDgAh3gYCAL0NACHrBgIAvQ0AIe0GAgC9DQAh7gYBALoNACHvBhAApw4AIfAGAgC9DQAh8QYCAL0NACHyBhAApw4AIQGaBwAAAPQGAhEHAADVDgAgJgAA0w4AICkAANQOACCMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaYGAADRDvQGIssGEACnDgAh3gYCAL0NACHrBgIAvQ0AIe0GAgC9DQAh7gYBALoNACHvBhAApw4AIfAGAgC9DQAh8QYCAL0NACHyBhAApw4AIQVdAACCIAAgXgAAiyAAIJcHAACDIAAgmAcAAIogACCdBwAAlwEAIAVdAACAIAAgXgAAiCAAIJcHAACBIAAgmAcAAIcgACCdBwAAxAIAIAddAAD-HwAgXgAAhSAAIJcHAAD_HwAgmAcAAIQgACCbBwAAAwAgnAcAAAMAIJ0HAAALACARBwAA2Q4AICYAANcOACApAADYDgAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaYGAAAA9AYCywYQAAAAAd4GAgAAAAHrBgIAAAAB7QYCAAAAAe4GAQAAAAHvBhAAAAAB8AYCAAAAAfEGAgAAAAHyBhAAAAABA10AAIIgACCXBwAAgyAAIJ0HAACXAQAgA10AAIAgACCXBwAAgSAAIJ0HAADEAgAgA10AAP4fACCXBwAA_x8AIJ0HAAALACANBwAA2w4AIB0AAN4OACAiAADdDgAgJQAA3A4AICgAAN8OACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAAByAYCAAAAAckGAgAAAAHKBgIAAAABywYQAAAAAQNdAAD8HwAglwcAAP0fACCdBwAACwAgA10AAPofACCXBwAA-x8AIJ0HAADIAgAgA10AAPgfACCXBwAA-R8AIJ0HAACSAgAgA10AAPYfACCXBwAA9x8AIJ0HAAABACAEXQAAxw4AMJcHAADIDgAwmQcAAMoOACCdBwAAyw4AMAwHAADwDgAgLwAA8Q4AIDAAAPIOACCMBgIAAAABjQYBAAAAAY4GQAAAAAGPBkAAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABsAYCAAAAAbEGAgAAAAECAAAAqAEAIF0AAO8OACADAAAAqAEAIF0AAO8OACBeAADrDgAgAVYAAPUfADASBwAAmQwAICEAANcMACAvAADdDAAgMAAA1gwAIIkGAADcDAAwigYAAKYBABCLBgAA3AwAMIwGAgAAAAGNBgEA9AsAIY4GQAD1CwAhjwZAAPYLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGwBgIAlwwAIbEGAgCkDAAhsgYCAKQMACGGBwAA2wwAIAIAAACoAQAgVgAA6w4AIAIAAADoDgAgVgAA6Q4AIA2JBgAA5w4AMIoGAADoDgAQiwYAAOcOADCMBgIApAwAIY0GAQD0CwAhjgZAAPULACGPBkAA9gsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIbAGAgCXDAAhsQYCAKQMACGyBgIApAwAIQ2JBgAA5w4AMIoGAADoDgAQiwYAAOcOADCMBgIApAwAIY0GAQD0CwAhjgZAAPULACGPBkAA9gsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIbAGAgCXDAAhsQYCAKQMACGyBgIApAwAIQmMBgIAvQ0AIY0GAQC6DQAhjgZAAOoOACGPBkAAuw0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIbAGAgC-DQAhsQYCAL0NACEBmgdAAAAAAQwHAADsDgAgLwAA7Q4AIDAAAO4OACCMBgIAvQ0AIY0GAQC6DQAhjgZAAOoOACGPBkAAuw0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIbAGAgC-DQAhsQYCAL0NACEHXQAA6h8AIF4AAPMfACCXBwAA6x8AIJgHAADyHwAgmwcAAAMAIJwHAAADACCdBwAACwAgB10AAOgfACBeAADwHwAglwcAAOkfACCYBwAA7x8AIJsHAACrAQAgnAcAAKsBACCdBwAAvwIAIAVdAADmHwAgXgAA7R8AIJcHAADnHwAgmAcAAOwfACCdBwAAuQIAIAwHAADwDgAgLwAA8Q4AIDAAAPIOACCMBgIAAAABjQYBAAAAAY4GQAAAAAGPBkAAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABsAYCAAAAAbEGAgAAAAEDXQAA6h8AIJcHAADrHwAgnQcAAAsAIANdAADoHwAglwcAAOkfACCdBwAAvwIAIANdAADmHwAglwcAAOcfACCdBwAAuQIAIAsHAACGDwAgGgAAgw8AIBwAAIQPACAtAACFDwAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAa4GAgAAAAGvBgIAAAABtQYCAAAAAQIAAABbACBdAACCDwAgAwAAAFsAIF0AAIIPACBeAAD9DgAgAVYAAOUfADARBwAAmQwAIBoAAOAMACAcAADUDAAgIQAA1wwAIC0AANMMACCJBgAAgg0AMIoGAABZABCLBgAAgg0AMIwGAgAAAAGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGuBgIApAwAIa8GAgCkDAAhsgYCAKQMACG1BgIApAwAIZAHAACBDQAgAgAAAFsAIFYAAP0OACACAAAA-w4AIFYAAPwOACALiQYAAPoOADCKBgAA-w4AEIsGAAD6DgAwjAYCAKQMACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGuBgIApAwAIa8GAgCkDAAhsgYCAKQMACG1BgIApAwAIQuJBgAA-g4AMIoGAAD7DgAQiwYAAPoOADCMBgIApAwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIa4GAgCkDAAhrwYCAKQMACGyBgIApAwAIbUGAgCkDAAhB4wGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhrgYCAL0NACGvBgIAvQ0AIbUGAgC9DQAhCwcAAIEPACAaAAD-DgAgHAAA_w4AIC0AAIAPACCMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIa4GAgC9DQAhrwYCAL0NACG1BgIAvQ0AIQVdAADXHwAgXgAA4x8AIJcHAADYHwAgmAcAAOIfACCdBwAAVQAgBV0AANUfACBeAADgHwAglwcAANYfACCYBwAA3x8AIJ0HAADVAgAgBV0AANMfACBeAADdHwAglwcAANQfACCYBwAA3B8AIJ0HAABsACAHXQAA0R8AIF4AANofACCXBwAA0h8AIJgHAADZHwAgmwcAAAMAIJwHAAADACCdBwAACwAgCwcAAIYPACAaAACDDwAgHAAAhA8AIC0AAIUPACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABrgYCAAAAAa8GAgAAAAG1BgIAAAABA10AANcfACCXBwAA2B8AIJ0HAABVACADXQAA1R8AIJcHAADWHwAgnQcAANUCACADXQAA0x8AIJcHAADUHwAgnQcAAGwAIANdAADRHwAglwcAANIfACCdBwAACwAgDwcAAMMPACAVAADBDwAgKAAAxg8AIC0AAMIPACA0AADFDwAgOgAAxA8AIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGmBgAAANsGAqoGAgAAAAGsBkAAAAABrgYCAAAAAdkGAgAAAAECAAAAlwEAIF0AAMAPACADAAAAlwEAIF0AAMAPACBeAACSDwAgAVYAANAfADAVBwAAmQwAIBUAAMsMACAhAADXDAAgKAAArgwAIC0AANMMACA0AAChDAAgOgAAoAwAIIkGAADoDAAwigYAAJUBABCLBgAA6AwAMIwGAgAAAAGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGmBgAA6QzbBiKqBgIApAwAIawGQAD2CwAhrgYCAKQMACGyBgIApAwAIdkGAgAAAAGJBwAA5wwAIAIAAACXAQAgVgAAkg8AIAIAAACPDwAgVgAAkA8AIA2JBgAAjg8AMIoGAACPDwAQiwYAAI4PADCMBgIApAwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaYGAADpDNsGIqoGAgCkDAAhrAZAAPYLACGuBgIApAwAIbIGAgCkDAAh2QYCAKQMACENiQYAAI4PADCKBgAAjw8AEIsGAACODwAwjAYCAKQMACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGmBgAA6QzbBiKqBgIApAwAIawGQAD2CwAhrgYCAKQMACGyBgIApAwAIdkGAgCkDAAhCYwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhpgYAAJEP2wYiqgYCAL0NACGsBkAAuw0AIa4GAgC9DQAh2QYCAL0NACEBmgcAAADbBgIPBwAAlQ8AIBUAAJMPACAoAACYDwAgLQAAlA8AIDQAAJcPACA6AACWDwAgjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGmBgAAkQ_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-DQAhBV0AALsfACBeAAC-HwAglwcAALwfACCYBwAAvR8AIJ0HAAC2AgAgFQcAALMOACAcAACwDgAgIQAArg8AIC0AAK8OACAvAACxDgAgMAAAsg4AIDEAALQOACAzAAC1DgAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGsBkAAAAABrQYQAAAAAa4GAgAAAAGvBgIAAAABsAYCAAAAAbEGAgAAAAGyBgIAAAABswYCAAAAAQNdAAC7HwAglwcAALwfACCdBwAAtgIAIAoHAAC-DwAgHAAAvw8AIIwGAgAAAAGNBgEAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABpgYAAAC9BgKsBkAAAAABrwYCAAAAAQIAAABmACBdAAC9DwAgAwAAAGYAIF0AAL0PACBeAAC6DwAgAVYAALofADAQBwAAmQwAIBwAANQMACAmAADtDAAgiQYAAP4MADCKBgAAZAAQiwYAAP4MADCMBgIAAAABjQYBAP4LACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGmBgAAyQy9BiKsBkAA9QsAIa8GAgCkDAAh3gYCAKQMACGOBwAA_QwAIAIAAABmACBWAAC6DwAgAgAAALcPACBWAAC4DwAgDIkGAAC2DwAwigYAALcPABCLBgAAtg8AMIwGAgCkDAAhjQYBAP4LACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGmBgAAyQy9BiKsBkAA9QsAIa8GAgCkDAAh3gYCAKQMACEMiQYAALYPADCKBgAAtw8AEIsGAAC2DwAwjAYCAKQMACGNBgEA_gsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaYGAADJDL0GIqwGQAD1CwAhrwYCAKQMACHeBgIApAwAIQiMBgIAvQ0AIY0GAQC5DwAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhpgYAAPQNvQYirAZAAOoOACGvBgIAvQ0AIQGaBwEAAAABCgcAALsPACAcAAC8DwAgjAYCAL0NACGNBgEAuQ8AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaYGAAD0Db0GIqwGQADqDgAhrwYCAL0NACEHXQAAsh8AIF4AALgfACCXBwAAsx8AIJgHAAC3HwAgmwcAAAMAIJwHAAADACCdBwAACwAgBV0AALAfACBeAAC1HwAglwcAALEfACCYBwAAtB8AIJ0HAADVAgAgCgcAAL4PACAcAAC_DwAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGmBgAAAL0GAqwGQAAAAAGvBgIAAAABA10AALIfACCXBwAAsx8AIJ0HAAALACADXQAAsB8AIJcHAACxHwAgnQcAANUCACAPBwAAww8AIBUAAMEPACAoAADGDwAgLQAAwg8AIDQAAMUPACA6AADEDwAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaYGAAAA2wYCqgYCAAAAAawGQAAAAAGuBgIAAAAB2QYCAAAAAQNdAACuHwAglwcAAK8fACCdBwAADwAgA10AAKwfACCXBwAArR8AIJ0HAABsACADXQAAqh8AIJcHAACrHwAgnQcAAAsAIARdAACvDwAwlwcAALAPADCZBwAAsg8AIJ0HAACzDwAwBF0AAKQPADCXBwAApQ8AMJkHAACnDwAgnQcAAI0OADAEXQAAmQ8AMJcHAACaDwAwmQcAAJwPACCdBwAAyw4AMBcHAACYEAAgGwAAmhAAIB0AAJUQACAgAACTEAAgIgAAlBAAICoAAJYQACArAACXEAAgLAAAmRAAIDQAAJ0QACA1AACcEAAgOQAAmxAAIIwGAgAAAAGNBgEAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAAByQYCAAAAAcoGAgAAAAH2BgIAAAAB9wYCAAAAAfgGAgAAAAH5BgIAAAAB-gYCAAAAAQIAAABsACBdAACSEAAgAwAAAGwAIF0AAJIQACBeAADRDwAgAVYAAKkfADAdBwAAmQwAIBsAAJ4MACAdAAD0DAAgIAAA-QwAICEAANcMACAiAAD6DAAgKgAA-wwAICsAAPwMACAsAAC4DAAgNAAAoQwAIDUAAKMMACA5AACiDAAgiQYAAPgMADCKBgAAagAQiwYAAPgMADCMBgIAAAABjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGyBgIApAwAIckGAgCXDAAhygYCAKQMACH2BgIApAwAIfcGAgCkDAAh-AYCAKQMACH5BgIApAwAIfoGAgCkDAAhjQcAAPcMACACAAAAbAAgVgAA0Q8AIAIAAADPDwAgVgAA0A8AIBCJBgAAzg8AMIoGAADPDwAQiwYAAM4PADCMBgIApAwAIY0GAQD0CwAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhsgYCAKQMACHJBgIAlwwAIcoGAgCkDAAh9gYCAKQMACH3BgIApAwAIfgGAgCkDAAh-QYCAKQMACH6BgIApAwAIRCJBgAAzg8AMIoGAADPDwAQiwYAAM4PADCMBgIApAwAIY0GAQD0CwAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhsgYCAKQMACHJBgIAlwwAIcoGAgCkDAAh9gYCAKQMACH3BgIApAwAIfgGAgCkDAAh-QYCAKQMACH6BgIApAwAIQyMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhyQYCAL4NACHKBgIAvQ0AIfYGAgC9DQAh9wYCAL0NACH4BgIAvQ0AIfkGAgC9DQAh-gYCAL0NACEXBwAA1w8AIBsAANkPACAdAADUDwAgIAAA0g8AICIAANMPACAqAADVDwAgKwAA1g8AICwAANgPACA0AADcDwAgNQAA2w8AIDkAANoPACCMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhyQYCAL4NACHKBgIAvQ0AIfYGAgC9DQAh9wYCAL0NACH4BgIAvQ0AIfkGAgC9DQAh-gYCAL0NACEFXQAA_B4AIF4AAKcfACCXBwAA_R4AIJgHAACmHwAgnQcAAJYCACAHXQAA-h4AIF4AAKQfACCXBwAA-x4AIJgHAACjHwAgmwcAAHEAIJwHAABxACCdBwAAkgIAIAVdAAD4HgAgXgAAoR8AIJcHAAD5HgAgmAcAAKAfACCdBwAAAQAgBV0AAPYeACBeAACeHwAglwcAAPceACCYBwAAnR8AIJ0HAACeAgAgBV0AAPQeACBeAACbHwAglwcAAPUeACCYBwAAmh8AIJ0HAACrAgAgB10AAPIeACBeAACYHwAglwcAAPMeACCYBwAAlx8AIJsHAAADACCcBwAAAwAgnQcAAAsAIAtdAACHEAAwXgAAixAAMJcHAACIEAAwmAcAAIkQADCZBwAAihAAIJoHAACLDwAwmwcAAIsPADCcBwAAiw8AMJ0HAACLDwAwngcAAIwQADCfBwAAjg8AMAtdAAD8DwAwXgAAgBAAMJcHAAD9DwAwmAcAAP4PADCZBwAA_w8AIJoHAAD3DgAwmwcAAPcOADCcBwAA9w4AMJ0HAAD3DgAwngcAAIEQADCfBwAA-g4AMAtdAADxDwAwXgAA9Q8AMJcHAADyDwAwmAcAAPMPADCZBwAA9A8AIJoHAADLDQAwmwcAAMsNADCcBwAAyw0AMJ0HAADLDQAwngcAAPYPADCfBwAAzg0AMAtdAADmDwAwXgAA6g8AMJcHAADnDwAwmAcAAOgPADCZBwAA6Q8AIJoHAADcDQAwmwcAANwNADCcBwAA3A0AMJ0HAADcDQAwngcAAOsPADCfBwAA3w0AMAtdAADdDwAwXgAA4Q8AMJcHAADeDwAwmAcAAN8PADCZBwAA4A8AIJoHAACNDgAwmwcAAI0OADCcBwAAjQ4AMJ0HAACNDgAwngcAAOIPADCfBwAAkA4AMBUHAACzDgAgHAAAsA4AICEAAK4PACAmAAC2DgAgLwAAsQ4AIDAAALIOACAxAAC0DgAgMwAAtQ4AIIwGAgAAAAGNBgEAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABrAZAAAAAAa0GEAAAAAGvBgIAAAABsAYCAAAAAbEGAgAAAAGyBgIAAAABswYCAAAAAbQGAgAAAAECAAAAsQEAIF0AAOUPACADAAAAsQEAIF0AAOUPACBeAADkDwAgAVYAAJYfADACAAAAsQEAIFYAAOQPACACAAAAkQ4AIFYAAOMPACANjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIawGQAC7DQAhrQYQAJMOACGvBgIAvQ0AIbAGAgC9DQAhsQYCAL0NACGyBgIAvQ0AIbMGAgC-DQAhtAYCAL4NACEVBwAAmQ4AIBwAAJYOACAhAACsDwAgJgAAnA4AIC8AAJcOACAwAACYDgAgMQAAmg4AIDMAAJsOACCMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhrAZAALsNACGtBhAAkw4AIa8GAgC9DQAhsAYCAL0NACGxBgIAvQ0AIbIGAgC9DQAhswYCAL4NACG0BgIAvg0AIRUHAACzDgAgHAAAsA4AICEAAK4PACAmAAC2DgAgLwAAsQ4AIDAAALIOACAxAAC0DgAgMwAAtQ4AIIwGAgAAAAGNBgEAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABrAZAAAAAAa0GEAAAAAGvBgIAAAABsAYCAAAAAbEGAgAAAAGyBgIAAAABswYCAAAAAbQGAgAAAAERBwAAgA4AIBoAAP0NACAcAAD-DQAgMAAA_w0AIDEAAIEOACA2AADwDwAgOAAAgg4AIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGsBkAAAAABrwYCAAAAAbEGAgAAAAGzBgIAAAABtQYCAAAAAb0GAgAAAAECAAAAoQEAIF0AAO8PACADAAAAoQEAIF0AAO8PACBeAADtDwAgAVYAAJUfADACAAAAoQEAIFYAAO0PACACAAAA4A0AIFYAAOwPACAKjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGsBkAAuw0AIa8GAgC9DQAhsQYCAL4NACGzBgIAvg0AIbUGAgC9DQAhvQYCAL4NACERBwAA5w0AIBoAAOQNACAcAADlDQAgMAAA5g0AIDEAAOgNACA2AADuDwAgOAAA6Q0AIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhrAZAALsNACGvBgIAvQ0AIbEGAgC-DQAhswYCAL4NACG1BgIAvQ0AIb0GAgC-DQAhB10AAJAfACBeAACTHwAglwcAAJEfACCYBwAAkh8AIJsHAACaAQAgnAcAAJoBACCdBwAAnAEAIBEHAACADgAgGgAA_Q0AIBwAAP4NACAwAAD_DQAgMQAAgQ4AIDYAAPAPACA4AACCDgAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAawGQAAAAAGvBgIAAAABsQYCAAAAAbMGAgAAAAG1BgIAAAABvQYCAAAAAQNdAACQHwAglwcAAJEfACCdBwAAnAEAIA8HAACHDgAgGgAAhg4AIBwAAIUOACAhAAD7DwAgNQAAiA4AIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGvBgIAAAABsgYCAAAAAbUGAgAAAAHVBgAAANUGAtYGAQAAAAHXBgEAAAABAgAAAJwBACBdAAD6DwAgAwAAAJwBACBdAAD6DwAgXgAA-A8AIAFWAACPHwAwAgAAAJwBACBWAAD4DwAgAgAAAM8NACBWAAD3DwAgCowGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhrwYCAL0NACGyBgIAvQ0AIbUGAgC9DQAh1QYAANEN1QYi1gYBALoNACHXBgEAug0AIQ8HAADWDQAgGgAA1Q0AIBwAANQNACAhAAD5DwAgNQAA1w0AIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhrwYCAL0NACGyBgIAvQ0AIbUGAgC9DQAh1QYAANEN1QYi1gYBALoNACHXBgEAug0AIQVdAACKHwAgXgAAjR8AIJcHAACLHwAgmAcAAIwfACCdBwAAtgIAIA8HAACHDgAgGgAAhg4AIBwAAIUOACAhAAD7DwAgNQAAiA4AIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGvBgIAAAABsgYCAAAAAbUGAgAAAAHVBgAAANUGAtYGAQAAAAHXBgEAAAABA10AAIofACCXBwAAix8AIJ0HAAC2AgAgCwcAAIYPACAaAACDDwAgHAAAhA8AICEAAIYQACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABrwYCAAAAAbIGAgAAAAG1BgIAAAABAgAAAFsAIF0AAIUQACADAAAAWwAgXQAAhRAAIF4AAIMQACABVgAAiR8AMAIAAABbACBWAACDEAAgAgAAAPsOACBWAACCEAAgB4wGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhrwYCAL0NACGyBgIAvQ0AIbUGAgC9DQAhCwcAAIEPACAaAAD-DgAgHAAA_w4AICEAAIQQACCMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIa8GAgC9DQAhsgYCAL0NACG1BgIAvQ0AIQVdAACEHwAgXgAAhx8AIJcHAACFHwAgmAcAAIYfACCdBwAAtgIAIAsHAACGDwAgGgAAgw8AIBwAAIQPACAhAACGEAAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAa8GAgAAAAGyBgIAAAABtQYCAAAAAQNdAACEHwAglwcAAIUfACCdBwAAtgIAIA8HAADDDwAgFQAAwQ8AICEAAJEQACAoAADGDwAgNAAAxQ8AIDoAAMQPACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABpgYAAADbBgKqBgIAAAABrAZAAAAAAbIGAgAAAAHZBgIAAAABAgAAAJcBACBdAACQEAAgAwAAAJcBACBdAACQEAAgXgAAjhAAIAFWAACDHwAwAgAAAJcBACBWAACOEAAgAgAAAI8PACBWAACNEAAgCYwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhpgYAAJEP2wYiqgYCAL0NACGsBkAAuw0AIbIGAgC9DQAh2QYCAL0NACEPBwAAlQ8AIBUAAJMPACAhAACPEAAgKAAAmA8AIDQAAJcPACA6AACWDwAgjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGmBgAAkQ_bBiKqBgIAvQ0AIawGQAC7DQAhsgYCAL0NACHZBgIAvQ0AIQVdAAD-HgAgXgAAgR8AIJcHAAD_HgAgmAcAAIAfACCdBwAAtgIAIA8HAADDDwAgFQAAwQ8AICEAAJEQACAoAADGDwAgNAAAxQ8AIDoAAMQPACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABpgYAAADbBgKqBgIAAAABrAZAAAAAAbIGAgAAAAHZBgIAAAABA10AAP4eACCXBwAA_x4AIJ0HAAC2AgAgFwcAAJgQACAbAACaEAAgHQAAlRAAICAAAJMQACAiAACUEAAgKgAAlhAAICsAAJcQACAsAACZEAAgNAAAnRAAIDUAAJwQACA5AACbEAAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAHJBgIAAAABygYCAAAAAfYGAgAAAAH3BgIAAAAB-AYCAAAAAfkGAgAAAAH6BgIAAAABA10AAPweACCXBwAA_R4AIJ0HAACWAgAgA10AAPoeACCXBwAA-x4AIJ0HAACSAgAgA10AAPgeACCXBwAA-R4AIJ0HAAABACADXQAA9h4AIJcHAAD3HgAgnQcAAJ4CACADXQAA9B4AIJcHAAD1HgAgnQcAAKsCACADXQAA8h4AIJcHAADzHgAgnQcAAAsAIARdAACHEAAwlwcAAIgQADCZBwAAihAAIJ0HAACLDwAwBF0AAPwPADCXBwAA_Q8AMJkHAAD_DwAgnQcAAPcOADAEXQAA8Q8AMJcHAADyDwAwmQcAAPQPACCdBwAAyw0AMARdAADmDwAwlwcAAOcPADCZBwAA6Q8AIJ0HAADcDQAwBF0AAN0PADCXBwAA3g8AMJkHAADgDwAgnQcAAI0OADADXQAA8B4AIJcHAADxHgAgnQcAAAsAIARdAADHDwAwlwcAAMgPADCZBwAAyg8AIJ0HAADLDwAwBF0AAIcPADCXBwAAiA8AMJkHAACKDwAgnQcAAIsPADAEXQAA8w4AMJcHAAD0DgAwmQcAAPYOACCdBwAA9w4AMARdAADgDgAwlwcAAOEOADCZBwAA4w4AIJ0HAADkDgAwBF0AALcOADCXBwAAuA4AMJkHAAC6DgAgnQcAALsOADAEXQAAiQ4AMJcHAACKDgAwmQcAAIwOACCdBwAAjQ4AMARdAADHDQAwlwcAAMgNADCZBwAAyg0AIJ0HAADLDQAwAAAAAAABmgcgAAAAAQVdAADlHgAgXgAA7h4AIJcHAADmHgAgmAcAAO0eACCdBwAAFQAgBV0AAOMeACBeAADrHgAglwcAAOQeACCYBwAA6h4AIJ0HAACnAgAgB10AAOEeACBeAADoHgAglwcAAOIeACCYBwAA5x4AIJsHAAADACCcBwAAAwAgnQcAAAsAIANdAADlHgAglwcAAOYeACCdBwAAFQAgA10AAOMeACCXBwAA5B4AIJ0HAACnAgAgA10AAOEeACCXBwAA4h4AIJ0HAAALACAAAAAAAAGaBwAAAKYGAgddAACXHgAgXgAA3x4AIJcHAACYHgAgmAcAAN4eACCbBwAAEQAgnAcAABEAIJ0HAADFBgAgB10AAJUeACBeAADcHgAglwcAAJYeACCYBwAA2x4AIJsHAAADACCcBwAAAwAgnQcAAAsAIAtdAADSEQAwXgAA1xEAMJcHAADTEQAwmAcAANQRADCZBwAA1REAIJoHAADWEQAwmwcAANYRADCcBwAA1hEAMJ0HAADWEQAwngcAANgRADCfBwAA2REAMAddAACVEQAgXgAAmBEAIJcHAACWEQAgmAcAAJcRACCbBwAADQAgnAcAAA0AIJ0HAAAPACAHXQAA_BAAIF4AAP8QACCXBwAA_RAAIJgHAAD-EAAgmwcAAEgAIJwHAABIACCdBwAAmgIAIAddAADSEAAgXgAA1RAAIJcHAADTEAAgmAcAANQQACCbBwAAUQAgnAcAAFEAIJ0HAABVACALXQAAyRAAMF4AAM0QADCXBwAAyhAAMJgHAADLEAAwmQcAAMwQACCaBwAA3A0AMJsHAADcDQAwnAcAANwNADCdBwAA3A0AMJ4HAADOEAAwnwcAAN8NADALXQAAwBAAMF4AAMQQADCXBwAAwRAAMJgHAADCEAAwmQcAAMMQACCaBwAAjQ4AMJsHAACNDgAwnAcAAI0OADCdBwAAjQ4AMJ4HAADFEAAwnwcAAJAOADAVBwAAsw4AIBwAALAOACAhAACuDwAgJgAAtg4AIC0AAK8OACAvAACxDgAgMAAAsg4AIDMAALUOACCMBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAawGQAAAAAGtBhAAAAABrgYCAAAAAa8GAgAAAAGwBgIAAAABsQYCAAAAAbIGAgAAAAG0BgIAAAABAgAAALEBACBdAADIEAAgAwAAALEBACBdAADIEAAgXgAAxxAAIAFWAADaHgAwAgAAALEBACBWAADHEAAgAgAAAJEOACBWAADGEAAgDYwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGsBkAAuw0AIa0GEACTDgAhrgYCAL0NACGvBgIAvQ0AIbAGAgC9DQAhsQYCAL0NACGyBgIAvQ0AIbQGAgC-DQAhFQcAAJkOACAcAACWDgAgIQAArA8AICYAAJwOACAtAACVDgAgLwAAlw4AIDAAAJgOACAzAACbDgAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIawGQAC7DQAhrQYQAJMOACGuBgIAvQ0AIa8GAgC9DQAhsAYCAL0NACGxBgIAvQ0AIbIGAgC9DQAhtAYCAL4NACEVBwAAsw4AIBwAALAOACAhAACuDwAgJgAAtg4AIC0AAK8OACAvAACxDgAgMAAAsg4AIDMAALUOACCMBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAawGQAAAAAGtBhAAAAABrgYCAAAAAa8GAgAAAAGwBgIAAAABsQYCAAAAAbIGAgAAAAG0BgIAAAABEQcAAIAOACAaAAD9DQAgHAAA_g0AIC0AAPwNACAwAAD_DQAgNgAA8A8AIDgAAIIOACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABrAZAAAAAAa4GAgAAAAGvBgIAAAABsQYCAAAAAbUGAgAAAAG9BgIAAAABAgAAAKEBACBdAADREAAgAwAAAKEBACBdAADREAAgXgAA0BAAIAFWAADZHgAwAgAAAKEBACBWAADQEAAgAgAAAOANACBWAADPEAAgCowGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhrAZAALsNACGuBgIAvQ0AIa8GAgC9DQAhsQYCAL4NACG1BgIAvQ0AIb0GAgC-DQAhEQcAAOcNACAaAADkDQAgHAAA5Q0AIC0AAOMNACAwAADmDQAgNgAA7g8AIDgAAOkNACCMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIawGQAC7DQAhrgYCAL0NACGvBgIAvQ0AIbEGAgC-DQAhtQYCAL0NACG9BgIAvg0AIREHAACADgAgGgAA_Q0AIBwAAP4NACAtAAD8DQAgMAAA_w0AIDYAAPAPACA4AACCDgAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAawGQAAAAAGuBgIAAAABrwYCAAAAAbEGAgAAAAG1BgIAAAABvQYCAAAAAQwHAAD4EAAgGQAA9xAAIBsAAPkQACA1AAD7EAAgOQAA-hAAIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAG2BgEAAAABtwYCAAAAAbgGAQAAAAECAAAAVQAgXQAA0hAAIAMAAABRACBdAADSEAAgXgAA1hAAIA4AAABRACAHAADYEAAgGQAA1xAAIBsAANkQACA1AADbEAAgOQAA2hAAIFYAANYQACCMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIbYGAQC6DQAhtwYCAL0NACG4BgEAuQ8AIQwHAADYEAAgGQAA1xAAIBsAANkQACA1AADbEAAgOQAA2hAAIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhtgYBALoNACG3BgIAvQ0AIbgGAQC5DwAhBV0AAM4eACBeAADXHgAglwcAAM8eACCYBwAA1h4AIJ0HAADRAgAgB10AAMweACBeAADUHgAglwcAAM0eACCYBwAA0x4AIJsHAAADACCcBwAAAwAgnQcAAAsAIAtdAADuEAAwXgAA8hAAMJcHAADvEAAwmAcAAPAQADCZBwAA8RAAIJoHAAD3DgAwmwcAAPcOADCcBwAA9w4AMJ0HAAD3DgAwngcAAPMQADCfBwAA-g4AMAtdAADlEAAwXgAA6RAAMJcHAADmEAAwmAcAAOcQADCZBwAA6BAAIJoHAADLDQAwmwcAAMsNADCcBwAAyw0AMJ0HAADLDQAwngcAAOoQADCfBwAAzg0AMAtdAADcEAAwXgAA4BAAMJcHAADdEAAwmAcAAN4QADCZBwAA3xAAIJoHAADcDQAwmwcAANwNADCcBwAA3A0AMJ0HAADcDQAwngcAAOEQADCfBwAA3w0AMBEHAACADgAgHAAA_g0AIC0AAPwNACAwAAD_DQAgMQAAgQ4AIDYAAPAPACA4AACCDgAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAawGQAAAAAGuBgIAAAABrwYCAAAAAbEGAgAAAAGzBgIAAAABvQYCAAAAAQIAAAChAQAgXQAA5BAAIAMAAAChAQAgXQAA5BAAIF4AAOMQACABVgAA0h4AMAIAAAChAQAgVgAA4xAAIAIAAADgDQAgVgAA4hAAIAqMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIawGQAC7DQAhrgYCAL0NACGvBgIAvQ0AIbEGAgC-DQAhswYCAL4NACG9BgIAvg0AIREHAADnDQAgHAAA5Q0AIC0AAOMNACAwAADmDQAgMQAA6A0AIDYAAO4PACA4AADpDQAgjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGsBkAAuw0AIa4GAgC9DQAhrwYCAL0NACGxBgIAvg0AIbMGAgC-DQAhvQYCAL4NACERBwAAgA4AIBwAAP4NACAtAAD8DQAgMAAA_w0AIDEAAIEOACA2AADwDwAgOAAAgg4AIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGsBkAAAAABrgYCAAAAAa8GAgAAAAGxBgIAAAABswYCAAAAAb0GAgAAAAEPBwAAhw4AIBwAAIUOACAhAAD7DwAgLQAAhA4AIDUAAIgOACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABrgYCAAAAAa8GAgAAAAGyBgIAAAAB1QYAAADVBgLWBgEAAAAB1wYBAAAAAQIAAACcAQAgXQAA7RAAIAMAAACcAQAgXQAA7RAAIF4AAOwQACABVgAA0R4AMAIAAACcAQAgVgAA7BAAIAIAAADPDQAgVgAA6xAAIAqMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIa4GAgC9DQAhrwYCAL0NACGyBgIAvQ0AIdUGAADRDdUGItYGAQC6DQAh1wYBALoNACEPBwAA1g0AIBwAANQNACAhAAD5DwAgLQAA0w0AIDUAANcNACCMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIa4GAgC9DQAhrwYCAL0NACGyBgIAvQ0AIdUGAADRDdUGItYGAQC6DQAh1wYBALoNACEPBwAAhw4AIBwAAIUOACAhAAD7DwAgLQAAhA4AIDUAAIgOACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABrgYCAAAAAa8GAgAAAAGyBgIAAAAB1QYAAADVBgLWBgEAAAAB1wYBAAAAAQsHAACGDwAgHAAAhA8AICEAAIYQACAtAACFDwAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAa4GAgAAAAGvBgIAAAABsgYCAAAAAQIAAABbACBdAAD2EAAgAwAAAFsAIF0AAPYQACBeAAD1EAAgAVYAANAeADACAAAAWwAgVgAA9RAAIAIAAAD7DgAgVgAA9BAAIAeMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIa4GAgC9DQAhrwYCAL0NACGyBgIAvQ0AIQsHAACBDwAgHAAA_w4AICEAAIQQACAtAACADwAgjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGuBgIAvQ0AIa8GAgC9DQAhsgYCAL0NACELBwAAhg8AIBwAAIQPACAhAACGEAAgLQAAhQ8AIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGuBgIAAAABrwYCAAAAAbIGAgAAAAEDXQAAzh4AIJcHAADPHgAgnQcAANECACADXQAAzB4AIJcHAADNHgAgnQcAAAsAIARdAADuEAAwlwcAAO8QADCZBwAA8RAAIJ0HAAD3DgAwBF0AAOUQADCXBwAA5hAAMJkHAADoEAAgnQcAAMsNADAEXQAA3BAAMJcHAADdEAAwmQcAAN8QACCdBwAA3A0AMAoHAACTEQAgFwAAlBEAIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAHEBgEAAAABzgYBAAAAAfQGAQAAAAH1BgEAAAABAgAAAJoCACBdAAD8EAAgAwAAAEgAIF0AAPwQACBeAACAEQAgDAAAAEgAIAcAAIERACAXAACCEQAgVgAAgBEAIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhxAYBALoNACHOBgEAug0AIfQGAQC5DwAh9QYBALkPACEKBwAAgREAIBcAAIIRACCMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIcQGAQC6DQAhzgYBALoNACH0BgEAuQ8AIfUGAQC5DwAhB10AALweACBeAADKHgAglwcAAL0eACCYBwAAyR4AIJsHAAADACCcBwAAAwAgnQcAAAsAIAtdAACDEQAwXgAAiBEAMJcHAACEEQAwmAcAAIURADCZBwAAhhEAIJoHAACHEQAwmwcAAIcRADCcBwAAhxEAMJ0HAACHEQAwngcAAIkRADCfBwAAihEAMAcHAACSEQAgFQAAkREAIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGqBgIAAAABAgAAAE0AIF0AAJARACADAAAATQAgXQAAkBEAIF4AAI0RACABVgAAyB4AMA0HAACZDAAgFQAAywwAIBYAAIcNACCJBgAAhg0AMIoGAABLABCLBgAAhg0AMIwGAgAAAAGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGqBgIApAwAIboGAgCkDAAhkQcAAIUNACACAAAATQAgVgAAjREAIAIAAACLEQAgVgAAjBEAIAmJBgAAihEAMIoGAACLEQAQiwYAAIoRADCMBgIApAwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaoGAgCkDAAhugYCAKQMACEJiQYAAIoRADCKBgAAixEAEIsGAACKEQAwjAYCAKQMACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGqBgIApAwAIboGAgCkDAAhBYwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhqgYCAL0NACEHBwAAjxEAIBUAAI4RACCMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaoGAgC9DQAhBV0AAMAeACBeAADGHgAglwcAAMEeACCYBwAAxR4AIJ0HAAAPACAHXQAAvh4AIF4AAMMeACCXBwAAvx4AIJgHAADCHgAgmwcAAAMAIJwHAAADACCdBwAACwAgBwcAAJIRACAVAACREQAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaoGAgAAAAEDXQAAwB4AIJcHAADBHgAgnQcAAA8AIANdAAC-HgAglwcAAL8eACCdBwAACwAgA10AALweACCXBwAAvR4AIJ0HAAALACAEXQAAgxEAMJcHAACEEQAwmQcAAIYRACCdBwAAhxEAMBUHAADPEQAgFwAAzREAICwAAM4RACA8AADLEQAgPQAAzBEAID4AANARACA_AADREQAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAb4GAQAAAAG_BgEAAAABwAYBAAAAAcEGAQAAAAHCBgEAAAABwwYBAAAAAcQGAQAAAAHFBgEAAAABxgYCAAAAAccGAgAAAAECAAAADwAgXQAAlREAIAMAAAANACBdAACVEQAgXgAAmREAIBcAAAANACAHAACeEQAgFwAAnBEAICwAAJ0RACA8AACaEQAgPQAAmxEAID4AAJ8RACA_AACgEQAgVgAAmREAIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhvgYBALoNACG_BgEAuQ8AIcAGAQC5DwAhwQYBALkPACHCBgEAuQ8AIcMGAQC5DwAhxAYBALkPACHFBgEAuQ8AIcYGAgC-DQAhxwYCAL4NACEVBwAAnhEAIBcAAJwRACAsAACdEQAgPAAAmhEAID0AAJsRACA-AACfEQAgPwAAoBEAIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhvgYBALoNACG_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_RAAIJ0HAACaAgAgA10AANIQACCXBwAA0xAAIJ0HAABVACAEXQAAyRAAMJcHAADKEAAwmQcAAMwQACCdBwAA3A0AMARdAADAEAAwlwcAAMEQADCZBwAAwxAAIJ0HAACNDgAwAAAAAAAHXQAAiR4AIF4AAJMeACCXBwAAih4AIJgHAACSHgAgmwcAAAMAIJwHAAADACCdBwAACwAgC10AAPcRADBeAAD7EQAwlwcAAPgRADCYBwAA-REAMJkHAAD6EQAgmgcAAOQOADCbBwAA5A4AMJwHAADkDgAwnQcAAOQOADCeBwAA_BEAMJ8HAADnDgAwC10AAO4RADBeAADyEQAwlwcAAO8RADCYBwAA8BEAMJkHAADxEQAgmgcAAI0OADCbBwAAjQ4AMJwHAACNDgAwnQcAAI0OADCeBwAA8xEAMJ8HAACQDgAwFQcAALMOACAcAACwDgAgIQAArg8AICYAALYOACAtAACvDgAgMAAAsg4AIDEAALQOACAzAAC1DgAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGsBkAAAAABrQYQAAAAAa4GAgAAAAGvBgIAAAABsQYCAAAAAbIGAgAAAAGzBgIAAAABtAYCAAAAAQIAAACxAQAgXQAA9hEAIAMAAACxAQAgXQAA9hEAIF4AAPURACABVgAAkR4AMAIAAACxAQAgVgAA9REAIAIAAACRDgAgVgAA9BEAIA2MBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhrAZAALsNACGtBhAAkw4AIa4GAgC9DQAhrwYCAL0NACGxBgIAvQ0AIbIGAgC9DQAhswYCAL4NACG0BgIAvg0AIRUHAACZDgAgHAAAlg4AICEAAKwPACAmAACcDgAgLQAAlQ4AIDAAAJgOACAxAACaDgAgMwAAmw4AIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGsBkAAuw0AIa0GEACTDgAhrgYCAL0NACGvBgIAvQ0AIbEGAgC9DQAhsgYCAL0NACGzBgIAvg0AIbQGAgC-DQAhFQcAALMOACAcAACwDgAgIQAArg8AICYAALYOACAtAACvDgAgMAAAsg4AIDEAALQOACAzAAC1DgAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGsBkAAAAABrQYQAAAAAa4GAgAAAAGvBgIAAAABsQYCAAAAAbIGAgAAAAGzBgIAAAABtAYCAAAAAQwHAADwDgAgIQAAgRIAIDAAAPIOACCMBgIAAAABjQYBAAAAAY4GQAAAAAGPBkAAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABsQYCAAAAAbIGAgAAAAECAAAAqAEAIF0AAIASACADAAAAqAEAIF0AAIASACBeAAD-EQAgAVYAAJAeADACAAAAqAEAIFYAAP4RACACAAAA6A4AIFYAAP0RACAJjAYCAL0NACGNBgEAug0AIY4GQADqDgAhjwZAALsNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGxBgIAvQ0AIbIGAgC9DQAhDAcAAOwOACAhAAD_EQAgMAAA7g4AIIwGAgC9DQAhjQYBALoNACGOBkAA6g4AIY8GQAC7DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhsQYCAL0NACGyBgIAvQ0AIQVdAACLHgAgXgAAjh4AIJcHAACMHgAgmAcAAI0eACCdBwAAtgIAIAwHAADwDgAgIQAAgRIAIDAAAPIOACCMBgIAAAABjQYBAAAAAY4GQAAAAAGPBkAAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABsQYCAAAAAbIGAgAAAAEDXQAAix4AIJcHAACMHgAgnQcAALYCACADXQAAiR4AIJcHAACKHgAgnQcAAAsAIARdAAD3EQAwlwcAAPgRADCZBwAA-hEAIJ0HAADkDgAwBF0AAO4RADCXBwAA7xEAMJkHAADxEQAgnQcAAI0OADAAAAAAAAAAAAAAAAAAAAAAAAAAAAVdAACEHgAgXgAAhx4AIJcHAACFHgAgmAcAAIYeACCdBwAAFQAgA10AAIQeACCXBwAAhR4AIJ0HAAAVACAAAAAAAAddAADqHQAgXgAAgh4AIJcHAADrHQAgmAcAAIEeACCbBwAAAwAgnAcAAAMAIJ0HAAALACALXQAA3RIAMF4AAOESADCXBwAA3hIAMJgHAADfEgAwmQcAAOASACCaBwAA9w4AMJsHAAD3DgAwnAcAAPcOADCdBwAA9w4AMJ4HAADiEgAwnwcAAPoOADALXQAAzRIAMF4AANISADCXBwAAzhIAMJgHAADPEgAwmQcAANASACCaBwAA0RIAMJsHAADREgAwnAcAANESADCdBwAA0RIAMJ4HAADTEgAwnwcAANQSADALXQAAwhIAMF4AAMYSADCXBwAAwxIAMJgHAADEEgAwmQcAAMUSACCaBwAAsw8AMJsHAACzDwAwnAcAALMPADCdBwAAsw8AMJ4HAADHEgAwnwcAALYPADALXQAAuRIAMF4AAL0SADCXBwAAuhIAMJgHAAC7EgAwmQcAALwSACCaBwAAjQ4AMJsHAACNDgAwnAcAAI0OADCdBwAAjQ4AMJ4HAAC-EgAwnwcAAJAOADALXQAAsBIAMF4AALQSADCXBwAAsRIAMJgHAACyEgAwmQcAALMSACCaBwAAyw0AMJsHAADLDQAwnAcAAMsNADCdBwAAyw0AMJ4HAAC1EgAwnwcAAM4NADALXQAApxIAMF4AAKsSADCXBwAAqBIAMJgHAACpEgAwmQcAAKoSACCaBwAA3A0AMJsHAADcDQAwnAcAANwNADCdBwAA3A0AMJ4HAACsEgAwnwcAAN8NADARBwAAgA4AIBoAAP0NACAtAAD8DQAgMAAA_w0AIDEAAIEOACA2AADwDwAgOAAAgg4AIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGsBkAAAAABrgYCAAAAAbEGAgAAAAGzBgIAAAABtQYCAAAAAb0GAgAAAAECAAAAoQEAIF0AAK8SACADAAAAoQEAIF0AAK8SACBeAACuEgAgAVYAAIAeADACAAAAoQEAIFYAAK4SACACAAAA4A0AIFYAAK0SACAKjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGsBkAAuw0AIa4GAgC9DQAhsQYCAL4NACGzBgIAvg0AIbUGAgC9DQAhvQYCAL4NACERBwAA5w0AIBoAAOQNACAtAADjDQAgMAAA5g0AIDEAAOgNACA2AADuDwAgOAAA6Q0AIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhrAZAALsNACGuBgIAvQ0AIbEGAgC-DQAhswYCAL4NACG1BgIAvQ0AIb0GAgC-DQAhEQcAAIAOACAaAAD9DQAgLQAA_A0AIDAAAP8NACAxAACBDgAgNgAA8A8AIDgAAIIOACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABrAZAAAAAAa4GAgAAAAGxBgIAAAABswYCAAAAAbUGAgAAAAG9BgIAAAABDwcAAIcOACAaAACGDgAgIQAA-w8AIC0AAIQOACA1AACIDgAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAa4GAgAAAAGyBgIAAAABtQYCAAAAAdUGAAAA1QYC1gYBAAAAAdcGAQAAAAECAAAAnAEAIF0AALgSACADAAAAnAEAIF0AALgSACBeAAC3EgAgAVYAAP8dADACAAAAnAEAIFYAALcSACACAAAAzw0AIFYAALYSACAKjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGuBgIAvQ0AIbIGAgC9DQAhtQYCAL0NACHVBgAA0Q3VBiLWBgEAug0AIdcGAQC6DQAhDwcAANYNACAaAADVDQAgIQAA-Q8AIC0AANMNACA1AADXDQAgjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGuBgIAvQ0AIbIGAgC9DQAhtQYCAL0NACHVBgAA0Q3VBiLWBgEAug0AIdcGAQC6DQAhDwcAAIcOACAaAACGDgAgIQAA-w8AIC0AAIQOACA1AACIDgAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAa4GAgAAAAGyBgIAAAABtQYCAAAAAdUGAAAA1QYC1gYBAAAAAdcGAQAAAAEVBwAAsw4AICEAAK4PACAmAAC2DgAgLQAArw4AIC8AALEOACAwAACyDgAgMQAAtA4AIDMAALUOACCMBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAawGQAAAAAGtBhAAAAABrgYCAAAAAbAGAgAAAAGxBgIAAAABsgYCAAAAAbMGAgAAAAG0BgIAAAABAgAAALEBACBdAADBEgAgAwAAALEBACBdAADBEgAgXgAAwBIAIAFWAAD-HQAwAgAAALEBACBWAADAEgAgAgAAAJEOACBWAAC_EgAgDYwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGsBkAAuw0AIa0GEACTDgAhrgYCAL0NACGwBgIAvQ0AIbEGAgC9DQAhsgYCAL0NACGzBgIAvg0AIbQGAgC-DQAhFQcAAJkOACAhAACsDwAgJgAAnA4AIC0AAJUOACAvAACXDgAgMAAAmA4AIDEAAJoOACAzAACbDgAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIawGQAC7DQAhrQYQAJMOACGuBgIAvQ0AIbAGAgC9DQAhsQYCAL0NACGyBgIAvQ0AIbMGAgC-DQAhtAYCAL4NACEVBwAAsw4AICEAAK4PACAmAAC2DgAgLQAArw4AIC8AALEOACAwAACyDgAgMQAAtA4AIDMAALUOACCMBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAawGQAAAAAGtBhAAAAABrgYCAAAAAbAGAgAAAAGxBgIAAAABsgYCAAAAAbMGAgAAAAG0BgIAAAABCgcAAL4PACAmAADMEgAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGmBgAAAL0GAqwGQAAAAAHeBgIAAAABAgAAAGYAIF0AAMsSACADAAAAZgAgXQAAyxIAIF4AAMkSACABVgAA_R0AMAIAAABmACBWAADJEgAgAgAAALcPACBWAADIEgAgCIwGAgC9DQAhjQYBALkPACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGmBgAA9A29BiKsBkAA6g4AId4GAgC9DQAhCgcAALsPACAmAADKEgAgjAYCAL0NACGNBgEAuQ8AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaYGAAD0Db0GIqwGQADqDgAh3gYCAL0NACEFXQAA-B0AIF4AAPsdACCXBwAA-R0AIJgHAAD6HQAgnQcAAJcBACAKBwAAvg8AICYAAMwSACCMBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaYGAAAAvQYCrAZAAAAAAd4GAgAAAAEDXQAA-B0AIJcHAAD5HQAgnQcAAJcBACAHBwAA3BIAIB0AANsSACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABygYCAAAAAQIAAABhACBdAADaEgAgAwAAAGEAIF0AANoSACBeAADXEgAgAVYAAPcdADANBwAAmQwAIBwAANQMACAdAAD0DAAgiQYAAIANADCKBgAAXwAQiwYAAIANADCMBgIAAAABkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhrwYCAKQMACHKBgIApAwAIY8HAAD_DAAgAgAAAGEAIFYAANcSACACAAAA1RIAIFYAANYSACAJiQYAANQSADCKBgAA1RIAEIsGAADUEgAwjAYCAKQMACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGvBgIApAwAIcoGAgCkDAAhCYkGAADUEgAwigYAANUSABCLBgAA1BIAMIwGAgCkDAAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhrwYCAKQMACHKBgIApAwAIQWMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIcoGAgC9DQAhBwcAANkSACAdAADYEgAgjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACHKBgIAvQ0AIQVdAADvHQAgXgAA9R0AIJcHAADwHQAgmAcAAPQdACCdBwAAAQAgB10AAO0dACBeAADyHQAglwcAAO4dACCYBwAA8R0AIJsHAAADACCcBwAAAwAgnQcAAAsAIAcHAADcEgAgHQAA2xIAIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAHKBgIAAAABA10AAO8dACCXBwAA8B0AIJ0HAAABACADXQAA7R0AIJcHAADuHQAgnQcAAAsAIAsHAACGDwAgGgAAgw8AICEAAIYQACAtAACFDwAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAa4GAgAAAAGyBgIAAAABtQYCAAAAAQIAAABbACBdAADlEgAgAwAAAFsAIF0AAOUSACBeAADkEgAgAVYAAOwdADACAAAAWwAgVgAA5BIAIAIAAAD7DgAgVgAA4xIAIAeMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIa4GAgC9DQAhsgYCAL0NACG1BgIAvQ0AIQsHAACBDwAgGgAA_g4AICEAAIQQACAtAACADwAgjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGuBgIAvQ0AIbIGAgC9DQAhtQYCAL0NACELBwAAhg8AIBoAAIMPACAhAACGEAAgLQAAhQ8AIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGuBgIAAAABsgYCAAAAAbUGAgAAAAEDXQAA6h0AIJcHAADrHQAgnQcAAAsAIARdAADdEgAwlwcAAN4SADCZBwAA4BIAIJ0HAAD3DgAwBF0AAM0SADCXBwAAzhIAMJkHAADQEgAgnQcAANESADAEXQAAwhIAMJcHAADDEgAwmQcAAMUSACCdBwAAsw8AMARdAAC5EgAwlwcAALoSADCZBwAAvBIAIJ0HAACNDgAwBF0AALASADCXBwAAsRIAMJkHAACzEgAgnQcAAMsNADAEXQAApxIAMJcHAACoEgAwmQcAAKoSACCdBwAA3A0AMAAAAAAAAAAAAAAAAAAAAAAAAAAABV0AAOUdACBeAADoHQAglwcAAOYdACCYBwAA5x0AIJ0HAAAVACADXQAA5R0AIJcHAADmHQAgnQcAABUAIAAAAAAABV0AAOAdACBeAADjHQAglwcAAOEdACCYBwAA4h0AIJ0HAAC2AgAgA10AAOAdACCXBwAA4R0AIJ0HAAC2AgAgAAAAAAAHXQAA2h0AIF4AAN4dACCXBwAA2x0AIJgHAADdHQAgmwcAAAMAIJwHAAADACCdBwAACwAgC10AAJETADBeAACVEwAwlwcAAJITADCYBwAAkxMAMJkHAACUEwAgmgcAALsOADCbBwAAuw4AMJwHAAC7DgAwnQcAALsOADCeBwAAlhMAMJ8HAAC-DgAwDQcAANsOACAdAADeDgAgIQAAiRMAICIAAN0OACAoAADfDgAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAbIGAgAAAAHJBgIAAAABygYCAAAAAcsGEAAAAAECAAAAfAAgXQAAmRMAIAMAAAB8ACBdAACZEwAgXgAAmBMAIAFWAADcHQAwAgAAAHwAIFYAAJgTACACAAAAvw4AIFYAAJcTACAIjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGyBgIAvQ0AIckGAgC9DQAhygYCAL0NACHLBhAApw4AIQ0HAADCDgAgHQAAxQ4AICEAAIgTACAiAADEDgAgKAAAxg4AIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhsgYCAL0NACHJBgIAvQ0AIcoGAgC9DQAhywYQAKcOACENBwAA2w4AIB0AAN4OACAhAACJEwAgIgAA3Q4AICgAAN8OACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABsgYCAAAAAckGAgAAAAHKBgIAAAABywYQAAAAAQNdAADaHQAglwcAANsdACCdBwAACwAgBF0AAJETADCXBwAAkhMAMJkHAACUEwAgnQcAALsOADAAAAAAAAddAAC6HAAgXgAA2B0AIJcHAAC7HAAgmAcAANcdACCbBwAABQAgnAcAAAUAIJ0HAAAIACAHXQAAuBwAIF4AANUdACCXBwAAuRwAIJgHAADUHQAgmwcAAP0BACCcBwAA_QEAIJ0HAACPBwAgC10AAIkZADBeAACNGQAwlwcAAIoZADCYBwAAixkAMJkHAACMGQAgmgcAAKkVADCbBwAAqRUAMJwHAACpFQAwnQcAAKkVADCeBwAAjhkAMJ8HAACsFQAwC10AANoYADBeAADfGAAwlwcAANsYADCYBwAA3BgAMJkHAADdGAAgmgcAAN4YADCbBwAA3hgAMJwHAADeGAAwnQcAAN4YADCeBwAA4BgAMJ8HAADhGAAwC10AAMMYADBeAADIGAAwlwcAAMQYADCYBwAAxRgAMJkHAADGGAAgmgcAAMcYADCbBwAAxxgAMJwHAADHGAAwnQcAAMcYADCeBwAAyRgAMJ8HAADKGAAwC10AALoYADBeAAC-GAAwlwcAALsYADCYBwAAvBgAMJkHAAC9GAAgmgcAAMsPADCbBwAAyw8AMJwHAADLDwAwnQcAAMsPADCeBwAAvxgAMJ8HAADODwAwC10AAKwYADBeAACxGAAwlwcAAK0YADCYBwAArhgAMJkHAACvGAAgmgcAALAYADCbBwAAsBgAMJwHAACwGAAwnQcAALAYADCeBwAAshgAMJ8HAACzGAAwC10AAJUYADBeAACaGAAwlwcAAJYYADCYBwAAlxgAMJkHAACYGAAgmgcAAJkYADCbBwAAmRgAMJwHAACZGAAwnQcAAJkYADCeBwAAmxgAMJ8HAACcGAAwC10AAP4XADBeAACDGAAwlwcAAP8XADCYBwAAgBgAMJkHAACBGAAgmgcAAIIYADCbBwAAghgAMJwHAACCGAAwnQcAAIIYADCeBwAAhBgAMJ8HAACFGAAwC10AAPUXADBeAAD5FwAwlwcAAPYXADCYBwAA9xcAMJkHAAD4FwAgmgcAAIsPADCbBwAAiw8AMJwHAACLDwAwnQcAAIsPADCeBwAA-hcAMJ8HAACODwAwC10AANEXADBeAADWFwAwlwcAANIXADCYBwAA0xcAMJkHAADUFwAgmgcAANUXADCbBwAA1RcAMJwHAADVFwAwnQcAANUXADCeBwAA1xcAMJ8HAADYFwAwC10AALoXADBeAAC_FwAwlwcAALsXADCYBwAAvBcAMJkHAAC9FwAgmgcAAL4XADCbBwAAvhcAMJwHAAC-FwAwnQcAAL4XADCeBwAAwBcAMJ8HAADBFwAwC10AAK4XADBeAACzFwAwlwcAAK8XADCYBwAAsBcAMJkHAACxFwAgmgcAALIXADCbBwAAshcAMJwHAACyFwAwnQcAALIXADCeBwAAtBcAMJ8HAAC1FwAwC10AAKUXADBeAACpFwAwlwcAAKYXADCYBwAApxcAMJkHAACoFwAgmgcAAIcRADCbBwAAhxEAMJwHAACHEQAwnQcAAIcRADCeBwAAqhcAMJ8HAACKEQAwC10AAJwXADBeAACgFwAwlwcAAJ0XADCYBwAAnhcAMJkHAACfFwAgmgcAANESADCbBwAA0RIAMJwHAADREgAwnQcAANESADCeBwAAoRcAMJ8HAADUEgAwC10AAJMXADBeAACXFwAwlwcAAJQXADCYBwAAlRcAMJkHAACWFwAgmgcAAIMVADCbBwAAgxUAMJwHAACDFQAwnQcAAIMVADCeBwAAmBcAMJ8HAACGFQAwC10AAIoXADBeAACOFwAwlwcAAIsXADCYBwAAjBcAMJkHAACNFwAgmgcAAPcOADCbBwAA9w4AMJwHAAD3DgAwnQcAAPcOADCeBwAAjxcAMJ8HAAD6DgAwC10AAP4WADBeAACDFwAwlwcAAP8WADCYBwAAgBcAMJkHAACBFwAgmgcAAIIXADCbBwAAghcAMJwHAACCFwAwnQcAAIIXADCeBwAAhBcAMJ8HAACFFwAwC10AAPUWADBeAAD5FgAwlwcAAPYWADCYBwAA9xYAMJkHAAD4FgAgmgcAANYRADCbBwAA1hEAMJwHAADWEQAwnQcAANYRADCeBwAA-hYAMJ8HAADZEQAwC10AAOkWADBeAADuFgAwlwcAAOoWADCYBwAA6xYAMJkHAADsFgAgmgcAAO0WADCbBwAA7RYAMJwHAADtFgAwnQcAAO0WADCeBwAA7xYAMJ8HAADwFgAwC10AALwWADBeAADBFgAwlwcAAL0WADCYBwAAvhYAMJkHAAC_FgAgmgcAAMAWADCbBwAAwBYAMJwHAADAFgAwnQcAAMAWADCeBwAAwhYAMJ8HAADDFgAwC10AALMWADBeAAC3FgAwlwcAALQWADCYBwAAtRYAMJkHAAC2FgAgmgcAAOQOADCbBwAA5A4AMJwHAADkDgAwnQcAAOQOADCeBwAAuBYAMJ8HAADnDgAwC10AAKoWADBeAACuFgAwlwcAAKsWADCYBwAArBYAMJkHAACtFgAgmgcAALMPADCbBwAAsw8AMJwHAACzDwAwnQcAALMPADCeBwAArxYAMJ8HAAC2DwAwC10AAKEWADBeAAClFgAwlwcAAKIWADCYBwAAoxYAMJkHAACkFgAgmgcAAI0OADCbBwAAjQ4AMJwHAACNDgAwnQcAAI0OADCeBwAAphYAMJ8HAACQDgAwC10AAJUWADBeAACaFgAwlwcAAJYWADCYBwAAlxYAMJkHAACYFgAgmgcAAJkWADCbBwAAmRYAMJwHAACZFgAwnQcAAJkWADCeBwAAmxYAMJ8HAACcFgAwC10AAIwWADBeAACQFgAwlwcAAI0WADCYBwAAjhYAMJkHAACPFgAgmgcAAMsOADCbBwAAyw4AMJwHAADLDgAwnQcAAMsOADCeBwAAkRYAMJ8HAADODgAwC10AAPUVADBeAAD6FQAwlwcAAPYVADCYBwAA9xUAMJkHAAD4FQAgmgcAAPkVADCbBwAA-RUAMJwHAAD5FQAwnQcAAPkVADCeBwAA-xUAMJ8HAAD8FQAwC10AAOkVADBeAADuFQAwlwcAAOoVADCYBwAA6xUAMJkHAADsFQAgmgcAAO0VADCbBwAA7RUAMJwHAADtFQAwnQcAAO0VADCeBwAA7xUAMJ8HAADwFQAwC10AAOAVADBeAADkFQAwlwcAAOEVADCYBwAA4hUAMJkHAADjFQAgmgcAALsOADCbBwAAuw4AMJwHAAC7DgAwnQcAALsOADCeBwAA5RUAMJ8HAAC-DgAwC10AANAVADBeAADVFQAwlwcAANEVADCYBwAA0hUAMJkHAADTFQAgmgcAANQVADCbBwAA1BUAMJwHAADUFQAwnQcAANQVADCeBwAA1hUAMJ8HAADXFQAwC10AAI0VADBeAACSFQAwlwcAAI4VADCYBwAAjxUAMJkHAACQFQAgmgcAAJEVADCbBwAAkRUAMJwHAACRFQAwnQcAAJEVADCeBwAAkxUAMJ8HAACUFQAwC10AAPMUADBeAAD4FAAwlwcAAPQUADCYBwAA9RQAMJkHAAD2FAAgmgcAAPcUADCbBwAA9xQAMJwHAAD3FAAwnQcAAPcUADCeBwAA-RQAMJ8HAAD6FAAwC10AAOcUADBeAADsFAAwlwcAAOgUADCYBwAA6RQAMJkHAADqFAAgmgcAAOsUADCbBwAA6xQAMJwHAADrFAAwnQcAAOsUADCeBwAA7RQAMJ8HAADuFAAwC10AAN4UADBeAADiFAAwlwcAAN8UADCYBwAA4BQAMJkHAADhFAAgmgcAAMsNADCbBwAAyw0AMJwHAADLDQAwnQcAAMsNADCeBwAA4xQAMJ8HAADODQAwC10AALoUADBeAAC_FAAwlwcAALsUADCYBwAAvBQAMJkHAAC9FAAgmgcAAL4UADCbBwAAvhQAMJwHAAC-FAAwnQcAAL4UADCeBwAAwBQAMJ8HAADBFAAwC10AAK8UADBeAACzFAAwlwcAALAUADCYBwAAsRQAMJkHAACyFAAgmgcAAJIUADCbBwAAkhQAMJwHAACSFAAwnQcAAJIUADCeBwAAtBQAMJ8HAACVFAAwC10AAPUTADBeAAD6EwAwlwcAAPYTADCYBwAA9xMAMJkHAAD4EwAgmgcAAPkTADCbBwAA-RMAMJwHAAD5EwAwnQcAAPkTADCeBwAA-xMAMJ8HAAD8EwAwC10AAOUTADBeAADqEwAwlwcAAOYTADCYBwAA5xMAMJkHAADoEwAgmgcAAOkTADCbBwAA6RMAMJwHAADpEwAwnQcAAOkTADCeBwAA6xMAMJ8HAADsEwAwC10AANwTADBeAADgEwAwlwcAAN0TADCYBwAA3hMAMJkHAADfEwAgmgcAANwNADCbBwAA3A0AMJwHAADcDQAwnQcAANwNADCeBwAA4RMAMJ8HAADfDQAwC10AANMTADBeAADXEwAwlwcAANQTADCYBwAA1RMAMJkHAADWEwAgmgcAAO4NADCbBwAA7g0AMJwHAADuDQAwnQcAAO4NADCeBwAA2BMAMJ8HAADxDQAwC10AAMoTADBeAADOEwAwlwcAAMsTADCYBwAAzBMAMJkHAADNEwAgmgcAAKEOADCbBwAAoQ4AMJwHAAChDgAwnQcAAKEOADCeBwAAzxMAMJ8HAACkDgAwCBUAAKwOACAyAACrEQAgjAYCAAAAAZIGQAAAAAGTBkAAAAABqQYCAAAAAaoGAgAAAAGrBhAAAAABAgAAALcBACBdAADSEwAgAwAAALcBACBdAADSEwAgXgAA0RMAIAFWAADTHQAwAgAAALcBACBWAADREwAgAgAAAKUOACBWAADQEwAgBowGAgC9DQAhkgZAALsNACGTBkAAuw0AIakGAgC9DQAhqgYCAL0NACGrBhAApw4AIQgVAACpDgAgMgAAqREAIIwGAgC9DQAhkgZAALsNACGTBkAAuw0AIakGAgC9DQAhqgYCAL0NACGrBhAApw4AIQgVAACsDgAgMgAAqxEAIIwGAgAAAAGSBkAAAAABkwZAAAAAAakGAgAAAAGqBgIAAAABqwYQAAAAAQgVAAD5DQAgNwAAthEAIIwGAgAAAAGSBkAAAAABkwZAAAAAAaYGAAAAvQYCqgYCAAAAAbsGAgAAAAECAAAAyAEAIF0AANsTACADAAAAyAEAIF0AANsTACBeAADaEwAgAVYAANIdADACAAAAyAEAIFYAANoTACACAAAA8g0AIFYAANkTACAGjAYCAL0NACGSBkAAuw0AIZMGQAC7DQAhpgYAAPQNvQYiqgYCAL0NACG7BgIAvQ0AIQgVAAD2DQAgNwAAtBEAIIwGAgC9DQAhkgZAALsNACGTBkAAuw0AIaYGAAD0Db0GIqoGAgC9DQAhuwYCAL0NACEIFQAA-Q0AIDcAALYRACCMBgIAAAABkgZAAAAAAZMGQAAAAAGmBgAAAL0GAqoGAgAAAAG7BgIAAAABERoAAP0NACAcAAD-DQAgLQAA_A0AIDAAAP8NACAxAACBDgAgNgAA8A8AIDgAAIIOACCMBgIAAAABkgZAAAAAAZMGQAAAAAGsBkAAAAABrgYCAAAAAa8GAgAAAAGxBgIAAAABswYCAAAAAbUGAgAAAAG9BgIAAAABAgAAAKEBACBdAADkEwAgAwAAAKEBACBdAADkEwAgXgAA4xMAIAFWAADRHQAwAgAAAKEBACBWAADjEwAgAgAAAOANACBWAADiEwAgCowGAgC9DQAhkgZAALsNACGTBkAAuw0AIawGQAC7DQAhrgYCAL0NACGvBgIAvQ0AIbEGAgC-DQAhswYCAL4NACG1BgIAvQ0AIb0GAgC-DQAhERoAAOQNACAcAADlDQAgLQAA4w0AIDAAAOYNACAxAADoDQAgNgAA7g8AIDgAAOkNACCMBgIAvQ0AIZIGQAC7DQAhkwZAALsNACGsBkAAuw0AIa4GAgC9DQAhrwYCAL0NACGxBgIAvg0AIbMGAgC-DQAhtQYCAL0NACG9BgIAvg0AIREaAAD9DQAgHAAA_g0AIC0AAPwNACAwAAD_DQAgMQAAgQ4AIDYAAPAPACA4AACCDgAgjAYCAAAAAZIGQAAAAAGTBkAAAAABrAZAAAAAAa4GAgAAAAGvBgIAAAABsQYCAAAAAbMGAgAAAAG1BgIAAAABvQYCAAAAAQsKAADzEwAgCwAA9BMAIIwGAgAAAAGSBkAAAAABkwZAAAAAAfsGAgAAAAH8BgIAAAAB_QYgAAAAAf4GIAAAAAH_BkAAAAABgAdAAAAAAQIAAAAnACBdAADyEwAgAwAAACcAIF0AAPITACBeAADvEwAgAVYAANAdADARBwAAmQwAIAoAAJANACALAACRDQAgiQYAAI8NADCKBgAAJQAQiwYAAI8NADCMBgIAAAABkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAh-wYCAKQMACH8BgIApAwAIf0GIAC1DAAh_gYgALUMACH_BkAA9gsAIYAHQAD2CwAhlAcAAI4NACACAAAAJwAgVgAA7xMAIAIAAADtEwAgVgAA7hMAIA2JBgAA7BMAMIoGAADtEwAQiwYAAOwTADCMBgIApAwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIfsGAgCkDAAh_AYCAKQMACH9BiAAtQwAIf4GIAC1DAAh_wZAAPYLACGAB0AA9gsAIQ2JBgAA7BMAMIoGAADtEwAQiwYAAOwTADCMBgIApAwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIfsGAgCkDAAh_AYCAKQMACH9BiAAtQwAIf4GIAC1DAAh_wZAAPYLACGAB0AA9gsAIQmMBgIAvQ0AIZIGQAC7DQAhkwZAALsNACH7BgIAvQ0AIfwGAgC9DQAh_QYgALwNACH-BiAAvA0AIf8GQAC7DQAhgAdAALsNACELCgAA8BMAIAsAAPETACCMBgIAvQ0AIZIGQAC7DQAhkwZAALsNACH7BgIAvQ0AIfwGAgC9DQAh_QYgALwNACH-BiAAvA0AIf8GQAC7DQAhgAdAALsNACEFXQAAyB0AIF4AAM4dACCXBwAAyR0AIJgHAADNHQAgnQcAABkAIAVdAADGHQAgXgAAyx0AIJcHAADHHQAgmAcAAModACCdBwAAIAAgCwoAAPMTACALAAD0EwAgjAYCAAAAAZIGQAAAAAGTBkAAAAAB-wYCAAAAAfwGAgAAAAH9BiAAAAAB_gYgAAAAAf8GQAAAAAGAB0AAAAABA10AAMgdACCXBwAAyR0AIJ0HAAAZACADXQAAxh0AIJcHAADHHQAgnQcAACAAIAkIAACsFAAgCQAArRQAIAwAAK4UACCMBgIAAAABjQYBAAAAAZIGQAAAAAGTBkAAAAABoQYgAAAAAd8GAgAAAAECAAAAIAAgXQAAqxQAIAMAAAAgACBdAACrFAAgXgAA_xMAIAFWAADFHQAwDgcAAJkMACAIAACTDQAgCQAAgAwAIAwAAJQNACCJBgAAkg0AMIoGAAAeABCLBgAAkg0AMIwGAgAAAAGNBgEA9AsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaEGIACYDAAh3wYCAJcMACECAAAAIAAgVgAA_xMAIAIAAAD9EwAgVgAA_hMAIAqJBgAA_BMAMIoGAAD9EwAQiwYAAPwTADCMBgIApAwAIY0GAQD0CwAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhoQYgAJgMACHfBgIAlwwAIQqJBgAA_BMAMIoGAAD9EwAQiwYAAPwTADCMBgIApAwAIY0GAQD0CwAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhoQYgAJgMACHfBgIAlwwAIQaMBgIAvQ0AIY0GAQC6DQAhkgZAALsNACGTBkAAuw0AIaEGIACrEAAh3wYCAL4NACEJCAAAgBQAIAkAAIEUACAMAACCFAAgjAYCAL0NACGNBgEAug0AIZIGQAC7DQAhkwZAALsNACGhBiAAqxAAId8GAgC-DQAhB10AAKkdACBeAADDHQAglwcAAKodACCYBwAAwh0AIJsHAAAbACCcBwAAGwAgnQcAANkCACALXQAAjhQAMF4AAJMUADCXBwAAjxQAMJgHAACQFAAwmQcAAJEUACCaBwAAkhQAMJsHAACSFAAwnAcAAJIUADCdBwAAkhQAMJ4HAACUFAAwnwcAAJUUADALXQAAgxQAMF4AAIcUADCXBwAAhBQAMJgHAACFFAAwmQcAAIYUACCaBwAA6RMAMJsHAADpEwAwnAcAAOkTADCdBwAA6RMAMJ4HAACIFAAwnwcAAOwTADALBwAAjRQAIAoAAPMTACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAAB-wYCAAAAAf0GIAAAAAH-BiAAAAAB_wZAAAAAAYAHQAAAAAECAAAAJwAgXQAAjBQAIAMAAAAnACBdAACMFAAgXgAAihQAIAFWAADBHQAwAgAAACcAIFYAAIoUACACAAAA7RMAIFYAAIkUACAJjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACH7BgIAvQ0AIf0GIAC8DQAh_gYgALwNACH_BkAAuw0AIYAHQAC7DQAhCwcAAIsUACAKAADwEwAgjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACH7BgIAvQ0AIf0GIAC8DQAh_gYgALwNACH_BkAAuw0AIYAHQAC7DQAhB10AALwdACBeAAC_HQAglwcAAL0dACCYBwAAvh0AIJsHAAADACCcBwAAAwAgnQcAAAsAIAsHAACNFAAgCgAA8xMAIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAH7BgIAAAAB_QYgAAAAAf4GIAAAAAH_BkAAAAABgAdAAAAAAQNdAAC8HQAglwcAAL0dACCdBwAACwAgCgYAAKcUACAHAACpFAAgCAAAqBQAIAwAAKoUACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABpwYCAAAAAd8GAgAAAAECAAAAGQAgXQAAphQAIAMAAAAZACBdAACmFAAgXgAAmBQAIAFWAAC7HQAwDwYAAJYNACAHAACZDAAgCAAAkw0AIAsAAJcNACAMAACUDQAgiQYAAJUNADCKBgAAFwAQiwYAAJUNADCMBgIAAAABkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhpwYCAKQMACHfBgIAlwwAIfwGAgCXDAAhAgAAABkAIFYAAJgUACACAAAAlhQAIFYAAJcUACAKiQYAAJUUADCKBgAAlhQAEIsGAACVFAAwjAYCAKQMACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGnBgIApAwAId8GAgCXDAAh_AYCAJcMACEKiQYAAJUUADCKBgAAlhQAEIsGAACVFAAwjAYCAKQMACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGnBgIApAwAId8GAgCXDAAh_AYCAJcMACEGjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGnBgIAvQ0AId8GAgC-DQAhCgYAAJkUACAHAACbFAAgCAAAmhQAIAwAAJwUACCMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIacGAgC9DQAh3wYCAL4NACEFXQAArx0AIF4AALkdACCXBwAAsB0AIJgHAAC4HQAgnQcAAMUGACAHXQAArR0AIF4AALYdACCXBwAArh0AIJgHAAC1HQAgmwcAABsAIJwHAAAbACCdBwAA2QIAIAddAACrHQAgXgAAsx0AIJcHAACsHQAgmAcAALIdACCbBwAAAwAgnAcAAAMAIJ0HAAALACALXQAAnRQAMF4AAKEUADCXBwAAnhQAMJgHAACfFAAwmQcAAKAUACCaBwAA6RMAMJsHAADpEwAwnAcAAOkTADCdBwAA6RMAMJ4HAACiFAAwnwcAAOwTADALBwAAjRQAIAsAAPQTACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAAB_AYCAAAAAf0GIAAAAAH-BiAAAAAB_wZAAAAAAYAHQAAAAAECAAAAJwAgXQAApRQAIAMAAAAnACBdAAClFAAgXgAApBQAIAFWAACxHQAwAgAAACcAIFYAAKQUACACAAAA7RMAIFYAAKMUACAJjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACH8BgIAvQ0AIf0GIAC8DQAh_gYgALwNACH_BkAAuw0AIYAHQAC7DQAhCwcAAIsUACALAADxEwAgjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACH8BgIAvQ0AIf0GIAC8DQAh_gYgALwNACH_BkAAuw0AIYAHQAC7DQAhCwcAAI0UACALAAD0EwAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAfwGAgAAAAH9BiAAAAAB_gYgAAAAAf8GQAAAAAGAB0AAAAABCgYAAKcUACAHAACpFAAgCAAAqBQAIAwAAKoUACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABpwYCAAAAAd8GAgAAAAEDXQAArx0AIJcHAACwHQAgnQcAAMUGACADXQAArR0AIJcHAACuHQAgnQcAANkCACADXQAAqx0AIJcHAACsHQAgnQcAAAsAIARdAACdFAAwlwcAAJ4UADCZBwAAoBQAIJ0HAADpEwAwCQgAAKwUACAJAACtFAAgDAAArhQAIIwGAgAAAAGNBgEAAAABkgZAAAAAAZMGQAAAAAGhBiAAAAAB3wYCAAAAAQNdAACpHQAglwcAAKodACCdBwAA2QIAIARdAACOFAAwlwcAAI8UADCZBwAAkRQAIJ0HAACSFAAwBF0AAIMUADCXBwAAhBQAMJkHAACGFAAgnQcAAOkTADAKBgAApxQAIAgAAKgUACALAAC5FAAgDAAAqhQAIIwGAgAAAAGSBkAAAAABkwZAAAAAAacGAgAAAAHfBgIAAAAB_AYCAAAAAQIAAAAZACBdAAC4FAAgAwAAABkAIF0AALgUACBeAAC2FAAgAVYAAKgdADACAAAAGQAgVgAAthQAIAIAAACWFAAgVgAAtRQAIAaMBgIAvQ0AIZIGQAC7DQAhkwZAALsNACGnBgIAvQ0AId8GAgC-DQAh_AYCAL4NACEKBgAAmRQAIAgAAJoUACALAAC3FAAgDAAAnBQAIIwGAgC9DQAhkgZAALsNACGTBkAAuw0AIacGAgC9DQAh3wYCAL4NACH8BgIAvg0AIQddAACjHQAgXgAAph0AIJcHAACkHQAgmAcAAKUdACCbBwAAHgAgnAcAAB4AIJ0HAAAgACAKBgAApxQAIAgAAKgUACALAAC5FAAgDAAAqhQAIIwGAgAAAAGSBkAAAAABkwZAAAAAAacGAgAAAAHfBgIAAAAB_AYCAAAAAQNdAACjHQAglwcAAKQdACCdBwAAIAAgBwkAAN0UACAOAADcFAAgjAYCAAAAAY0GAQAAAAGSBkAAAAABkwZAAAAAAaEGIAAAAAECAAAA2QIAIF0AANsUACADAAAA2QIAIF0AANsUACBeAADEFAAgAVYAAKIdADAMBwAAmQwAIAkAAIAMACAOAACaDAAgiQYAAJYMADCKBgAAGwAQiwYAAJYMADCMBgIAAAABjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGhBiAAmAwAIQIAAADZAgAgVgAAxBQAIAIAAADCFAAgVgAAwxQAIAmJBgAAwRQAMIoGAADCFAAQiwYAAMEUADCMBgIApAwAIY0GAQD0CwAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhoQYgAJgMACEJiQYAAMEUADCKBgAAwhQAEIsGAADBFAAwjAYCAKQMACGNBgEA9AsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaEGIACYDAAhBYwGAgC9DQAhjQYBALoNACGSBkAAuw0AIZMGQAC7DQAhoQYgAKsQACEHCQAAxhQAIA4AAMUUACCMBgIAvQ0AIY0GAQC6DQAhkgZAALsNACGTBkAAuw0AIaEGIACrEAAhC10AANAUADBeAADUFAAwlwcAANEUADCYBwAA0hQAMJkHAADTFAAgmgcAAPkTADCbBwAA-RMAMJwHAAD5EwAwnQcAAPkTADCeBwAA1RQAMJ8HAAD8EwAwC10AAMcUADBeAADLFAAwlwcAAMgUADCYBwAAyRQAMJkHAADKFAAgmgcAAJIUADCbBwAAkhQAMJwHAACSFAAwnQcAAJIUADCeBwAAzBQAMJ8HAACVFAAwCgYAAKcUACAHAACpFAAgCwAAuRQAIAwAAKoUACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABpwYCAAAAAfwGAgAAAAECAAAAGQAgXQAAzxQAIAMAAAAZACBdAADPFAAgXgAAzhQAIAFWAAChHQAwAgAAABkAIFYAAM4UACACAAAAlhQAIFYAAM0UACAGjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGnBgIAvQ0AIfwGAgC-DQAhCgYAAJkUACAHAACbFAAgCwAAtxQAIAwAAJwUACCMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIacGAgC9DQAh_AYCAL4NACEKBgAApxQAIAcAAKkUACALAAC5FAAgDAAAqhQAIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGnBgIAAAAB_AYCAAAAAQkHAADaFAAgCQAArRQAIAwAAK4UACCMBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaEGIAAAAAECAAAAIAAgXQAA2RQAIAMAAAAgACBdAADZFAAgXgAA1xQAIAFWAACgHQAwAgAAACAAIFYAANcUACACAAAA_RMAIFYAANYUACAGjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaEGIACrEAAhCQcAANgUACAJAACBFAAgDAAAghQAIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGhBiAAqxAAIQddAACbHQAgXgAAnh0AIJcHAACcHQAgmAcAAJ0dACCbBwAAAwAgnAcAAAMAIJ0HAAALACAJBwAA2hQAIAkAAK0UACAMAACuFAAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGhBiAAAAABA10AAJsdACCXBwAAnB0AIJ0HAAALACAHCQAA3RQAIA4AANwUACCMBgIAAAABjQYBAAAAAZIGQAAAAAGTBkAAAAABoQYgAAAAAQRdAADQFAAwlwcAANEUADCZBwAA0xQAIJ0HAAD5EwAwBF0AAMcUADCXBwAAyBQAMJkHAADKFAAgnQcAAJIUADAPGgAAhg4AIBwAAIUOACAhAAD7DwAgLQAAhA4AIDUAAIgOACCMBgIAAAABkgZAAAAAAZMGQAAAAAGuBgIAAAABrwYCAAAAAbIGAgAAAAG1BgIAAAAB1QYAAADVBgLWBgEAAAAB1wYBAAAAAQIAAACcAQAgXQAA5hQAIAMAAACcAQAgXQAA5hQAIF4AAOUUACABVgAAmh0AMAIAAACcAQAgVgAA5RQAIAIAAADPDQAgVgAA5BQAIAqMBgIAvQ0AIZIGQAC7DQAhkwZAALsNACGuBgIAvQ0AIa8GAgC9DQAhsgYCAL0NACG1BgIAvQ0AIdUGAADRDdUGItYGAQC6DQAh1wYBALoNACEPGgAA1Q0AIBwAANQNACAhAAD5DwAgLQAA0w0AIDUAANcNACCMBgIAvQ0AIZIGQAC7DQAhkwZAALsNACGuBgIAvQ0AIa8GAgC9DQAhsgYCAL0NACG1BgIAvQ0AIdUGAADRDdUGItYGAQC6DQAh1wYBALoNACEPGgAAhg4AIBwAAIUOACAhAAD7DwAgLQAAhA4AIDUAAIgOACCMBgIAAAABkgZAAAAAAZMGQAAAAAGuBgIAAAABrwYCAAAAAbIGAgAAAAG1BgIAAAAB1QYAAADVBgLWBgEAAAAB1wYBAAAAAQ0bAADnEgAgHgAA6BIAIDQAAOoSACA1AADsEgAgOQAA6xIAIDoAAOkSACCMBgIAAAABjQYBAAAAAZIGQAAAAAGTBkAAAAABoQYgAAAAAagGAQAAAAG5BgEAAAABAgAAANUCACBdAADyFAAgAwAAANUCACBdAADyFAAgXgAA8RQAIAFWAACZHQAwFAcAAJkMACAbAACeDAAgHgAAnwwAIDQAAKEMACA1AACjDAAgOQAAogwAIDoAAKAMACCJBgAAnQwAMIoGAADTAgAQiwYAAJ0MADCMBgIAAAABjQYBAPQLACGRBgIAlwwAIZIGQAD1CwAhkwZAAPULACGhBiAAmAwAIagGAQD0CwAhuQYBAP4LACGBBwAAmwwAIIIHAACcDAAgAgAAANUCACBWAADxFAAgAgAAAO8UACBWAADwFAAgC4kGAADuFAAwigYAAO8UABCLBgAA7hQAMIwGAgCkDAAhjQYBAPQLACGRBgIAlwwAIZIGQAD1CwAhkwZAAPULACGhBiAAmAwAIagGAQD0CwAhuQYBAP4LACELiQYAAO4UADCKBgAA7xQAEIsGAADuFAAwjAYCAKQMACGNBgEA9AsAIZEGAgCXDAAhkgZAAPULACGTBkAA9QsAIaEGIACYDAAhqAYBAPQLACG5BgEA_gsAIQeMBgIAvQ0AIY0GAQC6DQAhkgZAAOoOACGTBkAA6g4AIaEGIACrEAAhqAYBALoNACG5BgEAuQ8AIQ0bAAChEgAgHgAAohIAIDQAAKQSACA1AACmEgAgOQAApRIAIDoAAKMSACCMBgIAvQ0AIY0GAQC6DQAhkgZAAOoOACGTBkAA6g4AIaEGIACrEAAhqAYBALoNACG5BgEAuQ8AIQ0bAADnEgAgHgAA6BIAIDQAAOoSACA1AADsEgAgOQAA6xIAIDoAAOkSACCMBgIAAAABjQYBAAAAAZIGQAAAAAGTBkAAAAABoQYgAAAAAagGAQAAAAG5BgEAAAABBhgAAIwVACCMBgIAAAABjQYBAAAAAZIGQAAAAAGTBkAAAAABoQYgAAAAAQIAAADRAgAgXQAAixUAIAMAAADRAgAgXQAAixUAIF4AAP0UACABVgAAmB0AMAsHAACZDAAgGAAApgwAIIkGAAClDAAwigYAAM8CABCLBgAApQwAMIwGAgAAAAGNBgEAAAABkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhoQYgAJgMACECAAAA0QIAIFYAAP0UACACAAAA-xQAIFYAAPwUACAJiQYAAPoUADCKBgAA-xQAEIsGAAD6FAAwjAYCAKQMACGNBgEA9AsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaEGIACYDAAhCYkGAAD6FAAwigYAAPsUABCLBgAA-hQAMIwGAgCkDAAhjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGhBiAAmAwAIQWMBgIAvQ0AIY0GAQC6DQAhkgZAALsNACGTBkAAuw0AIaEGIACrEAAhBhgAAP4UACCMBgIAvQ0AIY0GAQC6DQAhkgZAALsNACGTBkAAuw0AIaEGIACrEAAhC10AAP8UADBeAACEFQAwlwcAAIAVADCYBwAAgRUAMJkHAACCFQAgmgcAAIMVADCbBwAAgxUAMJwHAACDFQAwnQcAAIMVADCeBwAAhRUAMJ8HAACGFQAwDAcAAPgQACAQAACaEgAgGwAA-RAAIDUAAPsQACA5AAD6EAAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAZ8GAgAAAAG2BgEAAAABuAYBAAAAAQIAAABVACBdAACKFQAgAwAAAFUAIF0AAIoVACBeAACJFQAgAVYAAJcdADARBwAAmQwAIBAAAMIMACAZAACEDQAgGwAAngwAIDUAAKMMACA5AACiDAAgiQYAAIMNADCKBgAAUQAQiwYAAIMNADCMBgIAAAABkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhnwYCAAAAAbYGAQD0CwAhtwYCAKQMACG4BgEA_gsAIQIAAABVACBWAACJFQAgAgAAAIcVACBWAACIFQAgC4kGAACGFQAwigYAAIcVABCLBgAAhhUAMIwGAgCkDAAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhnwYCAKQMACG2BgEA9AsAIbcGAgCkDAAhuAYBAP4LACELiQYAAIYVADCKBgAAhxUAEIsGAACGFQAwjAYCAKQMACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGfBgIApAwAIbYGAQD0CwAhtwYCAKQMACG4BgEA_gsAIQeMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIZ8GAgC9DQAhtgYBALoNACG4BgEAuQ8AIQwHAADYEAAgEAAAmRIAIBsAANkQACA1AADbEAAgOQAA2hAAIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhnwYCAL0NACG2BgEAug0AIbgGAQC5DwAhDAcAAPgQACAQAACaEgAgGwAA-RAAIDUAAPsQACA5AAD6EAAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAZ8GAgAAAAG2BgEAAAABuAYBAAAAAQYYAACMFQAgjAYCAAAAAY0GAQAAAAGSBkAAAAABkwZAAAAAAaEGIAAAAAEEXQAA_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_FQAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAa8GAgAAAAECAAAAYQAgXQAAvhUAIAMAAABhACBdAAC-FQAgXgAAvBUAIAFWAACJHQAwAgAAAGEAIFYAALwVACACAAAA1RIAIFYAALsVACAFjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGvBgIAvQ0AIQcHAADZEgAgHAAAvRUAIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhrwYCAL0NACEFXQAAhB0AIF4AAIcdACCXBwAAhR0AIJgHAACGHQAgnQcAANUCACAHBwAA3BIAIBwAAL8VACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABrwYCAAAAAQNdAACEHQAglwcAAIUdACCdBwAA1QIAIBcHAACYEAAgGwAAmhAAICAAAJMQACAhAADKFQAgIgAAlBAAICoAAJYQACArAACXEAAgLAAAmRAAIDQAAJ0QACA1AACcEAAgOQAAmxAAIIwGAgAAAAGNBgEAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABsgYCAAAAAckGAgAAAAH2BgIAAAAB9wYCAAAAAfgGAgAAAAH5BgIAAAAB-gYCAAAAAQIAAABsACBdAADJFQAgAwAAAGwAIF0AAMkVACBeAADHFQAgAVYAAIMdADACAAAAbAAgVgAAxxUAIAIAAADPDwAgVgAAxhUAIAyMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhsgYCAL0NACHJBgIAvg0AIfYGAgC9DQAh9wYCAL0NACH4BgIAvQ0AIfkGAgC9DQAh-gYCAL0NACEXBwAA1w8AIBsAANkPACAgAADSDwAgIQAAyBUAICIAANMPACAqAADVDwAgKwAA1g8AICwAANgPACA0AADcDwAgNQAA2w8AIDkAANoPACCMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhsgYCAL0NACHJBgIAvg0AIfYGAgC9DQAh9wYCAL0NACH4BgIAvQ0AIfkGAgC9DQAh-gYCAL0NACEFXQAA_hwAIF4AAIEdACCXBwAA_xwAIJgHAACAHQAgnQcAALYCACAXBwAAmBAAIBsAAJoQACAgAACTEAAgIQAAyhUAICIAAJQQACAqAACWEAAgKwAAlxAAICwAAJkQACA0AACdEAAgNQAAnBAAIDkAAJsQACCMBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAbIGAgAAAAHJBgIAAAAB9gYCAAAAAfcGAgAAAAH4BgIAAAAB-QYCAAAAAfoGAgAAAAEDXQAA_hwAIJcHAAD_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_FQAgAVYAAPAcADAKBwAAmQwAICgAAK4MACCJBgAArQwAMIoGAADCAgAQiwYAAK0MADCMBgIAAAABjQYBAAAAAZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIQIAAADEAgAgVgAA_xUAIAIAAAD9FQAgVgAA_hUAIAiJBgAA_BUAMIoGAAD9FQAQiwYAAPwVADCMBgIApAwAIY0GAQD0CwAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhCIkGAAD8FQAwigYAAP0VABCLBgAA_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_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-DQAgLQAA_A0AIDEAAIEOACA2AADwDwAgOAAAgg4AIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGsBkAAAAABrgYCAAAAAa8GAgAAAAGzBgIAAAABtQYCAAAAAb0GAgAAAAECAAAAoQEAIF0AANsWACADAAAAoQEAIF0AANsWACBeAADaFgAgAVYAAOccADACAAAAoQEAIFYAANoWACACAAAA4A0AIFYAANkWACAKjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGsBkAAuw0AIa4GAgC9DQAhrwYCAL0NACGzBgIAvg0AIbUGAgC9DQAhvQYCAL4NACERBwAA5w0AIBoAAOQNACAcAADlDQAgLQAA4w0AIDEAAOgNACA2AADuDwAgOAAA6Q0AIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhrAZAALsNACGuBgIAvQ0AIa8GAgC9DQAhswYCAL4NACG1BgIAvQ0AIb0GAgC-DQAhEQcAAIAOACAaAAD9DQAgHAAA_g0AIC0AAPwNACAxAACBDgAgNgAA8A8AIDgAAIIOACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABrAZAAAAAAa4GAgAAAAGvBgIAAAABswYCAAAAAbUGAgAAAAG9BgIAAAABDAcAAPAOACAhAACBEgAgLwAA8Q4AIIwGAgAAAAGNBgEAAAABjgZAAAAAAY8GQAAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGwBgIAAAABsgYCAAAAAQIAAACoAQAgXQAA5BYAIAMAAACoAQAgXQAA5BYAIF4AAOMWACABVgAA5hwAMAIAAACoAQAgVgAA4xYAIAIAAADoDgAgVgAA4hYAIAmMBgIAvQ0AIY0GAQC6DQAhjgZAAOoOACGPBkAAuw0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIbAGAgC-DQAhsgYCAL0NACEMBwAA7A4AICEAAP8RACAvAADtDgAgjAYCAL0NACGNBgEAug0AIY4GQADqDgAhjwZAALsNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGwBgIAvg0AIbIGAgC9DQAhDAcAAPAOACAhAACBEgAgLwAA8Q4AIIwGAgAAAAGNBgEAAAABjgZAAAAAAY8GQAAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGwBgIAAAABsgYCAAAAAQkuAADmFgAgNAAA6BYAIDUAAOcWACCMBgIAAAABjQYBAAAAAZAGIAAAAAGSBkAAAAABkwZAAAAAAaEGIAAAAAEEXQAA3BYAMJcHAADdFgAwmQcAAN8WACCdBwAA5A4AMARdAADTFgAwlwcAANQWADCZBwAA1hYAIJ0HAADcDQAwBF0AAMoWADCXBwAAyxYAMJkHAADNFgAgnQcAAI0OADAOGwAAoRAAIB8AAJ8QACAkAACjEAAgLAAAoBAAIC4AAKIQACA0AACkEAAgOQAApRAAIIwGAgAAAAGNBgEAAAABjgZAAAAAAY8GQAAAAAGQBiAAAAABkgZAAAAAAZMGQAAAAAECAAAAtgIAIF0AAPQWACADAAAAtgIAIF0AAPQWACBeAADzFgAgAVYAAOUcADAUBwAAmQwAIBsAAJ4MACAfAACoDAAgJAAAqgwAICwAALgMACAuAACyDAAgNAAAoQwAIDkAAKIMACCJBgAAtwwAMIoGAAC0AgAQiwYAALcMADCMBgIAAAABjQYBAPQLACGOBkAA9gsAIY8GQAD2CwAhkAYgALUMACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGBBwAAtgwAIAIAAAC2AgAgVgAA8xYAIAIAAADxFgAgVgAA8hYAIAuJBgAA8BYAMIoGAADxFgAQiwYAAPAWADCMBgIApAwAIY0GAQD0CwAhjgZAAPYLACGPBkAA9gsAIZAGIAC1DAAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhC4kGAADwFgAwigYAAPEWABCLBgAA8BYAMIwGAgCkDAAhjQYBAPQLACGOBkAA9gsAIY8GQAD2CwAhkAYgALUMACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACEHjAYCAL0NACGNBgEAug0AIY4GQAC7DQAhjwZAALsNACGQBiAAvA0AIZIGQAC7DQAhkwZAALsNACEOGwAAwg0AIB8AAMANACAkAADEDQAgLAAAwQ0AIC4AAMMNACA0AADFDQAgOQAAxg0AIIwGAgC9DQAhjQYBALoNACGOBkAAuw0AIY8GQAC7DQAhkAYgALwNACGSBkAAuw0AIZMGQAC7DQAhDhsAAKEQACAfAACfEAAgJAAAoxAAICwAAKAQACAuAACiEAAgNAAApBAAIDkAAKUQACCMBgIAAAABjQYBAAAAAY4GQAAAAAGPBkAAAAABkAYgAAAAAZIGQAAAAAGTBkAAAAABCBAAAK8QACASAACwEAAgjAYCAAAAAZIGQAAAAAGTBkAAAAABnwYCAAAAAaAGAgAAAAGhBiAAAAABAgAAADgAIF0AAP0WACADAAAAOAAgXQAA_RYAIF4AAPwWACABVgAA5BwAMAIAAAA4ACBWAAD8FgAgAgAAANoRACBWAAD7FgAgBowGAgC9DQAhkgZAALsNACGTBkAAuw0AIZ8GAgC9DQAhoAYCAL0NACGhBiAAqxAAIQgQAACsEAAgEgAArRAAIIwGAgC9DQAhkgZAALsNACGTBkAAuw0AIZ8GAgC9DQAhoAYCAL0NACGhBiAAqxAAIQgQAACvEAAgEgAAsBAAIIwGAgAAAAGSBkAAAAABkwZAAAAAAZ8GAgAAAAGgBgIAAAABoQYgAAAAARAGAADeEQAgEQAA4BEAIBUAAOERACAWAADiEQAgGgAA4xEAIDQAAOURACA7AADkEQAgjAYCAAAAAY0GAQAAAAGSBkAAAAABkwZAAAAAAaIGAQAAAAGjBgEAAAABpAYBAAAAAaYGAAAApgYCpwYCAAAAAQIAAAAVACBdAACJFwAgAwAAABUAIF0AAIkXACBeAACIFwAgAVYAAOMcADAVBgAAmg0AIA8AAJkMACARAAC8DAAgFQAAmw0AIBYAAJwNACAaAACdDQAgNAAAoQwAIDsAAKMMACCJBgAAmA0AMIoGAAATABCLBgAAmA0AMIwGAgAAAAGNBgEA9AsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaIGAQAAAAGjBgEA_gsAIaQGAQD0CwAhpgYAAJkNpgYipwYCAJcMACECAAAAFQAgVgAAiBcAIAIAAACGFwAgVgAAhxcAIA2JBgAAhRcAMIoGAACGFwAQiwYAAIUXADCMBgIApAwAIY0GAQD0CwAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhogYBAPQLACGjBgEA_gsAIaQGAQD0CwAhpgYAAJkNpgYipwYCAJcMACENiQYAAIUXADCKBgAAhhcAEIsGAACFFwAwjAYCAKQMACGNBgEA9AsAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIaIGAQD0CwAhowYBAP4LACGkBgEA9AsAIaYGAACZDaYGIqcGAgCXDAAhCYwGAgC9DQAhjQYBALoNACGSBkAAuw0AIZMGQAC7DQAhogYBALoNACGjBgEAuQ8AIaQGAQC6DQAhpgYAALcQpgYipwYCAL4NACEQBgAAuBAAIBEAALoQACAVAAC7EAAgFgAAvBAAIBoAAL0QACA0AAC_EAAgOwAAvhAAIIwGAgC9DQAhjQYBALoNACGSBkAAuw0AIZMGQAC7DQAhogYBALoNACGjBgEAuQ8AIaQGAQC6DQAhpgYAALcQpgYipwYCAL4NACEQBgAA3hEAIBEAAOARACAVAADhEQAgFgAA4hEAIBoAAOMRACA0AADlEQAgOwAA5BEAIIwGAgAAAAGNBgEAAAABkgZAAAAAAZMGQAAAAAGiBgEAAAABowYBAAAAAaQGAQAAAAGmBgAAAKYGAqcGAgAAAAELGgAAgw8AIBwAAIQPACAhAACGEAAgLQAAhQ8AIIwGAgAAAAGSBkAAAAABkwZAAAAAAa4GAgAAAAGvBgIAAAABsgYCAAAAAbUGAgAAAAECAAAAWwAgXQAAkhcAIAMAAABbACBdAACSFwAgXgAAkRcAIAFWAADiHAAwAgAAAFsAIFYAAJEXACACAAAA-w4AIFYAAJAXACAHjAYCAL0NACGSBkAAuw0AIZMGQAC7DQAhrgYCAL0NACGvBgIAvQ0AIbIGAgC9DQAhtQYCAL0NACELGgAA_g4AIBwAAP8OACAhAACEEAAgLQAAgA8AIIwGAgC9DQAhkgZAALsNACGTBkAAuw0AIa4GAgC9DQAhrwYCAL0NACGyBgIAvQ0AIbUGAgC9DQAhCxoAAIMPACAcAACEDwAgIQAAhhAAIC0AAIUPACCMBgIAAAABkgZAAAAAAZMGQAAAAAGuBgIAAAABrwYCAAAAAbIGAgAAAAG1BgIAAAABDBAAAJoSACAZAAD3EAAgGwAA-RAAIDUAAPsQACA5AAD6EAAgjAYCAAAAAZIGQAAAAAGTBkAAAAABnwYCAAAAAbYGAQAAAAG3BgIAAAABuAYBAAAAAQIAAABVACBdAACbFwAgAwAAAFUAIF0AAJsXACBeAACaFwAgAVYAAOEcADACAAAAVQAgVgAAmhcAIAIAAACHFQAgVgAAmRcAIAeMBgIAvQ0AIZIGQAC7DQAhkwZAALsNACGfBgIAvQ0AIbYGAQC6DQAhtwYCAL0NACG4BgEAuQ8AIQwQAACZEgAgGQAA1xAAIBsAANkQACA1AADbEAAgOQAA2hAAIIwGAgC9DQAhkgZAALsNACGTBkAAuw0AIZ8GAgC9DQAhtgYBALoNACG3BgIAvQ0AIbgGAQC5DwAhDBAAAJoSACAZAAD3EAAgGwAA-RAAIDUAAPsQACA5AAD6EAAgjAYCAAAAAZIGQAAAAAGTBkAAAAABnwYCAAAAAbYGAQAAAAG3BgIAAAABuAYBAAAAAQccAAC_FQAgHQAA2xIAIIwGAgAAAAGSBkAAAAABkwZAAAAAAa8GAgAAAAHKBgIAAAABAgAAAGEAIF0AAKQXACADAAAAYQAgXQAApBcAIF4AAKMXACABVgAA4BwAMAIAAABhACBWAACjFwAgAgAAANUSACBWAACiFwAgBYwGAgC9DQAhkgZAALsNACGTBkAAuw0AIa8GAgC9DQAhygYCAL0NACEHHAAAvRUAIB0AANgSACCMBgIAvQ0AIZIGQAC7DQAhkwZAALsNACGvBgIAvQ0AIcoGAgC9DQAhBxwAAL8VACAdAADbEgAgjAYCAAAAAZIGQAAAAAGTBkAAAAABrwYCAAAAAcoGAgAAAAEHFQAAkREAIBYAAMoRACCMBgIAAAABkgZAAAAAAZMGQAAAAAGqBgIAAAABugYCAAAAAQIAAABNACBdAACtFwAgAwAAAE0AIF0AAK0XACBeAACsFwAgAVYAAN8cADACAAAATQAgVgAArBcAIAIAAACLEQAgVgAAqxcAIAWMBgIAvQ0AIZIGQAC7DQAhkwZAALsNACGqBgIAvQ0AIboGAgC9DQAhBxUAAI4RACAWAADIEQAgjAYCAL0NACGSBkAAuw0AIZMGQAC7DQAhqgYCAL0NACG6BgIAvQ0AIQcVAACREQAgFgAAyhEAIIwGAgAAAAGSBkAAAAABkwZAAAAAAaoGAgAAAAG6BgIAAAABFRAAAIITACAXAADNEQAgLAAAzhEAIDwAAMsRACA9AADMEQAgPgAA0BEAID8AANERACCMBgIAAAABkgZAAAAAAZMGQAAAAAGfBgIAAAABvgYBAAAAAb8GAQAAAAHABgEAAAABwQYBAAAAAcIGAQAAAAHDBgEAAAABxAYBAAAAAcUGAQAAAAHGBgIAAAABxwYCAAAAAQIAAAAPACBdAAC5FwAgAwAAAA8AIF0AALkXACBeAAC4FwAgAVYAAN4cADAaBwAAmQwAIBAAAMIMACAXAADDDAAgLAAAuAwAIDwAAJ8NACA9AACgDQAgPgAA4wwAID8AANkMACCJBgAAng0AMIoGAAANABCLBgAAng0AMIwGAgAAAAGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGfBgIAAAABvgYBAAAAAb8GAQD-CwAhwAYBAP4LACHBBgEA_gsAIcIGAQD-CwAhwwYBAP4LACHEBgEA_gsAIcUGAQD-CwAhxgYCAJcMACHHBgIAlwwAIQIAAAAPACBWAAC4FwAgAgAAALYXACBWAAC3FwAgEokGAAC1FwAwigYAALYXABCLBgAAtRcAMIwGAgCkDAAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhnwYCAKQMACG-BgEA9AsAIb8GAQD-CwAhwAYBAP4LACHBBgEA_gsAIcIGAQD-CwAhwwYBAP4LACHEBgEA_gsAIcUGAQD-CwAhxgYCAJcMACHHBgIAlwwAIRKJBgAAtRcAMIoGAAC2FwAQiwYAALUXADCMBgIApAwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIZ8GAgCkDAAhvgYBAPQLACG_BgEA_gsAIcAGAQD-CwAhwQYBAP4LACHCBgEA_gsAIcMGAQD-CwAhxAYBAP4LACHFBgEA_gsAIcYGAgCXDAAhxwYCAJcMACEOjAYCAL0NACGSBkAAuw0AIZMGQAC7DQAhnwYCAL0NACG-BgEAug0AIb8GAQC5DwAhwAYBALkPACHBBgEAuQ8AIcIGAQC5DwAhwwYBALkPACHEBgEAuQ8AIcUGAQC5DwAhxgYCAL4NACHHBgIAvg0AIRUQAACBEwAgFwAAnBEAICwAAJ0RACA8AACaEQAgPQAAmxEAID4AAJ8RACA_AACgEQAgjAYCAL0NACGSBkAAuw0AIZMGQAC7DQAhnwYCAL0NACG-BgEAug0AIb8GAQC5DwAhwAYBALkPACHBBgEAuQ8AIcIGAQC5DwAhwwYBALkPACHEBgEAuQ8AIcUGAQC5DwAhxgYCAL4NACHHBgIAvg0AIRUQAACCEwAgFwAAzREAICwAAM4RACA8AADLEQAgPQAAzBEAID4AANARACA_AADREQAgjAYCAAAAAZIGQAAAAAGTBkAAAAABnwYCAAAAAb4GAQAAAAG_BgEAAAABwAYBAAAAAcEGAQAAAAHCBgEAAAABwwYBAAAAAcQGAQAAAAHFBgEAAAABxgYCAAAAAccGAgAAAAEFHwAA0BcAIIwGAgAAAAGNBgEAAAABkgZAAAAAAZMGQAAAAAECAAAAqwIAIF0AAM8XACADAAAAqwIAIF0AAM8XACBeAADEFwAgAVYAAN0cADALBwAAmQwAIB8AAKgMACCJBgAAugwAMIoGAACpAgAQiwYAALoMADCMBgIAAAABjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGBBwAAuQwAIAIAAACrAgAgVgAAxBcAIAIAAADCFwAgVgAAwxcAIAiJBgAAwRcAMIoGAADCFwAQiwYAAMEXADCMBgIApAwAIY0GAQD0CwAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhCIkGAADBFwAwigYAAMIXABCLBgAAwRcAMIwGAgCkDAAhjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACEEjAYCAL0NACGNBgEAug0AIZIGQAC7DQAhkwZAALsNACEFHwAAxRcAIIwGAgC9DQAhjQYBALoNACGSBkAAuw0AIZMGQAC7DQAhC10AAMYXADBeAADKFwAwlwcAAMcXADCYBwAAyBcAMJkHAADJFwAgmgcAAMsPADCbBwAAyw8AMJwHAADLDwAwnQcAAMsPADCeBwAAyxcAMJ8HAADODwAwFwcAAJgQACAbAACaEAAgHQAAlRAAICAAAJMQACAhAADKFQAgIgAAlBAAICoAAJYQACAsAACZEAAgNAAAnRAAIDUAAJwQACA5AACbEAAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGyBgIAAAAByQYCAAAAAcoGAgAAAAH2BgIAAAAB9wYCAAAAAfgGAgAAAAH5BgIAAAABAgAAAGwAIF0AAM4XACADAAAAbAAgXQAAzhcAIF4AAM0XACABVgAA3BwAMAIAAABsACBWAADNFwAgAgAAAM8PACBWAADMFwAgDIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGyBgIAvQ0AIckGAgC-DQAhygYCAL0NACH2BgIAvQ0AIfcGAgC9DQAh-AYCAL0NACH5BgIAvQ0AIRcHAADXDwAgGwAA2Q8AIB0AANQPACAgAADSDwAgIQAAyBUAICIAANMPACAqAADVDwAgLAAA2A8AIDQAANwPACA1AADbDwAgOQAA2g8AIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGyBgIAvQ0AIckGAgC-DQAhygYCAL0NACH2BgIAvQ0AIfcGAgC9DQAh-AYCAL0NACH5BgIAvQ0AIRcHAACYEAAgGwAAmhAAIB0AAJUQACAgAACTEAAgIQAAyhUAICIAAJQQACAqAACWEAAgLAAAmRAAIDQAAJ0QACA1AACcEAAgOQAAmxAAIIwGAgAAAAGNBgEAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABsgYCAAAAAckGAgAAAAHKBgIAAAAB9gYCAAAAAfcGAgAAAAH4BgIAAAAB-QYCAAAAAQUfAADQFwAgjAYCAAAAAY0GAQAAAAGSBkAAAAABkwZAAAAAAQRdAADGFwAwlwcAAMcXADCZBwAAyRcAIJ0HAADLDwAwCBEAAPMXACATAAD0FwAgjAYCAAAAAY0GAQAAAAGSBkAAAAABkwZAAAAAAaEGIAAAAAG5BgEAAAABAgAAAKcCACBdAADyFwAgAwAAAKcCACBdAADyFwAgXgAA2xcAIAFWAADbHAAwDQcAAJkMACARAAC8DAAgEwAAvQwAIIkGAAC7DAAwigYAAKUCABCLBgAAuwwAMIwGAgAAAAGNBgEAAAABkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhoQYgAJgMACG5BgEA_gsAIQIAAACnAgAgVgAA2xcAIAIAAADZFwAgVgAA2hcAIAqJBgAA2BcAMIoGAADZFwAQiwYAANgXADCMBgIApAwAIY0GAQD0CwAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhoQYgAJgMACG5BgEA_gsAIQqJBgAA2BcAMIoGAADZFwAQiwYAANgXADCMBgIApAwAIY0GAQD0CwAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhoQYgAJgMACG5BgEA_gsAIQaMBgIAvQ0AIY0GAQC6DQAhkgZAALsNACGTBkAAuw0AIaEGIACrEAAhuQYBALkPACEIEQAA3BcAIBMAAN0XACCMBgIAvQ0AIY0GAQC6DQAhkgZAALsNACGTBkAAuw0AIaEGIACrEAAhuQYBALkPACELXQAA6RcAMF4AAO0XADCXBwAA6hcAMJgHAADrFwAwmQcAAOwXACCaBwAA1hEAMJsHAADWEQAwnAcAANYRADCdBwAA1hEAMJ4HAADuFwAwnwcAANkRADALXQAA3hcAMF4AAOIXADCXBwAA3xcAMJgHAADgFwAwmQcAAOEXACCaBwAA1BUAMJsHAADUFQAwnAcAANQVADCdBwAA1BUAMJ4HAADjFwAwnwcAANcVADAIBwAA6BcAIBQAAN8VACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABoQYgAAAAAdgGAgAAAAECAAAAPgAgXQAA5xcAIAMAAAA-ACBdAADnFwAgXgAA5RcAIAFWAADaHAAwAgAAAD4AIFYAAOUXACACAAAA2BUAIFYAAOQXACAGjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGhBiAAqxAAIdgGAgC9DQAhCAcAAOYXACAUAADcFQAgjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGhBiAAqxAAIdgGAgC9DQAhB10AANUcACBeAADYHAAglwcAANYcACCYBwAA1xwAIJsHAAADACCcBwAAAwAgnQcAAAsAIAgHAADoFwAgFAAA3xUAIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGhBiAAAAAB2AYCAAAAAQNdAADVHAAglwcAANYcACCdBwAACwAgCAcAALEQACAQAACvEAAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAZ8GAgAAAAGhBiAAAAABAgAAADgAIF0AAPEXACADAAAAOAAgXQAA8RcAIF4AAPAXACABVgAA1BwAMAIAAAA4ACBWAADwFwAgAgAAANoRACBWAADvFwAgBowGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhnwYCAL0NACGhBiAAqxAAIQgHAACuEAAgEAAArBAAIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhnwYCAL0NACGhBiAAqxAAIQgHAACxEAAgEAAArxAAIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGfBgIAAAABoQYgAAAAAQgRAADzFwAgEwAA9BcAIIwGAgAAAAGNBgEAAAABkgZAAAAAAZMGQAAAAAGhBiAAAAABuQYBAAAAAQRdAADpFwAwlwcAAOoXADCZBwAA7BcAIJ0HAADWEQAwBF0AAN4XADCXBwAA3xcAMJkHAADhFwAgnQcAANQVADAPFQAAwQ8AICEAAJEQACAoAADGDwAgLQAAwg8AIDQAAMUPACA6AADEDwAgjAYCAAAAAZIGQAAAAAGTBkAAAAABpgYAAADbBgKqBgIAAAABrAZAAAAAAa4GAgAAAAGyBgIAAAAB2QYCAAAAAQIAAACXAQAgXQAA_RcAIAMAAACXAQAgXQAA_RcAIF4AAPwXACABVgAA0xwAMAIAAACXAQAgVgAA_BcAIAIAAACPDwAgVgAA-xcAIAmMBgIAvQ0AIZIGQAC7DQAhkwZAALsNACGmBgAAkQ_bBiKqBgIAvQ0AIawGQAC7DQAhrgYCAL0NACGyBgIAvQ0AIdkGAgC9DQAhDxUAAJMPACAhAACPEAAgKAAAmA8AIC0AAJQPACA0AACXDwAgOgAAlg8AIIwGAgC9DQAhkgZAALsNACGTBkAAuw0AIaYGAACRD9sGIqoGAgC9DQAhrAZAALsNACGuBgIAvQ0AIbIGAgC9DQAh2QYCAL0NACEPFQAAwQ8AICEAAJEQACAoAADGDwAgLQAAwg8AIDQAAMUPACA6AADEDwAgjAYCAAAAAZIGQAAAAAGTBkAAAAABpgYAAADbBgKqBgIAAAABrAZAAAAAAa4GAgAAAAGyBgIAAAAB2QYCAAAAAQcTAACUGAAgjAYCAAAAAY0GAQAAAAGSBkAAAAABkwZAAAAAAaEGIAAAAAG5BgEAAAABAgAAAKICACBdAACTGAAgAwAAAKICACBdAACTGAAgXgAAiBgAIAFWAADSHAAwDAcAAJkMACATAAC9DAAgiQYAAL4MADCKBgAAoAIAEIsGAAC-DAAwjAYCAAAAAY0GAQAAAAGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGhBiAAmAwAIbkGAQD-CwAhAgAAAKICACBWAACIGAAgAgAAAIYYACBWAACHGAAgCokGAACFGAAwigYAAIYYABCLBgAAhRgAMIwGAgCkDAAhjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGhBiAAmAwAIbkGAQD-CwAhCokGAACFGAAwigYAAIYYABCLBgAAhRgAMIwGAgCkDAAhjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACGhBiAAmAwAIbkGAQD-CwAhBowGAgC9DQAhjQYBALoNACGSBkAAuw0AIZMGQAC7DQAhoQYgAKsQACG5BgEAuQ8AIQcTAACJGAAgjAYCAL0NACGNBgEAug0AIZIGQAC7DQAhkwZAALsNACGhBiAAqxAAIbkGAQC5DwAhC10AAIoYADBeAACOGAAwlwcAAIsYADCYBwAAjBgAMJkHAACNGAAgmgcAANQVADCbBwAA1BUAMJwHAADUFQAwnQcAANQVADCeBwAAjxgAMJ8HAADXFQAwCAcAAOgXACASAADeFQAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaAGAgAAAAGhBiAAAAABAgAAAD4AIF0AAJIYACADAAAAPgAgXQAAkhgAIF4AAJEYACABVgAA0RwAMAIAAAA-ACBWAACRGAAgAgAAANgVACBWAACQGAAgBowGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhoAYCAL0NACGhBiAAqxAAIQgHAADmFwAgEgAA2xUAIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhoAYCAL0NACGhBiAAqxAAIQgHAADoFwAgEgAA3hUAIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGgBgIAAAABoQYgAAAAAQcTAACUGAAgjAYCAAAAAY0GAQAAAAGSBkAAAAABkwZAAAAAAaEGIAAAAAG5BgEAAAABBF0AAIoYADCXBwAAixgAMJkHAACNGAAgnQcAANQVADAIHwAAqxgAIIwGAgAAAAGNBgEAAAABkgZAAAAAAZMGQAAAAAG5BgEAAAAB6QYBAAAAAeoGAQAAAAECAAAAngIAIF0AAKoYACADAAAAngIAIF0AAKoYACBeAACfGAAgAVYAANAcADAOBwAAmQwAIB8AAKgMACCJBgAAwAwAMIoGAACcAgAQiwYAAMAMADCMBgIAAAABjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACG5BgEA_gsAIekGAQD-CwAh6gYBAP4LACGBBwAAvwwAIAIAAACeAgAgVgAAnxgAIAIAAACdGAAgVgAAnhgAIAuJBgAAnBgAMIoGAACdGAAQiwYAAJwYADCMBgIApAwAIY0GAQD0CwAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhuQYBAP4LACHpBgEA_gsAIeoGAQD-CwAhC4kGAACcGAAwigYAAJ0YABCLBgAAnBgAMIwGAgCkDAAhjQYBAPQLACGRBgIAlwwAIZIGQAD2CwAhkwZAAPYLACG5BgEA_gsAIekGAQD-CwAh6gYBAP4LACEHjAYCAL0NACGNBgEAug0AIZIGQAC7DQAhkwZAALsNACG5BgEAuQ8AIekGAQC5DwAh6gYBALkPACEIHwAAoBgAIIwGAgC9DQAhjQYBALoNACGSBkAAuw0AIZMGQAC7DQAhuQYBALkPACHpBgEAuQ8AIeoGAQC5DwAhC10AAKEYADBeAAClGAAwlwcAAKIYADCYBwAAoxgAMJkHAACkGAAgmgcAAMsPADCbBwAAyw8AMJwHAADLDwAwnQcAAMsPADCeBwAAphgAMJ8HAADODwAwFwcAAJgQACAbAACaEAAgHQAAlRAAICAAAJMQACAhAADKFQAgIgAAlBAAICsAAJcQACAsAACZEAAgNAAAnRAAIDUAAJwQACA5AACbEAAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGyBgIAAAAByQYCAAAAAcoGAgAAAAH2BgIAAAAB9wYCAAAAAfgGAgAAAAH6BgIAAAABAgAAAGwAIF0AAKkYACADAAAAbAAgXQAAqRgAIF4AAKgYACABVgAAzxwAMAIAAABsACBWAACoGAAgAgAAAM8PACBWAACnGAAgDIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGyBgIAvQ0AIckGAgC-DQAhygYCAL0NACH2BgIAvQ0AIfcGAgC9DQAh-AYCAL0NACH6BgIAvQ0AIRcHAADXDwAgGwAA2Q8AIB0AANQPACAgAADSDwAgIQAAyBUAICIAANMPACArAADWDwAgLAAA2A8AIDQAANwPACA1AADbDwAgOQAA2g8AIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGyBgIAvQ0AIckGAgC-DQAhygYCAL0NACH2BgIAvQ0AIfcGAgC9DQAh-AYCAL0NACH6BgIAvQ0AIRcHAACYEAAgGwAAmhAAIB0AAJUQACAgAACTEAAgIQAAyhUAICIAAJQQACArAACXEAAgLAAAmRAAIDQAAJ0QACA1AACcEAAgOQAAmxAAIIwGAgAAAAGNBgEAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABsgYCAAAAAckGAgAAAAHKBgIAAAAB9gYCAAAAAfcGAgAAAAH4BgIAAAAB-gYCAAAAAQgfAACrGAAgjAYCAAAAAY0GAQAAAAGSBkAAAAABkwZAAAAAAbkGAQAAAAHpBgEAAAAB6gYBAAAAAQRdAAChGAAwlwcAAKIYADCZBwAApBgAIJ0HAADLDwAwChAAALkYACAXAACUEQAgjAYCAAAAAZIGQAAAAAGTBkAAAAABnwYCAAAAAcQGAQAAAAHOBgEAAAAB9AYBAAAAAfUGAQAAAAECAAAAmgIAIF0AALgYACADAAAAmgIAIF0AALgYACBeAAC2GAAgAVYAAM4cADAPBwAAmQwAIBAAAMIMACAXAADDDAAgiQYAAMEMADCKBgAASAAQiwYAAMEMADCMBgIAAAABkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhnwYCAAAAAcQGAQD0CwAhzgYBAPQLACH0BgEA_gsAIfUGAQD-CwAhAgAAAJoCACBWAAC2GAAgAgAAALQYACBWAAC1GAAgDIkGAACzGAAwigYAALQYABCLBgAAsxgAMIwGAgCkDAAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhnwYCAKQMACHEBgEA9AsAIc4GAQD0CwAh9AYBAP4LACH1BgEA_gsAIQyJBgAAsxgAMIoGAAC0GAAQiwYAALMYADCMBgIApAwAIZEGAgCXDAAhkgZAAPYLACGTBkAA9gsAIZ8GAgCkDAAhxAYBAPQLACHOBgEA9AsAIfQGAQD-CwAh9QYBAP4LACEIjAYCAL0NACGSBkAAuw0AIZMGQAC7DQAhnwYCAL0NACHEBgEAug0AIc4GAQC6DQAh9AYBALkPACH1BgEAuQ8AIQoQAAC3GAAgFwAAghEAIIwGAgC9DQAhkgZAALsNACGTBkAAuw0AIZ8GAgC9DQAhxAYBALoNACHOBgEAug0AIfQGAQC5DwAh9QYBALkPACEFXQAAyRwAIF4AAMwcACCXBwAAyhwAIJgHAADLHAAgnQcAABUAIAoQAAC5GAAgFwAAlBEAIIwGAgAAAAGSBkAAAAABkwZAAAAAAZ8GAgAAAAHEBgEAAAABzgYBAAAAAfQGAQAAAAH1BgEAAAABA10AAMkcACCXBwAAyhwAIJ0HAAAVACAXGwAAmhAAIB0AAJUQACAgAACTEAAgIQAAyhUAICIAAJQQACAqAACWEAAgKwAAlxAAICwAAJkQACA0AACdEAAgNQAAnBAAIDkAAJsQACCMBgIAAAABjQYBAAAAAZIGQAAAAAGTBkAAAAABsgYCAAAAAckGAgAAAAHKBgIAAAAB9gYCAAAAAfcGAgAAAAH4BgIAAAAB-QYCAAAAAfoGAgAAAAECAAAAbAAgXQAAwhgAIAMAAABsACBdAADCGAAgXgAAwRgAIAFWAADIHAAwAgAAAGwAIFYAAMEYACACAAAAzw8AIFYAAMAYACAMjAYCAL0NACGNBgEAug0AIZIGQAC7DQAhkwZAALsNACGyBgIAvQ0AIckGAgC-DQAhygYCAL0NACH2BgIAvQ0AIfcGAgC9DQAh-AYCAL0NACH5BgIAvQ0AIfoGAgC9DQAhFxsAANkPACAdAADUDwAgIAAA0g8AICEAAMgVACAiAADTDwAgKgAA1Q8AICsAANYPACAsAADYDwAgNAAA3A8AIDUAANsPACA5AADaDwAgjAYCAL0NACGNBgEAug0AIZIGQAC7DQAhkwZAALsNACGyBgIAvQ0AIckGAgC-DQAhygYCAL0NACH2BgIAvQ0AIfcGAgC9DQAh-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_gsAIQuJBgAA4RgAMIoGAADiGAAQiwYAAOEYADCMBgIApAwAIY0GAQD0CwAhkQYCAJcMACGSBkAA9gsAIZMGQAD2CwAhoQYgAJgMACGoBgEA9AsAIbkGAQD-CwAhB4wGAgC9DQAhjQYBALoNACGSBkAAuw0AIZMGQAC7DQAhoQYgAKsQACGoBgEAug0AIbkGAQC5DwAhCh8AAOUYACAjAADmGAAgJAAA5xgAIIwGAgC9DQAhjQYBALoNACGSBkAAuw0AIZMGQAC7DQAhoQYgAKsQACGoBgEAug0AIbkGAQC5DwAhC10AAPwYADBeAACAGQAwlwcAAP0YADCYBwAA_hgAMJkHAAD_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_RgAMJkHAAD_GAAgnQcAAMsPADAEXQAA8RgAMJcHAADyGAAwmQcAAPQYACCdBwAAqRUAMARdAADoGAAwlwcAAOkYADCZBwAA6xgAIJ0HAAC7DgAwBx0AAPsYACAiAAC0FQAgjAYCAAAAAZIGQAAAAAGTBkAAAAAByQYCAAAAAcoGAgAAAAECAAAAdwAgXQAAkRkAIAMAAAB3ACBdAACRGQAgXgAAkBkAIAFWAAC8HAAwAgAAAHcAIFYAAJAZACACAAAArRUAIFYAAI8ZACAFjAYCAL0NACGSBkAAuw0AIZMGQAC7DQAhyQYCAL0NACHKBgIAvQ0AIQcdAAD5GAAgIgAAsRUAIIwGAgC9DQAhkgZAALsNACGTBkAAuw0AIckGAgC9DQAhygYCAL0NACEHHQAA-xgAICIAALQVACCMBgIAAAABkgZAAAAAAZMGQAAAAAHJBgIAAAABygYCAAAAAQNdAAC6HAAglwcAALscACCdBwAACAAgA10AALgcACCXBwAAuRwAIJ0HAACPBwAgBF0AAIkZADCXBwAAihkAMJkHAACMGQAgnQcAAKkVADAEXQAA2hgAMJcHAADbGAAwmQcAAN0YACCdBwAA3hgAMARdAADDGAAwlwcAAMQYADCZBwAAxhgAIJ0HAADHGAAwBF0AALoYADCXBwAAuxgAMJkHAAC9GAAgnQcAAMsPADAEXQAArBgAMJcHAACtGAAwmQcAAK8YACCdBwAAsBgAMARdAACVGAAwlwcAAJYYADCZBwAAmBgAIJ0HAACZGAAwBF0AAP4XADCXBwAA_xcAMJkHAACBGAAgnQcAAIIYADAEXQAA9RcAMJcHAAD2FwAwmQcAAPgXACCdBwAAiw8AMARdAADRFwAwlwcAANIXADCZBwAA1BcAIJ0HAADVFwAwBF0AALoXADCXBwAAuxcAMJkHAAC9FwAgnQcAAL4XADAEXQAArhcAMJcHAACvFwAwmQcAALEXACCdBwAAshcAMARdAAClFwAwlwcAAKYXADCZBwAAqBcAIJ0HAACHEQAwBF0AAJwXADCXBwAAnRcAMJkHAACfFwAgnQcAANESADAEXQAAkxcAMJcHAACUFwAwmQcAAJYXACCdBwAAgxUAMARdAACKFwAwlwcAAIsXADCZBwAAjRcAIJ0HAAD3DgAwBF0AAP4WADCXBwAA_xYAMJkHAACBFwAgnQcAAIIXADAEXQAA9RYAMJcHAAD2FgAwmQcAAPgWACCdBwAA1hEAMARdAADpFgAwlwcAAOoWADCZBwAA7BYAIJ0HAADtFgAwBF0AALwWADCXBwAAvRYAMJkHAAC_FgAgnQcAAMAWADAEXQAAsxYAMJcHAAC0FgAwmQcAALYWACCdBwAA5A4AMARdAACqFgAwlwcAAKsWADCZBwAArRYAIJ0HAACzDwAwBF0AAKEWADCXBwAAohYAMJkHAACkFgAgnQcAAI0OADAEXQAAlRYAMJcHAACWFgAwmQcAAJgWACCdBwAAmRYAMARdAACMFgAwlwcAAI0WADCZBwAAjxYAIJ0HAADLDgAwBF0AAPUVADCXBwAA9hUAMJkHAAD4FQAgnQcAAPkVADAEXQAA6RUAMJcHAADqFQAwmQcAAOwVACCdBwAA7RUAMARdAADgFQAwlwcAAOEVADCZBwAA4xUAIJ0HAAC7DgAwBF0AANAVADCXBwAA0RUAMJkHAADTFQAgnQcAANQVADAEXQAAjRUAMJcHAACOFQAwmQcAAJAVACCdBwAAkRUAMARdAADzFAAwlwcAAPQUADCZBwAA9hQAIJ0HAAD3FAAwBF0AAOcUADCXBwAA6BQAMJkHAADqFAAgnQcAAOsUADAEXQAA3hQAMJcHAADfFAAwmQcAAOEUACCdBwAAyw0AMARdAAC6FAAwlwcAALsUADCZBwAAvRQAIJ0HAAC-FAAwBF0AAK8UADCXBwAAsBQAMJkHAACyFAAgnQcAAJIUADAEXQAA9RMAMJcHAAD2EwAwmQcAAPgTACCdBwAA-RMAMARdAADlEwAwlwcAAOYTADCZBwAA6BMAIJ0HAADpEwAwBF0AANwTADCXBwAA3RMAMJkHAADfEwAgnQcAANwNADAEXQAA0xMAMJcHAADUEwAwmQcAANYTACCdBwAA7g0AMARdAADKEwAwlwcAAMsTADCZBwAAzRMAIJ0HAAChDgAwAAAAAAAAAAAAAAddAACzHAAgXgAAthwAIJcHAAC0HAAgmAcAALUcACCbBwAAAwAgnAcAAAMAIJ0HAAALACADXQAAsxwAIJcHAAC0HAAgnQcAAAsAIAAAAAAAAAAAAAAHXQAArhwAIF4AALEcACCXBwAArxwAIJgHAACwHAAgmwcAAAMAIJwHAAADACCdBwAACwAgA10AAK4cACCXBwAArxwAIJ0HAAALACAAAAAAAAAAAAAAC10AAPUZADBeAAD6GQAwlwcAAPYZADCYBwAA9xkAMJkHAAD4GQAgmgcAAPkZADCbBwAA-RkAMJwHAAD5GQAwnQcAAPkZADCeBwAA-xkAMJ8HAAD8GQAwC10AAOkZADBeAADuGQAwlwcAAOoZADCYBwAA6xkAMJkHAADsGQAgmgcAAO0ZADCbBwAA7RkAMJwHAADtGQAwnQcAAO0ZADCeBwAA7xkAMJ8HAADwGQAwC10AAOAZADBeAADkGQAwlwcAAOEZADCYBwAA4hkAMJkHAADjGQAgmgcAALIXADCbBwAAshcAMJwHAACyFwAwnQcAALIXADCeBwAA5RkAMJ8HAAC1FwAwFQcAAM8RACAQAACCEwAgFwAAzREAICwAAM4RACA8AADLEQAgPgAA0BEAID8AANERACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABnwYCAAAAAb4GAQAAAAG_BgEAAAABwAYBAAAAAcEGAQAAAAHCBgEAAAABwwYBAAAAAcQGAQAAAAHFBgEAAAABxgYCAAAAAQIAAAAPACBdAADoGQAgAwAAAA8AIF0AAOgZACBeAADnGQAgAVYAAK0cADACAAAADwAgVgAA5xkAIAIAAAC2FwAgVgAA5hkAIA6MBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIZ8GAgC9DQAhvgYBALoNACG_BgEAuQ8AIcAGAQC5DwAhwQYBALkPACHCBgEAuQ8AIcMGAQC5DwAhxAYBALkPACHFBgEAuQ8AIcYGAgC-DQAhFQcAAJ4RACAQAACBEwAgFwAAnBEAICwAAJ0RACA8AACaEQAgPgAAnxEAID8AAKARACCMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIZ8GAgC9DQAhvgYBALoNACG_BgEAuQ8AIcAGAQC5DwAhwQYBALkPACHCBgEAuQ8AIcMGAQC5DwAhxAYBALkPACHFBgEAuQ8AIcYGAgC-DQAhFQcAAM8RACAQAACCEwAgFwAAzREAICwAAM4RACA8AADLEQAgPgAA0BEAID8AANERACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABnwYCAAAAAb4GAQAAAAG_BgEAAAABwAYBAAAAAcEGAQAAAAHCBgEAAAABwwYBAAAAAcQGAQAAAAHFBgEAAAABxgYCAAAAATYFAACjGQAgCQAAtRkAIAwAALcZACAOAAC2GQAgEQAApBkAIBMAAK8ZACAXAACfGQAgGAAAoRkAIBsAAKIZACAeAACgGQAgHwAAlxkAICMAAJQZACAkAACuGQAgKAAAqxkAICwAAJsZACAuAACnGQAgNAAAqRkAIDUAALgZACA5AACzGQAgOgAAqBkAIDwAAJIZACA-AAC5GQAgPwAAuhkAIEAAAJ4ZACBBAACVGQAgQgAAlhkAIEMAAJgZACBEAACZGQAgRQAAmhkAIEYAAJwZACBHAACdGQAgSAAApRkAIEkAAKYZACBKAACqGQAgSwAArBkAIEwAAK0ZACBNAACwGQAgTgAAsRkAIE8AALIZACBQAAC0GQAgjAYCAAAAAY0GAQAAAAGjBgEAAAABvwYCAAAAAcAGAgAAAAHGBgIAAAABzAYBAAAAAc0GAQAAAAHOBgEAAAABzwYCAAAAAdAGAQAAAAHRBgEAAAAB0gZAAAAAAdMGQAAAAAECAAAACwAgXQAA9BkAIAMAAAALACBdAAD0GQAgXgAA8xkAIAFWAACsHAAwOwUAAP8LACAJAACADAAgDAAAlA0AIA4AAJoMACARAAC8DAAgEwAAvQwAIBcAAMMMACAYAACmDAAgGwAAngwAIB4AAJ8MACAfAACoDAAgIwAAqQwAICQAAKoMACAoAACuDAAgLAAAuAwAIC4AALIMACA0AAChDAAgNQAAowwAIDkAAKIMACA6AACgDAAgPAAAnw0AID0AAKANACA-AADjDAAgPwAA2QwAIEAAAPkLACBBAACiDQAgQgAAow0AIEMAAKQNACBEAAClDQAgRQAApg0AIEYAAKcNACBHAACoDQAgSAAAqQ0AIEkAAKoNACBKAACrDQAgSwAArA0AIEwAAK0NACBNAACuDQAgTgAArw0AIE8AALANACBQAACxDQAgiQYAAKENADCKBgAAAwAQiwYAAKENADCMBgIAAAABjQYBAAAAAaMGAQD-CwAhvwYCAJcMACHABgIAlwwAIcYGAgCXDAAhxwYCAJcMACHMBgEA_gsAIc0GAQD-CwAhzgYBAP4LACHPBgIAlwwAIdAGAQD-CwAh0QYBAP4LACHSBkAA9QsAIdMGQAD2CwAhAgAAAAsAIFYAAPMZACACAAAA8RkAIFYAAPIZACASiQYAAPAZADCKBgAA8RkAEIsGAADwGQAwjAYCAKQMACGNBgEA9AsAIaMGAQD-CwAhvwYCAJcMACHABgIAlwwAIcYGAgCXDAAhxwYCAJcMACHMBgEA_gsAIc0GAQD-CwAhzgYBAP4LACHPBgIAlwwAIdAGAQD-CwAh0QYBAP4LACHSBkAA9QsAIdMGQAD2CwAhEokGAADwGQAwigYAAPEZABCLBgAA8BkAMIwGAgCkDAAhjQYBAPQLACGjBgEA_gsAIb8GAgCXDAAhwAYCAJcMACHGBgIAlwwAIccGAgCXDAAhzAYBAP4LACHNBgEA_gsAIc4GAQD-CwAhzwYCAJcMACHQBgEA_gsAIdEGAQD-CwAh0gZAAPULACHTBkAA9gsAIQ6MBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhNgUAALITACAJAADEEwAgDAAAxhMAIA4AAMUTACARAACzEwAgEwAAvhMAIBcAAK4TACAYAACwEwAgGwAAsRMAIB4AAK8TACAfAACmEwAgIwAAoxMAICQAAL0TACAoAAC6EwAgLAAAqhMAIC4AALYTACA0AAC4EwAgNQAAxxMAIDkAAMITACA6AAC3EwAgPAAAoRMAID4AAMgTACA_AADJEwAgQAAArRMAIEEAAKQTACBCAAClEwAgQwAApxMAIEQAAKgTACBFAACpEwAgRgAAqxMAIEcAAKwTACBIAAC0EwAgSQAAtRMAIEoAALkTACBLAAC7EwAgTAAAvBMAIE0AAL8TACBOAADAEwAgTwAAwRMAIFAAAMMTACCMBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhNgUAAKMZACAJAAC1GQAgDAAAtxkAIA4AALYZACARAACkGQAgEwAArxkAIBcAAJ8ZACAYAAChGQAgGwAAohkAIB4AAKAZACAfAACXGQAgIwAAlBkAICQAAK4ZACAoAACrGQAgLAAAmxkAIC4AAKcZACA0AACpGQAgNQAAuBkAIDkAALMZACA6AACoGQAgPAAAkhkAID4AALkZACA_AAC6GQAgQAAAnhkAIEEAAJUZACBCAACWGQAgQwAAmBkAIEQAAJkZACBFAACaGQAgRgAAnBkAIEcAAJ0ZACBIAAClGQAgSQAAphkAIEoAAKoZACBLAACsGQAgTAAArRkAIE0AALAZACBOAACxGQAgTwAAshkAIFAAALQZACCMBgIAAAABjQYBAAAAAaMGAQAAAAG_BgIAAAABwAYCAAAAAcYGAgAAAAHMBgEAAAABzQYBAAAAAc4GAQAAAAHPBgIAAAAB0AYBAAAAAdEGAQAAAAHSBkAAAAAB0wZAAAAAAQYEAACVGgAgQAAAlhoAIIwGAgAAAAGNBgEAAAABkgZAAAAAAZMGQAAAAAECAAAACAAgXQAAlBoAIAMAAAAIACBdAACUGgAgXgAA_xkAIAFWAACrHAAwCwQAAPgLACA9AACzDQAgQAAA-QsAIIkGAACyDQAwigYAAAUAEIsGAACyDQAwjAYCAAAAAY0GAQD0CwAhkgZAAPULACGTBkAA9gsAIb8GAgCkDAAhAgAAAAgAIFYAAP8ZACACAAAA_RkAIFYAAP4ZACAIiQYAAPwZADCKBgAA_RkAEIsGAAD8GQAwjAYCAKQMACGNBgEA9AsAIZIGQAD1CwAhkwZAAPYLACG_BgIApAwAIQiJBgAA_BkAMIoGAAD9GQAQiwYAAPwZADCMBgIApAwAIY0GAQD0CwAhkgZAAPULACGTBkAA9gsAIb8GAgCkDAAhBIwGAgC9DQAhjQYBALoNACGSBkAA6g4AIZMGQAC7DQAhBgQAAIAaACBAAACBGgAgjAYCAL0NACGNBgEAug0AIZIGQADqDgAhkwZAALsNACELXQAAixoAMF4AAI8aADCXBwAAjBoAMJgHAACNGgAwmQcAAI4aACCaBwAA7RkAMJsHAADtGQAwnAcAAO0ZADCdBwAA7RkAMJ4HAACQGgAwnwcAAPAZADALXQAAghoAMF4AAIYaADCXBwAAgxoAMJgHAACEGgAwmQcAAIUaACCaBwAAshcAMJsHAACyFwAwnAcAALIXADCdBwAAshcAMJ4HAACHGgAwnwcAALUXADAVBwAAzxEAIBAAAIITACAXAADNEQAgLAAAzhEAID0AAMwRACA-AADQEQAgPwAA0REAIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGfBgIAAAABvgYBAAAAAb8GAQAAAAHABgEAAAABwQYBAAAAAcIGAQAAAAHDBgEAAAABxAYBAAAAAcUGAQAAAAHHBgIAAAABAgAAAA8AIF0AAIoaACADAAAADwAgXQAAihoAIF4AAIkaACABVgAAqhwAMAIAAAAPACBWAACJGgAgAgAAALYXACBWAACIGgAgDowGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhnwYCAL0NACG-BgEAug0AIb8GAQC5DwAhwAYBALkPACHBBgEAuQ8AIcIGAQC5DwAhwwYBALkPACHEBgEAuQ8AIcUGAQC5DwAhxwYCAL4NACEVBwAAnhEAIBAAAIETACAXAACcEQAgLAAAnREAID0AAJsRACA-AACfEQAgPwAAoBEAIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhnwYCAL0NACG-BgEAug0AIb8GAQC5DwAhwAYBALkPACHBBgEAuQ8AIcIGAQC5DwAhwwYBALkPACHEBgEAuQ8AIcUGAQC5DwAhxwYCAL4NACEVBwAAzxEAIBAAAIITACAXAADNEQAgLAAAzhEAID0AAMwRACA-AADQEQAgPwAA0REAIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGfBgIAAAABvgYBAAAAAb8GAQAAAAHABgEAAAABwQYBAAAAAcIGAQAAAAHDBgEAAAABxAYBAAAAAcUGAQAAAAHHBgIAAAABNgUAAKMZACAJAAC1GQAgDAAAtxkAIA4AALYZACARAACkGQAgEwAArxkAIBcAAJ8ZACAYAAChGQAgGwAAohkAIB4AAKAZACAfAACXGQAgIwAAlBkAICQAAK4ZACAoAACrGQAgLAAAmxkAIC4AAKcZACA0AACpGQAgNQAAuBkAIDkAALMZACA6AACoGQAgPQAAkxkAID4AALkZACA_AAC6GQAgQAAAnhkAIEEAAJUZACBCAACWGQAgQwAAmBkAIEQAAJkZACBFAACaGQAgRgAAnBkAIEcAAJ0ZACBIAAClGQAgSQAAphkAIEoAAKoZACBLAACsGQAgTAAArRkAIE0AALAZACBOAACxGQAgTwAAshkAIFAAALQZACCMBgIAAAABjQYBAAAAAaMGAQAAAAG_BgIAAAABwAYCAAAAAccGAgAAAAHMBgEAAAABzQYBAAAAAc4GAQAAAAHPBgIAAAAB0AYBAAAAAdEGAQAAAAHSBkAAAAAB0wZAAAAAAQIAAAALACBdAACTGgAgAwAAAAsAIF0AAJMaACBeAACSGgAgAVYAAKkcADACAAAACwAgVgAAkhoAIAIAAADxGQAgVgAAkRoAIA6MBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhNgUAALITACAJAADEEwAgDAAAxhMAIA4AAMUTACARAACzEwAgEwAAvhMAIBcAAK4TACAYAACwEwAgGwAAsRMAIB4AAK8TACAfAACmEwAgIwAAoxMAICQAAL0TACAoAAC6EwAgLAAAqhMAIC4AALYTACA0AAC4EwAgNQAAxxMAIDkAAMITACA6AAC3EwAgPQAAohMAID4AAMgTACA_AADJEwAgQAAArRMAIEEAAKQTACBCAAClEwAgQwAApxMAIEQAAKgTACBFAACpEwAgRgAAqxMAIEcAAKwTACBIAAC0EwAgSQAAtRMAIEoAALkTACBLAAC7EwAgTAAAvBMAIE0AAL8TACBOAADAEwAgTwAAwRMAIFAAAMMTACCMBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhNgUAAKMZACAJAAC1GQAgDAAAtxkAIA4AALYZACARAACkGQAgEwAArxkAIBcAAJ8ZACAYAAChGQAgGwAAohkAIB4AAKAZACAfAACXGQAgIwAAlBkAICQAAK4ZACAoAACrGQAgLAAAmxkAIC4AAKcZACA0AACpGQAgNQAAuBkAIDkAALMZACA6AACoGQAgPQAAkxkAID4AALkZACA_AAC6GQAgQAAAnhkAIEEAAJUZACBCAACWGQAgQwAAmBkAIEQAAJkZACBFAACaGQAgRgAAnBkAIEcAAJ0ZACBIAAClGQAgSQAAphkAIEoAAKoZACBLAACsGQAgTAAArRkAIE0AALAZACBOAACxGQAgTwAAshkAIFAAALQZACCMBgIAAAABjQYBAAAAAaMGAQAAAAG_BgIAAAABwAYCAAAAAccGAgAAAAHMBgEAAAABzQYBAAAAAc4GAQAAAAHPBgIAAAAB0AYBAAAAAdEGAQAAAAHSBkAAAAAB0wZAAAAAAQYEAACVGgAgQAAAlhoAIIwGAgAAAAGNBgEAAAABkgZAAAAAAZMGQAAAAAEEXQAAixoAMJcHAACMGgAwmQcAAI4aACCdBwAA7RkAMARdAACCGgAwlwcAAIMaADCZBwAAhRoAIJ0HAACyFwAwBF0AAPUZADCXBwAA9hkAMJkHAAD4GQAgnQcAAPkZADAEXQAA6RkAMJcHAADqGQAwmQcAAOwZACCdBwAA7RkAMARdAADgGQAwlwcAAOEZADCZBwAA4xkAIJ0HAACyFwAwAAAAAAAAAAAAAAAAAAAAAAAAC10AALcaADBeAAC7GgAwlwcAALgaADCYBwAAuRoAMJkHAAC6GgAgmgcAAIIXADCbBwAAghcAMJwHAACCFwAwnQcAAIIXADCeBwAAvBoAMJ8HAACFFwAwC10AAK4aADBeAACyGgAwlwcAAK8aADCYBwAAsBoAMJkHAACxGgAgmgcAAJIUADCbBwAAkhQAMJwHAACSFAAwnQcAAJIUADCeBwAAsxoAMJ8HAACVFAAwCgcAAKkUACAIAACoFAAgCwAAuRQAIAwAAKoUACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAAB3wYCAAAAAfwGAgAAAAECAAAAGQAgXQAAthoAIAMAAAAZACBdAAC2GgAgXgAAtRoAIAFWAACoHAAwAgAAABkAIFYAALUaACACAAAAlhQAIFYAALQaACAGjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACHfBgIAvg0AIfwGAgC-DQAhCgcAAJsUACAIAACaFAAgCwAAtxQAIAwAAJwUACCMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AId8GAgC-DQAh_AYCAL4NACEKBwAAqRQAIAgAAKgUACALAAC5FAAgDAAAqhQAIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAHfBgIAAAAB_AYCAAAAARAPAADfEQAgEQAA4BEAIBUAAOERACAWAADiEQAgGgAA4xEAIDQAAOURACA7AADkEQAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGiBgEAAAABowYBAAAAAaQGAQAAAAGmBgAAAKYGAgIAAAAVACBdAAC_GgAgAwAAABUAIF0AAL8aACBeAAC-GgAgAVYAAKccADACAAAAFQAgVgAAvhoAIAIAAACGFwAgVgAAvRoAIAmMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhogYBALoNACGjBgEAuQ8AIaQGAQC6DQAhpgYAALcQpgYiEA8AALkQACARAAC6EAAgFQAAuxAAIBYAALwQACAaAAC9EAAgNAAAvxAAIDsAAL4QACCMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhogYBALoNACGjBgEAuQ8AIaQGAQC6DQAhpgYAALcQpgYiEA8AAN8RACARAADgEQAgFQAA4REAIBYAAOIRACAaAADjEQAgNAAA5REAIDsAAOQRACCMBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaIGAQAAAAGjBgEAAAABpAYBAAAAAaYGAAAApgYCBF0AALcaADCXBwAAuBoAMJkHAAC6GgAgnQcAAIIXADAEXQAArhoAMJcHAACvGgAwmQcAALEaACCdBwAAkhQAMAAAAAAAAAAHXQAAohwAIF4AAKUcACCXBwAAoxwAIJgHAACkHAAgmwcAAAMAIJwHAAADACCdBwAACwAgA10AAKIcACCXBwAAoxwAIJ0HAAALACAAAAAAAAAAAAAAB10AAJ0cACBeAACgHAAglwcAAJ4cACCYBwAAnxwAIJsHAAADACCcBwAAAwAgnQcAAAsAIANdAACdHAAglwcAAJ4cACCdBwAACwAgAAAAAAAHXQAAmBwAIF4AAJscACCXBwAAmRwAIJgHAACaHAAgmwcAAAMAIJwHAAADACCdBwAACwAgA10AAJgcACCXBwAAmRwAIJ0HAAALACAAAAAAAAddAACTHAAgXgAAlhwAIJcHAACUHAAgmAcAAJUcACCbBwAAAwAgnAcAAAMAIJ0HAAALACADXQAAkxwAIJcHAACUHAAgnQcAAAsAIAAAAAAAAAAAAAAAAAAAAAVdAACOHAAgXgAAkRwAIJcHAACPHAAgmAcAAJAcACCdBwAAjwcAIANdAACOHAAglwcAAI8cACCdBwAAjwcAIAAAAAAAAAAAAAAHXQAAiRwAIF4AAIwcACCXBwAAihwAIJgHAACLHAAgmwcAAAMAIJwHAAADACCdBwAACwAgA10AAIkcACCXBwAAihwAIJ0HAAALACAAAAAAAAAAAAAAAAAAAAAHXQAAhBwAIF4AAIccACCXBwAAhRwAIJgHAACGHAAgmwcAAAMAIJwHAAADACCdBwAACwAgA10AAIQcACCXBwAAhRwAIJ0HAAALACAAAAAAAAddAAD_GwAgXgAAghwAIJcHAACAHAAgmAcAAIEcACCbBwAAAwAgnAcAAAMAIJ0HAAALACADXQAA_xsAIJcHAACAHAAgnQcAAAsAIAAAAAAAB10AAPobACBeAAD9GwAglwcAAPsbACCYBwAA_BsAIJsHAAADACCcBwAAAwAgnQcAAAsAIANdAAD6GwAglwcAAPsbACCdBwAACwAgAAAAAAAAAAAAAAAAAAAAB10AAPUbACBeAAD4GwAglwcAAPYbACCYBwAA9xsAIJsHAAADACCcBwAAAwAgnQcAAAsAIANdAAD1GwAglwcAAPYbACCdBwAACwAgNQUAAMIaACAJAADDGgAgDAAA4RsAIA4AALMbACARAADBGwAgEwAAwhsAIBcAAMQbACAYAAC6GwAgGwAAtBsAIB4AALUbACAfAAC7GwAgIwAAvBsAICQAAL0bACAoAAC-GwAgLAAAwBsAIC4AAL8bACA0AAC3GwAgNQAAuRsAIDkAALgbACA6AAC2GwAgPAAA4xsAID0AAOQbACA-AADRGwAgPwAAzRsAIEAAAJwaACBBAADlGwAgQgAA5hsAIEMAAOcbACBEAADoGwAgRQAA6RsAIEYAAOobACBHAADrGwAgSAAA7BsAIEkAAO0bACBKAADuGwAgSwAA7xsAIEwAAPAbACBNAADxGwAgTgAA8hsAIE8AAPMbACBQAAD0GwAgowYAALQNACC_BgAAtA0AIMAGAAC0DQAgxgYAALQNACDHBgAAtA0AIMwGAAC0DQAgzQYAALQNACDOBgAAtA0AIM8GAAC0DQAg0AYAALQNACDRBgAAtA0AINMGAAC0DQAgAAAAAAAAAAAAAAAAAAAAAA0GAADiGwAgDwAAshsAIBEAAMEbACAVAADGGwAgFgAA2xsAIBoAAM8bACA0AAC3GwAgOwAAuRsAIJEGAAC0DQAgkgYAALQNACCTBgAAtA0AIKMGAAC0DQAgpwYAALQNACAADwcAALIbACAaAADPGwAgHAAAyRsAIC0AAMgbACAwAADLGwAgMQAAwxsAIDYAANAbACA4AADRGwAgkQYAALQNACCSBgAAtA0AIJMGAAC0DQAgrAYAALQNACCxBgAAtA0AILMGAAC0DQAgvQYAALQNACAUBwAAshsAIBAAAMMbACAXAADEGwAgLAAAwBsAIDwAAOMbACA9AADkGwAgPgAA0RsAID8AAM0bACCRBgAAtA0AIJIGAAC0DQAgkwYAALQNACC_BgAAtA0AIMAGAAC0DQAgwQYAALQNACDCBgAAtA0AIMMGAAC0DQAgxAYAALQNACDFBgAAtA0AIMYGAAC0DQAgxwYAALQNACAQBwAAshsAIBwAAMkbACAhAADMGwAgJgAAzhsAIC0AAMgbACAvAADKGwAgMAAAyxsAIDEAAMMbACAzAADNGwAgkQYAALQNACCSBgAAtA0AIJMGAAC0DQAgrAYAALQNACCtBgAAtA0AILMGAAC0DQAgtAYAALQNACAQBwAAshsAIBsAALQbACAdAADWGwAgIAAA1xsAICEAAMwbACAiAADVGwAgKgAA2BsAICsAANkbACAsAADAGwAgNAAAtxsAIDUAALkbACA5AAC4GwAgkQYAALQNACCSBgAAtA0AIJMGAAC0DQAgyQYAALQNACAKBwAAshsAIBsAALQbACAeAAC1GwAgNAAAtxsAIDUAALkbACA5AAC4GwAgOgAAthsAIJEGAAC0DQAgoQYAALQNACC5BgAAtA0AIAcHAACyGwAgLgAAvxsAIDQAALcbACCRBgAAtA0AIJIGAAC0DQAgkwYAALQNACChBgAAtA0AIAgHAACyGwAgLgAAvxsAIDQAALcbACA1AAC5GwAgkQYAALQNACCSBgAAtA0AIJMGAAC0DQAgoQYAALQNACANBwAAshsAIBsAALQbACAfAAC7GwAgJAAAvRsAICwAAMAbACAuAAC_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_BgIAAAABwAYCAAAAAcYGAgAAAAHHBgIAAAABzAYBAAAAAc0GAQAAAAHOBgEAAAABzwYCAAAAAdAGAQAAAAHRBgEAAAAB0gZAAAAAAdMGQAAAAAECAAAACwAgXQAA9RsAIAMAAAADACBdAAD1GwAgXgAA-RsAIDkAAAADACAFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEIAAKUTACBDAACnEwAgRAAAqBMAIEUAAKkTACBGAACrEwAgRwAArBMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBMAAC8EwAgTgAAwBMAIE8AAMETACBQAADDEwAgVgAA-RsAIIwGAgC9DQAhjQYBALoNACGjBgEAuQ8AIb8GAgC-DQAhwAYCAL4NACHGBgIAvg0AIccGAgC-DQAhzAYBALkPACHNBgEAuQ8AIc4GAQC5DwAhzwYCAL4NACHQBgEAuQ8AIdEGAQC5DwAh0gZAAOoOACHTBkAAuw0AITcFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEIAAKUTACBDAACnEwAgRAAAqBMAIEUAAKkTACBGAACrEwAgRwAArBMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBMAAC8EwAgTgAAwBMAIE8AAMETACBQAADDEwAgjAYCAL0NACGNBgEAug0AIaMGAQC5DwAhvwYCAL4NACHABgIAvg0AIcYGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhNwUAAKMZACAJAAC1GQAgDAAAtxkAIA4AALYZACARAACkGQAgEwAArxkAIBcAAJ8ZACAYAAChGQAgGwAAohkAIB4AAKAZACAfAACXGQAgIwAAlBkAICQAAK4ZACAoAACrGQAgLAAAmxkAIC4AAKcZACA0AACpGQAgNQAAuBkAIDkAALMZACA6AACoGQAgPAAAkhkAID0AAJMZACA-AAC5GQAgPwAAuhkAIEAAAJ4ZACBCAACWGQAgQwAAmBkAIEQAAJkZACBFAACaGQAgRgAAnBkAIEcAAJ0ZACBIAAClGQAgSQAAphkAIEoAAKoZACBLAACsGQAgTAAArRkAIE0AALAZACBOAACxGQAgTwAAshkAIFAAALQZACCMBgIAAAABjQYBAAAAAaMGAQAAAAG_BgIAAAABwAYCAAAAAcYGAgAAAAHHBgIAAAABzAYBAAAAAc0GAQAAAAHOBgEAAAABzwYCAAAAAdAGAQAAAAHRBgEAAAAB0gZAAAAAAdMGQAAAAAECAAAACwAgXQAA-hsAIAMAAAADACBdAAD6GwAgXgAA_hsAIDkAAAADACAFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQgAApRMAIEMAAKcTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSAAAtBMAIEkAALUTACBKAAC5EwAgSwAAuxMAIEwAALwTACBNAAC_EwAgTgAAwBMAIE8AAMETACBQAADDEwAgVgAA_hsAIIwGAgC9DQAhjQYBALoNACGjBgEAuQ8AIb8GAgC-DQAhwAYCAL4NACHGBgIAvg0AIccGAgC-DQAhzAYBALkPACHNBgEAuQ8AIc4GAQC5DwAhzwYCAL4NACHQBgEAuQ8AIdEGAQC5DwAh0gZAAOoOACHTBkAAuw0AITcFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQgAApRMAIEMAAKcTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSAAAtBMAIEkAALUTACBKAAC5EwAgSwAAuxMAIEwAALwTACBNAAC_EwAgTgAAwBMAIE8AAMETACBQAADDEwAgjAYCAL0NACGNBgEAug0AIaMGAQC5DwAhvwYCAL4NACHABgIAvg0AIcYGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhNwUAAKMZACAJAAC1GQAgDAAAtxkAIA4AALYZACARAACkGQAgEwAArxkAIBcAAJ8ZACAYAAChGQAgGwAAohkAIB4AAKAZACAfAACXGQAgIwAAlBkAICQAAK4ZACAoAACrGQAgLAAAmxkAIC4AAKcZACA0AACpGQAgNQAAuBkAIDkAALMZACA6AACoGQAgPAAAkhkAID0AAJMZACA-AAC5GQAgPwAAuhkAIEAAAJ4ZACBBAACVGQAgQgAAlhkAIEMAAJgZACBEAACZGQAgRQAAmhkAIEYAAJwZACBHAACdGQAgSAAApRkAIEkAAKYZACBKAACqGQAgSwAArBkAIEwAAK0ZACBNAACwGQAgTwAAshkAIFAAALQZACCMBgIAAAABjQYBAAAAAaMGAQAAAAG_BgIAAAABwAYCAAAAAcYGAgAAAAHHBgIAAAABzAYBAAAAAc0GAQAAAAHOBgEAAAABzwYCAAAAAdAGAQAAAAHRBgEAAAAB0gZAAAAAAdMGQAAAAAECAAAACwAgXQAA_xsAIAMAAAADACBdAAD_GwAgXgAAgxwAIDkAAAADACAFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEIAAKUTACBDAACnEwAgRAAAqBMAIEUAAKkTACBGAACrEwAgRwAArBMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBMAAC8EwAgTQAAvxMAIE8AAMETACBQAADDEwAgVgAAgxwAIIwGAgC9DQAhjQYBALoNACGjBgEAuQ8AIb8GAgC-DQAhwAYCAL4NACHGBgIAvg0AIccGAgC-DQAhzAYBALkPACHNBgEAuQ8AIc4GAQC5DwAhzwYCAL4NACHQBgEAuQ8AIdEGAQC5DwAh0gZAAOoOACHTBkAAuw0AITcFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEIAAKUTACBDAACnEwAgRAAAqBMAIEUAAKkTACBGAACrEwAgRwAArBMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBMAAC8EwAgTQAAvxMAIE8AAMETACBQAADDEwAgjAYCAL0NACGNBgEAug0AIaMGAQC5DwAhvwYCAL4NACHABgIAvg0AIcYGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhNwUAAKMZACAJAAC1GQAgDAAAtxkAIA4AALYZACARAACkGQAgEwAArxkAIBcAAJ8ZACAYAAChGQAgGwAAohkAIB4AAKAZACAfAACXGQAgIwAAlBkAICQAAK4ZACAoAACrGQAgLAAAmxkAIC4AAKcZACA0AACpGQAgNQAAuBkAIDkAALMZACA6AACoGQAgPAAAkhkAID0AAJMZACA-AAC5GQAgPwAAuhkAIEAAAJ4ZACBBAACVGQAgQgAAlhkAIEMAAJgZACBEAACZGQAgRQAAmhkAIEYAAJwZACBHAACdGQAgSAAApRkAIEkAAKYZACBKAACqGQAgSwAArBkAIEwAAK0ZACBNAACwGQAgTgAAsRkAIE8AALIZACCMBgIAAAABjQYBAAAAAaMGAQAAAAG_BgIAAAABwAYCAAAAAcYGAgAAAAHHBgIAAAABzAYBAAAAAc0GAQAAAAHOBgEAAAABzwYCAAAAAdAGAQAAAAHRBgEAAAAB0gZAAAAAAdMGQAAAAAECAAAACwAgXQAAhBwAIAMAAAADACBdAACEHAAgXgAAiBwAIDkAAAADACAFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEIAAKUTACBDAACnEwAgRAAAqBMAIEUAAKkTACBGAACrEwAgRwAArBMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBMAAC8EwAgTQAAvxMAIE4AAMATACBPAADBEwAgVgAAiBwAIIwGAgC9DQAhjQYBALoNACGjBgEAuQ8AIb8GAgC-DQAhwAYCAL4NACHGBgIAvg0AIccGAgC-DQAhzAYBALkPACHNBgEAuQ8AIc4GAQC5DwAhzwYCAL4NACHQBgEAuQ8AIdEGAQC5DwAh0gZAAOoOACHTBkAAuw0AITcFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEIAAKUTACBDAACnEwAgRAAAqBMAIEUAAKkTACBGAACrEwAgRwAArBMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBMAAC8EwAgTQAAvxMAIE4AAMATACBPAADBEwAgjAYCAL0NACGNBgEAug0AIaMGAQC5DwAhvwYCAL4NACHABgIAvg0AIcYGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhNwUAAKMZACAJAAC1GQAgDAAAtxkAIA4AALYZACARAACkGQAgEwAArxkAIBcAAJ8ZACAYAAChGQAgGwAAohkAIB4AAKAZACAfAACXGQAgIwAAlBkAICQAAK4ZACAoAACrGQAgLAAAmxkAIC4AAKcZACA0AACpGQAgNQAAuBkAIDkAALMZACA6AACoGQAgPAAAkhkAID0AAJMZACA-AAC5GQAgPwAAuhkAIEAAAJ4ZACBBAACVGQAgQwAAmBkAIEQAAJkZACBFAACaGQAgRgAAnBkAIEcAAJ0ZACBIAAClGQAgSQAAphkAIEoAAKoZACBLAACsGQAgTAAArRkAIE0AALAZACBOAACxGQAgTwAAshkAIFAAALQZACCMBgIAAAABjQYBAAAAAaMGAQAAAAG_BgIAAAABwAYCAAAAAcYGAgAAAAHHBgIAAAABzAYBAAAAAc0GAQAAAAHOBgEAAAABzwYCAAAAAdAGAQAAAAHRBgEAAAAB0gZAAAAAAdMGQAAAAAECAAAACwAgXQAAiRwAIAMAAAADACBdAACJHAAgXgAAjRwAIDkAAAADACAFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEMAAKcTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSAAAtBMAIEkAALUTACBKAAC5EwAgSwAAuxMAIEwAALwTACBNAAC_EwAgTgAAwBMAIE8AAMETACBQAADDEwAgVgAAjRwAIIwGAgC9DQAhjQYBALoNACGjBgEAuQ8AIb8GAgC-DQAhwAYCAL4NACHGBgIAvg0AIccGAgC-DQAhzAYBALkPACHNBgEAuQ8AIc4GAQC5DwAhzwYCAL4NACHQBgEAuQ8AIdEGAQC5DwAh0gZAAOoOACHTBkAAuw0AITcFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEMAAKcTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSAAAtBMAIEkAALUTACBKAAC5EwAgSwAAuxMAIEwAALwTACBNAAC_EwAgTgAAwBMAIE8AAMETACBQAADDEwAgjAYCAL0NACGNBgEAug0AIaMGAQC5DwAhvwYCAL4NACHABgIAvg0AIcYGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhBgQAAJgaACBAAACZGgAgjAYCAAAAAY0GAQAAAAGSBkAAAAABkwZAAAAAAQIAAACPBwAgXQAAjhwAIAMAAAD9AQAgXQAAjhwAIF4AAJIcACAIAAAA_QEAIAQAAN4ZACBAAADfGQAgVgAAkhwAIIwGAgC9DQAhjQYBALoNACGSBkAA6g4AIZMGQAC7DQAhBgQAAN4ZACBAAADfGQAgjAYCAL0NACGNBgEAug0AIZIGQADqDgAhkwZAALsNACE3BQAAoxkAIAkAALUZACAMAAC3GQAgDgAAthkAIBEAAKQZACATAACvGQAgFwAAnxkAIBgAAKEZACAbAACiGQAgHgAAoBkAIB8AAJcZACAjAACUGQAgJAAArhkAICgAAKsZACAsAACbGQAgLgAApxkAIDQAAKkZACA1AAC4GQAgOQAAsxkAIDoAAKgZACA8AACSGQAgPQAAkxkAID4AALkZACA_AAC6GQAgQAAAnhkAIEEAAJUZACBCAACWGQAgQwAAmBkAIEQAAJkZACBFAACaGQAgRgAAnBkAIEcAAJ0ZACBIAAClGQAgSQAAphkAIEoAAKoZACBMAACtGQAgTQAAsBkAIE4AALEZACBPAACyGQAgUAAAtBkAIIwGAgAAAAGNBgEAAAABowYBAAAAAb8GAgAAAAHABgIAAAABxgYCAAAAAccGAgAAAAHMBgEAAAABzQYBAAAAAc4GAQAAAAHPBgIAAAAB0AYBAAAAAdEGAQAAAAHSBkAAAAAB0wZAAAAAAQIAAAALACBdAACTHAAgAwAAAAMAIF0AAJMcACBeAACXHAAgOQAAAAMAIAUAALITACAJAADEEwAgDAAAxhMAIA4AAMUTACARAACzEwAgEwAAvhMAIBcAAK4TACAYAACwEwAgGwAAsRMAIB4AAK8TACAfAACmEwAgIwAAoxMAICQAAL0TACAoAAC6EwAgLAAAqhMAIC4AALYTACA0AAC4EwAgNQAAxxMAIDkAAMITACA6AAC3EwAgPAAAoRMAID0AAKITACA-AADIEwAgPwAAyRMAIEAAAK0TACBBAACkEwAgQgAApRMAIEMAAKcTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSAAAtBMAIEkAALUTACBKAAC5EwAgTAAAvBMAIE0AAL8TACBOAADAEwAgTwAAwRMAIFAAAMMTACBWAACXHAAgjAYCAL0NACGNBgEAug0AIaMGAQC5DwAhvwYCAL4NACHABgIAvg0AIcYGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhNwUAALITACAJAADEEwAgDAAAxhMAIA4AAMUTACARAACzEwAgEwAAvhMAIBcAAK4TACAYAACwEwAgGwAAsRMAIB4AAK8TACAfAACmEwAgIwAAoxMAICQAAL0TACAoAAC6EwAgLAAAqhMAIC4AALYTACA0AAC4EwAgNQAAxxMAIDkAAMITACA6AAC3EwAgPAAAoRMAID0AAKITACA-AADIEwAgPwAAyRMAIEAAAK0TACBBAACkEwAgQgAApRMAIEMAAKcTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSAAAtBMAIEkAALUTACBKAAC5EwAgTAAAvBMAIE0AAL8TACBOAADAEwAgTwAAwRMAIFAAAMMTACCMBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHHBgIAvg0AIcwGAQC5DwAhzQYBALkPACHOBgEAuQ8AIc8GAgC-DQAh0AYBALkPACHRBgEAuQ8AIdIGQADqDgAh0wZAALsNACE3BQAAoxkAIAkAALUZACAMAAC3GQAgDgAAthkAIBEAAKQZACATAACvGQAgFwAAnxkAIBgAAKEZACAbAACiGQAgHgAAoBkAIB8AAJcZACAjAACUGQAgJAAArhkAICgAAKsZACAsAACbGQAgLgAApxkAIDQAAKkZACA1AAC4GQAgOQAAsxkAIDoAAKgZACA8AACSGQAgPQAAkxkAID4AALkZACA_AAC6GQAgQAAAnhkAIEEAAJUZACBCAACWGQAgQwAAmBkAIEUAAJoZACBGAACcGQAgRwAAnRkAIEgAAKUZACBJAACmGQAgSgAAqhkAIEsAAKwZACBMAACtGQAgTQAAsBkAIE4AALEZACBPAACyGQAgUAAAtBkAIIwGAgAAAAGNBgEAAAABowYBAAAAAb8GAgAAAAHABgIAAAABxgYCAAAAAccGAgAAAAHMBgEAAAABzQYBAAAAAc4GAQAAAAHPBgIAAAAB0AYBAAAAAdEGAQAAAAHSBkAAAAAB0wZAAAAAAQIAAAALACBdAACYHAAgAwAAAAMAIF0AAJgcACBeAACcHAAgOQAAAAMAIAUAALITACAJAADEEwAgDAAAxhMAIA4AAMUTACARAACzEwAgEwAAvhMAIBcAAK4TACAYAACwEwAgGwAAsRMAIB4AAK8TACAfAACmEwAgIwAAoxMAICQAAL0TACAoAAC6EwAgLAAAqhMAIC4AALYTACA0AAC4EwAgNQAAxxMAIDkAAMITACA6AAC3EwAgPAAAoRMAID0AAKITACA-AADIEwAgPwAAyRMAIEAAAK0TACBBAACkEwAgQgAApRMAIEMAAKcTACBFAACpEwAgRgAAqxMAIEcAAKwTACBIAAC0EwAgSQAAtRMAIEoAALkTACBLAAC7EwAgTAAAvBMAIE0AAL8TACBOAADAEwAgTwAAwRMAIFAAAMMTACBWAACcHAAgjAYCAL0NACGNBgEAug0AIaMGAQC5DwAhvwYCAL4NACHABgIAvg0AIcYGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhNwUAALITACAJAADEEwAgDAAAxhMAIA4AAMUTACARAACzEwAgEwAAvhMAIBcAAK4TACAYAACwEwAgGwAAsRMAIB4AAK8TACAfAACmEwAgIwAAoxMAICQAAL0TACAoAAC6EwAgLAAAqhMAIC4AALYTACA0AAC4EwAgNQAAxxMAIDkAAMITACA6AAC3EwAgPAAAoRMAID0AAKITACA-AADIEwAgPwAAyRMAIEAAAK0TACBBAACkEwAgQgAApRMAIEMAAKcTACBFAACpEwAgRgAAqxMAIEcAAKwTACBIAAC0EwAgSQAAtRMAIEoAALkTACBLAAC7EwAgTAAAvBMAIE0AAL8TACBOAADAEwAgTwAAwRMAIFAAAMMTACCMBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHHBgIAvg0AIcwGAQC5DwAhzQYBALkPACHOBgEAuQ8AIc8GAgC-DQAh0AYBALkPACHRBgEAuQ8AIdIGQADqDgAh0wZAALsNACE3BQAAoxkAIAkAALUZACAMAAC3GQAgDgAAthkAIBEAAKQZACATAACvGQAgFwAAnxkAIBgAAKEZACAbAACiGQAgHgAAoBkAIB8AAJcZACAjAACUGQAgJAAArhkAICgAAKsZACAsAACbGQAgLgAApxkAIDQAAKkZACA1AAC4GQAgOQAAsxkAIDoAAKgZACA8AACSGQAgPQAAkxkAID4AALkZACA_AAC6GQAgQAAAnhkAIEEAAJUZACBCAACWGQAgQwAAmBkAIEQAAJkZACBFAACaGQAgRgAAnBkAIEcAAJ0ZACBIAAClGQAgSgAAqhkAIEsAAKwZACBMAACtGQAgTQAAsBkAIE4AALEZACBPAACyGQAgUAAAtBkAIIwGAgAAAAGNBgEAAAABowYBAAAAAb8GAgAAAAHABgIAAAABxgYCAAAAAccGAgAAAAHMBgEAAAABzQYBAAAAAc4GAQAAAAHPBgIAAAAB0AYBAAAAAdEGAQAAAAHSBkAAAAAB0wZAAAAAAQIAAAALACBdAACdHAAgAwAAAAMAIF0AAJ0cACBeAAChHAAgOQAAAAMAIAUAALITACAJAADEEwAgDAAAxhMAIA4AAMUTACARAACzEwAgEwAAvhMAIBcAAK4TACAYAACwEwAgGwAAsRMAIB4AAK8TACAfAACmEwAgIwAAoxMAICQAAL0TACAoAAC6EwAgLAAAqhMAIC4AALYTACA0AAC4EwAgNQAAxxMAIDkAAMITACA6AAC3EwAgPAAAoRMAID0AAKITACA-AADIEwAgPwAAyRMAIEAAAK0TACBBAACkEwAgQgAApRMAIEMAAKcTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSAAAtBMAIEoAALkTACBLAAC7EwAgTAAAvBMAIE0AAL8TACBOAADAEwAgTwAAwRMAIFAAAMMTACBWAAChHAAgjAYCAL0NACGNBgEAug0AIaMGAQC5DwAhvwYCAL4NACHABgIAvg0AIcYGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhNwUAALITACAJAADEEwAgDAAAxhMAIA4AAMUTACARAACzEwAgEwAAvhMAIBcAAK4TACAYAACwEwAgGwAAsRMAIB4AAK8TACAfAACmEwAgIwAAoxMAICQAAL0TACAoAAC6EwAgLAAAqhMAIC4AALYTACA0AAC4EwAgNQAAxxMAIDkAAMITACA6AAC3EwAgPAAAoRMAID0AAKITACA-AADIEwAgPwAAyRMAIEAAAK0TACBBAACkEwAgQgAApRMAIEMAAKcTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSAAAtBMAIEoAALkTACBLAAC7EwAgTAAAvBMAIE0AAL8TACBOAADAEwAgTwAAwRMAIFAAAMMTACCMBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHHBgIAvg0AIcwGAQC5DwAhzQYBALkPACHOBgEAuQ8AIc8GAgC-DQAh0AYBALkPACHRBgEAuQ8AIdIGQADqDgAh0wZAALsNACE3BQAAoxkAIAkAALUZACAMAAC3GQAgDgAAthkAIBEAAKQZACATAACvGQAgFwAAnxkAIBgAAKEZACAbAACiGQAgHgAAoBkAIB8AAJcZACAjAACUGQAgJAAArhkAICgAAKsZACAsAACbGQAgLgAApxkAIDQAAKkZACA1AAC4GQAgOQAAsxkAIDoAAKgZACA8AACSGQAgPQAAkxkAID4AALkZACA_AAC6GQAgQAAAnhkAIEEAAJUZACBCAACWGQAgQwAAmBkAIEQAAJkZACBGAACcGQAgRwAAnRkAIEgAAKUZACBJAACmGQAgSgAAqhkAIEsAAKwZACBMAACtGQAgTQAAsBkAIE4AALEZACBPAACyGQAgUAAAtBkAIIwGAgAAAAGNBgEAAAABowYBAAAAAb8GAgAAAAHABgIAAAABxgYCAAAAAccGAgAAAAHMBgEAAAABzQYBAAAAAc4GAQAAAAHPBgIAAAAB0AYBAAAAAdEGAQAAAAHSBkAAAAAB0wZAAAAAAQIAAAALACBdAACiHAAgAwAAAAMAIF0AAKIcACBeAACmHAAgOQAAAAMAIAUAALITACAJAADEEwAgDAAAxhMAIA4AAMUTACARAACzEwAgEwAAvhMAIBcAAK4TACAYAACwEwAgGwAAsRMAIB4AAK8TACAfAACmEwAgIwAAoxMAICQAAL0TACAoAAC6EwAgLAAAqhMAIC4AALYTACA0AAC4EwAgNQAAxxMAIDkAAMITACA6AAC3EwAgPAAAoRMAID0AAKITACA-AADIEwAgPwAAyRMAIEAAAK0TACBBAACkEwAgQgAApRMAIEMAAKcTACBEAACoEwAgRgAAqxMAIEcAAKwTACBIAAC0EwAgSQAAtRMAIEoAALkTACBLAAC7EwAgTAAAvBMAIE0AAL8TACBOAADAEwAgTwAAwRMAIFAAAMMTACBWAACmHAAgjAYCAL0NACGNBgEAug0AIaMGAQC5DwAhvwYCAL4NACHABgIAvg0AIcYGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhNwUAALITACAJAADEEwAgDAAAxhMAIA4AAMUTACARAACzEwAgEwAAvhMAIBcAAK4TACAYAACwEwAgGwAAsRMAIB4AAK8TACAfAACmEwAgIwAAoxMAICQAAL0TACAoAAC6EwAgLAAAqhMAIC4AALYTACA0AAC4EwAgNQAAxxMAIDkAAMITACA6AAC3EwAgPAAAoRMAID0AAKITACA-AADIEwAgPwAAyRMAIEAAAK0TACBBAACkEwAgQgAApRMAIEMAAKcTACBEAACoEwAgRgAAqxMAIEcAAKwTACBIAAC0EwAgSQAAtRMAIEoAALkTACBLAAC7EwAgTAAAvBMAIE0AAL8TACBOAADAEwAgTwAAwRMAIFAAAMMTACCMBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHHBgIAvg0AIcwGAQC5DwAhzQYBALkPACHOBgEAuQ8AIc8GAgC-DQAh0AYBALkPACHRBgEAuQ8AIdIGQADqDgAh0wZAALsNACEJjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGiBgEAAAABowYBAAAAAaQGAQAAAAGmBgAAAKYGAgaMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAAB3wYCAAAAAfwGAgAAAAEOjAYCAAAAAY0GAQAAAAGjBgEAAAABvwYCAAAAAcAGAgAAAAHHBgIAAAABzAYBAAAAAc0GAQAAAAHOBgEAAAABzwYCAAAAAdAGAQAAAAHRBgEAAAAB0gZAAAAAAdMGQAAAAAEOjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAZ8GAgAAAAG-BgEAAAABvwYBAAAAAcAGAQAAAAHBBgEAAAABwgYBAAAAAcMGAQAAAAHEBgEAAAABxQYBAAAAAccGAgAAAAEEjAYCAAAAAY0GAQAAAAGSBkAAAAABkwZAAAAAAQ6MBgIAAAABjQYBAAAAAaMGAQAAAAG_BgIAAAABwAYCAAAAAcYGAgAAAAHMBgEAAAABzQYBAAAAAc4GAQAAAAHPBgIAAAAB0AYBAAAAAdEGAQAAAAHSBkAAAAAB0wZAAAAAAQ6MBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABnwYCAAAAAb4GAQAAAAG_BgEAAAABwAYBAAAAAcEGAQAAAAHCBgEAAAABwwYBAAAAAcQGAQAAAAHFBgEAAAABxgYCAAAAATcFAACjGQAgCQAAtRkAIAwAALcZACAOAAC2GQAgEQAApBkAIBMAAK8ZACAXAACfGQAgGAAAoRkAIBsAAKIZACAeAACgGQAgHwAAlxkAICMAAJQZACAkAACuGQAgKAAAqxkAICwAAJsZACAuAACnGQAgNAAAqRkAIDUAALgZACA5AACzGQAgOgAAqBkAIDwAAJIZACA9AACTGQAgPgAAuRkAID8AALoZACBAAACeGQAgQQAAlRkAIEIAAJYZACBDAACYGQAgRAAAmRkAIEUAAJoZACBHAACdGQAgSAAApRkAIEkAAKYZACBKAACqGQAgSwAArBkAIEwAAK0ZACBNAACwGQAgTgAAsRkAIE8AALIZACBQAAC0GQAgjAYCAAAAAY0GAQAAAAGjBgEAAAABvwYCAAAAAcAGAgAAAAHGBgIAAAABxwYCAAAAAcwGAQAAAAHNBgEAAAABzgYBAAAAAc8GAgAAAAHQBgEAAAAB0QYBAAAAAdIGQAAAAAHTBkAAAAABAgAAAAsAIF0AAK4cACADAAAAAwAgXQAArhwAIF4AALIcACA5AAAAAwAgBQAAshMAIAkAAMQTACAMAADGEwAgDgAAxRMAIBEAALMTACATAAC-EwAgFwAArhMAIBgAALATACAbAACxEwAgHgAArxMAIB8AAKYTACAjAACjEwAgJAAAvRMAICgAALoTACAsAACqEwAgLgAAthMAIDQAALgTACA1AADHEwAgOQAAwhMAIDoAALcTACA8AAChEwAgPQAAohMAID4AAMgTACA_AADJEwAgQAAArRMAIEEAAKQTACBCAAClEwAgQwAApxMAIEQAAKgTACBFAACpEwAgRwAArBMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBMAAC8EwAgTQAAvxMAIE4AAMATACBPAADBEwAgUAAAwxMAIFYAALIcACCMBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHHBgIAvg0AIcwGAQC5DwAhzQYBALkPACHOBgEAuQ8AIc8GAgC-DQAh0AYBALkPACHRBgEAuQ8AIdIGQADqDgAh0wZAALsNACE3BQAAshMAIAkAAMQTACAMAADGEwAgDgAAxRMAIBEAALMTACATAAC-EwAgFwAArhMAIBgAALATACAbAACxEwAgHgAArxMAIB8AAKYTACAjAACjEwAgJAAAvRMAICgAALoTACAsAACqEwAgLgAAthMAIDQAALgTACA1AADHEwAgOQAAwhMAIDoAALcTACA8AAChEwAgPQAAohMAID4AAMgTACA_AADJEwAgQAAArRMAIEEAAKQTACBCAAClEwAgQwAApxMAIEQAAKgTACBFAACpEwAgRwAArBMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBMAAC8EwAgTQAAvxMAIE4AAMATACBPAADBEwAgUAAAwxMAIIwGAgC9DQAhjQYBALoNACGjBgEAuQ8AIb8GAgC-DQAhwAYCAL4NACHGBgIAvg0AIccGAgC-DQAhzAYBALkPACHNBgEAuQ8AIc4GAQC5DwAhzwYCAL4NACHQBgEAuQ8AIdEGAQC5DwAh0gZAAOoOACHTBkAAuw0AITcFAACjGQAgCQAAtRkAIAwAALcZACAOAAC2GQAgEQAApBkAIBMAAK8ZACAXAACfGQAgGAAAoRkAIBsAAKIZACAeAACgGQAgHwAAlxkAICMAAJQZACAkAACuGQAgKAAAqxkAICwAAJsZACAuAACnGQAgNAAAqRkAIDUAALgZACA5AACzGQAgOgAAqBkAIDwAAJIZACA9AACTGQAgPgAAuRkAID8AALoZACBAAACeGQAgQQAAlRkAIEIAAJYZACBDAACYGQAgRAAAmRkAIEUAAJoZACBGAACcGQAgSAAApRkAIEkAAKYZACBKAACqGQAgSwAArBkAIEwAAK0ZACBNAACwGQAgTgAAsRkAIE8AALIZACBQAAC0GQAgjAYCAAAAAY0GAQAAAAGjBgEAAAABvwYCAAAAAcAGAgAAAAHGBgIAAAABxwYCAAAAAcwGAQAAAAHNBgEAAAABzgYBAAAAAc8GAgAAAAHQBgEAAAAB0QYBAAAAAdIGQAAAAAHTBkAAAAABAgAAAAsAIF0AALMcACADAAAAAwAgXQAAsxwAIF4AALccACA5AAAAAwAgBQAAshMAIAkAAMQTACAMAADGEwAgDgAAxRMAIBEAALMTACATAAC-EwAgFwAArhMAIBgAALATACAbAACxEwAgHgAArxMAIB8AAKYTACAjAACjEwAgJAAAvRMAICgAALoTACAsAACqEwAgLgAAthMAIDQAALgTACA1AADHEwAgOQAAwhMAIDoAALcTACA8AAChEwAgPQAAohMAID4AAMgTACA_AADJEwAgQAAArRMAIEEAAKQTACBCAAClEwAgQwAApxMAIEQAAKgTACBFAACpEwAgRgAAqxMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBMAAC8EwAgTQAAvxMAIE4AAMATACBPAADBEwAgUAAAwxMAIFYAALccACCMBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHHBgIAvg0AIcwGAQC5DwAhzQYBALkPACHOBgEAuQ8AIc8GAgC-DQAh0AYBALkPACHRBgEAuQ8AIdIGQADqDgAh0wZAALsNACE3BQAAshMAIAkAAMQTACAMAADGEwAgDgAAxRMAIBEAALMTACATAAC-EwAgFwAArhMAIBgAALATACAbAACxEwAgHgAArxMAIB8AAKYTACAjAACjEwAgJAAAvRMAICgAALoTACAsAACqEwAgLgAAthMAIDQAALgTACA1AADHEwAgOQAAwhMAIDoAALcTACA8AAChEwAgPQAAohMAID4AAMgTACA_AADJEwAgQAAArRMAIEEAAKQTACBCAAClEwAgQwAApxMAIEQAAKgTACBFAACpEwAgRgAAqxMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBMAAC8EwAgTQAAvxMAIE4AAMATACBPAADBEwAgUAAAwxMAIIwGAgC9DQAhjQYBALoNACGjBgEAuQ8AIb8GAgC-DQAhwAYCAL4NACHGBgIAvg0AIccGAgC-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_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHHBgIAvg0AIcwGAQC5DwAhzQYBALkPACHOBgEAuQ8AIc8GAgC-DQAh0AYBALkPACHRBgEAuQ8AIdIGQADqDgAh0wZAALsNACE3BQAAshMAIAkAAMQTACAMAADGEwAgDgAAxRMAIBEAALMTACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEIAAKUTACBDAACnEwAgRAAAqBMAIEUAAKkTACBGAACrEwAgRwAArBMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBMAAC8EwAgTQAAvxMAIE4AAMATACBPAADBEwAgUAAAwxMAIIwGAgC9DQAhjQYBALoNACGjBgEAuQ8AIb8GAgC-DQAhwAYCAL4NACHGBgIAvg0AIccGAgC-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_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_EwAgTgAAwBMAIE8AAMETACBQAADDEwAgVgAAkx0AIIwGAgC9DQAhjQYBALoNACGjBgEAuQ8AIb8GAgC-DQAhwAYCAL4NACHGBgIAvg0AIccGAgC-DQAhzAYBALkPACHNBgEAuQ8AIc4GAQC5DwAhzwYCAL4NACHQBgEAuQ8AIdEGAQC5DwAh0gZAAOoOACHTBkAAuw0AITcFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICQAAL0TACAoAAC6EwAgLAAAqhMAIC4AALYTACA0AAC4EwAgNQAAxxMAIDkAAMITACA6AAC3EwAgPAAAoRMAID0AAKITACA-AADIEwAgPwAAyRMAIEAAAK0TACBBAACkEwAgQgAApRMAIEMAAKcTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSAAAtBMAIEkAALUTACBKAAC5EwAgSwAAuxMAIEwAALwTACBNAAC_EwAgTgAAwBMAIE8AAMETACBQAADDEwAgjAYCAL0NACGNBgEAug0AIaMGAQC5DwAhvwYCAL4NACHABgIAvg0AIcYGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhBYwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAHJBgIAAAABCIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGyBgIAAAAByAYCAAAAAckGAgAAAAHLBhAAAAABBYwGAgAAAAGNBgEAAAABkgZAAAAAAZMGQAAAAAGhBiAAAAABB4wGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGfBgIAAAABtgYBAAAAAbgGAQAAAAEFjAYCAAAAAY0GAQAAAAGSBkAAAAABkwZAAAAAAaEGIAAAAAEHjAYCAAAAAY0GAQAAAAGSBkAAAAABkwZAAAAAAaEGIAAAAAGoBgEAAAABuQYBAAAAAQqMBgIAAAABkgZAAAAAAZMGQAAAAAGuBgIAAAABrwYCAAAAAbIGAgAAAAG1BgIAAAAB1QYAAADVBgLWBgEAAAAB1wYBAAAAATcFAACjGQAgCQAAtRkAIAwAALcZACARAACkGQAgEwAArxkAIBcAAJ8ZACAYAAChGQAgGwAAohkAIB4AAKAZACAfAACXGQAgIwAAlBkAICQAAK4ZACAoAACrGQAgLAAAmxkAIC4AAKcZACA0AACpGQAgNQAAuBkAIDkAALMZACA6AACoGQAgPAAAkhkAID0AAJMZACA-AAC5GQAgPwAAuhkAIEAAAJ4ZACBBAACVGQAgQgAAlhkAIEMAAJgZACBEAACZGQAgRQAAmhkAIEYAAJwZACBHAACdGQAgSAAApRkAIEkAAKYZACBKAACqGQAgSwAArBkAIEwAAK0ZACBNAACwGQAgTgAAsRkAIE8AALIZACBQAAC0GQAgjAYCAAAAAY0GAQAAAAGjBgEAAAABvwYCAAAAAcAGAgAAAAHGBgIAAAABxwYCAAAAAcwGAQAAAAHNBgEAAAABzgYBAAAAAc8GAgAAAAHQBgEAAAAB0QYBAAAAAdIGQAAAAAHTBkAAAAABAgAAAAsAIF0AAJsdACADAAAAAwAgXQAAmx0AIF4AAJ8dACA5AAAAAwAgBQAAshMAIAkAAMQTACAMAADGEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEIAAKUTACBDAACnEwAgRAAAqBMAIEUAAKkTACBGAACrEwAgRwAArBMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBMAAC8EwAgTQAAvxMAIE4AAMATACBPAADBEwAgUAAAwxMAIFYAAJ8dACCMBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHHBgIAvg0AIcwGAQC5DwAhzQYBALkPACHOBgEAuQ8AIc8GAgC-DQAh0AYBALkPACHRBgEAuQ8AIdIGQADqDgAh0wZAALsNACE3BQAAshMAIAkAAMQTACAMAADGEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEIAAKUTACBDAACnEwAgRAAAqBMAIEUAAKkTACBGAACrEwAgRwAArBMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBMAAC8EwAgTQAAvxMAIE4AAMATACBPAADBEwAgUAAAwxMAIIwGAgC9DQAhjQYBALoNACGjBgEAuQ8AIb8GAgC-DQAhwAYCAL4NACHGBgIAvg0AIccGAgC-DQAhzAYBALkPACHNBgEAuQ8AIc4GAQC5DwAhzwYCAL4NACHQBgEAuQ8AIdEGAQC5DwAh0gZAAOoOACHTBkAAuw0AIQaMBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaEGIAAAAAEGjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAacGAgAAAAH8BgIAAAABBYwGAgAAAAGNBgEAAAABkgZAAAAAAZMGQAAAAAGhBiAAAAABCgcAANoUACAIAACsFAAgDAAArhQAIIwGAgAAAAGNBgEAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABoQYgAAAAAd8GAgAAAAECAAAAIAAgXQAAox0AIAMAAAAeACBdAACjHQAgXgAApx0AIAwAAAAeACAHAADYFAAgCAAAgBQAIAwAAIIUACBWAACnHQAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaEGIACrEAAh3wYCAL4NACEKBwAA2BQAIAgAAIAUACAMAACCFAAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaEGIACrEAAh3wYCAL4NACEGjAYCAAAAAZIGQAAAAAGTBkAAAAABpwYCAAAAAd8GAgAAAAH8BgIAAAABCAcAAJIbACAJAADdFAAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGhBiAAAAABAgAAANkCACBdAACpHQAgNwUAAKMZACAMAAC3GQAgDgAAthkAIBEAAKQZACATAACvGQAgFwAAnxkAIBgAAKEZACAbAACiGQAgHgAAoBkAIB8AAJcZACAjAACUGQAgJAAArhkAICgAAKsZACAsAACbGQAgLgAApxkAIDQAAKkZACA1AAC4GQAgOQAAsxkAIDoAAKgZACA8AACSGQAgPQAAkxkAID4AALkZACA_AAC6GQAgQAAAnhkAIEEAAJUZACBCAACWGQAgQwAAmBkAIEQAAJkZACBFAACaGQAgRgAAnBkAIEcAAJ0ZACBIAAClGQAgSQAAphkAIEoAAKoZACBLAACsGQAgTAAArRkAIE0AALAZACBOAACxGQAgTwAAshkAIFAAALQZACCMBgIAAAABjQYBAAAAAaMGAQAAAAG_BgIAAAABwAYCAAAAAcYGAgAAAAHHBgIAAAABzAYBAAAAAc0GAQAAAAHOBgEAAAABzwYCAAAAAdAGAQAAAAHRBgEAAAAB0gZAAAAAAdMGQAAAAAECAAAACwAgXQAAqx0AIAgHAACSGwAgDgAA3BQAIIwGAgAAAAGNBgEAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABoQYgAAAAAQIAAADZAgAgXQAArR0AIBMFAADAGgAgPAEAAAABPQEAAAABjAYCAAAAAZIGQAAAAAGTBkAAAAABowYBAAAAAcQGAQAAAAHQBgEAAAAB0QYBAAAAAeAGAQAAAAHhBgEAAAAB4gYBAAAAAeMGQAAAAAHkBgEAAAAB5QYBAAAAAeYGAQAAAAHnBgEAAAAB6AYBAAAAAQIAAADFBgAgXQAArx0AIAmMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAAB_AYCAAAAAf0GIAAAAAH-BiAAAAAB_wZAAAAAAYAHQAAAAAEDAAAAAwAgXQAAqx0AIF4AALQdACA5AAAAAwAgBQAAshMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEIAAKUTACBDAACnEwAgRAAAqBMAIEUAAKkTACBGAACrEwAgRwAArBMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBMAAC8EwAgTQAAvxMAIE4AAMATACBPAADBEwAgUAAAwxMAIFYAALQdACCMBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHHBgIAvg0AIcwGAQC5DwAhzQYBALkPACHOBgEAuQ8AIc8GAgC-DQAh0AYBALkPACHRBgEAuQ8AIdIGQADqDgAh0wZAALsNACE3BQAAshMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEIAAKUTACBDAACnEwAgRAAAqBMAIEUAAKkTACBGAACrEwAgRwAArBMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBMAAC8EwAgTQAAvxMAIE4AAMATACBPAADBEwAgUAAAwxMAIIwGAgC9DQAhjQYBALoNACGjBgEAuQ8AIb8GAgC-DQAhwAYCAL4NACHGBgIAvg0AIccGAgC-DQAhzAYBALkPACHNBgEAuQ8AIc4GAQC5DwAhzwYCAL4NACHQBgEAuQ8AIdEGAQC5DwAh0gZAAOoOACHTBkAAuw0AIQMAAAAbACBdAACtHQAgXgAAtx0AIAoAAAAbACAHAACRGwAgDgAAxRQAIFYAALcdACCMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhoQYgAKsQACEIBwAAkRsAIA4AAMUUACCMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhoQYgAKsQACEDAAAAEQAgXQAArx0AIF4AALodACAVAAAAEQAgBQAArBoAIDwBALkPACE9AQC5DwAhVgAAuh0AIIwGAgC9DQAhkgZAALsNACGTBkAAuw0AIaMGAQC5DwAhxAYBALkPACHQBgEAuQ8AIdEGAQC5DwAh4AYBALoNACHhBgEAuQ8AIeIGAQC6DQAh4wZAAOoOACHkBgEAug0AIeUGAQC6DQAh5gYBALkPACHnBgEAuQ8AIegGAQC5DwAhEwUAAKwaACA8AQC5DwAhPQEAuQ8AIYwGAgC9DQAhkgZAALsNACGTBkAAuw0AIaMGAQC5DwAhxAYBALkPACHQBgEAuQ8AIdEGAQC5DwAh4AYBALoNACHhBgEAuQ8AIeIGAQC6DQAh4wZAAOoOACHkBgEAug0AIeUGAQC6DQAh5gYBALkPACHnBgEAuQ8AIegGAQC5DwAhBowGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGnBgIAAAAB3wYCAAAAATcFAACjGQAgCQAAtRkAIA4AALYZACARAACkGQAgEwAArxkAIBcAAJ8ZACAYAAChGQAgGwAAohkAIB4AAKAZACAfAACXGQAgIwAAlBkAICQAAK4ZACAoAACrGQAgLAAAmxkAIC4AAKcZACA0AACpGQAgNQAAuBkAIDkAALMZACA6AACoGQAgPAAAkhkAID0AAJMZACA-AAC5GQAgPwAAuhkAIEAAAJ4ZACBBAACVGQAgQgAAlhkAIEMAAJgZACBEAACZGQAgRQAAmhkAIEYAAJwZACBHAACdGQAgSAAApRkAIEkAAKYZACBKAACqGQAgSwAArBkAIEwAAK0ZACBNAACwGQAgTgAAsRkAIE8AALIZACBQAAC0GQAgjAYCAAAAAY0GAQAAAAGjBgEAAAABvwYCAAAAAcAGAgAAAAHGBgIAAAABxwYCAAAAAcwGAQAAAAHNBgEAAAABzgYBAAAAAc8GAgAAAAHQBgEAAAAB0QYBAAAAAdIGQAAAAAHTBkAAAAABAgAAAAsAIF0AALwdACADAAAAAwAgXQAAvB0AIF4AAMAdACA5AAAAAwAgBQAAshMAIAkAAMQTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEIAAKUTACBDAACnEwAgRAAAqBMAIEUAAKkTACBGAACrEwAgRwAArBMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBMAAC8EwAgTQAAvxMAIE4AAMATACBPAADBEwAgUAAAwxMAIFYAAMAdACCMBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHHBgIAvg0AIcwGAQC5DwAhzQYBALkPACHOBgEAuQ8AIc8GAgC-DQAh0AYBALkPACHRBgEAuQ8AIdIGQADqDgAh0wZAALsNACE3BQAAshMAIAkAAMQTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEIAAKUTACBDAACnEwAgRAAAqBMAIEUAAKkTACBGAACrEwAgRwAArBMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBMAAC8EwAgTQAAvxMAIE4AAMATACBPAADBEwAgUAAAwxMAIIwGAgC9DQAhjQYBALoNACGjBgEAuQ8AIb8GAgC-DQAhwAYCAL4NACHGBgIAvg0AIccGAgC-DQAhzAYBALkPACHNBgEAuQ8AIc4GAQC5DwAhzwYCAL4NACHQBgEAuQ8AIdEGAQC5DwAh0gZAAOoOACHTBkAAuw0AIQmMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAAB-wYCAAAAAf0GIAAAAAH-BiAAAAAB_wZAAAAAAYAHQAAAAAEDAAAAGwAgXQAAqR0AIF4AAMQdACAKAAAAGwAgBwAAkRsAIAkAAMYUACBWAADEHQAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaEGIACrEAAhCAcAAJEbACAJAADGFAAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaEGIACrEAAhBowGAgAAAAGNBgEAAAABkgZAAAAAAZMGQAAAAAGhBiAAAAAB3wYCAAAAAQoHAADaFAAgCAAArBQAIAkAAK0UACCMBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaEGIAAAAAHfBgIAAAABAgAAACAAIF0AAMYdACALBgAApxQAIAcAAKkUACAIAACoFAAgCwAAuRQAIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGnBgIAAAAB3wYCAAAAAfwGAgAAAAECAAAAGQAgXQAAyB0AIAMAAAAeACBdAADGHQAgXgAAzB0AIAwAAAAeACAHAADYFAAgCAAAgBQAIAkAAIEUACBWAADMHQAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaEGIACrEAAh3wYCAL4NACEKBwAA2BQAIAgAAIAUACAJAACBFAAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaEGIACrEAAh3wYCAL4NACEDAAAAFwAgXQAAyB0AIF4AAM8dACANAAAAFwAgBgAAmRQAIAcAAJsUACAIAACaFAAgCwAAtxQAIFYAAM8dACCMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIacGAgC9DQAh3wYCAL4NACH8BgIAvg0AIQsGAACZFAAgBwAAmxQAIAgAAJoUACALAAC3FAAgjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGnBgIAvQ0AId8GAgC-DQAh_AYCAL4NACEJjAYCAAAAAZIGQAAAAAGTBkAAAAAB-wYCAAAAAfwGAgAAAAH9BiAAAAAB_gYgAAAAAf8GQAAAAAGAB0AAAAABCowGAgAAAAGSBkAAAAABkwZAAAAAAawGQAAAAAGuBgIAAAABrwYCAAAAAbEGAgAAAAGzBgIAAAABtQYCAAAAAb0GAgAAAAEGjAYCAAAAAZIGQAAAAAGTBkAAAAABpgYAAAC9BgKqBgIAAAABuwYCAAAAAQaMBgIAAAABkgZAAAAAAZMGQAAAAAGpBgIAAAABqgYCAAAAAasGEAAAAAEDAAAA_QEAIF0AALgcACBeAADWHQAgCAAAAP0BACADAADdGQAgQAAA3xkAIFYAANYdACCMBgIAvQ0AIY0GAQC6DQAhkgZAAOoOACGTBkAAuw0AIQYDAADdGQAgQAAA3xkAIIwGAgC9DQAhjQYBALoNACGSBkAA6g4AIZMGQAC7DQAhAwAAAAUAIF0AALocACBeAADZHQAgCQAAAAUAID0AAPQaACBAAACBGgAgVgAA2R0AIIwGAgC9DQAhjQYBALoNACGSBkAA6g4AIZMGQAC7DQAhvwYCAL0NACEHPQAA9BoAIEAAAIEaACCMBgIAvQ0AIY0GAQC6DQAhkgZAAOoOACGTBkAAuw0AIb8GAgC9DQAhNwUAAKMZACAJAAC1GQAgDAAAtxkAIA4AALYZACARAACkGQAgEwAArxkAIBcAAJ8ZACAYAAChGQAgGwAAohkAIB4AAKAZACAfAACXGQAgIwAAlBkAICQAAK4ZACAoAACrGQAgLAAAmxkAIC4AAKcZACA0AACpGQAgNQAAuBkAIDkAALMZACA6AACoGQAgPAAAkhkAID0AAJMZACA-AAC5GQAgPwAAuhkAIEAAAJ4ZACBBAACVGQAgQgAAlhkAIEMAAJgZACBEAACZGQAgRQAAmhkAIEYAAJwZACBHAACdGQAgSAAApRkAIEkAAKYZACBKAACqGQAgSwAArBkAIE0AALAZACBOAACxGQAgTwAAshkAIFAAALQZACCMBgIAAAABjQYBAAAAAaMGAQAAAAG_BgIAAAABwAYCAAAAAcYGAgAAAAHHBgIAAAABzAYBAAAAAc0GAQAAAAHOBgEAAAABzwYCAAAAAdAGAQAAAAHRBgEAAAAB0gZAAAAAAdMGQAAAAAECAAAACwAgXQAA2h0AIAiMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABsgYCAAAAAckGAgAAAAHKBgIAAAABywYQAAAAAQMAAAADACBdAADaHQAgXgAA3x0AIDkAAAADACAFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEIAAKUTACBDAACnEwAgRAAAqBMAIEUAAKkTACBGAACrEwAgRwAArBMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBNAAC_EwAgTgAAwBMAIE8AAMETACBQAADDEwAgVgAA3x0AIIwGAgC9DQAhjQYBALoNACGjBgEAuQ8AIb8GAgC-DQAhwAYCAL4NACHGBgIAvg0AIccGAgC-DQAhzAYBALkPACHNBgEAuQ8AIc4GAQC5DwAhzwYCAL4NACHQBgEAuQ8AIdEGAQC5DwAh0gZAAOoOACHTBkAAuw0AITcFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEIAAKUTACBDAACnEwAgRAAAqBMAIEUAAKkTACBGAACrEwAgRwAArBMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBNAAC_EwAgTgAAwBMAIE8AAMETACBQAADDEwAgjAYCAL0NACGNBgEAug0AIaMGAQC5DwAhvwYCAL4NACHABgIAvg0AIcYGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhDwcAAJ4QACAbAAChEAAgHwAAnxAAICwAAKAQACAuAACiEAAgNAAApBAAIDkAAKUQACCMBgIAAAABjQYBAAAAAY4GQAAAAAGPBkAAAAABkAYgAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAQIAAAC2AgAgXQAA4B0AIAMAAAC0AgAgXQAA4B0AIF4AAOQdACARAAAAtAIAIAcAAL8NACAbAADCDQAgHwAAwA0AICwAAMENACAuAADDDQAgNAAAxQ0AIDkAAMYNACBWAADkHQAgjAYCAL0NACGNBgEAug0AIY4GQAC7DQAhjwZAALsNACGQBiAAvA0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIQ8HAAC_DQAgGwAAwg0AIB8AAMANACAsAADBDQAgLgAAww0AIDQAAMUNACA5AADGDQAgjAYCAL0NACGNBgEAug0AIY4GQAC7DQAhjwZAALsNACGQBiAAvA0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIREGAADeEQAgDwAA3xEAIBEAAOARACAWAADiEQAgGgAA4xEAIDQAAOURACA7AADkEQAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGiBgEAAAABowYBAAAAAaQGAQAAAAGmBgAAAKYGAqcGAgAAAAECAAAAFQAgXQAA5R0AIAMAAAATACBdAADlHQAgXgAA6R0AIBMAAAATACAGAAC4EAAgDwAAuRAAIBEAALoQACAWAAC8EAAgGgAAvRAAIDQAAL8QACA7AAC-EAAgVgAA6R0AIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGiBgEAug0AIaMGAQC5DwAhpAYBALoNACGmBgAAtxCmBiKnBgIAvg0AIREGAAC4EAAgDwAAuRAAIBEAALoQACAWAAC8EAAgGgAAvRAAIDQAAL8QACA7AAC-EAAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaIGAQC6DQAhowYBALkPACGkBgEAug0AIaYGAAC3EKYGIqcGAgC-DQAhNwUAAKMZACAJAAC1GQAgDAAAtxkAIA4AALYZACARAACkGQAgEwAArxkAIBcAAJ8ZACAYAAChGQAgGwAAohkAIB4AAKAZACAfAACXGQAgIwAAlBkAICQAAK4ZACAoAACrGQAgLAAAmxkAIC4AAKcZACA0AACpGQAgNQAAuBkAIDkAALMZACA6AACoGQAgPAAAkhkAID0AAJMZACA-AAC5GQAgPwAAuhkAIEAAAJ4ZACBBAACVGQAgQgAAlhkAIEMAAJgZACBEAACZGQAgRQAAmhkAIEYAAJwZACBHAACdGQAgSAAApRkAIEkAAKYZACBKAACqGQAgSwAArBkAIEwAAK0ZACBNAACwGQAgTgAAsRkAIFAAALQZACCMBgIAAAABjQYBAAAAAaMGAQAAAAG_BgIAAAABwAYCAAAAAcYGAgAAAAHHBgIAAAABzAYBAAAAAc0GAQAAAAHOBgEAAAABzwYCAAAAAdAGAQAAAAHRBgEAAAAB0gZAAAAAAdMGQAAAAAECAAAACwAgXQAA6h0AIAeMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABrgYCAAAAAbIGAgAAAAG1BgIAAAABNwUAAKMZACAJAAC1GQAgDAAAtxkAIA4AALYZACARAACkGQAgEwAArxkAIBcAAJ8ZACAYAAChGQAgGwAAohkAIB8AAJcZACAjAACUGQAgJAAArhkAICgAAKsZACAsAACbGQAgLgAApxkAIDQAAKkZACA1AAC4GQAgOQAAsxkAIDoAAKgZACA8AACSGQAgPQAAkxkAID4AALkZACA_AAC6GQAgQAAAnhkAIEEAAJUZACBCAACWGQAgQwAAmBkAIEQAAJkZACBFAACaGQAgRgAAnBkAIEcAAJ0ZACBIAAClGQAgSQAAphkAIEoAAKoZACBLAACsGQAgTAAArRkAIE0AALAZACBOAACxGQAgTwAAshkAIFAAALQZACCMBgIAAAABjQYBAAAAAaMGAQAAAAG_BgIAAAABwAYCAAAAAcYGAgAAAAHHBgIAAAABzAYBAAAAAc0GAQAAAAHOBgEAAAABzwYCAAAAAdAGAQAAAAHRBgEAAAAB0gZAAAAAAdMGQAAAAAECAAAACwAgXQAA7R0AIAoHAACxGwAgHwAAzBUAICMAAM4VACAkAADPFQAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGhBiAAAAABAgAAAAEAIF0AAO8dACADAAAAAwAgXQAA7R0AIF4AAPMdACA5AAAAAwAgBQAAshMAIAkAAMQTACAMAADGEwAgDgAAxRMAIBEAALMTACATAAC-EwAgFwAArhMAIBgAALATACAbAACxEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEIAAKUTACBDAACnEwAgRAAAqBMAIEUAAKkTACBGAACrEwAgRwAArBMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBMAAC8EwAgTQAAvxMAIE4AAMATACBPAADBEwAgUAAAwxMAIFYAAPMdACCMBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHHBgIAvg0AIcwGAQC5DwAhzQYBALkPACHOBgEAuQ8AIc8GAgC-DQAh0AYBALkPACHRBgEAuQ8AIdIGQADqDgAh0wZAALsNACE3BQAAshMAIAkAAMQTACAMAADGEwAgDgAAxRMAIBEAALMTACATAAC-EwAgFwAArhMAIBgAALATACAbAACxEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEIAAKUTACBDAACnEwAgRAAAqBMAIEUAAKkTACBGAACrEwAgRwAArBMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBMAAC8EwAgTQAAvxMAIE4AAMATACBPAADBEwAgUAAAwxMAIIwGAgC9DQAhjQYBALoNACGjBgEAuQ8AIb8GAgC-DQAhwAYCAL4NACHGBgIAvg0AIccGAgC-DQAhzAYBALkPACHNBgEAuQ8AIc4GAQC5DwAhzwYCAL4NACHQBgEAuQ8AIdEGAQC5DwAh0gZAAOoOACHTBkAAuw0AIQMAAADMAgAgXQAA7x0AIF4AAPYdACAMAAAAzAIAIAcAALAbACAfAACYFQAgIwAAmhUAICQAAJsVACBWAAD2HQAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaEGIACrEAAhCgcAALAbACAfAACYFQAgIwAAmhUAICQAAJsVACCMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhoQYgAKsQACEFjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAcoGAgAAAAEQBwAAww8AIBUAAMEPACAhAACREAAgKAAAxg8AIC0AAMIPACA0AADFDwAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaYGAAAA2wYCqgYCAAAAAawGQAAAAAGuBgIAAAABsgYCAAAAAdkGAgAAAAECAAAAlwEAIF0AAPgdACADAAAAlQEAIF0AAPgdACBeAAD8HQAgEgAAAJUBACAHAACVDwAgFQAAkw8AICEAAI8QACAoAACYDwAgLQAAlA8AIDQAAJcPACBWAAD8HQAgjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGmBgAAkQ_bBiKqBgIAvQ0AIawGQAC7DQAhrgYCAL0NACGyBgIAvQ0AIdkGAgC9DQAhEAcAAJUPACAVAACTDwAgIQAAjxAAICgAAJgPACAtAACUDwAgNAAAlw8AIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhpgYAAJEP2wYiqgYCAL0NACGsBkAAuw0AIa4GAgC9DQAhsgYCAL0NACHZBgIAvQ0AIQiMBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaYGAAAAvQYCrAZAAAAAAd4GAgAAAAENjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGsBkAAAAABrQYQAAAAAa4GAgAAAAGwBgIAAAABsQYCAAAAAbIGAgAAAAGzBgIAAAABtAYCAAAAAQqMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABrgYCAAAAAbIGAgAAAAG1BgIAAAAB1QYAAADVBgLWBgEAAAAB1wYBAAAAAQqMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABrAZAAAAAAa4GAgAAAAGxBgIAAAABswYCAAAAAbUGAgAAAAG9BgIAAAABAwAAAAMAIF0AAOodACBeAACDHgAgOQAAAAMAIAUAALITACAJAADEEwAgDAAAxhMAIA4AAMUTACARAACzEwAgEwAAvhMAIBcAAK4TACAYAACwEwAgGwAAsRMAIB4AAK8TACAfAACmEwAgIwAAoxMAICQAAL0TACAoAAC6EwAgLAAAqhMAIC4AALYTACA0AAC4EwAgNQAAxxMAIDkAAMITACA6AAC3EwAgPAAAoRMAID0AAKITACA-AADIEwAgPwAAyRMAIEAAAK0TACBBAACkEwAgQgAApRMAIEMAAKcTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSAAAtBMAIEkAALUTACBKAAC5EwAgSwAAuxMAIEwAALwTACBNAAC_EwAgTgAAwBMAIFAAAMMTACBWAACDHgAgjAYCAL0NACGNBgEAug0AIaMGAQC5DwAhvwYCAL4NACHABgIAvg0AIcYGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhNwUAALITACAJAADEEwAgDAAAxhMAIA4AAMUTACARAACzEwAgEwAAvhMAIBcAAK4TACAYAACwEwAgGwAAsRMAIB4AAK8TACAfAACmEwAgIwAAoxMAICQAAL0TACAoAAC6EwAgLAAAqhMAIC4AALYTACA0AAC4EwAgNQAAxxMAIDkAAMITACA6AAC3EwAgPAAAoRMAID0AAKITACA-AADIEwAgPwAAyRMAIEAAAK0TACBBAACkEwAgQgAApRMAIEMAAKcTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSAAAtBMAIEkAALUTACBKAAC5EwAgSwAAuxMAIEwAALwTACBNAAC_EwAgTgAAwBMAIFAAAMMTACCMBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHHBgIAvg0AIcwGAQC5DwAhzQYBALkPACHOBgEAuQ8AIc8GAgC-DQAh0AYBALkPACHRBgEAuQ8AIdIGQADqDgAh0wZAALsNACERBgAA3hEAIA8AAN8RACARAADgEQAgFQAA4REAIBYAAOIRACA0AADlEQAgOwAA5BEAIIwGAgAAAAGNBgEAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABogYBAAAAAaMGAQAAAAGkBgEAAAABpgYAAACmBgKnBgIAAAABAgAAABUAIF0AAIQeACADAAAAEwAgXQAAhB4AIF4AAIgeACATAAAAEwAgBgAAuBAAIA8AALkQACARAAC6EAAgFQAAuxAAIBYAALwQACA0AAC_EAAgOwAAvhAAIFYAAIgeACCMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhogYBALoNACGjBgEAuQ8AIaQGAQC6DQAhpgYAALcQpgYipwYCAL4NACERBgAAuBAAIA8AALkQACARAAC6EAAgFQAAuxAAIBYAALwQACA0AAC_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_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHHBgIAvg0AIcwGAQC5DwAhzQYBALkPACHOBgEAuQ8AIc8GAgC-DQAh0AYBALkPACHRBgEAuQ8AIdIGQADqDgAh0wZAALsNACE3CQAAtRkAIAwAALcZACAOAAC2GQAgEQAApBkAIBMAAK8ZACAXAACfGQAgGAAAoRkAIBsAAKIZACAeAACgGQAgHwAAlxkAICMAAJQZACAkAACuGQAgKAAAqxkAICwAAJsZACAuAACnGQAgNAAAqRkAIDUAALgZACA5AACzGQAgOgAAqBkAIDwAAJIZACA9AACTGQAgPgAAuRkAID8AALoZACBAAACeGQAgQQAAlRkAIEIAAJYZACBDAACYGQAgRAAAmRkAIEUAAJoZACBGAACcGQAgRwAAnRkAIEgAAKUZACBJAACmGQAgSgAAqhkAIEsAAKwZACBMAACtGQAgTQAAsBkAIE4AALEZACBPAACyGQAgUAAAtBkAIIwGAgAAAAGNBgEAAAABowYBAAAAAb8GAgAAAAHABgIAAAABxgYCAAAAAccGAgAAAAHMBgEAAAABzQYBAAAAAc4GAQAAAAHPBgIAAAAB0AYBAAAAAdEGAQAAAAHSBkAAAAAB0wZAAAAAAQIAAAALACBdAACVHgAgEwkAAMEaACA8AQAAAAE9AQAAAAGMBgIAAAABkgZAAAAAAZMGQAAAAAGjBgEAAAABxAYBAAAAAdAGAQAAAAHRBgEAAAAB4AYBAAAAAeEGAQAAAAHiBgEAAAAB4wZAAAAAAeQGAQAAAAHlBgEAAAAB5gYBAAAAAecGAQAAAAHoBgEAAAABAgAAAMUGACBdAACXHgAgBowGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGgBgIAAAABoQYgAAAAATcFAACjGQAgCQAAtRkAIAwAALcZACAOAAC2GQAgEQAApBkAIBMAAK8ZACAXAACfGQAgGAAAoRkAIBsAAKIZACAeAACgGQAgHwAAlxkAICMAAJQZACAkAACuGQAgKAAAqxkAICwAAJsZACAuAACnGQAgNAAAqRkAIDUAALgZACA5AACzGQAgOgAAqBkAIDwAAJIZACA9AACTGQAgPgAAuRkAID8AALoZACBBAACVGQAgQgAAlhkAIEMAAJgZACBEAACZGQAgRQAAmhkAIEYAAJwZACBHAACdGQAgSAAApRkAIEkAAKYZACBKAACqGQAgSwAArBkAIEwAAK0ZACBNAACwGQAgTgAAsRkAIE8AALIZACBQAAC0GQAgjAYCAAAAAY0GAQAAAAGjBgEAAAABvwYCAAAAAcAGAgAAAAHGBgIAAAABxwYCAAAAAcwGAQAAAAHNBgEAAAABzgYBAAAAAc8GAgAAAAHQBgEAAAAB0QYBAAAAAdIGQAAAAAHTBkAAAAABAgAAAAsAIF0AAJoeACAGAwAAlxoAIAQAAJgaACCMBgIAAAABjQYBAAAAAZIGQAAAAAGTBkAAAAABAgAAAI8HACBdAACcHgAgBwQAAJUaACA9AAD1GgAgjAYCAAAAAY0GAQAAAAGSBkAAAAABkwZAAAAAAb8GAgAAAAECAAAACAAgXQAAnh4AIAsHAACTEQAgEAAAuRgAIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGfBgIAAAABxAYBAAAAAc4GAQAAAAH0BgEAAAAB9QYBAAAAAQIAAACaAgAgXQAAoB4AIAMAAABIACBdAACgHgAgXgAApB4AIA0AAABIACAHAACBEQAgEAAAtxgAIFYAAKQeACCMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIZ8GAgC9DQAhxAYBALoNACHOBgEAug0AIfQGAQC5DwAh9QYBALkPACELBwAAgREAIBAAALcYACCMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIZ8GAgC9DQAhxAYBALoNACHOBgEAug0AIfQGAQC5DwAh9QYBALkPACEFjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAboGAgAAAAEJjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaYGAAAA2wYCrAZAAAAAAa4GAgAAAAGyBgIAAAAB2QYCAAAAARIHAACADgAgGgAA_Q0AIBwAAP4NACAtAAD8DQAgMAAA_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_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHHBgIAvg0AIcwGAQC5DwAhzQYBALkPACHOBgEAuQ8AIc8GAgC-DQAh0AYBALkPACHRBgEAuQ8AIdIGQADqDgAh0wZAALsNACEDAAAA_QEAIF0AAJweACBeAAC4HgAgCAAAAP0BACADAADdGQAgBAAA3hkAIFYAALgeACCMBgIAvQ0AIY0GAQC6DQAhkgZAAOoOACGTBkAAuw0AIQYDAADdGQAgBAAA3hkAIIwGAgC9DQAhjQYBALoNACGSBkAA6g4AIZMGQAC7DQAhAwAAAAUAIF0AAJ4eACBeAAC7HgAgCQAAAAUAIAQAAIAaACA9AAD0GgAgVgAAux4AIIwGAgC9DQAhjQYBALoNACGSBkAA6g4AIZMGQAC7DQAhvwYCAL0NACEHBAAAgBoAID0AAPQaACCMBgIAvQ0AIY0GAQC6DQAhkgZAAOoOACGTBkAAuw0AIb8GAgC9DQAhNwUAAKMZACAJAAC1GQAgDAAAtxkAIA4AALYZACARAACkGQAgEwAArxkAIBcAAJ8ZACAYAAChGQAgGwAAohkAIB4AAKAZACAfAACXGQAgIwAAlBkAICQAAK4ZACAoAACrGQAgLAAAmxkAIC4AAKcZACA0AACpGQAgNQAAuBkAIDkAALMZACA6AACoGQAgPAAAkhkAID0AAJMZACA-AAC5GQAgPwAAuhkAIEAAAJ4ZACBBAACVGQAgQgAAlhkAIEQAAJkZACBFAACaGQAgRgAAnBkAIEcAAJ0ZACBIAAClGQAgSQAAphkAIEoAAKoZACBLAACsGQAgTAAArRkAIE0AALAZACBOAACxGQAgTwAAshkAIFAAALQZACCMBgIAAAABjQYBAAAAAaMGAQAAAAG_BgIAAAABwAYCAAAAAcYGAgAAAAHHBgIAAAABzAYBAAAAAc0GAQAAAAHOBgEAAAABzwYCAAAAAdAGAQAAAAHRBgEAAAAB0gZAAAAAAdMGQAAAAAECAAAACwAgXQAAvB4AIDcFAACjGQAgCQAAtRkAIAwAALcZACAOAAC2GQAgEQAApBkAIBMAAK8ZACAYAAChGQAgGwAAohkAIB4AAKAZACAfAACXGQAgIwAAlBkAICQAAK4ZACAoAACrGQAgLAAAmxkAIC4AAKcZACA0AACpGQAgNQAAuBkAIDkAALMZACA6AACoGQAgPAAAkhkAID0AAJMZACA-AAC5GQAgPwAAuhkAIEAAAJ4ZACBBAACVGQAgQgAAlhkAIEMAAJgZACBEAACZGQAgRQAAmhkAIEYAAJwZACBHAACdGQAgSAAApRkAIEkAAKYZACBKAACqGQAgSwAArBkAIEwAAK0ZACBNAACwGQAgTgAAsRkAIE8AALIZACBQAAC0GQAgjAYCAAAAAY0GAQAAAAGjBgEAAAABvwYCAAAAAcAGAgAAAAHGBgIAAAABxwYCAAAAAcwGAQAAAAHNBgEAAAABzgYBAAAAAc8GAgAAAAHQBgEAAAAB0QYBAAAAAdIGQAAAAAHTBkAAAAABAgAAAAsAIF0AAL4eACAWBwAAzxEAIBAAAIITACAsAADOEQAgPAAAyxEAID0AAMwRACA-AADQEQAgPwAA0REAIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGfBgIAAAABvgYBAAAAAb8GAQAAAAHABgEAAAABwQYBAAAAAcIGAQAAAAHDBgEAAAABxAYBAAAAAcUGAQAAAAHGBgIAAAABxwYCAAAAAQIAAAAPACBdAADAHgAgAwAAAAMAIF0AAL4eACBeAADEHgAgOQAAAAMAIAUAALITACAJAADEEwAgDAAAxhMAIA4AAMUTACARAACzEwAgEwAAvhMAIBgAALATACAbAACxEwAgHgAArxMAIB8AAKYTACAjAACjEwAgJAAAvRMAICgAALoTACAsAACqEwAgLgAAthMAIDQAALgTACA1AADHEwAgOQAAwhMAIDoAALcTACA8AAChEwAgPQAAohMAID4AAMgTACA_AADJEwAgQAAArRMAIEEAAKQTACBCAAClEwAgQwAApxMAIEQAAKgTACBFAACpEwAgRgAAqxMAIEcAAKwTACBIAAC0EwAgSQAAtRMAIEoAALkTACBLAAC7EwAgTAAAvBMAIE0AAL8TACBOAADAEwAgTwAAwRMAIFAAAMMTACBWAADEHgAgjAYCAL0NACGNBgEAug0AIaMGAQC5DwAhvwYCAL4NACHABgIAvg0AIcYGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhNwUAALITACAJAADEEwAgDAAAxhMAIA4AAMUTACARAACzEwAgEwAAvhMAIBgAALATACAbAACxEwAgHgAArxMAIB8AAKYTACAjAACjEwAgJAAAvRMAICgAALoTACAsAACqEwAgLgAAthMAIDQAALgTACA1AADHEwAgOQAAwhMAIDoAALcTACA8AAChEwAgPQAAohMAID4AAMgTACA_AADJEwAgQAAArRMAIEEAAKQTACBCAAClEwAgQwAApxMAIEQAAKgTACBFAACpEwAgRgAAqxMAIEcAAKwTACBIAAC0EwAgSQAAtRMAIEoAALkTACBLAAC7EwAgTAAAvBMAIE0AAL8TACBOAADAEwAgTwAAwRMAIFAAAMMTACCMBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHHBgIAvg0AIcwGAQC5DwAhzQYBALkPACHOBgEAuQ8AIc8GAgC-DQAh0AYBALkPACHRBgEAuQ8AIdIGQADqDgAh0wZAALsNACEDAAAADQAgXQAAwB4AIF4AAMceACAYAAAADQAgBwAAnhEAIBAAAIETACAsAACdEQAgPAAAmhEAID0AAJsRACA-AACfEQAgPwAAoBEAIFYAAMceACCMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIZ8GAgC9DQAhvgYBALoNACG_BgEAuQ8AIcAGAQC5DwAhwQYBALkPACHCBgEAuQ8AIcMGAQC5DwAhxAYBALkPACHFBgEAuQ8AIcYGAgC-DQAhxwYCAL4NACEWBwAAnhEAIBAAAIETACAsAACdEQAgPAAAmhEAID0AAJsRACA-AACfEQAgPwAAoBEAIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhnwYCAL0NACG-BgEAug0AIb8GAQC5DwAhwAYBALkPACHBBgEAuQ8AIcIGAQC5DwAhwwYBALkPACHEBgEAuQ8AIcUGAQC5DwAhxgYCAL4NACHHBgIAvg0AIQWMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABqgYCAAAAAQMAAAADACBdAAC8HgAgXgAAyx4AIDkAAAADACAFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEIAAKUTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSAAAtBMAIEkAALUTACBKAAC5EwAgSwAAuxMAIEwAALwTACBNAAC_EwAgTgAAwBMAIE8AAMETACBQAADDEwAgVgAAyx4AIIwGAgC9DQAhjQYBALoNACGjBgEAuQ8AIb8GAgC-DQAhwAYCAL4NACHGBgIAvg0AIccGAgC-DQAhzAYBALkPACHNBgEAuQ8AIc4GAQC5DwAhzwYCAL4NACHQBgEAuQ8AIdEGAQC5DwAh0gZAAOoOACHTBkAAuw0AITcFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEIAAKUTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSAAAtBMAIEkAALUTACBKAAC5EwAgSwAAuxMAIEwAALwTACBNAAC_EwAgTgAAwBMAIE8AAMETACBQAADDEwAgjAYCAL0NACGNBgEAug0AIaMGAQC5DwAhvwYCAL4NACHABgIAvg0AIcYGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhNwUAAKMZACAJAAC1GQAgDAAAtxkAIA4AALYZACARAACkGQAgEwAArxkAIBcAAJ8ZACAbAACiGQAgHgAAoBkAIB8AAJcZACAjAACUGQAgJAAArhkAICgAAKsZACAsAACbGQAgLgAApxkAIDQAAKkZACA1AAC4GQAgOQAAsxkAIDoAAKgZACA8AACSGQAgPQAAkxkAID4AALkZACA_AAC6GQAgQAAAnhkAIEEAAJUZACBCAACWGQAgQwAAmBkAIEQAAJkZACBFAACaGQAgRgAAnBkAIEcAAJ0ZACBIAAClGQAgSQAAphkAIEoAAKoZACBLAACsGQAgTAAArRkAIE0AALAZACBOAACxGQAgTwAAshkAIFAAALQZACCMBgIAAAABjQYBAAAAAaMGAQAAAAG_BgIAAAABwAYCAAAAAcYGAgAAAAHHBgIAAAABzAYBAAAAAc0GAQAAAAHOBgEAAAABzwYCAAAAAdAGAQAAAAHRBgEAAAAB0gZAAAAAAdMGQAAAAAECAAAACwAgXQAAzB4AIAcHAACZGwAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGhBiAAAAABAgAAANECACBdAADOHgAgB4wGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGuBgIAAAABrwYCAAAAAbIGAgAAAAEKjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAa4GAgAAAAGvBgIAAAABsgYCAAAAAdUGAAAA1QYC1gYBAAAAAdcGAQAAAAEKjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAawGQAAAAAGuBgIAAAABrwYCAAAAAbEGAgAAAAGzBgIAAAABvQYCAAAAAQMAAAADACBdAADMHgAgXgAA1R4AIDkAAAADACAFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGwAAsRMAIB4AAK8TACAfAACmEwAgIwAAoxMAICQAAL0TACAoAAC6EwAgLAAAqhMAIC4AALYTACA0AAC4EwAgNQAAxxMAIDkAAMITACA6AAC3EwAgPAAAoRMAID0AAKITACA-AADIEwAgPwAAyRMAIEAAAK0TACBBAACkEwAgQgAApRMAIEMAAKcTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSAAAtBMAIEkAALUTACBKAAC5EwAgSwAAuxMAIEwAALwTACBNAAC_EwAgTgAAwBMAIE8AAMETACBQAADDEwAgVgAA1R4AIIwGAgC9DQAhjQYBALoNACGjBgEAuQ8AIb8GAgC-DQAhwAYCAL4NACHGBgIAvg0AIccGAgC-DQAhzAYBALkPACHNBgEAuQ8AIc4GAQC5DwAhzwYCAL4NACHQBgEAuQ8AIdEGAQC5DwAh0gZAAOoOACHTBkAAuw0AITcFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGwAAsRMAIB4AAK8TACAfAACmEwAgIwAAoxMAICQAAL0TACAoAAC6EwAgLAAAqhMAIC4AALYTACA0AAC4EwAgNQAAxxMAIDkAAMITACA6AAC3EwAgPAAAoRMAID0AAKITACA-AADIEwAgPwAAyRMAIEAAAK0TACBBAACkEwAgQgAApRMAIEMAAKcTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSAAAtBMAIEkAALUTACBKAAC5EwAgSwAAuxMAIEwAALwTACBNAAC_EwAgTgAAwBMAIE8AAMETACBQAADDEwAgjAYCAL0NACGNBgEAug0AIaMGAQC5DwAhvwYCAL4NACHABgIAvg0AIcYGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhAwAAAM8CACBdAADOHgAgXgAA2B4AIAkAAADPAgAgBwAAmBsAIFYAANgeACCMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhoQYgAKsQACEHBwAAmBsAIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGhBiAAqxAAIQqMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABrAZAAAAAAa4GAgAAAAGvBgIAAAABsQYCAAAAAbUGAgAAAAG9BgIAAAABDYwGAgAAAAGNBgEAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABrAZAAAAAAa0GEAAAAAGuBgIAAAABrwYCAAAAAbAGAgAAAAGxBgIAAAABsgYCAAAAAbQGAgAAAAEDAAAAAwAgXQAAlR4AIF4AAN0eACA5AAAAAwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEIAAKUTACBDAACnEwAgRAAAqBMAIEUAAKkTACBGAACrEwAgRwAArBMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBMAAC8EwAgTQAAvxMAIE4AAMATACBPAADBEwAgUAAAwxMAIFYAAN0eACCMBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHHBgIAvg0AIcwGAQC5DwAhzQYBALkPACHOBgEAuQ8AIc8GAgC-DQAh0AYBALkPACHRBgEAuQ8AIdIGQADqDgAh0wZAALsNACE3CQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEIAAKUTACBDAACnEwAgRAAAqBMAIEUAAKkTACBGAACrEwAgRwAArBMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBMAAC8EwAgTQAAvxMAIE4AAMATACBPAADBEwAgUAAAwxMAIIwGAgC9DQAhjQYBALoNACGjBgEAuQ8AIb8GAgC-DQAhwAYCAL4NACHGBgIAvg0AIccGAgC-DQAhzAYBALkPACHNBgEAuQ8AIc4GAQC5DwAhzwYCAL4NACHQBgEAuQ8AIdEGAQC5DwAh0gZAAOoOACHTBkAAuw0AIQMAAAARACBdAACXHgAgXgAA4B4AIBUAAAARACAJAACtGgAgPAEAuQ8AIT0BALkPACFWAADgHgAgjAYCAL0NACGSBkAAuw0AIZMGQAC7DQAhowYBALkPACHEBgEAuQ8AIdAGAQC5DwAh0QYBALkPACHgBgEAug0AIeEGAQC5DwAh4gYBALoNACHjBkAA6g4AIeQGAQC6DQAh5QYBALoNACHmBgEAuQ8AIecGAQC5DwAh6AYBALkPACETCQAArRoAIDwBALkPACE9AQC5DwAhjAYCAL0NACGSBkAAuw0AIZMGQAC7DQAhowYBALkPACHEBgEAuQ8AIdAGAQC5DwAh0QYBALkPACHgBgEAug0AIeEGAQC5DwAh4gYBALoNACHjBkAA6g4AIeQGAQC6DQAh5QYBALoNACHmBgEAuQ8AIecGAQC5DwAh6AYBALkPACE3BQAAoxkAIAkAALUZACAMAAC3GQAgDgAAthkAIBMAAK8ZACAXAACfGQAgGAAAoRkAIBsAAKIZACAeAACgGQAgHwAAlxkAICMAAJQZACAkAACuGQAgKAAAqxkAICwAAJsZACAuAACnGQAgNAAAqRkAIDUAALgZACA5AACzGQAgOgAAqBkAIDwAAJIZACA9AACTGQAgPgAAuRkAID8AALoZACBAAACeGQAgQQAAlRkAIEIAAJYZACBDAACYGQAgRAAAmRkAIEUAAJoZACBGAACcGQAgRwAAnRkAIEgAAKUZACBJAACmGQAgSgAAqhkAIEsAAKwZACBMAACtGQAgTQAAsBkAIE4AALEZACBPAACyGQAgUAAAtBkAIIwGAgAAAAGNBgEAAAABowYBAAAAAb8GAgAAAAHABgIAAAABxgYCAAAAAccGAgAAAAHMBgEAAAABzQYBAAAAAc4GAQAAAAHPBgIAAAAB0AYBAAAAAdEGAQAAAAHSBkAAAAAB0wZAAAAAAQIAAAALACBdAADhHgAgCQcAANIZACATAAD0FwAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGhBiAAAAABuQYBAAAAAQIAAACnAgAgXQAA4x4AIBEGAADeEQAgDwAA3xEAIBUAAOERACAWAADiEQAgGgAA4xEAIDQAAOURACA7AADkEQAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGiBgEAAAABowYBAAAAAaQGAQAAAAGmBgAAAKYGAqcGAgAAAAECAAAAFQAgXQAA5R4AIAMAAAADACBdAADhHgAgXgAA6R4AIDkAAAADACAFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEwAAvhMAIBcAAK4TACAYAACwEwAgGwAAsRMAIB4AAK8TACAfAACmEwAgIwAAoxMAICQAAL0TACAoAAC6EwAgLAAAqhMAIC4AALYTACA0AAC4EwAgNQAAxxMAIDkAAMITACA6AAC3EwAgPAAAoRMAID0AAKITACA-AADIEwAgPwAAyRMAIEAAAK0TACBBAACkEwAgQgAApRMAIEMAAKcTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSAAAtBMAIEkAALUTACBKAAC5EwAgSwAAuxMAIEwAALwTACBNAAC_EwAgTgAAwBMAIE8AAMETACBQAADDEwAgVgAA6R4AIIwGAgC9DQAhjQYBALoNACGjBgEAuQ8AIb8GAgC-DQAhwAYCAL4NACHGBgIAvg0AIccGAgC-DQAhzAYBALkPACHNBgEAuQ8AIc4GAQC5DwAhzwYCAL4NACHQBgEAuQ8AIdEGAQC5DwAh0gZAAOoOACHTBkAAuw0AITcFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEwAAvhMAIBcAAK4TACAYAACwEwAgGwAAsRMAIB4AAK8TACAfAACmEwAgIwAAoxMAICQAAL0TACAoAAC6EwAgLAAAqhMAIC4AALYTACA0AAC4EwAgNQAAxxMAIDkAAMITACA6AAC3EwAgPAAAoRMAID0AAKITACA-AADIEwAgPwAAyRMAIEAAAK0TACBBAACkEwAgQgAApRMAIEMAAKcTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSAAAtBMAIEkAALUTACBKAAC5EwAgSwAAuxMAIEwAALwTACBNAAC_EwAgTgAAwBMAIE8AAMETACBQAADDEwAgjAYCAL0NACGNBgEAug0AIaMGAQC5DwAhvwYCAL4NACHABgIAvg0AIcYGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhAwAAAKUCACBdAADjHgAgXgAA7B4AIAsAAAClAgAgBwAA0RkAIBMAAN0XACBWAADsHgAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaEGIACrEAAhuQYBALkPACEJBwAA0RkAIBMAAN0XACCMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhoQYgAKsQACG5BgEAuQ8AIQMAAAATACBdAADlHgAgXgAA7x4AIBMAAAATACAGAAC4EAAgDwAAuRAAIBUAALsQACAWAAC8EAAgGgAAvRAAIDQAAL8QACA7AAC-EAAgVgAA7x4AIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGiBgEAug0AIaMGAQC5DwAhpAYBALoNACGmBgAAtxCmBiKnBgIAvg0AIREGAAC4EAAgDwAAuRAAIBUAALsQACAWAAC8EAAgGgAAvRAAIDQAAL8QACA7AAC-EAAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaIGAQC6DQAhowYBALkPACGkBgEAug0AIaYGAAC3EKYGIqcGAgC-DQAhNwUAAKMZACAJAAC1GQAgDAAAtxkAIA4AALYZACARAACkGQAgEwAArxkAIBcAAJ8ZACAYAAChGQAgGwAAohkAIB4AAKAZACAfAACXGQAgIwAAlBkAICQAAK4ZACAoAACrGQAgLAAAmxkAIC4AAKcZACA0AACpGQAgNQAAuBkAIDkAALMZACA6AACoGQAgPAAAkhkAID0AAJMZACA-AAC5GQAgPwAAuhkAIEAAAJ4ZACBBAACVGQAgQgAAlhkAIEMAAJgZACBEAACZGQAgRQAAmhkAIEYAAJwZACBHAACdGQAgSQAAphkAIEoAAKoZACBLAACsGQAgTAAArRkAIE0AALAZACBOAACxGQAgTwAAshkAIFAAALQZACCMBgIAAAABjQYBAAAAAaMGAQAAAAG_BgIAAAABwAYCAAAAAcYGAgAAAAHHBgIAAAABzAYBAAAAAc0GAQAAAAHOBgEAAAABzwYCAAAAAdAGAQAAAAHRBgEAAAAB0gZAAAAAAdMGQAAAAAECAAAACwAgXQAA8B4AIDcFAACjGQAgCQAAtRkAIAwAALcZACAOAAC2GQAgEQAApBkAIBMAAK8ZACAXAACfGQAgGAAAoRkAIBsAAKIZACAeAACgGQAgIwAAlBkAICQAAK4ZACAoAACrGQAgLAAAmxkAIC4AAKcZACA0AACpGQAgNQAAuBkAIDkAALMZACA6AACoGQAgPAAAkhkAID0AAJMZACA-AAC5GQAgPwAAuhkAIEAAAJ4ZACBBAACVGQAgQgAAlhkAIEMAAJgZACBEAACZGQAgRQAAmhkAIEYAAJwZACBHAACdGQAgSAAApRkAIEkAAKYZACBKAACqGQAgSwAArBkAIEwAAK0ZACBNAACwGQAgTgAAsRkAIE8AALIZACBQAAC0GQAgjAYCAAAAAY0GAQAAAAGjBgEAAAABvwYCAAAAAcAGAgAAAAHGBgIAAAABxwYCAAAAAcwGAQAAAAHNBgEAAAABzgYBAAAAAc8GAgAAAAHQBgEAAAAB0QYBAAAAAdIGQAAAAAHTBkAAAAABAgAAAAsAIF0AAPIeACAGBwAAxhkAIIwGAgAAAAGNBgEAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABAgAAAKsCACBdAAD0HgAgCQcAAN0aACCMBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAbkGAQAAAAHpBgEAAAAB6gYBAAAAAQIAAACeAgAgXQAA9h4AIAoHAACxGwAgHgAAzRUAICMAAM4VACAkAADPFQAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGhBiAAAAABAgAAAAEAIF0AAPgeACALBwAAoBsAICMAAIcZACAkAACIGQAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGhBiAAAAABqAYBAAAAAbkGAQAAAAECAAAAkgIAIF0AAPoeACAGBwAAgRsAIIwGAgAAAAGNBgEAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABAgAAAJYCACBdAAD8HgAgDwcAAJ4QACAbAAChEAAgHwAAnxAAICQAAKMQACAuAACiEAAgNAAApBAAIDkAAKUQACCMBgIAAAABjQYBAAAAAY4GQAAAAAGPBkAAAAABkAYgAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAQIAAAC2AgAgXQAA_h4AIAMAAAC0AgAgXQAA_h4AIF4AAIIfACARAAAAtAIAIAcAAL8NACAbAADCDQAgHwAAwA0AICQAAMQNACAuAADDDQAgNAAAxQ0AIDkAAMYNACBWAACCHwAgjAYCAL0NACGNBgEAug0AIY4GQAC7DQAhjwZAALsNACGQBiAAvA0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIQ8HAAC_DQAgGwAAwg0AIB8AAMANACAkAADEDQAgLgAAww0AIDQAAMUNACA5AADGDQAgjAYCAL0NACGNBgEAug0AIY4GQAC7DQAhjwZAALsNACGQBiAAvA0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIQmMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABpgYAAADbBgKqBgIAAAABrAZAAAAAAbIGAgAAAAHZBgIAAAABDwcAAJ4QACAfAACfEAAgJAAAoxAAICwAAKAQACAuAACiEAAgNAAApBAAIDkAAKUQACCMBgIAAAABjQYBAAAAAY4GQAAAAAGPBkAAAAABkAYgAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAQIAAAC2AgAgXQAAhB8AIAMAAAC0AgAgXQAAhB8AIF4AAIgfACARAAAAtAIAIAcAAL8NACAfAADADQAgJAAAxA0AICwAAMENACAuAADDDQAgNAAAxQ0AIDkAAMYNACBWAACIHwAgjAYCAL0NACGNBgEAug0AIY4GQAC7DQAhjwZAALsNACGQBiAAvA0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIQ8HAAC_DQAgHwAAwA0AICQAAMQNACAsAADBDQAgLgAAww0AIDQAAMUNACA5AADGDQAgjAYCAL0NACGNBgEAug0AIY4GQAC7DQAhjwZAALsNACGQBiAAvA0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIQeMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABrwYCAAAAAbIGAgAAAAG1BgIAAAABDwcAAJ4QACAbAAChEAAgHwAAnxAAICQAAKMQACAsAACgEAAgLgAAohAAIDQAAKQQACCMBgIAAAABjQYBAAAAAY4GQAAAAAGPBkAAAAABkAYgAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAQIAAAC2AgAgXQAAih8AIAMAAAC0AgAgXQAAih8AIF4AAI4fACARAAAAtAIAIAcAAL8NACAbAADCDQAgHwAAwA0AICQAAMQNACAsAADBDQAgLgAAww0AIDQAAMUNACBWAACOHwAgjAYCAL0NACGNBgEAug0AIY4GQAC7DQAhjwZAALsNACGQBiAAvA0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIQ8HAAC_DQAgGwAAwg0AIB8AAMANACAkAADEDQAgLAAAwQ0AIC4AAMMNACA0AADFDQAgjAYCAL0NACGNBgEAug0AIY4GQAC7DQAhjwZAALsNACGQBiAAvA0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIQqMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABrwYCAAAAAbIGAgAAAAG1BgIAAAAB1QYAAADVBgLWBgEAAAAB1wYBAAAAARAHAACHDgAgGgAAhg4AIBwAAIUOACAhAAD7DwAgLQAAhA4AIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGuBgIAAAABrwYCAAAAAbIGAgAAAAG1BgIAAAAB1QYAAADVBgLWBgEAAAAB1wYBAAAAAQIAAACcAQAgXQAAkB8AIAMAAACaAQAgXQAAkB8AIF4AAJQfACASAAAAmgEAIAcAANYNACAaAADVDQAgHAAA1A0AICEAAPkPACAtAADTDQAgVgAAlB8AIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhrgYCAL0NACGvBgIAvQ0AIbIGAgC9DQAhtQYCAL0NACHVBgAA0Q3VBiLWBgEAug0AIdcGAQC6DQAhEAcAANYNACAaAADVDQAgHAAA1A0AICEAAPkPACAtAADTDQAgjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGuBgIAvQ0AIa8GAgC9DQAhsgYCAL0NACG1BgIAvQ0AIdUGAADRDdUGItYGAQC6DQAh1wYBALoNACEKjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAawGQAAAAAGvBgIAAAABsQYCAAAAAbMGAgAAAAG1BgIAAAABvQYCAAAAAQ2MBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAawGQAAAAAGtBhAAAAABrwYCAAAAAbAGAgAAAAGxBgIAAAABsgYCAAAAAbMGAgAAAAG0BgIAAAABAwAAAAMAIF0AAPIeACBeAACZHwAgOQAAAAMAIAUAALITACAJAADEEwAgDAAAxhMAIA4AAMUTACARAACzEwAgEwAAvhMAIBcAAK4TACAYAACwEwAgGwAAsRMAIB4AAK8TACAjAACjEwAgJAAAvRMAICgAALoTACAsAACqEwAgLgAAthMAIDQAALgTACA1AADHEwAgOQAAwhMAIDoAALcTACA8AAChEwAgPQAAohMAID4AAMgTACA_AADJEwAgQAAArRMAIEEAAKQTACBCAAClEwAgQwAApxMAIEQAAKgTACBFAACpEwAgRgAAqxMAIEcAAKwTACBIAAC0EwAgSQAAtRMAIEoAALkTACBLAAC7EwAgTAAAvBMAIE0AAL8TACBOAADAEwAgTwAAwRMAIFAAAMMTACBWAACZHwAgjAYCAL0NACGNBgEAug0AIaMGAQC5DwAhvwYCAL4NACHABgIAvg0AIcYGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhNwUAALITACAJAADEEwAgDAAAxhMAIA4AAMUTACARAACzEwAgEwAAvhMAIBcAAK4TACAYAACwEwAgGwAAsRMAIB4AAK8TACAjAACjEwAgJAAAvRMAICgAALoTACAsAACqEwAgLgAAthMAIDQAALgTACA1AADHEwAgOQAAwhMAIDoAALcTACA8AAChEwAgPQAAohMAID4AAMgTACA_AADJEwAgQAAArRMAIEEAAKQTACBCAAClEwAgQwAApxMAIEQAAKgTACBFAACpEwAgRgAAqxMAIEcAAKwTACBIAAC0EwAgSQAAtRMAIEoAALkTACBLAAC7EwAgTAAAvBMAIE0AAL8TACBOAADAEwAgTwAAwRMAIFAAAMMTACCMBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHHBgIAvg0AIcwGAQC5DwAhzQYBALkPACHOBgEAuQ8AIc8GAgC-DQAh0AYBALkPACHRBgEAuQ8AIdIGQADqDgAh0wZAALsNACEDAAAAqQIAIF0AAPQeACBeAACcHwAgCAAAAKkCACAHAADFGQAgVgAAnB8AIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACEGBwAAxRkAIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACEDAAAAnAIAIF0AAPYeACBeAACfHwAgCwAAAJwCACAHAADcGgAgVgAAnx8AIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACG5BgEAuQ8AIekGAQC5DwAh6gYBALkPACEJBwAA3BoAIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACG5BgEAuQ8AIekGAQC5DwAh6gYBALkPACEDAAAAzAIAIF0AAPgeACBeAACiHwAgDAAAAMwCACAHAACwGwAgHgAAmRUAICMAAJoVACAkAACbFQAgVgAAoh8AIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGhBiAAqxAAIQoHAACwGwAgHgAAmRUAICMAAJoVACAkAACbFQAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaEGIACrEAAhAwAAAHEAIF0AAPoeACBeAAClHwAgDQAAAHEAIAcAAJ8bACAjAADmGAAgJAAA5xgAIFYAAKUfACCMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhoQYgAKsQACGoBgEAug0AIbkGAQC5DwAhCwcAAJ8bACAjAADmGAAgJAAA5xgAIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGhBiAAqxAAIagGAQC6DQAhuQYBALkPACEDAAAAlAIAIF0AAPweACBeAACoHwAgCAAAAJQCACAHAACAGwAgVgAAqB8AIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACEGBwAAgBsAIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACEMjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAHJBgIAAAABygYCAAAAAfYGAgAAAAH3BgIAAAAB-AYCAAAAAfkGAgAAAAH6BgIAAAABNwUAAKMZACAJAAC1GQAgDAAAtxkAIA4AALYZACARAACkGQAgEwAArxkAIBcAAJ8ZACAYAAChGQAgGwAAohkAIB4AAKAZACAfAACXGQAgIwAAlBkAICQAAK4ZACAoAACrGQAgLgAApxkAIDQAAKkZACA1AAC4GQAgOQAAsxkAIDoAAKgZACA8AACSGQAgPQAAkxkAID4AALkZACA_AAC6GQAgQAAAnhkAIEEAAJUZACBCAACWGQAgQwAAmBkAIEQAAJkZACBFAACaGQAgRgAAnBkAIEcAAJ0ZACBIAAClGQAgSQAAphkAIEoAAKoZACBLAACsGQAgTAAArRkAIE0AALAZACBOAACxGQAgTwAAshkAIFAAALQZACCMBgIAAAABjQYBAAAAAaMGAQAAAAG_BgIAAAABwAYCAAAAAcYGAgAAAAHHBgIAAAABzAYBAAAAAc0GAQAAAAHOBgEAAAABzwYCAAAAAdAGAQAAAAHRBgEAAAAB0gZAAAAAAdMGQAAAAAECAAAACwAgXQAAqh8AIBgHAACYEAAgGwAAmhAAIB0AAJUQACAgAACTEAAgIQAAyhUAICIAAJQQACAqAACWEAAgKwAAlxAAIDQAAJ0QACA1AACcEAAgOQAAmxAAIIwGAgAAAAGNBgEAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABsgYCAAAAAckGAgAAAAHKBgIAAAAB9gYCAAAAAfcGAgAAAAH4BgIAAAAB-QYCAAAAAfoGAgAAAAECAAAAbAAgXQAArB8AIBYHAADPEQAgEAAAghMAIBcAAM0RACA8AADLEQAgPQAAzBEAID4AANARACA_AADREQAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAZ8GAgAAAAG-BgEAAAABvwYBAAAAAcAGAQAAAAHBBgEAAAABwgYBAAAAAcMGAQAAAAHEBgEAAAABxQYBAAAAAcYGAgAAAAHHBgIAAAABAgAAAA8AIF0AAK4fACAOBwAA5hIAIBsAAOcSACAeAADoEgAgNAAA6hIAIDUAAOwSACA5AADrEgAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGhBiAAAAABqAYBAAAAAbkGAQAAAAECAAAA1QIAIF0AALAfACA3BQAAoxkAIAkAALUZACAMAAC3GQAgDgAAthkAIBEAAKQZACATAACvGQAgFwAAnxkAIBgAAKEZACAbAACiGQAgHgAAoBkAIB8AAJcZACAjAACUGQAgJAAArhkAICgAAKsZACAsAACbGQAgLgAApxkAIDQAAKkZACA1AAC4GQAgOQAAsxkAIDwAAJIZACA9AACTGQAgPgAAuRkAID8AALoZACBAAACeGQAgQQAAlRkAIEIAAJYZACBDAACYGQAgRAAAmRkAIEUAAJoZACBGAACcGQAgRwAAnRkAIEgAAKUZACBJAACmGQAgSgAAqhkAIEsAAKwZACBMAACtGQAgTQAAsBkAIE4AALEZACBPAACyGQAgUAAAtBkAIIwGAgAAAAGNBgEAAAABowYBAAAAAb8GAgAAAAHABgIAAAABxgYCAAAAAccGAgAAAAHMBgEAAAABzQYBAAAAAc4GAQAAAAHPBgIAAAAB0AYBAAAAAdEGAQAAAAHSBkAAAAAB0wZAAAAAAQIAAAALACBdAACyHwAgAwAAANMCACBdAACwHwAgXgAAth8AIBAAAADTAgAgBwAAoBIAIBsAAKESACAeAACiEgAgNAAApBIAIDUAAKYSACA5AAClEgAgVgAAth8AIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQADqDgAhkwZAAOoOACGhBiAAqxAAIagGAQC6DQAhuQYBALkPACEOBwAAoBIAIBsAAKESACAeAACiEgAgNAAApBIAIDUAAKYSACA5AAClEgAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAAOoOACGTBkAA6g4AIaEGIACrEAAhqAYBALoNACG5BgEAuQ8AIQMAAAADACBdAACyHwAgXgAAuR8AIDkAAAADACAFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgPAAAoRMAID0AAKITACA-AADIEwAgPwAAyRMAIEAAAK0TACBBAACkEwAgQgAApRMAIEMAAKcTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSAAAtBMAIEkAALUTACBKAAC5EwAgSwAAuxMAIEwAALwTACBNAAC_EwAgTgAAwBMAIE8AAMETACBQAADDEwAgVgAAuR8AIIwGAgC9DQAhjQYBALoNACGjBgEAuQ8AIb8GAgC-DQAhwAYCAL4NACHGBgIAvg0AIccGAgC-DQAhzAYBALkPACHNBgEAuQ8AIc4GAQC5DwAhzwYCAL4NACHQBgEAuQ8AIdEGAQC5DwAh0gZAAOoOACHTBkAAuw0AITcFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgPAAAoRMAID0AAKITACA-AADIEwAgPwAAyRMAIEAAAK0TACBBAACkEwAgQgAApRMAIEMAAKcTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSAAAtBMAIEkAALUTACBKAAC5EwAgSwAAuxMAIEwAALwTACBNAAC_EwAgTgAAwBMAIE8AAMETACBQAADDEwAgjAYCAL0NACGNBgEAug0AIaMGAQC5DwAhvwYCAL4NACHABgIAvg0AIcYGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhCIwGAgAAAAGNBgEAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABpgYAAAC9BgKsBkAAAAABrwYCAAAAAQ8HAACeEAAgGwAAoRAAIB8AAJ8QACAkAACjEAAgLAAAoBAAIC4AAKIQACA5AAClEAAgjAYCAAAAAY0GAQAAAAGOBkAAAAABjwZAAAAAAZAGIAAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAECAAAAtgIAIF0AALsfACADAAAAtAIAIF0AALsfACBeAAC_HwAgEQAAALQCACAHAAC_DQAgGwAAwg0AIB8AAMANACAkAADEDQAgLAAAwQ0AIC4AAMMNACA5AADGDQAgVgAAvx8AIIwGAgC9DQAhjQYBALoNACGOBkAAuw0AIY8GQAC7DQAhkAYgALwNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACEPBwAAvw0AIBsAAMINACAfAADADQAgJAAAxA0AICwAAMENACAuAADDDQAgOQAAxg0AIIwGAgC9DQAhjQYBALoNACGOBkAAuw0AIY8GQAC7DQAhkAYgALwNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACENjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGsBkAAAAABrQYQAAAAAa4GAgAAAAGvBgIAAAABsAYCAAAAAbEGAgAAAAGyBgIAAAABswYCAAAAAQ4HAADbDgAgHQAA3g4AICEAAIkTACAiAADdDgAgJQAA3A4AIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGyBgIAAAAByAYCAAAAAckGAgAAAAHKBgIAAAABywYQAAAAAQIAAAB8ACBdAADBHwAgAwAAAHoAIF0AAMEfACBeAADFHwAgEAAAAHoAIAcAAMIOACAdAADFDgAgIQAAiBMAICIAAMQOACAlAADDDgAgVgAAxR8AIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhsgYCAL0NACHIBgIAvQ0AIckGAgC9DQAhygYCAL0NACHLBhAApw4AIQ4HAADCDgAgHQAAxQ4AICEAAIgTACAiAADEDgAgJQAAww4AIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhsgYCAL0NACHIBgIAvQ0AIckGAgC9DQAhygYCAL0NACHLBhAApw4AIQ6MBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABpgYAAAD0BgLLBhAAAAAB6wYCAAAAAewGAgAAAAHtBgIAAAAB7gYBAAAAAe8GEAAAAAHwBgIAAAAB8QYCAAAAAfIGEAAAAAEDAAAAAwAgXQAAqh8AIF4AAMkfACA5AAAAAwAgBQAAshMAIAkAAMQTACAMAADGEwAgDgAAxRMAIBEAALMTACATAAC-EwAgFwAArhMAIBgAALATACAbAACxEwAgHgAArxMAIB8AAKYTACAjAACjEwAgJAAAvRMAICgAALoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEIAAKUTACBDAACnEwAgRAAAqBMAIEUAAKkTACBGAACrEwAgRwAArBMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBMAAC8EwAgTQAAvxMAIE4AAMATACBPAADBEwAgUAAAwxMAIFYAAMkfACCMBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHHBgIAvg0AIcwGAQC5DwAhzQYBALkPACHOBgEAuQ8AIc8GAgC-DQAh0AYBALkPACHRBgEAuQ8AIdIGQADqDgAh0wZAALsNACE3BQAAshMAIAkAAMQTACAMAADGEwAgDgAAxRMAIBEAALMTACATAAC-EwAgFwAArhMAIBgAALATACAbAACxEwAgHgAArxMAIB8AAKYTACAjAACjEwAgJAAAvRMAICgAALoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEIAAKUTACBDAACnEwAgRAAAqBMAIEUAAKkTACBGAACrEwAgRwAArBMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBMAAC8EwAgTQAAvxMAIE4AAMATACBPAADBEwAgUAAAwxMAIIwGAgC9DQAhjQYBALoNACGjBgEAuQ8AIb8GAgC-DQAhwAYCAL4NACHGBgIAvg0AIccGAgC-DQAhzAYBALkPACHNBgEAuQ8AIc4GAQC5DwAhzwYCAL4NACHQBgEAuQ8AIdEGAQC5DwAh0gZAAOoOACHTBkAAuw0AIQMAAABqACBdAACsHwAgXgAAzB8AIBoAAABqACAHAADXDwAgGwAA2Q8AIB0AANQPACAgAADSDwAgIQAAyBUAICIAANMPACAqAADVDwAgKwAA1g8AIDQAANwPACA1AADbDwAgOQAA2g8AIFYAAMwfACCMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhsgYCAL0NACHJBgIAvg0AIcoGAgC9DQAh9gYCAL0NACH3BgIAvQ0AIfgGAgC9DQAh-QYCAL0NACH6BgIAvQ0AIRgHAADXDwAgGwAA2Q8AIB0AANQPACAgAADSDwAgIQAAyBUAICIAANMPACAqAADVDwAgKwAA1g8AIDQAANwPACA1AADbDwAgOQAA2g8AIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGyBgIAvQ0AIckGAgC-DQAhygYCAL0NACH2BgIAvQ0AIfcGAgC9DQAh-AYCAL0NACH5BgIAvQ0AIfoGAgC9DQAhAwAAAA0AIF0AAK4fACBeAADPHwAgGAAAAA0AIAcAAJ4RACAQAACBEwAgFwAAnBEAIDwAAJoRACA9AACbEQAgPgAAnxEAID8AAKARACBWAADPHwAgjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGfBgIAvQ0AIb4GAQC6DQAhvwYBALkPACHABgEAuQ8AIcEGAQC5DwAhwgYBALkPACHDBgEAuQ8AIcQGAQC5DwAhxQYBALkPACHGBgIAvg0AIccGAgC-DQAhFgcAAJ4RACAQAACBEwAgFwAAnBEAIDwAAJoRACA9AACbEQAgPgAAnxEAID8AAKARACCMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIZ8GAgC9DQAhvgYBALoNACG_BgEAuQ8AIcAGAQC5DwAhwQYBALkPACHCBgEAuQ8AIcMGAQC5DwAhxAYBALkPACHFBgEAuQ8AIcYGAgC-DQAhxwYCAL4NACEJjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaYGAAAA2wYCqgYCAAAAAawGQAAAAAGuBgIAAAAB2QYCAAAAATcFAACjGQAgCQAAtRkAIAwAALcZACAOAAC2GQAgEQAApBkAIBMAAK8ZACAXAACfGQAgGAAAoRkAIB4AAKAZACAfAACXGQAgIwAAlBkAICQAAK4ZACAoAACrGQAgLAAAmxkAIC4AAKcZACA0AACpGQAgNQAAuBkAIDkAALMZACA6AACoGQAgPAAAkhkAID0AAJMZACA-AAC5GQAgPwAAuhkAIEAAAJ4ZACBBAACVGQAgQgAAlhkAIEMAAJgZACBEAACZGQAgRQAAmhkAIEYAAJwZACBHAACdGQAgSAAApRkAIEkAAKYZACBKAACqGQAgSwAArBkAIEwAAK0ZACBNAACwGQAgTgAAsRkAIE8AALIZACBQAAC0GQAgjAYCAAAAAY0GAQAAAAGjBgEAAAABvwYCAAAAAcAGAgAAAAHGBgIAAAABxwYCAAAAAcwGAQAAAAHNBgEAAAABzgYBAAAAAc8GAgAAAAHQBgEAAAAB0QYBAAAAAdIGQAAAAAHTBkAAAAABAgAAAAsAIF0AANEfACAYBwAAmBAAIB0AAJUQACAgAACTEAAgIQAAyhUAICIAAJQQACAqAACWEAAgKwAAlxAAICwAAJkQACA0AACdEAAgNQAAnBAAIDkAAJsQACCMBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAbIGAgAAAAHJBgIAAAABygYCAAAAAfYGAgAAAAH3BgIAAAAB-AYCAAAAAfkGAgAAAAH6BgIAAAABAgAAAGwAIF0AANMfACAOBwAA5hIAIB4AAOgSACA0AADqEgAgNQAA7BIAIDkAAOsSACA6AADpEgAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGhBiAAAAABqAYBAAAAAbkGAQAAAAECAAAA1QIAIF0AANUfACANBwAA-BAAIBAAAJoSACAZAAD3EAAgNQAA-xAAIDkAAPoQACCMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABnwYCAAAAAbYGAQAAAAG3BgIAAAABuAYBAAAAAQIAAABVACBdAADXHwAgAwAAAAMAIF0AANEfACBeAADbHwAgOQAAAAMAIAUAALITACAJAADEEwAgDAAAxhMAIA4AAMUTACARAACzEwAgEwAAvhMAIBcAAK4TACAYAACwEwAgHgAArxMAIB8AAKYTACAjAACjEwAgJAAAvRMAICgAALoTACAsAACqEwAgLgAAthMAIDQAALgTACA1AADHEwAgOQAAwhMAIDoAALcTACA8AAChEwAgPQAAohMAID4AAMgTACA_AADJEwAgQAAArRMAIEEAAKQTACBCAAClEwAgQwAApxMAIEQAAKgTACBFAACpEwAgRgAAqxMAIEcAAKwTACBIAAC0EwAgSQAAtRMAIEoAALkTACBLAAC7EwAgTAAAvBMAIE0AAL8TACBOAADAEwAgTwAAwRMAIFAAAMMTACBWAADbHwAgjAYCAL0NACGNBgEAug0AIaMGAQC5DwAhvwYCAL4NACHABgIAvg0AIcYGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhNwUAALITACAJAADEEwAgDAAAxhMAIA4AAMUTACARAACzEwAgEwAAvhMAIBcAAK4TACAYAACwEwAgHgAArxMAIB8AAKYTACAjAACjEwAgJAAAvRMAICgAALoTACAsAACqEwAgLgAAthMAIDQAALgTACA1AADHEwAgOQAAwhMAIDoAALcTACA8AAChEwAgPQAAohMAID4AAMgTACA_AADJEwAgQAAArRMAIEEAAKQTACBCAAClEwAgQwAApxMAIEQAAKgTACBFAACpEwAgRgAAqxMAIEcAAKwTACBIAAC0EwAgSQAAtRMAIEoAALkTACBLAAC7EwAgTAAAvBMAIE0AAL8TACBOAADAEwAgTwAAwRMAIFAAAMMTACCMBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHHBgIAvg0AIcwGAQC5DwAhzQYBALkPACHOBgEAuQ8AIc8GAgC-DQAh0AYBALkPACHRBgEAuQ8AIdIGQADqDgAh0wZAALsNACEDAAAAagAgXQAA0x8AIF4AAN4fACAaAAAAagAgBwAA1w8AIB0AANQPACAgAADSDwAgIQAAyBUAICIAANMPACAqAADVDwAgKwAA1g8AICwAANgPACA0AADcDwAgNQAA2w8AIDkAANoPACBWAADeHwAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIbIGAgC9DQAhyQYCAL4NACHKBgIAvQ0AIfYGAgC9DQAh9wYCAL0NACH4BgIAvQ0AIfkGAgC9DQAh-gYCAL0NACEYBwAA1w8AIB0AANQPACAgAADSDwAgIQAAyBUAICIAANMPACAqAADVDwAgKwAA1g8AICwAANgPACA0AADcDwAgNQAA2w8AIDkAANoPACCMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhsgYCAL0NACHJBgIAvg0AIcoGAgC9DQAh9gYCAL0NACH3BgIAvQ0AIfgGAgC9DQAh-QYCAL0NACH6BgIAvQ0AIQMAAADTAgAgXQAA1R8AIF4AAOEfACAQAAAA0wIAIAcAAKASACAeAACiEgAgNAAApBIAIDUAAKYSACA5AAClEgAgOgAAoxIAIFYAAOEfACCMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAA6g4AIZMGQADqDgAhoQYgAKsQACGoBgEAug0AIbkGAQC5DwAhDgcAAKASACAeAACiEgAgNAAApBIAIDUAAKYSACA5AAClEgAgOgAAoxIAIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQADqDgAhkwZAAOoOACGhBiAAqxAAIagGAQC6DQAhuQYBALkPACEDAAAAUQAgXQAA1x8AIF4AAOQfACAPAAAAUQAgBwAA2BAAIBAAAJkSACAZAADXEAAgNQAA2xAAIDkAANoQACBWAADkHwAgjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGfBgIAvQ0AIbYGAQC6DQAhtwYCAL0NACG4BgEAuQ8AIQ0HAADYEAAgEAAAmRIAIBkAANcQACA1AADbEAAgOQAA2hAAIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhnwYCAL0NACG2BgEAug0AIbcGAgC9DQAhuAYBALkPACEHjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAa4GAgAAAAGvBgIAAAABtQYCAAAAAQoHAADWGgAgNAAA6BYAIDUAAOcWACCMBgIAAAABjQYBAAAAAZAGIAAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGhBiAAAAABAgAAALkCACBdAADmHwAgCQcAAIISACA0AACEEgAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGhBiAAAAABqAYBAAAAAQIAAAC_AgAgXQAA6B8AIDcFAACjGQAgCQAAtRkAIAwAALcZACAOAAC2GQAgEQAApBkAIBMAAK8ZACAXAACfGQAgGAAAoRkAIBsAAKIZACAeAACgGQAgHwAAlxkAICMAAJQZACAkAACuGQAgKAAAqxkAICwAAJsZACA0AACpGQAgNQAAuBkAIDkAALMZACA6AACoGQAgPAAAkhkAID0AAJMZACA-AAC5GQAgPwAAuhkAIEAAAJ4ZACBBAACVGQAgQgAAlhkAIEMAAJgZACBEAACZGQAgRQAAmhkAIEYAAJwZACBHAACdGQAgSAAApRkAIEkAAKYZACBKAACqGQAgSwAArBkAIEwAAK0ZACBNAACwGQAgTgAAsRkAIE8AALIZACBQAAC0GQAgjAYCAAAAAY0GAQAAAAGjBgEAAAABvwYCAAAAAcAGAgAAAAHGBgIAAAABxwYCAAAAAcwGAQAAAAHNBgEAAAABzgYBAAAAAc8GAgAAAAHQBgEAAAAB0QYBAAAAAdIGQAAAAAHTBkAAAAABAgAAAAsAIF0AAOofACADAAAAowEAIF0AAOYfACBeAADuHwAgDAAAAKMBACAHAADVGgAgNAAAyRYAIDUAAMgWACBWAADuHwAgjAYCAL0NACGNBgEAug0AIZAGIAC8DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhoQYgAKsQACEKBwAA1RoAIDQAAMkWACA1AADIFgAgjAYCAL0NACGNBgEAug0AIZAGIAC8DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhoQYgAKsQACEDAAAAqwEAIF0AAOgfACBeAADxHwAgCwAAAKsBACAHAADrEQAgNAAA7REAIFYAAPEfACCMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhoQYgAKsQACGoBgEAug0AIQkHAADrEQAgNAAA7REAIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGhBiAAqxAAIagGAQC6DQAhAwAAAAMAIF0AAOofACBeAAD0HwAgOQAAAAMAIAUAALITACAJAADEEwAgDAAAxhMAIA4AAMUTACARAACzEwAgEwAAvhMAIBcAAK4TACAYAACwEwAgGwAAsRMAIB4AAK8TACAfAACmEwAgIwAAoxMAICQAAL0TACAoAAC6EwAgLAAAqhMAIDQAALgTACA1AADHEwAgOQAAwhMAIDoAALcTACA8AAChEwAgPQAAohMAID4AAMgTACA_AADJEwAgQAAArRMAIEEAAKQTACBCAAClEwAgQwAApxMAIEQAAKgTACBFAACpEwAgRgAAqxMAIEcAAKwTACBIAAC0EwAgSQAAtRMAIEoAALkTACBLAAC7EwAgTAAAvBMAIE0AAL8TACBOAADAEwAgTwAAwRMAIFAAAMMTACBWAAD0HwAgjAYCAL0NACGNBgEAug0AIaMGAQC5DwAhvwYCAL4NACHABgIAvg0AIcYGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhNwUAALITACAJAADEEwAgDAAAxhMAIA4AAMUTACARAACzEwAgEwAAvhMAIBcAAK4TACAYAACwEwAgGwAAsRMAIB4AAK8TACAfAACmEwAgIwAAoxMAICQAAL0TACAoAAC6EwAgLAAAqhMAIDQAALgTACA1AADHEwAgOQAAwhMAIDoAALcTACA8AAChEwAgPQAAohMAID4AAMgTACA_AADJEwAgQAAArRMAIEEAAKQTACBCAAClEwAgQwAApxMAIEQAAKgTACBFAACpEwAgRgAAqxMAIEcAAKwTACBIAAC0EwAgSQAAtRMAIEoAALkTACBLAAC7EwAgTAAAvBMAIE0AAL8TACBOAADAEwAgTwAAwRMAIFAAAMMTACCMBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHHBgIAvg0AIcwGAQC5DwAhzQYBALkPACHOBgEAuQ8AIc8GAgC-DQAh0AYBALkPACHRBgEAuQ8AIdIGQADqDgAh0wZAALsNACEJjAYCAAAAAY0GAQAAAAGOBkAAAAABjwZAAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAbAGAgAAAAGxBgIAAAABCgcAALEbACAeAADNFQAgHwAAzBUAICMAAM4VACCMBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaEGIAAAAAECAAAAAQAgXQAA9h8AIAsHAACgGwAgHwAAhhkAICMAAIcZACCMBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaEGIAAAAAGoBgEAAAABuQYBAAAAAQIAAACSAgAgXQAA-B8AIAYHAACaEwAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAECAAAAyAIAIF0AAPofACA3BQAAoxkAIAkAALUZACAMAAC3GQAgDgAAthkAIBEAAKQZACATAACvGQAgFwAAnxkAIBgAAKEZACAbAACiGQAgHgAAoBkAIB8AAJcZACAjAACUGQAgKAAAqxkAICwAAJsZACAuAACnGQAgNAAAqRkAIDUAALgZACA5AACzGQAgOgAAqBkAIDwAAJIZACA9AACTGQAgPgAAuRkAID8AALoZACBAAACeGQAgQQAAlRkAIEIAAJYZACBDAACYGQAgRAAAmRkAIEUAAJoZACBGAACcGQAgRwAAnRkAIEgAAKUZACBJAACmGQAgSgAAqhkAIEsAAKwZACBMAACtGQAgTQAAsBkAIE4AALEZACBPAACyGQAgUAAAtBkAIIwGAgAAAAGNBgEAAAABowYBAAAAAb8GAgAAAAHABgIAAAABxgYCAAAAAccGAgAAAAHMBgEAAAABzQYBAAAAAc4GAQAAAAHPBgIAAAAB0AYBAAAAAdEGAQAAAAHSBkAAAAAB0wZAAAAAAQIAAAALACBdAAD8HwAgNwUAAKMZACAJAAC1GQAgDAAAtxkAIA4AALYZACARAACkGQAgEwAArxkAIBcAAJ8ZACAYAAChGQAgGwAAohkAIB4AAKAZACAfAACXGQAgIwAAlBkAICQAAK4ZACAsAACbGQAgLgAApxkAIDQAAKkZACA1AAC4GQAgOQAAsxkAIDoAAKgZACA8AACSGQAgPQAAkxkAID4AALkZACA_AAC6GQAgQAAAnhkAIEEAAJUZACBCAACWGQAgQwAAmBkAIEQAAJkZACBFAACaGQAgRgAAnBkAIEcAAJ0ZACBIAAClGQAgSQAAphkAIEoAAKoZACBLAACsGQAgTAAArRkAIE0AALAZACBOAACxGQAgTwAAshkAIFAAALQZACCMBgIAAAABjQYBAAAAAaMGAQAAAAG_BgIAAAABwAYCAAAAAcYGAgAAAAHHBgIAAAABzAYBAAAAAc0GAQAAAAHOBgEAAAABzwYCAAAAAdAGAQAAAAHRBgEAAAAB0gZAAAAAAdMGQAAAAAECAAAACwAgXQAA_h8AIAYHAADkGgAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAECAAAAxAIAIF0AAIAgACAQBwAAww8AIBUAAMEPACAhAACREAAgLQAAwg8AIDQAAMUPACA6AADEDwAgjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaYGAAAA2wYCqgYCAAAAAawGQAAAAAGuBgIAAAABsgYCAAAAAdkGAgAAAAECAAAAlwEAIF0AAIIgACADAAAAAwAgXQAA_h8AIF4AAIYgACA5AAAAAwAgBQAAshMAIAkAAMQTACAMAADGEwAgDgAAxRMAIBEAALMTACATAAC-EwAgFwAArhMAIBgAALATACAbAACxEwAgHgAArxMAIB8AAKYTACAjAACjEwAgJAAAvRMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEIAAKUTACBDAACnEwAgRAAAqBMAIEUAAKkTACBGAACrEwAgRwAArBMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBMAAC8EwAgTQAAvxMAIE4AAMATACBPAADBEwAgUAAAwxMAIFYAAIYgACCMBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHHBgIAvg0AIcwGAQC5DwAhzQYBALkPACHOBgEAuQ8AIc8GAgC-DQAh0AYBALkPACHRBgEAuQ8AIdIGQADqDgAh0wZAALsNACE3BQAAshMAIAkAAMQTACAMAADGEwAgDgAAxRMAIBEAALMTACATAAC-EwAgFwAArhMAIBgAALATACAbAACxEwAgHgAArxMAIB8AAKYTACAjAACjEwAgJAAAvRMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPgAAyBMAID8AAMkTACBAAACtEwAgQQAApBMAIEIAAKUTACBDAACnEwAgRAAAqBMAIEUAAKkTACBGAACrEwAgRwAArBMAIEgAALQTACBJAAC1EwAgSgAAuRMAIEsAALsTACBMAAC8EwAgTQAAvxMAIE4AAMATACBPAADBEwAgUAAAwxMAIIwGAgC9DQAhjQYBALoNACGjBgEAuQ8AIb8GAgC-DQAhwAYCAL4NACHGBgIAvg0AIccGAgC-DQAhzAYBALkPACHNBgEAuQ8AIc4GAQC5DwAhzwYCAL4NACHQBgEAuQ8AIdEGAQC5DwAh0gZAAOoOACHTBkAAuw0AIQMAAADCAgAgXQAAgCAAIF4AAIkgACAIAAAAwgIAIAcAAOMaACBWAACJIAAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIQYHAADjGgAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIQMAAACVAQAgXQAAgiAAIF4AAIwgACASAAAAlQEAIAcAAJUPACAVAACTDwAgIQAAjxAAIC0AAJQPACA0AACXDwAgOgAAlg8AIFYAAIwgACCMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaYGAACRD9sGIqoGAgC9DQAhrAZAALsNACGuBgIAvQ0AIbIGAgC9DQAh2QYCAL0NACEQBwAAlQ8AIBUAAJMPACAhAACPEAAgLQAAlA8AIDQAAJcPACA6AACWDwAgjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGmBgAAkQ_bBiKqBgIAvQ0AIawGQAC7DQAhrgYCAL0NACGyBgIAvQ0AIdkGAgC9DQAhDowGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGmBgAAAPQGAssGEAAAAAHeBgIAAAAB6wYCAAAAAe0GAgAAAAHuBgEAAAAB7wYQAAAAAfAGAgAAAAHxBgIAAAAB8gYQAAAAAQMAAADMAgAgXQAA9h8AIF4AAJAgACAMAAAAzAIAIAcAALAbACAeAACZFQAgHwAAmBUAICMAAJoVACBWAACQIAAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaEGIACrEAAhCgcAALAbACAeAACZFQAgHwAAmBUAICMAAJoVACCMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhoQYgAKsQACEDAAAAcQAgXQAA-B8AIF4AAJMgACANAAAAcQAgBwAAnxsAIB8AAOUYACAjAADmGAAgVgAAkyAAIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGhBiAAqxAAIagGAQC6DQAhuQYBALkPACELBwAAnxsAIB8AAOUYACAjAADmGAAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaEGIACrEAAhqAYBALoNACG5BgEAuQ8AIQMAAADGAgAgXQAA-h8AIF4AAJYgACAIAAAAxgIAIAcAAI8TACBWAACWIAAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIQYHAACPEwAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIQMAAAADACBdAAD8HwAgXgAAmSAAIDkAAAADACAFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAoAAC6EwAgLAAAqhMAIC4AALYTACA0AAC4EwAgNQAAxxMAIDkAAMITACA6AAC3EwAgPAAAoRMAID0AAKITACA-AADIEwAgPwAAyRMAIEAAAK0TACBBAACkEwAgQgAApRMAIEMAAKcTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSAAAtBMAIEkAALUTACBKAAC5EwAgSwAAuxMAIEwAALwTACBNAAC_EwAgTgAAwBMAIE8AAMETACBQAADDEwAgVgAAmSAAIIwGAgC9DQAhjQYBALoNACGjBgEAuQ8AIb8GAgC-DQAhwAYCAL4NACHGBgIAvg0AIccGAgC-DQAhzAYBALkPACHNBgEAuQ8AIc4GAQC5DwAhzwYCAL4NACHQBgEAuQ8AIdEGAQC5DwAh0gZAAOoOACHTBkAAuw0AITcFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAoAAC6EwAgLAAAqhMAIC4AALYTACA0AAC4EwAgNQAAxxMAIDkAAMITACA6AAC3EwAgPAAAoRMAID0AAKITACA-AADIEwAgPwAAyRMAIEAAAK0TACBBAACkEwAgQgAApRMAIEMAAKcTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSAAAtBMAIEkAALUTACBKAAC5EwAgSwAAuxMAIEwAALwTACBNAAC_EwAgTgAAwBMAIE8AAMETACBQAADDEwAgjAYCAL0NACGNBgEAug0AIaMGAQC5DwAhvwYCAL4NACHABgIAvg0AIcYGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhCIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAHIBgIAAAAByQYCAAAAAcoGAgAAAAHLBhAAAAABEAcAAMMPACAVAADBDwAgIQAAkRAAICgAAMYPACAtAADCDwAgOgAAxA8AIIwGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGmBgAAANsGAqoGAgAAAAGsBkAAAAABrgYCAAAAAbIGAgAAAAHZBgIAAAABAgAAAJcBACBdAACbIAAgEQYAAN4RACAPAADfEQAgEQAA4BEAIBUAAOERACAWAADiEQAgGgAA4xEAIDsAAOQRACCMBgIAAAABjQYBAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaIGAQAAAAGjBgEAAAABpAYBAAAAAaYGAAAApgYCpwYCAAAAAQIAAAAVACBdAACdIAAgNwUAAKMZACAJAAC1GQAgDAAAtxkAIA4AALYZACARAACkGQAgEwAArxkAIBcAAJ8ZACAYAAChGQAgGwAAohkAIB4AAKAZACAfAACXGQAgIwAAlBkAICQAAK4ZACAoAACrGQAgLAAAmxkAIC4AAKcZACA1AAC4GQAgOQAAsxkAIDoAAKgZACA8AACSGQAgPQAAkxkAID4AALkZACA_AAC6GQAgQAAAnhkAIEEAAJUZACBCAACWGQAgQwAAmBkAIEQAAJkZACBFAACaGQAgRgAAnBkAIEcAAJ0ZACBIAAClGQAgSQAAphkAIEoAAKoZACBLAACsGQAgTAAArRkAIE0AALAZACBOAACxGQAgTwAAshkAIFAAALQZACCMBgIAAAABjQYBAAAAAaMGAQAAAAG_BgIAAAABwAYCAAAAAcYGAgAAAAHHBgIAAAABzAYBAAAAAc0GAQAAAAHOBgEAAAABzwYCAAAAAdAGAQAAAAHRBgEAAAAB0gZAAAAAAdMGQAAAAAECAAAACwAgXQAAnyAAIAoHAADWGgAgLgAA5hYAIDUAAOcWACCMBgIAAAABjQYBAAAAAZAGIAAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGhBiAAAAABAgAAALkCACBdAAChIAAgCQcAAIISACAuAACDEgAgjAYCAAAAAY0GAQAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGhBiAAAAABqAYBAAAAAQIAAAC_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_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHHBgIAvg0AIcwGAQC5DwAhzQYBALkPACHOBgEAuQ8AIc8GAgC-DQAh0AYBALkPACHRBgEAuQ8AIdIGQADqDgAh0wZAALsNACEDAAAADQAgXQAAqyAAIF4AALIgACAYAAAADQAgBwAAnhEAIBAAAIETACAXAACcEQAgLAAAnREAIDwAAJoRACA9AACbEQAgPgAAnxEAIFYAALIgACCMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIZ8GAgC9DQAhvgYBALoNACG_BgEAuQ8AIcAGAQC5DwAhwQYBALkPACHCBgEAuQ8AIcMGAQC5DwAhxAYBALkPACHFBgEAuQ8AIcYGAgC-DQAhxwYCAL4NACEWBwAAnhEAIBAAAIETACAXAACcEQAgLAAAnREAIDwAAJoRACA9AACbEQAgPgAAnxEAIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhnwYCAL0NACG-BgEAug0AIb8GAQC5DwAhwAYBALkPACHBBgEAuQ8AIcIGAQC5DwAhwwYBALkPACHEBgEAuQ8AIcUGAQC5DwAhxgYCAL4NACHHBgIAvg0AIQaMBgIAAAABkQYCAAAAAZIGQAAAAAGTBkAAAAABqgYCAAAAAasGEAAAAAEDAAAAlQEAIF0AAJsgACBeAAC2IAAgEgAAAJUBACAHAACVDwAgFQAAkw8AICEAAI8QACAoAACYDwAgLQAAlA8AIDoAAJYPACBWAAC2IAAgjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGmBgAAkQ_bBiKqBgIAvQ0AIawGQAC7DQAhrgYCAL0NACGyBgIAvQ0AIdkGAgC9DQAhEAcAAJUPACAVAACTDwAgIQAAjxAAICgAAJgPACAtAACUDwAgOgAAlg8AIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhpgYAAJEP2wYiqgYCAL0NACGsBkAAuw0AIa4GAgC9DQAhsgYCAL0NACHZBgIAvQ0AIQMAAAATACBdAACdIAAgXgAAuSAAIBMAAAATACAGAAC4EAAgDwAAuRAAIBEAALoQACAVAAC7EAAgFgAAvBAAIBoAAL0QACA7AAC-EAAgVgAAuSAAIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGiBgEAug0AIaMGAQC5DwAhpAYBALoNACGmBgAAtxCmBiKnBgIAvg0AIREGAAC4EAAgDwAAuRAAIBEAALoQACAVAAC7EAAgFgAAvBAAIBoAAL0QACA7AAC-EAAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaIGAQC6DQAhowYBALkPACGkBgEAug0AIaYGAAC3EKYGIqcGAgC-DQAhAwAAAAMAIF0AAJ8gACBeAAC8IAAgOQAAAAMAIAUAALITACAJAADEEwAgDAAAxhMAIA4AAMUTACARAACzEwAgEwAAvhMAIBcAAK4TACAYAACwEwAgGwAAsRMAIB4AAK8TACAfAACmEwAgIwAAoxMAICQAAL0TACAoAAC6EwAgLAAAqhMAIC4AALYTACA1AADHEwAgOQAAwhMAIDoAALcTACA8AAChEwAgPQAAohMAID4AAMgTACA_AADJEwAgQAAArRMAIEEAAKQTACBCAAClEwAgQwAApxMAIEQAAKgTACBFAACpEwAgRgAAqxMAIEcAAKwTACBIAAC0EwAgSQAAtRMAIEoAALkTACBLAAC7EwAgTAAAvBMAIE0AAL8TACBOAADAEwAgTwAAwRMAIFAAAMMTACBWAAC8IAAgjAYCAL0NACGNBgEAug0AIaMGAQC5DwAhvwYCAL4NACHABgIAvg0AIcYGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhNwUAALITACAJAADEEwAgDAAAxhMAIA4AAMUTACARAACzEwAgEwAAvhMAIBcAAK4TACAYAACwEwAgGwAAsRMAIB4AAK8TACAfAACmEwAgIwAAoxMAICQAAL0TACAoAAC6EwAgLAAAqhMAIC4AALYTACA1AADHEwAgOQAAwhMAIDoAALcTACA8AAChEwAgPQAAohMAID4AAMgTACA_AADJEwAgQAAArRMAIEEAAKQTACBCAAClEwAgQwAApxMAIEQAAKgTACBFAACpEwAgRgAAqxMAIEcAAKwTACBIAAC0EwAgSQAAtRMAIEoAALkTACBLAAC7EwAgTAAAvBMAIE0AAL8TACBOAADAEwAgTwAAwRMAIFAAAMMTACCMBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHHBgIAvg0AIcwGAQC5DwAhzQYBALkPACHOBgEAuQ8AIc8GAgC-DQAh0AYBALkPACHRBgEAuQ8AIdIGQADqDgAh0wZAALsNACEDAAAAowEAIF0AAKEgACBeAAC_IAAgDAAAAKMBACAHAADVGgAgLgAAxxYAIDUAAMgWACBWAAC_IAAgjAYCAL0NACGNBgEAug0AIZAGIAC8DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhoQYgAKsQACEKBwAA1RoAIC4AAMcWACA1AADIFgAgjAYCAL0NACGNBgEAug0AIZAGIAC8DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhoQYgAKsQACEDAAAAqwEAIF0AAKMgACBeAADCIAAgCwAAAKsBACAHAADrEQAgLgAA7BEAIFYAAMIgACCMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhoQYgAKsQACGoBgEAug0AIQkHAADrEQAgLgAA7BEAIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGhBiAAqxAAIagGAQC6DQAhAwAAANMCACBdAAClIAAgXgAAxSAAIBAAAADTAgAgBwAAoBIAIBsAAKESACAeAACiEgAgNQAAphIAIDkAAKUSACA6AACjEgAgVgAAxSAAIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQADqDgAhkwZAAOoOACGhBiAAqxAAIagGAQC6DQAhuQYBALkPACEOBwAAoBIAIBsAAKESACAeAACiEgAgNQAAphIAIDkAAKUSACA6AACjEgAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAAOoOACGTBkAA6g4AIaEGIACrEAAhqAYBALoNACG5BgEAuQ8AIQMAAABqACBdAACnIAAgXgAAyCAAIBoAAABqACAHAADXDwAgGwAA2Q8AIB0AANQPACAgAADSDwAgIQAAyBUAICIAANMPACAqAADVDwAgKwAA1g8AICwAANgPACA1AADbDwAgOQAA2g8AIFYAAMggACCMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhsgYCAL0NACHJBgIAvg0AIcoGAgC9DQAh9gYCAL0NACH3BgIAvQ0AIfgGAgC9DQAh-QYCAL0NACH6BgIAvQ0AIRgHAADXDwAgGwAA2Q8AIB0AANQPACAgAADSDwAgIQAAyBUAICIAANMPACAqAADVDwAgKwAA1g8AICwAANgPACA1AADbDwAgOQAA2g8AIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGyBgIAvQ0AIckGAgC-DQAhygYCAL0NACH2BgIAvQ0AIfcGAgC9DQAh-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_BgEAAAABwAYBAAAAAcEGAQAAAAHCBgEAAAABwwYBAAAAAcQGAQAAAAHFBgEAAAABxgYCAAAAAccGAgAAAAECAAAADwAgXQAA4CAAIAMAAAADACBdAADeIAAgXgAA5CAAIDkAAAADACAFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPwAAyRMAIEAAAK0TACBBAACkEwAgQgAApRMAIEMAAKcTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSAAAtBMAIEkAALUTACBKAAC5EwAgSwAAuxMAIEwAALwTACBNAAC_EwAgTgAAwBMAIE8AAMETACBQAADDEwAgVgAA5CAAIIwGAgC9DQAhjQYBALoNACGjBgEAuQ8AIb8GAgC-DQAhwAYCAL4NACHGBgIAvg0AIccGAgC-DQAhzAYBALkPACHNBgEAuQ8AIc4GAQC5DwAhzwYCAL4NACHQBgEAuQ8AIdEGAQC5DwAh0gZAAOoOACHTBkAAuw0AITcFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA5AADCEwAgOgAAtxMAIDwAAKETACA9AACiEwAgPwAAyRMAIEAAAK0TACBBAACkEwAgQgAApRMAIEMAAKcTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSAAAtBMAIEkAALUTACBKAAC5EwAgSwAAuxMAIEwAALwTACBNAAC_EwAgTgAAwBMAIE8AAMETACBQAADDEwAgjAYCAL0NACGNBgEAug0AIaMGAQC5DwAhvwYCAL4NACHABgIAvg0AIcYGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhAwAAAA0AIF0AAOAgACBeAADnIAAgGAAAAA0AIAcAAJ4RACAQAACBEwAgFwAAnBEAICwAAJ0RACA8AACaEQAgPQAAmxEAID8AAKARACBWAADnIAAgjAYCAL0NACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGfBgIAvQ0AIb4GAQC6DQAhvwYBALkPACHABgEAuQ8AIcEGAQC5DwAhwgYBALkPACHDBgEAuQ8AIcQGAQC5DwAhxQYBALkPACHGBgIAvg0AIccGAgC-DQAhFgcAAJ4RACAQAACBEwAgFwAAnBEAICwAAJ0RACA8AACaEQAgPQAAmxEAID8AAKARACCMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIZ8GAgC9DQAhvgYBALoNACG_BgEAuQ8AIcAGAQC5DwAhwQYBALkPACHCBgEAuQ8AIcMGAQC5DwAhxAYBALkPACHFBgEAuQ8AIcYGAgC-DQAhxwYCAL4NACEGjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAaYGAAAAvQYCqgYCAAAAAQMAAAATACBdAADSIAAgXgAA6yAAIBMAAAATACAGAAC4EAAgDwAAuRAAIBEAALoQACAVAAC7EAAgFgAAvBAAIBoAAL0QACA0AAC_EAAgVgAA6yAAIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGiBgEAug0AIaMGAQC5DwAhpAYBALoNACGmBgAAtxCmBiKnBgIAvg0AIREGAAC4EAAgDwAAuRAAIBEAALoQACAVAAC7EAAgFgAAvBAAIBoAAL0QACA0AAC_EAAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIaIGAQC6DQAhowYBALkPACGkBgEAug0AIaYGAAC3EKYGIqcGAgC-DQAhAwAAAAMAIF0AANQgACBeAADuIAAgOQAAAAMAIAUAALITACAJAADEEwAgDAAAxhMAIA4AAMUTACARAACzEwAgEwAAvhMAIBcAAK4TACAYAACwEwAgGwAAsRMAIB4AAK8TACAfAACmEwAgIwAAoxMAICQAAL0TACAoAAC6EwAgLAAAqhMAIC4AALYTACA0AAC4EwAgOQAAwhMAIDoAALcTACA8AAChEwAgPQAAohMAID4AAMgTACA_AADJEwAgQAAArRMAIEEAAKQTACBCAAClEwAgQwAApxMAIEQAAKgTACBFAACpEwAgRgAAqxMAIEcAAKwTACBIAAC0EwAgSQAAtRMAIEoAALkTACBLAAC7EwAgTAAAvBMAIE0AAL8TACBOAADAEwAgTwAAwRMAIFAAAMMTACBWAADuIAAgjAYCAL0NACGNBgEAug0AIaMGAQC5DwAhvwYCAL4NACHABgIAvg0AIcYGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhNwUAALITACAJAADEEwAgDAAAxhMAIA4AAMUTACARAACzEwAgEwAAvhMAIBcAAK4TACAYAACwEwAgGwAAsRMAIB4AAK8TACAfAACmEwAgIwAAoxMAICQAAL0TACAoAAC6EwAgLAAAqhMAIC4AALYTACA0AAC4EwAgOQAAwhMAIDoAALcTACA8AAChEwAgPQAAohMAID4AAMgTACA_AADJEwAgQAAArRMAIEEAAKQTACBCAAClEwAgQwAApxMAIEQAAKgTACBFAACpEwAgRgAAqxMAIEcAAKwTACBIAAC0EwAgSQAAtRMAIEoAALkTACBLAAC7EwAgTAAAvBMAIE0AAL8TACBOAADAEwAgTwAAwRMAIFAAAMMTACCMBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHHBgIAvg0AIcwGAQC5DwAhzQYBALkPACHOBgEAuQ8AIc8GAgC-DQAh0AYBALkPACHRBgEAuQ8AIdIGQADqDgAh0wZAALsNACEDAAAAowEAIF0AANYgACBeAADxIAAgDAAAAKMBACAHAADVGgAgLgAAxxYAIDQAAMkWACBWAADxIAAgjAYCAL0NACGNBgEAug0AIZAGIAC8DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhoQYgAKsQACEKBwAA1RoAIC4AAMcWACA0AADJFgAgjAYCAL0NACGNBgEAug0AIZAGIAC8DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhoQYgAKsQACEDAAAA0wIAIF0AANggACBeAAD0IAAgEAAAANMCACAHAACgEgAgGwAAoRIAIB4AAKISACA0AACkEgAgOQAApRIAIDoAAKMSACBWAAD0IAAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAAOoOACGTBkAA6g4AIaEGIACrEAAhqAYBALoNACG5BgEAuQ8AIQ4HAACgEgAgGwAAoRIAIB4AAKISACA0AACkEgAgOQAApRIAIDoAAKMSACCMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAA6g4AIZMGQADqDgAhoQYgAKsQACGoBgEAug0AIbkGAQC5DwAhAwAAAFEAIF0AANogACBeAAD3IAAgDwAAAFEAIAcAANgQACAQAACZEgAgGQAA1xAAIBsAANkQACA5AADaEAAgVgAA9yAAIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhnwYCAL0NACG2BgEAug0AIbcGAgC9DQAhuAYBALkPACENBwAA2BAAIBAAAJkSACAZAADXEAAgGwAA2RAAIDkAANoQACCMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIZ8GAgC9DQAhtgYBALoNACG3BgIAvQ0AIbgGAQC5DwAhAwAAAGoAIF0AANwgACBeAAD6IAAgGgAAAGoAIAcAANcPACAbAADZDwAgHQAA1A8AICAAANIPACAhAADIFQAgIgAA0w8AICoAANUPACArAADWDwAgLAAA2A8AIDQAANwPACA5AADaDwAgVgAA-iAAIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGyBgIAvQ0AIckGAgC-DQAhygYCAL0NACH2BgIAvQ0AIfcGAgC9DQAh-AYCAL0NACH5BgIAvQ0AIfoGAgC9DQAhGAcAANcPACAbAADZDwAgHQAA1A8AICAAANIPACAhAADIFQAgIgAA0w8AICoAANUPACArAADWDwAgLAAA2A8AIDQAANwPACA5AADaDwAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIbIGAgC9DQAhyQYCAL4NACHKBgIAvQ0AIfYGAgC9DQAh9wYCAL0NACH4BgIAvQ0AIfkGAgC9DQAh-gYCAL0NACEKjAYCAAAAAZEGAgAAAAGSBkAAAAABkwZAAAAAAawGQAAAAAGuBgIAAAABrwYCAAAAAbEGAgAAAAGzBgIAAAABtQYCAAAAAQMAAAADACBdAADKIAAgXgAA_iAAIDkAAAADACAFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA6AAC3EwAgPAAAoRMAID0AAKITACA-AADIEwAgPwAAyRMAIEAAAK0TACBBAACkEwAgQgAApRMAIEMAAKcTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSAAAtBMAIEkAALUTACBKAAC5EwAgSwAAuxMAIEwAALwTACBNAAC_EwAgTgAAwBMAIE8AAMETACBQAADDEwAgVgAA_iAAIIwGAgC9DQAhjQYBALoNACGjBgEAuQ8AIb8GAgC-DQAhwAYCAL4NACHGBgIAvg0AIccGAgC-DQAhzAYBALkPACHNBgEAuQ8AIc4GAQC5DwAhzwYCAL4NACHQBgEAuQ8AIdEGAQC5DwAh0gZAAOoOACHTBkAAuw0AITcFAACyEwAgCQAAxBMAIAwAAMYTACAOAADFEwAgEQAAsxMAIBMAAL4TACAXAACuEwAgGAAAsBMAIBsAALETACAeAACvEwAgHwAAphMAICMAAKMTACAkAAC9EwAgKAAAuhMAICwAAKoTACAuAAC2EwAgNAAAuBMAIDUAAMcTACA6AAC3EwAgPAAAoRMAID0AAKITACA-AADIEwAgPwAAyRMAIEAAAK0TACBBAACkEwAgQgAApRMAIEMAAKcTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSAAAtBMAIEkAALUTACBKAAC5EwAgSwAAuxMAIEwAALwTACBNAAC_EwAgTgAAwBMAIE8AAMETACBQAADDEwAgjAYCAL0NACGNBgEAug0AIaMGAQC5DwAhvwYCAL4NACHABgIAvg0AIcYGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhAwAAAFEAIF0AAMwgACBeAACBIQAgDwAAAFEAIAcAANgQACAQAACZEgAgGQAA1xAAIBsAANkQACA1AADbEAAgVgAAgSEAIIwGAgC9DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhnwYCAL0NACG2BgEAug0AIbcGAgC9DQAhuAYBALkPACENBwAA2BAAIBAAAJkSACAZAADXEAAgGwAA2RAAIDUAANsQACCMBgIAvQ0AIZEGAgC-DQAhkgZAALsNACGTBkAAuw0AIZ8GAgC9DQAhtgYBALoNACG3BgIAvQ0AIbgGAQC5DwAhAwAAANMCACBdAADOIAAgXgAAhCEAIBAAAADTAgAgBwAAoBIAIBsAAKESACAeAACiEgAgNAAApBIAIDUAAKYSACA6AACjEgAgVgAAhCEAIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQADqDgAhkwZAAOoOACGhBiAAqxAAIagGAQC6DQAhuQYBALkPACEOBwAAoBIAIBsAAKESACAeAACiEgAgNAAApBIAIDUAAKYSACA6AACjEgAgjAYCAL0NACGNBgEAug0AIZEGAgC-DQAhkgZAAOoOACGTBkAA6g4AIaEGIACrEAAhqAYBALoNACG5BgEAuQ8AIQMAAABqACBdAADQIAAgXgAAhyEAIBoAAABqACAHAADXDwAgGwAA2Q8AIB0AANQPACAgAADSDwAgIQAAyBUAICIAANMPACAqAADVDwAgKwAA1g8AICwAANgPACA0AADcDwAgNQAA2w8AIFYAAIchACCMBgIAvQ0AIY0GAQC6DQAhkQYCAL4NACGSBkAAuw0AIZMGQAC7DQAhsgYCAL0NACHJBgIAvg0AIcoGAgC9DQAh9gYCAL0NACH3BgIAvQ0AIfgGAgC9DQAh-QYCAL0NACH6BgIAvQ0AIRgHAADXDwAgGwAA2Q8AIB0AANQPACAgAADSDwAgIQAAyBUAICIAANMPACAqAADVDwAgKwAA1g8AICwAANgPACA0AADcDwAgNQAA2w8AIIwGAgC9DQAhjQYBALoNACGRBgIAvg0AIZIGQAC7DQAhkwZAALsNACGyBgIAvQ0AIckGAgC-DQAhygYCAL0NACH2BgIAvQ0AIfcGAgC9DQAh-AYCAL0NACH5BgIAvQ0AIfoGAgC9DQAhCowGAgAAAAGRBgIAAAABkgZAAAAAAZMGQAAAAAGuBgIAAAABrwYCAAAAAbUGAgAAAAHVBgAAANUGAtYGAQAAAAHXBgEAAAABAwAAAAMAIF0AAPAeACBeAACLIQAgOQAAAAMAIAUAALITACAJAADEEwAgDAAAxhMAIA4AAMUTACARAACzEwAgEwAAvhMAIBcAAK4TACAYAACwEwAgGwAAsRMAIB4AAK8TACAfAACmEwAgIwAAoxMAICQAAL0TACAoAAC6EwAgLAAAqhMAIC4AALYTACA0AAC4EwAgNQAAxxMAIDkAAMITACA6AAC3EwAgPAAAoRMAID0AAKITACA-AADIEwAgPwAAyRMAIEAAAK0TACBBAACkEwAgQgAApRMAIEMAAKcTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSQAAtRMAIEoAALkTACBLAAC7EwAgTAAAvBMAIE0AAL8TACBOAADAEwAgTwAAwRMAIFAAAMMTACBWAACLIQAgjAYCAL0NACGNBgEAug0AIaMGAQC5DwAhvwYCAL4NACHABgIAvg0AIcYGAgC-DQAhxwYCAL4NACHMBgEAuQ8AIc0GAQC5DwAhzgYBALkPACHPBgIAvg0AIdAGAQC5DwAh0QYBALkPACHSBkAA6g4AIdMGQAC7DQAhNwUAALITACAJAADEEwAgDAAAxhMAIA4AAMUTACARAACzEwAgEwAAvhMAIBcAAK4TACAYAACwEwAgGwAAsRMAIB4AAK8TACAfAACmEwAgIwAAoxMAICQAAL0TACAoAAC6EwAgLAAAqhMAIC4AALYTACA0AAC4EwAgNQAAxxMAIDkAAMITACA6AAC3EwAgPAAAoRMAID0AAKITACA-AADIEwAgPwAAyRMAIEAAAK0TACBBAACkEwAgQgAApRMAIEMAAKcTACBEAACoEwAgRQAAqRMAIEYAAKsTACBHAACsEwAgSQAAtRMAIEoAALkTACBLAAC7EwAgTAAAvBMAIE0AAL8TACBOAADAEwAgTwAAwRMAIFAAAMMTACCMBgIAvQ0AIY0GAQC6DQAhowYBALkPACG_BgIAvg0AIcAGAgC-DQAhxgYCAL4NACHHBgIAvg0AIcwGAQC5DwAhzQYBALkPACHOBgEAuQ8AIc8GAgC-DQAh0AYBALkPACHRBgEAuQ8AIdIGQADqDgAh0wZAALsNACEGBwQCDQBKHokDHh-IAyIjigMmJIsDJyoFsgIGCdsCCAzdAgsNAEkO3AIKEbMCEBPLAhIXrgIXGLACGRuxAhwerwIeH5gCIiOQAiYkygInKMECKiykAiAuuwI2NL0CODXeAjQ51wIzOrwCHzwGAz2PAgQ-3wI9P-ACOUCtAgVBkwIlQpcCI0ObAhZEnwIvRaMCE0aoAhFHrAIxSLcCIUm6AjVKwAI3S8UCK0zJAihNzgIBTtICGk_WAh1Q2gIJBASLAgINAEg9AARAjAIFBAMJAwQMAg0AR0AQBQkHgQICDQBGEAAGF_8BFyyAAiA8_AEDPf4BBD6CAj0_gwI5CQYSBw0ARQ81AhE5EBVHBRZJFhpSGTT4ATg79wE0AwUWBgkaCA0ADwYGAAcHMAIIHAkLLwoMMQsNAA4EBx0CCSwIDQANDiEKBQcjAggiCQkkCAwoCw0ADAMHKQIKAAgLAAoCCSoADCsAAgkuAA4tAAEMMgACBTMACTQAAwdGAhAABhIAEQQHOgINABUROxATPxIDB0MCEgARFAATAwdAAg0AFBNBEgETQgACEUQAE0UABAdKAg0AGBAABhdOFwMHTwIVAAUWABYBF1AABwdYAg0ARBAABhkAGhtcHDXzATQ58gEzAwdTAg0AGxhWGQEYVwAFB_EBAhoAGRwAHSEAIS0AIggHXQINAEMbXhweYh406AE4NeoBNDnpATM6Zx8DB2MCHAAdHQABAwdoAhwAHSYAIAgH4QECDQBCFQAFIQAhKOQBKi0AIjTjATg64gEfCQdpAg0AQRvVARwfbSIk1wEnLNQBIC7WATY02AE4OdkBMw0HlAECDQBAG5kBHB0AASAAIyEAISJyJSoALysAMSyYASA0zgE4Nc0BNDmdATMDB24CDQAkH28iAR9wAAUHcwINAC4fdCIjeCYkfScDB3kCHQABIgAlBwd-Ag0ALR0AASEAISIAJSUAKCiFASoDB38CDQApJIABJwEkgQEABAeJAQImACAnACcpACsDB4YBAg0ALCiHASoBKIgBAAEoigEAAx-LAQAjjAEAJI0BAAMHjgECDQAwH48BIgEfkAEAAweRAQINADIfkgEiAR-TAQAHB54BAg0APxoAGRwAHSEAIS0AIjWiATQJB8QBAg0APhoAGRwAHS0AIjCkATUxxQEGNsMBMzjJAT0FB6UBAg0APC6pATY0vwE4Nb4BNAQHqgECIQAhL6wBNzAANQQHrQECDQA7Lq4BNjSyATgKB7MBAg0AOhwAHSEAISa6ASAtACIvADcwADUxtAEGM7gBOQMHuQECFQAFMgA4ATO7AQACLrwBADS9AQADLsABADTCAQA1wQEAAwfKAQIVAAU3ADQBOMsBAAE1zAEABRvQAQAszwEANNMBADXSAQA50QEABxvcAQAf2gEAJN4BACzbAQAu3QEANN8BADngAQADKOcBADTmAQA65QEABhvrAQAe7AEANO4BADXwAQA57wEAOu0BAAMb9AEANfYBADn1AQADEfkBADT7AQA7-gEABBeEAgAshQIAPoYCAD-HAgADA4gCAASJAgBAigIAAgSNAgBAjgIAJwXwAgAJggMADIQDAA6DAwAR8QIAE_wCABfsAgAY7gIAG-8CAB7tAgAf5AIAI-ECACT7AgAo-AIALOgCAC70AgA09gIANYUDADmAAwA69QIAPoYDAD-HAwBA6wIAQeICAELjAgBD5QIAROYCAEXnAgBG6QIAR-oCAEjyAgBJ8wIASvcCAEv5AgBM-gIATf0CAE7-AgBP_wIAUIEDAAQejQMAH4wDACOOAwAkjwMAAAEHmQMCAQefAwIFDQBPYwBQZABRZQBSZgBTAAAAAAAFDQBPYwBQZABRZQBSZgBTAwexAwIcAB0dAAEDB7cDAhwAHR0AAQUNAFhjAFlkAFplAFtmAFwAAAAAAAUNAFhjAFlkAFplAFtmAFwDB8kDAh0AASIAJQMHzwMCHQABIgAlBQ0AYWMAYmQAY2UAZGYAZQAAAAAABQ0AYWMAYmQAY2UAZGYAZQEH4QMCAQfnAwIFDQBqYwBrZABsZQBtZgBuAAAAAAAFDQBqYwBrZABsZQBtZgBuAQf5AwIBB_8DAgUNAHNjAHRkAHVlAHZmAHcAAAAAAAUNAHNjAHRkAHVlAHZmAHcBB5EEAgEHlwQCBQ0AfGMAfWQAfmUAf2YAgAEAAAAAAAUNAHxjAH1kAH5lAH9mAIABBAYABwerBAIIqQQJC6oECgQGAAcHswQCCLEECQuyBAoFDQCFAWMAhgFkAIcBZQCIAWYAiQEAAAAAAAUNAIUBYwCGAWQAhwFlAIgBZgCJAQMHxQQCCgAICwAKAwfLBAIKAAgLAAoFDQCOAWMAjwFkAJABZQCRAWYAkgEAAAAAAAUNAI4BYwCPAWQAkAFlAJEBZgCSAQEH3QQCAQfjBAIFDQCXAWMAmAFkAJkBZQCaAWYAmwEAAAAAAAUNAJcBYwCYAWQAmQFlAJoBZgCbAQcH9gQCHQABIAAjIQAhIvUEJSoALysAMQcH_QQCHQABIAAjIQAhIvwEJSoALysAMQUNAKABYwChAWQAogFlAKMBZgCkAQAAAAAABQ0AoAFjAKEBZACiAWUAowFmAKQBAT0ABAE9AAQFDQCpAWMAqgFkAKsBZQCsAWYArQEAAAAAAAUNAKkBYwCqAWQAqwFlAKwBZgCtAQIHpQUCEAAGAgerBQIQAAYFDQCyAWMAswFkALQBZQC1AWYAtgEAAAAAAAUNALIBYwCzAWQAtAFlALUBZgC2AQQHvQUCJgAgJwAnKQArBAfDBQImACAnACcpACsFDQC7AWMAvAFkAL0BZQC-AWYAvwEAAAAAAAUNALsBYwC8AWQAvQFlAL4BZgC_AQEH1QUCAQfbBQIFDQDEAWMAxQFkAMYBZQDHAWYAyAEAAAAAAAUNAMQBYwDFAWQAxgFlAMcBZgDIAQEH7QUCAQfzBQIFDQDNAWMAzgFkAM8BZQDQAWYA0QEAAAAAAAUNAM0BYwDOAWQAzwFlANABZgDRAQEHhQYCAQeLBgIFDQDWAWMA1wFkANgBZQDZAWYA2gEAAAAAAAUNANYBYwDXAWQA2AFlANkBZgDaAQQHnQYCIQAhL54GNzAANQQHpAYCIQAhL6UGNzAANQUNAN8BYwDgAWQA4QFlAOIBZgDjAQAAAAAABQ0A3wFjAOABZADhAWUA4gFmAOMBAQe3BgIBB70GAgUNAOgBYwDpAWQA6gFlAOsBZgDsAQAAAAAABQ0A6AFjAOkBZADqAWUA6wFmAOwBAAAFDQDxAWMA8gFkAPMBZQD0AWYA9QEAAAAAAAUNAPEBYwDyAWQA8wFlAPQBZgD1AQIH6AYCCOcGCQIH7wYCCO4GCQUNAPoBYwD7AWQA_AFlAP0BZgD-AQAAAAAABQ0A-gFjAPsBZAD8AWUA_QFmAP4BAweBBwIcAB0mACADB4cHAhwAHSYAIAUNAIMCYwCEAmQAhQJlAIYCZgCHAgAAAAAABQ0AgwJjAIQCZACFAmUAhgJmAIcCAAAFDQCMAmMAjQJkAI4CZQCPAmYAkAIAAAAAAAUNAIwCYwCNAmQAjgJlAI8CZgCQAgQHsQcCFQAFIQAhLQAiBAe3BwIVAAUhACEtACIFDQCVAmMAlgJkAJcCZQCYAmYAmQIAAAAAAAUNAJUCYwCWAmQAlwJlAJgCZgCZAgEHyQcCAQfPBwIFDQCeAmMAnwJkAKACZQChAmYAogIAAAAAAAUNAJ4CYwCfAmQAoAJlAKECZgCiAgMH4QcCEgARFAATAwfnBwISABEUABMFDQCnAmMAqAJkAKkCZQCqAmYAqwIAAAAAAAUNAKcCYwCoAmQAqQJlAKoCZgCrAgEH-QcCAQf_BwIFDQCwAmMAsQJkALICZQCzAmYAtAIAAAAAAAUNALACYwCxAmQAsgJlALMCZgC0AgUHkQgCGgAZHAAdIQAhLQAiBQeXCAIaABkcAB0hACEtACIFDQC5AmMAugJkALsCZQC8AmYAvQIAAAAAAAUNALkCYwC6AmQAuwJlALwCZgC9AgI8qQgDPaoIBAI8sAgDPbEIBAUNAMICYwDDAmQAxAJlAMUCZgDGAgAAAAAABQ0AwgJjAMMCZADEAmUAxQJmAMYCAQfDCAIBB8kIAgUNAMsCYwDMAmQAzQJlAM4CZgDPAgAAAAAABQ0AywJjAMwCZADNAmUAzgJmAM8CBQfbCAIdAAEhACEiACUlACgFB-EIAh0AASEAISIAJSUAKAUNANQCYwDVAmQA1gJlANcCZgDYAgAAAAAABQ0A1AJjANUCZADWAmUA1wJmANgCBAf1CAIQAAY88wgDPfQIBAQH_QgCEAAGPPsIAz38CAQFDQDdAmMA3gJkAN8CZQDgAmYA4QIAAAAAAAUNAN0CYwDeAmQA3wJlAOACZgDhAgcHkQkCGgAZHAAdLQAiMI8JNTGSCQY2kAkzBweaCQIaABkcAB0tACIwmAk1MZsJBjaZCTMFDQDmAmMA5wJkAOgCZQDpAmYA6gIAAAAAAAUNAOYCYwDnAmQA6AJlAOkCZgDqAgMHrQkCFQAFNwA0AwezCQIVAAU3ADQFDQDvAmMA8AJkAPECZQDyAmYA8wIAAAAAAAUNAO8CYwDwAmQA8QJlAPICZgDzAgMHxQkCFQAFFgAWAwfLCQIVAAUWABYFDQD4AmMA-QJkAPoCZQD7AmYA_AIAAAAAAAUNAPgCYwD5AmQA-gJlAPsCZgD8AgEH3QkCAQfjCQIFDQCBA2MAggNkAIMDZQCEA2YAhQMAAAAAAAUNAIEDYwCCA2QAgwNlAIQDZgCFAwMH9QkCEAAGGQAaAwf7CQIQAAYZABoFDQCKA2MAiwNkAIwDZQCNA2YAjgMAAAAAAAUNAIoDYwCLA2QAjANlAI0DZgCOAwUHjQoCGgAZHAAdIQAhLQAiBQeTCgIaABkcAB0hACEtACIFDQCTA2MAlANkAJUDZQCWA2YAlwMAAAAAAAUNAJMDYwCUA2QAlQNlAJYDZgCXAwgHpQoCHAAdIQAhJqcKIC0AIi8ANzAANTGmCgYIB60KAhwAHSEAISavCiAtACIvADcwADUxrgoGBQ0AnANjAJ0DZACeA2UAnwNmAKADAAAAAAAFDQCcA2MAnQNkAJ4DZQCfA2YAoAMDB8EKAhUABTIAOAMHxwoCFQAFMgA4BQ0ApQNjAKYDZACnA2UAqANmAKkDAAAAAAAFDQClA2MApgNkAKcDZQCoA2YAqQMBB9kKAgEH3woCBQ0ArgNjAK8DZACwA2UAsQNmALIDAAAAAAAFDQCuA2MArwNkALADZQCxA2YAsgMCBvEKBw_yCgICBvgKBw_5CgIFDQC3A2MAuANkALkDZQC6A2YAuwMAAAAAAAUNALcDYwC4A2QAuQNlALoDZgC7AwMHiwsCEAAGEgARAweRCwIQAAYSABEFDQDAA2MAwQNkAMIDZQDDA2YAxAMAAAAAAAUNAMADYwDBA2QAwgNlAMMDZgDEAwEHowsCAQepCwIFDQDJA2MAygNkAMsDZQDMA2YAzQMAAAAAAAUNAMkDYwDKA2QAywNlAMwDZgDNA1ECAVKQAwFTkQMBVJIDAVWTAwFXlQMBWJcDS1mYA0xamwMBW50DS1yeA01foAMBYKEDAWGiA0tnpQNOaKYDVGmnAx5qqAMea6kDHmyqAx5tqwMebq0DHm-vA0twsANVcbMDHnK1A0tztgNWdLgDHnW5Ax52ugNLd70DV3i-A115vwMmesADJnvBAyZ8wgMmfcMDJn7FAyZ_xwNLgAHIA16BAcsDJoIBzQNLgwHOA1-EAdADJoUB0QMmhgHSA0uHAdUDYIgB1gNmiQHXAyWKAdgDJYsB2QMljAHaAyWNAdsDJY4B3QMljwHfA0uQAeADZ5EB4wMlkgHlA0uTAeYDaJQB6AMllQHpAyWWAeoDS5cB7QNpmAHuA2-ZAe8DGpoB8AMamwHxAxqcAfIDGp0B8wMangH1AxqfAfcDS6AB-ANwoQH7AxqiAf0DS6MB_gNxpAGABBqlAYEEGqYBggRLpwGFBHKoAYYEeKkBhwQJqgGIBAmrAYkECawBigQJrQGLBAmuAY0ECa8BjwRLsAGQBHmxAZMECbIBlQRLswGWBHq0AZgECbUBmQQJtgGaBEu3AZ0Ee7gBngSBAbkBnwQIugGgBAi7AaEECLwBogQIvQGjBAi-AaUECL8BpwRLwAGoBIIBwQGtBAjCAa8ES8MBsASDAcQBtAQIxQG1BAjGAbYES8cBuQSEAcgBugSKAckBuwQLygG8BAvLAb0EC8wBvgQLzQG_BAvOAcEEC88BwwRL0AHEBIsB0QHHBAvSAckES9MBygSMAdQBzAQL1QHNBAvWAc4ES9cB0QSNAdgB0gSTAdkB0wQj2gHUBCPbAdUEI9wB1gQj3QHXBCPeAdkEI98B2wRL4AHcBJQB4QHfBCPiAeEES-MB4gSVAeQB5AQj5QHlBCPmAeYES-cB6QSWAegB6gScAekB6wQi6gHsBCLrAe0EIuwB7gQi7QHvBCLuAfEEIu8B8wRL8AH0BJ0B8QH4BCLyAfoES_MB-wSeAfQB_gQi9QH_BCL2AYAFS_cBgwWfAfgBhAWlAfkBhQUD-gGGBQP7AYcFA_wBiAUD_QGJBQP-AYsFA_8BjQVLgAKOBaYBgQKQBQOCApIFS4MCkwWnAYQClAUDhQKVBQOGApYFS4cCmQWoAYgCmgWuAYkCmwUWigKcBRaLAp0FFowCngUWjQKfBRaOAqEFFo8CowVLkAKkBa8BkQKnBRaSAqkFS5MCqgWwAZQCrAUWlQKtBRaWAq4FS5cCsQWxAZgCsgW3AZkCswUqmgK0BSqbArUFKpwCtgUqnQK3BSqeArkFKp8CuwVLoAK8BbgBoQK_BSqiAsEFS6MCwgW5AaQCxAUqpQLFBSqmAsYFS6cCyQW6AagCygXAAakCywUrqgLMBSurAs0FK6wCzgUrrQLPBSuuAtEFK68C0wVLsALUBcEBsQLXBSuyAtkFS7MC2gXCAbQC3AUrtQLdBSu2At4FS7cC4QXDAbgC4gXJAbkC4wUvugLkBS-7AuUFL7wC5gUvvQLnBS--AukFL78C6wVLwALsBcoBwQLvBS_CAvEFS8MC8gXLAcQC9AUvxQL1BS_GAvYFS8cC-QXMAcgC-gXSAckC-wU1ygL8BTXLAv0FNcwC_gU1zQL_BTXOAoEGNc8CgwZL0AKEBtMB0QKHBjXSAokGS9MCigbUAdQCjAY11QKNBjXWAo4GS9cCkQbVAdgCkgbbAdkCkwY22gKUBjbbApUGNtwClgY23QKXBjbeApkGNt8CmwZL4AKcBtwB4QKgBjbiAqIGS-MCowbdAeQCpgY25QKnBjbmAqgGS-cCqwbeAegCrAbkAekCrQYT6gKuBhPrAq8GE-wCsAYT7QKxBhPuArMGE-8CtQZL8AK2BuUB8QK5BhPyArsGS_MCvAbmAfQCvgYT9QK_BhP2AsAGS_cCwwbnAfgCxAbtAfkCxgYH-gLHBgf7AskGB_wCygYH_QLLBgf-As0GB_8CzwZLgAPQBu4BgQPSBgeCA9QGS4MD1QbvAYQD1gYHhQPXBgeGA9gGS4cD2wbwAYgD3Ab2AYkD3QYKigPeBgqLA98GCowD4AYKjQPhBgqOA-MGCo8D5QZLkAPmBvcBkQPqBgqSA-wGS5MD7Qb4AZQD8AYKlQPxBgqWA_IGS5cD9Qb5AZgD9gb_AZkD9wYfmgP4Bh-bA_kGH5wD-gYfnQP7Bh-eA_0GH58D_wZLoAOAB4ACoQODBx-iA4UHS6MDhgeBAqQDiAcfpQOJBx-mA4oHS6cDjQeCAqgDjgeIAqkDkAcEqgORBwSrA5MHBKwDlAcErQOVBwSuA5cHBK8DmQdLsAOaB4kCsQOcBwSyA54HS7MDnweKArQDoAcEtQOhBwS2A6IHS7cDpQeLArgDpgeRArkDpwcgugOoByC7A6kHILwDqgcgvQOrByC-A60HIL8DrwdLwAOwB5ICwQOzByDCA7UHS8MDtgeTAsQDuAcgxQO5ByDGA7oHS8cDvQeUAsgDvgeaAskDvwcRygPABxHLA8EHEcwDwgcRzQPDBxHOA8UHEc8DxwdL0APIB5sC0QPLBxHSA80HS9MDzgecAtQD0AcR1QPRBxHWA9IHS9cD1QedAtgD1gejAtkD1wcS2gPYBxLbA9kHEtwD2gcS3QPbBxLeA90HEt8D3wdL4APgB6QC4QPjBxLiA-UHS-MD5gelAuQD6AcS5QPpBxLmA-oHS-cD7QemAugD7gesAukD7wcx6gPwBzHrA_EHMewD8gcx7QPzBzHuA_UHMe8D9wdL8AP4B60C8QP7BzHyA_0HS_MD_geuAvQDgAgx9QOBCDH2A4IIS_cDhQivAvgDhgi1AvkDhwgz-gOICDP7A4kIM_wDiggz_QOLCDP-A40IM_8DjwhLgASQCLYCgQSTCDOCBJUIS4MElgi3AoQEmAgzhQSZCDOGBJoIS4cEnQi4AogEngi-AokEnwgCigSgCAKLBKEIAowEoggCjQSjCAKOBKUIAo8EpwhLkASoCL8CkQSsCAKSBK4IS5MErwjAApQEsggClQSzCAKWBLQIS5cEtwjBApgEuAjHApkEuQgomgS6CCibBLsIKJwEvAgonQS9CCieBL8IKJ8EwQhLoATCCMgCoQTFCCiiBMcIS6MEyAjJAqQEyggopQTLCCimBMwIS6cEzwjKAqgE0AjQAqkE0QgnqgTSCCerBNMIJ6wE1AgnrQTVCCeuBNcIJ68E2QhLsATaCNECsQTdCCeyBN8IS7ME4AjSArQE4ggntQTjCCe2BOQIS7cE5wjTArgE6AjZArkE6QgFugTqCAW7BOsIBbwE7AgFvQTtCAW-BO8IBb8E8QhLwATyCNoCwQT3CAXCBPkIS8ME-gjbAsQE_ggFxQT_CAXGBIAJS8cEgwncAsgEhAniAskEhQk0ygSGCTTLBIcJNMwEiAk0zQSJCTTOBIsJNM8EjQlL0ASOCeMC0QSUCTTSBJYJS9MElwnkAtQEnAk01QSdCTTWBJ4JS9cEoQnlAtgEognrAtkEowk92gSkCT3bBKUJPdwEpgk93QSnCT3eBKkJPd8EqwlL4ASsCewC4QSvCT3iBLEJS-MEsgntAuQEtAk95QS1CT3mBLYJS-cEuQnuAugEugn0AukEuwkX6gS8CRfrBL0JF-wEvgkX7QS_CRfuBMEJF-8EwwlL8ATECfUC8QTHCRfyBMkJS_MEygn2AvQEzAkX9QTNCRf2BM4JS_cE0Qn3AvgE0gn9AvkE0wkd-gTUCR37BNUJHfwE1gkd_QTXCR3-BNkJHf8E2wlLgAXcCf4CgQXfCR2CBeEJS4MF4gn_AoQF5AkdhQXlCR2GBeYJS4cF6QmAA4gF6gmGA4kF6wkZigXsCRmLBe0JGYwF7gkZjQXvCRmOBfEJGY8F8wlLkAX0CYcDkQX3CRmSBfkJS5MF-gmIA5QF_AkZlQX9CRmWBf4JS5cFgQqJA5gFggqPA5kFgwocmgWEChybBYUKHJwFhgocnQWHChyeBYkKHJ8FiwpLoAWMCpADoQWPChyiBZEKS6MFkgqRA6QFlAocpQWVChymBZYKS6cFmQqSA6gFmgqYA6kFmwo4qgWcCjirBZ0KOKwFngo4rQWfCjiuBaEKOK8FowpLsAWkCpkDsQWpCjiyBasKS7MFrAqaA7QFsAo4tQWxCji2BbIKS7cFtQqbA7gFtgqhA7kFtwo5ugW4Cjm7BbkKObwFugo5vQW7Cjm-Bb0KOb8FvwpLwAXACqIDwQXDCjnCBcUKS8MFxgqjA8QFyAo5xQXJCjnGBcoKS8cFzQqkA8gFzgqqA8kFzwo3ygXQCjfLBdEKN8wF0go3zQXTCjfOBdUKN88F1wpL0AXYCqsD0QXbCjfSBd0KS9MF3gqsA9QF4Ao31QXhCjfWBeIKS9cF5QqtA9gF5gqzA9kF5woG2gXoCgbbBekKBtwF6goG3QXrCgbeBe0KBt8F7wpL4AXwCrQD4QX0CgbiBfYKS-MF9wq1A-QF-goG5QX7CgbmBfwKS-cF_wq2A-gFgAu8A-kFgQsQ6gWCCxDrBYMLEOwFhAsQ7QWFCxDuBYcLEO8FiQtL8AWKC70D8QWNCxDyBY8LS_MFkAu-A_QFkgsQ9QWTCxD2BZQLS_cFlwu_A_gFmAvFA_kFmQsh-gWaCyH7BZsLIfwFnAsh_QWdCyH-BZ8LIf8FoQtLgAaiC8YDgQalCyGCBqcLS4MGqAvHA4QGqgshhQarCyGGBqwLS4cGrwvIA4gGsAvOAw"
};
async function decodeBase64AsWasm(wasmBase64) {
  const { Buffer: Buffer2 } = await import("node:buffer");
  const wasmArray = Buffer2.from(wasmBase64, "base64");
  return new WebAssembly.Module(wasmArray);
}
config.compilerWasm = {
  getRuntime: async () => await import("@prisma/client/runtime/query_compiler_fast_bg.postgresql.mjs"),
  getQueryCompilerWasmModule: async () => {
    const { wasm } = await import("@prisma/client/runtime/query_compiler_fast_bg.postgresql.wasm-base64.mjs");
    return await decodeBase64AsWasm(wasm);
  },
  importName: "./query_compiler_fast_bg.js"
};
function getPrismaClientClass() {
  return runtime.getPrismaClient(config);
}

// generated/prisma/internal/prismaNamespace.ts
import * as runtime2 from "@prisma/client/runtime/client";
var getExtensionContext = runtime2.Extensions.getExtensionContext;
var NullTypes2 = {
  DbNull: runtime2.NullTypes.DbNull,
  JsonNull: runtime2.NullTypes.JsonNull,
  AnyNull: runtime2.NullTypes.AnyNull
};
var TransactionIsolationLevel = runtime2.makeStrictEnum({
  ReadUncommitted: "ReadUncommitted",
  ReadCommitted: "ReadCommitted",
  RepeatableRead: "RepeatableRead",
  Serializable: "Serializable"
});
var defineExtension = runtime2.Extensions.defineExtension;

// generated/prisma/client.ts
globalThis["__dirname"] = path.dirname(fileURLToPath(import.meta.url));
var PrismaClient = getPrismaClientClass();

// lib/prisma.ts
var connectionString = `${process.env.DATABASE_URL}`;
var adapter = new PrismaPg({ connectionString });
var prisma = new PrismaClient({ adapter });

// repository/base/base.repository.ts
var BaseRepository = class {
  constructor(model) {
    this.model = model;
  }
  model;
  delegate(model, tx) {
    const activeModel = model || this.model;
    const client = tx || prisma;
    return client[activeModel];
  }
  async create(args, model, tx) {
    return await this.delegate(model, tx).create(args);
  }
  async findMany(args, model, tx) {
    const queryArgs = args || {};
    if (!queryArgs.orderBy) {
      queryArgs.orderBy = { id: "desc" };
    }
    return await this.delegate(model, tx).findMany(queryArgs);
  }
  async findFirst(args, model, tx) {
    return await this.delegate(model, tx).findFirst(args);
  }
  async update(args, model, tx) {
    return await this.delegate(model, tx).update(args);
  }
  async delete(args, model, tx) {
    return await this.delegate(model, tx).delete(args);
  }
  async count(args, model, tx) {
    return await this.delegate(model, tx).count(args);
  }
};

// repository/user.repository.ts
var UserRepository = class extends BaseRepository {
  constructor() {
    super("user");
  }
  async findByUsername(username) {
    return await prisma.user.findUnique({
      where: { username },
      include: { userRoles: { include: { role: true } } }
    });
  }
};
var userRepository = new UserRepository();

// validators/user.schema.ts
import { z } from "zod";
import bcrypt from "bcrypt";
var createUserSchema = z.object({
  name: z.string().transform((v) => v === "" ? void 0 : v).optional(),
  username: z.string().min(3, "Nome de utilizador \xE9 obrigat\xF3rio").refine(async (username) => {
    const existingUser = await prisma.user.findUnique({
      where: { username }
    });
    return !existingUser;
  }, {
    message: "Este nome de utilizador j\xE1 est\xE1 em uso, escolha um outro"
  }),
  password: z.string().min(6, "A palavra-passe deve ter pelo menos 6 caracteres"),
  status: z.enum(["ACTIVE", "BLOCKED"]).optional(),
  school_id: z.union([z.string(), z.number()]).optional()
});
var getUpdateUserSchema = (userId) => z.object({
  name: z.string().transform((v) => v === "" ? void 0 : v).optional(),
  username: z.string().min(3, "Nome de utilizador \xE9 obrigat\xF3rio").refine(async (username) => {
    const existingUser = await prisma.user.findUnique({
      where: { username }
    });
    if (!existingUser) return true;
    if (userId && existingUser.id === Number(userId)) return true;
    return false;
  }, {
    message: "Este nome de utilizador j\xE1 est\xE1 em uso, escolha um outro"
  }).optional(),
  status: z.enum(["ACTIVE", "BLOCKED"]).optional(),
  school_id: z.union([z.string(), z.number()]).optional()
});
var updateSchema = getUpdateUserSchema();

// services/user.service.ts
var UserService = class extends BaseService {
  constructor() {
    super(
      userRepository,
      "user",
      {
        create: createUserSchema,
        update: getUpdateUserSchema()
      },
      {
        tenant: "scoped"
      }
    );
  }
  async create(ctx, data) {
    const validated = await createUserSchema.parseAsync(data);
    validated.password = await bcrypt2.hash(validated.password, 10);
    return super.create(ctx, validated);
  }
  async update(ctx, id, data) {
    const userId = typeof id === "number" ? id : Number(id);
    const schema = getUpdateUserSchema(userId);
    const validated = await schema.parseAsync(data);
    if (validated.password) {
      validated.password = await bcrypt2.hash(validated.password, 10);
    }
    return super.update(ctx, id, validated);
  }
};
var user_service_default = new UserService();

// routes/base/crud.routes.ts
import { Router } from "express";

// utils/error-handler.ts
import { ZodError } from "zod";
function extractPrismaError(error) {
  const candidates = [error, error?.message, error?.cause];
  for (const candidate of candidates) {
    if (candidate && typeof candidate === "object" && typeof candidate.code === "string") {
      return candidate;
    }
  }
  return null;
}
function extractUniqueFields(meta) {
  const target = meta?.target;
  if (Array.isArray(target)) return target.map(String);
  if (typeof target === "string") return [target];
  const fields = meta?.driverAdapterError?.cause?.constraint?.fields;
  if (Array.isArray(fields)) return fields.map(String);
  const originalMessage = meta?.driverAdapterError?.cause?.originalMessage;
  const match = originalMessage?.match(/"[^"]+_(.+)_key"/);
  return match ? [match[1]] : [];
}
function uniqueConstraintResponse(res, meta) {
  const modelName = meta?.modelName;
  const fields = extractUniqueFields(meta);
  if (!fields.length) {
    return res.status(409).json({ message: "J\xE1 existe um registo com estes dados." });
  }
  const where = modelName ? ` em ${modelName}` : "";
  const message = `J\xE1 existe um registo${where} com este(s) campo(s): ${fields.join(", ")}.`;
  const errors = {};
  for (const field of fields) {
    errors[field] = [`O valor informado para "${field}" j\xE1 existe.`];
  }
  return res.status(409).json({ message, errors });
}
function errorReport(res, error) {
  if (error instanceof ZodError) {
    const errors = {};
    for (const issue of error.issues) {
      const key = issue.path.join(".") || "_root";
      (errors[key] ??= []).push(issue.message);
    }
    return res.status(422).json({
      message: "Verifique os campos do formul\xE1rio",
      errors
    });
  }
  if (error instanceof CrudError) {
    const statusMap = {
      NOT_FOUND: 404,
      CHURCH_REQUIRED: 400,
      SCHOOL_REQUIRED: 400,
      FORBIDDEN: 403,
      INVALID_MODEL: 400
    };
    return res.status(statusMap[error.code] || 400).json({ message: error.message });
  }
  const prismaError = extractPrismaError(error);
  if (prismaError) {
    switch (prismaError.code) {
      case "P2002":
        return uniqueConstraintResponse(res, prismaError.meta);
      case "P2025":
        return res.status(404).json({ message: "Registo n\xE3o encontrado no sistema" });
      case "P2003":
        return res.status(400).json({ message: "Falha na rela\xE7\xE3o entre dados (Chave estrangeira inv\xE1lida)." });
      default:
        return res.status(400).json({ message: "Erro na opera\xE7\xE3o de base de dados", code: prismaError.code });
    }
  }
  if (typeof error === "object" && error !== null && "statusCode" in error && "message" in error) {
    const customError = error;
    return res.status(customError.statusCode || 400).json({
      message: typeof customError.message === "string" ? customError.message : "Ocorreu um erro na requisi\xE7\xE3o.",
      errors: customError.fieldErrors || void 0
    });
  }
  if (error instanceof Error) {
    if (error.message === "NOT_FOUND") {
      return res.status(404).json({ message: "Registo n\xE3o encontrado" });
    }
    if (error.message === "INVALID_CREDENTIALS") {
      return res.status(401).json({ message: "Nome de utilizador ou palavra-passe incorretos." });
    }
    if (error.message === "USER_BLOCKED") {
      return res.status(403).json({ message: "Este utilizador est\xE1 bloqueado." });
    }
    return res.status(400).json({ message: error.message || "Ocorreu um erro na requisi\xE7\xE3o." });
  }
  return res.status(500).json({ message: "Erro interno do servidor" });
}

// routes/base/crud.routes.ts
var CrudRoutes = class {
  constructor(service, name) {
    this.service = service;
    this.name = name;
    this.initRoutes();
  }
  service;
  name;
  router = Router();
  getContext(req) {
    const anyReq = req;
    const userId = anyReq.userId ?? anyReq.user?.id ?? anyReq.user?.userId ?? anyReq.auth?.userId ?? anyReq.auth?.id;
    return {
      schoolId: anyReq.schoolId ?? req.headers["x-school-id"],
      userId,
      isSuperAdmin: Boolean(anyReq.isSuperAdmin ?? anyReq.user?.isSuperAdmin)
    };
  }
  initRoutes() {
    const basePath = `/${this.name}`;
    this.router.get(basePath, async (req, res) => {
      try {
        const ctx = this.getContext(req);
        const items = await this.service.list(ctx, req.query);
        return res.status(200).json(items);
      } catch (error) {
        return errorReport(res, error);
      }
    });
    this.router.post(basePath, async (req, res) => {
      try {
        const ctx = this.getContext(req);
        const newItem = await this.service.create(ctx, req.body);
        return res.status(201).json(newItem);
      } catch (error) {
        return errorReport(res, error);
      }
    });
    this.router.get(`${basePath}/:id`, async (req, res) => {
      try {
        const ctx = this.getContext(req);
        const item = await this.service.find(ctx, String(req.params.id));
        return res.status(200).json(item);
      } catch (error) {
        return errorReport(res, error);
      }
    });
    this.router.put(`${basePath}/:id`, async (req, res) => {
      try {
        const ctx = this.getContext(req);
        const updatedItem = await this.service.update(ctx, String(req.params.id), req.body);
        return res.status(200).json(updatedItem);
      } catch (error) {
        return errorReport(res, error);
      }
    });
    this.router.delete(`${basePath}/:id`, async (req, res) => {
      try {
        const ctx = this.getContext(req);
        await this.service.remove(ctx, String(req.params.id));
        return res.status(200).json({ message: "Registo apagado com sucesso" });
      } catch (error) {
        return errorReport(res, error);
      }
    });
  }
};

// routes/user.routes.ts
var userRoutes = new CrudRoutes(user_service_default, "users").router;
userRoutes.put("/users/:id/password", async (req, res) => {
  try {
    const ctx = {
      schoolId: req.schoolId || req.headers["x-school-id"],
      isSuperAdmin: req.isSuperAdmin || false
    };
    const result = await user_service_default.update(ctx, String(req.params.id), req.body);
    return res.status(200).json(result);
  } catch (error) {
    return errorReport(res, error);
  }
});

// routes/auth.route.ts
import { Router as Router2 } from "express";

// services/auth.service.ts
import bcrypt3 from "bcrypt";
import jwt from "jsonwebtoken";

// validators/auth.schema.ts
import { z as z2 } from "zod";
var loginSchema = z2.object({
  username: z2.string().min(1, "O nome de utilizador \xE9 obrigat\xF3rio"),
  password: z2.string().min(1, "A palavra-passe \xE9 obrigat\xF3ria")
});

// services/auth.service.ts
var AuthService = class {
  async login(data) {
    const { username, password } = loginSchema.parse(data);
    const user = await userRepository.findByUsername(username);
    if (!user) {
      throw new Error("INVALID_CREDENTIALS");
    }
    const isPasswordValid = await bcrypt3.compare(password, user.password);
    if (!isPasswordValid) {
      throw new Error("INVALID_CREDENTIALS");
    }
    if (user.status === "BLOCKED") {
      throw new Error("USER_BLOCKED");
    }
    const secret = process.env.JWT_SECRET;
    const expiresIn = process.env.JWT_EXPIRES_IN;
    const token = jwt.sign(
      {
        userId: user.id,
        schoolId: user.school_id,
        username: user.username,
        isSuperAdmin: user.userRoles.some((e) => e.role.name == "admin" || e.role.id == 1)
      },
      secret,
      { expiresIn }
    );
    const { password: _, ...userWithoutPassword } = user;
    return {
      user: userWithoutPassword,
      token
    };
  }
  async getProfile(ctx, userId) {
    const id = Number(userId);
    const user = await userRepository.findFirst({
      where: { id, ...ctx.schoolId && !ctx.isSuperAdmin && { school_id: ctx.schoolId } }
    });
    if (!user) {
      throw new Error("NOT_FOUND");
    }
    const { password: _, ...userWithoutPassword } = user;
    return userWithoutPassword;
  }
};
var auth_service_default = new AuthService();

// routes/auth.route.ts
var authRoutes = Router2();
authRoutes.post("/auth/login", async (req, res) => {
  try {
    const result = await auth_service_default.login(req.body);
    return res.status(200).json(result);
  } catch (error) {
    return errorReport(res, error);
  }
});
authRoutes.get("/auth/me", async (req, res) => {
  try {
    const ctx = {
      schoolId: req.schoolId || req.headers["x-school-id"],
      isSuperAdmin: req.isSuperAdmin || false
    };
    const userId = req.userId || req.headers["x-user-id"];
    const result = await auth_service_default.getProfile(ctx, userId);
    return res.status(200).json(result);
  } catch (error) {
    return errorReport(res, error);
  }
});

// repository/role.repository.ts
var RoleRepository = class extends BaseRepository {
  constructor() {
    super("role");
  }
};
var roleRepository = new RoleRepository();

// validators/role.schema.ts
import { z as z3 } from "zod";
var createRoleSchema = z3.object({
  name: z3.string().min(2, "O nome do papel \xE9 obrigat\xF3rio"),
  description: z3.string().optional(),
  school_id: z3.union([z3.string(), z3.number()]).optional()
});
var updateRoleSchema = z3.object({
  name: z3.string().min(2, "O nome do papel \xE9 obrigat\xF3rio").optional(),
  description: z3.string().optional(),
  school_id: z3.union([z3.string(), z3.number()]).optional()
});

// services/role.service.ts
var RoleService = class extends BaseService {
  constructor() {
    super(
      roleRepository,
      "role",
      {
        create: createRoleSchema,
        update: updateRoleSchema
      },
      {
        tenant: "mixed"
      }
    );
  }
};
var role_service_default = new RoleService();

// routes/role.routes.ts
var roleRoutes = new CrudRoutes(role_service_default, "roles").router;

// repository/permition.repository.ts
var PermitionRepository = class extends BaseRepository {
  constructor() {
    super("permition");
  }
};
var permitionRepository = new PermitionRepository();

// validators/permition.schema.ts
import { z as z4 } from "zod";
var createPermitionSchema = z4.object({
  name: z4.string().min(2, "O nome da permiss\xE3o \xE9 obrigat\xF3rio"),
  description: z4.string().optional(),
  school_id: z4.union([z4.string(), z4.number()]).optional()
});
var updatePermitionSchema = z4.object({
  name: z4.string().min(2, "O nome da permiss\xE3o \xE9 obrigat\xF3rio").optional(),
  description: z4.string().optional(),
  school_id: z4.union([z4.string(), z4.number()]).optional()
});

// services/permition.service.ts
var PermitionService = class extends BaseService {
  constructor() {
    super(
      permitionRepository,
      "permition",
      {
        create: createPermitionSchema,
        update: updatePermitionSchema
      },
      {
        tenant: "mixed"
      }
    );
  }
};
var permition_service_default = new PermitionService();

// routes/permition.routes.ts
var permitionRoutes = new CrudRoutes(permition_service_default, "permitions").router;

// repository/user-role.repository.ts
var UserRoleRepository = class extends BaseRepository {
  constructor() {
    super("userRole");
  }
};
var userRoleRepository = new UserRoleRepository();

// validators/user-role.schema.ts
import { z as z5 } from "zod";
var createUserRoleSchema = z5.object({
  user_id: z5.union([z5.string(), z5.number()]),
  role_id: z5.union([z5.string(), z5.number()]),
  school_id: z5.union([z5.string(), z5.number()]).optional()
});
var updateUserRoleSchema = z5.object({
  user_id: z5.union([z5.string(), z5.number()]).optional(),
  role_id: z5.union([z5.string(), z5.number()]).optional(),
  school_id: z5.union([z5.string(), z5.number()]).optional()
});

// services/user-role.service.ts
var UserRoleService = class extends BaseService {
  constructor() {
    super(
      userRoleRepository,
      "userRole",
      {
        create: createUserRoleSchema,
        update: updateUserRoleSchema
      },
      {
        tenant: "mixed",
        include: { role: true, user: true }
      }
    );
  }
};
var user_role_service_default = new UserRoleService();

// routes/user-role.routes.ts
var userRoleRoutes = new CrudRoutes(user_role_service_default, "user-roles").router;

// repository/role-permition.repository.ts
var RolePermitionRepository = class extends BaseRepository {
  constructor() {
    super("rolePermition");
  }
};
var rolePermitionRepository = new RolePermitionRepository();

// validators/role-permition.schema.ts
import { z as z6 } from "zod";
var createRolePermitionSchema = z6.object({
  role_id: z6.union([z6.string(), z6.number()]),
  permition_id: z6.union([z6.string(), z6.number()]),
  school_id: z6.union([z6.string(), z6.number()]).optional()
});
var updateRolePermitionSchema = z6.object({
  role_id: z6.union([z6.string(), z6.number()]).optional(),
  permition_id: z6.union([z6.string(), z6.number()]).optional(),
  school_id: z6.union([z6.string(), z6.number()]).optional()
});

// services/role-permition.service.ts
var RolePermitionService = class extends BaseService {
  constructor() {
    super(
      rolePermitionRepository,
      "rolePermition",
      {
        create: createRolePermitionSchema,
        update: updateRolePermitionSchema
      },
      {
        tenant: "scoped",
        include: { role: true, permition: true }
      }
    );
  }
};
var role_permition_service_default = new RolePermitionService();

// routes/role-permition.routes.ts
var rolePermitionRoutes = new CrudRoutes(role_permition_service_default, "role-permitions").router;

// middlewares/auth.middleware.ts
import jwt2 from "jsonwebtoken";
import "dotenv/config";
function authMiddleware(req, res, next) {
  if (req.path.includes("/auth/login") || req.path === "/") return next();
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "TOKEN_MISSING" });
  }
  const token = authHeader.split(" ")[1];
  const secret = process.env.JWT_SECRET;
  try {
    const decoded = jwt2.verify(token, secret);
    const isMasterAdmin = decoded.isSuperAdmin === true;
    req.userId = decoded.userId;
    req.schoolId = isMasterAdmin ? void 0 : decoded.schoolId;
    req.isSuperAdmin = isMasterAdmin;
    return next();
  } catch (err) {
    return res.status(401).json({ message: "TOKEN_INVALID_OR_EXPIRED", error: err.message });
  }
}

// repository/year.repository.ts
var YearRepository = class extends BaseRepository {
  constructor() {
    super("year");
  }
};
var yearRepository = new YearRepository();

// validators/year.schema.ts
import { z as z7 } from "zod";
var isEmptyDate = (val) => {
  if (val === null || val === void 0) return true;
  if (typeof val === "string" && val.trim() === "") return true;
  return false;
};
var isValidDateString = (val) => {
  if (typeof val !== "string") return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  return !Number.isNaN(Date.parse(trimmed));
};
var yearBaseSchema = z7.object({
  name: z7.string({
    error: "O nome \xE9 obrigat\xF3rio",
    required_error: "O nome \xE9 obrigat\xF3rio",
    invalid_type_error: "O nome \xE9 inv\xE1lido"
  }).trim().min(1, "O nome \xE9 obrigat\xF3rio"),
  startdate: z7.any(),
  enddate: z7.any(),
  isCurrent: z7.boolean().optional(),
  school_id: z7.number({
    error: "O school_id \xE9 inv\xE1lido",
    required_error: "O school_id \xE9 obrigat\xF3rio",
    invalid_type_error: "O school_id \xE9 inv\xE1lido"
  }).optional().nullable()
});
var validateYearDates = (data, ctx, requireBoth) => {
  const hasStartField = "startdate" in data;
  const hasEndField = "enddate" in data;
  let startValid = true;
  let endValid = true;
  if (requireBoth || hasStartField) {
    if (isEmptyDate(data.startdate)) {
      startValid = false;
      ctx.addIssue({
        code: z7.ZodIssueCode.custom,
        path: ["startdate"],
        message: "A data de in\xEDcio \xE9 obrigat\xF3ria"
      });
    } else if (!isValidDateString(data.startdate)) {
      startValid = false;
      ctx.addIssue({
        code: z7.ZodIssueCode.custom,
        path: ["startdate"],
        message: "A data de in\xEDcio \xE9 inv\xE1lida"
      });
    }
  }
  if (requireBoth || hasEndField) {
    if (isEmptyDate(data.enddate)) {
      endValid = false;
      ctx.addIssue({
        code: z7.ZodIssueCode.custom,
        path: ["enddate"],
        message: "A data de fim \xE9 obrigat\xF3ria"
      });
    } else if (!isValidDateString(data.enddate)) {
      endValid = false;
      ctx.addIssue({
        code: z7.ZodIssueCode.custom,
        path: ["enddate"],
        message: "A data de fim \xE9 inv\xE1lida"
      });
    }
  }
  if (startValid && endValid && data.startdate && data.enddate) {
    const start = new Date(String(data.startdate).trim()).getTime();
    const end = new Date(String(data.enddate).trim()).getTime();
    if (!Number.isNaN(start) && !Number.isNaN(end) && end < start) {
      ctx.addIssue({
        code: z7.ZodIssueCode.custom,
        path: ["enddate"],
        message: "A data de fim deve ser igual ou posterior \xE0 data de in\xEDcio"
      });
    }
  }
};
var createYearSchema = yearBaseSchema.superRefine((data, ctx) => {
  validateYearDates(data, ctx, true);
});
var updateYearSchema = yearBaseSchema.partial().superRefine((data, ctx) => {
  validateYearDates(data, ctx, false);
});

// utils/year.utils.ts
var NON_MODEL_FIELDS = ["id", "schoolId", "isSuperAdmin", "createdAt", "updatedAt"];
var DATE_FIELDS = ["startdate", "enddate"];
function normalizeDateField(value) {
  if (value === void 0) return void 0;
  if (value === null || value === "") return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed;
}
function sanitizeModelUpdateData(data, extraIgnoredFields = []) {
  const ignored = /* @__PURE__ */ new Set([...NON_MODEL_FIELDS, ...extraIgnoredFields]);
  const clean2 = {};
  for (const [key, value] of Object.entries(data || {})) {
    if (ignored.has(key)) continue;
    clean2[key] = DATE_FIELDS.includes(key) ? normalizeDateField(value) : value;
  }
  return clean2;
}
function buildOtherActiveYearsFilter(context = {}, excludeId) {
  const where = {
    isCurrent: true
  };
  const targetExcludeId = excludeId ?? context?.id ?? context?.data?.id;
  if (targetExcludeId !== null && targetExcludeId !== void 0 && targetExcludeId !== "") {
    where.id = { not: Number(targetExcludeId) };
  }
  const rawSchoolId = context?.schoolId ?? context?.school_id ?? context?.data?.school_id;
  if (rawSchoolId !== null && rawSchoolId !== void 0 && rawSchoolId !== "") {
    where.school_id = Number(rawSchoolId);
  }
  return where;
}
async function deactivateOtherActiveYears(repository, context = {}, excludeId) {
  const yearDelegate = context?.tx?.year || prisma?.year || repository?.prisma?.year || repository?.model;
  const where = buildOtherActiveYearsFilter(context, excludeId);
  if (typeof yearDelegate?.updateMany === "function") {
    await yearDelegate.updateMany({
      where,
      data: { isCurrent: false }
    });
  }
}

// services/year.service.ts
var YearService = class extends BaseService {
  constructor() {
    super(
      yearRepository,
      "year",
      {
        create: createYearSchema,
        update: updateYearSchema
      },
      {
        tenant: "mixed"
      }
    );
  }
  async beforeCreate(data, ctx) {
    const cleanData = sanitizeModelUpdateData(data);
    if (cleanData?.isCurrent === true) {
      await deactivateOtherActiveYears(yearRepository, { ...ctx, data: cleanData });
    }
    return cleanData;
  }
  async beforeUpdate(data, ctx) {
    const cleanData = sanitizeModelUpdateData(data);
    if (cleanData?.isCurrent === true) {
      await deactivateOtherActiveYears(yearRepository, { ...ctx, data: cleanData }, data?.id);
    }
    return cleanData;
  }
};
var year_service_default = new YearService();

// routes/year.routes.ts
var yearRoutes = new CrudRoutes(year_service_default, "years").router;

// repository/course.repository.ts
var CourseRepository = class extends BaseRepository {
  constructor() {
    super("course");
  }
};
var courseRepository = new CourseRepository();

// validators/course.schema.ts
import { z as z8 } from "zod";
var createCourseSchema = z8.object({
  name: z8.string({ required_error: "O nome \xE9 obrigat\xF3rio" }).min(1, "O nome \xE9 obrigat\xF3rio"),
  code: z8.string({ required_error: "O c\xF3digo \xE9 obrigat\xF3rio" }).min(1, "O c\xF3digo \xE9 obrigat\xF3rio"),
  description: z8.string().optional().nullable(),
  school_id: z8.number({ required_error: "O school_id \xE9 obrigat\xF3rio" }).optional().nullable()
});
var updateCourseSchema = createCourseSchema.partial();

// services/course.service.ts
var CourseService = class extends BaseService {
  constructor() {
    super(
      courseRepository,
      "course",
      {
        create: createCourseSchema,
        update: updateCourseSchema
      },
      {
        tenant: "mixed",
        include: {
          classcourses: {
            include: {
              class: true
            }
          }
        }
      }
    );
  }
};
var course_service_default = new CourseService();

// routes/course.routes.ts
var courseRoutes = new CrudRoutes(course_service_default, "courses").router;

// repository/subject.repository.ts
var SubjectRepository = class extends BaseRepository {
  constructor() {
    super("subject");
  }
};
var subjectRepository = new SubjectRepository();

// validators/subject.schema.ts
import { z as z9 } from "zod";
var createSubjectSchema = z9.object({
  code: z9.string({ required_error: "O c\xF3digo \xE9 obrigat\xF3rio" }).min(1, "O c\xF3digo \xE9 obrigat\xF3rio"),
  name: z9.string({ required_error: "O nome \xE9 obrigat\xF3rio" }).min(1, "O nome \xE9 obrigat\xF3rio"),
  description: z9.string().optional().nullable(),
  school_id: z9.number().optional().nullable()
});
var updateSubjectSchema = createSubjectSchema.partial();

// services/subject.service.ts
var SubjectService = class extends BaseService {
  constructor() {
    super(
      subjectRepository,
      "subject",
      {
        create: createSubjectSchema,
        update: updateSubjectSchema
      },
      {
        tenant: "mixed"
      }
    );
  }
};
var subject_service_default = new SubjectService();

// routes/subject.routes.ts
var subjectRoutes = new CrudRoutes(subject_service_default, "subjects").router;

// repository/class.repository.ts
var ClassRepository = class extends BaseRepository {
  constructor() {
    super("class");
  }
};
var classRepository = new ClassRepository();

// validators/class.schema.ts
import { z as z10 } from "zod";
var createClassSchema = z10.object({
  name: z10.string({ required_error: "O nome \xE9 obrigat\xF3rio" }).min(1, "O nome \xE9 obrigat\xF3rio")
});
var updateClassSchema = createClassSchema.partial();

// services/class.service.ts
var ClassService = class extends BaseService {
  constructor() {
    super(
      classRepository,
      "class",
      {
        create: createClassSchema,
        update: updateClassSchema
      },
      {
        tenant: "mixed",
        include: {
          class_subjects: {
            include: {
              subject: true
            }
          },
          classcourses: {
            include: {
              course: true
            }
          }
        }
      }
    );
  }
};
var class_service_default = new ClassService();

// routes/class.routes.ts
var classRoutes = new CrudRoutes(class_service_default, "classes").router;

// repository/room.repository.ts
var RoomRepository = class extends BaseRepository {
  constructor() {
    super("room");
  }
};
var roomRepository = new RoomRepository();

// validators/room.schema.ts
import { z as z11 } from "zod";
var createRoomSchema = z11.object({
  name: z11.string({ required_error: "O nome \xE9 obrigat\xF3rio" }).min(1, "O nome \xE9 obrigat\xF3rio"),
  school_id: z11.number({ required_error: "O school_id \xE9 obrigat\xF3rio" }).optional().nullable()
});
var updateRoomSchema = createRoomSchema.partial();

// services/room.service.ts
var RoomService = class extends BaseService {
  constructor() {
    super(
      roomRepository,
      "room",
      {
        create: createRoomSchema,
        update: updateRoomSchema
      },
      {
        tenant: "mixed"
      }
    );
  }
};
var room_service_default = new RoomService();

// routes/room.routes.ts
var roomRoutes = new CrudRoutes(room_service_default, "rooms").router;

// repository/group.repository.ts
var GroupRepository = class extends BaseRepository {
  constructor() {
    super("group");
  }
};
var groupRepository = new GroupRepository();

// validators/group.schema.ts
import { z as z12 } from "zod";
var createGroupSchema = z12.object({
  name: z12.string({ required_error: "O nome \xE9 obrigat\xF3rio" }).min(1, "O nome \xE9 obrigat\xF3rio"),
  school_id: z12.number({ required_error: "O school_id \xE9 obrigat\xF3rio" }).optional().nullable()
});
var updateGroupSchema = createGroupSchema.partial();

// services/group.service.ts
var GroupService = class extends BaseService {
  constructor() {
    super(
      groupRepository,
      "group",
      {
        create: createGroupSchema,
        update: updateGroupSchema
      },
      {
        tenant: "mixed"
      }
    );
  }
};
var group_service_default = new GroupService();

// routes/group.routes.ts
var groupRoutes = new CrudRoutes(group_service_default, "groups").router;

// utils/groupconfig-validation.ts
var classesIsentas = [
  "pr\xE9-inicia\xE7\xE3o",
  "pre-iniciacao",
  "1\xAA classe",
  "2\xAA classe",
  "3\xAA classe",
  "4\xAA classe",
  "5\xAA classe",
  "6\xAA classe",
  "7\xAA classe",
  "8\xAA classe",
  "9\xAA classe"
];
var normalizeText = (value) => value.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
var normalizedExemptClasses = classesIsentas.map(normalizeText);
async function validateGroupconfigBusinessRules(repository, data, excludeId, tx) {
  const fieldErrors = {};
  const messages = [];
  if (data.class_id) {
    const classRecord = tx ? await tx.class.findUnique({ where: { id: Number(data.class_id) } }) : await repository.findFirst({ where: { id: Number(data.class_id) } }, "class");
    if (classRecord?.name) {
      const normalizedClassName = normalizeText(classRecord.name);
      const isExempt = normalizedExemptClasses.some(
        (exempt) => normalizedClassName.startsWith(exempt)
      );
      if (!isExempt && (!data.course_id || Number(data.course_id) <= 0)) {
        fieldErrors.course_id = ["O curso \xE9 obrigat\xF3rio para esta classe."];
        messages.push("Verifique os campos do formul\xE1rio");
      }
    }
  }
  if (data.period_id && data.year_id && (data.group_id || data.room_id)) {
    const periodId = Number(data.period_id);
    const yearId = Number(data.year_id);
    const include = {
      group: true,
      room: true,
      course: true,
      class: true
    };
    const baseWhere = {
      year_id: yearId,
      period_id: periodId,
      ...excludeId ? { id: { not: Number(excludeId) } } : {}
    };
    const findConflict = async (extraWhere) => {
      const queryArgs = { where: { ...baseWhere, ...extraWhere }, include };
      return tx ? await tx.groupconfig.findFirst(queryArgs) : await repository.findFirst(queryArgs, "groupconfig");
    };
    const describe = (config2) => `(Configura\xE7\xE3o existente: ${config2.name}, Classe: ${config2.class?.name || "N/A"}, Curso: ${config2.course?.name || "N/A"})`;
    if (data.group_id) {
      const groupConflict = await findConflict({ group_id: Number(data.group_id) });
      if (groupConflict) {
        fieldErrors.group_id = ["A turma j\xE1 se encontra ocupada neste hor\xE1rio."];
        messages.push(
          `A turma (${groupConflict.group?.name || "j\xE1 seleccionada"}) j\xE1 est\xE1 associada a outro espa\xE7o/turma neste per\xEDodo e ano lectivo ${describe(groupConflict)}.`
        );
      }
    }
    if (data.room_id) {
      const roomConflict = await findConflict({ room_id: Number(data.room_id) });
      if (roomConflict) {
        fieldErrors.room_id = ["A sala j\xE1 se encontra ocupada neste hor\xE1rio."];
        messages.push(
          `A sala (${roomConflict.room?.name || "j\xE1 seleccionada"}) j\xE1 est\xE1 associada a outro espa\xE7o/turma neste per\xEDodo e ano lectivo ${describe(roomConflict)}.`
        );
      }
    }
  }
  if (Object.keys(fieldErrors).length > 0) {
    throw {
      statusCode: 422,
      message: messages[0] || "Verifique os campos do formul\xE1rio",
      fieldErrors
    };
  }
}

// repository/groupconfig.repository.ts
var GroupconfigRepository = class extends BaseRepository {
  constructor() {
    super("groupconfig");
  }
  async createRows(items) {
    return await prisma.$transaction(async (tx) => {
      const created = [];
      const fieldErrors = {};
      let firstMessage = "";
      const addError = (rowIndex, field, message) => {
        const key = `rows.${rowIndex}.${field}`;
        if (!fieldErrors[key]) {
          fieldErrors[key] = [message];
        }
      };
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        let rowHasError = false;
        for (let j = 0; j < i; j++) {
          const previous = items[j];
          const sameSlot = Number(previous.year_id) === Number(item.year_id) && Number(previous.period_id) === Number(item.period_id);
          if (!sameSlot) continue;
          if (item.group_id && Number(previous.group_id) === Number(item.group_id)) {
            addError(i, "group_id", `A turma j\xE1 se encontra ocupada neste hor\xE1rio (conflito com a linha #${j + 1}).`);
            rowHasError = true;
            if (!firstMessage) {
              firstMessage = `Linha #${i + 1}: a turma j\xE1 est\xE1 associada \xE0 linha #${j + 1} neste per\xEDodo e ano lectivo.`;
            }
          }
          if (item.room_id && Number(previous.room_id) === Number(item.room_id)) {
            addError(i, "room_id", `A sala j\xE1 se encontra ocupada neste hor\xE1rio (conflito com a linha #${j + 1}).`);
            rowHasError = true;
            if (!firstMessage) {
              firstMessage = `Linha #${i + 1}: a sala j\xE1 est\xE1 associada \xE0 linha #${j + 1} neste per\xEDodo e ano lectivo.`;
            }
          }
        }
        try {
          await validateGroupconfigBusinessRules(this, item, void 0, tx);
        } catch (err) {
          if (!err?.statusCode && !err?.fieldErrors) {
            throw err;
          }
          rowHasError = true;
          if (!firstMessage) {
            firstMessage = `Linha #${i + 1}: ${err?.message || "erro de valida\xE7\xE3o."}`;
          }
          if (err?.fieldErrors) {
            for (const [key, value] of Object.entries(err.fieldErrors)) {
              const cleanKey = key.replace(/^rows\.\d+\./, "").replace(/^\d+\./, "");
              if (Array.isArray(value) && value.length > 0) {
                addError(i, cleanKey, String(value[0]));
              }
            }
          } else {
            addError(i, "name", err?.message || `Erro na linha #${i + 1}.`);
          }
        }
        if (!rowHasError) {
          const record = await tx.groupconfig.create({ data: item });
          created.push(record);
        }
      }
      if (Object.keys(fieldErrors).length > 0) {
        throw {
          statusCode: 422,
          message: firstMessage || "Verifique os campos do formul\xE1rio",
          fieldErrors
        };
      }
      return created;
    });
  }
  async create(args, model, tx) {
    const data = args?.data;
    if (Array.isArray(data)) {
      return await this.createRows(data);
    }
    if (data) {
      await validateGroupconfigBusinessRules(this, data, void 0, tx);
    }
    return await super.create(args, model, tx);
  }
  async update(args, model, tx) {
    const data = args?.data;
    const recordId = args?.where?.id;
    if (data && recordId) {
      const current = await this.findFirst({ where: { id: recordId } }, model, tx);
      if (current) {
        if (data.total_slots !== void 0 && data.total_slots !== null && Number(data.total_slots) < Number(current.total_enrolled ?? 0)) {
          throw {
            statusCode: 422,
            message: `O total de vagas (${data.total_slots}) n\xE3o pode ser inferior aos matriculados (${current.total_enrolled}).`,
            fieldErrors: { total_slots: ["Menor que o total de alunos matriculados."] }
          };
        }
        await validateGroupconfigBusinessRules(
          this,
          {
            group_id: data.group_id ?? current.group_id,
            room_id: data.room_id ?? current.room_id,
            period_id: data.period_id ?? current.period_id,
            year_id: data.year_id ?? current.year_id,
            class_id: data.class_id ?? current.class_id,
            course_id: data.course_id ?? current.course_id
          },
          recordId,
          tx
        );
      }
    }
    return await super.update(args, model, tx);
  }
};
var groupconfigRepository = new GroupconfigRepository();

// validators/groupconfig.schema.ts
import { z as z13 } from "zod";
var requiredId = (label) => z13.coerce.number({
  required_error: `${label} \xE9 obrigat\xF3rio(a)`,
  invalid_type_error: `${label} inv\xE1lido(a)`
}).int(`${label} inv\xE1lido(a)`).positive(`${label} \xE9 obrigat\xF3rio(a)`);
var groupconfigItemSchema = z13.object({
  name: z13.string({ required_error: "O nome \xE9 obrigat\xF3rio" }).trim().min(1, "O nome \xE9 obrigat\xF3rio"),
  total_slots: z13.coerce.number({
    required_error: "O total de vagas \xE9 obrigat\xF3rio",
    invalid_type_error: "Informe um n\xFAmero v\xE1lido"
  }).int("O n\xFAmero de vagas deve ser inteiro").min(1, "A turma deve ter pelo menos 1 vaga"),
  group_id: requiredId("A turma"),
  year_id: requiredId("O ano lectivo"),
  course_id: requiredId("O curso"),
  class_id: requiredId("A classe"),
  period_id: requiredId("O turno"),
  room_id: requiredId("A sala"),
  school_id: z13.coerce.number().int().positive().nullable().optional()
});
var createGroupconfigSchema = groupconfigItemSchema;
var createGroupconfigBatchSchema = z13.array(groupconfigItemSchema).min(1, "Adicione pelo menos uma configura\xE7\xE3o");
var updateGroupconfigSchema = groupconfigItemSchema.partial();

// services/groupconfig.service.ts
var GroupconfigService = class extends BaseService {
  constructor() {
    super(
      groupconfigRepository,
      "groupconfig",
      {
        create: createGroupconfigSchema,
        update: updateGroupconfigSchema
      },
      {
        tenant: "mixed",
        include: {
          room: true,
          class: true,
          group: true,
          period: true,
          course: true,
          year: true,
          school: true
        }
      }
    );
  }
  async beforeCreate(data, _ctx) {
    return { ...data, total_enrolled: 0 };
  }
  async create(ctx, data, model, customSchema) {
    if (!Array.isArray(data)) {
      return await super.create(ctx, data, model, customSchema);
    }
    const m = this.getModel(model);
    const parsed = createGroupconfigBatchSchema.safeParse(data);
    if (!parsed.success) {
      const fieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.length > 0 ? `rows.${issue.path.join(".")}` : "rows.0.name";
        (fieldErrors[key] ||= []).push(issue.message);
      }
      throw {
        statusCode: 422,
        message: "Verifique os campos do formul\xE1rio",
        fieldErrors
      };
    }
    const items = [];
    for (const item of parsed.data) {
      const withDefaults = await this.beforeCreate(item, ctx);
      items.push(this.prepareData(m, ctx, withDefaults, true));
    }
    return await this.repository.create({ data: items }, m);
  }
};
var groupconfig_service_default = new GroupconfigService();

// routes/groupconfig.routes.ts
var groupconfigRoutes = new CrudRoutes(groupconfig_service_default, "groupconfigs").router;

// repository/period.repository.ts
var PeriodRepository = class extends BaseRepository {
  constructor() {
    super("period");
  }
};
var periodRepository = new PeriodRepository();

// validators/period.schema.ts
import { z as z14 } from "zod";
var createPeriodSchema = z14.object({
  name: z14.string({ required_error: "O nome \xE9 obrigat\xF3rio" }).min(1, "O nome \xE9 obrigat\xF3rio"),
  description: z14.string().optional().nullable(),
  starthour: z14.string().optional().nullable(),
  endhour: z14.string().optional().nullable(),
  school_id: z14.number({ required_error: "O school_id \xE9 obrigat\xF3rio" }).optional().nullable()
});
var updatePeriodSchema = createPeriodSchema.partial();

// services/period.service.ts
var PeriodService = class extends BaseService {
  constructor() {
    super(
      periodRepository,
      "period",
      {
        create: createPeriodSchema,
        update: updatePeriodSchema
      },
      {
        tenant: "mixed"
      }
    );
  }
};
var period_service_default = new PeriodService();

// routes/preiod.routes.ts
var periodRoutes = new CrudRoutes(period_service_default, "periods").router;

// repository/register.repository.ts
var RegisterRepository = class extends BaseRepository {
  constructor() {
    super("register");
  }
};
var registerRepository = new RegisterRepository();

// validators/register.schema.ts
import { z as z15 } from "zod";
var createRegisterSchema = z15.object({
  registnum: z15.union([z15.number(), z15.string(), z15.null(), z15.undefined()]).transform((val) => val !== null && val !== void 0 && val !== "" ? Number(val) : null).optional().nullable(),
  student_id: z15.any().transform((val) => val !== null && val !== void 0 && val !== "" ? Number(val) : null).refine((val) => val !== null && !isNaN(val), {
    message: "O aluno \xE9 obrigat\xF3rio"
  }),
  groupconfig_id: z15.any().transform((val) => val !== null && val !== void 0 && val !== "" ? Number(val) : null).refine((val) => val !== null && !isNaN(val), {
    message: "A turma configurada \xE9 obrigat\xF3ria"
  }),
  year_id: z15.any().transform((val) => val !== null && val !== void 0 && val !== "" ? Number(val) : null).refine((val) => val !== null && !isNaN(val), {
    message: "O ano \xE9 obrigat\xF3rio"
  }),
  date: z15.string().datetime({ required_error: "A data \xE9 obrigat\xF3ria" }),
  status: z15.string().optional().nullable(),
  school_id: z15.any().transform((val) => val !== null && val !== void 0 && val !== "" ? Number(val) : null).optional().nullable()
});
var updateRegisterSchema = createRegisterSchema.partial();

// utils/formaters.ts
import bcrypt4 from "bcrypt";
var PROCESS_MIN_DIGITS = 4;
var formatCapitalized = (name) => {
  return name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
};
var formatUsername = (name) => {
  return name.toLowerCase().trim().replace(/\s+/g, ".");
};
var formatPassword = async (password) => {
  return await bcrypt4.hash(password, 10);
};
var formatProcessNum = (value, year) => {
  const currentYear = String(year || (/* @__PURE__ */ new Date()).getFullYear());
  const strValue = String(value).trim();
  if (strValue.startsWith(currentYear) && strValue.length > currentYear.length) {
    const seq = strValue.slice(currentYear.length);
    return `${currentYear}${seq.padStart(PROCESS_MIN_DIGITS, "0")}`;
  }
  const cleanNum = String(Number(strValue)).padStart(PROCESS_MIN_DIGITS, "0");
  return `${currentYear}${cleanNum}`;
};

// utils/process-number.ts
var nextProcessNum = async (tx) => {
  const client = tx || prisma;
  const currentYear = String((/* @__PURE__ */ new Date()).getFullYear());
  const last = await client.student.findFirst({
    where: {
      processnum: {
        startsWith: currentYear
      }
    },
    orderBy: { processnum: "desc" },
    select: { processnum: true }
  });
  if (!last || !last.processnum) {
    return formatProcessNum(1, currentYear);
  }
  const currentSeq = parseInt(last.processnum.slice(currentYear.length), 10);
  const nextSeq = isNaN(currentSeq) ? 1 : currentSeq + 1;
  return formatProcessNum(nextSeq, currentYear);
};
var nextTeacherCodeNum = async (tx) => {
  const client = tx || prisma;
  const currentYear = (/* @__PURE__ */ new Date()).getFullYear();
  const shortYear = currentYear % 100;
  const prefix = `pr${shortYear}`;
  const last = await client.teacher.findFirst({
    where: {
      codenumber: {
        startsWith: prefix
      }
    },
    orderBy: {
      codenumber: "desc"
    },
    select: {
      codenumber: true
    }
  });
  if (!last || !last.codenumber) {
    return `${prefix}0001`;
  }
  const currentSeq = parseInt(last.codenumber.slice(prefix.length), 10);
  const nextSeq = isNaN(currentSeq) ? 1 : currentSeq + 1;
  return `${prefix}${String(nextSeq).padStart(4, "0")}`;
};
var nextRegisterProcessNum = async (tx) => {
  const client = tx || prisma;
  const currentYear = (/* @__PURE__ */ new Date()).getFullYear();
  const shortYear = currentYear % 100;
  const yearPrefix = shortYear * 1e4;
  const last = await client.register.findFirst({
    where: {
      registnum: {
        gte: yearPrefix,
        lt: yearPrefix + 1e4
      }
    },
    orderBy: {
      registnum: "desc"
    },
    select: {
      registnum: true
    }
  });
  if (!last || !last.registnum) {
    return yearPrefix + 1;
  }
  return last.registnum + 1;
};

// services/register.service.ts
var fullGroupError = () => ({
  statusCode: 422,
  message: "Esta turma j\xE1 n\xE3o tem vagas dispon\xEDveis.",
  fieldErrors: { groupconfig_id: ["Esta turma j\xE1 n\xE3o tem vagas dispon\xEDveis."] }
});
var RegisterService = class extends BaseService {
  constructor() {
    super(
      registerRepository,
      "register",
      {
        create: createRegisterSchema,
        update: updateRegisterSchema
      },
      {
        tenant: "mixed",
        include: {
          student: {
            include: {
              user: {
                include: {
                  person: true
                }
              }
            }
          },
          school: true,
          groupconfig: true,
          year: true
        }
      }
    );
  }
  async beforeCreate(data, _ctx) {
    let body = data;
    if (body) {
      if (body.registnum === null || body.registnum === void 0 || body.registnum === "") {
        body.registnum = await nextRegisterProcessNum();
      } else {
        body.registnum = Number(body.registnum);
      }
    }
    return body;
  }
  async create(ctx, data, model, customSchema) {
    const m = this.getModel(model);
    const schema = customSchema || this.schemas?.create;
    let validated = schema ? await schema.parseAsync(data) : data;
    validated = await this.beforeCreate(validated, ctx);
    const prepared = this.prepareData(m, ctx, validated, true);
    const groupconfigId = prepared?.groupconfig_id ? Number(prepared.groupconfig_id) : null;
    if (!groupconfigId) {
      return await this.repository.create({ data: prepared }, m);
    }
    return await prisma.$transaction(async (tx) => {
      const config2 = await tx.groupconfig.findUnique({ where: { id: groupconfigId } });
      if (!config2) {
        throw {
          statusCode: 422,
          message: "Configura\xE7\xE3o de turma n\xE3o encontrada.",
          fieldErrors: { groupconfig_id: ["Configura\xE7\xE3o de turma n\xE3o encontrada."] }
        };
      }
      if (Number(config2.total_enrolled) >= Number(config2.total_slots)) {
        throw fullGroupError();
      }
      const updated = await tx.groupconfig.updateMany({
        where: { id: groupconfigId, total_enrolled: { lt: config2.total_slots } },
        data: { total_enrolled: { increment: 1 } }
      });
      if (updated.count === 0) {
        throw fullGroupError();
      }
      return await this.repository.create({ data: prepared }, m, tx);
    });
  }
};
var register_service_default = new RegisterService();

// routes/register.routes.ts
var registerRoutes = new CrudRoutes(register_service_default, "registers").router;

// repository/teacherocupation.repository.ts
var TeacherocupationRepository = class extends BaseRepository {
  constructor() {
    super("teacherocupation");
  }
};
var teacherocupationRepository = new TeacherocupationRepository();

// validators/teacherocupation.schema.ts
import { z as z16 } from "zod";
var createTeacherocupationSchema = z16.object({
  teacher_id: z16.number({ required_error: "O professor \xE9 obrigat\xF3rio" }),
  subject_id: z16.number({ required_error: "A disciplina \xE9 obrigat\xF3ria" }),
  year_id: z16.number({ required_error: "O ano \xE9 obrigat\xF3rio" }),
  groupconfig_id: z16.number().optional().nullable(),
  school_id: z16.number().optional().nullable()
});
var updateTeacherocupationSchema = createTeacherocupationSchema.partial();

// services/teacherocupation.service.ts
var TeacherocupationService = class extends BaseService {
  constructor() {
    super(
      teacherocupationRepository,
      "teacherocupation",
      {
        create: createTeacherocupationSchema,
        update: updateTeacherocupationSchema
      },
      {
        tenant: "mixed",
        include: {
          teacher: {
            include: {
              user: {
                include: {
                  person: true
                }
              }
            }
          },
          subject: true,
          year: true
        }
      }
    );
  }
};
var teacherocupation_service_default = new TeacherocupationService();

// routes/teacherocupation.routes.ts
var teacherocupationRoutes = new CrudRoutes(teacherocupation_service_default, "teacherocupations").router;

// repository/classcourse.repository.ts
var ClasscourseRepository = class extends BaseRepository {
  constructor() {
    super("classcourse");
  }
};
var classcourseRepository = new ClasscourseRepository();

// validators/classcourse.schema.ts
import { z as z17 } from "zod";
var createClasscourseSchema = z17.object({
  course_id: z17.number(),
  class_id: z17.number(),
  school_id: z17.number().optional()
});
var updateClasscourseSchema = z17.object({
  course_id: z17.number().optional(),
  class_id: z17.number().optional(),
  school_id: z17.number().optional()
});

// services/classcourse.service.ts
var ClasscourseService = class extends BaseService {
  constructor() {
    super(
      classcourseRepository,
      "classcourse",
      {
        create: createClasscourseSchema,
        update: updateClasscourseSchema
      },
      {
        tenant: "mixed",
        include: {
          class: true,
          course: true
        }
      }
    );
  }
};
var classcourse_service_default = new ClasscourseService();

// routes/classcourse.routes.ts
var classcourseRoutes = new CrudRoutes(classcourse_service_default, "classcourses").router;

// repository/class-subject.repository.ts
var ClassSubjectRepository = class extends BaseRepository {
  constructor() {
    super("classSubject");
  }
};
var classSubjectRepository = new ClassSubjectRepository();

// validators/class-subject.schema.ts
import { z as z18 } from "zod";
var createClassSubjectSchema = z18.object({
  subject_id: z18.number(),
  class_id: z18.number(),
  school_id: z18.number().optional()
});
var updateClassSubjectSchema = z18.object({
  subject_id: z18.number().optional(),
  class_id: z18.number().optional(),
  school_id: z18.number().optional()
});

// services/class-subject.service.ts
var ClassSubjectService = class extends BaseService {
  constructor() {
    super(
      classSubjectRepository,
      "classSubject",
      {
        create: createClassSubjectSchema,
        update: updateClassSubjectSchema
      },
      {
        tenant: "mixed",
        include: {
          subject: true,
          class: true
        }
      }
    );
  }
};
var class_subject_service_default = new ClassSubjectService();

// routes/class-subject.routes.ts
var classSubjectRoutes = new CrudRoutes(class_subject_service_default, "class-subjects").router;

// repository/school.repository.ts
var SchoolRepository = class extends BaseRepository {
  constructor() {
    super("school");
  }
};
var schoolRepository = new SchoolRepository();

// validators/school.schema.ts
import { z as z19 } from "zod";
var createSchoolSchema = z19.object({
  name: z19.string({ required_error: "O nome \xE9 obrigat\xF3rio" }).min(1, "O nome \xE9 obrigat\xF3rio"),
  republic: z19.string().optional().nullable(),
  minister: z19.string().optional().nullable(),
  fullname: z19.string().optional().nullable(),
  registed_by: z19.number().optional().nullable(),
  nif: z19.string().optional().nullable(),
  alternative_phone: z19.string().optional().nullable(),
  email: z19.string().optional().nullable(),
  province_id: z19.number().optional().nullable(),
  municipality_id: z19.number().optional().nullable(),
  municipalityId: z19.number().optional().nullable(),
  provinceId: z19.number().optional().nullable()
});
var updateSchoolSchema = createSchoolSchema.partial();

// services/school.service.ts
var SchoolService = class extends BaseService {
  constructor() {
    super(
      schoolRepository,
      "school",
      {
        create: createSchoolSchema,
        update: updateSchoolSchema
      },
      {
        tenant: "global"
      }
    );
  }
  async create(ctx, data) {
    const schema = this.schemas?.create;
    let validated = schema ? await schema.parseAsync(data) : data;
    validated = await this.beforeCreate(validated, ctx);
    const preparedData = this.prepareData("school", ctx, validated, true);
    return await prisma.$transaction(async (tx) => {
      const school = await schoolRepository.create({ data: preparedData }, "school", tx);
      const password = await formatPassword("123456");
      const formattedName = formatCapitalized(school.name);
      const username = formatUsername(school.name);
      const user = await userRepository.create({
        data: {
          name: "Director " + formattedName,
          username,
          email: "director@" + username + ".com",
          password,
          school_id: school.id
        }
      }, "user", tx);
      const role = await roleRepository.findFirst({ where: { name: "director" } }, "role", tx);
      await userRoleRepository.create({
        data: {
          user_id: user.id,
          role_id: role.id,
          school_id: school.id
        }
      }, "userRole", tx);
      const permissions = await permitionRepository.findMany({}, "permition", tx);
      for (const permission of permissions) {
        await rolePermitionRepository.create({
          data: {
            role_id: role.id,
            permition_id: permission.id,
            school_id: school.id
          }
        }, "rolePermition", tx);
      }
      return school;
    });
  }
};
var school_service_default = new SchoolService();

// routes/school.routes.ts
var schoolRoutes = new CrudRoutes(school_service_default, "schools").router;

// routes/student.routes.ts
import { Router as Router3 } from "express";

// repository/student.repository.ts
var StudentRepository = class extends BaseRepository {
  constructor() {
    super("student");
  }
};
var studentRepository = new StudentRepository();

// repository/person.repository.ts
var PersonRepository = class extends BaseRepository {
  constructor() {
    super("person");
  }
};
var personRepository = new PersonRepository();

// validators/student.schema.ts
import { z as z21 } from "zod";

// validators/person.schema.ts
import { z as z20 } from "zod";
var createPersonSchema = z20.object({
  firstname: z20.string({ error: "O primeiro nome \xE9 obrigat\xF3rio" }).min(1, "O primeiro nome \xE9 obrigat\xF3rio"),
  middlename: z20.string().optional().nullable(),
  lastname: z20.string({ error: "O \xFAltimo nome \xE9 obrigat\xF3rio" }).min(1, "O \xFAltimo nome \xE9 obrigat\xF3rio"),
  birthday: z20.string({ error: "A data de nascimento \xE9 obrigat\xF3ria" }).min(1, "A data de nascimento \xE9 obrigat\xF3ria"),
  gender: z20.string({ error: "O g\xEAnero \xE9 obrigat\xF3rio" }).min(1, "O g\xEAnero \xE9 obrigat\xF3rio"),
  bi_number: z20.string({ error: "O n\xFAmero do BI \xE9 obrigat\xF3rio" }).min(1, "O n\xFAmero do BI \xE9 obrigat\xF3rio"),
  nif: z20.string().optional().nullable(),
  phone: z20.string().optional().nullable(),
  alternative_phone: z20.string().optional().nullable(),
  email: z20.preprocess(
    (value) => value === "" ? null : value,
    z20.string().email("E-mail inv\xE1lido").optional().nullable()
  ),
  province: z20.string().optional().nullable(),
  municipality: z20.string().optional().nullable(),
  neighborhood: z20.string().optional().nullable(),
  street: z20.string().optional().nullable(),
  house_number: z20.string().optional().nullable()
});
var updatePersonSchema = createPersonSchema.partial();

// validators/student.schema.ts
var createStudentSchema = z21.object({
  processnum: z21.string().optional(),
  province_id: z21.string().optional().nullable(),
  municipality_id: z21.string().optional().nullable(),
  address: z21.string().optional().nullable(),
  fathername: z21.string().optional().nullable(),
  mothername: z21.string().optional().nullable(),
  phone: z21.string({ error: "O telefone \xE9 obrigat\xF3rio" }).min(1, "O telefone \xE9 obrigat\xF3rio"),
  origin_school: z21.string().optional().nullable(),
  municipalityId: z21.number().optional().nullable(),
  provinceId: z21.number().optional().nullable(),
  school_id: z21.number({ error: "O school_id \xE9 obrigat\xF3rio" }).optional().nullable(),
  person: createPersonSchema.optional(),
  user: createUserSchema.optional()
});
var updateStudentSchema = createStudentSchema.partial().extend({
  person: updatePersonSchema.optional(),
  user: updateSchema.optional()
});

// services/student.service.ts
var StudentService = class extends BaseService {
  constructor() {
    super(
      studentRepository,
      "student",
      {
        create: createStudentSchema,
        update: updateStudentSchema
      },
      {
        tenant: "mixed",
        modes: { person: "global" },
        include: {
          user: { include: { person: true } },
          school: true,
          province: true,
          municipality: true
        }
      }
    );
  }
  async beforeCreate(data, _ctx) {
    const body = data;
    if (body?.person) {
      body.person = { ...body.person, nif: body.person.bi_number };
    }
    return body;
  }
  async beforeUpdate(data, _ctx) {
    const body = data;
    if (body?.person?.bi_number) {
      body.person = { ...body.person, nif: body.person.bi_number };
    }
    return body;
  }
  async create(ctx, data) {
    const schema = this.schemas?.create;
    let body = schema ? await schema.parseAsync(data) : data;
    body = await this.beforeCreate(body, ctx);
    const { user: _ignoredUser, person: personDto, ...studentDto } = body;
    const studentData = this.prepareData("student", ctx, studentDto, true);
    const schoolId = studentData.school_id;
    return await prisma.$transaction(async (tx) => {
      const processnum = studentData.processnum ? formatProcessNum(studentData.processnum) : await nextProcessNum(tx);
      const personPayload = this.prepareData("person", ctx, personDto, true, true);
      const person = await personRepository.create({ data: personPayload }, "person", tx);
      const name = formatCapitalized(`${person.firstname} ${person.lastname}`);
      const username = processnum;
      const password = await formatPassword("123456");
      const email = person.email || `${username}@student.com`;
      const userPayload = this.prepareData("user", ctx, {
        name,
        username,
        email,
        password,
        status: "ACTIVE",
        person_id: person.id,
        school_id: schoolId
      }, true);
      const user = await userRepository.create({ data: userPayload }, "user", tx);
      const role = await roleRepository.findFirst({ where: { name: "aluno" } }, "role", tx);
      if (role) {
        await userRoleRepository.create({
          data: {
            user_id: user.id,
            role_id: role.id,
            school_id: schoolId
          }
        }, "userRole", tx);
      }
      const student = await studentRepository.create({
        data: {
          ...studentData,
          processnum,
          user_id: user.id
        }
      }, "student", tx);
      return student;
    });
  }
  async update(ctx, id, data) {
    const schema = this.schemas?.update;
    let body = schema ? await schema.parseAsync(data) : data;
    body = await this.beforeUpdate(body, ctx);
    const { user: _ignoredUser, person: personDto, ...studentDto } = body;
    const studentData = this.prepareData("student", ctx, studentDto, false);
    if (studentData.processnum) {
      studentData.processnum = formatProcessNum(studentData.processnum);
    }
    const parsedId = Number(this.parseId(id));
    return await prisma.$transaction(async (tx) => {
      const existingStudent = await studentRepository.findFirst({
        where: this.writeScope("student", ctx, { id: parsedId }),
        include: { user: true }
      }, "student", tx);
      if (!existingStudent) {
        throw new Error("NOT_FOUND");
      }
      if (personDto && existingStudent.user?.person_id) {
        const personPayload = this.prepareData("person", ctx, personDto, false, true);
        await personRepository.update({
          where: { id: existingStudent.user.person_id },
          data: personPayload
        }, "person", tx);
      }
      const updatedStudent = await studentRepository.update({
        where: { id: parsedId },
        data: studentData
      }, "student", tx);
      return updatedStudent;
    });
  }
  async biExists(bi) {
    const normalized = bi.trim().toUpperCase().replace(/\s/g, "");
    if (!normalized) return false;
    const person = await personRepository.findFirst({
      where: { bi_number: normalized },
      select: { id: true }
    }, "person");
    return !!person;
  }
};
var student_service_default = new StudentService();

// routes/student.routes.ts
var studentRoutes = Router3();
studentRoutes.get("/students/check-bi/:bi", async (req, res) => {
  try {
    const exists = await student_service_default.biExists(String(req.params.bi));
    return res.status(200).json({ exists });
  } catch (error) {
    return errorReport(res, error);
  }
});
studentRoutes.use(new CrudRoutes(student_service_default, "students").router);

// routes/teacher.routes.ts
import { Router as Router4 } from "express";

// repository/teacher.repository.ts
var TeacherRepository = class extends BaseRepository {
  constructor() {
    super("teacher");
  }
};
var teacherRepository = new TeacherRepository();

// validators/teacher.schema.ts
import { z as z22 } from "zod";
var createTeacherSchema = z22.object({
  id: z22.coerce.number().int().positive().nullable().optional(),
  codenumber: z22.string().optional().nullable(),
  degree_id: z22.number({ error: "O grau acad\xE9mico \xE9 obrigat\xF3rio" }),
  specialty: z22.string().optional().nullable(),
  school_id: z22.number({ error: "O school_id \xE9 obrigat\xF3rio" }).optional().nullable(),
  person: createPersonSchema.optional(),
  user: createUserSchema.optional()
});
var updateTeacherSchema = createTeacherSchema.partial().extend({
  person: updatePersonSchema.optional(),
  user: updateSchema.optional()
});

// services/teacher.service.ts
var TeacherService = class extends BaseService {
  constructor() {
    super(
      teacherRepository,
      "teacher",
      {
        create: createTeacherSchema,
        update: updateTeacherSchema
      },
      {
        tenant: "mixed",
        modes: { person: "global" },
        include: {
          user: { include: { person: true } },
          degree: true,
          school: true
        }
      }
    );
  }
  async beforeCreate(data, _ctx) {
    let body = data;
    if (body) {
      if (body.codenumber === null || body.codenumber === void 0 || body.codenumber === "") {
        body.codenumber = await nextTeacherCodeNum();
      } else {
        body.codenumber = String(body.codenumber);
      }
      if (body?.person) {
        body.person = { ...body.person, nif: body.person.bi_number };
      }
    }
    return body;
  }
  async beforeUpdate(data, _ctx) {
    const body = data;
    if (body?.person?.bi_number) {
      body.person = { ...body.person, nif: body.person.bi_number };
    }
    return body;
  }
  async create(ctx, data) {
    const rawPersonId = Number(data?.person?.id) || null;
    const schema = this.schemas?.create;
    let body = schema ? await schema.parseAsync(data) : data;
    body = await this.beforeCreate(body, ctx);
    const { user: _ignoredUser, person: personDto, ...teacherDto } = body;
    const teacherData = this.prepareData("teacher", ctx, teacherDto, true);
    const schoolId = teacherData.school_id ?? null;
    return await prisma.$transaction(async (tx) => {
      const codenumber = teacherData.codenumber || await nextTeacherCodeNum(tx);
      let person = null;
      if (rawPersonId) {
        person = await personRepository.findFirst({
          where: { id: rawPersonId }
        }, "person", tx);
        if (!person) {
          throw new Error("NOT_FOUND");
        }
      } else {
        const personPayload = this.prepareData("person", ctx, personDto, true, true);
        if (personPayload.bi_number) {
          person = await personRepository.findFirst({
            where: { bi_number: personPayload.bi_number }
          }, "person", tx);
        }
        if (!person) {
          person = await personRepository.create({ data: personPayload }, "person", tx);
        }
      }
      const alreadyTeacher = await teacherRepository.findFirst({
        where: { school_id: schoolId, user: { person_id: person.id } },
        select: { id: true }
      }, "teacher", tx);
      if (alreadyTeacher) {
        throw new Error("TEACHER_ALREADY_EXISTS");
      }
      const name = formatCapitalized(`${person.firstname} ${person.lastname}`);
      const username = codenumber;
      const password = await formatPassword("123456");
      const email = person.email || `${username}@teacher.com`;
      const userPayload = this.prepareData("user", ctx, {
        name,
        username,
        email,
        password,
        status: "ACTIVE",
        person_id: person.id,
        school_id: schoolId
      }, true);
      const user = await userRepository.create({ data: userPayload }, "user", tx);
      const role = await roleRepository.findFirst({ where: { name: "professor" } }, "role", tx);
      if (role) {
        await userRoleRepository.create({
          data: {
            user_id: user.id,
            role_id: role.id,
            school_id: schoolId
          }
        }, "userRole", tx);
      }
      const teacher = await teacherRepository.create({
        data: {
          ...teacherData,
          codenumber,
          user_id: user.id
        }
      }, "teacher", tx);
      return teacher;
    });
  }
  async update(ctx, id, data) {
    const schema = this.schemas?.update;
    let body = schema ? await schema.parseAsync(data) : data;
    body = await this.beforeUpdate(body, ctx);
    const { user: _ignoredUser, person: personDto, ...teacherDto } = body;
    const teacherData = this.prepareData("teacher", ctx, teacherDto, false);
    const parsedId = Number(this.parseId(id));
    return await prisma.$transaction(async (tx) => {
      const existingTeacher = await teacherRepository.findFirst({
        where: this.writeScope("teacher", ctx, { id: parsedId }),
        include: { user: true }
      }, "teacher", tx);
      if (!existingTeacher) {
        throw new Error("NOT_FOUND");
      }
      if (personDto && existingTeacher.user?.person_id) {
        const personPayload = this.prepareData("person", ctx, personDto, false, true);
        await personRepository.update({
          where: { id: existingTeacher.user.person_id },
          data: personPayload
        }, "person", tx);
      }
      const updatedTeacher = await teacherRepository.update({
        where: { id: parsedId },
        data: teacherData
      }, "teacher", tx);
      return updatedTeacher;
    });
  }
  async biExists(bi) {
    const normalized = bi.trim().toUpperCase().replace(/\s/g, "");
    if (!normalized) return false;
    const person = await personRepository.findFirst({
      where: { bi_number: normalized },
      select: { id: true }
    }, "person");
    return !!person;
  }
};
var teacher_service_default = new TeacherService();

// routes/teacher.routes.ts
var teacherRoutes = Router4();
teacherRoutes.get("/teachers/check-bi/:bi", async (req, res) => {
  try {
    const exists = await teacher_service_default.biExists(String(req.params.bi));
    return res.status(200).json({ exists });
  } catch (error) {
    return errorReport(res, error);
  }
});
teacherRoutes.use(new CrudRoutes(teacher_service_default, "teachers").router);

// repository/degree.repository.ts
var DegreeRepository = class extends BaseRepository {
  constructor() {
    super("degree");
  }
};
var degreeRepository = new DegreeRepository();

// validators/degree.schema.ts
import { z as z23 } from "zod";
var createDegreeSchema = z23.object({
  name: z23.string({ required_error: "O nome \xE9 obrigat\xF3rio" }).min(1, "O nome \xE9 obrigat\xF3rio"),
  school_id: z23.number({ required_error: "O school_id \xE9 obrigat\xF3rio" }).optional().nullable()
});
var updateDegreeSchema = createDegreeSchema.partial();

// services/degree.service.ts
var DegreeService = class extends BaseService {
  constructor() {
    super(
      degreeRepository,
      "degree",
      {
        create: createDegreeSchema,
        update: updateDegreeSchema
      },
      {
        tenant: "mixed"
      }
    );
  }
};
var degree_service_default = new DegreeService();

// routes/degree.routes.ts
var degreeRoutes = new CrudRoutes(degree_service_default, "degrees").router;

// repository/parent.repository.ts
var ParentRepository = class extends BaseRepository {
  constructor() {
    super("parent");
  }
};
var parentRepository = new ParentRepository();

// validators/parent.schema.ts
import { z as z24 } from "zod";
var createParentSchema = z24.object({
  fullname: z24.string().min(1, "O nome completo \xE9 obrigat\xF3rio"),
  phone: z24.string().min(1, "O telefone \xE9 obrigat\xF3rio"),
  phonealt: z24.string().optional().nullable(),
  ocupation: z24.string().optional().nullable(),
  user_id: z24.number().optional().nullable(),
  school_id: z24.number().optional().nullable(),
  person: createPersonSchema.optional(),
  user: createUserSchema.optional()
});
var updateParentSchema = createParentSchema.partial().extend({
  person: updatePersonSchema.optional(),
  user: updateSchema.optional()
});

// utils/parent.ts
var prepareParentPersonData = (body) => {
  const names = (body.fullname || "Respons\xE1vel Default").trim().split(" ");
  const firstname = names[0] || "Respons\xE1vel";
  const lastname = names.length > 1 ? names[names.length - 1] : "Default";
  const middlename = names.length > 2 ? names.slice(1, -1).join(" ") : "Default";
  const person = body.person || {};
  let birthday = "1990-01-01T00:00:00.000Z";
  if (person.birthday) {
    birthday = person.birthday.includes("T") ? person.birthday : new Date(person.birthday).toISOString();
  }
  const biNumber = person.bi_number || `BI${Date.now()}${Math.floor(Math.random() * 1e3)}`;
  const uniqueEmail = person.email || `parent_${Date.now()}_${Math.floor(Math.random() * 1e4)}@parent.com`;
  return {
    ...body,
    person: {
      firstname: person.firstname || firstname,
      middlename: person.middlename || middlename,
      lastname: person.lastname || lastname,
      birthday,
      gender: person.gender || "M",
      bi_number: biNumber,
      nif: person.nif || biNumber,
      phone: person.phone || body.phone || "900000000",
      alternative_phone: person.alternative_phone || "000000000",
      email: uniqueEmail,
      province: person.province || "Default",
      municipality: person.municipality || "Default",
      neighborhood: person.neighborhood || "Default",
      street: person.street || "Default",
      house_number: person.house_number || "0"
    }
  };
};

// services/parent.service.ts
var ParentService = class extends BaseService {
  constructor() {
    super(
      parentRepository,
      "parent",
      {
        create: createParentSchema,
        update: updateParentSchema
      },
      {
        tenant: "mixed",
        modes: { person: "global" },
        include: {
          user: { include: { person: true } },
          school: true
        }
      }
    );
  }
  async beforeCreate(data, _ctx) {
    return prepareParentPersonData(data);
  }
  async beforeUpdate(data, _ctx) {
    const body = data;
    if (body?.person) {
      if (body.person.birthday && !body.person.birthday.includes("T")) {
        body.person.birthday = new Date(body.person.birthday).toISOString();
      }
      if (body.person.bi_number && !body.person.nif) {
        body.person.nif = body.person.bi_number;
      }
    }
    return body;
  }
  async create(ctx, data) {
    const schema = this.schemas?.create;
    let body = schema ? await schema.parseAsync(data) : data;
    body = await this.beforeCreate(body, ctx);
    const { user: userDto, person: personDto, ...parentDto } = body;
    const parentData = this.prepareData("parent", ctx, parentDto, true);
    const schoolId = parentData.school_id;
    return await prisma.$transaction(async (tx) => {
      const personPayload = this.prepareData("person", ctx, personDto, true, true);
      const person = await personRepository.create({ data: personPayload }, "person", tx);
      const name = formatCapitalized(parentData.fullname || `${person.firstname} ${person.lastname}`);
      const username = userDto?.username || parentData.phone;
      const password = await formatPassword(userDto?.password || "123456");
      const email = person.email || `${username.replace(/[^0-9]/g, "")}@parent.com`;
      const userPayload = this.prepareData("user", ctx, {
        name,
        username,
        email,
        password,
        status: userDto?.status || "ACTIVE",
        person_id: person.id,
        school_id: schoolId
      }, true);
      const user = await userRepository.create({ data: userPayload }, "user", tx);
      const role = await roleRepository.findFirst({ where: { name: "encarregado" } }, "role", tx);
      if (role) {
        await userRoleRepository.create({
          data: {
            user_id: user.id,
            role_id: role.id,
            school_id: schoolId
          }
        }, "userRole", tx);
      }
      const parent = await parentRepository.create({
        data: {
          ...parentData,
          user_id: user.id
        }
      }, "parent", tx);
      return parent;
    });
  }
  async update(ctx, id, data) {
    const schema = this.schemas?.update;
    let body = schema ? await schema.parseAsync(data) : data;
    body = await this.beforeUpdate(body, ctx);
    const { user: userDto, person: personDto, ...parentDto } = body;
    const parentData = this.prepareData("parent", ctx, parentDto, false);
    const parsedId = Number(this.parseId(id));
    return await prisma.$transaction(async (tx) => {
      const existingParent = await parentRepository.findFirst({
        where: this.writeScope("parent", ctx, { id: parsedId }),
        include: { user: true }
      }, "parent", tx);
      if (!existingParent) {
        throw new Error("NOT_FOUND");
      }
      if (personDto && existingParent.user?.person_id) {
        const personPayload = this.prepareData("person", ctx, personDto, false, true);
        await personRepository.update({
          where: { id: existingParent.user.person_id },
          data: personPayload
        }, "person", tx);
      }
      if (existingParent.user_id) {
        const userUpdateData = {};
        if (parentData.phone) {
          userUpdateData.username = parentData.phone;
        }
        if (userDto) {
          Object.assign(userUpdateData, this.prepareData("user", ctx, userDto, false));
        }
        if (Object.keys(userUpdateData).length > 0) {
          await userRepository.update({
            where: { id: existingParent.user_id },
            data: userUpdateData
          }, "user", tx);
        }
      }
      const updatedParent = await parentRepository.update({
        where: { id: parsedId },
        data: parentData
      }, "parent", tx);
      return updatedParent;
    });
  }
};
var parent_service_default = new ParentService();

// routes/parent.routes.ts
var parentRoutes = new CrudRoutes(parent_service_default, "parents").router;

// repository/studentparent.repository.ts
var StudentparentRepository = class extends BaseRepository {
  constructor() {
    super("studentparent");
  }
};
var studentparentRepository = new StudentparentRepository();

// validators/studentparent.schema.ts
import { z as z25 } from "zod";
var createStudentparentSchema = z25.object({
  student_id: z25.number({ required_error: "O student_id \xE9 obrigat\xF3rio" }),
  parent_id: z25.number({ required_error: "O parent_id \xE9 obrigat\xF3rio" }),
  school_id: z25.number().optional().nullable()
});
var updateStudentparentSchema = createStudentparentSchema.partial();

// services/studentparent.service.ts
var StudentparentService = class extends BaseService {
  constructor() {
    super(
      studentparentRepository,
      "studentparent",
      {
        create: createStudentparentSchema,
        update: updateStudentparentSchema
      },
      {
        tenant: "mixed"
      }
    );
  }
};
var studentparent_service_default = new StudentparentService();

// routes/studentparent.routes.ts
var studentparentRoutes = new CrudRoutes(studentparent_service_default, "studentparents").router;

// repository/schedule.repository.ts
var ScheduleRepository = class extends BaseRepository {
  constructor() {
    super("schedule");
  }
};
var scheduleRepository = new ScheduleRepository();

// validators/schedule.schema.ts
import { z as z26 } from "zod";
var createScheduleSchema = z26.object({
  groupconfig_id: z26.number({ required_error: "A configura\xE7\xE3o da turma \xE9 obrigat\xF3ria" }),
  subject_id: z26.number({ required_error: "A disciplina \xE9 obrigat\xF3ria" }),
  teacher_id: z26.number({ required_error: "O professor \xE9 obrigat\xF3rio" }),
  year_id: z26.number({ required_error: "O ano lectivo \xE9 obrigat\xF3rio" }),
  day_of_week: z26.enum(["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"], {
    required_error: "O dia da semana \xE9 obrigat\xF3rio"
  }),
  start_time: z26.string({ required_error: "A hora de in\xEDcio \xE9 obrigat\xF3ria" }).min(1, "A hora de in\xEDcio \xE9 obrigat\xF3ria"),
  end_time: z26.string({ required_error: "A hora de t\xE9rmino \xE9 obrigat\xF3ria" }).min(1, "A hora de t\xE9rmino \xE9 obrigat\xF3ria"),
  school_id: z26.number().optional().nullable()
});
var updateScheduleSchema = createScheduleSchema.partial();

// services/schedule.service.ts
var ScheduleService = class extends BaseService {
  constructor() {
    super(
      scheduleRepository,
      "schedule",
      {
        create: createScheduleSchema,
        update: updateScheduleSchema
      },
      {
        tenant: "mixed",
        include: {
          groupconfig: {
            include: {
              class: true,
              group: true,
              period: true,
              room: true,
              course: true
            }
          },
          subject: true,
          teacher: {
            include: {
              user: {
                include: {
                  person: true
                }
              }
            }
          },
          year: true,
          school: true
        }
      }
    );
  }
};
var schedule_service_default = new ScheduleService();

// routes/schedule.routes.ts
var scheduleRoutes = new CrudRoutes(schedule_service_default, "schedules").router;

// routes/seed.route.ts
import { Router as Router5 } from "express";

// prisma/seeders/admin.seed.ts
import bcrypt5 from "bcrypt";
var modules = [
  { key: "students", label: "Alunos" },
  { key: "parents", label: "Encarregados" },
  { key: "studentparents", label: "Atribui\xE7\xE3o de Encarregados" },
  { key: "teachers", label: "Professores" },
  { key: "registers", label: "Matr\xEDculas" },
  { key: "teacherocupations", label: "Aloca\xE7\xE3o de Professores" },
  { key: "schedules", label: "Hor\xE1rios" },
  { key: "departments", label: "Departamentos" },
  { key: "positions", label: "Cargos" },
  { key: "employees", label: "Funcion\xE1rios" },
  { key: "student-presences", label: "Presen\xE7a de Estudantes" },
  { key: "periodstudies", label: "Trimestre" },
  { key: "periodtests", label: "Peri\xF3do de Provas" },
  { key: "testtypes", label: "Tipos de Provas" },
  { key: "tests", label: "Provas" },
  { key: "pautas", label: "Pautas" },
  { key: "courses", label: "Cursos" },
  { key: "subjects", label: "Disciplinas" },
  { key: "classes", label: "Classes" },
  { key: "rooms", label: "Salas" },
  { key: "years", label: "Ano Lectivo" },
  { key: "users", label: "Utilizadores" },
  { key: "roles", label: "Fun\xE7\xF5es/Perfis" },
  { key: "permitions", label: "Permiss\xF5es do Sistema" },
  { key: "role-permitions", label: "Permiss\xF5es de Fun\xE7\xF5es" },
  { key: "user-roles", label: "V\xEDnculos de Fun\xE7\xF5es" },
  { key: "periods", label: "Turnos" },
  { key: "groups", label: "Turmas" },
  { key: "groupconfigs", label: "Configurar Turmas" },
  { key: "classcourses", label: "Classes dos Cursos" },
  { key: "class-subjects", label: "Disciplinas das Classes" }
];
var actions = [
  { action: "manage", label: "Gerir" },
  { action: "create", label: "Criar" },
  { action: "update", label: "Actualizar" },
  { action: "delete", label: "Eliminar" },
  { action: "pdf", label: "Baixar PDF" },
  { action: "excel", label: "Baixar Excel" }
];
var roles = ["admin", "director", "aluno", "secretario", "coordenador", "professor", "encarregado"];
async function seedAdmin(tx = prisma) {
  const hashedPassword = await bcrypt5.hash("secret", 10);
  const adminUser = await tx.user.upsert({
    where: { username: "admin" },
    update: {},
    create: {
      name: "Administrador",
      username: "admin",
      email: "admin@sistema.com",
      password: hashedPassword
    }
  });
  console.log("Seed processado para o utilizador:", adminUser.username);
  for (const roleName of roles) {
    await tx.role.upsert({
      where: { name: roleName },
      update: {},
      create: {
        name: roleName,
        editable: false
      }
    });
    console.log("Role criada/actualizada:", roleName);
  }
  const adminRole = await tx.role.findUnique({
    where: { name: "admin" }
  });
  if (adminRole) {
    const existingUserRole = await tx.userRole.findFirst({
      where: {
        user_id: adminUser.id,
        role_id: adminRole.id
      }
    });
    if (!existingUserRole) {
      await tx.userRole.create({
        data: {
          user_id: adminUser.id,
          role_id: adminRole.id,
          editable: false
        }
      });
    }
  }
  for (const mod of modules) {
    for (const act of actions) {
      const permName = `${mod.key}.${act.action}`;
      const permDescription = `${act.label} ${mod.label.toLowerCase()}`;
      await tx.permition.upsert({
        where: { name: permName },
        update: {
          description: permDescription
        },
        create: {
          name: permName,
          description: permDescription,
          editable: false
        }
      });
    }
  }
  console.log("Todas as permiss\xF5es (manage, create, update, delete, pdf, excel) e associa\xE7\xF5es foram criadas com sucesso!");
}

// prisma/seeders/academic.seed.ts
var coursesData = [
  { name: "Ensino Prim\xE1rio", code: "EP", description: "Ensino Prim\xE1rio (1\xAA \xE0 6\xAA Classe)" },
  { name: "1\xBA Ciclo do Ensino Secund\xE1rio", code: "1CICLO", description: "1\xBA Ciclo (7\xAA \xE0 9\xAA Classe)" },
  { name: "Inform\xE1tica", code: "INF", description: "Curso T\xE9cnico de Inform\xE1tica" },
  { name: "Contabilidade e Gest\xE3o", code: "CG", description: "Curso T\xE9cnico de Contabilidade e Gest\xE3o" },
  { name: "Ci\xEAncias F\xEDsicas e Biol\xF3gicas", code: "CFB", description: "II Ciclo do Ensino Secund\xE1rio - Ci\xEAncias F\xEDsicas e Biol\xF3gicas" },
  { name: "Ci\xEAncias Econ\xF3micas e Jur\xEDdicas", code: "CEJ", description: "II Ciclo do Ensino Secund\xE1rio - Ci\xEAncias Econ\xF3micas e Jur\xEDdicas" },
  { name: "Enfermagem", code: "ENF", description: "Curso T\xE9cnico de Enfermagem" }
];
var classesData = [
  "Pr\xE9-Inicia\xE7\xE3o",
  "1\xAA Classe",
  "2\xAA Classe",
  "3\xAA Classe",
  "4\xAA Classe",
  "5\xAA Classe",
  "6\xAA classe",
  "7\xAA classe",
  "8\xAA Classe",
  "9\xAA Classe",
  "10\xAA Classe",
  "11\xAA Classe",
  "12\xAA Classe",
  "13\xAA Classe"
];
var subjectsData = [
  { name: "L\xEDngua Portuguesa", code: "LP" },
  { name: "Matem\xE1tica", code: "MAT" },
  { name: "F\xEDsica", code: "FIS" },
  { name: "Qu\xEDmica", code: "QUI" },
  { name: "Biologia", code: "BIO" },
  { name: "Hist\xF3ria", code: "HIST" },
  { name: "Geografia", code: "GEO" },
  { name: "Ingl\xEAs", code: "ING" },
  { name: "Educa\xE7\xE3o F\xEDsica", code: "EDF" },
  { name: "TIC", code: "TIC" },
  { name: "Franc\xEAs", code: "FRA" },
  { name: "L\xEDngua Nacional", code: "LN" },
  { name: "Educa\xE7\xE3o Moral e C\xEDvica", code: "EMC" },
  { name: "Estudo do Meio", code: "EM" },
  { name: "Ci\xEAncias da Natureza", code: "CN" },
  { name: "Educa\xE7\xE3o Manual e Pl\xE1stica", code: "EMP" },
  { name: "Educa\xE7\xE3o Musical", code: "EMUS" },
  { name: "Educa\xE7\xE3o Visual e Pl\xE1stica", code: "EVP" },
  { name: "Educa\xE7\xE3o Laboral", code: "EL" },
  { name: "Empreendedorismo", code: "EMPR" },
  { name: "Forma\xE7\xE3o de Atitudes Integradoras", code: "FAI" },
  { name: "Organiza\xE7\xE3o e Gest\xE3o de Empresas", code: "OGE" },
  { name: "Desenho T\xE9cnico", code: "DT" },
  { name: "Estat\xEDstica", code: "EST" },
  { name: "Est\xE1gio Curricular", code: "ESTC" },
  { name: "Projecto Tecnol\xF3gico", code: "PTEC" },
  { name: "Arquitectura de Computadores", code: "ARQ" },
  { name: "Sistemas Operativos", code: "SO" },
  { name: "Programa\xE7\xE3o", code: "PROG" },
  { name: "Redes de Computadores", code: "RC" },
  { name: "Bases de Dados", code: "BD" },
  { name: "An\xE1lise de Sistemas", code: "ANS" },
  { name: "Desenvolvimento Web", code: "WEB" },
  { name: "Electr\xF3nica", code: "ELE" },
  { name: "Seguran\xE7a Inform\xE1tica", code: "SEG" },
  { name: "Higiene e Seguran\xE7a no Trabalho", code: "HST" },
  { name: "Contabilidade Geral", code: "CGER" },
  { name: "Contabilidade Anal\xEDtica", code: "CANA" },
  { name: "Contabilidade Financeira", code: "CFIN" },
  { name: "Economia", code: "ECO" },
  { name: "Direito Comercial e Fiscal", code: "DCF" },
  { name: "Fiscalidade", code: "FISC" },
  { name: "Matem\xE1tica Financeira", code: "MFIN" },
  { name: "Gest\xE3o Empresarial", code: "GEMP" },
  { name: "Inform\xE1tica de Gest\xE3o", code: "INFG" },
  { name: "Auditoria", code: "AUD" },
  { name: "T\xE9cnicas Comerciais", code: "TCOM" },
  { name: "Gest\xE3o de Recursos Humanos", code: "GRH" },
  { name: "Filosofia", code: "FILO" },
  { name: "Geologia", code: "GEOL" },
  { name: "Introdu\xE7\xE3o ao Direito", code: "IDIR" },
  { name: "Direito", code: "DIR" },
  { name: "Sociologia", code: "SOC" },
  { name: "Psicologia", code: "PSI" },
  { name: "Anatomia e Fisiologia", code: "ANAT" },
  { name: "Microbiologia e Parasitologia", code: "MICRO" },
  { name: "Fundamentos de Enfermagem", code: "FENF" },
  { name: "Primeiros Socorros", code: "PSOC" },
  { name: "\xC9tica e Deontologia Profissional", code: "EDP" },
  { name: "Farmacologia", code: "FARM" },
  { name: "Nutri\xE7\xE3o e Diet\xE9tica", code: "NUT" },
  { name: "Sa\xFAde P\xFAblica e Epidemiologia", code: "SPE" },
  { name: "Enfermagem M\xE9dico-Cir\xFArgica", code: "ENFMC" },
  { name: "Enfermagem Materno-Infantil", code: "ENFMI" },
  { name: "Enfermagem Comunit\xE1ria", code: "ENFCOM" },
  { name: "Sa\xFAde Mental e Psiquiatria", code: "SMP" }
];
var courseClassesMap = {
  "EP": [
    "Pr\xE9-Inicia\xE7\xE3o",
    "1\xAA Classe",
    "2\xAA Classe",
    "3\xAA Classe",
    "4\xAA Classe",
    "5\xAA Classe",
    "6\xAA classe"
  ],
  "1CICLO": [
    "7\xAA classe",
    "8\xAA Classe",
    "9\xAA Classe"
  ],
  "INF": [
    "10\xAA Classe",
    "11\xAA Classe",
    "12\xAA Classe",
    "13\xAA Classe"
  ],
  "CG": [
    "10\xAA Classe",
    "11\xAA Classe",
    "12\xAA Classe",
    "13\xAA Classe"
  ],
  "CFB": [
    "10\xAA Classe",
    "11\xAA Classe",
    "12\xAA Classe"
  ],
  "CEJ": [
    "10\xAA Classe",
    "11\xAA Classe",
    "12\xAA Classe"
  ],
  "ENF": [
    "10\xAA Classe",
    "11\xAA Classe",
    "12\xAA Classe",
    "13\xAA Classe"
  ]
};
var primarioBase = ["L\xEDngua Portuguesa", "Matem\xE1tica", "Educa\xE7\xE3o Moral e C\xEDvica", "Educa\xE7\xE3o Manual e Pl\xE1stica", "Educa\xE7\xE3o Musical", "Educa\xE7\xE3o F\xEDsica"];
var primarioInicial = [...primarioBase, "Estudo do Meio"];
var primarioFinal = [...primarioBase, "Ci\xEAncias da Natureza", "Hist\xF3ria", "Geografia", "Ingl\xEAs", "L\xEDngua Nacional"];
var ciclo1Base = ["L\xEDngua Portuguesa", "Matem\xE1tica", "F\xEDsica", "Qu\xEDmica", "Biologia", "Hist\xF3ria", "Geografia", "Ingl\xEAs", "Franc\xEAs", "Educa\xE7\xE3o F\xEDsica", "Educa\xE7\xE3o Moral e C\xEDvica", "Educa\xE7\xE3o Visual e Pl\xE1stica", "Educa\xE7\xE3o Laboral", "TIC"];
var tecnicoBase = ["L\xEDngua Portuguesa", "Ingl\xEAs", "Matem\xE1tica", "Educa\xE7\xE3o F\xEDsica", "Forma\xE7\xE3o de Atitudes Integradoras", "F\xEDsica", "Qu\xEDmica", "Biologia", "TIC"];
var extra10 = ["Filosofia", "Introdu\xE7\xE3o ao Direito", "Hist\xF3ria", "Geografia", "Anatomia e Fisiologia", "Fundamentos de Enfermagem", "Primeiros Socorros", "\xC9tica e Deontologia Profissional"];
var extra11 = ["Filosofia", "Geologia", "Direito", "Sociologia", "Hist\xF3ria", "Geografia", "Anatomia e Fisiologia", "Microbiologia e Parasitologia", "Fundamentos de Enfermagem", "Farmacologia", "Nutri\xE7\xE3o e Diet\xE9tica", "Sa\xFAde P\xFAblica e Epidemiologia"];
var extra12 = ["Filosofia", "Geologia", "Direito", "Sociologia", "Psicologia", "Enfermagem M\xE9dico-Cir\xFArgica", "Enfermagem Materno-Infantil", "Enfermagem Comunit\xE1ria", "Farmacologia", "Sa\xFAde P\xFAblica e Epidemiologia", "Sa\xFAde Mental e Psiquiatria"];
var extra13 = ["Enfermagem M\xE9dico-Cir\xFArgica", "Enfermagem Materno-Infantil", "Enfermagem Comunit\xE1ria", "Sa\xFAde Mental e Psiquiatria", "\xC9tica e Deontologia Profissional"];
var classSubjectsMap = {
  "Pr\xE9-Inicia\xE7\xE3o": ["L\xEDngua Portuguesa", "Matem\xE1tica", "Educa\xE7\xE3o Manual e Pl\xE1stica", "Educa\xE7\xE3o Musical", "Educa\xE7\xE3o F\xEDsica"],
  "1\xAA Classe": primarioInicial,
  "2\xAA Classe": primarioInicial,
  "3\xAA Classe": primarioInicial,
  "4\xAA Classe": primarioInicial,
  "5\xAA Classe": primarioFinal,
  "6\xAA classe": primarioFinal,
  "7\xAA classe": ciclo1Base,
  "8\xAA Classe": [...ciclo1Base, "Empreendedorismo"],
  "9\xAA Classe": [...ciclo1Base, "Empreendedorismo"],
  "10\xAA Classe": [
    ...tecnicoBase,
    "Desenho T\xE9cnico",
    "Arquitectura de Computadores",
    "Sistemas Operativos",
    "Programa\xE7\xE3o",
    "Electr\xF3nica",
    "Economia",
    "Contabilidade Geral",
    "Direito Comercial e Fiscal",
    "Inform\xE1tica de Gest\xE3o",
    ...extra10
  ],
  "11\xAA Classe": [
    ...tecnicoBase,
    "Empreendedorismo",
    "Organiza\xE7\xE3o e Gest\xE3o de Empresas",
    "Programa\xE7\xE3o",
    "Redes de Computadores",
    "Bases de Dados",
    "Sistemas Operativos",
    "Higiene e Seguran\xE7a no Trabalho",
    "Contabilidade Geral",
    "Contabilidade Anal\xEDtica",
    "Economia",
    "Estat\xEDstica",
    "Matem\xE1tica Financeira",
    "T\xE9cnicas Comerciais",
    ...extra11
  ],
  "12\xAA Classe": [
    ...tecnicoBase,
    "Empreendedorismo",
    "Organiza\xE7\xE3o e Gest\xE3o de Empresas",
    "Programa\xE7\xE3o",
    "Redes de Computadores",
    "Bases de Dados",
    "An\xE1lise de Sistemas",
    "Desenvolvimento Web",
    "Seguran\xE7a Inform\xE1tica",
    "Contabilidade Anal\xEDtica",
    "Contabilidade Financeira",
    "Fiscalidade",
    "Gest\xE3o Empresarial",
    "Gest\xE3o de Recursos Humanos",
    "Estat\xEDstica",
    "Matem\xE1tica Financeira",
    ...extra12
  ],
  "13\xAA Classe": [
    ...tecnicoBase,
    "Empreendedorismo",
    "Organiza\xE7\xE3o e Gest\xE3o de Empresas",
    "An\xE1lise de Sistemas",
    "Desenvolvimento Web",
    "Seguran\xE7a Inform\xE1tica",
    "Redes de Computadores",
    "Contabilidade Financeira",
    "Fiscalidade",
    "Gest\xE3o Empresarial",
    "Auditoria",
    "Gest\xE3o de Recursos Humanos",
    "Projecto Tecnol\xF3gico",
    "Est\xE1gio Curricular",
    ...extra13
  ]
};
async function seedAcademic(tx = prisma) {
  const stats = {
    courses: { created: 0, updated: 0, failed: 0 },
    classes: { created: 0, existing: 0, failed: 0 },
    subjects: { created: 0, updated: 0, failed: 0 },
    classCourses: { created: 0, existing: 0, failed: 0 },
    classSubjects: { created: 0, existing: 0, failed: 0 }
  };
  console.log("========== IN\xCDCIO DO SEED ACAD\xC9MICO ==========");
  console.log("\n--- CURSOS ---");
  const courseMap = /* @__PURE__ */ new Map();
  for (const course of coursesData) {
    try {
      const existing = await tx.course.findUnique({ where: { code: course.code } });
      let record;
      if (existing) {
        record = await tx.course.update({
          where: { code: course.code },
          data: { name: course.name, description: course.description }
        });
        stats.courses.updated++;
        console.log(`[CURSO] ATUALIZADO: ${course.name} (${course.code}) id=${record.id}`);
      } else {
        record = await tx.course.create({
          data: {
            name: course.name,
            code: course.code,
            description: course.description,
            editable: false
          }
        });
        stats.courses.created++;
        console.log(`[CURSO] CADASTRADO: ${course.name} (${course.code}) id=${record.id}`);
      }
      courseMap.set(course.code, record.id);
    } catch (error) {
      stats.courses.failed++;
      console.error(`[CURSO] FALHOU: ${course.name} (${course.code})`, error);
    }
  }
  console.log("\n--- CLASSES ---");
  const classMap = /* @__PURE__ */ new Map();
  for (const className of classesData) {
    try {
      const existing = await tx.class.findUnique({ where: { name: className } });
      if (existing) {
        stats.classes.existing++;
        classMap.set(className, existing.id);
        console.log(`[CLASSE] J\xC1 EXISTIA: ${className} id=${existing.id}`);
      } else {
        const record = await tx.class.create({
          data: { name: className, editable: false }
        });
        stats.classes.created++;
        classMap.set(className, record.id);
        console.log(`[CLASSE] CADASTRADA: ${className} id=${record.id}`);
      }
    } catch (error) {
      stats.classes.failed++;
      console.error(`[CLASSE] FALHOU: ${className}`, error);
    }
  }
  console.log("\n--- DISCIPLINAS ---");
  const subjectMap = /* @__PURE__ */ new Map();
  for (const subject of subjectsData) {
    try {
      let subjectRecord = await tx.subject.findFirst({
        where: { code: subject.code, school_id: null }
      });
      if (subjectRecord) {
        subjectRecord = await tx.subject.update({
          where: { id: subjectRecord.id },
          data: { name: subject.name }
        });
        stats.subjects.updated++;
        console.log(`[DISCIPLINA] ACTUALIZADA: ${subject.name} (${subject.code}) id=${subjectRecord.id}`);
      } else {
        subjectRecord = await tx.subject.create({
          data: {
            name: subject.name,
            code: subject.code,
            editable: false,
            school_id: null
          }
        });
        stats.subjects.created++;
        console.log(`[DISCIPLINA] CADASTRADA: ${subject.name} (${subject.code}) id=${subjectRecord.id}`);
      }
      subjectMap.set(subject.name, subjectRecord.id);
    } catch (error) {
      stats.subjects.failed++;
      console.error(`[DISCIPLINA] FALHOU: ${subject.name} (${subject.code})`, error);
    }
  }
  console.log("\n--- CLASSES POR CURSO ---");
  for (const [courseCode, classNames] of Object.entries(courseClassesMap)) {
    const courseId = courseMap.get(courseCode);
    if (!courseId) {
      stats.classCourses.failed += classNames.length;
      console.error(`[CLASSE-CURSO] FALHOU: curso ${courseCode} n\xE3o encontrado, ${classNames.length} classe(s) ignorada(s)`);
      continue;
    }
    for (const className of classNames) {
      const classId = classMap.get(className);
      if (!classId) {
        stats.classCourses.failed++;
        console.error(`[CLASSE-CURSO] FALHOU: classe "${className}" n\xE3o encontrada (curso ${courseCode})`);
        continue;
      }
      try {
        const existing = await tx.classcourse.findFirst({
          where: { course_id: courseId, class_id: classId, school_id: null }
        });
        if (existing) {
          stats.classCourses.existing++;
          console.log(`[CLASSE-CURSO] J\xC1 EXISTIA: ${courseCode} -> ${className}`);
        } else {
          await tx.classcourse.create({
            data: { course_id: courseId, class_id: classId, school_id: null }
          });
          stats.classCourses.created++;
          console.log(`[CLASSE-CURSO] CADASTRADO: ${courseCode} -> ${className}`);
        }
      } catch (error) {
        stats.classCourses.failed++;
        console.error(`[CLASSE-CURSO] FALHOU: ${courseCode} -> ${className}`, error);
      }
    }
  }
  console.log("\n--- DISCIPLINAS POR CLASSE ---");
  for (const [className, subjectNames] of Object.entries(classSubjectsMap)) {
    const classId = classMap.get(className);
    const uniqueSubjects = Array.from(new Set(subjectNames));
    if (!classId) {
      stats.classSubjects.failed += uniqueSubjects.length;
      console.error(`[CLASSE-DISCIPLINA] FALHOU: classe "${className}" n\xE3o encontrada, ${uniqueSubjects.length} disciplina(s) ignorada(s)`);
      continue;
    }
    for (const subjectName of uniqueSubjects) {
      const subjectId = subjectMap.get(subjectName);
      if (!subjectId) {
        stats.classSubjects.failed++;
        console.error(`[CLASSE-DISCIPLINA] FALHOU: disciplina "${subjectName}" n\xE3o encontrada (${className})`);
        continue;
      }
      try {
        const existing = await tx.classSubject.findFirst({
          where: { class_id: classId, subject_id: subjectId, school_id: null }
        });
        if (existing) {
          stats.classSubjects.existing++;
          console.log(`[CLASSE-DISCIPLINA] J\xC1 EXISTIA: ${className} -> ${subjectName}`);
        } else {
          await tx.classSubject.create({
            data: { class_id: classId, subject_id: subjectId, school_id: null }
          });
          stats.classSubjects.created++;
          console.log(`[CLASSE-DISCIPLINA] CADASTRADA: ${className} -> ${subjectName}`);
        }
      } catch (error) {
        stats.classSubjects.failed++;
        console.error(`[CLASSE-DISCIPLINA] FALHOU: ${className} -> ${subjectName}`, error);
      }
    }
  }
  const degrees = ["Ensino M\xE9dio", "Frequ\xEAncia Universit\xE1ria", "Licenciado", "Msc. Mestrado", "Dr. Doutor"];
  for (const degree of degrees) {
    await tx.degree.upsert({
      where: { name: degree },
      update: {},
      create: {
        name: degree,
        editable: false
      }
    });
    console.log("Grau Acad\xEAmico criada/actualizada:", degree);
  }
  const testTypes = [
    { id: 1, name: "Prova de Recupera\xE7\xE3o", code: "REC" },
    { id: 2, name: "Nota da Prova Trimestral", code: "NPT" },
    { id: 3, name: "Nota da Prova do Professor", code: "NPP" },
    { id: 4, name: "M\xE9dia das Avalia\xE7\xF5es Cont\xEDnuas", code: "MAC" }
  ];
  for (const data of testTypes) {
    await tx.testtype.upsert({
      where: { id: data.id, code: data.code, school_id: null },
      update: {},
      create: {
        name: data.name,
        code: data.code,
        editable: false,
        school_id: null
      }
    });
    console.log("[TIPO-PROVA] criada/actualizada:", data.name);
  }
  console.log("\n========== RESUMO DO SEED ACAD\xC9MICO ==========");
  console.log(`Cursos:                cadastrados=${stats.courses.created} atualizados=${stats.courses.updated} falhas=${stats.courses.failed}`);
  console.log(`Classes:               cadastradas=${stats.classes.created} j\xE1 existiam=${stats.classes.existing} falhas=${stats.classes.failed}`);
  console.log(`Disciplinas:           cadastradas=${stats.subjects.created} aCtualizadas=${stats.subjects.updated} falhas=${stats.subjects.failed}`);
  console.log(`Classes por curso:     cadastrados=${stats.classCourses.created} j\xE1 existiam=${stats.classCourses.existing} falhas=${stats.classCourses.failed}`);
  console.log(`Disciplinas por classe: cadastradas=${stats.classSubjects.created} j\xE1 existiam=${stats.classSubjects.existing} falhas=${stats.classSubjects.failed}`);
  console.log("==============================================");
}

// prisma/seeders/province.seed.ts
var angolaData = [
  {
    province: "Bengo",
    municipalities: ["Ambriz", "Bula Atumba", "Dande", "Dembos", "Nambuangongo", "Pango Aluqu\xE9m"]
  },
  {
    province: "Benguela",
    municipalities: ["Ba\xEDa Farta", "Balombo", "Benguela", "Bocoio", "Caimbambo", "Catumbela", "Chongor\xF3i", "Cubal", "Ganda", "Lobito"]
  },
  {
    province: "Bi\xE9",
    municipalities: ["Andulo", "Camacupa", "Catabola", "Chitembo", "Cuemba", "Cuito", "Cunhinga", "Mumbu\xE9", "Nhar\xEAa"]
  },
  {
    province: "Cabinda",
    municipalities: ["Belize", "Buco-Zau", "Cabinda", "Cacongo"]
  },
  {
    province: "Cuando Cubango",
    municipalities: ["Caiundo", "Calai", "Cuangar", "Cuchi", "Cuito Cuanavale", "Dirico", "Mavinga", "Menongue", "Rivungo"]
  },
  {
    province: "Cuanza Norte",
    municipalities: ["Ambaca", "Banga", "Bolongongo", "Cambambe", "Cazengo", "Golungo Alto", "Gonguembo", "Lucala", "Quiculungo", "Samba Caju"]
  },
  {
    province: "Cuanza Sul",
    municipalities: ["Amboim", "Cassongue", "Cela", "Conda", "Ebo", "Libolo", "Mussende", "Porto Amboim", "Quibala", "Quilenda", "Seles", "Sumbe"]
  },
  {
    province: "Cunene",
    municipalities: ["Cahama", "Cuanhama", "Curoca", "Cuvelai", "Namacunde", "Ombadja"]
  },
  {
    province: "Huambo",
    municipalities: ["Bailundo", "Cachiungo", "Ca\xE1la", "Ekunha", "Huambo", "Londuimbale", "Longonjo", "Mungo", "Chicala-Choloanga", "Chinjenje", "Ucuma"]
  },
  {
    province: "Hu\xEDla",
    municipalities: ["Caconda", "Cacula", "Caluquembe", "Chiange", "Chibia", "Chicomba", "Chipindo", "Cuvango", "Humpata", "Jamba", "Lubango", "Matala", "Quilengues", "Quipungo"]
  },
  {
    province: "Icolo e Bengo",
    municipalities: ["Catete", "Icolo e Bengo"]
  },
  {
    province: "Luanda",
    municipalities: ["Belas", "Cacuaco", "Cazenga", "Kilamba Kiaxi", "Luanda", "Quissama", "Talatona", "Viana"]
  },
  {
    province: "Lunda Norte",
    municipalities: ["Cambulo", "Capenda-Camulemba", "Caungula", "Chitato", "Cuango", "Cu\xEDlo", "L\xF3vua", "Lubalo", "Lucapa", "X\xE1-Muteba"]
  },
  {
    province: "Lunda Sul",
    municipalities: ["Cacolo", "Dala", "Muconda", "Saurimo"]
  },
  {
    province: "Malanje",
    municipalities: ["Cacuso", "Calandula", "Cambundi-Catembo", "Cangandala", "Caombo", "Cuaba Nzoji", "Cunda-Dia-Baze", "Luquembo", "Malanje", "Marimba", "Massango", "Mucari", "Quela", "Quirima"]
  },
  {
    province: "Moxico",
    municipalities: ["Alto Zambeze", "Bundas", "Camanongue", "L\xE9ua", "Luau", "Luacano", "Luchazes", "Cameia", "Moxico"]
  },
  {
    province: "Namibe",
    municipalities: ["Bibala", "Camucuio", "Mo\xE7\xE2medes", "T\xF4mbua", "Virei"]
  },
  {
    province: "U\xEDge",
    municipalities: ["Alto Cauale", "Ambu\xEDla", "Bembe", "Buengas", "Bungo", "Damba", "Milunga", "Mucaba", "Negage", "Puri", "Quimbele", "Quitexe", "Sanza Pombo", "Songo", "U\xEDge", "Zombo"]
  },
  {
    province: "Zaire",
    municipalities: ["Cuimba", "Mbanza Kongo", "N\xF3qui", "Nzeto", "Soyo", "Tomboco"]
  }
];
async function seedProvinceMunicipality(tx = prisma) {
  for (const item of angolaData) {
    let provinceRecord = await tx.province.findFirst({
      where: { name: item.province }
    });
    if (!provinceRecord) {
      provinceRecord = await tx.province.create({
        data: { name: item.province }
      });
    }
    console.log(`Processando prov\xEDncia: ${provinceRecord.name}`);
    for (const muniName of item.municipalities) {
      const muniExists = await tx.municipality.findFirst({
        where: {
          name: muniName,
          province_id: provinceRecord.id
        }
      });
      if (!muniExists) {
        await tx.municipality.create({
          data: {
            name: muniName,
            province_id: provinceRecord.id
          }
        });
      }
    }
  }
  console.log("Seed de prov\xEDncias e munic\xEDpios conclu\xEDdo com sucesso!");
}

// prisma/seeders/position.seed.ts
var defaultPositions = [
  { name: "Director Geral", editable: false },
  { name: "Subdirector Pedag\xF3gico", editable: false },
  { name: "Subdirector Administrativo", editable: false },
  { name: "Coordenador de Curso", editable: false },
  { name: "Coordenador de Disciplina", editable: false },
  { name: "Professor", editable: false },
  { name: "Secret\xE1rio", editable: false },
  { name: "Tesoureiro", editable: false },
  { name: "Contabilista", editable: false },
  { name: "T\xE9cnico de Recursos Humanos", editable: false },
  { name: "T\xE9cnico de Inform\xE1tica", editable: false },
  { name: "Recepcionista", editable: false },
  { name: "Auxiliar de Limpeza", editable: false },
  { name: "Seguran\xE7a", editable: false }
];
async function seedPositions(tx = prisma) {
  for (const item of defaultPositions) {
    const existing = await tx.position.findFirst({
      where: {
        name: item.name,
        school_id: null
      }
    });
    if (!existing) {
      await tx.position.create({
        data: {
          name: item.name,
          department_id: null,
          school_id: null,
          editable: item.editable
        }
      });
    }
  }
  console.log("Seed de cargos conclu\xEDdo com sucesso!");
}

// routes/seed.route.ts
var seedRoutes = Router5();
seedRoutes.get("/seed/execute", async (req, res) => {
  try {
    console.log("Iniciando execu\xE7\xE3o dos seeders...");
    await prisma.$transaction(
      async (tx) => {
        await seedAdmin(tx);
        await seedAcademic(tx);
        await seedProvinceMunicipality(tx);
        await seedPositions(tx);
      },
      { maxWait: 1e4, timeout: 12e4 }
    );
    console.log("Seeders executados com sucesso!");
    return res.status(200).json("sucesso seed");
  } catch (error) {
    console.error("Erro na execu\xE7\xE3o dos seeders:", error);
    return errorReport(res, error);
  }
});

// repository/department.repository.ts
var DepartmentRepository = class extends BaseRepository {
  constructor() {
    super("department");
  }
};
var departmentRepository = new DepartmentRepository();

// validators/department.schema.ts
import { z as z27 } from "zod";
var createDepartmentSchema = z27.object({
  name: z27.string({ required_error: "O nome \xE9 obrigat\xF3rio" }).min(1, "O nome \xE9 obrigat\xF3rio"),
  editable: z27.boolean().optional(),
  school_id: z27.number({ required_error: "O school_id \xE9 obrigat\xF3rio" }).optional().nullable()
});
var updateDepartmentSchema = createDepartmentSchema.partial();

// services/department.service.ts
var DepartmentService = class extends BaseService {
  constructor() {
    super(
      departmentRepository,
      "department",
      {
        create: createDepartmentSchema,
        update: updateDepartmentSchema
      },
      {
        tenant: "mixed",
        include: {
          positions: true,
          employees: true
        }
      }
    );
  }
};
var department_service_default = new DepartmentService();

// routes/department.routes.ts
var departmentRoutes = new CrudRoutes(department_service_default, "departments").router;

// repository/position.repository.ts
var PositionRepository = class extends BaseRepository {
  constructor() {
    super("position");
  }
};
var positionRepository = new PositionRepository();

// validators/position.schema.ts
import { z as z28 } from "zod";
var createPositionSchema = z28.object({
  name: z28.string({ required_error: "O nome \xE9 obrigat\xF3rio" }).min(1, "O nome \xE9 obrigat\xF3rio"),
  department_id: z28.number().int().positive().nullable().optional(),
  editable: z28.boolean().optional(),
  school_id: z28.number({ required_error: "O school_id \xE9 obrigat\xF3rio" }).optional().nullable()
});
var updatePositionSchema = createPositionSchema.partial();

// services/position.service.ts
var PositionService = class extends BaseService {
  constructor() {
    super(
      positionRepository,
      "position",
      {
        create: createPositionSchema,
        update: updatePositionSchema
      },
      {
        tenant: "mixed",
        include: {
          department: true,
          employees: true
        }
      }
    );
  }
};
var position_service_default = new PositionService();

// routes/position.routes.ts
var positionRoutes = new CrudRoutes(position_service_default, "positions").router;

// repository/employee.repository.ts
var EmployeeRepository = class extends BaseRepository {
  constructor() {
    super("employee");
  }
};
var employeeRepository = new EmployeeRepository();

// repository/employee-position.repository.ts
var EmployeePositionRepository = class extends BaseRepository {
  constructor() {
    super("employeePosition");
  }
};
var employeePositionRepository = new EmployeePositionRepository();

// validators/employee.schema.ts
import { z as z29 } from "zod";
var positionIdsSchema = z29.array(z29.coerce.number().int().positive()).optional().default([]);
var createEmployeeSchema = z29.object({
  person: createPersonSchema,
  department_id: z29.coerce.number().int().positive().nullable().optional(),
  position_id: z29.coerce.number().int().positive().nullable().optional(),
  position_ids: positionIdsSchema,
  school_id: z29.coerce.number().int().positive().nullable().optional()
});
var updateEmployeeSchema = z29.object({
  person: updatePersonSchema.optional(),
  department_id: z29.coerce.number().int().positive().nullable().optional(),
  position_id: z29.coerce.number().int().positive().nullable().optional(),
  position_ids: z29.array(z29.coerce.number().int().positive()).optional(),
  school_id: z29.coerce.number().int().positive().nullable().optional()
});

// utils/employee.util.ts
function parseBirthday(birthday) {
  if (!birthday) return birthday;
  if (birthday instanceof Date) return birthday;
  if (typeof birthday === "string") {
    const trimmed = birthday.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return /* @__PURE__ */ new Date(`${trimmed}T00:00:00.000Z`);
    }
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? birthday : parsed;
  }
  return birthday;
}
function normalizeEmployeePerson(person, isCreate = false) {
  if (!person) return person;
  const normalized = { ...person };
  if (isCreate) {
    normalized.nif = normalized.nif || normalized.bi_number;
  } else if (normalized.bi_number && !normalized.nif) {
    normalized.nif = normalized.bi_number;
  }
  if (normalized.birthday !== void 0) {
    normalized.birthday = parseBirthday(normalized.birthday);
  }
  return normalized;
}
function normalizeEmployeePositions(positionId, positionIds) {
  const uniqueIds = Array.from(
    /* @__PURE__ */ new Set([
      ...positionId ? [Number(positionId)] : [],
      ...Array.isArray(positionIds) ? positionIds.map(Number).filter(Boolean) : []
    ])
  );
  const primaryPositionId = positionId && uniqueIds.includes(Number(positionId)) ? Number(positionId) : uniqueIds[0] ?? null;
  return { uniqueIds, primaryPositionId };
}

// services/employee.service.ts
var EMPLOYEE_INCLUDE = {
  person: true,
  department: true,
  position: true,
  school: true,
  employeePositions: {
    include: { position: true }
  }
};
var EmployeeService = class extends BaseService {
  constructor() {
    super(
      employeeRepository,
      "employee",
      {
        create: createEmployeeSchema,
        update: updateEmployeeSchema
      },
      {
        tenant: "mixed",
        modes: { person: "global" },
        include: EMPLOYEE_INCLUDE
      }
    );
  }
  async beforeCreate(data, _ctx) {
    const body = data;
    if (body?.person) {
      body.person = normalizeEmployeePerson(body.person, true);
    }
    return body;
  }
  async beforeUpdate(data, _ctx) {
    const body = data;
    if (body?.person) {
      body.person = normalizeEmployeePerson(body.person, false);
    }
    return body;
  }
  async create(ctx, data) {
    const schema = this.schemas?.create;
    let body = schema ? await schema.parseAsync(data) : data;
    body = await this.beforeCreate(body, ctx);
    const {
      person: personDto,
      position_ids: positionIds,
      position_id: rawPositionId,
      ...employeeDto
    } = body;
    const { uniqueIds, primaryPositionId } = normalizeEmployeePositions(rawPositionId, positionIds);
    const employeeData = this.prepareData(
      "employee",
      ctx,
      { ...employeeDto, position_id: primaryPositionId },
      true
    );
    const schoolId = employeeData.school_id ?? ctx?.school_id ?? null;
    return await prisma.$transaction(async (tx) => {
      const personPayload = this.prepareData("person", ctx, personDto, true, true);
      const person = await personRepository.create({ data: personPayload }, "person", tx);
      const employee = await employeeRepository.create(
        {
          data: {
            ...employeeData,
            school_id: schoolId,
            person_id: person.id,
            position_id: primaryPositionId
          }
        },
        "employee",
        tx
      );
      for (const posId of uniqueIds) {
        await employeePositionRepository.create(
          {
            data: {
              employee_id: employee.id,
              position_id: posId,
              is_primary: posId === primaryPositionId,
              active: true,
              school_id: schoolId
            }
          },
          "employeePosition",
          tx
        );
      }
      return await employeeRepository.findFirst(
        { where: { id: employee.id }, include: EMPLOYEE_INCLUDE },
        "employee",
        tx
      );
    });
  }
  async update(ctx, id, data) {
    const schema = this.schemas?.update;
    let body = schema ? await schema.parseAsync(data) : data;
    body = await this.beforeUpdate(body, ctx);
    const {
      person: personDto,
      position_ids: positionIds,
      position_id: rawPositionId,
      ...employeeDto
    } = body;
    const shouldSyncPositions = positionIds !== void 0 || rawPositionId !== void 0;
    const { uniqueIds, primaryPositionId } = normalizeEmployeePositions(rawPositionId, positionIds);
    const employeeData = this.prepareData(
      "employee",
      ctx,
      shouldSyncPositions ? { ...employeeDto, position_id: primaryPositionId } : employeeDto,
      false
    );
    const parsedId = Number(this.parseId(id));
    return await prisma.$transaction(async (tx) => {
      const existingEmployee = await employeeRepository.findFirst(
        { where: this.writeScope("employee", ctx, { id: parsedId }) },
        "employee",
        tx
      );
      if (!existingEmployee) {
        throw new Error("NOT_FOUND");
      }
      if (personDto && existingEmployee.person_id) {
        const personPayload = this.prepareData("person", ctx, personDto, false, true);
        await personRepository.update(
          { where: { id: existingEmployee.person_id }, data: personPayload },
          "person",
          tx
        );
      }
      await employeeRepository.update(
        { where: { id: parsedId }, data: employeeData },
        "employee",
        tx
      );
      if (shouldSyncPositions) {
        await tx.employeePosition.deleteMany({
          where: { employee_id: parsedId }
        });
        const schoolId = employeeData.school_id ?? existingEmployee.school_id ?? null;
        for (const posId of uniqueIds) {
          await employeePositionRepository.create(
            {
              data: {
                employee_id: parsedId,
                position_id: posId,
                is_primary: posId === primaryPositionId,
                active: true,
                school_id: schoolId
              }
            },
            "employeePosition",
            tx
          );
        }
      }
      return await employeeRepository.findFirst(
        { where: { id: parsedId }, include: EMPLOYEE_INCLUDE },
        "employee",
        tx
      );
    });
  }
};
var employee_service_default = new EmployeeService();

// routes/employee.routes.ts
var employeeRoutes = new CrudRoutes(employee_service_default, "employees").router;

// repository/province.repository.ts
var ProvinceRepository = class extends BaseRepository {
  constructor() {
    super("province");
  }
};
var provinceRepository = new ProvinceRepository();

// validators/province.schema.ts
import { z as z30 } from "zod";
var createProvinceSchema = z30.object({
  name: z30.string({ required_error: "O nome da prov\xEDncia \xE9 obrigat\xF3rio" }).min(1, "O nome da prov\xEDncia \xE9 obrigat\xF3rio")
});
var updateProvinceSchema = createProvinceSchema.partial();

// services/province.service.ts
var ProvinceService = class extends BaseService {
  constructor() {
    super(
      provinceRepository,
      "province",
      {
        create: createProvinceSchema,
        update: updateProvinceSchema
      },
      {
        tenant: "global",
        include: {
          municipalities: true
        }
      }
    );
  }
};
var province_service_default = new ProvinceService();

// routes/province.routes.ts
var provinceRoutes = new CrudRoutes(province_service_default, "provinces").router;

// repository/municipality.repository.ts
var MunicipalityRepository = class extends BaseRepository {
  constructor() {
    super("municipality");
  }
};
var municipalityRepository = new MunicipalityRepository();

// validators/municipality.schema.ts
import { z as z31 } from "zod";
var createMunicipalitySchema = z31.object({
  name: z31.string({ required_error: "O nome do munic\xEDpio \xE9 obrigat\xF3rio" }).min(1, "O nome do munic\xEDpio \xE9 obrigat\xF3rio"),
  province_id: z31.coerce.number({ required_error: "A prov\xEDncia \xE9 obrigat\xF3ria" }).int().positive()
});
var updateMunicipalitySchema = createMunicipalitySchema.partial();

// services/municipality.service.ts
var MunicipalityService = class extends BaseService {
  constructor() {
    super(
      municipalityRepository,
      "municipality",
      {
        create: createMunicipalitySchema,
        update: updateMunicipalitySchema
      },
      {
        tenant: "global",
        include: {
          province: true
        }
      }
    );
  }
};
var municipality_service_default = new MunicipalityService();

// routes/municipality.routes.ts
var municipalityRoutes = new CrudRoutes(municipality_service_default, "municipalities").router;

// repository/student-presence.repository.ts
var StudentPresenceRepository = class extends BaseRepository {
  constructor() {
    super("studentPresence");
  }
};
var studentPresenceRepository = new StudentPresenceRepository();

// validators/student-presence.schema.ts
import { z as z32 } from "zod";
var createStudentPresenceSchema = z32.object({
  date: z32.coerce.date().optional().nullable(),
  groupconfig_id: z32.number({ required_error: "O groupconfig_id \xE9 obrigat\xF3rio" }),
  teacher_id: z32.number({ required_error: "O teacher_id \xE9 obrigat\xF3rio" }),
  subject_id: z32.number({ required_error: "O subject_id \xE9 obrigat\xF3rio" }),
  periodstudy_id: z32.number().int().positive().optional().nullable(),
  schedule_id: z32.number().int().positive().optional().nullable(),
  school_id: z32.number({ required_error: "O school_id \xE9 obrigat\xF3rio" }).optional().nullable()
});
var updateStudentPresenceSchema = createStudentPresenceSchema.partial();

// utils/role.util.ts
var DIRECTOR_ROLE_NAMES = [
  "director",
  "diretor",
  "Director",
  "Diretor",
  "DIRECTOR",
  "DIRETOR"
];
async function hasRole(userId, roleNames, schoolId) {
  if (userId === void 0 || userId === null || userId === "") {
    return false;
  }
  const parsedUserId = Number(userId);
  if (Number.isNaN(parsedUserId)) {
    return false;
  }
  const parsedSchoolId = schoolId !== void 0 && schoolId !== null && schoolId !== "" ? Number(schoolId) : void 0;
  const schoolFilter = parsedSchoolId !== void 0 && !Number.isNaN(parsedSchoolId) ? { OR: [{ school_id: parsedSchoolId }, { school_id: null }] } : {};
  const match = await prisma.userRole.findFirst({
    where: {
      user_id: parsedUserId,
      ...schoolFilter,
      role: {
        name: {
          in: [...roleNames]
        }
      }
    },
    select: { id: true }
  });
  return Boolean(match);
}
async function isDirector(ctxOrUserId, schoolId) {
  if (typeof ctxOrUserId === "object" && ctxOrUserId !== null) {
    return hasRole(ctxOrUserId.userId, DIRECTOR_ROLE_NAMES, ctxOrUserId.schoolId);
  }
  return hasRole(ctxOrUserId, DIRECTOR_ROLE_NAMES, schoolId);
}

// utils/student-presence.util.ts
function normalizeLessonDate(input) {
  if (!input) {
    const now = /* @__PURE__ */ new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  }
  if (typeof input === "string") {
    const trimmed = input.trim();
    const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);
      return new Date(Date.UTC(year, month - 1, day));
    }
  }
  const parsed = new Date(input);
  if (Number.isNaN(parsed.getTime())) {
    const now = /* @__PURE__ */ new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  }
  return new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
}
function getLessonDayBounds(input) {
  const start = normalizeLessonDate(input);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1e3);
  return { start, end };
}
function buildTenantSchoolWhere(schoolId) {
  return schoolId !== void 0 && schoolId !== null ? { school_id: schoolId } : { school_id: null };
}

// services/student-presence.service.ts
var StudentPresenceService = class extends BaseService {
  constructor() {
    super(
      studentPresenceRepository,
      "studentPresence",
      {
        create: createStudentPresenceSchema,
        update: updateStudentPresenceSchema
      },
      {
        tenant: "mixed",
        include: {
          groupconfig: {
            include: {
              group: true,
              course: true,
              class: true,
              period: true,
              room: true,
              year: true
            }
          },
          teacher: {
            include: {
              user: true
            }
          },
          school: true,
          subject: true,
          periodstudy: true,
          schedule: true,
          author: true,
          student_presence_lists: {
            include: {
              student: {
                include: {
                  user: true
                }
              }
            }
          }
        }
      }
    );
  }
  normalizePeriodstudyId(value) {
    if (value === void 0) return void 0;
    if (value === null || value === "") return null;
    const parsed = Number(value);
    return Number.isNaN(parsed) ? null : parsed;
  }
  async beforeCreate(data, ctx) {
    const payload = { ...data ?? {} };
    if (ctx.userId !== void 0 && ctx.userId !== null && payload.created_by === void 0) {
      payload.created_by = Number(ctx.userId);
    }
    if (payload.date !== void 0) {
      payload.date = normalizeLessonDate(payload.date);
    }
    if (payload.periodstudy_id !== void 0) {
      payload.periodstudy_id = this.normalizePeriodstudyId(payload.periodstudy_id);
    }
    return payload;
  }
  async beforeUpdate(data, _ctx) {
    const payload = { ...data ?? {} };
    if (payload.date !== void 0 && payload.date !== null) {
      payload.date = normalizeLessonDate(payload.date);
    }
    if (payload.periodstudy_id !== void 0) {
      payload.periodstudy_id = this.normalizePeriodstudyId(payload.periodstudy_id);
    }
    return payload;
  }
  async create(ctx, data, model, customSchema) {
    const m = this.getModel(model);
    const schema = customSchema || this.schemas?.create;
    let validated = schema ? await schema.parseAsync(data) : data;
    validated = await this.beforeCreate(validated, ctx);
    const preparedData = this.prepareData(m, ctx, validated, true);
    if (preparedData.periodstudy_id !== void 0) {
      preparedData.periodstudy_id = this.normalizePeriodstudyId(preparedData.periodstudy_id);
    }
    const { start, end } = getLessonDayBounds(preparedData.date);
    preparedData.date = start;
    const tenantWhere = buildTenantSchoolWhere(preparedData.school_id);
    const duplicate = await this.repository.findFirst(
      {
        where: {
          ...tenantWhere,
          teacher_id: Number(preparedData.teacher_id),
          groupconfig_id: Number(preparedData.groupconfig_id),
          subject_id: Number(preparedData.subject_id),
          ...preparedData.periodstudy_id !== void 0 ? { periodstudy_id: preparedData.periodstudy_id } : {},
          ...preparedData.schedule_id != null ? { schedule_id: Number(preparedData.schedule_id) } : {},
          date: {
            gte: start,
            lt: end
          }
        },
        select: { id: true }
      },
      m
    );
    if (duplicate) {
      throw new CrudError(
        "CONFLICT",
        "J\xE1 existe uma chamada registada para este professor, turma, disciplina e data."
      );
    }
    try {
      return await this.repository.create({ data: preparedData }, m);
    } catch (err) {
      if (err?.code === "P2002") {
        throw new CrudError(
          "CONFLICT",
          "J\xE1 existe uma chamada registada para este professor, turma, disciplina e data."
        );
      }
      throw err;
    }
  }
  async list(ctx, options = {}, model) {
    let roleWhere;
    if (ctx?.isSuperAdmin) {
      roleWhere = void 0;
    } else if (await isDirector(ctx)) {
      roleWhere = void 0;
    } else {
      if (!ctx?.userId) {
        return [];
      }
      roleWhere = { created_by: Number(ctx.userId) };
    }
    const where = options.where && roleWhere ? { AND: [options.where, roleWhere] } : roleWhere ?? options.where;
    return super.list(
      ctx,
      {
        ...options,
        where
      },
      model
    );
  }
};
var student_presence_service_default = new StudentPresenceService();

// routes/student-presence.routes.ts
var studentPresenceRoutes = new CrudRoutes(student_presence_service_default, "student-presences").router;

// repository/student-presence-list.repository.ts
var StudentPresenceListRepository = class extends BaseRepository {
  constructor() {
    super("studentPresenceList");
  }
};
var studentPresenceListRepository = new StudentPresenceListRepository();

// validators/student-presence-list.schema.ts
import { z as z33 } from "zod";
var presenceStatusEnum = z33.enum(["PRESENT", "ABSENT", "JUSTIFICATED"]);
var createStudentPresenceListSchema = z33.object({
  student_presence_id: z33.number({ required_error: "O student_presence_id \xE9 obrigat\xF3rio" }),
  student_id: z33.number({ required_error: "O student_id \xE9 obrigat\xF3rio" }),
  status: presenceStatusEnum.default("PRESENT"),
  school_id: z33.number({ required_error: "O school_id \xE9 obrigat\xF3rio" }).optional().nullable()
});
var updateStudentPresenceListSchema = createStudentPresenceListSchema.partial();

// services/student-presence-list.service.ts
var StudentPresenceListService = class extends BaseService {
  constructor() {
    super(
      studentPresenceListRepository,
      "studentPresenceList",
      {
        create: createStudentPresenceListSchema,
        update: updateStudentPresenceListSchema
      },
      {
        tenant: "mixed",
        include: {
          student_presence: true,
          student: true
        }
      }
    );
  }
};
var student_presence_list_service_default = new StudentPresenceListService();

// routes/student-presence-list.routes.ts
var studentPresenceListRoutes = new CrudRoutes(student_presence_list_service_default, "student-presence-lists").router;

// routes/export.routes.ts
import { Router as Router7 } from "express";

// routes/base/export.router.ts
import { Router as Router6 } from "express";

// utils/export.utils.ts
import Handlebars from "handlebars";
import PdfPrinter from "pdfmake";
import * as cheerio from "cheerio";
import * as XLSX from "xlsx";
import { existsSync, readFileSync } from "node:fs";
import path2 from "node:path";
var TEMPLATES_DIR = path2.resolve(process.cwd(), "templates");
var LOGO_PATH = path2.resolve(process.cwd(), "assets", "emblema_angola.png");
var PAGE_MARGIN = 34;
var CONTENT_WIDTH = 595 - PAGE_MARGIN * 2;
var PDF_STYLE = {
  fontSize: 10,
  tableFontSize: 9,
  logoWidth: 30,
  headerLineWidth: 1.5,
  tableHeaderColor: "#f3f4f6",
  headingSizes: { h1: 18, h2: 14, h3: 12 }
};
var FONTS = {
  Helvetica: {
    normal: "Helvetica",
    bold: "Helvetica-Bold",
    italics: "Helvetica-Oblique",
    bolditalics: "Helvetica-BoldOblique"
  }
};
var EXCEL_SELECTOR = ".topo p, h1, h2, h3, .campos > *, .resumo, table";
var printer = new PdfPrinter(FONTS);
var readTemplate = (file) => readFileSync(path2.join(TEMPLATES_DIR, file), "utf-8");
var readLogo = () => existsSync(LOGO_PATH) ? `data:image/jpeg;base64,${readFileSync(LOGO_PATH).toString("base64")}` : null;
var cleanText = (text) => text.replace(/\s+/g, " ").trim();
var renderTemplate = (templateFile, data, ctx) => {
  const conteudo = Handlebars.compile(readTemplate(templateFile))(data);
  return Handlebars.compile(readTemplate("base.html"))({
    ...data,
    logo: readLogo(),
    conteudo,
    HEADER_CONTENT: {
      republica: String(data?.escola?.republic ?? "REP\xDABLICA DE ANGOLA").toUpperCase(),
      ministerio: String(data?.escola?.minister ?? "MINIST\xC9RIO DA EDUCA\xC7\xC3O").toUpperCase(),
      escola: String(data?.escola?.fullname ?? "").toUpperCase()
    }
  });
};
var inlineRuns = ($, node, bold = false) => node.contents().toArray().flatMap((child) => {
  if (child.type === "text") {
    const text = String(child.data).replace(/\s+/g, " ");
    return text.trim() ? [{ text, bold }] : [];
  }
  if (child.type !== "tag" || child.name === "img") return [];
  const isBold = bold || child.name === "strong" || child.name === "b";
  return inlineRuns($, $(child), isBold);
});
var headerToPdf = ($, node) => {
  const children = node.children().toArray();
  const items = children.flatMap((element, index) => {
    const child = $(element);
    if (child.is("img")) {
      const source = child.attr("src");
      return source ? [{ image: source, width: PDF_STYLE.logoWidth, alignment: "center", margin: [0, 0, 0, 8] }] : [];
    }
    const isLast = index === children.length - 1;
    return [
      {
        text: inlineRuns($, child),
        alignment: "center",
        margin: [0, 0, 0, isLast ? 0 : 4]
      }
    ];
  });
  const line = {
    canvas: [
      { type: "line", x1: 0, y1: 0, x2: CONTENT_WIDTH, y2: 0, lineWidth: PDF_STYLE.headerLineWidth }
    ],
    margin: [0, 8, 0, 12]
  };
  return [...items, line];
};
var tableToPdf = ($, node) => {
  const trs = node.find("tr").toArray();
  if (!trs.length) return { text: "" };
  const rows = trs.map((tr) => {
    const row = $(tr);
    const isHeader = row.children("td").length === 0;
    return row.children("th, td").toArray().map((cell) => {
      const padding = Number($(cell).attr("data-padding")) || 0;
      const margin = [0, padding, 0, padding];
      return {
        text: cleanText($(cell).text()),
        bold: isHeader,
        fillColor: isHeader ? PDF_STYLE.tableHeaderColor : void 0,
        margin
      };
    });
  });
  const widths = $(trs[0]).children("th, td").toArray().map((cell) => Number($(cell).attr("data-width")) || "*");
  const hasHeader = $(trs[0]).children("td").length === 0;
  return {
    margin: [0, 10, 0, 0],
    fontSize: PDF_STYLE.tableFontSize,
    table: {
      headerRows: hasHeader ? 1 : 0,
      dontBreakRows: true,
      widths,
      body: rows
    }
  };
};
var blockToPdf = ($, node) => {
  if (node.is(".topo")) return headerToPdf($, node);
  if (node.is("h1, h2, h3")) {
    const tag = node.get(0)?.tagName ?? "h2";
    return [
      {
        text: inlineRuns($, node),
        fontSize: PDF_STYLE.headingSizes[tag],
        bold: true,
        margin: [0, 6, 0, 8]
      }
    ];
  }
  if (node.is(".campos")) {
    return node.children().toArray().map((element) => ({ text: inlineRuns($, $(element)), margin: [0, 0, 0, 2] }));
  }
  if (node.is("table")) return [tableToPdf($, node)];
  if (!cleanText(node.text())) return [];
  return [
    {
      text: inlineRuns($, node),
      alignment: node.is(".center") ? "center" : node.is(".right") ? "right" : "left",
      margin: [0, 8, 0, 0]
    }
  ];
};
var htmlToPdf = (html) => {
  const $ = cheerio.load(html);
  const content = $("body").children().toArray().flatMap((element) => blockToPdf($, $(element)));
  const definition = {
    pageSize: "A4",
    pageMargins: [PAGE_MARGIN, PAGE_MARGIN, PAGE_MARGIN, PAGE_MARGIN],
    defaultStyle: { font: "Helvetica", fontSize: PDF_STYLE.fontSize },
    content
  };
  return new Promise((resolve, reject) => {
    const pdf = printer.createPdfKitDocument(definition);
    const chunks = [];
    pdf.on("data", (chunk) => chunks.push(chunk));
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("error", reject);
    pdf.end();
  });
};
var collectRows = (html) => {
  const $ = cheerio.load(html);
  const rows = [];
  $(EXCEL_SELECTOR).each((_, element) => {
    const node = $(element);
    if (node.is("table")) {
      node.find("tr").each((__, tr) => {
        rows.push(
          $(tr).children("th, td").map((___, cell) => cleanText($(cell).text())).get()
        );
      });
      rows.push([]);
      return;
    }
    const text = cleanText(node.text());
    if (text) rows.push([text]);
  });
  return rows;
};
var buildColumnWidths = (rows) => {
  const widths = [];
  for (const row of rows) {
    if (row.length < 2) continue;
    row.forEach((cell, index) => {
      widths[index] = Math.max(widths[index] ?? 10, cell.length + 2);
    });
  }
  return widths.map((wch) => ({ wch: Math.min(wch, 50) }));
};
var htmlToExcel = async (html) => {
  const rows = collectRows(html);
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet["!cols"] = buildColumnWidths(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "Exporta\xE7\xE3o");
  return XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
};

// routes/base/export.router.ts
var EXPORT_BASE_PATH = "/exports";
var FORMATS = {
  excel: {
    extension: "xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    render: htmlToExcel
  },
  pdf: {
    extension: "pdf",
    mimeType: "application/pdf",
    render: htmlToPdf
  }
};
var ExportRouter = class {
  constructor(definition) {
    this.definition = definition;
    this.basePath = `${EXPORT_BASE_PATH}/${definition.name}`;
    this.initRoutes();
  }
  definition;
  router = Router6();
  basePath;
  getContext(req) {
    const anyReq = req;
    const userId = anyReq.userId ?? anyReq.user?.id ?? anyReq.user?.userId ?? anyReq.auth?.userId ?? anyReq.auth?.id;
    return {
      schoolId: anyReq.schoolId ?? req.headers["x-school-id"],
      userId,
      isSuperAdmin: Boolean(anyReq.isSuperAdmin ?? anyReq.user?.isSuperAdmin)
    };
  }
  loadFile(req, withId) {
    const ctx = this.getContext(req);
    if (!withId) {
      return this.definition.loadMany(ctx, req.query);
    }
    const id = String(crypto_service_default.decryptId(String(req.params.id)));
    return this.definition.loadOne(ctx, id, req.query);
  }
  createHandler(format, withId) {
    const { extension, mimeType, render } = FORMATS[format];
    return async (req, res) => {
      try {
        const { fileName, html } = await this.loadFile(req, withId);
        const buffer = await render(html);
        const safeName = fileName.replace(/[^a-zA-Z0-9-]+/g, "-");
        res.setHeader("Content-Type", mimeType);
        res.setHeader("Content-Disposition", `attachment; filename="${safeName}.${extension}"`);
        return res.status(200).send(buffer);
      } catch (error) {
        console.error(error);
        return errorReport(res, error);
      }
    };
  }
  initRoutes() {
    this.router.get(`${this.basePath}/excel`, this.createHandler("excel", false));
    this.router.get(`${this.basePath}/pdf`, this.createHandler("pdf", false));
    this.router.get(`${this.basePath}/:id/excel`, this.createHandler("excel", true));
    this.router.get(`${this.basePath}/:id/pdf`, this.createHandler("pdf", true));
  }
};

// exports/student-presence.export.ts
var STATUS_LABELS = {
  PRESENT: "Presente",
  ABSENT: "Falta",
  JUSTIFICATED: "Justificado"
};
var formatDate = (value) => value ? new Date(value).toLocaleDateString("pt-PT", {
  timeZone: "Africa/Luanda",
  day: "2-digit",
  month: "2-digit",
  year: "numeric"
}) : "";
var formatSchedule = (schedule) => schedule ? [schedule.day_of_week, [schedule.start_time, schedule.end_time].filter(Boolean).join(" - ")].filter(Boolean).join(" \xB7 ") : "";
var teacherName = (presence) => presence.teacher?.user?.name ?? presence.teacher?.name ?? "";
var groupName = (presence) => presence.groupconfig?.group?.name ?? presence.groupconfig?.name ?? "";
var studentName = (entry) => entry.student?.user?.name ?? entry.student?.name ?? `Aluno #${entry.student_id}`;
var studentCode = (entry) => String(entry.student?.processnum ?? entry.student?.codenumber ?? "");
var countStatuses = (presence) => {
  const entries = presence.student_presence_lists ?? [];
  const count = (status) => entries.filter((entry) => entry.status === status).length;
  const present = count("PRESENT");
  const total = entries.length;
  return {
    presentes: present,
    faltas: count("ABSENT"),
    justificados: count("JUSTIFICATED"),
    assiduidade: total > 0 ? Math.round(present / total * 100) : 0
  };
};
var singlePresenceHtml = (presence, blank) => {
  const group = presence.groupconfig ?? {};
  const students = [...presence.student_presence_lists ?? []].sort(
    (a, b) => studentName(a).localeCompare(studentName(b), "pt")
  );
  return renderTemplate(blank ? "student-presence/blank.html" : "student-presence/single.html", {
    titulo: "Lista de Presen\xE7as",
    escola: presence.school ?? "",
    data: formatDate(presence.date),
    turma: groupName(presence),
    curso: group.course?.name,
    classe: group.class?.name,
    turno: group.period?.name,
    sala: group.room?.name,
    anoLectivo: group.year?.name,
    trimestre: presence.periodstudy?.name,
    disciplina: presence.subject?.name,
    professor: teacherName(presence),
    horario: formatSchedule(presence.schedule),
    alunos: students.map((entry) => ({
      processo: studentCode(entry),
      nome: studentName(entry),
      estado: STATUS_LABELS[entry.status] ?? entry.status
    })),
    resumo: countStatuses(presence)
  });
};
var presenceListHtml = (presences) => renderTemplate("student-presence/list.html", {
  titulo: "Relat\xF3rio de Chamadas",
  escola: presences[0]?.school ?? "",
  total: presences.length,
  chamadas: presences.map((presence) => ({
    data: formatDate(presence.date),
    turma: groupName(presence),
    disciplina: presence.subject?.name,
    professor: teacherName(presence),
    ...countStatuses(presence)
  }))
});
var studentPresenceExport = {
  name: "student-presences",
  loadOne: async (ctx, id, query) => {
    const [presence] = await student_presence_service_default.list(ctx, {
      where: { id: Number(id) }
    });
    if (!presence) {
      throw new CrudError("NOT_FOUND", "Chamada n\xE3o encontrada.");
    }
    const blank = query.blank === "true";
    return {
      fileName: blank ? `chamada-${presence.id}-em-branco` : `chamada-${presence.id}-${formatDate(presence.date)}`,
      html: singlePresenceHtml(presence, blank)
    };
  },
  loadMany: async (ctx, query) => ({
    fileName: "chamadas-presenca",
    html: presenceListHtml(
      await student_presence_service_default.list(ctx, query)
    )
  })
};

// routes/export.routes.ts
var exportDefinitions = [
  studentPresenceExport
];
var exportRoutes = Router7();
for (const definition of exportDefinitions) {
  exportRoutes.use(new ExportRouter(definition).router);
}

// repository/periodstudy.repository.ts
var PeriodstudyRepository = class extends BaseRepository {
  constructor() {
    super("periodstudy");
  }
};
var periodstudyRepository = new PeriodstudyRepository();

// validators/periodstudy.schema.ts
import { z as z34 } from "zod";
var periodstudyBaseSchema = z34.object({
  name: z34.string({
    error: "O nome \xE9 obrigat\xF3rio",
    required_error: "O nome \xE9 obrigat\xF3rio",
    invalid_type_error: "O nome \xE9 inv\xE1lido"
  }).trim().min(1, "O nome \xE9 obrigat\xF3rio"),
  editable: z34.boolean({
    invalid_type_error: "O campo editable \xE9 inv\xE1lido"
  }).optional(),
  isCurrent: z34.boolean({
    invalid_type_error: "O campo isCurrent \xE9 inv\xE1lido"
  }).optional(),
  school_id: z34.number({
    error: "O school_id \xE9 inv\xE1lido",
    required_error: "O school_id \xE9 obrigat\xF3rio",
    invalid_type_error: "O school_id \xE9 inv\xE1lido"
  }).optional().nullable()
});
var createPeriodstudySchema = periodstudyBaseSchema;
var updatePeriodstudySchema = periodstudyBaseSchema.partial();

// utils/periodstudy.utils.ts
var NON_MODEL_FIELDS2 = ["id", "schoolId", "isSuperAdmin", "createdAt", "updatedAt"];
var BOOLEAN_FIELDS = ["editable", "isCurrent"];
function normalizeBooleanField(value) {
  if (value === void 0) return void 0;
  if (typeof value === "boolean") return value;
  if (value === "true" || value === 1) return true;
  if (value === "false" || value === 0) return false;
  return void 0;
}
function sanitizePeriodstudyData(data, extraIgnoredFields = []) {
  const ignored = /* @__PURE__ */ new Set([...NON_MODEL_FIELDS2, ...extraIgnoredFields]);
  const clean2 = {};
  for (const [key, value] of Object.entries(data || {})) {
    if (ignored.has(key)) continue;
    if (BOOLEAN_FIELDS.includes(key)) {
      const normalized = normalizeBooleanField(value);
      if (normalized !== void 0) {
        clean2[key] = normalized;
      }
      continue;
    }
    clean2[key] = value;
  }
  return clean2;
}
function buildOtherActivePeriodstudiesFilter(context = {}, excludeId) {
  const where = {
    isCurrent: true
  };
  const targetExcludeId = excludeId ?? context?.id ?? context?.data?.id;
  if (targetExcludeId !== null && targetExcludeId !== void 0 && targetExcludeId !== "") {
    where.id = { not: Number(targetExcludeId) };
  }
  const rawSchoolId = context?.schoolId ?? context?.school_id ?? context?.data?.school_id;
  if (rawSchoolId !== null && rawSchoolId !== void 0 && rawSchoolId !== "") {
    where.school_id = Number(rawSchoolId);
  }
  return where;
}
async function deactivateOtherActivePeriodstudies(repository, context = {}, excludeId) {
  const periodstudyDelegate = context?.tx?.periodstudy || prisma?.periodstudy || repository?.prisma?.periodstudy || repository?.model;
  const where = buildOtherActivePeriodstudiesFilter(context, excludeId);
  if (typeof periodstudyDelegate?.updateMany === "function") {
    await periodstudyDelegate.updateMany({
      where,
      data: { isCurrent: false }
    });
  }
}

// services/periodstudy.service.ts
var PeriodstudyService = class extends BaseService {
  constructor() {
    super(
      periodstudyRepository,
      "periodstudy",
      {
        create: createPeriodstudySchema,
        update: updatePeriodstudySchema
      },
      {
        tenant: "mixed"
      }
    );
  }
  async beforeCreate(data, ctx) {
    const cleanData = sanitizePeriodstudyData(data);
    if (cleanData?.isCurrent === true) {
      await deactivateOtherActivePeriodstudies(periodstudyRepository, { ...ctx, data: cleanData });
    }
    return cleanData;
  }
  async beforeUpdate(data, ctx) {
    const cleanData = sanitizePeriodstudyData(data);
    if (cleanData?.isCurrent === true) {
      await deactivateOtherActivePeriodstudies(
        periodstudyRepository,
        { ...ctx, data: cleanData },
        data?.id
      );
    }
    return cleanData;
  }
};
var periodstudy_service_default = new PeriodstudyService();

// routes/periodstudy.routes.ts
var periodstudyRoutes = new CrudRoutes(periodstudy_service_default, "periodstudies").router;

// repository/testtype.repository.ts
var TesttypeRepository = class extends BaseRepository {
  constructor() {
    super("testtype");
  }
};
var testtypeRepository = new TesttypeRepository();

// validators/testtype.schema.ts
import { z as z35 } from "zod";
var createTesttypeSchema = z35.object({
  code: z35.string({ required_error: "O c\xF3digo \xE9 obrigat\xF3rio" }).min(1, "O c\xF3digo \xE9 obrigat\xF3rio"),
  name: z35.string({ required_error: "O nome \xE9 obrigat\xF3rio" }).min(1, "O nome \xE9 obrigat\xF3rio"),
  school_id: z35.number().int().positive().nullable().optional()
});
var updateTesttypeSchema = createTesttypeSchema.partial();

// services/testtype.service.ts
var TesttypeService = class extends BaseService {
  constructor() {
    super(
      testtypeRepository,
      "testtype",
      {
        create: createTesttypeSchema,
        update: updateTesttypeSchema
      },
      {
        tenant: "mixed",
        include: {
          school: true,
          periodtests: true,
          tests: true
        }
      }
    );
  }
};
var testtype_service_default = new TesttypeService();

// routes/testtype.routes.ts
var testtypeRoutes = new CrudRoutes(testtype_service_default, "testtypes").router;

// repository/periodtest.repository.ts
var PeriodtestRepository = class extends BaseRepository {
  constructor() {
    super("periodtest");
  }
};
var periodtestRepository = new PeriodtestRepository();

// validators/periodtest.schema.ts
import { z as z36 } from "zod";
var createPeriodtestSchema = z36.object({
  name: z36.string({ required_error: "O nome \xE9 obrigat\xF3rio" }).min(1, "O nome \xE9 obrigat\xF3rio"),
  school_id: z36.number().int().positive().nullable().optional(),
  year_id: z36.number({ required_error: "O ano \xE9 obrigat\xF3rio" }).int().positive(),
  periodstudy_id: z36.number({ required_error: "O per\xEDodo de estudo \xE9 obrigat\xF3rio" }).int().positive(),
  startdate: z36.coerce.date({ required_error: "A data de in\xEDcio \xE9 obrigat\xF3ria" }),
  enddate: z36.coerce.date().nullable().optional(),
  testtype_id: z36.number().int().positive().nullable().optional()
});
var updatePeriodtestSchema = createPeriodtestSchema.partial();

// services/periodtest.service.ts
var PeriodtestService = class extends BaseService {
  constructor() {
    super(
      periodtestRepository,
      "periodtest",
      {
        create: createPeriodtestSchema,
        update: updatePeriodtestSchema
      },
      {
        tenant: "mixed",
        include: {
          school: true,
          year: true,
          testtype: true,
          periodstudy: true,
          tests: true
        }
      }
    );
  }
};
var periodtest_service_default = new PeriodtestService();

// routes/periodtest.routes.ts
var periodtestRoutes = new CrudRoutes(periodtest_service_default, "periodtests").router;

// repository/test.repository.ts
var TestRepository = class extends BaseRepository {
  constructor() {
    super("test");
  }
};
var testRepository = new TestRepository();

// validators/test.schema.ts
import { z as z38 } from "zod";

// utils/zod.utils.ts
import { z as z37 } from "zod";
var clean = (v) => v === "" || v === null || v === void 0 ? void 0 : v;
var cap = (txt) => txt.charAt(0).toUpperCase() + txt.slice(1);
var requiredMsg = (field, art) => `${cap(field)} \xE9 obrigat\xF3ri${art}`;
var idRequired = (field, art = "a") => {
  const name = cap(field);
  const msg = requiredMsg(field, art);
  return z37.preprocess(
    clean,
    z37.coerce.number({ invalid_type_error: msg, required_error: msg }).int(`${name} deve ser um n\xFAmero inteiro`).min(1, msg)
  );
};
var idOptional = (field, art = "a") => {
  const name = cap(field);
  return z37.preprocess(
    clean,
    z37.coerce.number({ invalid_type_error: `${name} deve ser um n\xFAmero` }).int(`${name} deve ser um n\xFAmero inteiro`).min(1, `${art.toUpperCase()} ${field.toLowerCase()} deve ser maior que 0`).nullable().optional()
  );
};
var numRequired = (field, art = "a") => {
  const name = cap(field);
  const msg = requiredMsg(field, art);
  return z37.preprocess(
    clean,
    z37.coerce.number({ invalid_type_error: msg, required_error: msg }).gt(0, `${name} deve ser maior que 0`)
  );
};

// validators/test.schema.ts
var createTestSchema = z38.object({
  name: z38.string({ required_error: "O nome \xE9 obrigat\xF3rio" }).trim().min(1, "O nome \xE9 obrigat\xF3rio"),
  date: z38.coerce.date().optional(),
  max_value: numRequired("a cota\xE7\xE3o m\xE1xima", "a"),
  groupconfig_id: idRequired("a turma configurada", "a"),
  subject_id: idRequired("a disciplina", "a"),
  testtype_id: idRequired("o tipo de prova", "o"),
  periodstudy_id: idRequired("o per\xEDodo de estudo", "o"),
  year_id: idRequired("o ano lectivo", "o"),
  school_id: idOptional("escola", "a"),
  created_by: idOptional("utilizador criador", "o")
});
var updateTestSchema = createTestSchema.partial();

// services/test.service.ts
var TestService = class extends BaseService {
  constructor() {
    super(
      testRepository,
      "test",
      {
        create: createTestSchema,
        update: updateTestSchema
      },
      {
        tenant: "mixed",
        include: {
          groupconfig: true,
          subject: true,
          testtype: true,
          periodstudy: true,
          year: true,
          school: true,
          test_lists: {
            include: {
              student: true
            }
          }
        }
      }
    );
  }
};
var test_service_default = new TestService();

// routes/test.routes.ts
var testRoutes = new CrudRoutes(test_service_default, "tests").router;

// repository/test_list.repository.ts
var TestListRepository = class extends BaseRepository {
  constructor() {
    super("testList");
  }
};
var testListRepository = new TestListRepository();

// validators/test_list.schema.ts
import { z as z39 } from "zod";
var createTestListSchema = z39.object({
  test_id: z39.number({ required_error: "A prova \xE9 obrigat\xF3ria" }).int().positive(),
  student_id: z39.number({ required_error: "O aluno \xE9 obrigat\xF3rio" }).int().positive(),
  score: z39.coerce.number({ required_error: "A nota \xE9 obrigat\xF3ria" }).min(0, "A nota deve ser maior ou igual a 0"),
  school_id: z39.number().int().positive().nullable().optional()
});
var updateTestListSchema = createTestListSchema.partial();

// services/test_list.service.ts
var TestListService = class extends BaseService {
  constructor() {
    super(
      testListRepository,
      "testList",
      {
        create: createTestListSchema,
        update: updateTestListSchema
      },
      {
        tenant: "mixed",
        include: {
          test: true,
          student: true,
          school: true
        }
      }
    );
  }
};
var test_list_service_default = new TestListService();

// routes/test_list.routes.ts
var testListRoutes = new CrudRoutes(test_list_service_default, "test-lists").router;

// server.ts
var app = express();
var port = 1999;
app.use(cors({
  origin: "*",
  methods: ["GET", "POST", "PUT", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));
app.use(express.json());
app.use(seedRoutes);
app.use(
  "/api",
  authMiddleware,
  userRoutes,
  authRoutes,
  roleRoutes,
  permitionRoutes,
  userRoleRoutes,
  rolePermitionRoutes,
  rolePermitionRoutes,
  yearRoutes,
  courseRoutes,
  subjectRoutes,
  classRoutes,
  roomRoutes,
  groupRoutes,
  groupconfigRoutes,
  periodRoutes,
  registerRoutes,
  teacherocupationRoutes,
  classcourseRoutes,
  classSubjectRoutes,
  schoolRoutes,
  studentRoutes,
  teacherRoutes,
  degreeRoutes,
  parentRoutes,
  studentparentRoutes,
  scheduleRoutes,
  departmentRoutes,
  positionRoutes,
  employeeRoutes,
  provinceRoutes,
  municipalityRoutes,
  studentPresenceRoutes,
  studentPresenceListRoutes,
  periodstudyRoutes,
  exportRoutes,
  testtypeRoutes,
  periodtestRoutes,
  testRoutes,
  testListRoutes
);
app.get("/", (req, res) => {
  res.json({
    message: "API rodando!",
    environment: process.env.NODE_ENV
  });
});
if (process.env.NODE_ENV !== "production") {
  app.listen(port, () => {
    console.log("Servidor a rodar na porta " + port);
  });
}
var server_default = app;
export {
  server_default as default
};
