const fs = require('fs');
const path = require('path');
const multer = require('@koa/multer');
const config = require('../config');
const { ValidationError } = require('../utils/errors');

const uploadDir = path.resolve(process.cwd(), config.uploadDir, 'avatars');

fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, callback) => {
    callback(null, uploadDir);
  },
  filename: (req, file, callback) => {
    const extension = path.extname(file.originalname || '').toLowerCase() || '.png';
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    callback(null, `${unique}${extension}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, callback) => {
    if (!/^image\/(png|jpe?g|gif|webp)$/.test(file.mimetype)) {
      callback(new ValidationError('Validation failed', [
        { field: 'avatar', message: 'ожидается изображение png, jpg, gif или webp' },
      ]));
      return;
    }
    callback(null, true);
  },
});

module.exports = upload;
module.exports.uploadDir = uploadDir;
