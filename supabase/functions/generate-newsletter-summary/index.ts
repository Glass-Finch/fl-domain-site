/**
 * Generate Newsletter Summary Edge Function
 * Uses Gemini 3.5 Pro to excerpt a contiguous section from blog posts
 * Caches results in newsletter_summaries table
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders, handleCors } from '../_shared/cors-utils.ts'

const GOOGLE_API_KEY = Deno.env.get('GOOGLE_API_KEY')
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

interface SummaryRequest {
    post_id: number
    regenerate?: boolean
}

serve(async (req) => {
    // Handle CORS preflight
    const corsResponse = handleCors(req)
    if (corsResponse) return corsResponse

    try {
        if (!GOOGLE_API_KEY) {
            throw new Error('GOOGLE_API_KEY not configured')
        }

        const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!)

        const body: SummaryRequest = await req.json()
        const { post_id, regenerate } = body

        if (!post_id) {
            throw new Error('Missing required field: post_id')
        }

        // Input validation
        if (typeof post_id !== 'number' || post_id <= 0) {
            throw new Error('Invalid post_id: must be a positive number')
        }

        // Check for cached summary (unless regenerating)
        if (!regenerate) {
            const { data: cached } = await supabase
                .from('newsletter_summaries')
                .select('summary_text')
                .eq('post_id', post_id)
                .single()

            if (cached?.summary_text) {
                return new Response(
                    JSON.stringify({ summary: cached.summary_text, cached: true }),
                    { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
                )
            }
        }

        // Get post content
        const { data: post, error: postError } = await supabase
            .from('blog_posts')
            .select('title, content')
            .eq('post_id', post_id)
            .single()

        if (postError || !post) {
            throw new Error(`Post not found: ${post_id}`)
        }

        // Get newsletter config for prompt
        const { data: configData } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'newsletter_config')
            .single()

        const config = configData?.setting_value || {}
        const minWords = config.summary_min_words || 500
        const maxWords = config.summary_max_words || 750

        const systemPrompt = config.summary_prompt || `You are excerpting a blog post for an email newsletter. Extract the most compelling ${minWords}-${maxWords} words as a CONTIGUOUS section, preserving the author's voice exactly. Make minimal edits - only fix obvious typos. Include a hook that makes readers want to click through to read the full post.`

        const userPrompt = `Here is the blog post to excerpt:

Title: ${post.title}

Content:
${stripHtml(post.content)}

Extract the best ${minWords}-${maxWords} word contiguous section. Output only the excerpt, no commentary.`

        // Call Gemini 3 Pro (same as football blog)
        const summary = await callGemini(
            GOOGLE_API_KEY,
            systemPrompt,
            userPrompt,
            'gemini-3-pro-preview',
            0.3,  // Low temperature for faithful excerpting
            2000
        )

        // Format as HTML paragraphs
        const formattedSummary = formatAsHtml(summary)

        // Cache the summary
        await supabase
            .from('newsletter_summaries')
            .upsert({
                post_id: post_id,
                summary_text: formattedSummary,
                generated_at: new Date().toISOString()
            }, { onConflict: 'post_id' })

        return new Response(
            JSON.stringify({ summary: formattedSummary, cached: false }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

    } catch (error) {
        console.error('Generate summary error:', error)
        return new Response(
            JSON.stringify({ error: error.message }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
})

/**
 * Call Gemini API (same pattern as generate-seahawks-post)
 */
async function callGemini(
    apiKey: string,
    systemPrompt: string,
    userPrompt: string,
    model: string = 'gemini-3-pro-preview',
    temperature: number = 0.3,
    maxTokens: number = 2000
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

    if (!data.candidates || data.candidates.length === 0) {
        throw new Error(`Gemini returned no candidates: ${JSON.stringify(data)}`)
    }

    const candidate = data.candidates[0]
    if (!candidate.content || !candidate.content.parts || candidate.content.parts.length === 0) {
        throw new Error(`Gemini candidate has no content: ${JSON.stringify(candidate)}`)
    }

    return candidate.content.parts[0].text
}

/**
 * Strip HTML tags from content for AI processing
 */
function stripHtml(html: string): string {
    return html
        .replace(/<[^>]*>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#039;/g, "'")
        .replace(/\s+/g, ' ')
        .trim()
}

/**
 * Format plain text as HTML paragraphs
 */
function formatAsHtml(text: string): string {
    return text
        .split(/\n\n+/)
        .map(p => p.trim())
        .filter(p => p.length > 0)
        .map(p => `<p>${p}</p>`)
        .join('\n')
}
