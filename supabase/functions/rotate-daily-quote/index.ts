// Supabase Edge Function for Daily Quote Rotation
// Runs hourly via cron to check and rotate quotes with weighted distribution

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3'
import { corsHeaders, handleCors } from '../_shared/cors-utils.ts'

interface Quote {
  id: string
  text: string
  author: string | null
  created_at: string
}

interface RotationHistory {
  quote_id: string
  rotated_at: string
}

interface QuoteSettings {
  current_quote_id: string | null
  last_updated: string
}

Deno.serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // Check for force parameter to bypass time check
    const url = new URL(req.url)
    const force = url.searchParams.get('force') === 'true'

    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    )

    // 1. Check if rotation is needed (24 hours have passed)
    const { data: settings, error: settingsError } = await supabaseClient
      .from('quote_settings')
      .select('current_quote_id, last_updated')
      .eq('id', 1)
      .single<QuoteSettings>()

    if (settingsError) {
      console.error('Error fetching quote settings:', settingsError)
      return new Response(
        JSON.stringify({ error: 'Failed to fetch quote settings', details: settingsError.message }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
      )
    }

    const lastUpdated = new Date(settings.last_updated)
    const now = new Date()
    const hoursSinceUpdate = (now.getTime() - lastUpdated.getTime()) / (1000 * 60 * 60)

    if (!force && hoursSinceUpdate < 24) {
      return new Response(
        JSON.stringify({
          status: 'skipped',
          message: 'Rotation not needed yet',
          hours_remaining: Math.round((24 - hoursSinceUpdate) * 10) / 10,
          hint: 'Use ?force=true to bypass'
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (force) {
      console.log('Force rotation requested, bypassing 24h check')
    }

    // 2. Get last 7 rotations from history
    const { data: history, error: historyError } = await supabaseClient
      .from('quote_rotation_history')
      .select('quote_id, rotated_at')
      .order('rotated_at', { ascending: false })
      .limit(7)

    if (historyError) {
      console.error('Error fetching rotation history:', historyError)
    }

    const recentQuoteIds = (history || []).map((h: RotationHistory) => h.quote_id)

    // 3. Get all active quotes
    const { data: quotes, error: quotesError } = await supabaseClient
      .from('quotes')
      .select('id, text, author, created_at')
      .eq('active', true)
      .eq('type', 'quote')

    if (quotesError || !quotes || quotes.length === 0) {
      console.error('Error fetching quotes:', quotesError)
      return new Response(
        JSON.stringify({ error: 'No active quotes available', details: quotesError?.message }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
      )
    }

    // 4. Calculate weights for weighted random selection
    const weightedQuotes = quotes.map((quote: Quote) => {
      const indexInHistory = recentQuoteIds.indexOf(quote.id)
      let weight: number

      if (indexInHistory === -1) {
        // Never shown in last 7 rotations
        weight = 10
      } else {
        // Weight decreases based on recency: 7 (oldest) down to 1 (most recent)
        weight = 7 - indexInHistory
      }

      return { quote, weight }
    })

    // 5. Perform weighted random selection
    const totalWeight = weightedQuotes.reduce((sum, item) => sum + item.weight, 0)
    let random = Math.random() * totalWeight

    let selectedQuote: Quote | null = null
    for (const item of weightedQuotes) {
      random -= item.weight
      if (random <= 0) {
        selectedQuote = item.quote
        break
      }
    }

    if (!selectedQuote) {
      // Fallback: just pick the first one with highest weight
      selectedQuote = weightedQuotes.sort((a, b) => b.weight - a.weight)[0].quote
    }

    // 6. Update quote_settings atomically with optimistic locking
    const { error: updateError } = await supabaseClient
      .from('quote_settings')
      .update({
        current_quote_id: selectedQuote.id,
        last_updated: now.toISOString()
      })
      .eq('id', 1)
      .eq('last_updated', settings.last_updated) // Optimistic lock

    if (updateError) {
      console.error('Error updating quote settings:', updateError)
      return new Response(
        JSON.stringify({ error: 'Failed to update quote', details: updateError.message }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
      )
    }

    // 7. Insert rotation record into history
    const { error: historyInsertError } = await supabaseClient
      .from('quote_rotation_history')
      .insert({
        quote_id: selectedQuote.id,
        previous_quote_id: settings.current_quote_id,
        rotated_at: now.toISOString(),
        rotated_by: 'auto'
      })

    if (historyInsertError) {
      console.error('Error inserting rotation history:', historyInsertError)
      // Don't fail the request if history insert fails
    }

    return new Response(
      JSON.stringify({
        status: 'rotated',
        quote: {
          id: selectedQuote.id,
          text: selectedQuote.text,
          author: selectedQuote.author
        },
        previous_quote_id: settings.current_quote_id,
        rotated_at: now.toISOString(),
        forced: force
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    console.error('Unexpected error:', error)
    return new Response(
      JSON.stringify({ error: 'Internal server error', details: error.message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    )
  }
})
