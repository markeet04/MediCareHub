/**
 * Loads `.env` into process.env before any module is imported, so values read at
 * decoration time (e.g. queue rate limits) see the same configuration as ConfigModule.
 * Real environment variables always win over the file.
 */
try {
  process.loadEnvFile();
} catch {
  // No .env file (e.g. in production containers) — rely on the real environment.
}
