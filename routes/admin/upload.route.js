const router = require("express").Router();
const uploadController = require("../../controllers/admin/upload.controller");
const { upload } = require("../../helpers/cloudinary.helper");

router.post(
  '/image',
  upload.single('file'),
  uploadController.imagePost
)

module.exports = router;