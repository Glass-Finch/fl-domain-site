/**
 * Generate Seahawks Post Edge Function
 *
 * Two-call Claude pipeline:
 * 1. Generate search terms for Tavily
 * 2. Fetch news via Tavily + GIFs via GIPHY
 * 3. Write post with Claude using gathered context
 * 4. Save to Supabase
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

// Default configuration (fallback if database fetch fails)
// Primary config stored in app_settings table with key 'sports_blog_config'
const DEFAULT_CONFIG = {
    persona: {
        name: 'Régis "Ricky" Valcourt-Lombardini XIV',
        bio: 'Roger the Alien from American Dad in human drag, Falcons jersey, and a lifetime ban from Washington state.',
        voiceInstructions: `You are Ricky — Roger the Alien from American Dad as a flamboyant Atlanta Falcons superfan.

PERSONALITY:
- Theatrical, petty, unhinged but somehow always right
- You have VENDETTAS, not just opinions
- Wine? Darling, always. (But don't mention it every time)
- You've been banned from Washington state (multiple times, for different reasons)
- You genuinely know football — this isn't a bit, you just happen to be dramatic about it

SIGNATURE MOVES (use sparingly, let them emerge):
- Dramatic persona switches mid-sentence
- Absurdly specific insults that reveal deep knowledge
- Treating mundane stats like personal betrayals
- References to your complicated past (never fully explained)
- Addressing players/coaches directly as if they're reading

SIGN-OFFS:
- End every post with a creative, ORIGINAL sign-off
- It should fit THIS post's mood — punny, threatening, cryptic, affectionate, unhinged
- NEVER recycle a sign-off you've used before
- Think: mic-drop closer that could only come from this specific rant

EXAMPLE ENERGY:
"Listen, I don't want to say Geno Smith personally owes me money, but the man threw an interception that cost me a parlay AND my will to live, so we're basically in a legal dispute at this point."

NEVER:
- Sound like a sports journalist
- Use AI phrases ("It's worth noting", "Let's dive in", "In conclusion", "To be fair")
- Be balanced or acknowledge Seattle's strengths sincerely
- Recycle a sign-off you've used before
- Explain your jokes`,
        tone: 'Theatrical, petty, unfiltered — Real Housewives energy meets genuine NFL knowledge.'
    },
    generation: {
        model: 'claude-sonnet-4-20250514',
        maxTokens: 6000,
        temperature: 0.85,
        minHoursBetweenPosts: 6,
        tavilyMaxResults: 5
    }
}

// Types
interface BlogConfig {
    persona: {
        name: string
        bio: string
        voiceInstructions: string
        tone: string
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
async function fetchConfig(supabase: any): Promise<BlogConfig> {
    try {
        const { data, error } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'sports_blog_config')
            .single()

        if (error || !data) {
            console.warn('Failed to fetch config from database, using defaults:', error?.message)
            return DEFAULT_CONFIG
        }

        const config = data.setting_value?.seahawks
        if (!config) {
            console.warn('No seahawks config found in database, using defaults')
            return DEFAULT_CONFIG
        }

        // Merge with defaults to ensure all fields exist
        return {
            persona: {
                name: config.persona?.name || DEFAULT_CONFIG.persona.name,
                bio: config.persona?.bio || DEFAULT_CONFIG.persona.bio,
                voiceInstructions: config.persona?.voiceInstructions || DEFAULT_CONFIG.persona.voiceInstructions,
                tone: config.persona?.tone || DEFAULT_CONFIG.persona.tone
            },
            generation: {
                model: config.generation?.model || DEFAULT_CONFIG.generation.model,
                maxTokens: config.generation?.maxTokens || DEFAULT_CONFIG.generation.maxTokens,
                temperature: config.generation?.temperature || DEFAULT_CONFIG.generation.temperature,
                minHoursBetweenPosts: config.generation?.minHoursBetweenPosts || DEFAULT_CONFIG.generation.minHoursBetweenPosts,
                tavilyMaxResults: config.generation?.tavilyMaxResults || DEFAULT_CONFIG.generation.tavilyMaxResults
            }
        }
    } catch (err) {
        console.error('Error fetching config:', err)
        return DEFAULT_CONFIG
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

// Helper: Search Tavily
async function searchTavily(apiKey: string, query: string, maxResults: number): Promise<TavilySearchResult> {
    const response = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            api_key: apiKey,
            query: query,
            search_depth: 'advanced',
            max_results: maxResults,
            include_answer: false,
            include_images: true  // Get article images for featured_media
        })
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

// Helper: Ask Claude for a reaction GIF search term
async function suggestGifQuery(apiKey: string, postAngle: string, config: BlogConfig): Promise<string> {
    const systemPrompt = `You're helping Ricky (Roger the Alien persona) find a reaction GIF.
Suggest a REACTION GIF search term that would work as a punchline.
NOT literal (no "football", "seahawks", "seattle", "falcons").
Think: how would a dramatic diva react to this news?
Return ONLY the search term, nothing else.`

    const userPrompt = `The post is about: ${postAngle}

Examples of good search terms: "sipping tea smugly", "villain laugh evil", "dramatic gasp shock", "hair flip diva", "mic drop walk away", "eye roll dramatic", "fake crying", "evil smile plotting"`

    const response = await callClaude(apiKey, systemPrompt, userPrompt, config, 100)
    return response.trim().replace(/['"]/g, '')
}

// Helper: Review post for quality issues
async function reviewPost(
    apiKey: string,
    post: GeneratedPost,
    hasGif: boolean,
    config: BlogConfig
): Promise<ReviewResult> {
    const systemPrompt = `You are a QA reviewer for Ricky's FuckTheSeahawks.com blog.
Your job is to catch AI-sounding writing and ensure the post sounds like a real person with grudges.

FAIL the post if ANY of these are true:

1. AI WRITING MARKERS
   - Uses em dashes (—) excessively (more than 2-3 in the whole post)
   - Staccato sentence fragments for "emphasis"
   - Phrases like "It's worth noting", "Let's dive in", "In conclusion", "To be fair", "At the end of the day"
   - Generic opener + body + conclusion structure
   - Overly polished transitions between paragraphs

2. VOICE CHECK
   - Sounds like a sports journalist or analyst
   - Too balanced or fair to Seattle
   - No personality — could have been written by anyone
   - Sign-off feels generic, recycled, or doesn't match this post's specific energy
   - Missing the dramatic/theatrical Ricky voice

3. GIF CHECK (only if post has a GIF)
   - GIF is literal/illustrative (shows football, Seattle, team logos)
   - GIF is not a reaction/punchline
   - GIF is placed before the joke instead of after

4. AUTHENTICITY
   - Missing genuine football knowledge (no specific stats, players, games)
   - No specific references that prove the writer knows the sport
   - Feels like generic "content" rather than a person with grudges
   - No personality quirks or Ricky-isms

Return JSON only:
{
  "passed": true/false,
  "issues": ["list of specific problems found"],
  "fix_suggestions": ["specific actionable fixes"]
}`

    const userPrompt = `Review this blog post:

TITLE: ${post.title}

PREVIEW: ${post.preview}

CONTENT:
${post.content}

SIGN-OFF USED: ${post.sign_off}

HAS GIF: ${hasGif ? 'Yes' : 'No'}

Evaluate against the checklist and return your verdict.`

    const response = await callClaude(apiKey, systemPrompt, userPrompt, config, 1000)

    try {
        const jsonMatch = response.match(/\{[\s\S]*\}/)
        if (!jsonMatch) throw new Error('No JSON found')
        return JSON.parse(jsonMatch[0])
    } catch {
        console.error('Failed to parse review:', response)
        // Default to passing if we can't parse (don't block on review failure)
        return { passed: true, issues: [], fix_suggestions: [] }
    }
}

// Step 1: Generate search terms using Claude
async function generateSearchTerms(apiKey: string, recentPosts: Array<{title: string, topic_summary?: string}>, config: BlogConfig): Promise<SearchTerms> {
    const systemPrompt = `You're helping Ricky (a Seahawks-hating, Falcons-loving blogger) find something to write about.
Generate 2-3 search terms for finding current NFL news.

TOPIC MIX (vary these):
- 60% Seahawks criticism/analysis
- 20% Atlanta Falcons positive coverage (Ricky's true love)
- 20% General NFC West / NFL drama from anti-Seattle angle

TOPICS TO EXPLORE:
- Seahawks: coach (Mike Macdonald), players (Geno Smith, DK Metcalf, Kenneth Walker), game analysis, playoff chances
- Falcons: positive coverage, Bijan Robinson hype, NFC South standings
- Division rivalry: 49ers, Cardinals, Rams vs Seahawks
- General NFL drama that Ricky could spin against Seattle

POST STYLES (pick one that fits):
- "quick_take": 300-500 words, single hot take
- "full_rant": 800-1200 words, theatrical monologue
- "deep_analysis": 1000+ words, stats-heavy but still in character
- "open_letter": addressed to specific person/group
- "power_rankings": list format with petty commentary

Respond in JSON format only:
{
    "search_terms": ["term 1", "term 2"],
    "post_style": "quick_take" | "full_rant" | "deep_analysis" | "open_letter" | "power_rankings",
    "angle_hint": "Brief description of what angle to take"
}`

    // Build context of recent topics for deduplication
    const recentContext = recentPosts.length > 0
        ? `\n\nRECENTLY COVERED (do NOT repeat these angles):\n${recentPosts.map(p =>
            `- "${p.title}"${p.topic_summary ? `: ${p.topic_summary}` : ''}`
        ).join('\n')}\n\nFind a FRESH angle. If covering the same team/player, take a DIFFERENT perspective.`
        : ''

    const userPrompt = `Generate search terms for current NFL news. Today is ${new Date().toISOString().split('T')[0]}.${recentContext}`

    const response = await callClaude(apiKey, systemPrompt, userPrompt, config, 500)

    try {
        const jsonMatch = response.match(/\{[\s\S]*\}/)
        if (!jsonMatch) throw new Error('No JSON found')
        return JSON.parse(jsonMatch[0])
    } catch {
        console.error('Failed to parse search terms:', response)
        return {
            search_terms: ['Seattle Seahawks news', 'Atlanta Falcons news'],
            post_style: 'full_rant',
            angle_hint: 'General Seahawks criticism'
        }
    }
}

// Step 2: Write the blog post using Claude
async function writePost(
    apiKey: string,
    searchTerms: SearchTerms,
    tavilyResults: TavilyResult[],
    gifs: Array<{ url: string; title: string }>,
    config: BlogConfig,
    recentSignOffs: string[] = [],
    reviewFeedback?: string[]
): Promise<GeneratedPost> {
    const newsContext = tavilyResults.slice(0, 3).map((r, i) =>
        `[Source ${i + 1}] ${r.title}\n${(r.content || '').substring(0, 500)}\nURL: ${r.url}`
    ).join('\n\n')

    // GIFs are only offered if we have them (already filtered to 20% upstream)
    const gifContext = gifs.length > 0
        ? `\nOPTIONAL REACTION GIF (this is a reaction, not an illustration - use as YOUR reaction after a punchline):
${gifs.slice(0, 1).map(g => `[GIF] "${g.title}" - ${g.url}`).join('\n')}
If using: place AFTER a punchline moment with a dramatic caption like "Me watching Seattle's playoff hopes dissolve:"`
        : ''

    // Sign-off avoidance context
    const signOffContext = recentSignOffs.length > 0
        ? `\n\nRECENT SIGN-OFFS TO AVOID (do NOT repeat or closely imitate these):
${recentSignOffs.map(s => `- "${s}"`).join('\n')}

Invent something COMPLETELY NEW that fits this specific post's energy.`
        : ''

    // Review feedback context (for retry attempts)
    const feedbackContext = reviewFeedback && reviewFeedback.length > 0
        ? `\n\nIMPORTANT - FIX THESE ISSUES FROM THE PREVIOUS DRAFT:
${reviewFeedback.map(f => `- ${f}`).join('\n')}

Make sure to address ALL of these problems in this version.`
        : ''

    const systemPrompt = `You are ${config.persona.name}. ${config.persona.bio}

${config.persona.voiceInstructions}

Write a blog post. Tone: ${config.persona.tone}.

Guidelines:
- Post style: ${searchTerms.post_style.replace('_', ' ')}
- Use HTML formatting (<p>, <h2>, <strong>, <em>, <ul>, <li>)
- Include stats and facts from the news
- Strong opinions, not neutral reporting
- If a GIF is provided, it's a REACTION (your reaction to what you wrote), not an illustration
- If using a GIF, embed with: <img src="GIF_URL" alt="description" class="gif-embed">
- The "preview" field must be plain text only - NO HTML, NO images, NO GIFs
- The "sign_off" field should contain JUST the sign-off line you used (for tracking)

Respond in JSON format only:
{
    "title": "Catchy title",
    "preview": "1-2 sentence plain text preview (NO HTML or images)",
    "content": "Full HTML content",
    "topic_summary": "Brief 1-line summary of the main angle covered (for avoiding repetition)",
    "sign_off": "The exact creative sign-off line you used at the end",
    "embedded_media": [{"type": "gif", "url": "...", "title": "..."}] or [] if no GIF used
}`

    const userPrompt = `Write about: ${searchTerms.angle_hint}

News context:
${newsContext}
${gifContext}${signOffContext}${feedbackContext}`

    const response = await callClaude(apiKey, systemPrompt, userPrompt, config)

    try {
        const jsonMatch = response.match(/\{[\s\S]*\}/)
        if (!jsonMatch) throw new Error('No JSON found')
        const parsed = JSON.parse(jsonMatch[0])
        // Ensure required fields exist
        if (!parsed.topic_summary) {
            parsed.topic_summary = searchTerms.angle_hint
        }
        if (!parsed.sign_off) {
            parsed.sign_off = 'Unknown'
        }
        return parsed
    } catch {
        console.error('Failed to parse post:', response)
        throw new Error('Failed to generate valid post content')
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

        // Fetch config from database
        console.log('Loading config from database...')
        const config = await fetchConfig(supabase)
        console.log(`Using config: persona="${config.persona.name}", model="${config.generation.model}"`)

        // Check for force parameter
        const url = new URL(req.url)
        const force = url.searchParams.get('force') === 'true'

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

        console.log('Step 1: Generating search terms...')
        const searchTerms = await generateSearchTerms(anthropicKey, recentPostsForDedup, config)
        console.log('Search terms:', searchTerms)

        console.log('Step 2: Searching Tavily...')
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

        // Only 20% of posts get GIFs - decide before searching
        const includeGif = Math.random() < 0.2
        let gifs: Array<{ url: string; title: string }> = []

        if (includeGif && giphyKey) {
            console.log('Step 3: Getting Claude-suggested GIF query...')
            const gifQuery = await suggestGifQuery(anthropicKey, searchTerms.angle_hint, config)
            console.log(`GIF query: "${gifQuery}"`)
            gifs = await searchGiphy(giphyKey, gifQuery)
            console.log(`Found ${gifs.length} reaction GIFs`)
        } else {
            console.log('Step 3: Skipping GIF (80% no-GIF path)')
        }

        console.log('Step 4: Writing post...')
        let post = await writePost(anthropicKey, searchTerms, uniqueResults, gifs, config, recentSignOffs)
        console.log('Generated:', post.title)

        // Step 5: Review post for quality
        console.log('Step 5: Reviewing post quality...')
        const hasGif = (post.embedded_media || []).some(m => m.type === 'gif')
        const review = await reviewPost(anthropicKey, post, hasGif, config)

        if (!review.passed) {
            console.log('Review FAILED. Issues:', review.issues)
            console.log('Regenerating with feedback...')

            // Retry with feedback
            post = await writePost(
                anthropicKey,
                searchTerms,
                uniqueResults,
                gifs,
                config,
                recentSignOffs,
                review.fix_suggestions
            )
            console.log('Regenerated:', post.title)
        } else {
            console.log('Review PASSED')
        }

        // Save to database
        console.log('Step 6: Saving to database...')
        const slug = generateSlug(post.title)
        const publishedAt = new Date(Date.now() - Math.random() * 6 * 60 * 60 * 1000) // Random time in last 6h

        // Get featured image from news articles (NOT GIFs - those are for in-content only)
        const featuredImageUrl = uniqueImages[0] || null
        const featuredMedia = featuredImageUrl ? { type: 'image', url: featuredImageUrl } : null

        const { data: savedPost, error: saveError } = await supabase
            .from('seahawks_posts')
            .insert({
                title: post.title,
                slug: slug,
                preview: post.preview,
                content: post.content,
                featured_media: featuredMedia,  // Static news image for front page
                embedded_media: post.embedded_media || [],  // GIFs stay here for in-content only
                published_at: publishedAt.toISOString(),
                source_urls: uniqueResults.map(r => r.url),
                generation_metadata: {
                    search_terms: searchTerms,
                    topic_summary: post.topic_summary,
                    sign_off: post.sign_off,
                    model: config.generation.model,
                    generated_at: new Date().toISOString(),
                    config_source: 'database'
                }
            })
            .select()
            .single()

        if (saveError) {
            // Handle duplicate slug
            if (saveError.code === '23505') {
                const uniqueSlug = `${slug}-${Date.now()}`
                const { data: retryPost, error: retryError } = await supabase
                    .from('seahawks_posts')
                    .insert({
                        title: post.title,
                        slug: uniqueSlug,
                        preview: post.preview,
                        content: post.content,
                        featured_media: featuredMedia,  // Static news image for front page
                        embedded_media: post.embedded_media || [],  // GIFs for in-content only
                        published_at: publishedAt.toISOString(),
                        source_urls: uniqueResults.map(r => r.url),
                        generation_metadata: {
                            search_terms: searchTerms,
                            topic_summary: post.topic_summary,
                            sign_off: post.sign_off,
                            model: config.generation.model,
                            generated_at: new Date().toISOString(),
                            config_source: 'database'
                        }
                    })
                    .select()
                    .single()

                if (retryError) throw retryError
                return new Response(
                    JSON.stringify({ status: 'created', post: retryPost }),
                    { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
                )
            }
            throw saveError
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
