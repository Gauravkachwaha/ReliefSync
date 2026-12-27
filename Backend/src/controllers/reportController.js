import reportService from "../services/reportService.js";
import fs from "fs";
import path from "path";
import { AppError } from "../utils/AppError.js";

const createTextReport = async (req, res) => {
  const { title, rawText } = req.body;

  const report = await reportService.createTextReport({ title, rawText }, req.user.ngoId, req.user.id);

  res.status(201).json({
    success: true,
    message: "Text report created successfully",
    data: report,
  });
};

const removeUploadedFile = (file) => {
  if (!file) return;

  fs.unlink(path.join(process.cwd(), "uploads/reports", file.filename), () => {});
};

// A real PDF starts with "%PDF-". The extension alone is easy to fake.
const hasPdfSignature = async (filePath) => {
  const handle = await fs.promises.open(filePath, "r");

  try {
    const header = Buffer.alloc(5);
    const { bytesRead } = await handle.read(header, 0, 5, 0);

    return bytesRead === 5 && header.toString("latin1") === "%PDF-";
  } finally {
    await handle.close();
  }
};

const createPdfReport = async (req, res) => {
  if (!req.file) {
    throw AppError.badRequest("Title and PDF file are required");
  }

  try {
    if (!(await hasPdfSignature(req.file.path))) {
      throw new AppError(415, "Uploaded file is not a valid PDF");
    }

    const report = await reportService.createPdfReport(
      { title: req.body.title, rawText: "" },
      req.user.ngoId,
      req.user.id,
      `/uploads/reports/${req.file.filename}`,
    );

    res.status(201).json({
      success: true,
      message: "PDF report uploaded and text extracted successfully",
      data: report,
    });
  } finally {
    // The text is extracted (or extraction failed) by now, so the upload is no longer needed.
    removeUploadedFile(req.file);
  }
};

const getAllReports = async (req, res) => {
  const { items, pagination } = await reportService.getReportPage(req.user.ngoId, req.validatedQuery);

  res.json({
    success: true,
    count: items.length,
    data: items,
    pagination,
  });
};

const getReportById = async (req, res) => {
  const report = await reportService.getReportById(req.params.id, req.user.ngoId);

  res.json({
    success: true,
    data: report,
  });
};

export { createTextReport, createPdfReport, getAllReports, getReportById, removeUploadedFile };
