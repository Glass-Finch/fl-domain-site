#!/bin/bash

# Test the rotate-daily-quote Edge Function
# You can also call this manually to trigger a rotation

PROJECT_REF="qgyxffmvtnjgwdnrpvaz"
ANON_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFneXhmZm12dG5qZ3dkbnJwdmF6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTc0NTgyMzYsImV4cCI6MjA3MzAzNDIzNn0.2qfHYdLZq-MfgcMEZD7bJLuF8ofMvCue3loAVvXFS4U"
FUNCTION_URL="https://${PROJECT_REF}.supabase.co/functions/v1/rotate-daily-quote"

echo "🧪 Testing Edge Function: rotate-daily-quote"
echo "================================================"
echo "URL: ${FUNCTION_URL}"
echo ""

echo "Invoking function..."
echo ""

curl -L -X POST "${FUNCTION_URL}" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${ANON_KEY}" \
  --data '{}' \
  2>/dev/null | python3 -m json.tool

echo ""
echo ""
echo "================================================"
echo "✅ Test complete!"
echo ""
echo "Expected responses:"
echo "  - 'rotated': Quote was rotated successfully"
echo "  - 'skipped': Rotation not needed (< 24 hours)"
echo "  - 'error': Something went wrong (check function logs)"
echo ""
echo "View logs:"
echo "  https://supabase.com/dashboard/project/${PROJECT_REF}/functions/rotate-daily-quote/logs"
