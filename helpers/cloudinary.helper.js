const cloudinary = require("cloudinary").v2;
const { pipeline } = require("node:stream");
const multer = require("multer");
const { randomUUID } = require("node:crypto");
const { mkdirSync } = require("node:fs");
const path = require("node:path");

const extensions = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/x-icon": ".ico",
  "image/vnd.microsoft.icon": ".ico",
};
const { CLOUDINARY_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
const cloudEnabled = CLOUDINARY_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET;

if (cloudEnabled) {
  cloudinary.config({ cloud_name: CLOUDINARY_NAME, api_key: CLOUDINARY_API_KEY, api_secret: CLOUDINARY_API_SECRET });
}

const directory = path.join(__dirname, "../public/uploads");
const local = multer.diskStorage({
  destination(req, file, done) {
    try {
      mkdirSync(directory, { recursive: true });
      done(null, directory);
    } catch (error) {
      done(error);
    }
  },
  filename(req, file, done) {
    done(null, randomUUID() + extensions[file.mimetype]);
  },
});

const localStorage = {
  _handleFile(req, file, done) {
    local._handleFile(req, file, (error, details) => {
      if (error) return done(error);
      done(null, { ...details, localPath: details.path, path: "/uploads/" + details.filename });
    });
  },
  _removeFile(req, file, done) {
    local._removeFile(req, { ...file, path: file.localPath }, done);
  },
};

const cloudStorage = {
  _handleFile(req, file, done) {
    let finished = false;
    function finish(error, stored) {
      if (finished) return;
      finished = true;
      if (error) return done(error);
      done(null, { path: stored.secure_url, filename: stored.public_id, size: stored.bytes });
    }
    const stream = cloudinary.uploader.upload_stream({ resource_type: "image", timeout: 15000 }, finish);
    pipeline(file.stream, stream, error => {
      if (error) finish(error);
    });
  },
  _removeFile(req, file, done) {
    cloudinary.uploader.destroy(file.filename, { resource_type: "image" }).then(() => done(), done);
  },
};

module.exports.upload = multer({
  storage: cloudEnabled ? cloudStorage : localStorage,
  limits: { fileSize: 5 * 1024 * 1024, files: 11, fieldSize: 512 * 1024 },
  fileFilter(req, file, done) {
    if (Object.hasOwn(extensions, file.mimetype)) return done(null, true);
    const error = new Error("Chỉ hỗ trợ tệp ảnh JPG, PNG, WebP, GIF hoặc ICO.");
    error.status = 400;
    done(error);
  },
});
