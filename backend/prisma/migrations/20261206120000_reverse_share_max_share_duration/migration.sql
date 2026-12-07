-- Longest lifetime the owner of an upload link gives the shares made through it.
ALTER TABLE "ReverseShare" ADD COLUMN "maxShareDuration" TEXT;
