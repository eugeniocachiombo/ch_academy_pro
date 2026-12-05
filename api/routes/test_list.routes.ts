import testListService from "../services/test_list.service.js";
import { CrudRoutes } from "./base/crud.routes.js";

const testListRoutes = new CrudRoutes(testListService, 'test-lists').router;

export { testListRoutes };