import mongoose from "mongoose";

const SavedSnapSchema = new mongoose.Schema(
  {
    clerkId: { type: String, required: true },
    snapId: { type: String, required: true },
    source: { type: String, enum: ["official", "community"], required: true },
    savedAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

SavedSnapSchema.index({ clerkId: 1, source: 1, snapId: 1 }, { unique: true });

export default mongoose.models.SavedSnap || mongoose.model("SavedSnap", SavedSnapSchema);
