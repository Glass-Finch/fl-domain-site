/**
 * Domain Routing Config Sync API
 *
 * Called by fl-server-site after a domain is verified in Vercel.
 * Updates the domain_routing_config.mirrors array in Supabase app_settings.
 *
 * POST /notify-domain
 * Body: { domain: "example.com" } - domain to sync (or "all" to sync all)
 * Auth: Bearer token (DOMAIN_NOTIFY_SECRET)
 *
 * The `domains` table is managed by fl-server-site and tracks:
 * - Domain purchase info (cost, registrar, track name)
 * - Vercel status (verified, nameservers set)
 * - disabled/redirect_to for routing control
 *
 * NOTE: This endpoint triggers a Vercel deploy hook (if VERCEL_DEPLOY_HOOK is configured)
 * which regenerates vercel.json with the updated mirrors. No manual intervention required.
 *
 * @see https://github.com/Glass-Finch/fl-domain-site/issues/466
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3'
import { handleHealthCheck } from '../_shared/health-utils.ts'

// Environment variables
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || ''
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
const DOMAIN_NOTIFY_SECRET = Deno.env.get('DOMAIN_NOTIFY_SECRET') || ''
const VERCEL_DEPLOY_HOOK = Deno.env.get('VERCEL_DEPLOY_HOOK') || ''

interface DomainRecord {
  domain: string
  disabled: boolean
  redirect_to: string | null
  vercel_verified: boolean
}

interface DomainPayload {
  domain: string  // Domain to sync, or "all" to sync all verified domains
}

/**
 * Get active domains from Supabase
 * Returns domains that are verified and not disabled
 */
async function getActiveDomains(
  supabase: ReturnType<typeof createClient>,
  specificDomain?: string
): Promise<DomainRecord[]> {
  let query = supabase
    .from('domains')
    .select('domain, disabled, redirect_to, vercel_verified')
    .eq('vercel_verified', true)
    .eq('disabled', false)

  if (specificDomain && specificDomain !== 'all') {
    query = query.eq('domain', specificDomain)
  }

  const { data, error } = await query

  if (error) {
    throw new Error(`Failed to fetch domains: ${error.message}`)
  }

  return data || []
}

/**
 * Update domain_routing_config.domains.mirrors in app_settings
 * Keeps the config in sync for tests and other code that reads from there
 */
async function updateDomainRoutingConfig(
  supabase: ReturnType<typeof createClient>,
  allDomains: DomainRecord[]
): Promise<void> {
  // Get current config to determine which domains are "primary" (non-mirror)
  const { data: current, error: getError } = await supabase
    .from('app_settings')
    .select('setting_value')
    .eq('setting_key', 'domain_routing_config')
    .single()

  if (getError) {
    console.error('Failed to get domain_routing_config:', getError.message)
    return
  }

  const config = current.setting_value

  // Extract primary domains from config (all domain values except 'mirrors')
  const primaryDomains = Object.entries(config.domains || {})
    .filter(([key]) => key !== 'mirrors')
    .map(([, value]) => value as string)

  // Filter to mirror domains only (exclude primary domains)
  const mirrorDomains = allDomains
    .filter(d => !primaryDomains.includes(d.domain))
    .map(d => d.domain)

  // Update mirrors array in the config we already fetched
  config.domains.mirrors = mirrorDomains

  // Save back
  const { error: updateError } = await supabase
    .from('app_settings')
    .update({ setting_value: config })
    .eq('setting_key', 'domain_routing_config')

  if (updateError) {
    console.error('Failed to update domain_routing_config:', updateError.message)
    return
  }

  console.log(`Updated domain_routing_config.mirrors: ${mirrorDomains.join(', ')}`)
}

serve(async (req) => {
  // Health check endpoint
  const healthResponse = handleHealthCheck(req, [
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'DOMAIN_NOTIFY_SECRET'
  ], 'notify-domain')
  if (healthResponse) return healthResponse

  try {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
      return new Response(null, {
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'POST',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        },
      })
    }

    // Only allow POST
    if (req.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: { 'Content-Type': 'application/json' }
      })
    }

    // Validate auth token
    const authHeader = req.headers.get('Authorization')
    const token = authHeader?.replace('Bearer ', '')

    if (!DOMAIN_NOTIFY_SECRET) {
      throw new Error('DOMAIN_NOTIFY_SECRET not configured')
    }

    if (token !== DOMAIN_NOTIFY_SECRET) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      })
    }

    // Parse payload
    const payload: DomainPayload = await req.json()

    if (!payload.domain) {
      return new Response(JSON.stringify({ error: 'Missing domain field' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      })
    }

    // Initialize Supabase client
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY)

    // Get active domains from the shared table
    const domains = await getActiveDomains(supabase, payload.domain)

    if (domains.length === 0) {
      return new Response(JSON.stringify({
        success: false,
        message: payload.domain === 'all'
          ? 'No verified domains found'
          : `Domain ${payload.domain} not found or not verified`
      }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' }
      })
    }

    // Update domain_routing_config.domains.mirrors in app_settings
    // This keeps the config in sync for tests and build.js
    if (payload.domain === 'all') {
      await updateDomainRoutingConfig(supabase, domains)
    } else {
      // For single domain updates, fetch all domains to update the full mirrors list
      const allDomains = await getActiveDomains(supabase, 'all')
      await updateDomainRoutingConfig(supabase, allDomains)
    }

    const syncedDomains = domains.map(d => d.domain)
    console.log(`Domains synced to config: ${syncedDomains.join(', ')}`)

    // Trigger Vercel deploy to regenerate vercel.json with new domains
    let deployTriggered = false
    if (VERCEL_DEPLOY_HOOK) {
      try {
        const deployResponse = await fetch(VERCEL_DEPLOY_HOOK, { method: 'POST' })
        if (deployResponse.ok) {
          console.log('Triggered Vercel deploy')
          deployTriggered = true
        } else {
          console.error('Failed to trigger Vercel deploy:', await deployResponse.text())
        }
      } catch (deployError) {
        console.error('Error triggering Vercel deploy:', deployError)
      }
    } else {
      console.log('VERCEL_DEPLOY_HOOK not configured - skipping deploy trigger')
    }

    return new Response(JSON.stringify({
      success: true,
      synced: syncedDomains,
      count: domains.length,
      deployTriggered,
      message: deployTriggered
        ? `Updated ${domains.length} domain(s) and triggered Vercel deploy. Smoke tests will run automatically.`
        : `Updated ${domains.length} domain(s) in domain_routing_config. Deploy manually or configure VERCEL_DEPLOY_HOOK.`
    }), {
      headers: { 'Content-Type': 'application/json' }
    })

  } catch (error) {
    console.error('Domain sync error:', error)
    const message = error instanceof Error ? error.message : String(error)
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    })
  }
})
