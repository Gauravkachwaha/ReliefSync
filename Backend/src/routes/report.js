import express from "express";
import multer from "multer";
import { AppError } from "../utils/AppError.js";
import path from "path";
import {
  createTextReport,
  createPdfReport,
  getAllReports,
  getReportById,
  removeUploadedFile,
} from "../controllers/reportController.js";
import protect from "../middlewares/authMiddleware.js";
import { requireNgoMembership, requireRole } from "../middlewares/authorizationMiddleware.js";

import validate from "../middlewares/validate.js";
import { pdfReportBody, reportIdParams, reportListQuery, textReportBody } from "../validators/report.js";

const router = express.Router();

// Multer setup for PDF upload
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "uploads/reports/");
  },
  filename: (req, file, cb) => {
    const uniqueName = `${Date.now()}-${file.originalname}`;
    cb(null, uniqueName);
  },
});

const upload = multer({
  storage: storage,
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext === ".pdf") {
      cb(null, true);
    } else {
      cb(new AppError(415, "Only PDF files are allowed"), false);
    }
  },
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
});

// All routes are protected
router.use(protect);
router.use(requireNgoMembership);
router.use(requireRole("admin", "coordinator"));

router.post("/text", validate({ body: textReportBody }), createTextReport);
// The file is already on disk when validation runs, so remove it on failure.
const discardUploadOnError = (middleware) => (req, res, next) =>
  middleware(req, res, (error) => {
    if (error) removeUploadedFile(req.file);
    next(error);
  });

router.post("/pdf", upload.single("pdf"), discardUploadOnError(validate({ body: pdfReportBody })), createPdfReport);
router.get("/", validate({ query: reportListQuery }), getAllReports);
router.get("/:id", validate({ params: reportIdParams }), getReportById);

export default router;
