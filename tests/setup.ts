import "dotenv/config";

// Integration tests use a separate database so development data is never touched.
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5433/teachone_test";
process.env.DIRECT_URL = process.env.DATABASE_URL;
process.env.DISABLE_RATE_LIMIT = "true";
process.env.SMTP_HOST = "";
