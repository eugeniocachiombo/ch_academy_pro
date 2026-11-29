import { Router, Request, Response } from "express";
import { errorReport } from "../../utils/error-handler.js";
import cryptoService from "../../services/crypto.service.js";
import type { CrudContext } from "../../services/base.service.js";
import { htmlToExcel, htmlToPdf } from "../../utils/export.utils.js";

type ExportFormat = "excel" | "pdf";

export const EXPORT_BASE_PATH = "/exports";

export interface ExportFile {
    fileName: string;
    html: string;
}

export interface ExportDefinition {
    name: string;
    loadOne: (ctx: CrudContext, id: string, query: Request["query"]) => Promise<ExportFile>;
    loadMany: (ctx: CrudContext, query: Request["query"]) => Promise<ExportFile>;
}

const FORMATS = {
    excel: {
        extension: "xlsx",
        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        render: htmlToExcel,
    },
    pdf: {
        extension: "pdf",
        mimeType: "application/pdf",
        render: htmlToPdf,
    },
};

export class ExportRouter {
    public router: Router = Router();
    private basePath: string;

    constructor(private definition: ExportDefinition) {
        this.basePath = `${EXPORT_BASE_PATH}/${definition.name}`;
        this.initRoutes();
    }

    private getContext(req: Request): CrudContext {
        const anyReq = req as any;
        const userId =
            anyReq.userId ??
            anyReq.user?.id ??
            anyReq.user?.userId ??
            anyReq.auth?.userId ??
            anyReq.auth?.id;

        return {
            schoolId: anyReq.schoolId ?? req.headers["x-school-id"],
            userId,
            isSuperAdmin: Boolean(anyReq.isSuperAdmin ?? anyReq.user?.isSuperAdmin),
        } as CrudContext;
    }

    private loadFile(req: Request, withId: boolean): Promise<ExportFile> {
        const ctx = this.getContext(req);

        if (!withId) {
            return this.definition.loadMany(ctx, req.query);
        }

        const id = String(cryptoService.decryptId(String(req.params.id)));
        return this.definition.loadOne(ctx, id, req.query);
    }

    private createHandler(format: ExportFormat, withId: boolean) {
        const { extension, mimeType, render } = FORMATS[format];

        return async (req: Request, res: Response) => {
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

    private initRoutes() {
        this.router.get(`${this.basePath}/excel`, this.createHandler("excel", false));
        this.router.get(`${this.basePath}/pdf`, this.createHandler("pdf", false));
        this.router.get(`${this.basePath}/:id/excel`, this.createHandler("excel", true));
        this.router.get(`${this.basePath}/:id/pdf`, this.createHandler("pdf", true));
    }
}