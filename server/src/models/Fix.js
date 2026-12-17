import mongoose from "mongoose";

const feedbackSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    value: {
      type: String,
      enum: ["worked", "didntWork"],
      required: true
    }
  },
  { _id: false }
);

const fixSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200
    },
    errorMessage: {
      type: String,
      required: true,
      trim: true,
      maxlength: 10000
    },
    fingerprint: {
      type: String,
      required: true,
      index: true
    },
    solution: {
      type: String,
      required: true,
      trim: true,
      maxlength: 20000
    },
    tags: {
      type: [{ type: String, trim: true, maxlength: 50 }],
      default: []
    },
    deadEnds: {
      type: [{ type: String, trim: true, maxlength: 2000 }],
      default: []
    },
    feedback: {
      type: [feedbackSchema],
      default: [],
      validate: {
        validator(entries) {
          const users = entries.map((entry) => entry.user.toString());
          return new Set(users).size === users.length;
        },
        message: "Each user may submit feedback only once per fix"
      }
    }
  },
  { timestamps: true }
);

fixSchema.index({ title: "text", errorMessage: "text", tags: "text" });

const Fix = mongoose.model("Fix", fixSchema);

export default Fix;
