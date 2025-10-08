// Sync Comments Edge Function
// Syncs blog post comments from WordPress REST API
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface ScrapeRequest {
  postUrls: string[]  // Kept for backward compatibility, but will fetch all comments from API
  jobId: string
}

interface WPComment {
  id: number
  post: number
  parent: number
  author_name: string
  content: { rendered: string }
  date_gmt: string
  link: string
}

interface CommentData {
  commentId: number
  postId: number
  authorName: string
  commentText: string
  commentDate: string
  parentCommentId: number | null
  postUrl: string
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // Parse request body
    const { postUrls, jobId }: ScrapeRequest = await req.json()

    if (!jobId) {
      return new Response(
        JSON.stringify({ error: 'Missing required parameter: jobId' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Create Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // Update job status to processing
    await supabase
      .from('scraping_jobs')
      .update({
        status: 'processing',
      })
      .eq('id', jobId)

    console.log('Fetching comments from WordPress REST API')

    // Extract base URL from first postUrl if provided, otherwise use default
    let baseUrl = 'https://secretblog.shubadub.com'
    if (postUrls && postUrls.length > 0) {
      const urlMatch = postUrls[0].match(/^(https?:\/\/[^\/]+)/)
      if (urlMatch) {
        baseUrl = urlMatch[1]
      }
    }

    // Load author mappings
    const { data: authorMappings } = await supabase
      .from('author_name_mappings')
      .select('author_name, person_type')

    const mappingsMap = new Map<string, string>()
    if (authorMappings) {
      authorMappings.forEach((mapping: any) => {
        mappingsMap.set(mapping.author_name.toLowerCase(), mapping.person_type)
      })
    }

    let processedItems = 0
    let successfulItems = 0
    let failedItems = 0
    const errors: string[] = []
    const allComments: CommentData[] = []

    // Fetch all comments from WordPress REST API with pagination
    let page = 1
    let hasMore = true

    while (hasMore) {
      try {
        const wpApiUrl = `${baseUrl}/wp-json/wp/v2/comments?per_page=100&page=${page}&orderby=date&order=desc`
        console.log(`Fetching comments page ${page} from WordPress API`)

        const response = await fetch(wpApiUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; CommentSync/1.0)',
          },
        })

        if (!response.ok) {
          if (response.status === 400 && page > 1) {
            // No more pages
            hasMore = false
            break
          }
          throw new Error(`HTTP ${response.status}: ${response.statusText}`)
        }

        const wpComments: WPComment[] = await response.json()

        if (wpComments.length === 0) {
          hasMore = false
          break
        }

        console.log(`Fetched ${wpComments.length} comments from page ${page}`)

        // Process each comment from API
        for (const wpComment of wpComments) {
          try {
            // Extract fields from WordPress REST API response
            const commentId = wpComment.id
            const postId = wpComment.post
            const authorName = wpComment.author_name || 'Anonymous'  // Substitute Anonymous for empty names

            // Keep HTML formatting for comments (WordPress sanitizes this already)
            const commentText = wpComment.content.rendered.trim()

            // Store full timestamp from WordPress API (includes time!)
            const commentDate = new Date(wpComment.date_gmt + 'Z').toISOString()

            // Parent comment ID (0 means top-level comment)
            const parentCommentId = wpComment.parent === 0 ? null : wpComment.parent

            // Extract base post URL (remove comment anchor)
            const postUrl = wpComment.link.split('#')[0]

            // Check author mapping
            const personType = mappingsMap.get(authorName.toLowerCase())
            const isMaki = personType === 'maki'
            const isFrank = personType === 'frank'

            // Upsert comment to database
            await supabase
              .from('blog_comments')
              .upsert(
                {
                  comment_id: commentId,
                  post_id: postId,
                  post_url: postUrl,
                  author_name: authorName,
                  comment_text: commentText,
                  comment_date: commentDate,
                  parent_comment_id: parentCommentId,
                  is_maki: isMaki,
                  is_frank: isFrank,
                },
                {
                  onConflict: 'comment_id,post_url',
                }
              )

            successfulItems++
          } catch (err) {
            failedItems++
            const errorMsg = err instanceof Error ? err.message : String(err)
            errors.push(`Comment ${wpComment.id}: ${errorMsg}`)
            console.error('Error processing comment:', err)
          }

          processedItems++
        }

        // Update progress after each page
        await supabase
          .from('scraping_jobs')
          .update({
            total_items: processedItems,
            processed_items: processedItems,
            successful_items: successfulItems,
            failed_items: failedItems,
          })
          .eq('id', jobId)

        page++
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : String(err)
        errors.push(`Page ${page}: ${errorMsg}`)
        console.error(`Error fetching comments page ${page}:`, err)
        hasMore = false
      }
    }

    console.log(`Completed: ${successfulItems} successful, ${failedItems} failed out of ${processedItems} total comments`)

    // Mark job as completed
    await supabase
      .from('scraping_jobs')
      .update({
        status: failedItems === processedItems && processedItems > 0 ? 'failed' : 'completed',
        completed_at: new Date().toISOString(),
        error_message: errors.length > 0 ? errors.join('; ') : null,
      })
      .eq('id', jobId)

    return new Response(
      JSON.stringify({
        success: true,
        processed: processedItems,
        successful: successfulItems,
        failed: failedItems,
        errors: errors.length > 0 ? errors : undefined,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    )
  } catch (error) {
    console.error('Edge function error:', error)
    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : 'Unknown error occurred',
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    )
  }
})
