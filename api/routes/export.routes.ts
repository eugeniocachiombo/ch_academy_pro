import { Router } from "express";
import { ExportRouter, type ExportDefinition } from "./base/export.router.js";
import { studentPresenceExport } from "../exports/student-presence.export.js";

const exportDefinitions: ExportDefinition[] = [
    studentPresenceExport,
];

const exportRoutes = Router();

for (const definition of exportDefinitions) {
    exportRoutes.use(new ExportRouter(definition).router);
}

export { exportRoutes };