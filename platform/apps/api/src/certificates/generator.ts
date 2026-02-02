import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export async function generateCertificatePdf(params: {
  outputDir: string;
  fileName: string;
  courseTitle: string;
  recipientLabel: string;
  issuedAt: Date;
}) {
  await mkdir(params.outputDir, { recursive: true });

  const pdf = await PDFDocument.create();
  const page = pdf.addPage([842, 595]); // A4 landscape-ish

  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const title = "Certificate of Completion";
  const subtitle = "This certifies that";
  const recipient = params.recipientLabel;
  const course = `has completed ${params.courseTitle}`;
  const date = params.issuedAt.toISOString().slice(0, 10);

  const centerX = page.getWidth() / 2;
  const topY = page.getHeight() - 110;

  page.drawText(title, {
    x: centerX - fontBold.widthOfTextAtSize(title, 40) / 2,
    y: topY,
    size: 40,
    font: fontBold,
    color: rgb(0.12, 0.12, 0.12)
  });

  page.drawText(subtitle, {
    x: centerX - font.widthOfTextAtSize(subtitle, 20) / 2,
    y: topY - 60,
    size: 20,
    font,
    color: rgb(0.25, 0.25, 0.25)
  });

  page.drawText(recipient, {
    x: centerX - fontBold.widthOfTextAtSize(recipient, 28) / 2,
    y: topY - 110,
    size: 28,
    font: fontBold,
    color: rgb(0.15, 0.15, 0.15)
  });

  page.drawText(course, {
    x: centerX - font.widthOfTextAtSize(course, 18) / 2,
    y: topY - 160,
    size: 18,
    font,
    color: rgb(0.25, 0.25, 0.25)
  });

  page.drawText(`Issued: ${date}`, {
    x: 60,
    y: 60,
    size: 12,
    font,
    color: rgb(0.35, 0.35, 0.35)
  });

  page.drawText(`Certificate ID: ${params.fileName.replace(/\\.pdf$/i, "")}`, {
    x: 60,
    y: 42,
    size: 12,
    font,
    color: rgb(0.35, 0.35, 0.35)
  });

  const bytes = await pdf.save();
  const outPath = path.join(params.outputDir, params.fileName);
  await writeFile(outPath, bytes);
  return { path: outPath };
}

