import {
  S3Client,
  ListObjectsV2Command,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import crypto from "node:crypto";

const s3 = new S3Client({
  region: process.env.REGION || "eu-north-1"
});
const BUCKET_NAME = process.env.BUCKET_NAME;
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";
const URL_EXPIRES_SECONDS = 300;

const headers = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
  "Content-Type": "application/json"
};

function response(statusCode, body) {
  return {
    statusCode,
    headers,
    body: JSON.stringify(body)
  };
}

function jsonBody(event) {
  if (!event.body) return {};
  try {
    return JSON.parse(event.body);
  } catch {
    return {};
  }
}

function safeAlbumName(value) {
  return String(value || "General")
    .trim()
    .replace(/[^a-zA-Z0-9 _-]/g, "")
    .replace(/\s+/g, "-")
    .slice(0, 60);
}

function safeFileName(value) {
  const base = String(value || "photo").split(/[\\/]/).pop();
  return base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 150);
}

function makeKey(album, fileName) {
  const id = crypto.randomUUID();
  return `albums/${album}/${id}-${fileName}`;
}

export const handler = async (event) => {
  try {
    if (event.requestContext?.http?.method === "OPTIONS") {
      return { statusCode: 204, headers, body: "" };
    }

    const method = event.requestContext?.http?.method || event.httpMethod;
    const rawPath = event.rawPath || event.path || "/";
    const path = rawPath.replace(/\/+$/, "") || "/";
    const query = event.queryStringParameters || {};

    if (!BUCKET_NAME) {
      return response(500, { error: "BUCKET_NAME is not configured." });
    }

    // GET /albums
    if (method === "GET" && path === "/albums") {
      const result = await s3.send(new ListObjectsV2Command({
        Bucket: BUCKET_NAME,
        Prefix: "albums/",
        Delimiter: "/"
      }));

      const albums = (result.CommonPrefixes || [])
        .map(item => item.Prefix.replace(/^albums\//, "").replace(/\/$/, ""))
        .filter(Boolean);

      if (!albums.includes("General")) albums.unshift("General");

      return response(200, { albums });
    }

    // POST /albums
    if (method === "POST" && path === "/albums") {
      const album = safeAlbumName(jsonBody(event).album);

      if (!album) {
        return response(400, { error: "Invalid album name." });
      }

      // Create a zero-byte marker object so empty albums are visible.
      await s3.send(new PutObjectCommand({
        Bucket: BUCKET_NAME,
        Key: `albums/${album}/.album`
      }));

      return response(201, { album });
    }

    // GET /photos?album=General
    if (method === "GET" && path === "/photos") {
      const album = safeAlbumName(query.album || "General");

      const result = await s3.send(new ListObjectsV2Command({
        Bucket: BUCKET_NAME,
        Prefix: `albums/${album}/`
      }));

      const objects = (result.Contents || [])
        .filter(item => item.Key && !item.Key.endsWith("/.album"));

      const photos = await Promise.all(objects.map(async (item) => {
        const url = await getSignedUrl(
          s3,
          new GetObjectCommand({
            Bucket: BUCKET_NAME,
            Key: item.Key
          }),
          { expiresIn: URL_EXPIRES_SECONDS }
        );

        return {
          key: item.Key,
          name: item.Key.split("/").pop(),
          size: item.Size || 0,
          lastModified: item.LastModified || null,
          url
        };
      }));

      return response(200, { album, photos });
    }

    // POST /upload-url
    if (method === "POST" && path === "/upload-url") {
      const body = jsonBody(event);
      const album = safeAlbumName(body.album);
      const fileName = safeFileName(body.fileName);
      const contentType = String(body.contentType || "");

      if (!fileName || !contentType.startsWith("image/")) {
        return response(400, { error: "A valid image file is required." });
      }

      const key = makeKey(album, fileName);

      const command = new PutObjectCommand({
        Bucket: BUCKET_NAME,
        Key: key,
        ContentType: contentType
      });

      const uploadUrl = await getSignedUrl(s3, command, {
        expiresIn: URL_EXPIRES_SECONDS
      });

      return response(200, { uploadUrl, key });
    }

    // GET /download-url?key=...
    if (method === "GET" && path === "/download-url") {
      const key = String(query.key || "");

      if (!key.startsWith("albums/")) {
        return response(400, { error: "Invalid object key." });
      }

      const command = new GetObjectCommand({
        Bucket: BUCKET_NAME,
        Key: key
      });

      const downloadUrl = await getSignedUrl(s3, command, {
        expiresIn: URL_EXPIRES_SECONDS
      });

      return response(200, { downloadUrl });
    }

    // DELETE /photos?key=...
    if (method === "DELETE" && path === "/photos") {
      const key = String(query.key || "");

      if (!key.startsWith("albums/")) {
        return response(400, { error: "Invalid object key." });
      }

      await s3.send(new DeleteObjectCommand({
        Bucket: BUCKET_NAME,
        Key: key
      }));

      return response(200, { message: "Photo deleted." });
    }

    return response(404, { error: "Route not found." });
  } catch (error) {
    console.error(error);
    return response(500, {
      error: "Server error.",
      detail: error.message
    });
  }
};
