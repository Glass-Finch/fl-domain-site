// Sync Blog Posts Edge Function
// Syncs full blog post content from WordPress REST API
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface SyncRequest {
  rssUrl: string  // Kept for backward compatibility, but will use WP API
  jobId: string
  timezone?: string
}

interface WPPost {
  id: number
  title: { rendered: string }
  link: string
  date_gmt: string
  content: { rendered: string }
  excerpt: { rendered: string }
  author: number
  categories: number[]
  featured_media?: number
  _embedded?: {
    author?: Array<{ name: string }>
    'wp:featuredmedia'?: Array<{
      source_url: string
      alt_text?: string
      media_details?: {
        sizes?: {
          medium?: { source_url: string }
          large?: { source_url: string }
          full?: { source_url: string }
        }
      }
    }>
  }
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // Parse request body
    const { rssUrl, jobId, timezone = 'PT' }: SyncRequest = await req.json()

    if (!rssUrl || !jobId) {
      return new Response(
        JSON.stringify({ error: 'Missing required parameters: rssUrl, jobId' }),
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

    console.log(`Fetching blog posts and pages from WordPress REST API`)

    // Extract base URL from rssUrl (e.g., https://franklisk.shubadub.com)
    const baseUrl = rssUrl.replace(/\/feed\/?$/, '')

    // Fetch both posts and pages
    const postsApiUrl = `${baseUrl}/wp-json/wp/v2/posts?per_page=100&_embed&orderby=date&order=desc`
    const pagesApiUrl = `${baseUrl}/wp-json/wp/v2/pages?per_page=100&_embed&orderby=date&order=desc`

    console.log(`WordPress Posts API URL: ${postsApiUrl}`)
    console.log(`WordPress Pages API URL: ${pagesApiUrl}`)

    // Fetch posts from WordPress REST API
    const postsResponse = await fetch(postsApiUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; BlogSync/1.0)',
      },
    })

    if (!postsResponse.ok) {
      throw new Error(`Posts API HTTP ${postsResponse.status}: ${postsResponse.statusText}`)
    }

    const posts: WPPost[] = await postsResponse.json()
    console.log(`Fetched ${posts.length} posts from WordPress API`)

    // Fetch pages from WordPress REST API
    const pagesResponse = await fetch(pagesApiUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; BlogSync/1.0)',
      },
    })

    if (!pagesResponse.ok) {
      throw new Error(`Pages API HTTP ${pagesResponse.status}: ${pagesResponse.statusText}`)
    }

    const pages: WPPost[] = await pagesResponse.json()
    console.log(`Fetched ${pages.length} pages from WordPress API`)

    // Combine posts and pages into single array for processing
    const allContent: WPPost[] = [...posts, ...pages]

    let processedItems = 0
    let successfulItems = 0
    let failedItems = 0
    const errors: string[] = []

    console.log(`Total content items to process: ${allContent.length} (${posts.length} posts + ${pages.length} pages)`)

    // Update total items
    await supabase
      .from('scraping_jobs')
      .update({
        total_items: allContent.length,
      })
      .eq('id', jobId)

    // Process each post/page
    for (const post of allContent) {
      try {
        // Extract fields from WordPress REST API response
        const postId = post.id
        const title = post.title.rendered
        const url = post.link
        const content = post.content.rendered
        const excerpt = post.excerpt.rendered
        const publishedDate = new Date(post.date_gmt + 'Z') // Add Z for UTC

        // Get author name from embedded data if available
        let author = 'Unknown'
        if (post._embedded?.author && post._embedded.author.length > 0) {
          author = post._embedded.author[0].name
        }

        // Get featured image URL and caption from embedded data
        let featuredImageUrl: string | null = null
        let featuredImageCaption: string | null = null
        if (post._embedded?.['wp:featuredmedia']?.[0]) {
          const media = post._embedded['wp:featuredmedia'][0]
          // Prefer large size, fall back to full, then source_url
          featuredImageUrl = media.media_details?.sizes?.large?.source_url
            || media.media_details?.sizes?.full?.source_url
            || media.source_url
          // Get caption - WordPress stores it as rendered HTML, strip tags
          if (media.caption?.rendered) {
            featuredImageCaption = media.caption.rendered
              .replace(/<[^>]*>/g, '')  // Strip HTML tags
              .trim()
            if (!featuredImageCaption) featuredImageCaption = null
          }
        }

        // Categories will need to be fetched separately or from _embedded
        // For now, just use empty array (can enhance later)
        const categories: string[] = []

        if (!postId || !title || !url) {
          console.warn('Skipping post missing required fields', {
            hasPostId: !!postId,
            hasTitle: !!title,
            hasUrl: !!url
          })
          failedItems++
          processedItems++
          continue
        }

        // Check if post exists
        const { data: existingPost } = await supabase
          .from('blog_posts')
          .select('id, comment_count, content, featured_image_url, featured_image_caption')
          .eq('post_id', postId)
          .single()

        // Count actual comments for this post
        const { count: commentCount } = await supabase
          .from('blog_comments')
          .select('*', { count: 'exact', head: true })
          .eq('post_id', postId)

        if (existingPost) {
          // Update post - only update if content changed, comment count changed, or featured image changed
          const needsUpdate =
            existingPost.comment_count !== commentCount ||
            existingPost.content !== content ||
            existingPost.featured_image_url !== featuredImageUrl ||
            existingPost.featured_image_caption !== featuredImageCaption

          if (needsUpdate) {
            await supabase
              .from('blog_posts')
              .update({
                comment_count: commentCount || 0,
                content: content,
                excerpt: excerpt,
                categories: categories,
                featured_image_url: featuredImageUrl,
                featured_image_caption: featuredImageCaption,
              })
              .eq('id', existingPost.id)
          }
        } else {
          // Insert new post
          const { error } = await supabase
            .from('blog_posts')
            .insert({
              post_id: postId,
              title: title,
              url: url,
              author: author,
              published_at: publishedDate.toISOString(),
              content: content,
              excerpt: excerpt,
              categories: categories,
              comment_count: commentCount || 0,
              featured_image_url: featuredImageUrl,
              featured_image_caption: featuredImageCaption,
            })

          if (error) {
            throw error
          }
        }

        successfulItems++
        console.log(`Synced content ${postId}: ${title}`)
      } catch (err) {
        failedItems++
        const errorMsg = err instanceof Error ? err.message : String(err)
        errors.push(errorMsg)
        console.error('Error syncing content:', err)
      }

      processedItems++

      // Update progress
      await supabase
        .from('scraping_jobs')
        .update({
          processed_items: processedItems,
          successful_items: successfulItems,
          failed_items: failedItems,
        })
        .eq('id', jobId)
    }

    // Mark job as completed
    await supabase
      .from('scraping_jobs')
      .update({
        status: errors.length === allContent.length ? 'failed' : 'completed',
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
