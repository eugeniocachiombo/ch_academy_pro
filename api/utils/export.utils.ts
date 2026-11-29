import Handlebars from "handlebars";
import PdfPrinter from "pdfmake";
import * as cheerio from "cheerio";
import * as XLSX from "xlsx";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Content, TDocumentDefinitions } from "pdfmake/interfaces";

type Html = cheerio.CheerioAPI;
type Node = cheerio.Cheerio<any>;
type Margin = [number, number, number, number];

const TEMPLATES_DIR = path.resolve(process.cwd(), "templates");
const LOGO_PATH = path.resolve(process.cwd(), "assets", "emblema_angola.png");

const PAGE_MARGIN = 34;
const CONTENT_WIDTH = 595 - PAGE_MARGIN * 2;

const PDF_STYLE = {
    fontSize: 10,
    tableFontSize: 9,
    logoWidth: 30,
    headerLineWidth: 1.5,
    tableHeaderColor: "#f3f4f6",
    headingSizes: { h1: 18, h2: 14, h3: 12 } as Record<string, number>,
};

const FONTS = {
    Helvetica: {
        normal: "Helvetica",
        bold: "Helvetica-Bold",
        italics: "Helvetica-Oblique",
        bolditalics: "Helvetica-BoldOblique",
    },
};

const EXCEL_SELECTOR = ".topo p, h1, h2, h3, .campos > *, .resumo, table";

const printer = new PdfPrinter(FONTS);

const readTemplate = (file: string): string =>
    readFileSync(path.join(TEMPLATES_DIR, file), "utf-8");

const readLogo = (): string | null =>
    existsSync(LOGO_PATH)
        ? `data:image/jpeg;base64,${readFileSync(LOGO_PATH).toString("base64")}`
        : null;

const cleanText = (text: string): string => text.replace(/\s+/g, " ").trim();

export const renderTemplate = (templateFile: string, data: Record<string, unknown>, ctx?: Partial<CrudContext>): string => {

    const conteudo = Handlebars.compile(readTemplate(templateFile))(data);

    return Handlebars.compile(readTemplate("base.html"))({
        ...data,
        logo: readLogo(),
        conteudo,
        HEADER_CONTENT: {
            republica: String(data?.escola?.republic ?? "REPÚBLICA DE ANGOLA").toUpperCase(),
            ministerio: String(data?.escola?.minister ?? "MINISTÉRIO DA EDUCAÇÃO").toUpperCase(),
            escola: String(data?.escola?.fullname ?? "").toUpperCase(),
        },
    });
};

const inlineRuns = ($: Html, node: Node, bold = false): any[] =>
    node
        .contents()
        .toArray()
        .flatMap((child: any) => {
            if (child.type === "text") {
                const text = String(child.data).replace(/\s+/g, " ");
                return text.trim() ? [{ text, bold }] : [];
            }

            if (child.type !== "tag" || child.name === "img") return [];

            const isBold = bold || child.name === "strong" || child.name === "b";
            return inlineRuns($, $(child), isBold);
        });

const headerToPdf = ($: Html, node: Node): Content[] => {
    const children = node.children().toArray();

    const items = children.flatMap((element, index): Content[] => {
        const child = $(element);

        if (child.is("img")) {
            const source = child.attr("src");
            return source
                ? [{ image: source, width: PDF_STYLE.logoWidth, alignment: "center", margin: [0, 0, 0, 8] }]
                : [];
        }

        const isLast = index === children.length - 1;

        return [
            {
                text: inlineRuns($, child),
                alignment: "center",
                margin: [0, 0, 0, isLast ? 0 : 4],
            },
        ];
    });

    const line: Content = {
        canvas: [
            { type: "line", x1: 0, y1: 0, x2: CONTENT_WIDTH, y2: 0, lineWidth: PDF_STYLE.headerLineWidth },
        ],
        margin: [0, 8, 0, 12],
    };

    return [...items, line];
};

const tableToPdf = ($: Html, node: Node): Content => {
    const trs = node.find("tr").toArray();
    if (!trs.length) return { text: "" };

    const rows = trs.map((tr) => {
        const row = $(tr);
        const isHeader = row.children("td").length === 0;

        return row
            .children("th, td")
            .toArray()
            .map((cell) => {
                const padding = Number($(cell).attr("data-padding")) || 0;
                const margin: Margin = [0, padding, 0, padding];

                return {
                    text: cleanText($(cell).text()),
                    bold: isHeader,
                    fillColor: isHeader ? PDF_STYLE.tableHeaderColor : undefined,
                    margin,
                };
            });
    });

    const widths = $(trs[0])
        .children("th, td")
        .toArray()
        .map((cell) => Number($(cell).attr("data-width")) || "*");

    const hasHeader = $(trs[0]).children("td").length === 0;

    return {
        margin: [0, 10, 0, 0],
        fontSize: PDF_STYLE.tableFontSize,
        table: {
            headerRows: hasHeader ? 1 : 0,
            dontBreakRows: true,
            widths,
            body: rows,
        },
    };
};

const blockToPdf = ($: Html, node: Node): Content[] => {
    if (node.is(".topo")) return headerToPdf($, node);

    if (node.is("h1, h2, h3")) {
        const tag = node.get(0)?.tagName ?? "h2";
        return [
            {
                text: inlineRuns($, node),
                fontSize: PDF_STYLE.headingSizes[tag],
                bold: true,
                margin: [0, 6, 0, 8],
            },
        ];
    }

    if (node.is(".campos")) {
        return node
            .children()
            .toArray()
            .map((element) => ({ text: inlineRuns($, $(element)), margin: [0, 0, 0, 2] }));
    }

    if (node.is("table")) return [tableToPdf($, node)];

    if (!cleanText(node.text())) return [];

    return [
        {
            text: inlineRuns($, node),
            alignment: node.is(".center") ? "center" : node.is(".right") ? "right" : "left",
            margin: [0, 8, 0, 0],
        },
    ];
};

export const htmlToPdf = (html: string): Promise<Buffer> => {
    const $ = cheerio.load(html);

    const content = $("body")
        .children()
        .toArray()
        .flatMap((element) => blockToPdf($, $(element)));

    const definition: TDocumentDefinitions = {
        pageSize: "A4",
        pageMargins: [PAGE_MARGIN, PAGE_MARGIN, PAGE_MARGIN, PAGE_MARGIN],
        defaultStyle: { font: "Helvetica", fontSize: PDF_STYLE.fontSize },
        content,
    };

    return new Promise((resolve, reject) => {
        const pdf = printer.createPdfKitDocument(definition);
        const chunks: Buffer[] = [];

        pdf.on("data", (chunk: Buffer) => chunks.push(chunk));
        pdf.on("end", () => resolve(Buffer.concat(chunks)));
        pdf.on("error", reject);
        pdf.end();
    });
};

const collectRows = (html: string): string[][] => {
    const $ = cheerio.load(html);
    const rows: string[][] = [];

    $(EXCEL_SELECTOR).each((_, element) => {
        const node = $(element);

        if (node.is("table")) {
            node.find("tr").each((__, tr) => {
                rows.push(
                    $(tr)
                        .children("th, td")
                        .map((___, cell) => cleanText($(cell).text()))
                        .get()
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

export const htmlToExcel = async (html: string): Promise<Buffer> => {
    const rows = collectRows(html);
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    sheet["!cols"] = buildColumnWidths(rows);

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, "Exportação");

    return XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer;
};