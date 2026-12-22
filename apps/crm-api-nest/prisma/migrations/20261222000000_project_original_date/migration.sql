-- The date printed on an imported job's papers. NULL for jobs opened in the CRM
-- itself: created_at already says when those began.
ALTER TABLE "Project" ADD COLUMN "original_date" DATE;
