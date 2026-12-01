const protect = require("../middleware/authMiddleware");
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../models/user");
const Room = require("../models/room");
const Message = require("../models/message");
const Conversation = require("../models/conversation");
const RevokedToken = require("../models/revokedToken");
const rateLimit = require("../middleware/rateLimit");


const router = express.Router();

// Signup API
router.post("/signup", rateLimit({ max: 8 }), async (req, res) => {
  try {
    const { name, email, password } = req.body;

    // Check required fields
    if (
      typeof name !== "string" || !name.trim() || name.trim().length > 50 ||
      typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      typeof password !== "string" || password.length < 8 || password.length > 128
    ) {
      return res.status(400).json({
        success: false,
        message: "All fields are required"
      });
    }

    // Check existing user
    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email already registered"
      });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user
    const newUser = await User.create({
      name,
      email: normalizedEmail,
      password: hashedPassword
    });

    res.status(201).json({
      success: true,
      message: "User registered successfully",
      user: {
        id: newUser._id,
        name: newUser.name,
        email: newUser.email
      }
    });

  } catch (error) {
    console.error("Signup error:", error.message);

    res.status(500).json({
      success: false,
      message: "Server error during signup"
    });
  }
});

// Login API
router.post("/login", rateLimit({ max: 10 }), async (req, res) => {
  try {
    const { email, password } = req.body;

    // Check required fields
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required"
      });
    }

    // Find user
    const user = await User.findOne({
      email: email.trim().toLowerCase()
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(
      password,
      user.password
    );

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }

    // Generate JWT token
    const token = jwt.sign(
      { id: user._id },
      process.env.JWT_SECRET,
      { algorithm: "HS256", expiresIn: "1d" }
    );

    // Send response
    res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email
      }
    });

  } catch (error) {
    console.error("Login error:", error.message);

    res.status(500).json({
      success: false,
      message: "Server error during login"
    });
  }
});

// Protected Profile API
router.get("/me", protect, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select("-password -resetPasswordToken -resetPasswordExpires");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    res.status(200).json({
      success: true,
      user
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
});

// DELETE /api/auth/me/account — permanently delete the authenticated user's
// account and all related data. Requires current password confirmation.
router.delete("/me/account", protect, rateLimit({ max: 5 }), async (req, res) => {
  const userId = req.user.id;
  const token = (req.headers.authorization || "").split(" ")[1];
  const { password } = req.body;

  if (!password || typeof password !== "string" || !password.trim()) {
    return res.status(400).json({
      success: false,
      message: "Current password is required to delete your account.",
    });
  }

  let session;
  try {
    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    // Require password confirmation (secure re-authentication).
    const isPasswordValid = await bcrypt.compare(password.trim(), user.password);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Current password is incorrect.",
      });
    }

    // Revoke the current access token so it cannot be used after deletion.
    if (token) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET, {
          algorithms: ["HS256"],
        });
        const ttl =
          decoded.exp && typeof decoded.exp === "number"
            ? decoded.exp * 1000 - Date.now()
            : 86400000;
        await RevokedToken.create({
          token,
          userId: user._id,
          expiresAt: new Date(Date.now() + Math.max(ttl, 0)),
        });
      } catch {
        // Token already invalid/expired; nothing to revoke.
      }
    }

    // Attempt a MongoDB transaction for atomic cleanup. Falls back to
    // sequential non-transactional cleanup when transactions are not
    // supported (e.g. standalone MongoDB without a replica set).
    const runWithTransaction = async (fn) => {
      session = await mongoose.startSession();
      try {
        return await session.withTransaction(fn);
      } catch (error) {
        if (
          error.message &&
          /transaction|replica set|mongos/i.test(error.message)
        ) {
          // Transactions unsupported; run without a session.
          return await fn();
        }
        throw error;
      } finally {
        await session.endSession();
      }
    };

    await runWithTransaction(async () => {
      // 1. Delete all messages authored by this user (rooms + conversations).
      //    Messages sent by other users are preserved.
      await Message.deleteMany({ sender: userId });

      // 2. Delete private conversations where this user was a participant.
      //    A 1-on-1 conversation cannot survive without both participants.
      await Conversation.deleteMany({
        participants: userId,
      });

      // 3. Remove this user from all room memberships.
      await Room.updateMany(
        { members: userId },
        { $pull: { members: userId } }
      );

      // 4. Handle room ownership: rooms created by the deleted user.
      const ownedRooms = await Room.find({ createdBy: userId }).select(
        "_id members"
      );

      for (const room of ownedRooms) {
        const remainingMembers = (room.members || []).filter(
          (m) => String(m) !== String(userId)
        );

        if (remainingMembers.length > 0) {
          // Transfer ownership to the longest-standing remaining member.
          await Room.updateOne(
            { _id: room._id },
            { $set: { createdBy: remainingMembers[0] } }
          );
        } else {
          // No members left — delete the empty room.
          await Room.deleteOne({ _id: room._id });
        }
      }

      // 5. Delete the user account (profile + preferences are embedded).
      await User.deleteOne({ _id: userId });
    });

    // 6. Disconnect the user's active Socket.IO connections.
    const io = req.app.locals.io;
    const onlineUsers = req.app.locals.onlineUsers;
    if (io && onlineUsers) {
      const socketIds = onlineUsers.get(String(userId));
      if (socketIds) {
        for (const socketId of socketIds) {
          const socket = io.sockets.sockets.get(socketId);
          if (socket) {
            socket.disconnect(true);
          }
        }
        // The Socket.IO 'disconnect' handler updates onlineUsers and emits
        // userOffline. Clean up any remaining entries defensively.
        onlineUsers.delete(String(userId));
      }
    }

    return res.status(200).json({
      success: true,
      message: "Account deleted successfully.",
    });
  } catch (error) {
    console.error("Delete account error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to delete account. Please try again.",
    });
  } finally {
    if (session) {
      try {
        await session.endSession();
      } catch {
        // Ignore cleanup errors.
      }
    }
  }
});

module.exports = router;