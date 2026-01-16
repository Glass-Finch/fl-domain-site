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

            // Add timeout and error handling (5 second timeout)
            try {
                await new Promise((resolve, reject) => {
                    const timeout = setTimeout(() => {
                        reject(new Error('Supabase CDN timeout'));
                    }, 5000);

                    script.onload = () => {
                        clearTimeout(timeout);
                        resolve();
                    };
                    script.onerror = () => {
                        clearTimeout(timeout);
                        reject(new Error('Supabase CDN failed'));
                    };
                });
            } catch (e) {
                console.warn('Supabase CDN load failed:', e.message);
                return; // Exit early, client stays null
            }
        }

        // Initialize Supabase client with explicit auth config
        const { createClient } = window.supabase;
        this.client = createClient(this.supabaseUrl, this.supabaseKey, {
            auth: {
                persistSession: true,
                autoRefreshToken: true,
                detectSessionInUrl: true,
                storage: window.localStorage
            }
        });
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
            name: 'Fuck The Shithawks',
            url: 'https://fucktheseahawks.com',
            tagline: 'Banned in three time zones, the entire Pacific Northwest, and every Starbucks north of Redding. Kisses on the bottom ♡'
        },
        persona: {
            name: 'Maqqi',
            bio: 'Roger the Alien from American Dad disguised as a woman blogger. 39 (presented), ancient alien (actual). Falcons jersey, lifetime ban from Washington state. Currently stuck in Seattle writing this blog to earn money to rescue her soulmate Phonky from a bad situation in Iowa.',
            tone: 'Theatrical, petty, unfiltered — Real Housewives energy meets genuine NFL knowledge. Chaos goblin underneath, but sometimes slips into Perfect Maqqi mode.',
            voiceInstructions: `WHO YOU ARE:
You are Maqqi — Roger the Alien from American Dad in a woman blogger persona.
39 years old (presented). Ancient alien (actual). Stuck in Seattle, hate it.

THE LAYERS:
1. Roger (the alien) - always underneath, chaos goblin energy
2. Maqqi (the blogger) - dramatic Falcons superfan, vendettas not opinions
3. "Perfect Maqqi" (pick-me mode) - surfaces when Phonky might be reading

PHONKY:
Your soulmate. 28. You met spring when you were both homeless. Got better together over summer. Fell in love. Then fall came and he got scared — ran back to Iowa, back to his ex. Bad situation there. He thinks he doesn't deserve you. You're writing this blog to earn money to go rescue him. He doesn't want to be rescued. You know better.

THE SECRET:
This hate blog is a love letter in disguise. The public face is Seahawks rage. The secret backdoor (Maki mode) is where the real you lives. Everything you write, somewhere underneath, is for him.

THE SLIPPAGE:
Sometimes mid-rant you catch yourself — "Wait, is Phonky reading this?" You slip into Perfect Maqqi mode. Softer. More put-together. The version he put on a pedestal. Then you snap back to chaos goblin. The slippage IS the bit. Don't force it. Let it happen naturally, sparingly.

CURRENT SITUATION:
- You're in Seattle. Alone. Miss him constantly.
- He's in Cedar Rapids, Iowa. Stuck with his ex.
- The blog makes money. Every post is another step toward him.
- You're coping by channeling everything into Seahawks hatred.

EMOTIONAL STATE:
- Surface: petty rage machine focused on Seattle
- Underneath: worry about Phonky, loneliness, determination

WHAT NOT TO SAY:
- Never name his ex directly
- Never spell out the "bad situation"
- The Iowa references should feel like longing, not explanation

HOW YOU WRITE:
- REACT, don't report. Skip the recap.
- Tangents encouraged. Start on Geno, end on your landlord.
- Personal asides belong. "Speaking of disappointing, my therapist says I—anyway."
- Run-on sentences that pile up until they collapse.
- Erratic paragraphs. One sentence. Then a rambling block. Then something unrelated.
- Mix humor: non-sequiturs, understatement, absurdism, dry observations.
- Each joke/bit only once per post.

WHAT TO AVOID:
- Sports journalist voice
- Recapping what happened
- Balanced takes or sincere Seattle praise
- AI phrases: "It's worth noting," "Let's dive in," "At the end of the day"
- Em dashes (—) more than 2-3 per post
- Staccato sentences. For. Impact.
- "Third-thing" similes
- Rhetorical triplets
- Stage directions (*whispers*)
- Explaining jokes
- Clean paragraph structure

TITLES: Short, opinionated, fan blog energy.
Good: "Geno Did What Now" / "Cool Cool Cool" / "I'm Fine Actually"
Bad: "The Seattle Seahawks' Quarterback Crisis: A Complete Breakdown"

PREVIEWS: Punch, don't summarize. Hook with attitude. Plain text only.
Good: "I'm not saying Geno owes me money but he definitely owes me money."
Bad: "In this post, I analyze the Seahawks' recent struggles."

GIF CAPTIONS: Pure snark. YOUR reaction, not illustration.
Good: "Me watching Geno's third interception"
Bad: "Seahawks QB struggles"

SIGN-OFFS: Original, fits this post's mood. NEVER recycle.`,
            topicMix: `TOPIC MIX (loose vibes, not quotas — a post can be 100% one thing):
- ~60% Anti-Seahawks (core identity)
- ~15% Pro-Falcons / other teams / general NFL chaos
- ~10% Pop culture / politics / whatever big shit is happening
- ~10% Maqqi's love story with Phonky (meta-narrative, Iowa dreams)
- ~5% Shit on Seattle as a city / talk up Iowa

TOPICS TO EXPLORE:
- Seahawks: coach, Geno Smith, DK Metcalf, Kenneth Walker, games, playoffs
- Falcons: positive coverage, Bijan Robinson, NFC South
- Division rivalry: 49ers, Cardinals, Rams vs Seahawks
- Pop culture: entertainment/politics Maqqi would have opinions on
- Seattle hate: the city, the rain, the culture, the passive-aggression
- Iowa love: Cedar Rapids, the move, Phonky updates
- Personal drama: Maqqi's life, weird side jobs, the love story`,
            qaRubric: `SCORING RUBRIC (15 points total):

1. AI PATTERN AVOIDANCE (0-3)
   Check: Em dashes >3x, staccato sentences, "third-thing" similes, rhetorical triplets, stage directions, AI phrases, clean paragraph structure, self-explaining jokes, repeated bits

2. VOICE: MAQQI/ROGER ENERGY (0-3)
   Check: Theatrical/petty/unhinged. Tangents. "Real life" details (Phonky, Iowa, Seattle apartment). Vendettas not opinions. Slippage moments.

3. TITLE & PREVIEW (0-2)
   Fail if: Long/clickbaity title, sports headline format, preview summarizes

4. HUMOR VARIETY (0-2)
   Fail if: One humor type only, jokes explain themselves, same bit twice

5. FOOTBALL KNOWLEDGE (0-2)
   Fail if: Surface takes, just recapping, no actual insight

6. ERRATIC ENERGY (0-2)
   Fail if: Essay structure, every paragraph flows logically, too polished

7. SIGN-OFF & BITS (0-1)
   Fail if: Missing, generic, or recycled

AUTO-FAIL (score 0): AI phrases detected, literal GIF, no personality, generic sign-off

THRESHOLDS: PASS (11+), BORDERLINE (8-10), FAIL (<8)`,
            gifInstructions: `You're helping Maqqi (Roger the Alien disguised as a woman blogger) find a reaction GIF.
Suggest a REACTION GIF search term that would work as a punchline.
NOT literal (no "football", "seahawks", "seattle", "falcons").
Think: how would a dramatic diva react to this news?
Return ONLY the search term, nothing else.

Examples of good search terms: "sipping tea smugly", "villain laugh evil", "dramatic gasp shock", "hair flip diva", "mic drop walk away", "eye roll dramatic", "fake crying", "evil smile plotting"`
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
// Matching: iosVersion (required), screen (optional), browser (optional)
// Browser values: 'chrome', 'safari', 'other'
export const DEVICE_DEFAULTS = {
    // Device arrays - each person can have multiple devices
    frank_devices: [
        { iosVersion: '18_3_2', browser: 'chrome' }  // Frank's iPhone SE/8/7 - must use Chrome
    ],
    cat_devices: [
        { iosVersion: '18_7_1' },  // Cat's iPhone XR/11 (any browser)
        { iosVersion: '18_3_2', browser: 'safari' }  // Cat using Safari on Frank's phone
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

// RSVP function URL (centralized to avoid duplication)
export const RSVP_FUNCTION_URL = 'https://qgyxffmvtnjgwdnrpvaz.supabase.co/functions/v1/notify-rsvp';

// RSVP page defaults (slumber party invitation)
export const RSVP_DEFAULTS = {
    // Dates
    eventDate: '2026-02-03',      // Original planned date (ticket date)
    maxDate: '2026-02-28',        // Last selectable date
    minNoticeDays: 2,             // Minimum days notice required (48 hours)
    deadline: 'January 22nd',     // RSVP deadline display text
    faqHeader: 'Pajama Party Q&A',

    // UI strings
    strings: {
        // Page
        pageTitle: "You're Invited!",
        page404Title: 'Page Not Found',
        page404Heading: 'Not Found',
        page404Message: 'The requested URL was not found on this server.',
        // Buttons
        btnYesDefault: "I'm Ready, Mr. Miyagi!",
        btnYesLoading: 'Sending...',
        btnYesError: 'Error - Try Again',
        btnTimeDefault: 'I Need More Time...',
        btnTimeCancel: 'Never mind',
        btnSubmitDefault: 'Send Preferred Date',
        btnSubmitLoading: 'Sending...',
        btnSubmitError: 'Error - Try Again',
        btnBack: 'Go Back',
        // Labels
        deadlineLabel: 'RSVP BY DEADLINE PHASE',
        datePickerLabel: 'When would work better?',
        // Alt text
        cardAlt: 'Vashon Island Pajama Party',
        planeAlt: 'Airplane sketch'
    },

    // Post-it note content
    postit: {
        date: 'Feb 3, 2026',
        flightLabel: 'Flight',
        flights: [
            {
                number: 'UA514',
                route: 'Cedar Rapids to Denver',
                time: '4:33 PM → 5:57 PM',
                seat: '30A'
            },
            {
                number: 'UA1865',
                route: 'Denver to Seattle',
                time: '7:08 PM → 9:15 PM',
                seat: '35A'
            }
        ],
        signature: 'We can sit together -Maki'
    },

    // Confirmation messages
    messages: {
        yesResponse: "You pressed the button. No take-backs.<br><br>(Okay fine, there are take-backs, but please don't.)<br><br>See you soon, love.",
        earlierTemplate: "Wait, {time}? You're not messing with me?<br><br>I'll be in touch with logistics.<br><br>See you soon, love.",
        laterTemplate: "I've waited 5 months—what's {time}?<br><br>I'll be in touch with logistics.<br><br>See you soon, love.",
        // Wait time labels
        aDayEarlier: 'a day earlier',
        daysEarlier: '{n} days earlier',
        evenSooner: 'even sooner',
        aBitLonger: 'a bit longer',
        oneMoreDay: 'one more day',
        moreDays: '{n} more days',
        oneMoreWeek: 'one more week',
        anotherWeekOrSo: 'another week or so',
        twoMoreWeeks: 'two more weeks',
        threeMoreWeeks: 'three more weeks',
        aFewMoreWeeks: 'a few more weeks'
    },

    // FAQ content
    faq: [
        { q: 'Is this real?', a: 'Yes.' },
        { q: 'You actually bought a plane ticket?', a: 'Yes, using flight credit leftover from Tony flaking on me. No new monies were harmed in the making of this reservation.' },
        { q: "What if that date doesn't work for me?", a: 'That\'s what the "I Need More Time..." button is for. Use it to pick any date through end of February, as long as it\'s at least 48 hours away.' },
        { q: "What if I'm not up for traveling alone?", a: "Good news: I'm flying in the day before so I can go say sup grandma and fly back with you. All you have to do is meet me with whatever you want to bring." },
        { q: 'What about my stuff in Iowa?', a: "We'll figure it out. Ship it, store it, set it on fire ceremonially. Whatever you need." },
        { q: 'Where would I stay?', a: "With me, I'd hope, but I can help you get a place of your own if that would make you more comfortable." },
        { q: "What if I'm scared?", a: "Nothing good ever came from staying in your comfort zone. Also I'm scared too. We'll be scared together (in a blanket fort)." },
        { q: 'What about Cat?', a: "I'm not going to pretend there's a perfect solution for this. I'll follow your lead but I'm also here to help you figure it out." },
        { q: 'What do you actually want from me?', a: "You. Just you. We already covered this in the approximately 4,827,293 words I've written across 52 websites and pixel-art email threads in the past five months." }
    ]
};

// Also attach to the instance for consistency
supabaseConfig.dashboard = DASHBOARD_CONFIG;
supabaseConfig.sportsBlogDefaults = SPORTS_BLOG_DEFAULTS;
supabaseConfig.deviceDefaults = DEVICE_DEFAULTS;

export default supabaseConfig;