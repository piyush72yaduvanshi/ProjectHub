ALTER TABLE "project_reviews" ADD COLUMN "requestedById" UUID;
ALTER TABLE "project_reviews" ADD CONSTRAINT "project_reviews_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
