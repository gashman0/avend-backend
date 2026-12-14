import mongoose from "mongoose";
import userModel from "../../models/user-model.js";
import Referral from "../../models/referral-model.js";
import bcrypt from "bcryptjs";
import { sendEmail } from "../../services/mail/mail-service.js";
import { welcomeEmailTemplate } from "../../services/mail/templates/welcome-email.js";

export const signup = async (req, res) => {
  let session;

  try {
    const { name, email, phone, country, username, password, referralCode } =
      req.body;

    // 1. Validate required fields
    if (
      !name?.trim() ||
      !email?.trim() ||
      !phone ||
      !country?.trim() ||
      !username?.trim() ||
      !password
    ) {
      return res.status(400).json({
        message: "Please provide all required fields",
      });
    }

    // 2. Normalize input
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPhone = String(phone).trim();
    const normalizedUsername = username.trim();

    // 3. Check existing email
    const userEmailExists = await userModel.findOne({
      email: normalizedEmail,
    });

    if (userEmailExists) {
      return res.status(400).json({
        message: "A user with this email already exists",
      });
    }

    // 4. Check existing phone
    const userPhoneExists = await userModel.findOne({
      phone: normalizedPhone,
    });

    if (userPhoneExists) {
      return res.status(400).json({
        message: "A user with this phone number already exists",
      });
    }

    // 5. Check existing username
    const userUsernameExists = await userModel.findOne({
      username: normalizedUsername,
    });

    if (userUsernameExists) {
      return res.status(409).json({
        message: "This username is already taken",
      });
    }

    // 6. Validate referral code if provided
    let referrer = null;

    if (referralCode !== undefined && referralCode !== null) {
      if (typeof referralCode !== "string") {
        return res.status(400).json({
          message: "Invalid referral code",
        });
      }

      const normalizedReferralCode = referralCode.trim().toUpperCase();

      if (normalizedReferralCode) {
        referrer = await userModel.findOne({
          referralCode: normalizedReferralCode,
          status: "Active",
        });

        if (!referrer) {
          return res.status(400).json({
            message: "Invalid referral code",
          });
        }
      }
    }

    // 7. Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // 8. Start MongoDB transaction
    session = await mongoose.startSession();

    let createdUser;

    await session.withTransaction(async () => {
      // Create new user
      const user = new userModel({
        name: name.trim(),
        email: normalizedEmail,
        phone: normalizedPhone,
        country: country.trim(),
        username: normalizedUsername,
        password: hashedPassword,
        referredBy: referrer ? referrer._id : null,
      });

      await user.save({ session });

      // Create pending referral record if a referrer exists
      if (referrer) {
        await Referral.create(
          [
            {
              referrer: referrer._id,
              referredUser: user._id,
              referralCode: referrer.referralCode,
              status: "pending",
            },
          ],
          { session },
        );
      }

      createdUser = user;
    });

    // 9. Send welcome email after successful account creation
    const welcomeEmail = welcomeEmailTemplate(createdUser.name);

    await sendEmail({
      to: createdUser.email,
      subject: welcomeEmail.subject,
      html: welcomeEmail.html,
      text: welcomeEmail.text,
    });

    // 9. Return successful response
    return res.status(201).json({
      message: "User signed up successfully!",
      user: {
        id: createdUser._id,
        name: createdUser.name,
        email: createdUser.email,
        phone: createdUser.phone,
        username: createdUser.username,
        country: createdUser.country,
        referralCode: createdUser.referralCode,
        referredBy: createdUser.referredBy,
        createdAt: createdUser.createdAt,
      },
      referral: referrer
        ? {
            applied: true,
            status: "pending",
            message: "Referral code applied successfully.",
          }
        : {
            applied: false,
          },
    });
  } catch (error) {
    console.error("Signup error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        message:
          "An account with these details or referral code already exists.",
      });
    }

    return res.status(500).json({
      message: "Internal server error",
    });
  } finally {
    if (session) {
      await session.endSession();
    }
  }
};
