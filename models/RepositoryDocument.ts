import mongoose, { Schema, Document } from "mongoose";

export interface IRepositoryDocument extends Document {
  slug: string;
  title: string;
  description: string;
  category: "constitution" | "proposal" | "report" | "template" | "guide" | "other";
  fileUrl: string;
  fileName: string;
  fileType: string;
  coverUrl: string;
  published: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const RepositoryDocumentSchema = new Schema<IRepositoryDocument>(
  {
    slug: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, default: "", maxlength: 4000 },
    category: { type: String, enum: ["constitution", "proposal", "report", "template", "guide", "other"], default: "other" },
    fileUrl: { type: String, required: true },
    fileName: { type: String, required: true },
    fileType: { type: String, default: "application/octet-stream" },
    coverUrl: { type: String, default: "" },
    published: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.models.RepositoryDocument || mongoose.model<IRepositoryDocument>("RepositoryDocument", RepositoryDocumentSchema);
