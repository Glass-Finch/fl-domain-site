#!/bin/bash

# Supabase Edge Function Deployment Script
# This script helps deploy the rotate-daily-quote Edge Function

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

# Deploy the Edge Function
echo "📦 Deploying Edge Function: rotate-daily-quote"
echo ""

supabase functions deploy rotate-daily-quote

echo ""
echo "✅ Edge Function deployed successfully!"
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "📋 NEXT STEPS:"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "1. Create the rotation_history table:"
echo "   - Go to Supabase Dashboard → SQL Editor"
echo "   - Run the SQL from setup.sql (lines 95-129)"
echo ""
echo "2. Set up the hourly cron job:"
echo "   - Enable pg_cron extension: Database → Extensions"
echo "   - Run the cron SQL (see supabase/DEPLOYMENT.md)"
echo ""
echo "3. Test the function:"
echo "   supabase functions invoke rotate-daily-quote"
echo ""
echo "4. View logs:"
echo "   supabase functions logs rotate-daily-quote --follow"
echo ""
echo "See supabase/DEPLOYMENT.md for detailed instructions!"
echo ""
