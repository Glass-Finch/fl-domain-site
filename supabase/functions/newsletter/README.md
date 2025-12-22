# Newsletter Functions

See [`supabase/README.md`](../../README.md) for newsletter system documentation.

## Functions in this directory

- `send-newsletter` - Main send function via SendGrid
- `generate-newsletter-summary` - Gemini AI excerpt generation
- `preview-newsletter-content` - Server-side HTML processing
- `track-open` - Custom 1x1 pixel for open tracking
- `newsletter-webhook` - Handles SendGrid events (clicks, bounces)
- `process-notification-batches` - Batched notification emails
