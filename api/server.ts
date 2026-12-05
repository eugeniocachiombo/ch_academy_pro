import 'dotenv/config';
import express from "express";
import cors from "cors";
import { userRoutes } from "./routes/user.routes.js";
import { authRoutes } from "./routes/auth.route.js";
import { roleRoutes } from "./routes/role.routes.js";
import { permitionRoutes } from "./routes/permition.routes.js";
import { userRoleRoutes } from "./routes/user-role.routes.js";
import { rolePermitionRoutes } from "./routes/role-permition.routes.js";
import { authMiddleware } from "./middlewares/auth.middleware.js";
import { yearRoutes } from "./routes/year.routes.js";
import { courseRoutes } from "./routes/course.routes.js";
import { subjectRoutes } from "./routes/subject.routes.js";
import { classRoutes } from "./routes/class.routes.js";
import { roomRoutes } from "./routes/room.routes.js";
import { groupRoutes } from './routes/group.routes.js';
import { groupconfigRoutes } from './routes/groupconfig.routes.js';
import { periodRoutes } from './routes/preiod.routes.js';
import { registerRoutes } from './routes/register.routes.js';
import { teacherocupationRoutes } from './routes/teacherocupation.routes.js';
import { classcourseRoutes } from './routes/classcourse.routes.js';
import { classSubjectRoutes } from './routes/class-subject.routes.js';
import { schoolRoutes } from './routes/school.routes.js';
import { studentRoutes } from "./routes/student.routes.js";
import { teacherRoutes } from "./routes/teacher.routes.js";
import { degreeRoutes } from './routes/degree.routes.js';
import { parentRoutes } from './routes/parent.routes.js';
import { studentparentRoutes } from './routes/studentparent.routes.js';
import { scheduleRoutes } from './routes/schedule.routes.js';
import { seedRoutes } from './routes/seed.route.js';
import { departmentRoutes } from "./routes/department.routes.js";
import { positionRoutes } from "./routes/position.routes.js";
import { employeeRoutes } from "./routes/employee.routes.js";
import { provinceRoutes } from "./routes/province.routes.js";
import { municipalityRoutes } from "./routes/municipality.routes.js";
import { studentPresenceRoutes } from "./routes/student-presence.routes.js";
import { studentPresenceListRoutes } from "./routes/student-presence-list.routes.js";
import { exportRoutes } from './routes/export.routes.js';
import { periodstudyRoutes } from "./routes/periodstudy.routes.js";
import { testtypeRoutes } from "./routes/testtype.routes.js";
import { periodtestRoutes } from "./routes/periodtest.routes.js";
import { testRoutes } from "./routes/test.routes.js";
import { testListRoutes } from './routes/test_list.routes.js';

const app = express();
const port = 1999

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
  testListRoutes,
);

app.get("/", (req, res) => {
  res.json({
    message: "API rodando!",
    environment: process.env.NODE_ENV,
  });
});


if (process.env.NODE_ENV !== "production") {
  app.listen(port, () => {
    console.log("Servidor a rodar na porta " + port);
  });
}

export default app;