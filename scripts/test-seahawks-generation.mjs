#!/usr/bin/env node
/**
 * Test script for Seahawks post generation workflow
 * Tests the full pipeline: Claude (search terms) -> Tavily -> GIPHY -> Claude (write) -> Supabase
 *
 * Run with: node scripts/test-seahawks-generation.mjs
 */

import { createClient } from '@supabase/supabase-js';

// API Keys
const ANTHROPIC_API_KEY = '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';
const TAVILY_API_KEY = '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';
const GIPHY_API_KEY = 'adlAXl8etbdXD6NM13TqHcrIsBn7xWL2';

// Supabase - same as js/supabase-config.js
const SUPABASE_URL = 'https://qgyxffmvtnjgwdnrpvaz.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFneXhmZm12dG5qZ3dkbnJwdmF6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTc0NTgyMzYsImV4cCI6MjA3MzAzNDIzNn0.2qfHYdLZq-MfgcMEZD7bJLuF8ofMvCue3loAVvXFS4U';

// Persona config
const PERSONA = {
    name: 'The 12th Man Hater',
    bio: 'Die-hard NFC West fan. Fantasy football degenerate. Professional Seahawks antagonist since 2013.',
    voiceInstructions: `Write as a passionate, knowledgeable football fan who genuinely despises the Seattle Seahawks.

Key traits:
- Deep knowledge of NFL stats, history, and strategy
- Particular hatred for the "12th Man" culture and noise complaints
- Enjoys when Seattle loses, especially divisional games
- References fantasy football and betting angles naturally
- Uses casual, conversational language with occasional profanity
- Can be sarcastic and biting, but backs up hot takes with stats
- Never neutral - always has a strong opinion
- Occasionally references being a 49ers/Cardinals/Rams fan (pick one contextually)`,
    tone: 'humorous, sharp, opinionated'
};

// Helper: Call Claude API
async function callClaude(systemPrompt, userPrompt, maxTokens = 2000) {
    console.log('\n📝 Calling Claude...');
    const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-api-key': ANTHROPIC_API_KEY,
            'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
            model: 'claude-sonnet-4-20250514',
            max_tokens: maxTokens,
            temperature: 0.8,
            system: systemPrompt,
            messages: [{ role: 'user', content: userPrompt }]
        })
    });

    if (!response.ok) {
        const error = await response.text();
        throw new Error(`Claude API error: ${response.status} - ${error}`);
    }

    const data = await response.json();
    return data.content[0].text;
}

// Helper: Search Tavily
async function searchTavily(query) {
    console.log(`\n🔍 Searching Tavily for: "${query}"`);
    const response = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            api_key: TAVILY_API_KEY,
            query: query,
            search_depth: 'advanced',
            max_results: 5,
            include_answer: false
        })
    });

    if (!response.ok) {
        const error = await response.text();
        throw new Error(`Tavily API error: ${response.status} - ${error}`);
    }

    const data = await response.json();
    console.log(`   Found ${data.results?.length || 0} results`);
    return data.results || [];
}

// Helper: Search GIPHY
async function searchGiphy(query, limit = 3) {
    console.log(`\n🎬 Searching GIPHY for: "${query}"`);
    const url = new URL('https://api.giphy.com/v1/gifs/search');
    url.searchParams.set('api_key', GIPHY_API_KEY);
    url.searchParams.set('q', query);
    url.searchParams.set('limit', String(limit));
    url.searchParams.set('rating', 'pg-13');

    const response = await fetch(url.toString());
    if (!response.ok) {
        console.warn(`   GIPHY API error: ${response.status}`);
        return [];
    }

    const data = await response.json();
    console.log(`   Found ${data.data?.length || 0} GIFs`);
    return data.data || [];
}

// Helper: Generate slug
function generateSlug(title) {
    return title
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .substring(0, 80);
}

// Step 1: Generate search terms
async function generateSearchTerms() {
    const systemPrompt = `You're helping a Seahawks-hating blogger find something to write about.
Generate 2-3 search terms for finding current Seattle Seahawks news.

Be creative and specific:
- Could be about the coach (Mike Macdonald), specific players (Geno Smith, DK Metcalf, etc.)
- Game analysis, season trajectory, playoff chances
- Division rivalry (vs 49ers, Cardinals, Rams)
- Betting angles, fantasy football impact

Respond in JSON format only:
{
    "search_terms": ["term 1", "term 2"],
    "post_style": "quick_take" | "full_rant" | "deep_analysis",
    "angle_hint": "Brief description of what angle to take"
}`;

    const userPrompt = `Generate search terms for current Seahawks news. Today is ${new Date().toISOString().split('T')[0]}.`;

    const response = await callClaude(systemPrompt, userPrompt, 500);
    console.log('   Raw response:', response.substring(0, 200) + '...');

    // Parse JSON
    const jsonMatch = response.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('No JSON in response');
    return JSON.parse(jsonMatch[0]);
}

// Step 2: Write the blog post
async function writePost(searchTerms, tavilyResults, gifs) {
    const newsContext = tavilyResults.slice(0, 3).map((r, i) =>
        `[Source ${i + 1}] ${r.title}\n${r.content?.substring(0, 500) || 'No content'}\nURL: ${r.url}`
    ).join('\n\n');

    const gifContext = gifs.length > 0
        ? `\nAvailable GIFs (use 0-2):\n${gifs.map((g, i) => `[GIF ${i + 1}] "${g.title}" - ${g.images?.fixed_height?.url || g.url}`).join('\n')}`
        : '';

    const systemPrompt = `You are ${PERSONA.name}. ${PERSONA.bio}

${PERSONA.voiceInstructions}

Write a blog post about the Seattle Seahawks. Tone: ${PERSONA.tone}.

Guidelines:
- Write 300-600 words
- Use HTML formatting (<p>, <h2>, <strong>, <em>, <ul>, <li>)
- Include stats and facts from the news
- Strong opinions, not neutral reporting
- If using GIFs, embed with: <img src="GIF_URL" alt="description" class="gif-embed">

Respond in JSON format only:
{
    "title": "Catchy title",
    "preview": "1-2 sentence preview (no HTML)",
    "content": "Full HTML content",
    "embedded_media": [{"type": "gif", "url": "...", "title": "..."}]
}`;

    const userPrompt = `Write a ${searchTerms.post_style.replace('_', ' ')} about: ${searchTerms.angle_hint}

News context:
${newsContext}
${gifContext}`;

    const response = await callClaude(systemPrompt, userPrompt, 3000);
    console.log('   Raw response:', response.substring(0, 300) + '...');

    const jsonMatch = response.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('No JSON in response');
    return JSON.parse(jsonMatch[0]);
}

// Main workflow
async function main() {
    console.log('🏈 Starting Seahawks Post Generation Test\n');
    console.log('=' .repeat(50));

    try {
        // Step 1: Generate search terms
        console.log('\n📋 STEP 1: Generate Search Terms');
        const searchTerms = await generateSearchTerms();
        console.log('   Search terms:', searchTerms.search_terms);
        console.log('   Post style:', searchTerms.post_style);
        console.log('   Angle:', searchTerms.angle_hint);

        // Step 2: Search Tavily
        console.log('\n📋 STEP 2: Search Tavily');
        let allResults = [];
        for (const term of searchTerms.search_terms) {
            const results = await searchTavily(term);
            allResults = [...allResults, ...results];
        }
        // Dedupe
        const uniqueResults = allResults
            .filter((r, i, arr) => arr.findIndex(x => x.url === r.url) === i)
            .slice(0, 5);
        console.log(`   Total unique results: ${uniqueResults.length}`);

        // Step 3: Search GIPHY
        console.log('\n📋 STEP 3: Search GIPHY');
        const gifs = await searchGiphy(`seahawks ${searchTerms.angle_hint.split(' ').slice(0, 2).join(' ')}`);

        // Step 4: Write post
        console.log('\n📋 STEP 4: Write Post with Claude');
        const post = await writePost(searchTerms, uniqueResults, gifs);
        console.log('   Title:', post.title);
        console.log('   Preview:', post.preview);
        console.log('   Content length:', post.content?.length || 0, 'chars');
        console.log('   Embedded media:', post.embedded_media?.length || 0, 'items');

        // Step 5: Save to Supabase
        console.log('\n📋 STEP 5: Save to Supabase');
        const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

        const slug = generateSlug(post.title);
        const publishedAt = new Date(Date.now() - Math.random() * 24 * 60 * 60 * 1000); // Random time in last 24h

        const { data: savedPost, error } = await supabase
            .from('seahawks_posts')
            .insert({
                title: post.title,
                slug: slug,
                preview: post.preview,
                content: post.content,
                featured_media: post.embedded_media?.[0] || null,
                embedded_media: post.embedded_media || [],
                published_at: publishedAt.toISOString(),
                source_urls: uniqueResults.map(r => r.url),
                generation_metadata: {
                    search_terms: searchTerms,
                    model: 'claude-sonnet-4-20250514',
                    test_run: true,
                    generated_at: new Date().toISOString()
                }
            })
            .select()
            .single();

        if (error) {
            console.error('   Supabase error:', error);
            throw error;
        }

        console.log('   Saved! ID:', savedPost.id);
        console.log('   Slug:', savedPost.slug);

        console.log('\n' + '='.repeat(50));
        console.log('✅ SUCCESS! Post generated and saved.');
        console.log(`\nView at: /seahawks/post.html?slug=${savedPost.slug}`);

    } catch (error) {
        console.error('\n❌ ERROR:', error.message);
        console.error(error.stack);
        process.exit(1);
    }
}

main();
