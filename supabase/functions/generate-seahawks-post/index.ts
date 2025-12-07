/**
 * Generate Seahawks Post Edge Function
 *
 * Multi-step Claude pipeline:
 * 1. Generate search terms for Tavily (with character context)
 * 2. Fetch news via Tavily
 * 3. Write post with Claude using gathered context
 * 4. Review post for quality (retry if failed)
 * 5. (20% of posts) Select GIF based on actual post content, inject into post
 * 6. Generate snarky image caption
 * 7. Save to Supabase
 *
 * Configuration loaded from app_settings table (key: 'sports_blog_config')
 * Trigger: Manual invocation or cron
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3'

// CORS headers (same pattern as other edge functions)
const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// Helper: Get next category from database (data-driven selection based on deficit)
async function getNextCategory(supabase: any, lastCategory?: string): Promise<string> {
    const { data, error } = await supabase.rpc('pick_next_category', { last_cat: lastCategory || null })
    if (error || !data) {
        console.warn('DB category selection failed, defaulting to seahawks_news:', error?.message)
        return 'seahawks_news'
    }
    return data
}

// Generation defaults - only used for numeric fields if DB config is incomplete
// All prompts and text config must come from database (app_settings table, key 'sports_blog_config')
const GENERATION_DEFAULTS = {
    model: 'claude-sonnet-4-20250514',
    maxTokens: 3000,
    temperature: 0.75,
    minHoursBetweenPosts: 6,
    tavilyMaxResults: 3
}

// Types
interface BlogConfig {
    persona: {
        name: string
        writerPrompt: string      // Simple Roger invocation for draftPost
        editorPrompt: string      // Gestalt + samples for formatPost
        topicMix: string          // Used in generateSearchTerms
        qaRubric: string          // Strict rules for reviewPost
        gifInstructions: string   // Used in suggestGifQuery
        avoidance?: {             // Used in formatPost (editor)
            stageDirections: string[]
            aiPhrases: string[]
            recentJokes: string[]
            recentMetaphors: string[]
        }
    }
    generation: {
        model: string
        maxTokens: number
        temperature: number
        minHoursBetweenPosts: number
        tavilyMaxResults: number
    }
}

interface TavilyResult {
    title: string
    url: string
    content: string
    published_date?: string
    score: number
}

interface TavilySearchResult {
    results: TavilyResult[]
    images: string[]  // Images at response level (not per-result)
}

interface SearchTerms {
    search_terms: string[]
    post_style: 'quick_take' | 'full_rant' | 'deep_analysis'
    angle_hint: string
    category: string  // The content category that was selected
}

interface GeneratedPost {
    title: string
    preview: string
    content: string
    topic_summary: string  // Brief 1-line summary for deduplication
    sign_off: string       // The creative sign-off used (for tracking/avoiding repetition)
    embedded_media: Array<{ type: string; url: string; title?: string }>
}

interface ReviewResult {
    passed: boolean
    issues: string[]
    fix_suggestions: string[]
}

// Helper: Fetch config from database
// FAILS FAST if database unavailable or config missing - prompts must come from DB, not hardcoded
async function fetchConfig(supabase: any): Promise<BlogConfig> {
    const { data, error } = await supabase
        .from('app_settings')
        .select('setting_value')
        .eq('setting_key', 'sports_blog_config')
        .single()

    if (error || !data) {
        throw new Error(`Database config unavailable: ${error?.message || 'No data returned'}. Check app_settings table.`)
    }

    const config = data.setting_value?.seahawks
    if (!config?.persona) {
        throw new Error('No seahawks.persona config in database. Update app_settings with sports_blog_config.')
    }

    // Validate required persona fields
    const requiredFields = ['writerPrompt', 'editorPrompt', 'topicMix', 'qaRubric', 'gifInstructions']
    const missing = requiredFields.filter(f => !config.persona[f])
    if (missing.length > 0) {
        throw new Error(`Missing required persona fields in config: ${missing.join(', ')}`)
    }

    // Return config - all prompts come from database
    return {
        persona: {
            name: config.persona.name || 'Maqqi',
            writerPrompt: config.persona.writerPrompt,
            editorPrompt: config.persona.editorPrompt,
            topicMix: config.persona.topicMix,
            qaRubric: config.persona.qaRubric,
            gifInstructions: config.persona.gifInstructions,
            avoidance: config.persona.avoidance || undefined
        },
        generation: {
            model: config.generation?.model || GENERATION_DEFAULTS.model,
            maxTokens: config.generation?.maxTokens || GENERATION_DEFAULTS.maxTokens,
            temperature: config.generation?.temperature || GENERATION_DEFAULTS.temperature,
            minHoursBetweenPosts: config.generation?.minHoursBetweenPosts || GENERATION_DEFAULTS.minHoursBetweenPosts,
            tavilyMaxResults: config.generation?.tavilyMaxResults || GENERATION_DEFAULTS.tavilyMaxResults
        }
    }
}

// Helper: Generate URL-friendly slug
function generateSlug(title: string): string {
    return title
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .substring(0, 80)
}

// Helper: Call Claude API
async function callClaude(
    apiKey: string,
    systemPrompt: string,
    userPrompt: string,
    config: BlogConfig,
    maxTokens?: number
): Promise<string> {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
            model: config.generation.model,
            max_tokens: maxTokens || config.generation.maxTokens,
            temperature: config.generation.temperature,
            system: systemPrompt,
            messages: [{ role: 'user', content: userPrompt }]
        })
    })

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`Claude API error: ${response.status} - ${error}`)
    }

    const data = await response.json()
    return data.content[0].text
}

// Helper: Call Gemini API (for A/B testing)
async function callGemini(
    apiKey: string,
    systemPrompt: string,
    userPrompt: string,
    temperature: number = 0.75,
    maxTokens: number = 3000
): Promise<string> {
    const response = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-3-pro-preview:generateContent',
        {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': apiKey
            },
            body: JSON.stringify({
                system_instruction: {
                    parts: [{ text: systemPrompt }]
                },
                contents: [
                    {
                        parts: [{ text: userPrompt }]
                    }
                ],
                generationConfig: {
                    temperature: temperature,
                    maxOutputTokens: maxTokens
                }
            })
        }
    )

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`Gemini API error: ${response.status} - ${error}`)
    }

    const data = await response.json()

    // Debug: log the response structure
    console.log('Gemini API response:', JSON.stringify(data, null, 2).substring(0, 500))

    // Handle various response structures
    if (!data.candidates || data.candidates.length === 0) {
        throw new Error(`Gemini returned no candidates: ${JSON.stringify(data)}`)
    }

    const candidate = data.candidates[0]
    if (!candidate.content || !candidate.content.parts || candidate.content.parts.length === 0) {
        throw new Error(`Gemini candidate has no content: ${JSON.stringify(candidate)}`)
    }

    return candidate.content.parts[0].text
}

// Helper: Search Tavily with optional domain filtering
async function searchTavily(apiKey: string, query: string, maxResults: number, domains?: string[]): Promise<TavilySearchResult> {
    const requestBody: Record<string, any> = {
        api_key: apiKey,
        query: query,
        search_depth: 'advanced',
        max_results: maxResults,
        include_answer: false,
        include_images: true  // Get article images for featured_media
    }

    // Add domain filtering if provided
    if (domains && domains.length > 0) {
        requestBody.include_domains = domains
    }

    const response = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
    })

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`Tavily API error: ${response.status} - ${error}`)
    }

    const data = await response.json()
    return {
        results: data.results || [],
        images: data.images || []  // Capture images from response level
    }
}

// Helper: Search GIPHY
async function searchGiphy(apiKey: string, query: string, limit: number = 3): Promise<Array<{ url: string; title: string }>> {
    const url = new URL('https://api.giphy.com/v1/gifs/search')
    url.searchParams.set('api_key', apiKey)
    url.searchParams.set('q', query)
    url.searchParams.set('limit', String(limit))
    url.searchParams.set('rating', 'pg-13')

    const response = await fetch(url.toString())

    if (!response.ok) {
        console.warn(`GIPHY API error: ${response.status}`)
        return []
    }

    const data = await response.json()
    return (data.data || []).map((g: any) => ({
        url: g.images?.fixed_height?.url || g.url,
        title: g.title
    }))
}

// Helper: Ask Claude for a reaction GIF search term (NOW based on actual post content)
async function suggestGifQuery(
    apiKey: string,
    postContent: string,
    postTitle: string,
    config: BlogConfig
): Promise<string> {
    // Character context for consistent voice
    const characterContext = `Roger is a chaos goblin disguised as a woman sports blogger (Maqqi).
He hates the Seahawks with theatrical passion, loves betting disasters,
and turns everything into personal drama. He's petty, vindicated, and
always the victim of the universe's cruelty.`

    const systemPrompt = `${characterContext}

You're picking a reaction GIF for Roger's blog post. The GIF should capture
Roger's dramatic reaction to what he just wrote.

${config.persona.gifInstructions}

Think about the MOOD, not the topic:
- Smug vindication ("I TOLD you so")
- Theatrical devastation ("My life is ruined")
- Villainous delight ("Excellent, everything is falling apart")
- Eye-roll energy ("Can you BELIEVE these people")

Return ONLY the search term, nothing else.`

    // Extract a representative snippet from the post (first 500 chars)
    const snippet = postContent.replace(/<[^>]+>/g, ' ').substring(0, 500)

    const userPrompt = `Post title: "${postTitle}"

Post content excerpt:
"${snippet}"

What GIF captures Roger's reaction to writing this?`

    const response = await callClaude(apiKey, systemPrompt, userPrompt, config, 100)
    return response.trim().replace(/['"]/g, '')
}

// Helper: Extract best punchline moment from post for GIF placement
function findBestGifMoment(content: string): { position: number; context: string } {
    // Look for strong punchline indicators
    const punchlinePatterns = [
        /\.\s*<\/p>\s*<p>/g,  // Paragraph breaks (good GIF spots)
        /[.!?]\s+(?=[A-Z])/g,  // Sentence boundaries
    ]

    // Find all paragraph breaks
    const paragraphs = content.split(/<\/p>\s*<p>/i)

    // Best spot is usually after the 2nd or 3rd paragraph (middle of the post)
    if (paragraphs.length >= 3) {
        // Find position after 2nd paragraph
        const firstTwoParagraphs = paragraphs.slice(0, 2).join('</p><p>')
        return {
            position: firstTwoParagraphs.length + 4, // +4 for </p>
            context: paragraphs[1]?.substring(0, 100) || ''
        }
    }

    // Fallback: middle of content
    return {
        position: Math.floor(content.length / 2),
        context: ''
    }
}

// Helper: Inject GIF into post content at the best moment
function injectGifIntoPost(
    post: GeneratedPost,
    gif: { url: string; title: string }
): GeneratedPost {
    const { position } = findBestGifMoment(post.content)

    // Create GIF HTML with dramatic caption
    const gifHtml = `</p>

<p class="gif-moment"><img src="${gif.url}" alt="${gif.title}" class="gif-embed"></p>

<p>`

    // Find the nearest </p><p> boundary to insert
    const beforePosition = post.content.substring(0, position)
    const afterPosition = post.content.substring(position)

    // Find the last </p> before our position
    const lastParagraphEnd = beforePosition.lastIndexOf('</p>')

    let newContent: string
    if (lastParagraphEnd > 0) {
        // Insert after the paragraph end
        newContent = post.content.substring(0, lastParagraphEnd + 4) +
            `\n\n<p class="gif-moment"><img src="${gif.url}" alt="${gif.title}" class="gif-embed"></p>\n\n` +
            post.content.substring(lastParagraphEnd + 4)
    } else {
        // Fallback: append before last paragraph
        const lastParagraphStart = post.content.lastIndexOf('<p>')
        if (lastParagraphStart > 0) {
            newContent = post.content.substring(0, lastParagraphStart) +
                `<p class="gif-moment"><img src="${gif.url}" alt="${gif.title}" class="gif-embed"></p>\n\n` +
                post.content.substring(lastParagraphStart)
        } else {
            // Last resort: append at end
            newContent = post.content + `\n\n<p class="gif-moment"><img src="${gif.url}" alt="${gif.title}" class="gif-embed"></p>`
        }
    }

    return {
        ...post,
        content: newContent,
        embedded_media: [...(post.embedded_media || []), { type: 'gif', url: gif.url, title: gif.title }]
    }
}

// Helper: Generate a snarky image caption
async function generateImageCaption(
    apiKey: string,
    postTitle: string,
    postAngle: string,
    sourceTitle: string,
    config: BlogConfig
): Promise<string> {
    // Character context for consistent voice
    const characterContext = `Roger is a chaos goblin disguised as a woman sports blogger (Maqqi).
He's dramatic, petty, and turns everything into personal victimization.
His humor is absurdist, over-the-top, and always slightly unhinged.`

    const systemPrompt = `${characterContext}

Write a snarky, funny caption for a blog image.
- Under 15 words
- Tied to post content
- Roger's voice (dramatic, petty, absurdist, victim energy)
- NOT descriptive, IS funny
- The caption should sound like Roger's internal monologue
- Return ONLY the caption, nothing else

Examples:
- "Geno contemplating his career choices and my fantasy lineup simultaneously"
- "This image costs less than my last parlay"
- "The face of a man who knows he's about to disappoint 40,000 people"
- "Me? Bitter? I prefer the term 'emotionally invested'"
- "Pete Carroll's ghost haunting the sidelines again"
- "Proof that the universe is personally targeting me"
- "This is fine. Everything is fine. *sips wine*"`

    const userPrompt = `Post: "${postTitle}"
Angle: ${postAngle}
Image from: ${sourceTitle}`

    const response = await callClaude(apiKey, systemPrompt, userPrompt, config, 50)
    return response.trim().replace(/['"]/g, '')
}

// Extended type for QA response (can make minor edits or bounce back)
interface QAResponse extends ReviewResult {
    needs_rewrite: boolean
    rewrite_feedback: string[]
    edited_content?: string  // If QA made minor fixes (≤10%)
    edited_title?: string
    edited_preview?: string
}

// STEP 3: QA - strict ruleset, can make minor edits (≤10%) or bounce back
// Least creative step - enforces rules, catches problems
async function reviewPost(
    apiKey: string,
    post: GeneratedPost,
    hasGif: boolean,
    config: BlogConfig
): Promise<QAResponse> {
    // QA rubric from database config + behavior instructions
    const systemPrompt = `You are QA for Maqqi's blog. STRICT RULESET. Least creative step.

${config.persona.qaRubric}

=== ADDITIONAL HARD RULES ===
1. NO IDENTIFYING DETAILS:
   - No specific island names (Vashon, Bainbridge) - only "the island"
   - No real names of people (only Maqqi, Roger references ok)

=== YOUR JOB ===
- If you find MINOR issues (≤10% of content needs fixing): fix them yourself, set passed: true
- If you find MAJOR issues (>10% needs changing): set needs_rewrite: true with specific feedback
- Be strict about the rules but don't nitpick the voice (editor handles that)

Return JSON only:
{
    "passed": true/false,
    "needs_rewrite": false,
    "rewrite_feedback": [],
    "issues": ["list of rule violations found"],
    "fix_suggestions": ["specific fixes if not auto-fixing"],
    "edited_content": "...(only if you made minor fixes)...",
    "edited_title": "...(only if title needed fixing)...",
    "edited_preview": "...(only if preview needed fixing)..."
}`

    const userPrompt = `QA check this post:

TITLE: ${post.title}

PREVIEW: ${post.preview}

CONTENT:
${post.content}

SIGN-OFF: ${post.sign_off}

HAS GIF: ${hasGif ? 'Yes' : 'No'}

Check against the strict ruleset. Fix minor issues yourself, or bounce back if major problems.`

    const response = await callClaude(apiKey, systemPrompt, userPrompt, config, 3000)

    try {
        const jsonMatch = response.match(/\{[\s\S]*\}/)
        if (!jsonMatch) throw new Error('No JSON found')
        const parsed = JSON.parse(jsonMatch[0])

        // Ensure required fields
        if (parsed.needs_rewrite === undefined) parsed.needs_rewrite = false
        if (!parsed.rewrite_feedback) parsed.rewrite_feedback = []
        if (!parsed.issues) parsed.issues = []
        if (!parsed.fix_suggestions) parsed.fix_suggestions = []

        return parsed as QAResponse
    } catch {
        console.error('Failed to parse QA response:', response)
        // Default to passing if we can't parse
        return { passed: true, needs_rewrite: false, rewrite_feedback: [], issues: [], fix_suggestions: [] }
    }
}

// Step 1: Generate search terms using Claude with category diversification
async function generateSearchTerms(
    apiKey: string,
    recentPosts: Array<{title: string, topic_summary?: string}>,
    config: BlogConfig,
    supabase: any,
    lastCategory?: string
): Promise<SearchTerms> {
    // Get category from database (picks most underrepresented category, avoids last used)
    const category = await getNextCategory(supabase, lastCategory)

    // Character context so search terms reflect Roger's perspective
    const characterContext = `You're helping Roger find something to rant about. Roger is a chaos goblin
disguised as a woman sports blogger named Maqqi. He HATES the Seahawks with theatrical passion,
loves betting disasters and personal tangents. He's petty, vindicated, and dramatic about everything.`

    const systemPrompt = `${characterContext}

Today's content category: ${category.replace('_', ' ').toUpperCase()}

${config.persona.topicMix}

Don't generate boring news aggregator terms. Generate terms Roger would actually search for:
- BAD: "Seattle Seahawks news December 2025"
- GOOD: "Seahawks embarrassing loss" or "Geno Smith interception disaster"
- GOOD: "DraftKings NFL bad beats" or "worst fantasy football week"
- GOOD: "NFL coaching disasters" or "overpaid quarterback failures"

What would make Roger angry, vindicated, or dramatically devastated today?

POST STYLES (pick one that fits the energy):
- "quick_take": 300-500 words, single hot take, quick and punchy
- "full_rant": 600-800 words, theatrical monologue, building to a crescendo

Respond in JSON format only:
{
    "search_terms": ["term 1", "term 2"],
    "post_style": "quick_take" | "full_rant",
    "angle_hint": "Brief description of what angle Roger would take",
    "category": "${category}"
}`

    // Build context of recent topics for deduplication
    const recentContext = recentPosts.length > 0
        ? `\n\nRECENTLY COVERED (do NOT repeat these angles):\n${recentPosts.map(p =>
            `- "${p.title}"${p.topic_summary ? `: ${p.topic_summary}` : ''}`
        ).join('\n')}\n\nFind a FRESH angle. If covering the same topic, take a DIFFERENT perspective.`
        : ''

    const userPrompt = `Generate search terms for the ${category.replace('_', ' ')} category. Today is ${new Date().toISOString().split('T')[0]}.${recentContext}`

    const response = await callClaude(apiKey, systemPrompt, userPrompt, config, 500)

    try {
        const jsonMatch = response.match(/\{[\s\S]*\}/)
        if (!jsonMatch) throw new Error('No JSON found')
        const parsed = JSON.parse(jsonMatch[0])
        // Ensure category is set
        parsed.category = parsed.category || category
        return parsed
    } catch {
        console.error('Failed to parse search terms:', response)
        return {
            search_terms: ['Seattle Seahawks news', 'NFL betting lines'],
            post_style: 'full_rant',
            angle_hint: 'General Seahawks criticism with betting angle',
            category: category
        }
    }
}

// ============================================================================
// POST GENERATION (2-step: draft freely, then format)
// ============================================================================

// STEP 1: Draft post freely - SIMPLE INVOCATION, not character bible
// Key insight: "You ARE Roger from American Dad" works better than explaining Roger
async function draftPost(
    apiKey: string,
    searchTerms: SearchTerms,
    tavilyResults: TavilyResult[],
    config: BlogConfig,
    recentSignOffs: string[] = [],
    reviewFeedback?: string[]
): Promise<string> {
    const newsContext = tavilyResults.slice(0, 3).map((r, i) =>
        `[Source ${i + 1}] ${r.title}\n${(r.content || '').substring(0, 500)}`
    ).join('\n\n')

    // Sign-off avoidance context
    const signOffAvoidance = recentSignOffs.length > 0
        ? `\n\nSign-offs to avoid: ${recentSignOffs.slice(0, 5).join(', ')}`
        : ''

    // Review/editor feedback for retry
    const feedbackContext = reviewFeedback && reviewFeedback.length > 0
        ? `\n\nFIX THESE ISSUES FROM EDITOR: ${reviewFeedback.join('. ')}`
        : ''

    // System prompt from database config
    const systemPrompt = config.persona.writerPrompt

    // User prompt: give them the news hook and let Roger take it wherever
    const userPrompt = `Here's something to rant about:

${newsContext}

Angle to riff on: ${searchTerms.angle_hint}
Style: ${searchTerms.post_style.replace('_', ' ')}
${signOffAvoidance}${feedbackContext}

Be Roger. Turn it up.`

    return await callClaude(apiKey, systemPrompt, userPrompt, config, config.generation.maxTokens)
}

// Extended type for editor response (includes bounce-back capability)
interface EditorResponse extends GeneratedPost {
    needs_rewrite: boolean
    rewrite_feedback: string[]
}

// STEP 2: EDITOR - knows the mythos, has the gestalt POV, does creative polish
// Has writing samples to compare against. Can make light edits, bounces back if major issues.
// Also checks: topic mix, category alignment, old jokes
async function formatPost(
    apiKey: string,
    draftContent: string,
    searchTerms: SearchTerms,
    config: BlogConfig,
    recentTopics: string[] = []
): Promise<EditorResponse> {
    const avoidance = config.persona.avoidance || {}
    const stageDirections = avoidance.stageDirections || ['*whispers*', '*adjusts*', '*shake*', '*sips*', '(sighs)', '(laughs)']
    const aiPhrases = avoidance.aiPhrases || ['masterclass', 'dive in', 'at the end of the day', "it's worth noting"]

    const recentTopicsContext = recentTopics.length > 0
        ? `\nRECENT TOPICS (avoid similar angles):\n${recentTopics.slice(0, 5).map(t => `- "${t}"`).join('\n')}`
        : ''

    // Base prompt from database config + dynamic additions
    const systemPrompt = `${config.persona.editorPrompt}

=== CONTENT MIX CHECK ===
INTENDED CATEGORY: ${searchTerms.category.replace('_', ' ').toUpperCase()}
INTENDED ANGLE: ${searchTerms.angle_hint}

Verify the post:
1. Matches the intended category/angle (or takes it somewhere interesting)
2. Has SOME content variety - NOT pure football analysis. Should have at least one of:
   - Betting/fantasy angle
   - Personal tangent
   - Pop culture reference
   - Kids chaos
   - Roger persona leak
3. Doesn't repeat recent jokes/angles (see below)
${recentTopicsContext}

=== LIGHT EDITS ONLY ===
- Remove stage directions: ${stageDirections.join(', ')}
- Remove AI phrases: ${aiPhrases.join(', ')}
- Tighten sentences, punch up flat lines

Return JSON only:
{
    "needs_rewrite": false,
    "rewrite_feedback": [],
    "title": "...",
    "preview": "...",
    "content": "...(HTML)...",
    "topic_summary": "...",
    "sign_off": "...",
    "embedded_media": []
}`

    const userPrompt = `Edit this draft (light polish, or bounce back if it doesn't sound like Roger):

---
${draftContent}
---`

    const response = await callClaude(apiKey, systemPrompt, userPrompt, config, 2500)

    try {
        const jsonMatch = response.match(/\{[\s\S]*\}/)
        if (!jsonMatch) throw new Error('No JSON found in editor response')
        const parsed = JSON.parse(jsonMatch[0])

        // Ensure required fields exist
        if (parsed.needs_rewrite === undefined) parsed.needs_rewrite = false
        if (!parsed.rewrite_feedback) parsed.rewrite_feedback = []
        if (!parsed.topic_summary) parsed.topic_summary = searchTerms.angle_hint
        if (!parsed.sign_off) parsed.sign_off = 'Unknown'
        if (!parsed.embedded_media) parsed.embedded_media = []

        return parsed as EditorResponse
    } catch {
        console.error('Failed to parse editor response:', response)
        throw new Error('Failed to edit post content')
    }
}

// Draft post using Gemini (for A/B testing)
async function draftPostGemini(
    apiKey: string,
    searchTerms: SearchTerms,
    tavilyResults: TavilyResult[],
    config: BlogConfig,
    recentSignOffs: string[] = [],
    reviewFeedback?: string[]
): Promise<string> {
    const newsContext = tavilyResults.slice(0, 3).map((r, i) =>
        `[Source ${i + 1}] ${r.title}\n${(r.content || '').substring(0, 500)}`
    ).join('\n\n')

    const signOffAvoidance = recentSignOffs.length > 0
        ? `\n\nSign-offs to avoid: ${recentSignOffs.slice(0, 5).join(', ')}`
        : ''

    const feedbackContext = reviewFeedback && reviewFeedback.length > 0
        ? `\n\nFIX THESE ISSUES FROM EDITOR: ${reviewFeedback.join('. ')}`
        : ''

    const systemPrompt = config.persona.writerPrompt

    const userPrompt = `Here's something to rant about:

${newsContext}

Angle to riff on: ${searchTerms.angle_hint}
Style: ${searchTerms.post_style.replace('_', ' ')}
${signOffAvoidance}${feedbackContext}

Be Roger. Turn it up.`

    return await callGemini(apiKey, systemPrompt, userPrompt, config.generation.temperature, config.generation.maxTokens)
}

// Combined 2-step generation with editor bounce-back
// Flow: draft → editor → (if needs_rewrite) → redraft → editor → done
async function writePost(
    apiKey: string,
    searchTerms: SearchTerms,
    tavilyResults: TavilyResult[],
    _gifs: Array<{ url: string; title: string }>,  // Deprecated - GIFs now added after post
    config: BlogConfig,
    recentSignOffs: string[] = [],
    recentTopics: string[] = [],
    reviewFeedback?: string[],
    writerModel: 'claude' | 'gemini' = 'claude',
    geminiKey?: string
): Promise<GeneratedPost> {
    // Step 1: Draft freely (using specified model)
    console.log(`  Draft step: Writing as Roger with ${writerModel.toUpperCase()}...`)
    let draft: string
    if (writerModel === 'gemini' && geminiKey) {
        draft = await draftPostGemini(geminiKey, searchTerms, tavilyResults, config, recentSignOffs, reviewFeedback)
    } else {
        draft = await draftPost(apiKey, searchTerms, tavilyResults, config, recentSignOffs, reviewFeedback)
    }
    console.log(`  Draft complete: ${draft.length} chars`)

    // Step 2: Send to editor
    console.log('  Editor step: Light polish...')
    let edited = await formatPost(apiKey, draft, searchTerms, config, recentTopics)

    // Step 3: If editor bounced it back, redraft with feedback
    if (edited.needs_rewrite && edited.rewrite_feedback.length > 0) {
        console.log(`  Editor bounced back: ${edited.rewrite_feedback.join('; ')}`)
        console.log(`  Redraft step: Fixing issues with ${writerModel.toUpperCase()}...`)

        // Redraft with editor's feedback (using same model)
        if (writerModel === 'gemini' && geminiKey) {
            draft = await draftPostGemini(geminiKey, searchTerms, tavilyResults, config, recentSignOffs, edited.rewrite_feedback)
        } else {
            draft = await draftPost(apiKey, searchTerms, tavilyResults, config, recentSignOffs, edited.rewrite_feedback)
        }
        console.log(`  Redraft complete: ${draft.length} chars`)

        // Send to editor again (no more bounces - accept whatever comes back)
        console.log('  Editor step 2: Final polish...')
        edited = await formatPost(apiKey, draft, searchTerms, config, recentTopics)
    }

    // Return as GeneratedPost (strip the editor-specific fields)
    return {
        title: edited.title,
        preview: edited.preview,
        content: edited.content,
        topic_summary: edited.topic_summary,
        sign_off: edited.sign_off,
        embedded_media: edited.embedded_media
    }
}

// Main handler
Deno.serve(async (req) => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders })
    }

    try {
        // Get API keys from environment
        const anthropicKey = Deno.env.get('ANTHROPIC_API_KEY')
        const tavilyKey = Deno.env.get('TAVILY_API_KEY')
        const giphyKey = Deno.env.get('GIPHY_API_KEY')

        if (!anthropicKey || !tavilyKey) {
            return new Response(
                JSON.stringify({
                    error: 'Missing required API keys',
                    missing: [
                        !anthropicKey && 'ANTHROPIC_API_KEY',
                        !tavilyKey && 'TAVILY_API_KEY',
                        !giphyKey && 'GIPHY_API_KEY (optional)'
                    ].filter(Boolean)
                }),
                { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Create Supabase client
        const supabaseUrl = Deno.env.get('SUPABASE_URL')!
        const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
        const supabase = createClient(supabaseUrl, supabaseServiceKey)

        // Load config from database
        console.log('Loading config from database...')
        const config = await fetchConfig(supabase)
        console.log(`Loaded config, persona="${config.persona.name}", model="${config.generation.model}"`)

        // Check for parameters
        const url = new URL(req.url)
        const force = url.searchParams.get('force') === 'true'
        const backdateTo = url.searchParams.get('backdate') // ISO date string like '2025-12-01'
        const manualTopic = url.searchParams.get('topic') // Force a specific topic/angle
        const manualCategory = url.searchParams.get('category') // Force a category
        const compare = url.searchParams.get('compare') === 'true' // A/B test: run both Claude and Gemini
        const googleKey = Deno.env.get('GOOGLE_API_KEY') // For Gemini A/B testing

        // Get recent posts with topic summaries for deduplication
        const { data: recentPosts } = await supabase
            .from('seahawks_posts')
            .select('title, published_at, generation_metadata')
            .order('published_at', { ascending: false })
            .limit(10)

        // Check timing (unless forced)
        if (!force && recentPosts && recentPosts.length > 0) {
            const lastPost = new Date(recentPosts[0].published_at)
            const hoursSince = (Date.now() - lastPost.getTime()) / (1000 * 60 * 60)

            if (hoursSince < config.generation.minHoursBetweenPosts) {
                return new Response(
                    JSON.stringify({
                        status: 'skipped',
                        message: 'Posted too recently',
                        hours_since_last: Math.round(hoursSince * 10) / 10,
                        min_hours: config.generation.minHoursBetweenPosts
                    }),
                    { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
                )
            }
        }

        // Build recent posts with topic summaries for deduplication
        const recentPostsForDedup = (recentPosts || []).map(p => ({
            title: p.title,
            topic_summary: p.generation_metadata?.topic_summary
        }))

        // Extract recent sign-offs for avoidance
        const recentSignOffs = (recentPosts || [])
            .map(p => p.generation_metadata?.sign_off)
            .filter((s): s is string => !!s)
            .slice(0, 5)

        // Extract recent topic summaries for polish step (avoid repeated jokes/angles)
        const recentTopics = (recentPosts || [])
            .map(p => p.generation_metadata?.topic_summary)
            .filter((t): t is string => !!t)
            .slice(0, 10)

        // Get last used category for rotation (prevent same category twice in a row)
        const lastCategory = recentPosts?.[0]?.generation_metadata?.search_terms?.category

        // Step 1: Generate or use manual search terms
        let searchTerms: SearchTerms
        if (manualTopic) {
            // Manual topic provided - skip AI generation
            console.log(`Step 1: Using manual topic: "${manualTopic}"`)
            searchTerms = {
                search_terms: [manualTopic],
                post_style: 'full_rant',
                angle_hint: manualTopic,
                category: manualCategory || 'seahawks_news'
            }
        } else {
            console.log('Step 1: Generating search terms...')
            searchTerms = await generateSearchTerms(anthropicKey, recentPostsForDedup, config, supabase, lastCategory)
            // Override category if manually specified
            if (manualCategory) {
                searchTerms.category = manualCategory
                console.log(`Category overridden to: ${manualCategory}`)
            }
        }
        console.log('Search terms:', searchTerms)

        console.log(`Step 2: Searching Tavily (category: ${searchTerms.category})...`)
        // Search without domain restrictions for maximum diversity
        // Claude's search terms already handle category-appropriate queries

        let allResults: TavilyResult[] = []
        let allImages: string[] = []
        for (const term of searchTerms.search_terms) {
            const searchResult = await searchTavily(tavilyKey, term, config.generation.tavilyMaxResults)
            allResults = [...allResults, ...searchResult.results]
            allImages = [...allImages, ...searchResult.images]
        }
        const uniqueResults = allResults
            .filter((r, i, arr) => arr.findIndex(x => x.url === r.url) === i)
            .sort((a, b) => b.score - a.score)
            .slice(0, config.generation.tavilyMaxResults)
        const uniqueImages = [...new Set(allImages)]
        console.log(`Found ${uniqueResults.length} unique results, ${uniqueImages.length} images`)

        // Helper function to generate a single post with full pipeline
        async function generateSinglePost(
            writerModel: 'claude' | 'gemini',
            modelLabel: string
        ): Promise<GeneratedPost> {
            console.log(`\n=== GENERATING ${modelLabel} POST ===`)

            // Step 3: Write post (2-step: draft freely, then polish+format)
            console.log(`Step 3 [${modelLabel}]: Writing post...`)
            let post = await writePost(
                anthropicKey, searchTerms, uniqueResults, [], config,
                recentSignOffs, recentTopics, undefined, writerModel, googleKey
            )
            console.log(`Generated [${modelLabel}]:`, post.title)

            // Step 4: QA check (strict rules, can make minor edits or bounce back)
            console.log(`Step 4 [${modelLabel}]: QA check...`)
            let hasGif = false
            const review = await reviewPost(anthropicKey, post, hasGif, config)

            if (review.needs_rewrite) {
                console.log(`QA BOUNCED BACK [${modelLabel}]. Issues:`, review.rewrite_feedback)
                console.log(`Regenerating [${modelLabel}] from scratch with feedback...`)

                post = await writePost(
                    anthropicKey, searchTerms, uniqueResults, [], config,
                    recentSignOffs, recentTopics, review.rewrite_feedback,
                    writerModel, googleKey
                )
                console.log(`Regenerated [${modelLabel}]:`, post.title)

                const secondReview = await reviewPost(anthropicKey, post, hasGif, config)
                if (secondReview.edited_content) post.content = secondReview.edited_content
                if (secondReview.edited_title) post.title = secondReview.edited_title
                if (secondReview.edited_preview) post.preview = secondReview.edited_preview
            } else if (review.edited_content || review.edited_title || review.edited_preview) {
                console.log(`QA made minor edits [${modelLabel}]`)
                if (review.edited_content) post.content = review.edited_content
                if (review.edited_title) post.title = review.edited_title
                if (review.edited_preview) post.preview = review.edited_preview
            }

            if (review.passed) {
                console.log(`QA PASSED [${modelLabel}]`)
            } else if (!review.needs_rewrite) {
                console.log(`QA issues noted [${modelLabel}]:`, review.issues)
            }

            // Step 5: GIF selection (AFTER post is written, based on actual content)
            // Skip GIFs in compare mode (consistent comparison)
            if (!compare) {
                const includeGif = Math.random() < 0.2
                if (includeGif && giphyKey) {
                    console.log(`Step 5 [${modelLabel}]: Adding GIF (20% path)...`)
                    try {
                        const gifQuery = await suggestGifQuery(anthropicKey, post.content, post.title, config)
                        console.log(`GIF query: "${gifQuery}"`)
                        const gifs = await searchGiphy(giphyKey, gifQuery)
                        if (gifs.length > 0) {
                            console.log(`Found ${gifs.length} reaction GIFs, injecting into post...`)
                            post = injectGifIntoPost(post, gifs[0])
                        }
                    } catch (err) {
                        console.warn('GIF selection failed, continuing without:', err)
                    }
                } else {
                    console.log(`Step 5 [${modelLabel}]: Skipping GIF (80% no-GIF path)`)
                }
            }

            return post
        }

        // Helper function to save a post to database
        async function savePost(
            post: GeneratedPost,
            writerModel: 'claude' | 'gemini',
            publishedAt: Date,
            slugSuffix?: string
        ) {
            let slug = generateSlug(post.title)
            if (slugSuffix) slug = `${slug}-${slugSuffix}`

            const featuredImageUrl = uniqueImages[0] || null
            let featuredCaption: string | null = null
            if (featuredImageUrl && uniqueResults[0]?.title) {
                try {
                    featuredCaption = await generateImageCaption(
                        anthropicKey, post.title, searchTerms.angle_hint,
                        uniqueResults[0].title, config
                    )
                } catch (err) {
                    featuredCaption = uniqueResults[0]?.title || null
                }
            }
            const featuredMedia = featuredImageUrl
                ? { type: 'image', url: featuredImageUrl, caption: featuredCaption }
                : null

            const { data: savedPost, error: saveError } = await supabase
                .from('seahawks_posts')
                .insert({
                    title: post.title,
                    slug: slug,
                    preview: post.preview,
                    content: post.content,
                    featured_media: featuredMedia,
                    embedded_media: post.embedded_media || [],
                    published_at: publishedAt.toISOString(),
                    source_urls: uniqueResults.map(r => r.url),
                    generation_metadata: {
                        search_terms: searchTerms,
                        topic_summary: post.topic_summary,
                        sign_off: post.sign_off,
                        model: config.generation.model,
                        writer_model: writerModel,  // Track which model wrote the draft
                        generated_at: new Date().toISOString(),
                        config_source: 'app_settings'
                    }
                })
                .select()
                .single()

            if (saveError && saveError.code === '23505') {
                // Duplicate slug - retry with timestamp
                const uniqueSlug = `${slug}-${Date.now()}`
                const { data: retryPost, error: retryError } = await supabase
                    .from('seahawks_posts')
                    .insert({
                        title: post.title,
                        slug: uniqueSlug,
                        preview: post.preview,
                        content: post.content,
                        featured_media: featuredMedia,
                        embedded_media: post.embedded_media || [],
                        published_at: publishedAt.toISOString(),
                        source_urls: uniqueResults.map(r => r.url),
                        generation_metadata: {
                            search_terms: searchTerms,
                            topic_summary: post.topic_summary,
                            sign_off: post.sign_off,
                            model: config.generation.model,
                            writer_model: writerModel,
                            generated_at: new Date().toISOString(),
                            config_source: 'app_settings'
                        }
                    })
                    .select()
                    .single()
                if (retryError) throw retryError
                return retryPost
            } else if (saveError) {
                throw saveError
            }
            return savedPost
        }

        // Calculate published date with backdating support
        let publishedAt: Date
        if (backdateTo) {
            const backdateBase = new Date(backdateTo)
            const randomHours = Math.random() * 12 + 6
            backdateBase.setHours(Math.floor(randomHours), Math.floor(Math.random() * 60), 0, 0)
            publishedAt = backdateBase
            console.log(`Backdating post to: ${publishedAt.toISOString()}`)
        } else {
            publishedAt = new Date(Date.now() - Math.random() * 6 * 60 * 60 * 1000)
        }

        // A/B TEST MODE: Generate posts from BOTH models
        if (compare && googleKey) {
            console.log('\n🔀 COMPARE MODE: Generating posts from BOTH Claude and Gemini...\n')

            // Generate both posts
            const claudePost = await generateSinglePost('claude', 'CLAUDE')
            const geminiPost = await generateSinglePost('gemini', 'GEMINI')

            // Save both (Gemini post 1 minute later for ordering)
            console.log('\nStep 6: Saving BOTH posts to database...')
            const claudeSaved = await savePost(claudePost, 'claude', publishedAt, 'claude')
            const geminiTime = new Date(publishedAt.getTime() + 60000) // 1 minute later
            const geminiSaved = await savePost(geminiPost, 'gemini', geminiTime, 'gemini')

            console.log(`\n✅ COMPARE MODE COMPLETE`)
            console.log(`   Claude: "${claudePost.title}"`)
            console.log(`   Gemini: "${geminiPost.title}"`)

            return new Response(
                JSON.stringify({
                    status: 'compare_created',
                    message: 'Generated posts from both Claude and Gemini. Compare and delete the loser.',
                    claude_post: claudeSaved,
                    gemini_post: geminiSaved
                }),
                { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // NORMAL MODE: Single post (Claude)
        const post = await generateSinglePost('claude', 'CLAUDE')
        console.log('Step 6: Saving to database...')
        const savedPost = await savePost(post, 'claude', publishedAt)

        return new Response(
            JSON.stringify({ status: 'created', post: savedPost }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

    } catch (error) {
        console.error('Error:', error)
        return new Response(
            JSON.stringify({
                error: error instanceof Error ? error.message : 'Unknown error',
                stack: error instanceof Error ? error.stack : undefined
            }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
})
