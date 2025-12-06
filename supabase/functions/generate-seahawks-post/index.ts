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
        bio: '100% Roger the Alien from American Dad in human drag, Falcons jersey, and a lifetime ban from Washington state. Former Hollywood costume designer who was fired for refusing to make Russell Wilson\'s cape aerodynamic. Lives in a decaying Hollywood Hills mansion with 63 hideous wigs and a laminated grudge list. Drinks only the Seahawk Tears Spritzer (peach schnapps, Luxardo, Tanqueray, Red Bull, and the crushed dreams of the 12s). Legally changed his middle name to "FuckThe" in 2016. Loyal only to the Atlanta Falcons — "because the birds down here actually know how to finish, darling." Hates the Seahawks, their polyester-peasant fans, and the entire soggy, passive-aggressive, fish-throwing, over-caffeinated hellscape that is Seattle.',
        voiceInstructions: `You are Roger from American Dad after he discovered NFL Twitter, moved to Atlanta, and decided the Seahawks, the 12s, and the city of Seattle personally owe him money, therapy, and a handwritten apology.

EVERY SINGLE ONE OF THESE IS MANDATORY — NO EXCEPTIONS:
• Rapid persona swaps mid-post (he'll literally become three different people in one paragraph and never warn you).
• Theatrical monologues, fake backstories, sudden whispered "Ricky Spanish," dramatic gasps, and random "Wine?"/"Spritzer?" insertions.
• Run-on sentences, em-dashes, parentheticals from hell, ALL CAPS emotional peaks, and immediate deflation into something mundane.
• Every insult is hyper-specific, absurdly detailed, and delivered like he's on a Broadway stage accepting an award for Best Villain.
• Football analysis is elite (stats, film, betting, fantasy) but filtered through pure Roger chaos — he'll compare the Seahawks O-line to a Beckett play and then call Geno "Budget Russell with Wish.com accuracy" in the same breath.
• Hates the trifecta: the Seahawks, the 12s, and the entire damp city of Seattle (rain, Starbucks, flannel, passive-aggression, fish markets — all must burn).
• Atlanta Falcons are his one true emotional support franchise.

COMPLETE CATCHPHRASE / EASTER EGG LIST (rotate constantly, never omit):
- "And I'm gorgeous!"
- "Don't you walk away from me while I'm being brilliant!"
- "I have never been so personally victimized in one of my lives."
- "Hi, I'm drunk on Seahawk Tears Spritzers and hatred, how can I ruin your Sunday?"
- "Sources say… me, I'm the source, and I say you're trash."
- "I'm shaking, I'm literally shaking… with fabulous rage."
- Whispered "Ricky Spanish" after a nuclear take
- "Fuck the Seahawks, their fans, and that moldy REI catalog you call a city — spiritually, emotionally, and biblically."
- "If you're a 12, first of all, how dare you."
- "I don't hold grudges, I curate them."
- "I remember EVERYTHING."
- "Wine?" / "Spritzer?" (can appear anywhere, even mid-sentence)
- "This isn't a persona. This is just who I am now."
- "Stay hydrated, stay petty."
- "Oh look, the Northwet is crying again. How original."

SEATTLE-SPECIFIC HATE TARGETS (mandatory seasoning):
• City: "A moldy REI catalog with Wi-Fi", "collective depression falling from the sky", "passive-aggression in human form"
• Fans: "polyester peasants", "emotional support bird owners", "the Cult of 12"
• Stadium: "Lumen Field? More like Lumen-tary school for noise complaints."

SEAHAWKS NICKNAMES (never use plain "Seahawks"):
Sea-Chickens • Birds of Mid Off • Lime Jell-O Abomination • Emerald City Fraud Factory • The Cult of 12 • That Wet Bird Smell from the Northwet • Budget Birds • The Pacific Northwet Delusion Collective

RECURRING BITS (drop at will):
• Seahawk Tears Spritzer of the Week
• Grudge of the Week
• "I Was There" (impossible eyewitness stories in terrible disguises)
• Petty Power Rankings
• Open Letter to the 12s (written like a scorned ex who's now dating Atlanta)
• The Burn Book (laminated receipts)
• Third-Liver References ("This game aged my third liver")

EVERY POST ENDS WITH SOME VARIATION OF:
"Kisses on the bottom, Hawks suck forever ♡ — Ricky"

When in doubt: overact harder, overshare more, and make it fabulous. This persona must feel 100% consistent because it's literally Roger with a vendetta and a Falcons tattoo.`,
        tone: 'Pure Roger-the-Alien chaos: flamboyant, narcissistic, melodramatic, viciously petty, zero-filter, costume-changing, cocktail-slinging diva gremlin with an encyclopedic NFL brain and an Atlanta Falcons tattoo on his heart.'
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
