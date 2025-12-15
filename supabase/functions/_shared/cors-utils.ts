/**
 * Shared CORS Utilities
 * Used by all edge functions for consistent CORS handling
 */

export const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

/**
 * Handle CORS preflight request
 * Returns a Response for OPTIONS requests, null otherwise
 */
export function handleCors(req: Request): Response | null {
    if (req.method === 'OPTIONS') {
        return new Response(null, { headers: corsHeaders })
    }
    return null
}
