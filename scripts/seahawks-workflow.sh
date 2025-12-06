#!/bin/bash
#
# Seahawks Post Generation - Step-by-Step Workflow
# Run individual steps or all together
#
# Usage:
#   ./scripts/seahawks-workflow.sh step-a          # Generate search terms
#   ./scripts/seahawks-workflow.sh step-b          # Search Tavily (requires step-a output)
#   ./scripts/seahawks-workflow.sh step-c          # Search GIPHY (optional)
#   ./scripts/seahawks-workflow.sh step-d          # Write post (requires step-a, step-b)
#   ./scripts/seahawks-workflow.sh step-e          # Save to Supabase (requires step-d)
#   ./scripts/seahawks-workflow.sh all             # Run all steps
#   ./scripts/seahawks-workflow.sh all --with-gifs # Run all steps with GIPHY
#

set -e

# API Keys
ANTHROPIC_KEY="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"
TAVILY_KEY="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"
GIPHY_KEY="adlAXl8etbdXD6NM13TqHcrIsBn7xWL2"
SUPABASE_URL="https://qgyxffmvtnjgwdnrpvaz.supabase.co"
SUPABASE_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFneXhmZm12dG5qZ3dkbnJwdmF6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTc0NTgyMzYsImV4cCI6MjA3MzAzNDIzNn0.2qfHYdLZq-MfgcMEZD7bJLuF8ofMvCue3loAVvXFS4U"

# Output directory
OUTDIR="/tmp/seahawks-workflow"
mkdir -p "$OUTDIR"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

print_step() {
    echo ""
    echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}"
    echo -e "${GREEN}STEP $1: $2${NC}"
    echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}"
    echo ""
}

print_output() {
    echo -e "${YELLOW}OUTPUT:${NC}"
}

#
# STEP A: Generate Search Terms with Claude
#
step_a() {
    print_step "A" "Generate Search Terms (Claude)"

    local SYSTEM_PROMPT='You are helping a Seahawks-hating blogger find something to write about. Generate 2-3 search terms for finding current Seattle Seahawks news.

Be creative and specific:
- Could be about the coach (Mike Macdonald), specific players (Geno Smith, DK Metcalf, etc.)
- Game analysis, season trajectory, playoff chances
- Division rivalry (vs 49ers, Cardinals, Rams)
- Betting angles, fantasy football impact

Respond in JSON format only:
{
    "search_terms": ["term 1", "term 2"],
    "post_style": "quick_take" | "full_rant" | "deep_analysis",
    "angle_hint": "Brief description of what angle to take"
}'

    local USER_PROMPT="Generate search terms for current Seahawks news. Today is $(date +%Y-%m-%d)."

    echo "Calling Claude API..."
    echo ""

    RESPONSE=$(curl -s -X POST "https://api.anthropic.com/v1/messages" \
        -H "Content-Type: application/json" \
        -H "x-api-key: $ANTHROPIC_KEY" \
        -H "anthropic-version: 2023-06-01" \
        -d "$(jq -n \
            --arg model "claude-sonnet-4-20250514" \
            --arg system "$SYSTEM_PROMPT" \
            --arg user "$USER_PROMPT" \
            '{
                model: $model,
                max_tokens: 500,
                temperature: 0.8,
                system: $system,
                messages: [{role: "user", content: $user}]
            }')")

    # Extract the text content
    TEXT=$(echo "$RESPONSE" | jq -r '.content[0].text')

    # Extract JSON from the response (handles markdown code blocks)
    JSON=$(echo "$TEXT" | grep -o '{[^}]*}' | head -1)

    print_output
    echo "$JSON" | jq .

    # Save for next step
    echo "$JSON" > "$OUTDIR/step-a-search-terms.json"
    echo ""
    echo -e "${GREEN}Saved to: $OUTDIR/step-a-search-terms.json${NC}"
}

#
# STEP B: Search Tavily
#
step_b() {
    print_step "B" "Search Tavily for News"

    if [ ! -f "$OUTDIR/step-a-search-terms.json" ]; then
        echo -e "${RED}Error: Run step-a first to generate search terms${NC}"
        exit 1
    fi

    # Read search terms from step A
    SEARCH_TERMS=$(cat "$OUTDIR/step-a-search-terms.json")
    TERM1=$(echo "$SEARCH_TERMS" | jq -r '.search_terms[0]')
    TERM2=$(echo "$SEARCH_TERMS" | jq -r '.search_terms[1] // empty')

    echo "Search term 1: $TERM1"
    [ -n "$TERM2" ] && echo "Search term 2: $TERM2"
    echo ""
    echo "Calling Tavily API..."
    echo ""

    # Search first term
    RESULTS1=$(curl -s -X POST "https://api.tavily.com/search" \
        -H "Content-Type: application/json" \
        -d "$(jq -n \
            --arg key "$TAVILY_KEY" \
            --arg query "$TERM1" \
            '{
                api_key: $key,
                query: $query,
                search_depth: "advanced",
                max_results: 3
            }')")

    # Search second term if exists
    if [ -n "$TERM2" ]; then
        RESULTS2=$(curl -s -X POST "https://api.tavily.com/search" \
            -H "Content-Type: application/json" \
            -d "$(jq -n \
                --arg key "$TAVILY_KEY" \
                --arg query "$TERM2" \
                '{
                    api_key: $key,
                    query: $query,
                    search_depth: "advanced",
                    max_results: 3
                }')")

        # Combine results
        COMBINED=$(jq -s '.[0].results + .[1].results | unique_by(.url)' <<< "$RESULTS1"$'\n'"$RESULTS2")
    else
        COMBINED=$(echo "$RESULTS1" | jq '.results')
    fi

    print_output
    echo "$COMBINED" | jq '.[0:5] | .[] | {title, url, content: .content[0:200]}'

    # Save full results
    echo "$COMBINED" > "$OUTDIR/step-b-tavily-results.json"
    echo ""
    echo -e "${GREEN}Saved to: $OUTDIR/step-b-tavily-results.json${NC}"
    echo "Total results: $(echo "$COMBINED" | jq 'length')"
}

#
# STEP C: Search GIPHY (Optional)
#
step_c() {
    print_step "C" "Search GIPHY for GIFs (Optional)"

    if [ ! -f "$OUTDIR/step-a-search-terms.json" ]; then
        echo -e "${RED}Error: Run step-a first to generate search terms${NC}"
        exit 1
    fi

    ANGLE=$(cat "$OUTDIR/step-a-search-terms.json" | jq -r '.angle_hint')
    QUERY="seahawks $(echo "$ANGLE" | cut -d' ' -f1-2)"

    echo "Search query: $QUERY"
    echo ""
    echo "Calling GIPHY API..."
    echo ""

    RESPONSE=$(curl -s "https://api.giphy.com/v1/gifs/search?api_key=$GIPHY_KEY&q=$(echo "$QUERY" | jq -sRr @uri)&limit=3&rating=pg-13")

    GIFS=$(echo "$RESPONSE" | jq '[.data[] | {title, url: .images.fixed_height.url}]')

    print_output
    echo "$GIFS" | jq .

    echo "$GIFS" > "$OUTDIR/step-c-gifs.json"
    echo ""
    echo -e "${GREEN}Saved to: $OUTDIR/step-c-gifs.json${NC}"
}

#
# STEP D: Write Post with Claude
#
step_d() {
    print_step "D" "Write Post (Claude)"

    if [ ! -f "$OUTDIR/step-a-search-terms.json" ] || [ ! -f "$OUTDIR/step-b-tavily-results.json" ]; then
        echo -e "${RED}Error: Run step-a and step-b first${NC}"
        exit 1
    fi

    SEARCH_TERMS=$(cat "$OUTDIR/step-a-search-terms.json")
    TAVILY_RESULTS=$(cat "$OUTDIR/step-b-tavily-results.json")

    # Check for GIFs (optional)
    GIF_CONTEXT=""
    if [ -f "$OUTDIR/step-c-gifs.json" ]; then
        GIFS=$(cat "$OUTDIR/step-c-gifs.json")
        if [ "$(echo "$GIFS" | jq 'length')" -gt 0 ]; then
            GIF_CONTEXT="

Available GIFs (use 0-2):
$(echo "$GIFS" | jq -r '.[] | "- \(.title): \(.url)"')"
        fi
    fi

    POST_STYLE=$(echo "$SEARCH_TERMS" | jq -r '.post_style')
    ANGLE=$(echo "$SEARCH_TERMS" | jq -r '.angle_hint')

    # Build news context
    NEWS_CONTEXT=$(echo "$TAVILY_RESULTS" | jq -r '.[0:3] | to_entries | .[] | "[Source \(.key + 1)] \(.value.title)\n\(.value.content[0:400])\nURL: \(.value.url)\n"')

    local SYSTEM_PROMPT='You are The 12th Man Hater. Die-hard NFC West fan. Fantasy football degenerate. Professional Seahawks antagonist since 2013.

Write as a passionate, knowledgeable football fan who genuinely despises the Seattle Seahawks.

Key traits:
- Deep knowledge of NFL stats, history, and strategy
- Particular hatred for the "12th Man" culture and noise complaints
- Enjoys when Seattle loses, especially divisional games
- References fantasy football and betting angles naturally
- Uses casual, conversational language with occasional profanity
- Can be sarcastic and biting, but backs up hot takes with stats
- Never neutral - always has a strong opinion

Guidelines:
- Write 300-600 words
- Use HTML formatting (<p>, <h2>, <strong>, <em>, <ul>, <li>)
- Include stats and facts from the news
- Strong opinions, not neutral reporting
- If GIFs provided, embed with: <img src="GIF_URL" alt="description" class="gif-embed">

Respond in JSON format only:
{
    "title": "Catchy title",
    "preview": "1-2 sentence preview (no HTML)",
    "content": "Full HTML content",
    "embedded_media": [{"type": "gif", "url": "...", "title": "..."}]
}'

    local USER_PROMPT="Write a ${POST_STYLE//_/ } about: $ANGLE

News context:
$NEWS_CONTEXT$GIF_CONTEXT"

    echo "Post style: $POST_STYLE"
    echo "Angle: $ANGLE"
    echo "News sources: $(echo "$TAVILY_RESULTS" | jq 'length')"
    [ -n "$GIF_CONTEXT" ] && echo "GIFs available: Yes"
    echo ""
    echo "Calling Claude API..."
    echo ""

    RESPONSE=$(curl -s -X POST "https://api.anthropic.com/v1/messages" \
        -H "Content-Type: application/json" \
        -H "x-api-key: $ANTHROPIC_KEY" \
        -H "anthropic-version: 2023-06-01" \
        -d "$(jq -n \
            --arg model "claude-sonnet-4-20250514" \
            --arg system "$SYSTEM_PROMPT" \
            --arg user "$USER_PROMPT" \
            '{
                model: $model,
                max_tokens: 3000,
                temperature: 0.8,
                system: $system,
                messages: [{role: "user", content: $user}]
            }')")

    TEXT=$(echo "$RESPONSE" | jq -r '.content[0].text')

    # Extract JSON
    JSON=$(echo "$TEXT" | sed 's/```json//g' | sed 's/```//g' | grep -o '{.*}' | head -1)

    # Try to parse, fallback to full text if needed
    if ! echo "$JSON" | jq . > /dev/null 2>&1; then
        # More aggressive JSON extraction
        JSON=$(echo "$TEXT" | python3 -c "import sys,re,json; m=re.search(r'\{.*\}', sys.stdin.read(), re.DOTALL); print(m.group() if m else '{}')" 2>/dev/null || echo '{}')
    fi

    print_output
    echo ""
    echo -e "${YELLOW}Title:${NC} $(echo "$JSON" | jq -r '.title')"
    echo ""
    echo -e "${YELLOW}Preview:${NC} $(echo "$JSON" | jq -r '.preview')"
    echo ""
    echo -e "${YELLOW}Content (first 500 chars):${NC}"
    echo "$JSON" | jq -r '.content' | head -c 500
    echo "..."
    echo ""
    echo -e "${YELLOW}Embedded media:${NC} $(echo "$JSON" | jq '.embedded_media | length') items"

    echo "$JSON" > "$OUTDIR/step-d-post.json"
    echo ""
    echo -e "${GREEN}Saved to: $OUTDIR/step-d-post.json${NC}"
}

#
# STEP E: Save to Supabase
#
step_e() {
    print_step "E" "Save to Supabase"

    if [ ! -f "$OUTDIR/step-d-post.json" ]; then
        echo -e "${RED}Error: Run step-d first to generate the post${NC}"
        exit 1
    fi

    POST=$(cat "$OUTDIR/step-d-post.json")
    SEARCH_TERMS=$(cat "$OUTDIR/step-a-search-terms.json")
    TAVILY_RESULTS=$(cat "$OUTDIR/step-b-tavily-results.json")

    TITLE=$(echo "$POST" | jq -r '.title')
    SLUG=$(echo "$TITLE" | tr '[:upper:]' '[:lower:]' | sed 's/[^a-z0-9 ]//g' | sed 's/ /-/g' | cut -c1-80)
    PREVIEW=$(echo "$POST" | jq -r '.preview')
    CONTENT=$(echo "$POST" | jq -r '.content')
    EMBEDDED=$(echo "$POST" | jq '.embedded_media')
    SOURCE_URLS=$(echo "$TAVILY_RESULTS" | jq '[.[].url]')

    echo "Title: $TITLE"
    echo "Slug: $SLUG"
    echo ""
    echo "Inserting into Supabase..."
    echo ""

    RESPONSE=$(curl -s -X POST "$SUPABASE_URL/rest/v1/seahawks_posts" \
        -H "apikey: $SUPABASE_KEY" \
        -H "Authorization: Bearer $SUPABASE_KEY" \
        -H "Content-Type: application/json" \
        -H "Prefer: return=representation" \
        -d "$(jq -n \
            --arg title "$TITLE" \
            --arg slug "$SLUG-$(date +%s)" \
            --arg preview "$PREVIEW" \
            --arg content "$CONTENT" \
            --argjson embedded "$EMBEDDED" \
            --argjson sources "$SOURCE_URLS" \
            --argjson metadata "$(echo "$SEARCH_TERMS" | jq '{search_terms: ., generated_at: now | todate}')" \
            '{
                title: $title,
                slug: $slug,
                preview: $preview,
                content: $content,
                featured_media: ($embedded[0] // null),
                embedded_media: $embedded,
                published_at: (now | todate),
                source_urls: $sources,
                generation_metadata: $metadata
            }')")

    print_output
    echo "$RESPONSE" | jq '{id, title, slug, published_at}'

    SAVED_ID=$(echo "$RESPONSE" | jq -r '.[0].id // .id // "unknown"')
    SAVED_SLUG=$(echo "$RESPONSE" | jq -r '.[0].slug // .slug // "unknown"')

    echo ""
    echo -e "${GREEN}Post saved!${NC}"
    echo "ID: $SAVED_ID"
    echo "View at: /seahawks/post.html?slug=$SAVED_SLUG"
}

#
# Run all steps
#
run_all() {
    WITH_GIFS="$1"

    step_a
    step_b
    [ "$WITH_GIFS" = "--with-gifs" ] && step_c
    step_d
    step_e

    echo ""
    echo -e "${GREEN}═══════════════════════════════════════════════════════════${NC}"
    echo -e "${GREEN}ALL STEPS COMPLETE!${NC}"
    echo -e "${GREEN}═══════════════════════════════════════════════════════════${NC}"
}

# Main
case "$1" in
    step-a) step_a ;;
    step-b) step_b ;;
    step-c) step_c ;;
    step-d) step_d ;;
    step-e) step_e ;;
    all) run_all "$2" ;;
    *)
        echo "Seahawks Post Generation Workflow"
        echo ""
        echo "Usage: $0 <command>"
        echo ""
        echo "Commands:"
        echo "  step-a          Generate search terms (Claude)"
        echo "  step-b          Search Tavily for news (requires step-a)"
        echo "  step-c          Search GIPHY for GIFs (optional)"
        echo "  step-d          Write post (Claude) (requires step-a, step-b)"
        echo "  step-e          Save to Supabase (requires step-d)"
        echo "  all             Run all steps A→E"
        echo "  all --with-gifs Run all steps with GIPHY"
        echo ""
        echo "Intermediate outputs saved to: /tmp/seahawks-workflow/"
        ;;
esac
