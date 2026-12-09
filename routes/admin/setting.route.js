const router = require("express").Router();
const validation = require("../../validates/admin/management.validate");
const { requireAnyPermission: allow } = require("../../middlewares/admin/auth.middleware");
const settingController = require("../../controllers/admin/setting.controller");
const { urlencoded } = require("express");
const { upload } = require("../../helpers/cloudinary.helper");

router.get('/list', allow("website-manage","account-manage","role-manage"), settingController.list)

router.get('/website-info', allow("website-manage"), settingController.websiteInfo)

router.patch(
  '/website-info', allow("website-manage"),
  upload.fields([
    { name: 'logo', maxCount: 1 },
    { name: 'favicon', maxCount: 1 }
  ]),
  validation.website,
  settingController.websiteInfoPatch
)

router.get('/account-admin', allow("account-manage"), (req, res) => res.redirect(303, req.baseUrl + "/account-admin/list"));

router.get('/account-admin/list', allow("account-manage"), settingController.accountAdminList)

router.get('/account-admin/create', allow("account-manage"), allow("role-manage"), settingController.accountAdminCreate)

router.post(
  '/account-admin/create', allow("account-manage"), allow("role-manage"),
  upload.single('avatar'),
  validation.accountCreate, validation.roleReference, settingController.accountAdminCreatePost
)

router.get('/account-admin/edit/:id', allow("account-manage"), allow("role-manage"), settingController.accountAdminEdit)

router.patch(
  '/account-admin/edit/:id', allow("account-manage"), allow("role-manage"),
  upload.single('avatar'),
  validation.accountEdit, validation.roleReference, settingController.accountAdminEditPatch
)

router.get('/account-admin/:id/permissions', allow("account-manage"), allow("role-manage"), settingController.accountPermissions);
router.post('/account-admin/:id/permissions', allow("account-manage"), allow("role-manage"),
  urlencoded({ extended: false, limit: "8kb" }), validation.accountPermissions, settingController.accountPermissionsPost);

router.get('/role/list', allow("role-manage"), settingController.roleList)

router.get('/role/create', allow("role-manage"), settingController.roleCreate)

router.post('/role/create', allow("role-manage"), validation.role, settingController.roleCreatePost)

router.get('/role/edit/:id', allow("role-manage"), settingController.roleEdit)

router.patch('/role/edit/:id', allow("role-manage"), validation.role, settingController.roleEditPatch)

module.exports = router;