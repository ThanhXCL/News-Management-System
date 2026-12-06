const router = require("express").Router();
const { requireAnyPermission: allow, bulkPermissions } = require("../../middlewares/admin/auth.middleware");
const tourController = require("../../controllers/admin/tour.controller");
const tourValidate = require("../../validates/admin/tour.validate");
const { upload } = require("../../helpers/cloudinary.helper");

router.get('/list', allow("tour-view"), tourController.list)

router.get('/create', allow("tour-create"), tourController.create)

router.post(
  '/create', allow("tour-create"),
  upload.fields([
    { name: 'avatar', maxCount: 1 },
    { name: 'images', maxCount: 10 },
  ]),
  tourValidate.createPost,
  tourValidate.references,
  tourController.createPost
)

router.get('/trash', allow("tour-trash"), tourController.trash)

router.get('/edit/:id', allow("tour-edit"), tourController.edit)

router.patch(
  '/edit/:id', allow("tour-edit"),
  upload.fields([
    { name: 'avatar', maxCount: 1 },
    { name: 'images', maxCount: 10 },
  ]),
  tourValidate.createPost,
  tourValidate.references,
  tourController.editPatch
)

router.patch('/delete/:id', allow("tour-delete"), tourController.deletePatch)

router.patch('/undo/:id', allow("tour-trash"), tourController.undoPatch)

router.delete('/destroy/:id', allow("tour-trash"), allow("tour-delete"), tourController.destroyDelete)

router.patch('/change-multi', bulkPermissions("tour", { active: "edit", inactive: "edit", delete: "delete", undo: "trash", destroy: ["trash", "delete"] }), tourController.changeMultiPatch)

module.exports = router;