/**
 * Batch QA Posts Edge Function
 *
 * Runs QA on existing posts and auto-revises failures.
 * Use this to fix issues like "Stan" mentions in older posts.
 *
 * Parameters:
 * - dry_run: boolean - Preview changes without saving
 * - post_ids: number[] - Specific posts to check (optional)
 * - before_date: string - Check posts before this date
 * - limit: number - Max posts to process (default: 10)
 *
 * Trigger: Manual invocation only
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3'

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// Types
interface Post {
    id: number
    title: string
    slug: string
    preview: string
    content: string
    sign_off?: string
    generation_metadata?: any
}

interface QAResult {
    post_id: number
    title: string
    passed: boolean
    issues: string[]
    revised: boolean
    error?: string
}

interface BlogConfig {
    persona: {
        qaRubric: string
        editorPrompt: string
    }
    generation: {
        models: {
            qa: string
            editor: string
        }
        temperature: number
    }
}

// Helper: Call Gemini API for QA
async function callGeminiForQA(
    apiKey: string,
    systemPrompt: string,
    userPrompt: string,
    model: string,
    temperature: number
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
                    maxOutputTokens: 3000
                }
            })
        }
    )

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`Gemini API error: ${response.status} - ${error}`)
    }

    const data = await response.json()
    if (!data.candidates || data.candidates.length === 0) {
        throw new Error('Gemini returned no candidates')
    }
    return data.candidates[0].content.parts[0].text
}

// Helper: Call Claude API for revision
async function callClaudeForRevision(
    apiKey: string,
    systemPrompt: string,
    userPrompt: string,
    model: string,
    temperature: number
): Promise<string> {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
            model: model,
            max_tokens: 4000,
            temperature: temperature,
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

// Run QA check on a post
async function runQACheck(
    googleKey: string,
    post: Post,
    config: BlogConfig
): Promise<{ passed: boolean; issues: string[]; fixSuggestions: string[] }> {
    const qaModel = config.generation.models.qa || 'gemini-2.5-pro'

    const systemPrompt = `You are QA for Maqqi's blog. STRICT RULESET.

${config.persona.qaRubric}

=== ADDITIONAL HARD RULES ===
1. NO IDENTIFYING DETAILS:
   - No specific island names (Vashon, Bainbridge) - only "the island"
   - No real names of people (only Maqqi, Roger references ok)
2. NO AMERICAN DAD EXPLICIT REFERENCES:
   - Names Stan, Francine, Steve, Hayley, Klaus, Jeff are NOT allowed
   - Locations like Langley Falls, CIA references are NOT allowed
   - Roger's ENERGY only, never explicit show references

=== YOUR JOB ===
Check for rule violations. Return JSON only:
{
    "passed": true/false,
    "issues": ["list of specific rule violations found"],
    "fix_suggestions": ["specific fixes for each issue"]
}`

    const userPrompt = `QA check this existing post:

TITLE: ${post.title}

PREVIEW: ${post.preview}

CONTENT:
${post.content}

Check against the strict ruleset. Be thorough.`

    const response = await callGeminiForQA(
        googleKey,
        systemPrompt,
        userPrompt,
        qaModel,
        config.generation.temperature
    )

    try {
        const jsonMatch = response.match(/\{[\s\S]*\}/)
        if (!jsonMatch) throw new Error('No JSON found')
        const parsed = JSON.parse(jsonMatch[0])
        return {
            passed: parsed.passed ?? true,
            issues: parsed.issues || [],
            fixSuggestions: parsed.fix_suggestions || []
        }
    } catch {
        console.error('Failed to parse QA response:', response)
        return { passed: true, issues: [], fixSuggestions: [] }
    }
}

// Revise a post based on QA feedback
async function revisePost(
    anthropicKey: string,
    post: Post,
    issues: string[],
    fixSuggestions: string[],
    config: BlogConfig
): Promise<{ title: string; preview: string; content: string }> {
    const editorModel = config.generation.models.editor || 'claude-sonnet-4-5-20250929'

    const systemPrompt = `You are revising an existing blog post to fix QA issues.
The blog is written by Maqqi (secretly Roger from American Dad in disguise).

${config.persona.editorPrompt}

IMPORTANT:
- Fix ONLY the issues listed below
- Preserve the voice, humor, and structure
- Do NOT add new content or change things that aren't broken
- Return JSON with the revised title, preview, and content`

    const userPrompt = `Fix these issues in the post:

=== ISSUES FOUND ===
${issues.map((i, idx) => `${idx + 1}. ${i}`).join('\n')}

=== SUGGESTED FIXES ===
${fixSuggestions.map((f, idx) => `${idx + 1}. ${f}`).join('\n')}

=== ORIGINAL POST ===
TITLE: ${post.title}

PREVIEW: ${post.preview}

CONTENT:
${post.content}

=== INSTRUCTIONS ===
Fix the issues while preserving the voice and humor.
Return JSON only:
{
    "title": "revised title (or original if no change needed)",
    "preview": "revised preview (or original if no change needed)",
    "content": "revised HTML content with fixes applied"
}`

    const response = await callClaudeForRevision(
        anthropicKey,
        systemPrompt,
        userPrompt,
        editorModel,
        config.generation.temperature
    )

    try {
        const jsonMatch = response.match(/\{[\s\S]*\}/)
        if (!jsonMatch) throw new Error('No JSON found')
        const parsed = JSON.parse(jsonMatch[0])
        return {
            title: parsed.title || post.title,
            preview: parsed.preview || post.preview,
            content: parsed.content || post.content
        }
    } catch {
        console.error('Failed to parse revision response:', response)
        throw new Error('Failed to revise post')
    }
}

// Main handler
Deno.serve(async (req) => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders })
    }

    try {
        // Initialize Supabase client
        const supabaseUrl = Deno.env.get('SUPABASE_URL')!
        const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
        const supabase = createClient(supabaseUrl, supabaseKey)

        // Get API keys
        const anthropicKey = Deno.env.get('ANTHROPIC_API_KEY')
        const googleKey = Deno.env.get('GOOGLE_API_KEY')

        if (!anthropicKey || !googleKey) {
            throw new Error('Missing API keys (ANTHROPIC_API_KEY or GOOGLE_API_KEY)')
        }

        // Parse request body
        const body = await req.json().catch(() => ({}))
        const dryRun = body.dry_run ?? true
        const postIds = body.post_ids as number[] | undefined
        const beforeDate = body.before_date as string | undefined
        const limit = body.limit ?? 10

        console.log(`Batch QA starting: dry_run=${dryRun}, limit=${limit}`)

        // Load config
        const { data: configData, error: configError } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'sports_blog_config')
            .single()

        if (configError || !configData) {
            throw new Error('Failed to load config from database')
        }

        const config = configData.setting_value.seahawks as BlogConfig

        // Build query for posts
        let query = supabase
            .from('seahawks_posts')
            .select('id, title, slug, preview, content, generation_metadata')
            .order('published_at', { ascending: true })
            .limit(limit)

        if (postIds && postIds.length > 0) {
            query = query.in('id', postIds)
        }

        if (beforeDate) {
            query = query.lt('published_at', beforeDate)
        }

        const { data: posts, error: postsError } = await query

        if (postsError) {
            throw new Error(`Failed to fetch posts: ${postsError.message}`)
        }

        if (!posts || posts.length === 0) {
            return new Response(
                JSON.stringify({ status: 'no_posts', message: 'No posts found matching criteria' }),
                { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        console.log(`Processing ${posts.length} posts...`)

        const results: QAResult[] = []

        for (const post of posts) {
            console.log(`\nChecking post ${post.id}: "${post.title}"`)

            try {
                // Run QA
                const qa = await runQACheck(googleKey, post, config)

                if (qa.passed) {
                    console.log(`  PASSED`)
                    results.push({
                        post_id: post.id,
                        title: post.title,
                        passed: true,
                        issues: [],
                        revised: false
                    })
                } else {
                    console.log(`  FAILED: ${qa.issues.join('; ')}`)

                    if (dryRun) {
                        console.log(`  (dry run - skipping revision)`)
                        results.push({
                            post_id: post.id,
                            title: post.title,
                            passed: false,
                            issues: qa.issues,
                            revised: false
                        })
                    } else {
                        // Revise the post
                        console.log(`  Revising...`)
                        const revised = await revisePost(
                            anthropicKey,
                            post,
                            qa.issues,
                            qa.fixSuggestions,
                            config
                        )

                        // Save revised post
                        const { error: updateError } = await supabase
                            .from('seahawks_posts')
                            .update({
                                title: revised.title,
                                preview: revised.preview,
                                content: revised.content,
                                generation_metadata: {
                                    ...post.generation_metadata,
                                    batch_qa_revised: new Date().toISOString(),
                                    batch_qa_issues: qa.issues
                                }
                            })
                            .eq('id', post.id)

                        if (updateError) {
                            throw new Error(`Failed to update post: ${updateError.message}`)
                        }

                        console.log(`  Revised and saved`)
                        results.push({
                            post_id: post.id,
                            title: post.title,
                            passed: false,
                            issues: qa.issues,
                            revised: true
                        })
                    }
                }
            } catch (err) {
                console.error(`  Error: ${err}`)
                results.push({
                    post_id: post.id,
                    title: post.title,
                    passed: false,
                    issues: [],
                    revised: false,
                    error: err instanceof Error ? err.message : 'Unknown error'
                })
            }
        }

        // Summary
        const passed = results.filter(r => r.passed).length
        const failed = results.filter(r => !r.passed && !r.error).length
        const revised = results.filter(r => r.revised).length
        const errors = results.filter(r => r.error).length

        console.log(`\n=== BATCH QA COMPLETE ===`)
        console.log(`Passed: ${passed}, Failed: ${failed}, Revised: ${revised}, Errors: ${errors}`)

        return new Response(
            JSON.stringify({
                status: 'complete',
                dry_run: dryRun,
                summary: { passed, failed, revised, errors },
                results
            }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

    } catch (error) {
        console.error('Error:', error)
        return new Response(
            JSON.stringify({
                error: error instanceof Error ? error.message : 'Unknown error'
            }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
})
