import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

let client: S3Client | undefined;

function getStorageConfig() {
  const endpoint = process.env.S3_ENDPOINT_URL;
  const region = process.env.S3_REGION;
  const bucket = process.env.S3_BUCKET;
  const accessKeyId = process.env.S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
  if (!endpoint || !region || !bucket || !accessKeyId || !secretAccessKey) {
    throw new Error("Private file storage is not configured.");
  }
  return { endpoint, region, bucket, accessKeyId, secretAccessKey };
}

export async function createPrivateDownloadUrl(objectKey: string, fileName: string) {
  const config = getStorageConfig();
  client ??= new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    forcePathStyle: true,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
  });

  const safeName = fileName.replace(/[\r\n"\\]/g, "_").slice(0, 160);
  return getSignedUrl(client, new GetObjectCommand({
    Bucket: config.bucket,
    Key: objectKey,
    ResponseContentDisposition: `attachment; filename="${safeName}"`,
    ResponseCacheControl: "private, no-store",
  }), { expiresIn: 60 });
}
