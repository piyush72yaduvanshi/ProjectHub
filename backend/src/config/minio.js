import {
  S3Client, HeadBucketCommand, CreateBucketCommand, ListBucketsCommand,
  PutObjectCommand, GetObjectCommand, DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { env } from './env.js';

// S3-compatible adapter; keeps the existing storage boundary and MinIO deployments.
// Disable optional checksum modes for compatibility with S3-compatible servers;
// ProjectHub still calculates and persists the SHA-256 of every uploaded object.
export function createStorageAdapter(client) {
  return {
    async bucketExists(bucket) {
      try {
        await client.send(new HeadBucketCommand({ Bucket: bucket }));
        return true;
      } catch (error) {
        if (error?.$metadata?.httpStatusCode === 404 || error?.name === 'NoSuchBucket') return false;
        throw error;
      }
    },
    async makeBucket(bucket, region = 'us-east-1') {
      return client.send(new CreateBucketCommand({
        Bucket: bucket,
        ...(region !== 'us-east-1' ? { CreateBucketConfiguration: { LocationConstraint: region } } : {}),
      }));
    },
    async listBuckets() { return (await client.send(new ListBucketsCommand({}))).Buckets ?? []; },
    async putObject(bucket, key, buffer, size, metadata = {}) {
      if (!Buffer.isBuffer(buffer) || buffer.length !== size) throw new Error('Invalid storage body length');
      return client.send(new PutObjectCommand({
        Bucket: bucket, Key: key, Body: buffer, ContentLength: size,
        ContentType: metadata['Content-Type'] || 'application/octet-stream',
      }));
    },
    async getObject(bucket, key) {
      const { Body } = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      if (!Body || typeof Body.pipe !== 'function') throw new Error('Missing object stream');
      return Body;
    },
    async removeObject(bucket, key) {
      return client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    },
  };
}

const client = new S3Client({
  endpoint: `${env.MINIO_USE_SSL ? 'https' : 'http'}://${env.MINIO_ENDPOINT}:${env.MINIO_PORT}`,
  region: 'us-east-1', forcePathStyle: true,
  credentials: { accessKeyId: env.MINIO_ROOT_USER, secretAccessKey: env.MINIO_ROOT_PASSWORD },
  requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED',
});
export const minioClient = createStorageAdapter(client);

export const ensureBuckets = async () => {
  for (const bucket of [env.MINIO_BUCKET_DOCS, env.MINIO_BUCKET_ASSETS]) {
    if (!await minioClient.bucketExists(bucket)) {
      await minioClient.makeBucket(bucket, 'us-east-1');
      console.log(`Created storage bucket: ${bucket}`);
    }
  }
};
