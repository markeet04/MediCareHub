-- Gate scanning moves to reception and fault tickets to the administrator,
-- so the SECURITY and MAINTENANCE roles are removed. Existing accounts are
-- moved to the role that now does their work before the type is narrowed.
UPDATE "users" SET "role" = 'RECEPTIONIST' WHERE "role" = 'SECURITY';
UPDATE "users" SET "role" = 'ADMIN' WHERE "role" = 'MAINTENANCE';

-- AlterEnum
BEGIN;
CREATE TYPE "Role_new" AS ENUM ('ADMIN', 'MANAGER', 'RECEPTIONIST', 'NURSE', 'DOCTOR', 'LAB_TECH', 'PHARMACIST');
ALTER TABLE "users" ALTER COLUMN "role" TYPE "Role_new" USING ("role"::text::"Role_new");
ALTER TYPE "Role" RENAME TO "Role_old";
ALTER TYPE "Role_new" RENAME TO "Role";
DROP TYPE "public"."Role_old";
COMMIT;
