import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PORT: z.coerce.number().default(5000),
  HOST: z.string().default("0.0.0.0"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),

  // MinIO Object Storage
  MINIO_ENDPOINT: z.string().default("localhost"),
  MINIO_PORT: z.coerce.number().default(9100),
  MINIO_USE_SSL: z
    .string()
    .default("false")
    .transform((val) => val === "true"),
  MINIO_ROOT_USER: z.string().default("projecthub_admin"),
  MINIO_ROOT_PASSWORD: z.string().default("projecthub_admin_secret"),
  MINIO_BUCKET_DOCS: z.string().default("projecthub-docs"),
  MINIO_BUCKET_ASSETS: z.string().default("projecthub-assets"),

  // Redis
  REDIS_URL: z.string().optional().default(""),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
  REDIS_HOST: z.string().default("localhost"),
  REDIS_PORT: z.coerce.number().default(6381),

  // JWT
  JWT_SECRET: z.string().min(16, "JWT_SECRET must be at least 16 chars"),
  JWT_EXPIRES_IN: z.string().default("7d"),

  // App URL (used in email links)
  APP_URL: z.string().default("http://localhost:5173"),

  // SMTP Email (optional in dev; required for live email delivery)
  SMTP_HOST: z.string().optional().default(""),
  SMTP_PORT: z.coerce.number().default(1025),
  SMTP_SECURE: z
    .string()
    .default("false")
    .transform((val) => val === "true"),
  SMTP_USER: z.string().optional().default(""),
  SMTP_PASS: z.string().optional().default(""),
  SMTP_FROM: z.string().default("ProjectHub <no-reply@projecthub.local>"),

  // Razorpay Payment Gateway (sandbox/live keys via env only)
  RAZORPAY_KEY_ID: z.string().optional().default(""),
  RAZORPAY_KEY_SECRET: z.string().optional().default(""),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().default(""),

  // Platform GST / Billing Identity
  PLATFORM_COMPANY_NAME: z.string().default("ProjectHub Technologies Pvt Ltd"),
  PLATFORM_GSTIN: z.string().default("27AABCP1234F1Z5"),
  PLATFORM_STATE_CODE: z.string().default("27"),
  GST_DEFAULT_RATE: z.coerce.number().default(18),

  // Security & Rate Limiting
  CORS_ORIGIN: z.string().default("http://localhost:5173,http://localhost:5174"),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
  RATE_LIMIT_AUTH_MAX: z.coerce.number().int().positive().default(30),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("❌ Invalid environment variables:", parsed.error.format());
  process.exit(1);
}

if (parsed.data.NODE_ENV === "production") {
  if (
    parsed.data.JWT_SECRET.includes("super_secret_jwt_key_projecthub") ||
    parsed.data.JWT_SECRET.length < 32 || parsed.data.JWT_SECRET.includes("REPLACE_WITH")
  ) {
    console.error("❌ Production requires a strong, unique JWT_SECRET (min 32 chars)");
    process.exit(1);
  }
  if (parsed.data.MINIO_ROOT_PASSWORD === "projecthub_admin_secret" || parsed.data.MINIO_ROOT_PASSWORD.length<16 || parsed.data.MINIO_ROOT_PASSWORD.includes("REPLACE_WITH")) {
    console.error("❌ Production must not use default MINIO_ROOT_PASSWORD");
    process.exit(1);
  }
  const fail=(message)=>{console.error(message);process.exit(1)};
  const httpsOrigin=value=>{try{const url=new URL(value);return url.protocol==='https:'&&url.origin===value&&!url.username&&!url.password}catch{return false}};
  if(!httpsOrigin(parsed.data.APP_URL)||!parsed.data.CORS_ORIGIN.split(',').every(v=>httpsOrigin(v.trim())))
    fail('Production requires explicit HTTPS origins for APP_URL and CORS_ORIGIN');
  try{
    const redis=new URL(parsed.data.REDIS_URL);
    if(!['redis:','rediss:'].includes(redis.protocol)||!redis.password||redis.password.includes('REPLACE_WITH'))throw Error();
  }catch{fail('Production requires authenticated REDIS_URL (rediss:// recommended over remote networks)')}
  try{
    const database=new URL(parsed.data.DATABASE_URL);
    if(!['postgres:','postgresql:'].includes(database.protocol)||!database.password||database.password==='projecthub_secret_password'||database.href.includes('REPLACE_WITH'))throw Error();
  }catch{fail('Production requires a non-default authenticated DATABASE_URL')}
}

export const env = parsed.data;
