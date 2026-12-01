const mongoose = require("mongoose");

// Revoked JWT access tokens. Used to invalidate existing sessions/tokens
// when an account is deleted (or on logout in future revisions). JWTs are
// stateless, so the only reliable way to revoke them before expiry is to
// maintain a server-side blocklist.
const revokedTokenSchema = new mongoose.Schema(
  {
    token: {
      type: String,
      required: true,
      unique: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

// Automatically remove revoked tokens once the original JWT would have
// expired, keeping the collection small.
revokedTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const RevokedToken = mongoose.model("RevokedToken", revokedTokenSchema);

module.exports = RevokedToken;
