/**
 * Health Check Utility for Edge Functions
 *
 * Provides a standardized health check endpoint that verifies required secrets are configured.
 *
 * SECURITY: Only returns boolean - missing secret names are logged server-side only
 * to prevent information disclosure to attackers.
 *
 * Usage:
 *   import { handleHealthCheck } from '../_shared/health-utils.ts'
 *
 *   serve(async (req) => {
 *     // Health check first (before CORS, before anything)
 *     const healthResponse = handleHealthCheck(req, [
 *       'REQUIRED_SECRET_1',
 *       'REQUIRED_SECRET_2'
 *     ], 'function-name')
 *     if (healthResponse) return healthResponse
 *
 *     // ... rest of function
 *   })
 *
 * Endpoint: GET /functions/v1/<function-name>/health
 * Response: { healthy: true } or { healthy: false } with status 503
 */

import { corsHeaders } from './cors-utils.ts'

/**
 * Handle health check requests for edge functions
 * Returns Response if this is a health check, null otherwise
 *
 * @param req - The incoming request
 * @param requiredEnvVars - Array of required environment variable names
 * @param functionName - Name of the function (for logging)
 * @returns Response if health check, null otherwise
 */
export function handleHealthCheck(
    req: Request,
    requiredEnvVars: string[],
    functionName: string
): Response | null {
    const url = new URL(req.url)
    if (!url.pathname.endsWith('/health')) {
        return null
    }

    const missing = requiredEnvVars.filter(k => !Deno.env.get(k))

    // Log details server-side only (visible in: npx supabase functions logs <name>)
    if (missing.length) {
        console.error(`HEALTH CHECK FAILED [${functionName}]: Missing secrets: ${missing.join(', ')}`)
    }

    // Return boolean only - don't expose secret names publicly
    return new Response(JSON.stringify({
        healthy: missing.length === 0
    }), {
        status: missing.length ? 503 : 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
}
