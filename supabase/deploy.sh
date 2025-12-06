#!/bin/bash

# Supabase Edge Function Deployment Script
# Deploys all edge functions for the fl-domain-site project

set -e  # Exit on error

echo "🚀 Supabase Edge Function Deployment"
echo "===================================="
echo ""

# Check if Supabase CLI is installed
if ! command -v supabase &> /dev/null; then
    echo "❌ Supabase CLI not found. Installing..."
    brew install supabase/tap/supabase
    echo "✅ Supabase CLI installed"
else
    echo "✅ Supabase CLI found (version: $(supabase --version))"
fi

echo ""

# Check if logged in
if ! supabase projects list &> /dev/null; then
    echo "⚠️  Not logged in to Supabase"
    echo ""
    echo "Please run the following command in your terminal:"
    echo "  supabase login"
    echo ""
    echo "This will open your browser for authentication."
    echo "After logging in, run this script again."
    exit 1
fi

echo "✅ Logged in to Supabase"
echo ""

# Check if project is linked
if [ ! -f ".supabase/config.toml" ]; then
    echo "⚠️  Project not linked"
    echo ""
    echo "Please run the following command:"
    echo "  supabase link --project-ref <your-project-ref>"
    echo ""
    echo "Find your project-ref at:"
    echo "  https://supabase.com/dashboard"
    echo "  Settings → General → Reference ID"
    echo ""
    exit 1
fi

echo "✅ Project linked"
echo ""

# Deploy Edge Functions
echo "📦 Deploying Edge Functions..."
echo ""

echo "  → rotate-daily-quote"
supabase functions deploy rotate-daily-quote

echo "  → sync-wordpress-posts"
supabase functions deploy sync-wordpress-posts

echo "  → sync-wordpress-comments"
supabase functions deploy sync-wordpress-comments

echo "  → generate-seahawks-post"
supabase functions deploy generate-seahawks-post

echo ""
echo "✅ All Edge Functions deployed successfully!"
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "📋 REQUIRED API KEYS FOR generate-seahawks-post:"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "Set these secrets in Supabase Dashboard → Edge Functions → Secrets:"
echo ""
echo "  ANTHROPIC_API_KEY    - Get from: https://console.anthropic.com/"
echo "  TAVILY_API_KEY       - Get from: https://tavily.com/"
echo "  GIPHY_API_KEY        - Get from: https://developers.giphy.com/"
echo ""
echo "Or via CLI:"
echo "  supabase secrets set ANTHROPIC_API_KEY=sk-ant-..."
echo "  supabase secrets set TAVILY_API_KEY=tvly-..."
echo "  supabase secrets set GIPHY_API_KEY=..."
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "📋 TESTING:"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "Test Seahawks post generation:"
echo "  supabase functions invoke generate-seahawks-post"
echo ""
echo "Force generate (skip timing check):"
echo "  curl -X POST 'https://<project>.supabase.co/functions/v1/generate-seahawks-post?force=true'"
echo ""
echo "View logs:"
echo "  supabase functions logs generate-seahawks-post --follow"
echo ""
