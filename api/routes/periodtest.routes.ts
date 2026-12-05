import periodtestService from "../services/periodtest.service.js";
import { CrudRoutes } from "./base/crud.routes.js";

const periodtestRoutes = new CrudRoutes(periodtestService, 'periodtests').router;

export { periodtestRoutes };