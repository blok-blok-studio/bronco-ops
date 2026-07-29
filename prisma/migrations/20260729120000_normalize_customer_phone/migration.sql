-- Normalize existing US phone numbers to E.164 (+1XXXXXXXXXX) so customer
-- dedupe and inbound-SMS→job matching are exact string matches. Data-only and
-- idempotent; rows that don't look like a 10/11-digit US number are left
-- untouched (the app keeps them as display strings and skips real sends).

UPDATE "Customer"
SET "phone" = '+1' || regexp_replace("phone", '\D', '', 'g')
WHERE length(regexp_replace("phone", '\D', '', 'g')) = 10
  AND "phone" <> '+1' || regexp_replace("phone", '\D', '', 'g');

UPDATE "Customer"
SET "phone" = '+' || regexp_replace("phone", '\D', '', 'g')
WHERE length(regexp_replace("phone", '\D', '', 'g')) = 11
  AND regexp_replace("phone", '\D', '', 'g') LIKE '1%'
  AND "phone" <> '+' || regexp_replace("phone", '\D', '', 'g');
