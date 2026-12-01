import mongoose from "mongoose";

const SharedListSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: "", maxlength: 2000 },
    category: { type: String, enum: ["event", "project"], required: true },
    maxSlots: { type: Number, required: true, min: 1, max: 250, default: 250 },
    fields: {
      type: [{ key: String, label: String, required: Boolean }],
      required: true,
    },
    rows: {
      type: [{ id: String, values: { type: mongoose.Schema.Types.Mixed, default: {} } }],
      default: [],
    },
  },
  { timestamps: true }
);

export default mongoose.models.SharedList || mongoose.model("SharedList", SharedListSchema);
