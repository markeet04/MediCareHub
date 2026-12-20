-- CreateEnum
CREATE TYPE "ReportType" AS ENUM ('USER_STATISTICS', 'PATIENT_STATISTICS', 'APPOINTMENTS', 'LAB_ORDERS');

-- AlterEnum
ALTER TYPE "PatientSource" ADD VALUE 'LEGACY';

-- AlterTable
ALTER TABLE "audit_logs" ADD COLUMN     "legacy_id" INTEGER;

-- AlterTable
ALTER TABLE "lab_orders" ADD COLUMN     "claimed_at" TIMESTAMPTZ(3),
ADD COLUMN     "claimed_by_id" INTEGER,
ADD COLUMN     "legacy_id" INTEGER;

-- AlterTable
ALTER TABLE "notifications" ADD COLUMN     "legacy_id" INTEGER;

-- AlterTable
ALTER TABLE "patients" ADD COLUMN     "address" TEXT,
ADD COLUMN     "blood_group" TEXT;

-- AlterTable
ALTER TABLE "queue_tokens" ADD COLUMN     "legacy_appointment_id" INTEGER;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "legacy_id" INTEGER;

-- CreateTable
CREATE TABLE "encounters" (
    "id" SERIAL NOT NULL,
    "patient_id" INTEGER NOT NULL,
    "doctor_id" INTEGER NOT NULL,
    "token_id" INTEGER,
    "encounter_at" TIMESTAMPTZ(3) NOT NULL,
    "symptoms" TEXT,
    "notes" TEXT,
    "weight_kg" DECIMAL(5,1),
    "height_cm" DECIMAL(5,1),
    "bmi" DECIMAL(4,1),
    "pulse_bpm" SMALLINT,
    "blood_pressure" TEXT,
    "temperature_c" DECIMAL(4,1),
    "respiratory_rate" SMALLINT,
    "oxygen_sat_pct" DECIMAL(4,1),
    "ethnicity" TEXT,
    "smoking_status" TEXT,
    "total_cholesterol" DECIMAL(5,2),
    "hdl_cholesterol" DECIMAL(5,2),
    "diabetes_type" TEXT,
    "family_cvd_history" BOOLEAN,
    "on_bp_medication" BOOLEAN,
    "on_statin" BOOLEAN,
    "waist_cm" DECIMAL(5,1),
    "physical_activity" BOOLEAN,
    "eats_vegetables_daily" BOOLEAN,
    "high_blood_glucose_hx" BOOLEAN,
    "family_diabetes_history" BOOLEAN,
    "confusion" BOOLEAN,
    "blood_urea_mmol_per_l" DECIMAL(5,1),
    "legacy_id" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "encounters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "doctor_notes" (
    "id" SERIAL NOT NULL,
    "patient_id" INTEGER NOT NULL,
    "doctor_id" INTEGER NOT NULL,
    "token_id" INTEGER,
    "text" TEXT NOT NULL,
    "legacy_id" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "doctor_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reports" (
    "id" SERIAL NOT NULL,
    "type" "ReportType" NOT NULL,
    "label" TEXT,
    "start_date" DATE,
    "end_date" DATE,
    "file_key" TEXT,
    "created_by_id" INTEGER,
    "legacy_id" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "encounters_legacy_id_key" ON "encounters"("legacy_id");

-- CreateIndex
CREATE INDEX "encounters_patient_id_encounter_at_idx" ON "encounters"("patient_id", "encounter_at");

-- CreateIndex
CREATE INDEX "encounters_doctor_id_idx" ON "encounters"("doctor_id");

-- CreateIndex
CREATE UNIQUE INDEX "doctor_notes_legacy_id_key" ON "doctor_notes"("legacy_id");

-- CreateIndex
CREATE INDEX "doctor_notes_doctor_id_created_at_idx" ON "doctor_notes"("doctor_id", "created_at");

-- CreateIndex
CREATE INDEX "doctor_notes_patient_id_idx" ON "doctor_notes"("patient_id");

-- CreateIndex
CREATE UNIQUE INDEX "reports_legacy_id_key" ON "reports"("legacy_id");

-- CreateIndex
CREATE INDEX "reports_created_at_idx" ON "reports"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "audit_logs_legacy_id_key" ON "audit_logs"("legacy_id");

-- CreateIndex
CREATE UNIQUE INDEX "lab_orders_legacy_id_key" ON "lab_orders"("legacy_id");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_legacy_id_key" ON "notifications"("legacy_id");

-- CreateIndex
CREATE UNIQUE INDEX "queue_tokens_legacy_appointment_id_key" ON "queue_tokens"("legacy_appointment_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_legacy_id_key" ON "users"("legacy_id");

-- AddForeignKey
ALTER TABLE "lab_orders" ADD CONSTRAINT "lab_orders_claimed_by_id_fkey" FOREIGN KEY ("claimed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "encounters" ADD CONSTRAINT "encounters_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "encounters" ADD CONSTRAINT "encounters_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "encounters" ADD CONSTRAINT "encounters_token_id_fkey" FOREIGN KEY ("token_id") REFERENCES "queue_tokens"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doctor_notes" ADD CONSTRAINT "doctor_notes_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doctor_notes" ADD CONSTRAINT "doctor_notes_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doctor_notes" ADD CONSTRAINT "doctor_notes_token_id_fkey" FOREIGN KEY ("token_id") REFERENCES "queue_tokens"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

