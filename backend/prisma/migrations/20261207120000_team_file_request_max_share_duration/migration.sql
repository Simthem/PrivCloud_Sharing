-- Lifetime the requester of a file request gives the files received.
ALTER TABLE "TeamFileRequest" ADD COLUMN "maxShareDuration" TEXT;
