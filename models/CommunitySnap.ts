import mongoose from "mongoose";

const CommunitySnapSchema = new mongoose.Schema({
  clerkId: { type: String, required: true },
  fullName: { type: String, required: true },
  userProfilePic: { type: String, default: "" },
  imageUrl: { type: String, default: "" },
  videoUrl: { type: String, default: "" },
  mediaType: { type: String, enum: ["image", "video"], default: "image" },
  musicTrackId: { type: String, default: "" },
  musicTitle: { type: String, default: "" },
  musicArtist: { type: String, default: "" },
  musicAudioUrl: { type: String, default: "" },
  musicTrackUrl: { type: String, default: "" },
  musicLicenseUrl: { type: String, default: "" },
  // A reel stays on the wall; a story disappears one week after posting.
  kind: { type: String, enum: ["reel", "story"], default: "reel" },
  expiresAt: { type: Date, default: null, index: true },
  eventId: { type: String, default: "" },
  eventTitle: { type: String, default: "" },
  caption: { type: String, default: "" },
  likes: { type: [String], default: [] }, // Array of user Clerk IDs
  dislikes: { type: [String], default: [] }, // Array of user Clerk IDs
  reposts: { type: [String], default: [] },
  comments: [{
    clerkId: { type: String, required: true },
    fullName: { type: String, required: true },
    text: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
  }],
  createdAt: { type: Date, default: Date.now }
});

CommunitySnapSchema.index({ createdAt: -1 });

export default mongoose.models.CommunitySnap || mongoose.model("CommunitySnap", CommunitySnapSchema);
