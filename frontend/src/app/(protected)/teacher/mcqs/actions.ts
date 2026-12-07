"use server";

import { randomUUID } from "node:crypto";
import { v2 as cloudinary } from "cloudinary";
import { auth } from "@/auth";

const allowedTypes = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

export async function uploadMcqFile(file: File) {
  const session = await auth();
  if (session?.user?.role !== "teacher") {
    throw new Error("Unauthorized");
  }
  if (!allowedTypes.has(file.type) && !file.name.toLowerCase().endsWith(".pdf") && !file.name.toLowerCase().endsWith(".docx")) {
    throw new Error("Choose a DOCX or PDF file.");
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error("MCQ file must be 10 MB or smaller.");
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error("Cloudinary is not configured.");
  }

  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret });
  const buffer = Buffer.from(await file.arrayBuffer());
  const originalName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
  const publicId = `${originalName}-${crypto.randomUUID()}`;

  return new Promise<{ secureUrl: string }>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: process.env.CLOUDINARY_MCQ_FOLDER ?? "quizora/mcqs",
        resource_type: "raw",
        type: "upload",
        public_id: publicId,
        use_filename: false,
        unique_filename: false,
        overwrite: false,
      },
      (error, result) => {
        if (error || !result?.secure_url) {
          reject(new Error("Cloudinary could not store the MCQ file."));
          return;
        }
        resolve({ secureUrl: result.secure_url });
      },
    );
    stream.end(buffer);
  });
}

export async function uploadScenarioImage(file: File) {
  const session = await auth();
  if (session?.user.role !== "teacher" || !session.user.schoolId) {
    throw new Error("Unauthorized.");
  }
  if (!(file instanceof File) || file.size === 0 || file.size > 5 * 1024 * 1024) {
    throw new Error("Scenario image must be 5 MB or smaller.");
  }
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Scenario image must be a PNG, JPG, or WebP image.");
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error("Cloudinary is not configured.");
  }

  const safeSegment = (part: string) => part.replace(/[^a-zA-Z0-9_-]/g, "-");
  const folder = [
    ...(process.env.CLOUDINARY_SCENARIO_FOLDER ?? "quizora/mcq-scenarios")
      .split("/")
      .filter(Boolean),
    safeSegment(session.user.schoolId),
    safeSegment(session.user.id),
  ].join("/");

  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret });
  const buffer = Buffer.from(await file.arrayBuffer());

  return new Promise<{ secureUrl: string }>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "image",
        public_id: `scenario-${randomUUID()}`,
        overwrite: false,
      },
      (error, result) => {
        if (error || !result?.secure_url) {
          reject(new Error("Cloudinary could not store the scenario image."));
          return;
        }
        resolve({ secureUrl: result.secure_url });
      },
    );
    stream.end(buffer);
  });
}
