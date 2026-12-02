import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      required: true,
      select: false,
    },

    role: {
      type: String,
      enum: ["admin", "coordinator", "volunteer", "super_admin"],
      default: "coordinator",
      index: true,
    },

    // NGO users, including volunteers, must belong to one NGO.
    // Only Super Admin belongs to no specific NGO.
    ngoId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "NGO",
      default: null,
      required: function () {
        return this.role !== "super_admin";
      },
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    // Null until the user confirms their address from the emailed link.
    // Existing accounts start unverified; login is never blocked by it.
    emailVerifiedAt: {
      type: Date,
      default: null,
    },

    // Hashes only: raw refresh tokens are never persisted. Keeping a small
    // collection supports multiple browsers/devices and server-side revocation.
    refreshTokenHashes: {
      type: [String],
      default: [],
      select: false,
    },
  },
  { timestamps: true },
);

userSchema.set("toJSON", {
  transform: (document, returnedObject) => {
    delete returnedObject.password;
    delete returnedObject.refreshTokenHashes;
    return returnedObject;
  },
});

const User = mongoose.model("User", userSchema);

export default User;

