-- Trigger to increment opens count on newsletter_sends when a new open is recorded
-- This keeps the denormalized count in sync with newsletter_opens table

CREATE OR REPLACE FUNCTION increment_newsletter_opens_count()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE newsletter_sends
    SET opens = opens + 1
    WHERE id = NEW.send_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Drop existing trigger if it exists (safe to run multiple times)
DROP TRIGGER IF EXISTS on_newsletter_open_insert ON newsletter_opens;

-- Create trigger for new opens
CREATE TRIGGER on_newsletter_open_insert
    AFTER INSERT ON newsletter_opens
    FOR EACH ROW
    EXECUTE FUNCTION increment_newsletter_opens_count();

-- Backfill: Update existing sends with correct open counts
UPDATE newsletter_sends ns
SET opens = (
    SELECT COUNT(*)
    FROM newsletter_opens no
    WHERE no.send_id = ns.id
)
WHERE EXISTS (
    SELECT 1 FROM newsletter_opens no WHERE no.send_id = ns.id
);
