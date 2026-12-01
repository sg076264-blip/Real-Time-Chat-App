const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },

    password: {
      type: String,
      required: true
    },

    avatar: {
      type: String,
      default: ""
    },

    phone: {
      type: String,
      default: ""
    },

    preferences: {
      type: Object,
      default: {
        theme: "system",
        accentColor: "teal",
        customAccent: "#008080",
        bubbleStyle: "rounded",
        chatBg: "theme",
        sidebar: "theme",
        fontSize: "md",
        sentMessageColor: "#E85D4A",
        onlineStatus: true,
        lastSeen: true,
        profileVisibility: "everyone",
        blockedUsers: [],
        notifications: {
          messages: true,
          sound: true,
          rooms: true,
          previews: true,
        },
        muted: [],
        chatPrefs: {
          enterToSend: true,
          showTimestamps: true,
          messagePreview: true,
        },
      }
    },

    resetPasswordToken: {
      type: String,
      default: ""
    },

    resetPasswordExpires: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

const User = mongoose.model("User", userSchema);

module.exports = User;