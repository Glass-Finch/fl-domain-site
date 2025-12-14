/**
 * Migration script for seahawks_posts_history table
 * Adds new columns and backfills existing entries with data from posts table
 *
 * Usage: SUPABASE_KEY=... node scripts/migrate-history-table.js
 */

const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = 'https://qgyxffmvtnjgwdnrpvaz.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_KEY;

if (!SUPABASE_KEY) {
    console.error('Missing SUPABASE_KEY');
    process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function run() {
    // Step 1: Check current columns
    console.log('Step 1: Checking history table...');

    const { data: history, error: historyError } = await supabase
        .from('seahawks_posts_history')
        .select('*')
        .limit(1);

    if (historyError) {
        console.error('Error:', historyError.message);
        return;
    }

    const columns = history.length > 0 ? Object.keys(history[0]) : [];
    console.log('Current columns:', columns.join(', '));

    const hasNewColumns = columns.includes('source_urls');
    console.log('Has new columns:', hasNewColumns);

    if (!hasNewColumns) {
        console.log('\n⚠️  New columns not yet added.');
        console.log('Run this SQL in Supabase Dashboard SQL Editor:\n');
        console.log(`ALTER TABLE seahawks_posts_history
ADD COLUMN IF NOT EXISTS source_urls jsonb,
ADD COLUMN IF NOT EXISTS generation_metadata jsonb,
ADD COLUMN IF NOT EXISTS featured_media jsonb,
ADD COLUMN IF NOT EXISTS embedded_media jsonb;`);
        console.log('\nThen run this script again to backfill data.');
        return;
    }

    // Step 2: Backfill from posts
    console.log('\nStep 2: Backfilling history entries...');

    const { data: posts } = await supabase
        .from('seahawks_posts')
        .select('id, source_urls, generation_metadata, featured_media, embedded_media');

    const { data: entries } = await supabase
        .from('seahawks_posts_history')
        .select('id, post_id, version, source_urls');

    console.log(`Found ${posts.length} posts, ${entries.length} history entries`);

    const postsById = Object.fromEntries(posts.map(p => [p.id, p]));
    let updated = 0;
    let skipped = 0;

    for (const entry of entries) {
        if (entry.source_urls) {
            skipped++;
            continue; // Already has data
        }

        const post = postsById[entry.post_id];
        if (!post) {
            console.log(`  Entry ${entry.id} (post ${entry.post_id}): Post not found, skipping`);
            continue;
        }

        const { error } = await supabase
            .from('seahawks_posts_history')
            .update({
                source_urls: post.source_urls,
                generation_metadata: post.generation_metadata,
                featured_media: post.featured_media,
                embedded_media: post.embedded_media
            })
            .eq('id', entry.id);

        if (error) {
            console.log(`  Entry ${entry.id}: Error - ${error.message}`);
        } else {
            console.log(`  Entry ${entry.id} (post ${entry.post_id} v${entry.version}): Updated`);
            updated++;
        }
    }

    console.log(`\nDone! Updated ${updated} entries, skipped ${skipped} (already had data)`);
}

run().catch(console.error);
