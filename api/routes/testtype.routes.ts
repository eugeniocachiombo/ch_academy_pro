import testtypeService from "../services/testtype.service.js";
import { CrudRoutes } from "./base/crud.routes.js";

const testtypeRoutes = new CrudRoutes(testtypeService, 'testtypes').router;

export { testtypeRoutes };