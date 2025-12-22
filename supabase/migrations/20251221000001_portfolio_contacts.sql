-- Portfolio contact form submissions table
CREATE TABLE IF NOT EXISTS portfolio_contacts (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT,
    message TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    -- Device info (for spam detection)
    ip_address TEXT,
    user_agent TEXT,
    referrer TEXT
);

-- RLS: Public can insert (submit form), only service role can read
ALTER TABLE portfolio_contacts ENABLE ROW LEVEL SECURITY;

-- Allow anonymous inserts (contact form submissions)
CREATE POLICY "Allow public inserts on portfolio_contacts"
    ON portfolio_contacts
    FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

-- Only service role can read (for admin/notification purposes)
-- No SELECT policy for anon = can't read submissions

-- Add config to app_settings for email recipients
INSERT INTO app_settings (setting_key, setting_value)
VALUES (
    'portfolio_contact_config',
    '{
        "recipients": ["makijurowski@gmail.com"],
        "from_name": "FrankLisk.com",
        "from_email": "contact@franklisk.com"
    }'::jsonb
)
ON CONFLICT (setting_key) DO NOTHING;
