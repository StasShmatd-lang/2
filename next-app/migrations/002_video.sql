-- Optional 3-second looping video per guest (the photo column keeps its first frame).
ALTER TABLE photos ADD COLUMN IF NOT EXISTS video BYTEA;
ALTER TABLE photos ADD COLUMN IF NOT EXISTS video_type TEXT;
