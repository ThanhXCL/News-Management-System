const router = require("express").Router();
const validation = require("../../validates/admin/management.validate");
const profileController = require("../../controllers/admin/profile.controller");
const { upload } = require("../../helpers/cloudinary.helper");

router.get('/edit', profileController.edit)

router.patch(
  '/edit',
  upload.single('avatar'),
  validation.profile, profileController.editPatch
)

router.get('/change-password', profileController.changePassword)

router.patch('/change-password', validation.password, profileController.changePasswordPatch)

module.exports = router;