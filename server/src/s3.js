import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadBucketCommand,
  CreateBucketCommand
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { config } from './config.js';

export const s3 = new S3Client({
  region: config.s3.region,
  endpoint: config.s3.endpoint,
  forcePathStyle: config.s3.forcePathStyle,
  credentials: {
    accessKeyId: config.s3.accessKey,
    secretAccessKey: config.s3.secretKey
  }
});

// Separate signer targeting public endpoint so browser PUT/GET URLs resolve externally
const s3Public = new S3Client({
  region: config.s3.region,
  endpoint: config.s3.publicEndpoint,
  forcePathStyle: config.s3.forcePathStyle,
  credentials: {
    accessKeyId: config.s3.accessKey,
    secretAccessKey: config.s3.secretKey
  }
});

export async function ensureBucket() {
  try {
    await s3.send(new HeadBucketCommand({ Bucket: config.s3.bucket }));
  } catch {
    await s3.send(new CreateBucketCommand({ Bucket: config.s3.bucket }));
  }
}

export async function presignPut({ key, mimeType, sizeBytes }) {
  const cmd = new PutObjectCommand({
    Bucket: config.s3.bucket,
    Key: key,
    ContentType: mimeType,
    ContentLength: sizeBytes
  });
  return getSignedUrl(s3Public, cmd, { expiresIn: 600 });
}

export async function presignGet({ key, downloadName }) {
  const params = {
    Bucket: config.s3.bucket,
    Key: key
  };
  if (downloadName) {
    const safeName = String(downloadName).replace(/["\r\n]/g, '_');
    params.ResponseContentDisposition = `attachment; filename*=UTF-8''${encodeURIComponent(safeName)}`;
  }
  return getSignedUrl(s3Public, new GetObjectCommand(params), { expiresIn: 900 });
}

export async function uploadBuffer({ key, body, contentType }) {
  await s3.send(new PutObjectCommand({
    Bucket: config.s3.bucket,
    Key: key,
    Body: body,
    ContentType: contentType
  }));
}

export async function getObjectBuffer(key) {
  const resp = await s3.send(new GetObjectCommand({
    Bucket: config.s3.bucket,
    Key: key
  }));
  const chunks = [];
  for await (const chunk of resp.Body) chunks.push(chunk);
  return Buffer.concat(chunks);
}

export async function deleteObject(key) {
  if (!key) return;
  try {
    await s3.send(new DeleteObjectCommand({
      Bucket: config.s3.bucket,
      Key: key
    }));
  } catch {}
}

export async function deleteObjects(keys) {
  const unique = [...new Set((keys || []).filter(Boolean))];
  await Promise.all(unique.map((k) => deleteObject(k)));
}
