-- CreateEnum
CREATE TYPE "LabOrderStatus" AS ENUM ('ORDERED', 'SAMPLE_COLLECTED', 'REPORT_READY', 'REVIEWED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ServiceCategory" AS ENUM ('CLINIC', 'DIAGNOSTIC', 'EMERGENCY', 'BLOOD_BANK', 'DIALYSIS', 'PHARMACY', 'OTHER');

-- CreateEnum
CREATE TYPE "HealthCardType" AS ENUM ('NONE', 'SEHAT_PUNJAB', 'SEHAT_KPK');

-- CreateEnum
CREATE TYPE "EligibilityStatus" AS ENUM ('UNKNOWN', 'ELIGIBLE', 'NOT_ELIGIBLE');

-- CreateEnum
CREATE TYPE "ClaimStatus" AS ENUM ('OPEN', 'DOCUMENTS_PENDING', 'SUBMITTED', 'APPROVED', 'REJECTED', 'PAID');

-- CreateEnum
CREATE TYPE "VisitorPassStatus" AS ENUM ('ACTIVE', 'REVOKED');

-- CreateEnum
CREATE TYPE "GateDirection" AS ENUM ('IN', 'OUT');

-- CreateEnum
CREATE TYPE "GateResult" AS ENUM ('ALLOWED', 'DENIED', 'PENDING_APPROVAL', 'EXCEPTION_APPROVED', 'EXCEPTION_REJECTED');

-- CreateEnum
CREATE TYPE "ProcedureType" AS ENUM ('NORMAL_DELIVERY', 'C_SECTION', 'PROCEDURE');

-- CreateEnum
CREATE TYPE "BillStatus" AS ENUM ('OPEN', 'FINALIZED');

-- CreateEnum
CREATE TYPE "BillItemCategory" AS ENUM ('PACKAGE', 'CONSULTANT_FEE', 'MEDICINE', 'TEST', 'ROOM', 'OTHER');

-- CreateEnum
CREATE TYPE "PrescriptionStatus" AS ENUM ('ISSUED', 'PARTIAL', 'DISPENSED');

-- CreateEnum
CREATE TYPE "StockReason" AS ENUM ('RESTOCK', 'DISPENSE', 'ADJUST');

-- CreateEnum
CREATE TYPE "FaultCategory" AS ENUM ('WATER', 'ELECTRICAL', 'FAN_AC', 'CLEANLINESS', 'PLUMBING', 'FURNITURE', 'OTHER');

-- CreateEnum
CREATE TYPE "FaultStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'FIXED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "Role" ADD VALUE 'LAB_TECH';
ALTER TYPE "Role" ADD VALUE 'PHARMACIST';
ALTER TYPE "Role" ADD VALUE 'SECURITY';
ALTER TYPE "Role" ADD VALUE 'MAINTENANCE';

-- AlterTable
ALTER TABLE "admissions" ADD COLUMN     "package_id" INTEGER;

-- AlterTable
ALTER TABLE "departments" ADD COLUMN     "max_visitors_per_patient" SMALLINT NOT NULL DEFAULT 2,
ADD COLUMN     "on_duty_doctor_id" INTEGER,
ADD COLUMN     "visiting_end_minute" SMALLINT,
ADD COLUMN     "visiting_start_minute" SMALLINT;

-- AlterTable
ALTER TABLE "patients" ADD COLUMN     "eligibility" "EligibilityStatus" NOT NULL DEFAULT 'UNKNOWN',
ADD COLUMN     "eligibility_checked_at" TIMESTAMPTZ(3),
ADD COLUMN     "eligibility_note" TEXT,
ADD COLUMN     "health_card" "HealthCardType" NOT NULL DEFAULT 'NONE',
ADD COLUMN     "health_card_number" TEXT;

-- AlterTable
ALTER TABLE "queue_tokens" ADD COLUMN     "fee_amount" DECIMAL(10,2),
ADD COLUMN     "fee_collected_at" TIMESTAMPTZ(3),
ADD COLUMN     "fee_waived" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "rescheduled_from_id" INTEGER;

-- CreateTable
CREATE TABLE "lab_orders" (
    "id" SERIAL NOT NULL,
    "patient_id" INTEGER NOT NULL,
    "token_id" INTEGER,
    "admission_id" INTEGER,
    "ordered_by_id" INTEGER NOT NULL,
    "assigned_doctor_id" INTEGER NOT NULL,
    "test_name" TEXT NOT NULL,
    "notes" TEXT,
    "status" "LabOrderStatus" NOT NULL DEFAULT 'ORDERED',
    "sample_collected_at" TIMESTAMPTZ(3),
    "result_text" TEXT,
    "report_file_key" TEXT,
    "report_file_name" TEXT,
    "report_mime" TEXT,
    "report_token" TEXT,
    "report_ready_at" TIMESTAMPTZ(3),
    "reported_by_id" INTEGER,
    "reviewed_at" TIMESTAMPTZ(3),
    "reassigned_at" TIMESTAMPTZ(3),
    "reassigned_from_id" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "lab_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "referrals" (
    "id" SERIAL NOT NULL,
    "patient_id" INTEGER NOT NULL,
    "token_id" INTEGER,
    "from_doctor_id" INTEGER NOT NULL,
    "to_department_id" INTEGER,
    "external_facility" TEXT,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "referrals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_items" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "category" "ServiceCategory" NOT NULL,
    "department_id" INTEGER,
    "description" TEXT,
    "location" TEXT,
    "timings" TEXT,
    "fee" DECIMAL(10,2),
    "phone" TEXT,
    "keywords" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "service_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "info_topics" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "info_topics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversations" (
    "phone" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'MENU',
    "context" JSONB NOT NULL DEFAULT '{}',
    "last_inbound_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "conversations_pkey" PRIMARY KEY ("phone")
);

-- CreateTable
CREATE TABLE "inbound_messages" (
    "id" SERIAL NOT NULL,
    "phone" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "provider_message_id" TEXT,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inbound_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feedback" (
    "id" SERIAL NOT NULL,
    "token_id" INTEGER NOT NULL,
    "patient_id" INTEGER NOT NULL,
    "doctor_id" INTEGER NOT NULL,
    "rating" SMALLINT,
    "comment" TEXT,
    "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responded_at" TIMESTAMPTZ(3),
    "review_invited_at" TIMESTAMPTZ(3),
    "flagged_at" TIMESTAMPTZ(3),
    "handled_by_id" INTEGER,
    "handled_at" TIMESTAMPTZ(3),
    "handling_note" TEXT,

    CONSTRAINT "feedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "visitor_passes" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "admission_id" INTEGER NOT NULL,
    "visitor_name" TEXT NOT NULL,
    "visitor_phone" TEXT NOT NULL,
    "visitor_cnic" TEXT,
    "relation" TEXT,
    "valid_until" TIMESTAMPTZ(3) NOT NULL,
    "status" "VisitorPassStatus" NOT NULL DEFAULT 'ACTIVE',
    "issued_by_id" INTEGER NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "visitor_passes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gate_events" (
    "id" SERIAL NOT NULL,
    "pass_id" INTEGER,
    "admission_id" INTEGER,
    "direction" "GateDirection" NOT NULL,
    "result" "GateResult" NOT NULL,
    "rule" TEXT NOT NULL,
    "reason" TEXT,
    "guard_id" INTEGER NOT NULL,
    "approver_id" INTEGER,
    "decided_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gate_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "health_claims" (
    "id" SERIAL NOT NULL,
    "admission_id" INTEGER NOT NULL,
    "patient_id" INTEGER NOT NULL,
    "card_type" "HealthCardType" NOT NULL,
    "claim_number" TEXT,
    "status" "ClaimStatus" NOT NULL DEFAULT 'OPEN',
    "amount" DECIMAL(12,2),
    "created_by_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "health_claims_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "claim_deadlines" (
    "id" SERIAL NOT NULL,
    "claim_id" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "due_at" TIMESTAMPTZ(3) NOT NULL,
    "remind_before_hours" INTEGER NOT NULL DEFAULT 24,
    "reminded_at" TIMESTAMPTZ(3),
    "completed_at" TIMESTAMPTZ(3),

    CONSTRAINT "claim_deadlines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "claim_checklist_items" (
    "id" SERIAL NOT NULL,
    "claim_id" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "done_at" TIMESTAMPTZ(3),

    CONSTRAINT "claim_checklist_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "care_packages" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "department_id" INTEGER,
    "price" DECIMAL(12,2) NOT NULL,
    "inclusions" TEXT[],
    "exclusions" TEXT[],
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "care_packages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "procedures" (
    "id" SERIAL NOT NULL,
    "admission_id" INTEGER NOT NULL,
    "type" "ProcedureType" NOT NULL,
    "description" TEXT,
    "consultant_id" INTEGER NOT NULL,
    "performed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attendance_logged_at" TIMESTAMPTZ(3),
    "attendance_logged_by_id" INTEGER,

    CONSTRAINT "procedures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bills" (
    "id" SERIAL NOT NULL,
    "admission_id" INTEGER NOT NULL,
    "status" "BillStatus" NOT NULL DEFAULT 'OPEN',
    "view_token" TEXT NOT NULL,
    "finalized_at" TIMESTAMPTZ(3),
    "sent_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bill_items" (
    "id" SERIAL NOT NULL,
    "bill_id" INTEGER NOT NULL,
    "category" "BillItemCategory" NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unit_price" DECIMAL(12,2) NOT NULL,
    "procedure_id" INTEGER,
    "added_by_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bill_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "medicines" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "generic" TEXT NOT NULL,
    "form" TEXT NOT NULL,
    "strength" TEXT,
    "stock" INTEGER NOT NULL DEFAULT 0,
    "reorder_level" INTEGER NOT NULL DEFAULT 20,
    "unit_price" DECIMAL(10,2),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "low_stock_notified_at" TIMESTAMPTZ(3),
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "medicines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prescriptions" (
    "id" SERIAL NOT NULL,
    "patient_id" INTEGER NOT NULL,
    "token_id" INTEGER,
    "admission_id" INTEGER,
    "doctor_id" INTEGER NOT NULL,
    "status" "PrescriptionStatus" NOT NULL DEFAULT 'ISSUED',
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dispensed_at" TIMESTAMPTZ(3),
    "dispensed_by_id" INTEGER,

    CONSTRAINT "prescriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prescription_items" (
    "id" SERIAL NOT NULL,
    "prescription_id" INTEGER NOT NULL,
    "medicine_id" INTEGER,
    "medicine_name" TEXT NOT NULL,
    "dose" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "in_stock_at_prescribing" BOOLEAN NOT NULL,
    "dispensed_qty" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "prescription_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_movements" (
    "id" SERIAL NOT NULL,
    "medicine_id" INTEGER NOT NULL,
    "change" INTEGER NOT NULL,
    "reason" "StockReason" NOT NULL,
    "ref_id" INTEGER,
    "by_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fault_tickets" (
    "id" SERIAL NOT NULL,
    "ticket_no" TEXT NOT NULL,
    "qr_location_id" INTEGER,
    "category" "FaultCategory" NOT NULL,
    "description" TEXT,
    "phone" TEXT,
    "status" "FaultStatus" NOT NULL DEFAULT 'OPEN',
    "assignee_id" INTEGER,
    "due_at" TIMESTAMPTZ(3) NOT NULL,
    "started_at" TIMESTAMPTZ(3),
    "fixed_at" TIMESTAMPTZ(3),
    "fix_note" TEXT,
    "escalated_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "fault_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "lab_orders_report_token_key" ON "lab_orders"("report_token");

-- CreateIndex
CREATE INDEX "lab_orders_assigned_doctor_id_status_idx" ON "lab_orders"("assigned_doctor_id", "status");

-- CreateIndex
CREATE INDEX "lab_orders_status_created_at_idx" ON "lab_orders"("status", "created_at");

-- CreateIndex
CREATE INDEX "lab_orders_patient_id_idx" ON "lab_orders"("patient_id");

-- CreateIndex
CREATE INDEX "referrals_from_doctor_id_created_at_idx" ON "referrals"("from_doctor_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "info_topics_key_key" ON "info_topics"("key");

-- CreateIndex
CREATE UNIQUE INDEX "inbound_messages_provider_message_id_key" ON "inbound_messages"("provider_message_id");

-- CreateIndex
CREATE INDEX "inbound_messages_phone_received_at_idx" ON "inbound_messages"("phone", "received_at");

-- CreateIndex
CREATE UNIQUE INDEX "feedback_token_id_key" ON "feedback"("token_id");

-- CreateIndex
CREATE INDEX "feedback_flagged_at_handled_at_idx" ON "feedback"("flagged_at", "handled_at");

-- CreateIndex
CREATE INDEX "feedback_doctor_id_responded_at_idx" ON "feedback"("doctor_id", "responded_at");

-- CreateIndex
CREATE UNIQUE INDEX "visitor_passes_code_key" ON "visitor_passes"("code");

-- CreateIndex
CREATE INDEX "visitor_passes_admission_id_idx" ON "visitor_passes"("admission_id");

-- CreateIndex
CREATE INDEX "gate_events_result_created_at_idx" ON "gate_events"("result", "created_at");

-- CreateIndex
CREATE INDEX "gate_events_admission_id_created_at_idx" ON "gate_events"("admission_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "health_claims_admission_id_key" ON "health_claims"("admission_id");

-- CreateIndex
CREATE INDEX "health_claims_status_idx" ON "health_claims"("status");

-- CreateIndex
CREATE INDEX "claim_deadlines_due_at_completed_at_idx" ON "claim_deadlines"("due_at", "completed_at");

-- CreateIndex
CREATE UNIQUE INDEX "bills_admission_id_key" ON "bills"("admission_id");

-- CreateIndex
CREATE UNIQUE INDEX "bills_view_token_key" ON "bills"("view_token");

-- CreateIndex
CREATE UNIQUE INDEX "medicines_name_key" ON "medicines"("name");

-- CreateIndex
CREATE INDEX "medicines_generic_idx" ON "medicines"("generic");

-- CreateIndex
CREATE INDEX "prescriptions_status_created_at_idx" ON "prescriptions"("status", "created_at");

-- CreateIndex
CREATE INDEX "stock_movements_medicine_id_created_at_idx" ON "stock_movements"("medicine_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "fault_tickets_ticket_no_key" ON "fault_tickets"("ticket_no");

-- CreateIndex
CREATE INDEX "fault_tickets_status_due_at_idx" ON "fault_tickets"("status", "due_at");

-- CreateIndex
CREATE UNIQUE INDEX "queue_tokens_rescheduled_from_id_key" ON "queue_tokens"("rescheduled_from_id");

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_on_duty_doctor_id_fkey" FOREIGN KEY ("on_duty_doctor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "queue_tokens" ADD CONSTRAINT "queue_tokens_rescheduled_from_id_fkey" FOREIGN KEY ("rescheduled_from_id") REFERENCES "queue_tokens"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admissions" ADD CONSTRAINT "admissions_package_id_fkey" FOREIGN KEY ("package_id") REFERENCES "care_packages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_orders" ADD CONSTRAINT "lab_orders_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_orders" ADD CONSTRAINT "lab_orders_token_id_fkey" FOREIGN KEY ("token_id") REFERENCES "queue_tokens"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_orders" ADD CONSTRAINT "lab_orders_admission_id_fkey" FOREIGN KEY ("admission_id") REFERENCES "admissions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_orders" ADD CONSTRAINT "lab_orders_ordered_by_id_fkey" FOREIGN KEY ("ordered_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_orders" ADD CONSTRAINT "lab_orders_assigned_doctor_id_fkey" FOREIGN KEY ("assigned_doctor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_orders" ADD CONSTRAINT "lab_orders_reported_by_id_fkey" FOREIGN KEY ("reported_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_token_id_fkey" FOREIGN KEY ("token_id") REFERENCES "queue_tokens"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_from_doctor_id_fkey" FOREIGN KEY ("from_doctor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_to_department_id_fkey" FOREIGN KEY ("to_department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_items" ADD CONSTRAINT "service_items_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_token_id_fkey" FOREIGN KEY ("token_id") REFERENCES "queue_tokens"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_handled_by_id_fkey" FOREIGN KEY ("handled_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visitor_passes" ADD CONSTRAINT "visitor_passes_admission_id_fkey" FOREIGN KEY ("admission_id") REFERENCES "admissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visitor_passes" ADD CONSTRAINT "visitor_passes_issued_by_id_fkey" FOREIGN KEY ("issued_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gate_events" ADD CONSTRAINT "gate_events_pass_id_fkey" FOREIGN KEY ("pass_id") REFERENCES "visitor_passes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gate_events" ADD CONSTRAINT "gate_events_admission_id_fkey" FOREIGN KEY ("admission_id") REFERENCES "admissions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gate_events" ADD CONSTRAINT "gate_events_guard_id_fkey" FOREIGN KEY ("guard_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gate_events" ADD CONSTRAINT "gate_events_approver_id_fkey" FOREIGN KEY ("approver_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "health_claims" ADD CONSTRAINT "health_claims_admission_id_fkey" FOREIGN KEY ("admission_id") REFERENCES "admissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "health_claims" ADD CONSTRAINT "health_claims_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "health_claims" ADD CONSTRAINT "health_claims_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "claim_deadlines" ADD CONSTRAINT "claim_deadlines_claim_id_fkey" FOREIGN KEY ("claim_id") REFERENCES "health_claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "claim_checklist_items" ADD CONSTRAINT "claim_checklist_items_claim_id_fkey" FOREIGN KEY ("claim_id") REFERENCES "health_claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "care_packages" ADD CONSTRAINT "care_packages_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "procedures" ADD CONSTRAINT "procedures_admission_id_fkey" FOREIGN KEY ("admission_id") REFERENCES "admissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "procedures" ADD CONSTRAINT "procedures_consultant_id_fkey" FOREIGN KEY ("consultant_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "procedures" ADD CONSTRAINT "procedures_attendance_logged_by_id_fkey" FOREIGN KEY ("attendance_logged_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bills" ADD CONSTRAINT "bills_admission_id_fkey" FOREIGN KEY ("admission_id") REFERENCES "admissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bill_items" ADD CONSTRAINT "bill_items_bill_id_fkey" FOREIGN KEY ("bill_id") REFERENCES "bills"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bill_items" ADD CONSTRAINT "bill_items_procedure_id_fkey" FOREIGN KEY ("procedure_id") REFERENCES "procedures"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bill_items" ADD CONSTRAINT "bill_items_added_by_id_fkey" FOREIGN KEY ("added_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_token_id_fkey" FOREIGN KEY ("token_id") REFERENCES "queue_tokens"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_admission_id_fkey" FOREIGN KEY ("admission_id") REFERENCES "admissions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_dispensed_by_id_fkey" FOREIGN KEY ("dispensed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescription_items" ADD CONSTRAINT "prescription_items_prescription_id_fkey" FOREIGN KEY ("prescription_id") REFERENCES "prescriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescription_items" ADD CONSTRAINT "prescription_items_medicine_id_fkey" FOREIGN KEY ("medicine_id") REFERENCES "medicines"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_medicine_id_fkey" FOREIGN KEY ("medicine_id") REFERENCES "medicines"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_by_id_fkey" FOREIGN KEY ("by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fault_tickets" ADD CONSTRAINT "fault_tickets_qr_location_id_fkey" FOREIGN KEY ("qr_location_id") REFERENCES "qr_locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fault_tickets" ADD CONSTRAINT "fault_tickets_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
