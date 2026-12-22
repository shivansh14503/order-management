-- Partners no longer enter a brand when ordering. Older orders keep theirs.
ALTER TABLE "Order" ALTER COLUMN "brandName" DROP NOT NULL;

-- Stored message templates stop mentioning the brand.
UPDATE "NotificationTemplate" SET "body" = replace("body", ' for {{brand}}. Total', '. Total') WHERE "body" LIKE '%{{brand}}%';
UPDATE "NotificationTemplate" SET "body" = replace("body", ' for {{brand}}, total', ', total') WHERE "body" LIKE '%{{brand}}%';
UPDATE "NotificationTemplate" SET "body" = replace(replace("body", ' for {{brand}}', ''), '{{brand}}', ''), "subject" = replace("subject", '{{brand}}', '') WHERE "body" LIKE '%{{brand}}%' OR "subject" LIKE '%{{brand}}%';
