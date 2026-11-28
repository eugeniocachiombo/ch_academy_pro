import periodstudyService from "../services/periodstudy.service.js";
import { CrudRoutes } from "./base/crud.routes.js";

const periodstudyRoutes = new CrudRoutes(periodstudyService, "periodstudies").router;

export { periodstudyRoutes };