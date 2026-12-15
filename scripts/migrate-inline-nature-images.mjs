import nextEnv from "@next/env";
import { v2 as cloudinary } from "cloudinary";
import mongoose from "mongoose";

nextEnv.loadEnvConfig(process.cwd());

const requiredSettings = ["MONGODB_URI", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"];
const missingSettings = requiredSettings.filter((key) => !process.env[key]);
if (missingSettings.length > 0) {
  console.error(`Missing required environment settings: ${missingSettings.join(", ")}`);
  process.exit(1);
}

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

try {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
  const snaps = mongoose.connection.db.collection("naturesnaps");
  const inlineSnaps = await snaps
    .find({ imageUrl: { $regex: "^data:image/" } })
    .project({ _id: 1, imageUrl: 1 })
    .toArray();

  let migrated = 0;
  for (const snap of inlineSnaps) {
    const result = await cloudinary.uploader.upload(snap.imageUrl, {
      resource_type: "image",
      folder: "dekuwec_portal/nature_snaps",
      public_id: `nature_snap_${snap._id}`,
      overwrite: true,
    });
    const update = await snaps.updateOne(
      { _id: snap._id, imageUrl: snap.imageUrl },
      { $set: { imageUrl: result.secure_url } },
    );
    if (update.modifiedCount === 1) migrated += 1;
  }

  console.log(`Migrated ${migrated} of ${inlineSnaps.length} embedded nature snap images to Cloudinary.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : "Nature snap image migration failed.");
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
