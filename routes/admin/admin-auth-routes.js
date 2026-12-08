import express from "express";
import { protectAdmin } from "../../middleware/ProtectAdmin.js";
import { adminLogin } from "../../controllers/admin-auth/admin-login-controller.js";
import { adminRefresh } from "../../controllers/admin-auth/admin-reshresh-controller.js";
import { adminLogout } from "../../controllers/admin-auth/admin-logout-controller.js";
import { getAdmin } from "../../controllers/admin-auth/admin.js";
import { getAllDeposits, getDepositById, approveDeposit, rejectDeposit } from "../../controllers/admin/deposit-controller.js";
import { getAdminDashboard } from "../../controllers/admin/dashboard-controller.js";
import { getAdminUsers } from "../../controllers/admin/users-controller.js";



const adminAuthRouter = express.Router();

adminAuthRouter.post('/login', adminLogin);
adminAuthRouter.post('/refresh', adminRefresh);
adminAuthRouter.post('/logout', adminLogout);

adminAuthRouter.get('/me', protectAdmin, getAdmin);


adminAuthRouter.get('/deposits', protectAdmin, getAllDeposits);
adminAuthRouter.get('/deposits/:id', protectAdmin, getDepositById);
adminAuthRouter.patch('/deposits/:id/approve', protectAdmin, approveDeposit);
adminAuthRouter.patch('/deposits/:id/reject', protectAdmin, rejectDeposit);

adminAuthRouter.get('/dashboard', protectAdmin, getAdminDashboard);
adminAuthRouter.get('/users', protectAdmin, getAdminUsers);



export default adminAuthRouter;