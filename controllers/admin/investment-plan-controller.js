import mongoose from "mongoose";
import InvestmentPlan from "../../models/investment-plan-model.js";
import Investment from "../../models/investment-model.js";


// Escape special regex characters in search input.
const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Validate and normalize plan data.
const validatePlanData = (data, isUpdate = false) => {
  const errors = [];

  const requiredFields = [
    "name",
    "description",
    "minInvestment",
    "maxInvestment",
    "dailyRoi",
    "durationDays",
  ];

  if (!isUpdate) {
    for (const field of requiredFields) {
      if (
        data[field] === undefined ||
        data[field] === null ||
        data[field] === ""
      ) {
        errors.push(`${field} is required.`);
      }
    }
  }

  if (data.name !== undefined && !data.name.trim()) {
    errors.push("Plan name cannot be empty.");
  }

  if (
    data.description !== undefined &&
    !data.description.trim()
  ) {
    errors.push("Plan description cannot be empty.");
  }

  const minInvestment = Number(data.minInvestment);
  const maxInvestment = Number(data.maxInvestment);
  const dailyRoi = Number(data.dailyRoi);
  const durationDays = Number(data.durationDays);

  if (
    data.minInvestment !== undefined &&
    (!Number.isFinite(minInvestment) || minInvestment < 0)
  ) {
    errors.push("Minimum investment must be a valid non-negative number.");
  }

  if (
    data.maxInvestment !== undefined &&
    (!Number.isFinite(maxInvestment) || maxInvestment < 0)
  ) {
    errors.push("Maximum investment must be a valid non-negative number.");
  }

  if (
    data.dailyRoi !== undefined &&
    (!Number.isFinite(dailyRoi) || dailyRoi < 0)
  ) {
    errors.push("Daily ROI must be a valid non-negative number.");
  }

  if (
    data.durationDays !== undefined &&
    (!Number.isInteger(durationDays) || durationDays < 1)
  ) {
    errors.push("Duration must be a positive whole number of days.");
  }

  if (
    data.minInvestment !== undefined &&
    data.maxInvestment !== undefined &&
    minInvestment > maxInvestment
  ) {
    errors.push(
      "Maximum investment cannot be lower than minimum investment."
    );
  }

  if (
    data.features !== undefined &&
    (!Array.isArray(data.features) ||
      !data.features.every(
        (feature) => typeof feature === "string" && feature.trim()
      ))
  ) {
    errors.push("Features must be an array of non-empty strings.");
  }

  if (
    data.featured !== undefined &&
    typeof data.featured !== "boolean"
  ) {
    errors.push("Featured must be a boolean value.");
  }

  if (
    data.status !== undefined &&
    !["active", "inactive"].includes(data.status)
  ) {
    errors.push("Status must be either active or inactive.");
  }

  return {
    errors,
    data: {
      ...(data.name !== undefined && {
        name: data.name.trim(),
      }),
      ...(data.description !== undefined && {
        description: data.description.trim(),
      }),
      ...(data.minInvestment !== undefined && {
        minInvestment,
      }),
      ...(data.maxInvestment !== undefined && {
        maxInvestment,
      }),
      ...(data.dailyRoi !== undefined && {
        dailyRoi,
      }),
      ...(data.durationDays !== undefined && {
        durationDays,
      }),
      ...(data.features !== undefined && {
        features: data.features.map((feature) => feature.trim()),
      }),
      ...(data.featured !== undefined && {
        featured: data.featured,
      }),
      ...(data.status !== undefined && {
        status: data.status,
      }),
    },
  };
};

// GET ALL INVESTMENT PLANS
export const getAllInvestmentPlans = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);

    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 10)
    );

    const skip = (page - 1) * limit;

    const search = (req.query.search || "").trim();
    const status = req.query.status || "All";

    const filter = {};

    if (search) {
      const searchRegex = new RegExp(escapeRegex(search), "i");

      filter.$or = [
        { name: searchRegex },
        { description: searchRegex },
        { features: searchRegex },
      ];

      if (mongoose.Types.ObjectId.isValid(search)) {
        filter.$or.push({
          _id: new mongoose.Types.ObjectId(search),
        });
      }
    }

    if (status !== "All") {
      if (!["active", "inactive"].includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid plan status filter.",
        });
      }

      filter.status = status;
    }

    const [
      plans,
      totalPlans,
      totalCount,
      activeCount,
      inactiveCount,
      featuredCount,
    ] = await Promise.all([
      InvestmentPlan.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      InvestmentPlan.countDocuments(filter),

      InvestmentPlan.countDocuments(),

      InvestmentPlan.countDocuments({ status: "active" }),

      InvestmentPlan.countDocuments({ status: "inactive" }),

      InvestmentPlan.countDocuments({ featured: true }),
    ]);

    const totalPages = Math.ceil(totalPlans / limit);

    return res.status(200).json({
      success: true,

      statistics: {
        totalPlans: totalCount,
        activePlans: activeCount,
        inactivePlans: inactiveCount,
        featuredPlans: featuredCount,
      },

      pagination: {
        page,
        limit,
        totalPlans,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },

      plans: plans.map((plan) => ({
        id: plan._id,
        name: plan.name,
        description: plan.description,
        minInvestment: plan.minInvestment,
        maxInvestment: plan.maxInvestment,
        dailyRoi: plan.dailyRoi,
        durationDays: plan.durationDays,
        features: plan.features,
        featured: plan.featured,
        status: plan.status,
        createdAt: plan.createdAt,
        updatedAt: plan.updatedAt,
      })),
    });
  } catch (error) {
    console.error("Get investment plans error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve investment plans.",
    });
  }
};

// CREATE INVESTMENT PLAN
export const createInvestmentPlan = async (req, res) => {
  try {
    const { errors, data } = validatePlanData(req.body);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: errors[0],
        errors,
      });
    }

    const existingPlan = await InvestmentPlan.findOne({
      name: {
        $regex: `^${escapeRegex(data.name)}$`,
        $options: "i",
      },
    });

    if (existingPlan) {
      return res.status(409).json({
        success: false,
        message: "An investment plan with this name already exists.",
      });
    }

    const plan = await InvestmentPlan.create({
      ...data,
      features: data.features ?? [],
      featured: data.featured ?? false,
      status: data.status ?? "active",
    });

    return res.status(201).json({
      success: true,
      message: "Investment plan created successfully.",
      plan: {
        id: plan._id,
        name: plan.name,
        description: plan.description,
        minInvestment: plan.minInvestment,
        maxInvestment: plan.maxInvestment,
        dailyRoi: plan.dailyRoi,
        durationDays: plan.durationDays,
        features: plan.features,
        featured: plan.featured,
        status: plan.status,
        createdAt: plan.createdAt,
        updatedAt: plan.updatedAt,
      },
    });
  } catch (error) {
    console.error("Create investment plan error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An investment plan with this name already exists.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to create investment plan.",
    });
  }
};

// UPDATE INVESTMENT PLAN
export const updateInvestmentPlan = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid investment plan ID.",
      });
    }

    const allowedFields = [
      "name",
      "description",
      "minInvestment",
      "maxInvestment",
      "dailyRoi",
      "durationDays",
      "features",
      "featured",
      "status",
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid fields provided for update.",
      });
    }

    const { errors, data } = validatePlanData(updates, true);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: errors[0],
        errors,
      });
    }

    const existingPlan = await InvestmentPlan.findById(id);

    if (!existingPlan) {
      return res.status(404).json({
        success: false,
        message: "Investment plan not found.",
      });
    }

    if (data.name) {
      const duplicatePlan = await InvestmentPlan.findOne({
        _id: { $ne: id },
        name: {
          $regex: `^${escapeRegex(data.name)}$`,
          $options: "i",
        },
      });

      if (duplicatePlan) {
        return res.status(409).json({
          success: false,
          message: "Another investment plan already uses this name.",
        });
      }
    }

    const updatedPlan = await InvestmentPlan.findByIdAndUpdate(
      id,
      { $set: data },
      {
        new: true,
        runValidators: true,
      }
    );

    return res.status(200).json({
      success: true,
      message: "Investment plan updated successfully.",
      plan: {
        id: updatedPlan._id,
        name: updatedPlan.name,
        description: updatedPlan.description,
        minInvestment: updatedPlan.minInvestment,
        maxInvestment: updatedPlan.maxInvestment,
        dailyRoi: updatedPlan.dailyRoi,
        durationDays: updatedPlan.durationDays,
        features: updatedPlan.features,
        featured: updatedPlan.featured,
        status: updatedPlan.status,
        createdAt: updatedPlan.createdAt,
        updatedAt: updatedPlan.updatedAt,
      },
    });
  } catch (error) {
    console.error("Update investment plan error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An investment plan with this name already exists.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to update investment plan.",
    });
  }
};

// ACTIVATE / DEACTIVATE INVESTMENT PLAN
export const updateInvestmentPlanStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid investment plan ID.",
      });
    }

    if (!["active", "inactive"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be either active or inactive.",
      });
    }

    const plan = await InvestmentPlan.findByIdAndUpdate(
      id,
      { $set: { status } },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!plan) {
      return res.status(404).json({
        success: false,
        message: "Investment plan not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: `Investment plan ${status === "active" ? "activated" : "deactivated"} successfully.`,
      plan: {
        id: plan._id,
        name: plan.name,
        status: plan.status,
      },
    });
  } catch (error) {
    console.error("Update investment plan status error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update investment plan status.",
    });
  }
};

// DELETE INVESTMENT PLAN
export const deleteInvestmentPlan = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid investment plan ID.",
      });
    }

    const plan = await InvestmentPlan.findById(id);

    if (!plan) {
      return res.status(404).json({
        success: false,
        message: "Investment plan not found.",
      });
    }

    // Do not delete a plan that existing investments reference.
    const hasInvestments = await Investment.exists({
      plan: plan._id,
    });

    if (hasInvestments) {
      return res.status(409).json({
        success: false,
        message:
          "This plan has existing investments and cannot be deleted. Deactivate it instead.",
      });
    }

    await InvestmentPlan.findByIdAndDelete(id);

    return res.status(200).json({
      success: true,
      message: "Investment plan deleted successfully.",
    });
  } catch (error) {
    console.error("Delete investment plan error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete investment plan.",
    });
  }
};