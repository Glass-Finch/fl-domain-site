/**
 * Domain Routing Sync API
 *
 * Called by fl-server-site after a domain is verified in Vercel.
 * Reads from the shared `domains` table and syncs to Edge Config.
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
 * @see https://github.com/Glass-Finch/fl-domain-site/issues/467
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3'
import { handleHealthCheck } from '../_shared/health-utils.ts'

// Environment variables
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || ''
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
const DOMAIN_NOTIFY_SECRET = Deno.env.get('DOMAIN_NOTIFY_SECRET') || ''
const VERCEL_TOKEN = Deno.env.get('VERCEL_TOKEN') || ''
const EDGE_CONFIG_ID = Deno.env.get('EDGE_CONFIG_ID') || ''
const VERCEL_TEAM_ID = Deno.env.get('VERCEL_TEAM_ID') || 'team_e7nfy7ywhu83fkzCHPkRwlbH'

// Default destination for mirror domains
const DEFAULT_DESTINATION = '/portfolio'

interface DomainRecord {
  domain: string
  disabled: boolean
  redirect_to: string | null
  vercel_verified: boolean
}

interface DomainPayload {
  domain: string  // Domain to sync, or "all" to sync all verified domains
}

interface EdgeConfigDomains {
  [domain: string]: {
    destination: string
  }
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

// Known primary domains (handled by vercel.json, not Edge Config routing)
const KNOWN_PRIMARY_DOMAINS = [
  'franklisk.com',
  'franklinlisk.com',
  'fucktheseahawks.com',
  'summersavefile.com',
  'catmoodyisabusive.com',
  'notfranklisk.com',
  'forcemeetsobject.com'
]

/**
 * Update domain_routing_config.domains.mirrors in app_settings
 * Keeps the config in sync for tests and other code that reads from there
 */
async function updateDomainRoutingConfig(
  supabase: ReturnType<typeof createClient>,
  allDomains: DomainRecord[]
): Promise<void> {
  // Filter to mirror domains only (exclude primary domains)
  const mirrorDomains = allDomains
    .filter(d => !KNOWN_PRIMARY_DOMAINS.includes(d.domain))
    .map(d => d.domain)

  // Get current config
  const { data: current, error: getError } = await supabase
    .from('app_settings')
    .select('setting_value')
    .eq('setting_key', 'domain_routing_config')
    .single()

  if (getError) {
    console.error('Failed to get domain_routing_config:', getError.message)
    return
  }

  // Update mirrors array
  const config = current.setting_value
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

/**
 * Sync domains to Vercel Edge Config
 * Merges with existing domains (doesn't overwrite unrelated keys)
 */
async function syncToEdgeConfig(domains: DomainRecord[]): Promise<void> {
  // Build domain mapping
  const domainMapping: EdgeConfigDomains = {}
  for (const d of domains) {
    // Use redirect_to if set, otherwise default to portfolio
    const destination = d.redirect_to || DEFAULT_DESTINATION
    domainMapping[d.domain] = { destination }
  }

  // Get current Edge Config to merge
  const getResponse = await fetch(
    `https://api.vercel.com/v1/edge-config/${EDGE_CONFIG_ID}/items?teamId=${VERCEL_TEAM_ID}`,
    {
      headers: { 'Authorization': `Bearer ${VERCEL_TOKEN}` }
    }
  )

  if (!getResponse.ok) {
    throw new Error(`Failed to read Edge Config: ${await getResponse.text()}`)
  }

  const items = await getResponse.json()
  const existingItem = items.find((item: { key: string }) => item.key === 'domains')
  const existingDomains = existingItem?.value || {}

  // Merge: keep existing domains, add/update new ones
  const mergedDomains = {
    ...existingDomains,
    ...domainMapping
  }

  // Update Edge Config
  const patchResponse = await fetch(
    `https://api.vercel.com/v1/edge-config/${EDGE_CONFIG_ID}/items?teamId=${VERCEL_TEAM_ID}`,
    {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${VERCEL_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        items: [{
          operation: 'upsert',
          key: 'domains',
          value: mergedDomains
        }]
      })
    }
  )

  if (!patchResponse.ok) {
    throw new Error(`Failed to update Edge Config: ${await patchResponse.text()}`)
  }

  console.log(`Edge Config synced: ${domains.length} domain(s)`)
}

serve(async (req) => {
  // Health check endpoint
  const healthResponse = handleHealthCheck(req, [
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'DOMAIN_NOTIFY_SECRET',
    'VERCEL_TOKEN',
    'EDGE_CONFIG_ID'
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

    // Sync to Edge Config
    await syncToEdgeConfig(domains)

    // Also update domain_routing_config.domains.mirrors in app_settings
    // This keeps the config in sync for tests and build.js
    if (payload.domain === 'all') {
      await updateDomainRoutingConfig(supabase, domains)
    } else {
      // For single domain updates, fetch all domains to update the full mirrors list
      const allDomains = await getActiveDomains(supabase, 'all')
      await updateDomainRoutingConfig(supabase, allDomains)
    }

    const syncedDomains = domains.map(d => d.domain)
    console.log(`Domains synced: ${syncedDomains.join(', ')}`)

    return new Response(JSON.stringify({
      success: true,
      synced: syncedDomains,
      count: domains.length,
      message: `Synced ${domains.length} domain(s) to Edge Config`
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
