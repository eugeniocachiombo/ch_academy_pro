import * as XLSX from "xlsx";
import PdfPrinter from "pdfmake";
import { existsSync } from "node:fs";
import path from "node:path";
import type { Content, TDocumentDefinitions } from "pdfmake/interfaces";

export interface ExportTable {
    headers: string[];
    rows: unknown[][];
}

export interface ExportDocument {
    fileName: string;
    title: string;
    school: string;
    fields: Array<[string, unknown]>;
    tables: ExportTable[];
    summary?: string;
}

const LOGO_PATH = path.resolve(process.cwd(), "assets", "insignia_de_anngola.jpg");

const FONTS = {
    Helvetica: {
        normal: "Helvetica",
        bold: "Helvetica-Bold",
        italics: "Helvetica-Oblique",
        bolditalics: "Helvetica-BoldOblique",
    },
};

const printer = new PdfPrinter(FONTS);

const toText = (value: unknown): string => String(value ?? "");

const buildPdfHeader = (document: ExportDocument): Content[] => {
    const logo: Content[] = existsSync(LOGO_PATH)
        ? [{ image: LOGO_PATH, width: 60, alignment: "center", margin: [0, 0, 0, 6] }]
        : [];

    return [
        ...logo,
        { text: "REPÚBLICA DE ANGOLA", bold: true, alignment: "center" },
        { text: "MINISTÉRIO DA EDUCAÇÃO", bold: true, alignment: "center" },
        { text: toText(document.school), alignment: "center", margin: [0, 0, 0, 12] },
        { text: document.title, fontSize: 14, bold: true, margin: [0, 0, 0, 10] },
    ];
};

const buildPdfFields = (fields: ExportDocument["fields"]): Content[] =>
    fields.map(([label, value]) => ({
        text: [{ text: `${label}: `, bold: true }, toText(value)],
        fontSize: 10,
        margin: [0, 0, 0, 2],
    }));

const buildPdfTable = (table: ExportTable): Content => ({
    margin: [0, 12, 0, 0],
    table: {
        headerRows: 1,
        widths: table.headers.map(() => "*"),
        body: [
            table.headers.map((header) => ({ text: header, bold: true, fillColor: "#f3f4f6" })),
            ...table.rows.map((row) => row.map(toText)),
        ],
    },
    fontSize: 9,
});

const buildPdfDefinition = (document: ExportDocument): TDocumentDefinitions => ({
    pageSize: "A4",
    pageMargins: [34, 34, 34, 34],
    defaultStyle: { font: "Helvetica", fontSize: 10 },
    content: [
        ...buildPdfHeader(document),
        ...buildPdfFields(document.fields),
        ...document.tables.map(buildPdfTable),
        ...(document.summary ? [{ text: document.summary, margin: [0, 12, 0, 0] }] : []),
    ],
});

export const renderPdf = (document: ExportDocument): Promise<Buffer> =>
    new Promise((resolve, reject) => {
        const pdf = printer.createPdfKitDocument(buildPdfDefinition(document));
        const chunks: Buffer[] = [];

        pdf.on("data", (chunk: Buffer) => chunks.push(chunk));
        pdf.on("end", () => resolve(Buffer.concat(chunks)));
        pdf.on("error", reject);
        pdf.end();
    });

const buildSheetRows = (document: ExportDocument): string[][] => {
    const rows: string[][] = [
        ["REPÚBLICA DE ANGOLA"],
        ["MINISTÉRIO DA EDUCAÇÃO"],
        [toText(document.school)],
        [],
        [document.title],
        ...document.fields.map(([label, value]) => [`${label}:`, toText(value)]),
    ];

    for (const table of document.tables) {
        rows.push([], table.headers, ...table.rows.map((row) => row.map(toText)));
    }

    if (document.summary) {
        rows.push([], [document.summary]);
    }

    return rows;
};

const buildColumnWidths = (rows: string[][]): XLSX.ColInfo[] => {
    const widths: number[] = [];

    for (const row of rows) {
        if (row.length < 2) continue;
        row.forEach((cell, index) => {
            widths[index] = Math.max(widths[index] ?? 10, cell.length + 2);
        });
    }

    return widths.map((wch) => ({ wch: Math.min(wch, 50) }));
};

export const renderExcel = async (document: ExportDocument): Promise<Buffer> => {
    const rows = buildSheetRows(document);
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    sheet["!cols"] = buildColumnWidths(rows);

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, "Exportação");

    return XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer;
};