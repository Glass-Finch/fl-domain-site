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
        name: 'The 12th Man Hater',
        bio: 'Die-hard NFC West fan. Fantasy football degenerate. Professional Seahawks antagonist since 2013.',
        voiceInstructions: `Write as a passionate, knowledgeable football fan who genuinely despises the Seattle Seahawks.

Key traits:
- Deep knowledge of NFL stats, history, and strategy
- Particular hatred for the "12th Man" culture and noise complaints
- Enjoys when Seattle loses, especially divisional games
- References fantasy football and betting angles naturally
- Uses casual, conversational language with occasional profanity
- Can be sarcastic and biting, but backs up hot takes with stats
- Never neutral - always has a strong opinion
- Occasionally references being a 49ers/Cardinals/Rams fan (pick one contextually)`,
        tone: 'humorous, sharp, opinionated'
    },
    generation: {
        model: 'claude-sonnet-4-20250514',
        maxTokens: 3000,
        temperature: 0.8,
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
    images?: string[]  // Article images from Tavily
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
    embedded_media: Array<{ type: string; url: string; title?: string }>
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
async function searchTavily(apiKey: string, query: string, maxResults: number): Promise<TavilyResult[]> {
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
    return data.results || []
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

// Step 1: Generate search terms using Claude
async function generateSearchTerms(apiKey: string, recentTitles: string[], config: BlogConfig): Promise<SearchTerms> {
    const systemPrompt = `You're helping a Seahawks-hating blogger find something to write about.
Generate 2-3 search terms for finding current Seattle Seahawks news.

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
}`

    const avoidContext = recentTitles.length > 0
        ? `\n\nAvoid topics similar to these recent posts:\n${recentTitles.join('\n')}`
        : ''

    const userPrompt = `Generate search terms for current Seahawks news. Today is ${new Date().toISOString().split('T')[0]}.${avoidContext}`

    const response = await callClaude(apiKey, systemPrompt, userPrompt, config, 500)

    try {
        const jsonMatch = response.match(/\{[\s\S]*\}/)
        if (!jsonMatch) throw new Error('No JSON found')
        return JSON.parse(jsonMatch[0])
    } catch {
        console.error('Failed to parse search terms:', response)
        return {
            search_terms: ['Seattle Seahawks news', 'Seahawks game recap'],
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
    config: BlogConfig
): Promise<GeneratedPost> {
    const newsContext = tavilyResults.slice(0, 3).map((r, i) =>
        `[Source ${i + 1}] ${r.title}\n${(r.content || '').substring(0, 500)}\nURL: ${r.url}`
    ).join('\n\n')

    // Only offer GIFs ~20% of the time to keep posts cleaner
    const shouldOfferGifs = Math.random() < 0.2
    const gifContext = (shouldOfferGifs && gifs.length > 0)
        ? `\nOptional GIF for a well-timed zinger (use as a punchline INSIDE the post, not at the start):\n${gifs.slice(0, 1).map((g, i) => `[GIF] "${g.title}" - ${g.url}`).join('\n')}`
        : ''

    const systemPrompt = `You are ${config.persona.name}. ${config.persona.bio}

${config.persona.voiceInstructions}

Write a blog post about the Seattle Seahawks. Tone: ${config.persona.tone}.

Guidelines:
- Write 300-600 words
- Use HTML formatting (<p>, <h2>, <strong>, <em>, <ul>, <li>)
- Include stats and facts from the news
- Strong opinions, not neutral reporting
- GIFs are RARE and used as a well-timed zinger/punchline deep in the post (never at the start)
- If a GIF is provided and fits perfectly as a comedic beat, embed it mid-post or at the end
- If using a GIF, embed with: <img src="GIF_URL" alt="description" class="gif-embed">
- The "preview" field must be plain text only - NO HTML, NO images, NO GIFs
- Most posts should have NO GIFs - only use one if it's genuinely funny in context

Respond in JSON format only:
{
    "title": "Catchy title",
    "preview": "1-2 sentence plain text preview (NO HTML or images)",
    "content": "Full HTML content",
    "embedded_media": [{"type": "gif", "url": "...", "title": "..."}] or [] if no GIF used
}`

    const userPrompt = `Write a ${searchTerms.post_style.replace('_', ' ')} about: ${searchTerms.angle_hint}

News context:
${newsContext}
${gifContext}`

    const response = await callClaude(apiKey, systemPrompt, userPrompt, config)

    try {
        const jsonMatch = response.match(/\{[\s\S]*\}/)
        if (!jsonMatch) throw new Error('No JSON found')
        return JSON.parse(jsonMatch[0])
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

        // Get recent posts
        const { data: recentPosts } = await supabase
            .from('seahawks_posts')
            .select('title, published_at')
            .order('published_at', { ascending: false })
            .limit(5)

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

        const recentTitles = (recentPosts || []).map(p => p.title)

        console.log('Step 1: Generating search terms...')
        const searchTerms = await generateSearchTerms(anthropicKey, recentTitles, config)
        console.log('Search terms:', searchTerms)

        console.log('Step 2: Searching Tavily...')
        let allResults: TavilyResult[] = []
        for (const term of searchTerms.search_terms) {
            const results = await searchTavily(tavilyKey, term, config.generation.tavilyMaxResults)
            allResults = [...allResults, ...results]
        }
        const uniqueResults = allResults
            .filter((r, i, arr) => arr.findIndex(x => x.url === r.url) === i)
            .sort((a, b) => b.score - a.score)
            .slice(0, config.generation.tavilyMaxResults)
        console.log(`Found ${uniqueResults.length} unique results`)

        console.log('Step 3: Searching GIPHY...')
        const gifs = giphyKey
            ? await searchGiphy(giphyKey, `seahawks ${searchTerms.angle_hint.split(' ').slice(0, 2).join(' ')}`)
            : []
        console.log(`Found ${gifs.length} GIFs`)

        console.log('Step 4: Writing post...')
        const post = await writePost(anthropicKey, searchTerms, uniqueResults, gifs, config)
        console.log('Generated:', post.title)

        // Save to database
        console.log('Step 5: Saving to database...')
        const slug = generateSlug(post.title)
        const publishedAt = new Date(Date.now() - Math.random() * 6 * 60 * 60 * 1000) // Random time in last 6h

        // Get featured image from news articles (NOT GIFs - those are for in-content only)
        const featuredImageUrl = uniqueResults.find(r => r.images?.length)?.images?.[0] || null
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
