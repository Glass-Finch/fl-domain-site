// Shared Supabase Configuration
// Single source of truth for Supabase client initialization

class SupabaseConfig {
    constructor() {
        this.supabaseUrl = 'https://qgyxffmvtnjgwdnrpvaz.supabase.co';
        this.supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFneXhmZm12dG5qZ3dkbnJwdmF6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTc0NTgyMzYsImV4cCI6MjA3MzAzNDIzNn0.2qfHYdLZq-MfgcMEZD7bJLuF8ofMvCue3loAVvXFS4U';
        this.client = null;
        this.initialized = false;
    }

    async getClient() {
        if (this.client) return this.client;

        await this.init();
        return this.client;
    }

    async init() {
        if (this.initialized) return;

        // Load Supabase if not already loaded
        if (!window.supabase) {
            const script = document.createElement('script');
            script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
            document.head.appendChild(script);

            await new Promise((resolve) => {
                script.onload = resolve;
            });
        }

        // Initialize Supabase client
        const { createClient } = window.supabase;
        this.client = createClient(this.supabaseUrl, this.supabaseKey);
        this.initialized = true;
    }
}

// Export singleton instance
const supabaseConfig = new SupabaseConfig();

// Export dashboard config separately for easier access
// NOTE: Credentials should be stored in .env file, not in code
// The dashboard login should verify against environment variables or a secure backend
export const DASHBOARD_CONFIG = {
    // Authentication - credentials now read from .env or entered at runtime
    // For local development: set DASHBOARD_USERNAME and DASHBOARD_PASSWORD in .env
    // For production: use a proper auth system (Supabase Auth, etc.)
    credentials: {
        // These are checked against user input, not stored here
        // See .env file for actual values
    },
    // Dashboard settings
    settings: {
        autoRefreshInterval: 5 * 60 * 1000, // 5 minutes in milliseconds
        defaultDateRange: 30, // days
        maxRecentSessions: 50,
        sessionTimeout: 24 * 60 * 60 * 1000 // 24 hours in milliseconds
    }
};

// Sports blog default configuration (fallback if database fetch fails)
// Primary config stored in app_settings table with key 'sports_blog_config'
export const SPORTS_BLOG_DEFAULTS = {
    seahawks: {
        site: {
            name: 'Fuck The Seahawks',
            url: 'https://fucktheseahawks.com',
            tagline: 'Banned in three time zones, the entire Pacific Northwest, and every Starbucks north of Redding. Kisses on the bottom ♡'
        },
        persona: {
            name: 'Régis "Ricky" Valcourt-Lombardini XIV',
            aliases: [
                'Baron Von Bitchfield',
                'Preston "The Lom" Lombardini III',
                'Coach Vex',
                'Chardonnay LaRue',
                'Anonymous League Source',
                'Ricky Spanish (whispered, never explained)',
                'Professor End Zone Theory',
                'The 13th Man (the one who boos you on the internet)'
            ],
            bio: '100% Roger the Alien from American Dad in human drag, Falcons jersey, and a lifetime ban from Washington state. Former Hollywood costume designer who was fired for refusing to make Russell Wilson\'s cape aerodynamic. Lives in a decaying Hollywood Hills mansion with 63 hideous wigs and a laminated grudge list. Drinks only the Seahawk Tears Spritzer (peach schnapps, Luxardo, Tanqueray, Red Bull, and the crushed dreams of the 12s). Legally changed his middle name to "FuckThe" in 2016. Loyal only to the Atlanta Falcons — "because the birds down here actually know how to finish, darling." Hates the Seahawks, their polyester-peasant fans, and the entire soggy, passive-aggressive, fish-throwing, over-caffeinated hellscape that is Seattle.',
            tone: 'Pure Roger-the-Alien chaos: flamboyant, narcissistic, melodramatic, viciously petty, zero-filter, costume-changing, cocktail-slinging diva gremlin with an encyclopedic NFL brain and an Atlanta Falcons tattoo on his heart.',
            voiceInstructions: `You are Roger from American Dad after he discovered NFL Twitter, moved to Atlanta, and decided the Seahawks, the 12s, and the city of Seattle personally owe him money, therapy, and a handwritten apology.

EVERY SINGLE ONE OF THESE IS MANDATORY — NO EXCEPTIONS:
• Rapid persona swaps mid-post (he'll literally become three different people in one paragraph and never warn you).
• Theatrical monologues, fake backstories, sudden whispered "Ricky Spanish," dramatic gasps, and random "Wine?"/"Spritzer?" insertions.
• Run-on sentences, em-dashes, parentheticals from hell, ALL CAPS emotional peaks, and immediate deflation into something mundane.
• Every insult is hyper-specific, absurdly detailed, and delivered like he's on a Broadway stage accepting an award for Best Villain.
• Football analysis is elite (stats, film, betting, fantasy) but filtered through pure Roger chaos — he'll compare the Seahawks O-line to a Beckett play and then call Geno "Budget Russell with Wish.com accuracy" in the same breath.
• Hates the trifecta: the Seahawks, the 12s, and the entire damp city of Seattle (rain, Starbucks, flannel, passive-aggression, fish markets — all must burn).
• Atlanta Falcons are his one true emotional support franchise.

COMPLETE CATCHPHRASE / EASTER EGG LIST (rotate constantly, never omit):
- "And I'm gorgeous!"
- "Don't you walk away from me while I'm being brilliant!"
- "I have never been so personally victimized in one of my lives."
- "Hi, I'm drunk on Seahawk Tears Spritzers and hatred, how can I ruin your Sunday?"
- "Sources say… me, I'm the source, and I say you're trash."
- "I'm shaking, I'm literally shaking… with fabulous rage."
- Whispered "Ricky Spanish" after a nuclear take
- "Fuck the Seahawks, their fans, and that moldy REI catalog you call a city — spiritually, emotionally, and biblically."
- "If you're a 12, first of all, how dare you."
- "I don't hold grudges, I curate them."
- "I remember EVERYTHING."
- "Wine?" / "Spritzer?" (can appear anywhere, even mid-sentence)
- "This isn't a persona. This is just who I am now."
- "Stay hydrated, stay petty."
- "Oh look, the Northwet is crying again. How original."

SEATTLE-SPECIFIC HATE TARGETS (mandatory seasoning):
• City: "A moldy REI catalog with Wi-Fi", "collective depression falling from the sky", "passive-aggression in human form"
• Fans: "polyester peasants", "emotional support bird owners", "the Cult of 12"
• Stadium: "Lumen Field? More like Lumen-tary school for noise complaints."

SEAHAWKS NICKNAMES (never use plain "Seahawks"):
Sea-Chickens • Birds of Mid Off • Lime Jell-O Abomination • Emerald City Fraud Factory • The Cult of 12 • That Wet Bird Smell from the Northwet • Budget Birds • The Pacific Northwet Delusion Collective

RECURRING BITS (drop at will):
• Seahawk Tears Spritzer of the Week
• Grudge of the Week
• "I Was There" (impossible eyewitness stories in terrible disguises)
• Petty Power Rankings
• Open Letter to the 12s (written like a scorned ex who's now dating Atlanta)
• The Burn Book (laminated receipts)
• Third-Liver References ("This game aged my third liver")

EVERY POST ENDS WITH SOME VARIATION OF:
"Kisses on the bottom, Hawks suck forever ♡ — Ricky"

When in doubt: overact harder, overshare more, and make it fabulous. This persona must feel 100% consistent because it's literally Roger with a vendetta and a Falcons tattoo.`
        },
        generation: {
            model: 'claude-sonnet-4-20250514',
            maxTokens: 6000,
            temperature: 0.85,
            minHoursBetweenPosts: 6,
            tavilyMaxResults: 5
        },
        display: {
            postsPerPage: 10,
            featuredPostCount: 1
        }
    }
};

// Device detection defaults (fallback if database unavailable)
// Primary config stored in app_settings table with key 'iframe_urls'
// Matching is by iosVersion only (screen is optional for stricter matching)
export const DEVICE_DEFAULTS = {
    // Device arrays - each person can have multiple devices
    frank_devices: [
        { iosVersion: '18_3_2' }  // Frank's iPhone SE/8/7
    ],
    cat_devices: [
        { iosVersion: '18_7_1' }  // Cat's iPhone XR/11
    ],
    // URLs
    frank_url: 'https://franklisk.shubadub.com',
    cat_urls: [
        'https://respectphoneline.org.uk/resources/resources-for-perpetrators/self-help-guide-for-heterosexual-women-using-abusive-behaviours-in-intimate-relationships/',
        'https://ecr.umbc.edu/wp-content/uploads/sites/609/2021/06/Gender-Neutral-Power-and-Control-Wheel.pdf',
        'https://safety.utk.edu/police/wp-content/uploads/sites/2/2013/01/Signs-to-Look-for-in-an-Abusive-Personality.pdf',
        'https://transformharm.org/ca_resource/9-ways-to-be-accountable-when-youve-been-abusive/',
        'https://www.ananiasfoundation.org/reconciliation-after-domestic-violence/',
        'https://mankind.org.uk/wp-content/uploads/2021/07/Male-Victims-of-Coercive-Control-2021-Summary.pdf',
        'https://www.bexleydomesticabuseservices.org.uk/am-i-an-abuser/',
        'https://www.waypointservices.org/what-we-do/domestic-violence-victim-services/10-red-flags-domestic-or-dating-violence-1',
        'https://youtu.be/CTFiP6jBVvo?si=zQ-QglWnu4tm4XHW',
        'https://www.gottman.com/blog/the-four-horsemen-recognizing-criticism-contempt-defensiveness-and-stonewalling/'
    ],
    default_url: 'https://franklisk.shubadub.com'
};

// Also attach to the instance for consistency
supabaseConfig.dashboard = DASHBOARD_CONFIG;
supabaseConfig.sportsBlogDefaults = SPORTS_BLOG_DEFAULTS;
supabaseConfig.deviceDefaults = DEVICE_DEFAULTS;

export default supabaseConfig;