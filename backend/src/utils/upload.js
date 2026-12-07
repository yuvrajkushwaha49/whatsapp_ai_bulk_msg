import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads', 'imports');

// Ensure upload directory exists
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Storage engine
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = `${Date.now()}-${uuidv4()}${ext}`;
    cb(null, safeName);
  }
});

// File filter for CSV and XLSX files with extension, MIME, and path traversal checks
const ALLOWED_EXTS = ['.csv', '.xlsx', '.xls', '.ods'];
const ALLOWED_MIMES = new Set([
  'text/csv',
  'application/csv',
  'text/plain',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.oasis.opendocument.spreadsheet',
  'application/octet-stream'
]);

const fileFilter = (req, file, cb) => {
  const baseName = path.basename(file.originalname || '');
  const ext = path.extname(baseName).toLowerCase();

  if (!ALLOWED_EXTS.includes(ext) || baseName.includes('\0') || /(\.exe|\.sh|\.bat|\.php|\.js|\.mjs|\.html|\.svg)$/i.test(baseName)) {
    const err = new Error(`Unsupported or potentially unsafe file type: ${ext || 'unknown'}.`);
    err.statusCode = 400;
    return cb(err, false);
  }

  if (file.mimetype && !ALLOWED_MIMES.has(file.mimetype.toLowerCase())) {
    const err = new Error(`Disallowed MIME type: ${file.mimetype}`);
    err.statusCode = 400;
    return cb(err, false);
  }

  cb(null, true);
};

export function validateUploadedBufferSafety(buffer, ext = '.csv') {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error('Empty or invalid file buffer');
  }
  // Reject Windows PE (MZ), ELF binaries, shebang scripts, or HTML/SVG XSS payloads
  const headHex = buffer.subarray(0, 4).toString('hex');
  if (headHex.startsWith('4d5a') || headHex === '7f454c46') {
    const err = new Error('Executable binary content rejected.');
    err.statusCode = 400;
    throw err;
  }
  const headText = buffer.subarray(0, 512).toString('utf8').toLowerCase();
  if (headText.includes('<script') || headText.includes('<!doctype html') || headText.startsWith('#!/')) {
    const err = new Error('Malicious script or HTML payload rejected.');
    err.statusCode = 400;
    throw err;
  }
  if (['.xlsx', '.ods'].includes(ext) && headHex !== '504b0304') {
    const err = new Error('Invalid ZIP/XLSX container signature.');
    err.statusCode = 400;
    throw err;
  }
  return true;
}

// Max file size: 100MB by default, configurable via env
const maxFileSize = parseInt(process.env.IMPORT_MAX_FILE_SIZE || '104857600', 10); // 100MB

export const importUpload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: maxFileSize
  }
});

export default importUpload;

