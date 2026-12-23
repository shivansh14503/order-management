-- Product photo for the partner's fruit tiles (bundled /products/*.jpg or an https URL).
ALTER TABLE "Product" ADD COLUMN "imageUrl" TEXT;

-- Give the existing fruits the snobite.in pack shots bundled in public/products.
UPDATE "Product" SET "imageUrl" = '/products/' || lower("name") || '.jpg'
WHERE "imageUrl" IS NULL
  AND lower("name") IN ('apple', 'banana', 'mango', 'orange', 'pineapple', 'strawberry', 'kiwi', 'jackfruit');
UPDATE "Product" SET "imageUrl" = '/products/chatpata.jpg'
WHERE "imageUrl" IS NULL AND lower("name") LIKE 'chatpata%';
