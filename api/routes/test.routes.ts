import testService from "../services/test.service.js";
import { CrudRoutes } from "./base/crud.routes.js";

const testRoutes = new CrudRoutes(testService, 'tests').router;

export { testRoutes };