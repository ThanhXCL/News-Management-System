const router = require("express").Router();
const { requireAnyPermission: allow, bulkPermissions } = require("../../middlewares/admin/auth.middleware");
const categoryController = require("../../controllers/admin/category.controller");
const categoryValidate = require("../../validates/admin/category.validate");
const { upload } = require("../../helpers/cloudinary.helper");

router.get('/list', allow("category-view"), categoryController.list)

router.get('/create', allow("category-create"), categoryController.create)

router.post(
  '/create', allow("category-create"),
  upload.single('avatar'),
  categoryValidate.createPost,
  categoryValidate.parent,
  categoryController.createPost
)

router.get('/edit/:id', allow("category-edit"), categoryController.edit)

router.patch(
  '/edit/:id', allow("category-edit"),
  upload.single('avatar'),
  categoryValidate.createPost,
  categoryValidate.parent,
  categoryController.editPatch
)

router.patch('/delete/:id', allow("category-delete"), categoryController.deletePatch)

router.patch('/change-multi', bulkPermissions("category", { active: "edit", inactive: "edit", delete: "delete" }), categoryController.changeMultiPatch)

module.exports = router;