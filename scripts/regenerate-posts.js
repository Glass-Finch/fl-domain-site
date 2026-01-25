/**
 * One-time script to regenerate posts 67 and 68 through the updated pipeline.
 *
 * Uses saved source_urls to re-fetch content via Tavily, then runs through:
 * Draft (Gemini) → Editor (Claude) → QA (Gemini) → Code Validation → Save
 *
 * Usage:
 *   ANTHROPIC_API_KEY=... GOOGLE_API_KEY=... TAVILY_API_KEY=... node scripts/regenerate-posts.js [postId]
 *
 * If postId is provided, only regenerates that post. Otherwise regenerates both 67 and 68.
 */

const { createClient } = require('@supabase/supabase-js')

// Supabase setup - requires SUPABASE_KEY env var
const SUPABASE_URL = 'https://qgyxffmvtnjgwdnrpvaz.supabase.co'
const SUPABASE_KEY = process.env.SUPABASE_KEY

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY)

// API Keys from environment
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY
const GOOGLE_API_KEY = process.env.GOOGLE_API_KEY
const TAVILY_API_KEY = process.env.TAVILY_API_KEY

// Model configuration (matches edge function)
const MODELS = {
    draft: 'gemini-2.5-pro',
    editor: 'claude-sonnet-4-5-20250929',
    qa: 'gemini-2.5-pro'
}

// ============================================================================
// API HELPERS
// ============================================================================

async function callClaude(systemPrompt, userPrompt, maxTokens = 3000) {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-api-key': ANTHROPIC_API_KEY,
            'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
            model: MODELS.editor,
            max_tokens: maxTokens,
            temperature: 0.75,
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

async function callGemini(systemPrompt, userPrompt, maxTokens = 3000) {
    const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${MODELS.draft}:generateContent`,
        {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': GOOGLE_API_KEY
            },
            body: JSON.stringify({
                system_instruction: { parts: [{ text: systemPrompt }] },
                contents: [{ parts: [{ text: userPrompt }] }],
                generationConfig: { temperature: 0.75, maxOutputTokens: maxTokens }
            })
        }
    )

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`Gemini API error: ${response.status} - ${error}`)
    }

    const data = await response.json()
    if (!data.candidates?.[0]?.content?.parts?.[0]?.text) {
        throw new Error(`Gemini returned no content: ${JSON.stringify(data)}`)
    }
    return data.candidates[0].content.parts[0].text
}

async function searchTavilyByUrl(url) {
    // Use Tavily's extract endpoint to get content from specific URL
    const response = await fetch('https://api.tavily.com/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            api_key: TAVILY_API_KEY,
            urls: [url]
        })
    })

    if (!response.ok) {
        const error = await response.text()
        console.warn(`Tavily extract failed for ${url}: ${error}`)
        return null
    }

    const data = await response.json()
    return data.results?.[0] || null
}

// ============================================================================
// CONFIG LOADING
// ============================================================================

async function fetchConfig() {
    const { data, error } = await supabase
        .from('app_settings')
        .select('setting_value')
        .eq('setting_key', 'sports_blog_config')
        .single()

    if (error || !data) {
        throw new Error(`Failed to load config: ${error?.message}`)
    }

    return data.setting_value.seahawks
}

async function fetchRecentMemory(daysBack = 30) {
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

    const jokes = [], metaphors = [], signoffs = []
    for (const item of data) {
        if (item.type === 'joke' && jokes.length < 20) {jokes.push(item.content)}
        if (item.type === 'metaphor' && metaphors.length < 20) {metaphors.push(item.content)}
        if (item.type === 'signoff' && signoffs.length < 10) {signoffs.push(item.content)}
    }
    return { jokes, metaphors, signoffs }
}

// ============================================================================
// PIPELINE STEPS
// ============================================================================

async function draftPost(config, searchTerms, tavilyResults, recentSignOffs = [], reviewFeedback = []) {
    // Use FULL content, not truncated (fixing issue #111)
    const newsContext = tavilyResults.map((r, i) =>
        `[Source ${i + 1}] ${r.title || r.url}\n${r.content || r.raw_content || ''}`
    ).join('\n\n')

    const signOffAvoidance = recentSignOffs.length > 0
        ? `\n\nSign-offs to avoid: ${recentSignOffs.slice(0, 5).join(', ')}`
        : ''

    const feedbackContext = reviewFeedback.length > 0
        ? `\n\nFIX THESE ISSUES FROM EDITOR: ${reviewFeedback.join('. ')}`
        : ''

    const systemPrompt = config.persona.writerPrompt

    const userPrompt = `Here's something to rant about:

${newsContext}

Angle to riff on: ${searchTerms.angle_hint}
Style: ${searchTerms.post_style.replace('_', ' ')}
${signOffAvoidance}${feedbackContext}

Be Roger. Turn it up.`

    return callGemini(systemPrompt, userPrompt)
}

async function formatPost(config, draftContent, searchTerms, recentTopics = [], memory = {}, qaFeedback = []) {
    const avoidance = config.persona.avoidance || {}
    const stageDirections = avoidance.stageDirections || ['*whispers*', '*adjusts*', '*shake*', '*sips*', '(sighs)', '(laughs)']
    const aiPhrases = avoidance.aiPhrases || ['masterclass', 'dive in', 'at the end of the day', "it's worth noting"]

    const recentTopicsContext = recentTopics.length > 0
        ? `\nRECENT TOPICS (avoid similar angles):\n${recentTopics.slice(0, 5).map(t => `- "${t}"`).join('\n')}`
        : ''

    let memoryContext = ''
    if (memory.jokes?.length > 0 || memory.metaphors?.length > 0 || memory.signoffs?.length > 0) {
        memoryContext = '\n=== DO NOT REUSE THESE (recently used) ===\n'
        if (memory.jokes?.length > 0) {memoryContext += `\nRECENT JOKES:\n${memory.jokes.slice(0, 10).map(j => `- "${j}"`).join('\n')}`}
        if (memory.metaphors?.length > 0) {memoryContext += `\nRECENT METAPHORS:\n${memory.metaphors.slice(0, 10).map(m => `- "${m}"`).join('\n')}`}
        if (memory.signoffs?.length > 0) {memoryContext += `\nRECENT SIGN-OFFS:\n${memory.signoffs.slice(0, 5).map(s => `- "${s}"`).join('\n')}`}
    }

    const qaSection = qaFeedback.length > 0
        ? `\n=== QA FOUND THESE ISSUES - YOU MUST FIX ===\n${qaFeedback.map(f => `- ${f}`).join('\n')}\n`
        : ''

    const systemPrompt = `${config.persona.editorPrompt}
${qaSection}
=== CONTENT MIX CHECK ===
INTENDED CATEGORY: ${searchTerms.category?.replace('_', ' ').toUpperCase() || 'SEAHAWKS NEWS'}
INTENDED ANGLE: ${searchTerms.angle_hint}
${recentTopicsContext}
${memoryContext}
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

    const response = await callClaude(systemPrompt, userPrompt, 2500)

    try {
        const jsonMatch = response.match(/\{[\s\S]*\}/)
        if (!jsonMatch) {throw new Error('No JSON found')}
        const parsed = JSON.parse(jsonMatch[0])
        parsed.needs_rewrite = parsed.needs_rewrite || false
        parsed.rewrite_feedback = parsed.rewrite_feedback || []
        parsed.topic_summary = parsed.topic_summary || searchTerms.angle_hint
        parsed.sign_off = parsed.sign_off || 'Unknown'
        parsed.embedded_media = parsed.embedded_media || []
        return parsed
    } catch {
        console.error('Failed to parse editor response:', response)
        throw new Error('Failed to edit post content')
    }
}

async function reviewPost(config, post, hasGif = false) {
    const systemPrompt = `You are QA for Maqqi's blog. STRICT pass/fail checking.

${config.persona.qaRubric}

=== YOUR JOB ===
- Check ALL auto-fail conditions strictly
- If ANY auto-fail triggered: set needs_rewrite: true and list the issues
- If no auto-fails but minor formatting issues: you may fix them

=== MEMORY EXTRACTION (REQUIRED) ===
Extract to prevent repetition:
- extracted_jokes: 1-3 memorable jokes
- extracted_metaphors: 1-3 vivid metaphors
- extracted_signoff: The exact sign-off text

Return JSON only:
{
    "passed": true/false,
    "needs_rewrite": true/false,
    "issues": ["specific rule violations"],
    "positives": ["what's working well"],
    "edited_content": "...(only for minor fixes)...",
    "edited_title": "...(only if format wrong)...",
    "edited_preview": "...(only if too long)...",
    "extracted_jokes": [],
    "extracted_metaphors": [],
    "extracted_signoff": ""
}`

    const userPrompt = `QA check this post:

TITLE: ${post.title}
PREVIEW: ${post.preview}
CONTENT:
${post.content}
SIGN-OFF: ${post.sign_off}
HAS GIF: ${hasGif ? 'Yes' : 'No'}`

    const response = await callGemini(systemPrompt, userPrompt)

    try {
        const jsonMatch = response.match(/\{[\s\S]*\}/)
        if (!jsonMatch) {throw new Error('No JSON found')}
        const parsed = JSON.parse(jsonMatch[0])
        parsed.needs_rewrite = parsed.needs_rewrite || false
        parsed.issues = parsed.issues || []
        parsed.positives = parsed.positives || []
        return parsed
    } catch {
        console.error('Failed to parse QA response:', response)
        return { passed: true, needs_rewrite: false, issues: [], positives: [] }
    }
}

function validatePostContent(content, title) {
    const errors = []
    const textToCheck = `${title} ${content}`.toLowerCase()

    // Forbidden names
    const forbiddenNames = ['klaus', 'stan smith', 'francine', 'steve smith', 'hayley',
                           'jeff fischer', 'langley falls', 'cia headquarters']
    for (const name of forbiddenNames) {
        if (textToCheck.includes(name)) {
            errors.push(`Contains forbidden name: "${name}"`)
        }
    }

    // Stage directions
    const stageDirections = ['*whispers*', '*adjusts*', '*shakes*', '*sips*', '*sighs*',
                            '*laughs*', '*pauses*', '*winks*', '(sighs)', '(laughs)']
    for (const sd of stageDirections) {
        if (content.toLowerCase().includes(sd)) {
            errors.push(`Contains stage direction: "${sd}"`)
        }
    }

    // Forbidden formatting
    if (/<h[1-6][^>]*>/i.test(content)) {errors.push('Contains header tags')}
    if (/<ul>|<ol>|<li>/i.test(content)) {errors.push('Contains list tags')}

    return { valid: errors.length === 0, errors }
}

// ============================================================================
// MAIN REGENERATION FLOW
// ============================================================================

async function regeneratePost(postId) {
    console.log(`\n${'='.repeat(60)}`)
    console.log(`REGENERATING POST ${postId}`)
    console.log('='.repeat(60))

    // Step 1: Fetch the post
    console.log('\n[1/8] Fetching post data...')
    const { data: post, error: fetchError } = await supabase
        .from('seahawks_posts')
        .select('*')
        .eq('id', postId)
        .single()

    if (fetchError || !post) {
        throw new Error(`Failed to fetch post ${postId}: ${fetchError?.message}`)
    }

    console.log(`  Title: ${post.title}`)
    console.log(`  Source URLs: ${post.source_urls?.length || 0}`)

    if (!post.source_urls || post.source_urls.length === 0) {
        throw new Error(`Post ${postId} has no source_urls - cannot regenerate`)
    }

    // Step 2: Fetch content from source URLs via Tavily
    console.log('\n[2/8] Fetching content from source URLs via Tavily...')
    const tavilyResults = []
    for (const url of post.source_urls) {
        console.log(`  Fetching: ${url}`)
        const result = await searchTavilyByUrl(url)
        if (result) {
            tavilyResults.push(result)
            console.log(`    ✓ Got ${(result.raw_content || result.content || '').length} chars`)
        } else {
            console.log(`    ✗ Failed to fetch`)
        }
    }

    if (tavilyResults.length === 0) {
        throw new Error(`Could not fetch any content from source URLs`)
    }

    // Step 3: Load config and memory
    console.log('\n[3/8] Loading config and memory...')
    const config = await fetchConfig()
    const memory = await fetchRecentMemory()
    console.log(`  Memory: ${memory.jokes.length} jokes, ${memory.metaphors.length} metaphors, ${memory.signoffs.length} signoffs`)

    // Build search terms from saved metadata
    const searchTerms = post.generation_metadata?.search_terms || {
        angle_hint: post.generation_metadata?.topic_summary || 'Seahawks criticism',
        post_style: 'full_rant',
        category: 'seahawks_news'
    }
    console.log(`  Angle: ${searchTerms.angle_hint}`)

    // Get recent sign-offs to avoid
    const { data: recentPosts } = await supabase
        .from('seahawks_posts')
        .select('generation_metadata')
        .order('published_at', { ascending: false })
        .limit(10)

    const recentSignOffs = (recentPosts || [])
        .map(p => p.generation_metadata?.sign_off)
        .filter(Boolean)
        .slice(0, 5)

    const recentTopics = (recentPosts || [])
        .map(p => p.generation_metadata?.topic_summary)
        .filter(Boolean)
        .slice(0, 10)

    // Step 4: Draft
    console.log('\n[4/8] Drafting with Gemini...')
    let draft = await draftPost(config, searchTerms, tavilyResults, recentSignOffs)
    console.log(`  Draft: ${draft.length} chars`)

    // Step 5: Editor pass
    console.log('\n[5/8] Editor pass with Claude...')
    let edited = await formatPost(config, draft, searchTerms, recentTopics, memory)

    if (edited.needs_rewrite) {
        console.log(`  Editor bounced: ${edited.rewrite_feedback.join('; ')}`)
        console.log('  Redrafting...')
        draft = await draftPost(config, searchTerms, tavilyResults, recentSignOffs, edited.rewrite_feedback)
        edited = await formatPost(config, draft, searchTerms, recentTopics, memory)
    }

    console.log(`  Title: ${edited.title}`)

    // Step 6: QA
    console.log('\n[6/8] QA check...')
    let review = await reviewPost(config, edited)

    if (review.needs_rewrite) {
        console.log(`  QA bounced: ${review.issues.join('; ')}`)
        const qaFeedback = [...review.issues.map(i => `ISSUE: ${i}`), ...(review.positives || []).map(p => `PRESERVE: ${p}`)]
        edited = await formatPost(config, edited.content, searchTerms, recentTopics, memory, qaFeedback)
        review = await reviewPost(config, edited)
    }

    // Apply QA minor edits
    if (review.edited_content) {edited.content = review.edited_content}
    if (review.edited_title) {edited.title = review.edited_title}
    if (review.edited_preview) {edited.preview = review.edited_preview}

    console.log(`  QA: ${review.passed ? 'PASSED' : 'Issues noted'}`)

    // Step 7: Code validation
    console.log('\n[7/8] Code validation...')
    const validation = validatePostContent(edited.content, edited.title)
    if (!validation.valid) {
        console.error(`  FAILED: ${validation.errors.join(', ')}`)
        throw new Error(`Code validation failed: ${validation.errors.join(', ')}`)
    }
    console.log('  ✓ Passed')

    // Step 8: Archive old content and update
    console.log('\n[8/8] Archiving and updating...')

    // Archive to history
    const { error: archiveError } = await supabase
        .from('seahawks_posts_history')
        .insert({
            post_id: post.id,
            version: post.version || 1,
            title: post.title,
            content: post.content,
            preview: post.preview,
            changed_at: new Date().toISOString(),
            changed_by: 'regenerate-script'
        })

    if (archiveError) {
        console.warn(`  Warning: Failed to archive: ${archiveError.message}`)
    } else {
        console.log(`  Archived version ${post.version || 1} to history`)
    }

    // Update post with new content
    const { error: updateError } = await supabase
        .from('seahawks_posts')
        .update({
            title: edited.title,
            content: edited.content,
            preview: edited.preview,
            version: (post.version || 1) + 1,
            updated_at: new Date().toISOString(),
            generation_metadata: {
                ...post.generation_metadata,
                topic_summary: edited.topic_summary,
                sign_off: edited.sign_off,
                regenerated_at: new Date().toISOString(),
                regenerated_by: 'regenerate-script'
            }
        })
        .eq('id', post.id)

    if (updateError) {
        throw new Error(`Failed to update post: ${updateError.message}`)
    }

    console.log(`  Updated to version ${(post.version || 1) + 1}`)

    // Save memory items
    if (review.extracted_jokes?.length || review.extracted_metaphors?.length || review.extracted_signoff) {
        const items = []
        for (const joke of (review.extracted_jokes || [])) {
            if (joke?.trim()) {items.push({ type: 'joke', content: joke.trim(), post_id: post.id })}
        }
        for (const metaphor of (review.extracted_metaphors || [])) {
            if (metaphor?.trim()) {items.push({ type: 'metaphor', content: metaphor.trim(), post_id: post.id })}
        }
        if (review.extracted_signoff?.trim()) {
            items.push({ type: 'signoff', content: review.extracted_signoff.trim(), post_id: post.id })
        }
        if (items.length > 0) {
            await supabase.from('seahawks_memory').insert(items)
            console.log(`  Saved ${items.length} memory items`)
        }
    }

    console.log(`\n✓ Post ${postId} regenerated successfully!`)
    console.log(`  New title: ${edited.title}`)

    return { postId, title: edited.title, success: true }
}

// ============================================================================
// MAIN
// ============================================================================

async function main() {
    // Check API keys
    if (!SUPABASE_KEY) {
        console.error('Missing SUPABASE_KEY')
        process.exit(1)
    }
    if (!ANTHROPIC_API_KEY) {
        console.error('Missing ANTHROPIC_API_KEY')
        process.exit(1)
    }
    if (!GOOGLE_API_KEY) {
        console.error('Missing GOOGLE_API_KEY')
        process.exit(1)
    }
    if (!TAVILY_API_KEY) {
        console.error('Missing TAVILY_API_KEY')
        process.exit(1)
    }

    // Get post IDs from args or default to 67, 68
    const args = process.argv.slice(2)
    const postIds = args.length > 0 ? args.map(Number) : [67, 68]

    console.log('Regenerate Posts Script')
    console.log('=======================')
    console.log(`Posts to regenerate: ${postIds.join(', ')}`)

    const results = []
    for (const postId of postIds) {
        try {
            const result = await regeneratePost(postId)
            results.push(result)
        } catch (error) {
            console.error(`\n✗ Failed to regenerate post ${postId}:`, error.message)
            results.push({ postId, success: false, error: error.message })
        }
    }

    console.log('\n' + '='.repeat(60))
    console.log('SUMMARY')
    console.log('='.repeat(60))
    for (const r of results) {
        console.log(`  Post ${r.postId}: ${r.success ? '✓ ' + r.title : '✗ ' + r.error}`)
    }
}

main().catch(console.error)
