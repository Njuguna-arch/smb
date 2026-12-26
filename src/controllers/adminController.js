import User from "../models/User.js";
import Announcement from "../models/AnnouncementModel.js";
import ExamResult from "../models/ExamResult.js";
import { logActivity } from "../models/SystemLog.js";

export const getPerformance = async (req, res) => {
  try {
    const performance = await ExamResult.aggregate([
      { $group: { _id: "$subject", avgScore: { $avg: "$score" } } }
    ]);
    res.json(performance);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch performance", error: err.message });
  }
};

const PHOTO_BASE_URL = "https://raw.githubusercontent.com/Njuguna-arch/smb/main/uploads/";

const formatPhotoUrl = (photoUrl) => {
  if (!photoUrl) return null;
  if (/^https?:\/\//i.test(photoUrl)) return photoUrl;
  return `${PHOTO_BASE_URL}${photoUrl}`;
};

const sanitizePhotoForStorage = (photoUrl) => {
  if (typeof photoUrl !== "string") return undefined;
  const trimmed = photoUrl.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith(PHOTO_BASE_URL)) {
    return trimmed.slice(PHOTO_BASE_URL.length);
  }
  return trimmed;
};

const escapeRegex = (str = "") => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const getUsers = async (req, res) => {
  try {
    const filter =
      req.user && req.user.role === "admin" && req.user.schoolCode
        ? { schoolCode: new RegExp(`^${escapeRegex(req.user.schoolCode.trim())}$`, "i") }
        : {};

    const users = await User.find(filter).select("-password").sort({ name: 1 }).lean();
    const formattedUsers = users.map((user) => ({
      ...user,
      photoUrl: formatPhotoUrl(user.photoUrl),
    }));
    res.json(formattedUsers);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch users", error: err.message });
  }
};

export const createUser = async (req, res) => {
  try {
    const userData = { ...req.body };

    // Automatically associate user with admin's school if created by school admin
    if (req.user && req.user.role === "admin" && req.user.schoolCode) {
      userData.schoolCode = req.user.schoolCode;
    }

    if (userData.photoUrl !== undefined) {
      userData.photoUrl = sanitizePhotoForStorage(userData.photoUrl);
    }

    const user = new User(userData);
    await user.save();

    await logActivity({
      action: "USER_CREATED",
      details: `${user.role?.toUpperCase()} "${user.name}" (${user.email || user.admissionNumber}) created by admin "${req.user?.name || req.user?.email || "Admin"}". School: ${user.schoolCode || "N/A"}`,
      performedBy: req.user?.name || "Admin",
      performedByRole: req.user?.role || "admin",
      schoolCode: user.schoolCode || null,
      level: "info",
    });

    const savedUser = user.toObject();
    delete savedUser.password;
    savedUser.photoUrl = formatPhotoUrl(savedUser.photoUrl);

    res.status(201).json(savedUser);
  } catch (err) {
    console.error("Create user error:", err);

    if (err.code === 11000) {
      return res.status(400).json({
        message: "Duplicate field value",
        error: err.keyValue,
      });
    }

    res.status(400).json({
      message: "Failed to create user",
      error: err.message,
    });
  }
};

export const updateUser = async (req, res) => {
  try {
    const query = { _id: req.params.id };
    if (req.user && req.user.role === "admin" && req.user.schoolCode) {
      query.schoolCode = new RegExp(`^${escapeRegex(req.user.schoolCode.trim())}$`, "i");
    }

    const user = await User.findOne(query);
    if (!user) {
      return res.status(404).json({ message: "User not found or unauthorized to update" });
    }

    const {
      name,
      email,
      password,
      role,
      admissionNumber,
      grade,
      photoUrl,
      gender,
      dateOfBirth,
      classTeacher,
    } = req.body;

    if (name !== undefined) user.name = String(name).trim();
    if (email !== undefined) user.email = String(email).trim().toLowerCase();
    if (role !== undefined && ["student", "teacher", "admin"].includes(String(role).toLowerCase())) {
      user.role = String(role).toLowerCase();
    }
    if (user.role === "student") {
      if (admissionNumber !== undefined) {
        user.admissionNumber = String(admissionNumber).trim().toUpperCase();
      }
      if (grade !== undefined) user.grade = String(grade).trim();
    }
    if (gender !== undefined) {
      const normalizedGender = String(gender).trim().toLowerCase();
      if (["male", "female", "other"].includes(normalizedGender)) {
        user.gender = normalizedGender;
      } else if (normalizedGender === "") {
        user.gender = undefined;
      }
    }
    if (dateOfBirth !== undefined) {
      user.dateOfBirth = dateOfBirth ? new Date(dateOfBirth) : undefined;
    }
    if (classTeacher !== undefined) {
      user.classTeacher = String(classTeacher).trim();
    }
    if (photoUrl !== undefined) {
      user.photoUrl = sanitizePhotoForStorage(photoUrl);
    }
    if (typeof password === "string" && password.trim().length > 0) {
      user.password = password.trim();
    }

    await user.save();

    await logActivity({
      action: "USER_UPDATED",
      details: `${user.role?.toUpperCase()} "${user.name}" (${user.email || user.admissionNumber}) updated by admin "${req.user?.name || req.user?.email || "Admin"}"`,
      performedBy: req.user?.name || "Admin",
      performedByRole: req.user?.role || "admin",
      schoolCode: user.schoolCode || null,
      level: "info",
    });

    const updatedUser = user.toObject();
    delete updatedUser.password;
    updatedUser.photoUrl = formatPhotoUrl(updatedUser.photoUrl);

    res.json(updatedUser);
  } catch (err) {
    console.error("Update user error:", err);

    if (err.code === 11000) {
      return res.status(400).json({
        message: "Duplicate field value",
        error: err.keyValue,
      });
    }

    res.status(400).json({
      message: "Failed to update user",
      error: err.message,
    });
  }
};

export const deleteUser = async (req, res) => {
  try {
    const query = { _id: req.params.id };
    if (req.user && req.user.role === "admin" && req.user.schoolCode) {
      query.schoolCode = new RegExp(`^${req.user.schoolCode}$`, "i");
    }

    const userToDelete = await User.findOne(query);
    if (!userToDelete) {
      return res.status(404).json({ message: "User not found or unauthorized to delete" });
    }

    await User.findByIdAndDelete(req.params.id);

    await logActivity({
      action: "USER_DELETED",
      details: `${userToDelete.role?.toUpperCase()} "${userToDelete.name}" deleted by admin "${req.user?.name || "Admin"}"`,
      performedBy: req.user?.name || "Admin",
      performedByRole: req.user?.role || "admin",
      schoolCode: userToDelete.schoolCode || null,
      level: "warning",
    });

    res.status(204).end();
  } catch (err) {
    res.status(500).json({ message: "Failed to delete user", error: err.message });
  }
};

export const getAnnouncements = async (req, res) => {
  try {
    const announcements = await Announcement.find().sort({ createdAt: -1 });
    res.json(announcements);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch announcements", error: err.message });
  }
};

export const createAnnouncement = async (req, res) => {
  try {
    const announcement = await Announcement.create({
      message: req.body.message,
      createdBy: req.user?.id,
    });
    res.status(201).json(announcement);
  } catch (err) {
    res.status(400).json({ message: "Failed to create announcement", error: err.message });
  }
};

export const getExamTypes = async (req, res) => {
  try {
    const types = await ExamResult.distinct("examType");
    const defaults = ["Mid-Term", "End-Term", "Opener"];
    const merged = Array.from(new Set([...defaults, ...types.filter(Boolean)]));
    res.json(merged);
  } catch (err) {
    res.json(["Mid-Term", "End-Term", "Opener"]);
  }
};

export const getTerms = async (req, res) => {
  try {
    const terms = await ExamResult.distinct("term");
    const defaults = ["Term 1", "Term 2", "Term 3"];
    const merged = Array.from(new Set([...defaults, ...terms.filter(Boolean)]));
    res.json(merged);
  } catch (err) {
    res.json(["Term 1", "Term 2", "Term 3"]);
  }
};

export const getYears = async (req, res) => {
  try {
    const years = await ExamResult.distinct("year");
    const currentYear = new Date().getFullYear();
    const defaults = [currentYear, 2026, 2027, 2028];
    const merged = Array.from(new Set([...years.filter(Boolean), ...defaults])).sort((a, b) => b - a);
    res.json(merged);
  } catch (err) {
    res.json([new Date().getFullYear()]);
  }
};