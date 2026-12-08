import mongoose, { Schema, Document } from "mongoose";

export interface ICertificateTemplate extends Document {
  slug: string;
  title: string;
  description: string;
  kind: "membership" | "event";
  templateUrl: string;
  names: string[];
  placement: {
    x: number;
    y: number;
    size: number;
    color: string;
    align: "left" | "center" | "right";
  };
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CertificateTemplateSchema = new Schema<ICertificateTemplate>(
  {
    slug: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, default: "", maxlength: 2000 },
    kind: { type: String, enum: ["membership", "event"], required: true },
    templateUrl: { type: String, required: true },
    names: { type: [String], default: [] },
    placement: {
      x: { type: Number, default: 50 },
      y: { type: Number, default: 62 },
      size: { type: Number, default: 6 },
      color: { type: String, default: "#064e3b" },
      align: { type: String, enum: ["left", "center", "right"], default: "center" },
    },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.models.CertificateTemplate || mongoose.model<ICertificateTemplate>("CertificateTemplate", CertificateTemplateSchema);
