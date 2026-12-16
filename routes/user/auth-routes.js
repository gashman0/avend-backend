import express from "express";
import { protectUser } from "../../middleware/ProtectUser.js";
import { forgotPasswordLimiter } from "../../middleware/auth-rate-limit.js";
import { signup } from "../../controllers/user-auth/signup-controller.js";
import { login } from "../../controllers/user-auth/login-controller.js";
import { refresh } from "../../controllers/user-auth/refresh-controller.js";
import { logout } from "../../controllers/user-auth/logout-controller.js";
import { getMe } from "../../controllers/user/me.js";
import { getDashboardSummary } from "../../controllers/user/dashboard-summary-controller.js";
import { getWallet } from "../../controllers/user/wallet-controller.js";
import { getInvestmentPlans } from "../../controllers/user/investment-plan-controller.js";
import {
  getUserInvestments,
  getUserInvestmentDetails,
  getUserInvestmentROIHistory,
} from "../../controllers/user/investment-controller.js";
import { getUserTransactions } from "../../controllers/user/transaction-controller.js";
import { getDepositWallets } from "../../controllers/user/deposit-wallet-controller.js";
import { submitDepositConfirmation } from "../../controllers/user/user-deposit-controller.js";
import {
  uploadDepositScreenshot,
  validateDepositScreenshot,
} from "../../middleware/upload-middleware.js";
import { createInvestment } from "../../controllers/user/create-investment-controller.js";
import { getReferralDashboard } from "../../controllers/user/referral-controller.js";
import { requestWithdrawal } from "../../controllers/user/withdrawal-controller.js";
import { forgotPassword } from "../../controllers/user-auth/forgot-password-controller.js";
import { resetPassword } from "../../controllers/user-auth/reset-password-controller.js";

const authRouter = express.Router();

authRouter.post("/signup", signup);
authRouter.post("/login", login);
authRouter.post("/refresh", refresh);
authRouter.post("/logout", logout);

authRouter.post("/forgot-password", forgotPasswordLimiter, forgotPassword);
authRouter.post("/reset-password/:token", resetPassword);

authRouter.get("/me", protectUser, getMe);
authRouter.get("/dashboard", protectUser, getDashboardSummary);
authRouter.get("/wallet", protectUser, getWallet);
authRouter.get("/investment-plans", protectUser, getInvestmentPlans);
authRouter.get("/investments", protectUser, getUserInvestments);
authRouter.get(
  "/investments/:investmentId",
  protectUser,
  getUserInvestmentDetails,
);
authRouter.get("/investments/:investmentId/roi-history", protectUser, getUserInvestmentROIHistory,);
authRouter.get("/transactions", protectUser, getUserTransactions);
authRouter.get("/deposit-wallets", protectUser, getDepositWallets);

authRouter.post(
  "/deposit/confirm",
  protectUser,
  uploadDepositScreenshot,
  validateDepositScreenshot,
  submitDepositConfirmation,
);

authRouter.post("/investments/create", protectUser, createInvestment);

authRouter.get("/referrals", protectUser, getReferralDashboard);
authRouter.post("/withdrawals", protectUser, requestWithdrawal);

export default authRouter;
