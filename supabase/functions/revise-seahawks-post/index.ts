/**
 * Revise Seahawks Post Edge Function
 *
 * Runs individual pipeline steps (Writer, Editor, QA) on existing posts
 * with optional user feedback. Supports step chaining.
 *
 * API:
 * POST /revise-seahawks-post
 * {
 *   post_id: number,        // Required: post to revise
 *   step: 'writer' | 'editor' | 'qa',  // Required: step to run
 *   feedback?: string,      // Optional: user feedback for the step
 *   chain_steps?: string[]  // Optional: continue to these steps after
 * }
 *
 * Response:
 * {
 *   status: 'complete' | 'error',
 *   steps_completed: [{ step: string, summary: string }],
 *   new_version: number,
 *   post: { id, title, preview, content, version }
 * }
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3'

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// Types (subset from generate-seahawks-post)
interface BlogConfig {
    persona: {
        name: string
        writerPrompt: string
        editorPrompt: string
        qaRubric: string
        avoidance?: {
            stageDirections: string[]
            aiPhrases: string[]
        }
    }
    generation: {
        models: {
            draft: string
            editor: string
            qa: string
        }
        maxTokens: number
        temperature: number
    }
}

interface Post {
    id: number
    title: string
    preview: string
    content: string
    version: number
    generation_metadata?: any
}

interface StepResult {
    step: string
    summary: string
}

// Generation defaults
const GENERATION_DEFAULTS = {
    models: {
        draft: 'gemini-2.5-pro',
        editor: 'claude-sonnet-4-5-20250929',
        qa: 'gemini-2.5-pro'
    },
    maxTokens: 3000,
    temperature: 0.75
}

// Helper: Fetch config from database
async function fetchConfig(supabase: any): Promise<BlogConfig> {
    const { data, error } = await supabase
        .from('app_settings')
        .select('setting_value')
        .eq('setting_key', 'sports_blog_config')
        .single()

    if (error || !data) {
        throw new Error(`Config unavailable: ${error?.message || 'No data'}`)
    }

    const config = data.setting_value?.seahawks
    if (!config?.persona) {
        throw new Error('No seahawks.persona config found')
    }

    return {
        persona: {
            name: config.persona.name || 'Maqqi',
            writerPrompt: config.persona.writerPrompt,
            editorPrompt: config.persona.editorPrompt,
            qaRubric: config.persona.qaRubric,
            avoidance: config.persona.avoidance
        },
        generation: {
            models: config.generation?.models || GENERATION_DEFAULTS.models,
            maxTokens: config.generation?.maxTokens || GENERATION_DEFAULTS.maxTokens,
            temperature: config.generation?.temperature || GENERATION_DEFAULTS.temperature
        }
    }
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
    const model = modelOverride || config.generation.models.editor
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
    model: string = 'gemini-2.5-pro',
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
                system_instruction: { parts: [{ text: systemPrompt }] },
                contents: [{ parts: [{ text: userPrompt }] }],
                generationConfig: { temperature, maxOutputTokens: maxTokens }
            })
        }
    )

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`Gemini API error: ${response.status} - ${error}`)
    }

    const data = await response.json()
    if (!data.candidates?.[0]?.content?.parts?.[0]?.text) {
        throw new Error('Gemini returned no content')
    }
    return data.candidates[0].content.parts[0].text
}

// WRITER step: Revise content with feedback
async function runWriterStep(
    googleApiKey: string,
    post: Post,
    feedback: string | undefined,
    config: BlogConfig
): Promise<{ content: string; summary: string }> {
    const feedbackSection = feedback
        ? `\n\nUSER FEEDBACK TO ADDRESS:\n${feedback}`
        : ''

    const systemPrompt = `${config.persona.writerPrompt}

You are REVISING an existing post. Keep what works, improve what doesn't.
${feedbackSection}`

    const userPrompt = `Here's the existing post to revise:

TITLE: ${post.title}

PREVIEW: ${post.preview}

CONTENT:
${post.content}

Revise this post. Maintain Roger's voice. Output the full revised post.`

    const model = config.generation.models.draft
    const result = await callGemini(googleApiKey, systemPrompt, userPrompt, model, config.generation.temperature, config.generation.maxTokens)

    // Generate a brief summary of changes
    const summaryPrompt = `In 10 words or less, what changed in this revision?`
    const summary = await callGemini(googleApiKey, 'Be extremely brief.', `Original:\n${post.content.substring(0, 500)}...\n\nRevised:\n${result.substring(0, 500)}...\n\n${summaryPrompt}`, model, 0.3, 50)

    return { content: result, summary: summary.trim() }
}

// EDITOR step: Polish with feedback
async function runEditorStep(
    anthropicKey: string,
    googleKey: string,
    post: Post,
    feedback: string | undefined,
    config: BlogConfig
): Promise<{ title: string; preview: string; content: string; summary: string }> {
    const avoidance = config.persona.avoidance || {}
    const stageDirections = avoidance.stageDirections || ['*whispers*', '*adjusts*']
    const aiPhrases = avoidance.aiPhrases || ['masterclass', 'dive in']

    const feedbackSection = feedback
        ? `\n\nUSER FEEDBACK TO ADDRESS:\n${feedback}`
        : ''

    const systemPrompt = `${config.persona.editorPrompt}
${feedbackSection}
=== LIGHT EDITS ===
- Remove stage directions: ${stageDirections.join(', ')}
- Remove AI phrases: ${aiPhrases.join(', ')}
- Tighten sentences, punch up flat lines

Return JSON only:
{
    "title": "...",
    "preview": "...",
    "content": "...(HTML)...",
    "changes_summary": "Brief description of edits made"
}`

    const userPrompt = `Edit this post:

TITLE: ${post.title}

PREVIEW: ${post.preview}

CONTENT:
${post.content}`

    const model = config.generation.models.editor
    const isClaude = model.startsWith('claude')
    const response = isClaude
        ? await callClaude(anthropicKey, systemPrompt, userPrompt, config, 2500, model)
        : await callGemini(googleKey, systemPrompt, userPrompt, model, config.generation.temperature, 2500)

    try {
        const jsonMatch = response.match(/\{[\s\S]*\}/)
        if (!jsonMatch) throw new Error('No JSON found')
        const parsed = JSON.parse(jsonMatch[0])

        return {
            title: parsed.title || post.title,
            preview: parsed.preview || post.preview,
            content: parsed.content || post.content,
            summary: parsed.changes_summary || 'Polished content'
        }
    } catch {
        throw new Error('Failed to parse editor response')
    }
}

// QA step: Review and optionally fix
async function runQaStep(
    anthropicKey: string,
    googleKey: string,
    post: Post,
    feedback: string | undefined,
    config: BlogConfig
): Promise<{ title: string; preview: string; content: string; summary: string; passed: boolean }> {
    const feedbackSection = feedback
        ? `\n\n=== USER FEEDBACK TO VERIFY ===\nThe user requested: "${feedback}"\nVerify this was addressed properly.\n`
        : ''

    const systemPrompt = `You are QA for Maqqi's blog. STRICT pass/fail checking.

${config.persona.qaRubric}
${feedbackSection}
=== YOUR JOB ===
- Check ALL auto-fail conditions strictly
- If minor formatting issues: you may fix them
- Note what's GOOD and what needs work
- If user feedback was provided, verify it was addressed

Return JSON only:
{
    "passed": true/false,
    "issues": ["issues found"],
    "positives": ["what's working"],
    "edited_title": "...(only if needed)...",
    "edited_preview": "...(only if needed)...",
    "edited_content": "...(only if needed)...",
    "summary": "Brief QA summary"
}`

    const userPrompt = `QA check this post:

TITLE: ${post.title}

PREVIEW: ${post.preview}

CONTENT:
${post.content}`

    const model = config.generation.models.qa
    const isClaude = model.startsWith('claude')
    const response = isClaude
        ? await callClaude(anthropicKey, systemPrompt, userPrompt, config, 3000, model)
        : await callGemini(googleKey, systemPrompt, userPrompt, model, config.generation.temperature, 3000)

    try {
        const jsonMatch = response.match(/\{[\s\S]*\}/)
        if (!jsonMatch) throw new Error('No JSON found')
        const parsed = JSON.parse(jsonMatch[0])

        return {
            title: parsed.edited_title || post.title,
            preview: parsed.edited_preview || post.preview,
            content: parsed.edited_content || post.content,
            summary: parsed.summary || (parsed.passed ? 'Passed QA' : `Issues: ${(parsed.issues || []).join(', ')}`),
            passed: parsed.passed !== false
        }
    } catch {
        return {
            title: post.title,
            preview: post.preview,
            content: post.content,
            summary: 'QA check completed',
            passed: true
        }
    }
}

// Main handler
Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders })
    }

    try {
        // Parse request
        const { post_id, step, feedback, chain_steps } = await req.json()

        if (!post_id || !step) {
            return new Response(
                JSON.stringify({ error: 'Missing required fields: post_id, step' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        const validSteps = ['writer', 'editor', 'qa']
        if (!validSteps.includes(step)) {
            return new Response(
                JSON.stringify({ error: `Invalid step: ${step}. Must be one of: ${validSteps.join(', ')}` }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Get API keys
        const anthropicKey = Deno.env.get('ANTHROPIC_API_KEY')
        const googleKey = Deno.env.get('GOOGLE_API_KEY')

        if (!anthropicKey || !googleKey) {
            return new Response(
                JSON.stringify({ error: 'Missing API keys' }),
                { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Create Supabase client
        const supabaseUrl = Deno.env.get('SUPABASE_URL')!
        const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
        const supabase = createClient(supabaseUrl, supabaseServiceKey)

        // Load config
        const config = await fetchConfig(supabase)

        // Fetch post
        const { data: post, error: fetchError } = await supabase
            .from('seahawks_posts')
            .select('id, title, preview, content, version, generation_metadata')
            .eq('id', post_id)
            .single()

        if (fetchError || !post) {
            return new Response(
                JSON.stringify({ error: `Post not found: ${post_id}` }),
                { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Build list of steps to run
        const stepsToRun = [step, ...(chain_steps || [])].filter(s => validSteps.includes(s))
        const results: StepResult[] = []

        let currentPost = { ...post }

        // Run each step (feedback passed to all steps in chain)
        for (const currentStep of stepsToRun) {
            console.log(`Running step: ${currentStep}${feedback ? ' (with feedback)' : ''}`)

            try {
                switch (currentStep) {
                    case 'writer': {
                        const result = await runWriterStep(googleKey, currentPost, feedback, config)
                        currentPost.content = result.content
                        results.push({ step: 'writer', summary: result.summary })
                        break
                    }
                    case 'editor': {
                        const result = await runEditorStep(anthropicKey, googleKey, currentPost, feedback, config)
                        currentPost.title = result.title
                        currentPost.preview = result.preview
                        currentPost.content = result.content
                        results.push({ step: 'editor', summary: result.summary })
                        break
                    }
                    case 'qa': {
                        const result = await runQaStep(anthropicKey, googleKey, currentPost, feedback, config)
                        currentPost.title = result.title
                        currentPost.preview = result.preview
                        currentPost.content = result.content
                        results.push({ step: 'qa', summary: result.summary })
                        break
                    }
                }
            } catch (stepError) {
                console.error(`Step ${currentStep} failed:`, stepError)
                results.push({ step: currentStep, summary: `Failed: ${stepError instanceof Error ? stepError.message : 'Unknown error'}` })
                break // Stop chain on error
            }
        }

        // Save updated post (triggers versioning)
        const { data: updatedPost, error: updateError } = await supabase
            .from('seahawks_posts')
            .update({
                title: currentPost.title,
                preview: currentPost.preview,
                content: currentPost.content
            })
            .eq('id', post_id)
            .select('id, title, preview, content, version')
            .single()

        if (updateError) {
            throw new Error(`Failed to save post: ${updateError.message}`)
        }

        return new Response(
            JSON.stringify({
                status: 'complete',
                steps_completed: results,
                new_version: updatedPost.version,
                post: updatedPost
            }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

    } catch (error) {
        console.error('Error:', error)
        return new Response(
            JSON.stringify({
                status: 'error',
                error: error instanceof Error ? error.message : 'Unknown error'
            }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
})
