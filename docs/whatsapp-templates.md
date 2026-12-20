# WhatsApp templates to submit

Generated from `packages/shared/src/templates.ts` — do not edit by hand; rerun `npx tsx scripts/export-whatsapp-templates.ts` in `apps/api`.

In WhatsApp Manager → **Message templates → Create template**: choose **Utility**, enter the **name** exactly as below, language **English**, paste the **body**, then fill the sample values in order. No header, footer or buttons.

## opd_token_issued

- **Category:** Utility · **Language:** English (en)

**Body** (paste as is):

```
Assalam-o-Alaikum {{1}}. Your token is #{{2}} with {{3}} on {{4}} (clinic starts {{5}}). Location: {{6}}. Estimated wait: {{7}}. We will message you when the doctor arrives and when your turn is near.
```

**Sample values:**

1. Ayesha Khan
2. 12
3. Dr. Sana Malik
4. Mon 19 Oct
5. 9:00 am
6. Block B, Basement, OPD Room 4
7. 35 min


## opd_doctor_late

- **Category:** Utility · **Language:** English (en)

**Body** (paste as is):

```
Dear {{1}}, {{2}} is running late today. If you have not left home yet, please wait — we will message you as soon as the doctor arrives.
```

**Sample values:**

1. Ayesha Khan
2. Dr. Sana Malik


## opd_doctor_arrived

- **Category:** Utility · **Language:** English (en)

**Body** (paste as is):

```
Dear {{1}}, {{2}} has arrived. You are token #{{3}}, estimated wait {{4}}. Please be at the clinic in time.
```

**Sample values:**

1. Ayesha Khan
2. Dr. Sana Malik
3. 12
4. 35 min


## opd_long_delay

- **Category:** Utility · **Language:** English (en)

**Body** (paste as is):

```
Dear {{1}}, we apologise: {{2}} is delayed by more than 2 hours. You may reschedule free of charge — reply to this message or call {{3}}. We are sorry for the inconvenience.
```

**Sample values:**

1. Ayesha Khan
2. Dr. Sana Malik
3. 042-111-000-111


## opd_near_turn

- **Category:** Utility · **Language:** English (en)

**Body** (paste as is):

```
Dear {{1}}, token #{{2}}: your turn is near ({{3}} patient(s) ahead of you). Please come to {{4}} now.
```

**Sample values:**

1. Ayesha Khan
2. 12
3. 2
4. Block B, Basement, OPD Room 4


## opd_your_turn

- **Category:** Utility · **Language:** English (en)

**Body** (paste as is):

```
Token #{{2}} — {{1}}, it is your turn. Please go to {{3}} now.
```

**Sample values:**

1. Ayesha Khan
2. 12
3. Block B, Basement, OPD Room 4


## ipd_attendant_update

- **Category:** Utility · **Language:** English (en)

**Body** (paste as is):

```
Dear {{1}}, update about {{2}}: {{3}} — Ward staff
```

**Sample values:**

1. Tariq Butt
2. Ayesha Khan
3. Baby girl delivered, 3.1 kg. Mother and baby are stable.


## ipd_call_attendant

- **Category:** Utility · **Language:** English (en)

**Body** (paste as is):

```
Dear {{1}}, you are requested for {{2}}. Please come to {{3}} as soon as possible.
```

**Sample values:**

1. Tariq Butt
2. Ayesha Khan
3. Gynae basement entrance


## complaint_received

- **Category:** Utility · **Language:** English (en)

**Body** (paste as is):

```
Thank you for your feedback. Your complaint number is {{1}}. It has been assigned to the responsible department and will be reviewed within {{2}} hours.
```

**Sample values:**

1. CMP-26-00012
2. 24


## complaint_resolved

- **Category:** Utility · **Language:** English (en)

**Body** (paste as is):

```
Your complaint {{1}} has been closed. Outcome: {{2}} Thank you for telling us.
```

**Sample values:**

1. CMP-26-00012
2. The washroom has been cleaned and restocked.


## lab_results_ready

- **Category:** Utility · **Language:** English (en)

**Body** (paste as is):

```
Dear {{1}}, your {{2}} report is ready. You can view it here: {{3}} — your doctor has also been informed.
```

**Sample values:**

1. Ayesha Khan
2. CBC
3. https://hospital.example/r/abc123


## lab_results_reassigned

- **Category:** Utility · **Language:** English (en)

**Body** (paste as is):

```
Dear {{1}}, {{2}} has left for the day. {{3}} will now review your test results and see you. Please wait at {{4}} until you are called.
```

**Sample values:**

1. Ayesha Khan
2. Dr. Sana Malik
3. Dr. Amina Qureshi
4. Block B, Basement, OPD Room 4


## ipd_visitor_pass

- **Category:** Utility · **Language:** English (en)

**Body** (paste as is):

```
Dear {{1}}, your visitor pass for {{2}} is ready (valid until {{3}}). Show this QR code at the gate: {{4}} The pass is for you only.
```

**Sample values:**

1. Waqas Malik
2. Ayesha Khan
3. 25 Oct, 8:00 pm
4. https://hospital.example/r/abc123


## opd_feedback_request

- **Category:** Utility · **Language:** English (en)

**Body** (paste as is):

```
Dear {{1}}, thank you for visiting {{2}} today. How was your visit? Please reply with a number from 1 (very poor) to 5 (excellent).
```

**Sample values:**

1. Ayesha Khan
2. Dr. Sana Malik


## opd_review_invite

- **Category:** Utility · **Language:** English (en)

**Body** (paste as is):

```
Thank you, {{1}}! We are glad your visit went well. Could you spare a minute to share it on Google? {{2}} Thank you!
```

**Sample values:**

1. Ayesha Khan
2. https://hospital.example/r/abc123


## sehat_claim_deadline

- **Category:** Utility · **Language:** English (en)

**Body** (paste as is):

```
Dear {{1}}, reminder for the Sehat card claim of {{2}}: {{3}} by {{4}}. Missing this deadline can cause the claim to be rejected.
```

**Sample values:**

1. Ayesha Khan
2. Ayesha Khan
3. Submit the discharge summary
4. 20 Oct, 5:00 pm


## ipd_package_info

- **Category:** Utility · **Language:** English (en)

**Body** (paste as is):

```
Dear {{1}}, the {{2}} package costs Rs {{3}}. What is included and excluded: {{4}} Reply here if you have questions.
```

**Sample values:**

1. Ayesha Khan
2. Normal delivery package
3. 45,000
4. https://hospital.example/r/abc123


## ipd_bill_ready

- **Category:** Utility · **Language:** English (en)

**Body** (paste as is):

```
Dear {{1}}, your itemised hospital bill is ready. Total: Rs {{2}}. See every item here: {{3}} Please contact the billing counter with any questions.
```

**Sample values:**

1. Ayesha Khan
2. 82,500
3. https://hospital.example/r/abc123


## opd_prescription_stock

- **Category:** Utility · **Language:** English (en)

**Body** (paste as is):

```
Dear {{1}}, your prescription from {{2}}. Available at the hospital pharmacy: {{3}}. Not in stock, please buy outside: {{4}}. Take this message to the pharmacy counter.
```

**Sample values:**

1. Ayesha Khan
2. Dr. Sana Malik
3. Panadol 500 mg × 10
4. Rocephin 1 g × 2


## fault_received

- **Category:** Utility · **Language:** English (en)

**Body** (paste as is):

```
Thank you for reporting this. Your maintenance ticket is {{1}}; our team aims to fix it within {{2}} hours.
```

**Sample values:**

1. CMP-26-00012
2. 24


## fault_fixed

- **Category:** Utility · **Language:** English (en)

**Body** (paste as is):

```
Maintenance ticket {{1}} has been fixed. Thank you for helping us keep the hospital in order.
```

**Sample values:**

1. CMP-26-00012

