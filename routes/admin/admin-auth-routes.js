import express from "express";
import { protectAdmin } from "../../middleware/ProtectAdmin.js";
import { adminLogin } from "../../controllers/admin-auth/admin-login-controller.js";
import { adminRefresh } from "../../controllers/admin-auth/admin-refresh-controller.js";
import { adminLogout } from "../../controllers/admin-auth/admin-logout-controller.js";
import { getAdmin } from "../../controllers/admin-auth/admin.js";
import { getAllDeposits, getDepositById, approveDeposit, rejectDeposit } from "../../controllers/admin/deposit-controller.js";
import { getAdminDashboard } from "../../controllers/admin/dashboard-controller.js";
import { getAdminUsers } from "../../controllers/admin/users-controller.js";
import { getAllWithdrawals, getWithdrawalById, processWithdrawal, completeWithdrawal, rejectWithdrawal, failWithdrawal } from "../../controllers/admin/withdrawal-controller.js";
import { getAllTransactions } from "../../controllers/admin/transactions-controller.js";
import { getAdminInvestments } from "../../controllers/admin/investments-controller.js";
import { getAllInvestmentPlans, createInvestmentPlan, updateInvestmentPlan, updateInvestmentPlanStatus, deleteInvestmentPlan } from "../../controllers/admin/investment-plan-controller.js";
import { getAllReferrals, getReferralById } from "../../controllers/admin/referrals-controller.js";
import { adminForgotPassword } from "../../controllers/admin-auth/admin-forgot-password-controller.js";
import { forgotPasswordLimiter } from "../../middleware/auth-rate-limit.js";
import { adminResetPassword } from "../../controllers/admin-auth/admin-reset-password-controller.js";
import { getAllDepositWallets, createDepositWallet, updateDepositWallet, updateDepositWalletStatus, deleteDepositWallet } from "../../controllers/admin/deposit-wallet-controller.js";


const adminAuthRouter = express.Router();

adminAuthRouter.post('/login', adminLogin);
adminAuthRouter.post('/refresh', adminRefresh);
adminAuthRouter.post('/logout', adminLogout);

adminAuthRouter.post('/forgot-password', forgotPasswordLimiter, adminForgotPassword);
adminAuthRouter.post('/reset-password/:token', adminResetPassword);

adminAuthRouter.get('/me', protectAdmin, getAdmin);


adminAuthRouter.get('/deposits', protectAdmin, getAllDeposits);
adminAuthRouter.get('/deposits/:id', protectAdmin, getDepositById);
adminAuthRouter.patch('/deposits/:id/approve', protectAdmin, approveDeposit);
adminAuthRouter.patch('/deposits/:id/reject', protectAdmin, rejectDeposit);

adminAuthRouter.get('/dashboard', protectAdmin, getAdminDashboard);
adminAuthRouter.get('/users', protectAdmin, getAdminUsers);

// Withdrawal management
adminAuthRouter.get("/withdrawals", protectAdmin, getAllWithdrawals);
adminAuthRouter.get("/withdrawals/:id", protectAdmin, getWithdrawalById);
adminAuthRouter.patch("/withdrawals/:id/process", protectAdmin, processWithdrawal);
adminAuthRouter.patch("/withdrawals/:id/complete", protectAdmin, completeWithdrawal);
adminAuthRouter.patch("/withdrawals/:id/reject", protectAdmin, rejectWithdrawal);
adminAuthRouter.patch("/withdrawals/:id/fail", protectAdmin, failWithdrawal);
adminAuthRouter.get("/transactions", protectAdmin, getAllTransactions);
adminAuthRouter.get("/investments", protectAdmin, getAdminInvestments);

// Investment plan management
adminAuthRouter.get("/investment-plans", protectAdmin, getAllInvestmentPlans);
adminAuthRouter.post("/investment-plans", protectAdmin, createInvestmentPlan);
adminAuthRouter.patch("/investment-plans/:id", protectAdmin, updateInvestmentPlan);
adminAuthRouter.patch("/investment-plans/:id/status", protectAdmin, updateInvestmentPlanStatus);
adminAuthRouter.delete("/investment-plans/:id", protectAdmin, deleteInvestmentPlan);

// Referral management
adminAuthRouter.get("/referrals", protectAdmin, getAllReferrals);
adminAuthRouter.get("/referrals/:id", protectAdmin, getReferralById);

// Deposit wallet management
adminAuthRouter.get("/deposit-wallets", protectAdmin, getAllDepositWallets);
adminAuthRouter.post("/deposit-wallets", protectAdmin, createDepositWallet);
adminAuthRouter.patch("/deposit-wallets/:id", protectAdmin, updateDepositWallet);
adminAuthRouter.patch("/deposit-wallets/:id/status", protectAdmin, updateDepositWalletStatus);
adminAuthRouter.delete("/deposit-wallets/:id", protectAdmin, deleteDepositWallet); 



export default adminAuthRouter;