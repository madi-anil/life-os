import { ALLOWED_IMAGE_FORMATS, MAX_IMAGE_BYTES } from '@life-os/shared';
import { AppError } from '../middleware/errors.js';
import {
  destroyCloudinaryImage,
  getCloudinaryImageResource,
  signCloudinaryParams,
} from './crypto.js';

export function assertCloudinaryConfigured(config) {
  if (!config.cloudinaryCloudName || !config.cloudinaryApiKey || !config.cloudinaryApiSecret) {
    throw new AppError(503, 'Image uploads are not configured yet');
  }
}

export function createCloudinaryUploadSignature(userId, config) {
  assertCloudinaryConfigured(config);

  const timestamp = Math.round(Date.now() / 1000);
  const folder = `life-os/${userId}`;
  const allowedFormats = ALLOWED_IMAGE_FORMATS.join(',');
  const signature = signCloudinaryParams(
    { timestamp, folder, allowed_formats: allowedFormats },
    config.cloudinaryApiSecret,
  );

  return {
    cloudName: config.cloudinaryCloudName,
    apiKey: config.cloudinaryApiKey,
    timestamp,
    folder,
    allowedFormats,
    signature,
    maxBytes: MAX_IMAGE_BYTES,
  };
}

export async function verifyUploadedAssetOrDelete(publicId, userId, config) {
  const requiredPrefix = `life-os/${userId}/`;
  if (!publicId || !publicId.startsWith(requiredPrefix) || publicId.includes('..')) {
    throw new AppError(403, 'Image does not belong to your account');
  }

  let resource;
  try {
    resource = await getCloudinaryImageResource(publicId, config);
  } catch {
    throw new AppError(502, 'Could not verify uploaded image right now');
  }
  if (!resource) {
    throw new AppError(404, 'Uploaded image was not found');
  }

  const format = String(resource.format || '').toLowerCase();
  const bytes = Number(resource.bytes);
  const validFormat = ALLOWED_IMAGE_FORMATS.includes(format);
  const validSize = Number.isFinite(bytes) && bytes > 0 && bytes <= MAX_IMAGE_BYTES;

  if (!validFormat || !validSize) {
    try {
      await destroyCloudinaryImage(publicId, config);
    } catch {
      // Still reject even if remote cleanup needs retry.
    }
    if (!validFormat) {
      throw new AppError(400, 'Only image files are allowed');
    }
    throw new AppError(400, 'Image exceeds 5 MB limit and was removed');
  }

  return {
    public_id: resource.public_id,
    secure_url: resource.secure_url,
    bytes,
    format,
  };
}
