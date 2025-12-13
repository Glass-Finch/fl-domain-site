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

// Generation defaults - only used if DB config is incomplete
// All prompts and text config must come from database (app_settings table, key 'sports_blog_config')
const GENERATION_DEFAULTS = {
    models: {
        topicSelection: 'claude-sonnet-4-5-20250929',
        draft: 'gemini-2.5-pro',
        editor: 'claude-sonnet-4-5-20250929',
        qa: 'gemini-2.5-pro',
        gifQuery: 'claude-sonnet-4-5-20250929',
        imageCaption: 'gemini-2.5-pro'
    },
    maxTokens: 3000,
    temperature: 0.75,
    minHoursBetweenPosts: 6,
    tavilyMaxResults: 3
}

// Helper: Get the model for a specific stage
type PipelineStage = 'topicSelection' | 'draft' | 'editor' | 'qa' | 'gifQuery' | 'imageCaption'
function getModelForStage(config: BlogConfig, stage: PipelineStage): string {
    return config.generation.models?.[stage] || GENERATION_DEFAULTS.models[stage]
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
        models: {
            topicSelection: string
            draft: string
            editor: string
            qa: string
            gifQuery: string
            imageCaption: string
        }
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
            models: config.generation?.models || GENERATION_DEFAULTS.models,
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
    maxTokens?: number,
    modelOverride?: string
): Promise<string> {
    const model = modelOverride || GENERATION_DEFAULTS.models.editor
    const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
            model: model,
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

// Helper: Call Gemini API
async function callGemini(
    apiKey: string,
    systemPrompt: string,
    userPrompt: string,
    model: string = 'gemini-3-pro-preview',
    temperature: number = 0.75,
    maxTokens: number = 3000
): Promise<string> {
    const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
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
Anti-Seahawks, pro-Falcons. Past lives leak through, everything becomes personal drama.
He's petty, vindicated, and always the victim of the universe's cruelty.`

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

    // Use configured gifQuery model (defaults to Sonnet 3.5)
    const gifModel = getModelForStage(config, 'gifQuery')
    const response = await callClaude(apiKey, systemPrompt, userPrompt, config, 100, gifModel)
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
// Uses Gemini 2.5 Pro for image captions
async function generateImageCaption(
    googleApiKey: string,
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
- "Geno contemplating his career choices and my will to live simultaneously"
- "This costs less than my therapy but hurts just as much"
- "The face of a man who knows he's about to disappoint 40,000 people"
- "Me? Bitter? I prefer the term 'emotionally invested'"
- "Pete Carroll's ghost haunting the sidelines again"
- "Proof that the universe is personally targeting me"
- "This is fine. Everything is fine. *sips wine*"`

    const userPrompt = `Post: "${postTitle}"
Angle: ${postAngle}
Image from: ${sourceTitle}`

    // Use configured imageCaption model (defaults to Gemini 2.5 Pro)
    const captionModel = getModelForStage(config, 'imageCaption')
    const response = await callGemini(googleApiKey, systemPrompt, userPrompt, captionModel, config.generation.temperature, 50)
    return response.trim().replace(/['"]/g, '')
}

// Extended type for QA response (can make minor edits or bounce back)
interface QAResponse extends ReviewResult {
    needs_rewrite: boolean
    issues: string[]           // Rule violations found
    positives?: string[]       // What's working well
    edited_content?: string    // If QA made minor fixes
    edited_title?: string
    edited_preview?: string
    // Memory extraction fields
    extracted_jokes?: string[]      // Memorable jokes from this post
    extracted_metaphors?: string[]  // Memorable metaphors
    extracted_signoff?: string      // The sign-off used
}

// STEP 3: QA - strict ruleset, can make minor edits (≤10%) or bounce back
// Least creative step - enforces rules, catches problems
// Uses Gemini 2.5 Pro for QA
async function reviewPost(
    anthropicKey: string,
    googleApiKey: string,
    post: GeneratedPost,
    hasGif: boolean,
    config: BlogConfig
): Promise<QAResponse> {
    // QA rubric from database config + behavior instructions
    const systemPrompt = `You are QA for Maqqi's blog. STRICT pass/fail checking.

${config.persona.qaRubric}

=== YOUR JOB ===
- Check ALL auto-fail conditions strictly
- If ANY auto-fail triggered: set needs_rewrite: true and list the issues
- If no auto-fails but minor formatting issues: you may fix them
- Note what's GOOD about the post (voice, energy, metaphors) so editor knows what to preserve

DO NOT suggest how to fix issues - just identify them. Editor decides how to rewrite.

=== MEMORY EXTRACTION (REQUIRED) ===
You MUST extract content to prevent repetition in future posts:
- extracted_jokes: 1-3 memorable jokes or funny observations from this post (phrases that shouldn't repeat)
- extracted_metaphors: 1-3 vivid metaphors or comparisons (phrases that shouldn't repeat)
- extracted_signoff: The exact sign-off text used

These get stored in our memory system. If a post has no memorable jokes, use empty array []. But TRY to find something.

Return JSON only:
{
    "passed": true/false,
    "needs_rewrite": true/false,
    "issues": ["specific rule violations found"],
    "positives": ["what's working well - preserve these"],
    "edited_content": "...(only for minor formatting fixes)...",
    "edited_title": "...(only if title format wrong)...",
    "edited_preview": "...(only if preview too long)...",
    "extracted_jokes": ["joke 1", "joke 2"],
    "extracted_metaphors": ["metaphor 1", "metaphor 2"],
    "extracted_signoff": "exact sign-off text"
}`

    const userPrompt = `QA check this post:

TITLE: ${post.title}

PREVIEW: ${post.preview}

CONTENT:
${post.content}

SIGN-OFF: ${post.sign_off}

HAS GIF: ${hasGif ? 'Yes' : 'No'}

Check against the strict ruleset. Fix minor issues yourself, or bounce back if major problems.`

    // Use configured QA model - route to Claude or Gemini based on model name
    const qaModel = getModelForStage(config, 'qa')
    const isClaude = qaModel.startsWith('claude')
    const response = isClaude
        ? await callClaude(anthropicKey, systemPrompt, userPrompt, config, 3000, qaModel)
        : await callGemini(googleApiKey, systemPrompt, userPrompt, qaModel, config.generation.temperature, 3000)

    try {
        const jsonMatch = response.match(/\{[\s\S]*\}/)
        if (!jsonMatch) throw new Error('No JSON found')
        const parsed = JSON.parse(jsonMatch[0])

        // Ensure required fields
        if (parsed.needs_rewrite === undefined) parsed.needs_rewrite = false
        if (!parsed.issues) parsed.issues = []
        if (!parsed.positives) parsed.positives = []

        return parsed as QAResponse
    } catch (error) {
        console.error('Failed to parse QA response:', response, error)
        // Try to salvage extraction even if full JSON fails
        const result: QAResponse = { passed: true, needs_rewrite: false, issues: [], positives: [] }

        // Attempt to extract arrays from response text
        const jokesMatch = response.match(/"extracted_jokes"\s*:\s*\[(.*?)\]/s)
        const metaphorsMatch = response.match(/"extracted_metaphors"\s*:\s*\[(.*?)\]/s)
        const signoffMatch = response.match(/"extracted_signoff"\s*:\s*"([^"]+)"/)

        if (jokesMatch) {
            try {
                result.extracted_jokes = JSON.parse(`[${jokesMatch[1]}]`)
            } catch { /* ignore */ }
        }
        if (metaphorsMatch) {
            try {
                result.extracted_metaphors = JSON.parse(`[${metaphorsMatch[1]}]`)
            } catch { /* ignore */ }
        }
        if (signoffMatch) {
            result.extracted_signoff = signoffMatch[1]
        }

        return result
    }
}

// Helper: Save extracted memory items to database
async function saveMemoryItems(
    supabase: any,
    qaResponse: QAResponse,
    postId?: number
): Promise<void> {
    const items: Array<{ type: string; content: string; post_id: number | null }> = []

    // Add extracted jokes
    if (qaResponse.extracted_jokes && qaResponse.extracted_jokes.length > 0) {
        for (const joke of qaResponse.extracted_jokes) {
            if (joke && joke.trim()) {
                items.push({ type: 'joke', content: joke.trim(), post_id: postId || null })
            }
        }
    }

    // Add extracted metaphors
    if (qaResponse.extracted_metaphors && qaResponse.extracted_metaphors.length > 0) {
        for (const metaphor of qaResponse.extracted_metaphors) {
            if (metaphor && metaphor.trim()) {
                items.push({ type: 'metaphor', content: metaphor.trim(), post_id: postId || null })
            }
        }
    }

    // Add sign-off
    if (qaResponse.extracted_signoff && qaResponse.extracted_signoff.trim()) {
        items.push({ type: 'signoff', content: qaResponse.extracted_signoff.trim(), post_id: postId || null })
    }

    if (items.length > 0) {
        const { error } = await supabase.from('seahawks_memory').insert(items)
        if (error) {
            console.warn('Failed to save memory items:', error.message)
        } else {
            console.log(`Saved ${items.length} memory items (jokes/metaphors/sign-offs)`)
        }
    }
}

// Helper: Fetch recent memory items for editor context
async function fetchRecentMemory(
    supabase: any,
    daysBack: number = 30
): Promise<{ jokes: string[]; metaphors: string[]; signoffs: string[] }> {
    const cutoffDate = new Date()
    cutoffDate.setDate(cutoffDate.getDate() - daysBack)

    const { data, error } = await supabase
        .from('seahawks_memory')
        .select('type, content')
        .gte('created_at', cutoffDate.toISOString())
        .order('created_at', { ascending: false })

    if (error || !data) {
        console.warn('Failed to fetch memory:', error?.message)
        return { jokes: [], metaphors: [], signoffs: [] }
    }

    const jokes: string[] = []
    const metaphors: string[] = []
    const signoffs: string[] = []

    for (const item of data) {
        switch (item.type) {
            case 'joke':
                if (jokes.length < 20) jokes.push(item.content)
                break
            case 'metaphor':
                if (metaphors.length < 20) metaphors.push(item.content)
                break
            case 'signoff':
                if (signoffs.length < 10) signoffs.push(item.content)
                break
        }
    }

    return { jokes, metaphors, signoffs }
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
disguised as a woman sports blogger named Maqqi. Anti-Seahawks, pro-Falcons.
Loves pop culture tangents and personal drama. He's petty, vindicated, and dramatic about everything.`

    const systemPrompt = `${characterContext}

Today's content category: ${category.replace('_', ' ').toUpperCase()}

${config.persona.topicMix}

Don't generate boring news aggregator terms. Generate terms Roger would actually search for:
- BAD: "Seattle Seahawks news December 2025"
- GOOD: "Seahawks embarrassing loss" or "Geno Smith interception disaster"
- GOOD: "NFL drama controversy" or "celebrity NFL news"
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

    // Use configured topicSelection model (defaults to Sonnet 3.5)
    const topicModel = getModelForStage(config, 'topicSelection')
    const response = await callClaude(apiKey, systemPrompt, userPrompt, config, 500, topicModel)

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
            search_terms: ['Seattle Seahawks news', 'NFL drama controversy'],
            post_style: 'full_rant',
            angle_hint: 'General Seahawks criticism with dramatic energy',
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
    googleApiKey: string,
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

    // Use configured draft model (defaults to Gemini 3 Pro)
    const draftModel = getModelForStage(config, 'draft')
    return await callGemini(googleApiKey, systemPrompt, userPrompt, draftModel, config.generation.temperature, config.generation.maxTokens)
}

// Extended type for editor response (includes bounce-back capability)
interface EditorResponse extends GeneratedPost {
    needs_rewrite: boolean
    rewrite_feedback: string[]
}

// STEP 2: EDITOR - knows the mythos, has the gestalt POV, does creative polish
// Has writing samples to compare against. Can make light edits, bounces back if major issues.
// Also checks: topic mix, category alignment, old jokes/metaphors/sign-offs
async function formatPost(
    anthropicKey: string,
    googleKey: string,
    draftContent: string,
    searchTerms: SearchTerms,
    config: BlogConfig,
    recentTopics: string[] = [],
    memory: { jokes: string[]; metaphors: string[]; signoffs: string[] } = { jokes: [], metaphors: [], signoffs: [] },
    qaFeedback?: string[]  // Optional: QA issues to fix
): Promise<EditorResponse> {
    const avoidance = config.persona.avoidance || {}
    const stageDirections = avoidance.stageDirections || ['*whispers*', '*adjusts*', '*shake*', '*sips*', '(sighs)', '(laughs)']
    const aiPhrases = avoidance.aiPhrases || ['masterclass', 'dive in', 'at the end of the day', "it's worth noting"]

    const recentTopicsContext = recentTopics.length > 0
        ? `\nRECENT TOPICS (avoid similar angles):\n${recentTopics.slice(0, 5).map(t => `- "${t}"`).join('\n')}`
        : ''

    // Build memory context for avoiding repetition
    let memoryContext = ''
    if (memory.jokes.length > 0 || memory.metaphors.length > 0 || memory.signoffs.length > 0) {
        memoryContext = '\n=== DO NOT REUSE THESE (recently used) ===\n'
        if (memory.jokes.length > 0) {
            memoryContext += `\nRECENT JOKES:\n${memory.jokes.slice(0, 10).map(j => `- "${j}"`).join('\n')}`
        }
        if (memory.metaphors.length > 0) {
            memoryContext += `\nRECENT METAPHORS:\n${memory.metaphors.slice(0, 10).map(m => `- "${m}"`).join('\n')}`
        }
        if (memory.signoffs.length > 0) {
            memoryContext += `\nRECENT SIGN-OFFS:\n${memory.signoffs.slice(0, 5).map(s => `- "${s}"`).join('\n')}`
        }
        memoryContext += '\n'
    }

    // QA feedback section (if QA sent this back)
    const qaSection = qaFeedback && qaFeedback.length > 0
        ? `\n=== QA FOUND THESE ISSUES - YOU MUST FIX ===
${qaFeedback.map(f => `- ${f}`).join('\n')}

Decide: Can you fix these yourself (minor edits)? Or does the writer need to redo this (set needs_rewrite: true)?
If fixing yourself, make the SPECIFIC changes suggested above.\n`
        : ''

    // Base prompt from database config + dynamic additions
    const systemPrompt = `${config.persona.editorPrompt}
${qaSection}
=== CONTENT MIX CHECK ===
INTENDED CATEGORY: ${searchTerms.category.replace('_', ' ').toUpperCase()}
INTENDED ANGLE: ${searchTerms.angle_hint}

Verify the post:
1. Matches the intended category/angle (or takes it somewhere interesting)
2. Has SOME content variety - NOT pure football analysis. Should have at least one of:
   - Past lives reference
   - Personal tangent
   - Pop culture reference
   - Kids chaos
   - Roger persona leak
3. Doesn't repeat recent jokes/angles (see below)
${recentTopicsContext}
${memoryContext}
=== LIGHT EDITS ONLY ===
- Remove stage directions: ${stageDirections.join(', ')}
- Remove AI phrases: ${aiPhrases.join(', ')}
- Tighten sentences, punch up flat lines
- If you spot a joke/metaphor/sign-off that's too similar to recent ones, swap it for something fresh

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

    // Use configured editor model - route to Claude or Gemini based on model name
    const editorModel = getModelForStage(config, 'editor')
    const isClaude = editorModel.startsWith('claude')
    const response = isClaude
        ? await callClaude(anthropicKey, systemPrompt, userPrompt, config, 2500, editorModel)
        : await callGemini(googleKey, systemPrompt, userPrompt, editorModel, config.generation.temperature, 2500)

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

// Combined 2-step generation with editor bounce-back
// Flow: draft (Gemini) → editor (Claude) → (if needs_rewrite) → redraft → editor → done
async function writePost(
    anthropicKey: string,
    googleKey: string,
    searchTerms: SearchTerms,
    tavilyResults: TavilyResult[],
    config: BlogConfig,
    recentSignOffs: string[] = [],
    recentTopics: string[] = [],
    memory: { jokes: string[]; metaphors: string[]; signoffs: string[] } = { jokes: [], metaphors: [], signoffs: [] }
): Promise<GeneratedPost> {
    const draftModel = getModelForStage(config, 'draft')

    // Step 1: Draft freely with Gemini
    console.log(`  Draft step: Writing as Roger with ${draftModel}...`)
    let draft = await draftPost(googleKey, searchTerms, tavilyResults, config, recentSignOffs)
    console.log(`  Draft complete: ${draft.length} chars`)

    // Step 2: Send to editor (Claude Sonnet 4.5) with memory context
    console.log('  Editor step: Light polish...')
    let edited = await formatPost(anthropicKey, googleKey, draft, searchTerms, config, recentTopics, memory)

    // Step 3: If editor bounced it back, redraft with feedback
    if (edited.needs_rewrite && edited.rewrite_feedback.length > 0) {
        console.log(`  Editor bounced back: ${edited.rewrite_feedback.join('; ')}`)
        console.log(`  Redraft step: Fixing issues with ${draftModel}...`)

        // Redraft with editor's feedback
        draft = await draftPost(googleKey, searchTerms, tavilyResults, config, recentSignOffs, edited.rewrite_feedback)
        console.log(`  Redraft complete: ${draft.length} chars`)

        // Send to editor again (no more bounces - accept whatever comes back)
        console.log('  Editor step 2: Final polish...')
        edited = await formatPost(anthropicKey, googleKey, draft, searchTerms, config, recentTopics, memory)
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
        const googleKey = Deno.env.get('GOOGLE_API_KEY')

        if (!anthropicKey || !tavilyKey || !googleKey) {
            return new Response(
                JSON.stringify({
                    error: 'Missing required API keys',
                    missing: [
                        !anthropicKey && 'ANTHROPIC_API_KEY',
                        !tavilyKey && 'TAVILY_API_KEY',
                        !googleKey && 'GOOGLE_API_KEY',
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
        console.log(`Loaded config, persona="${config.persona.name}"`)
        console.log(`Models: draft=${config.generation.models?.draft}, editor=${config.generation.models?.editor}, qa=${config.generation.models?.qa}`)

        // Check for parameters
        const url = new URL(req.url)
        const force = url.searchParams.get('force') === 'true'
        const backdateTo = url.searchParams.get('backdate') // ISO date string like '2025-12-01'
        const manualTopic = url.searchParams.get('topic') // Force a specific topic/angle
        const manualCategory = url.searchParams.get('category') // Force a category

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

        // Fetch memory for Editor context
        console.log('Fetching memory (recent jokes/metaphors/sign-offs)...')
        const memory = await fetchRecentMemory(supabase, 30)
        console.log(`Memory loaded: ${memory.jokes.length} jokes, ${memory.metaphors.length} metaphors, ${memory.signoffs.length} sign-offs`)

        // Helper function to generate a single post with full pipeline
        async function generateSinglePost(): Promise<{ post: GeneratedPost; finalReview: QAResponse }> {
            const draftModel = getModelForStage(config, 'draft')
            console.log(`\n=== GENERATING POST ===`)
            console.log(`Draft model: ${draftModel}`)

            // Step 3: Write post (2-step: draft freely with Gemini, then polish+format with Claude)
            console.log(`Step 3: Writing post...`)
            let post = await writePost(
                anthropicKey, googleKey, searchTerms, uniqueResults, config,
                recentSignOffs, recentTopics, memory
            )
            console.log(`Generated:`, post.title)

            // Step 4: QA check (strict rules, can make minor edits or bounce back)
            console.log(`Step 4: QA check...`)
            let hasGif = false
            const qaModel = getModelForStage(config, 'qa')
            console.log(`QA model: ${qaModel}`)
            let review = await reviewPost(anthropicKey, googleKey, post, hasGif, config)

            if (review.needs_rewrite) {
                console.log(`QA BOUNCED BACK. Issues:`, review.issues)
                if (review.positives) console.log(`QA positives to preserve:`, review.positives)
                console.log(`Sending to editor with QA notes...`)

                // Build QA feedback for editor (issues + positives)
                const qaFeedback = [
                    ...review.issues.map(i => `ISSUE: ${i}`),
                    ...(review.positives || []).map(p => `PRESERVE: ${p}`)
                ]

                // Send to editor with QA feedback - editor decides: fix themselves or bounce to writer
                const editorFixed = await formatPost(
                    anthropicKey,
                    googleKey,
                    post.content,  // Send current content
                    searchTerms,
                    config,
                    recentTopics,
                    memory,
                    qaFeedback
                )

                if (editorFixed.needs_rewrite) {
                    // Editor says it's too broken, needs writer
                    console.log(`Editor bouncing to writer: ${editorFixed.rewrite_feedback}`)
                    post = await writePost(
                        anthropicKey, googleKey, searchTerms, uniqueResults, config,
                        recentSignOffs, recentTopics, memory
                    )
                    console.log(`Writer regenerated:`, post.title)
                } else {
                    // Editor fixed it themselves
                    console.log(`Editor fixed QA issues`)
                    post.title = editorFixed.title
                    post.content = editorFixed.content
                    post.preview = editorFixed.preview
                    if (editorFixed.sign_off) post.sign_off = editorFixed.sign_off
                }

                // Re-run QA
                review = await reviewPost(anthropicKey, googleKey, post, hasGif, config)
                if (review.edited_content) post.content = review.edited_content
                if (review.edited_title) post.title = review.edited_title
                if (review.edited_preview) post.preview = review.edited_preview
            } else if (review.edited_content || review.edited_title || review.edited_preview) {
                console.log(`QA made minor edits`)
                if (review.edited_content) post.content = review.edited_content
                if (review.edited_title) post.title = review.edited_title
                if (review.edited_preview) post.preview = review.edited_preview
            }

            if (review.passed) {
                console.log(`QA PASSED`)
            } else if (!review.needs_rewrite) {
                console.log(`QA issues noted:`, review.issues)
            }

            // Step 5: GIF selection (AFTER post is written, based on actual content)
            const includeGif = Math.random() < 0.35
            if (includeGif && giphyKey) {
                console.log(`Step 5: Adding GIF (35% path)...`)
                try {
                    const gifQuery = await suggestGifQuery(anthropicKey, post.content, post.title, config)
                    console.log(`GIF query: "${gifQuery}"`)
                    const gifs = await searchGiphy(giphyKey, gifQuery)
                    if (gifs.length > 0) {
                        console.log(`Found ${gifs.length} reaction GIFs, injecting into post...`)
                        post = injectGifIntoPost(post, gifs[0])
                        hasGif = true
                    }
                } catch (err) {
                    console.warn('GIF selection failed, continuing without:', err)
                }
            } else {
                console.log(`Step 5: Skipping GIF (65% no-GIF path)`)
            }

            return { post, finalReview: review }
        }

        // Code-based validation - catches things AI QA might miss
        function validatePostContent(content: string, title: string): { valid: boolean; errors: string[] } {
            const errors: string[] = []
            const textToCheck = `${title} ${content}`.toLowerCase()

            // Forbidden American Dad names (case-insensitive)
            const forbiddenNames = ['klaus', 'stan smith', 'francine', 'steve smith', 'hayley',
                                   'jeff fischer', 'langley falls', 'cia headquarters']
            for (const name of forbiddenNames) {
                if (textToCheck.includes(name)) {
                    errors.push(`Contains forbidden name: "${name}"`)
                }
            }

            // Stage directions (specific patterns)
            const stageDirections = ['*whispers*', '*adjusts*', '*shakes*', '*sips*', '*sighs*',
                                    '*laughs*', '*pauses*', '*winks*', '(sighs)', '(laughs)',
                                    '(pauses)', '(whispers)']
            for (const sd of stageDirections) {
                if (content.toLowerCase().includes(sd)) {
                    errors.push(`Contains stage direction: "${sd}"`)
                }
            }

            // Headers/formatting
            if (/<h[1-6][^>]*>/i.test(content)) errors.push('Contains header tags')
            if (/<ul>|<ol>|<li>/i.test(content)) errors.push('Contains list tags')
            if (/^---$/m.test(content)) errors.push('Contains horizontal rule')

            return { valid: errors.length === 0, errors }
        }

        // Helper function to save a post to database
        async function savePost(
            post: GeneratedPost,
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
                        googleKey, post.title, searchTerms.angle_hint,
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
                        models: config.generation.models,  // Track all models used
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
                            models: config.generation.models,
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

        // Generate post with configured models
        const { post, finalReview } = await generateSinglePost()

        // Code-based validation check (catches what AI QA might miss)
        const validation = validatePostContent(post.content, post.title)
        if (!validation.valid) {
            console.error('CODE VALIDATION FAILED:', validation.errors)
            return new Response(
                JSON.stringify({
                    status: 'validation_failed',
                    errors: validation.errors,
                    post: { title: post.title, preview: post.preview }
                }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        console.log('Step 6: Saving to database...')
        const savedPost = await savePost(post, publishedAt)

        // Step 7: Save memory items (jokes/metaphors/sign-offs) for future reference
        if (savedPost?.id) {
            console.log('Step 7: Saving memory items...')
            await saveMemoryItems(supabase, finalReview, savedPost.id)
        }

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
