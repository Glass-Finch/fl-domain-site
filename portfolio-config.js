/**
 * Portfolio Configuration
 * Centralized strings and settings for the portfolio homepage
 */

export const PORTFOLIO_CONFIG = {
    // Supabase connection (same project as blog)
    supabase: {
        url: 'https://qgyxffmvtnjgwdnrpvaz.supabase.co',
        anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFneXhmZm12dG5qZ3dkbnJwdmF6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTc0NTgyMzYsImV4cCI6MjA3MzAzNDIzNn0.2qfHYdLZq-MfgcMEZD7bJLuF8ofMvCue3loAVvXFS4U'
    },

    // SEO meta tags (used by build.js to generate index.html)
    seo: {
        title: 'Frank Lisk | Electrician & Artist | Cedar Rapids, Iowa',
        description: 'Frank Lisk - Electrician, artist, industrial technician, drummer, and creative professional from Cedar Rapids, Iowa. Illuminating lives with line, light, and wire.',
        keywords: 'Frank Lisk, Franklin Lisk, artist, electrician, industrial technician, Cedar Rapids, Iowa, drummer, creative professional',
        author: 'Frank Lisk',
        canonicalUrl: 'https://franklisk.com',
        og: {
            title: 'Frank Lisk | Electrician & Artist',
            description: 'Illuminating lives with line, light, and wire.',
            type: 'profile',
            siteName: 'FrankLisk.com'
        }
    },

    // Hero section
    hero: {
        name: 'Frank Lisk',
        headline: "Hi, I'm Frank Lisk,",
        subtitle: 'Electrician & Artist.',
        tagline: 'Illuminating lives with line, light, and wire.',
        ctaButton: 'Explore Past Work',
    },

    // About/Resume section
    about: {
        sectionLabel: 'About',
        fullName: 'Franklin Gerald Lisk',
        title: 'Electrician, Industrial Technician & Artist',
        location: 'Cedar Rapids, Iowa',

        workExperience: {
            heading: 'Work Experience',
            jobs: [
                {
                    title: 'Wire Harness Assembly',
                    company: 'OHE Industries, Cedar Rapids, Iowa',
                    dates: 'April 2023 – February 2025',
                },
                {
                    title: 'ACM Installer',
                    company: 'Metal Design Systems Inc. (MDSI), Cedar Rapids, Iowa',
                    dates: 'April 2021 – January 2023',
                },
                {
                    title: 'Electrician',
                    company: 'Price Electric, Robins, Iowa',
                    dates: 'April 2015 – January 2021',
                },
            ],
        },

        education: {
            heading: 'Education',
            items: [
                {
                    title: 'Journeyman Electrician Program',
                    institution: 'ABC Iowa (Associated Builders and Contractors), Des Moines, Iowa',
                    dates: 'March 2015 – 2018',
                },
                {
                    title: 'High School Diploma',
                    institution: 'Kennedy High School, Cedar Rapids, Iowa',
                    dates: 'May 2011 – March 2015',
                    honors: 'High School Advanced Placement Honors',
                },
            ],
        },

        skills: {
            heading: 'Skills',
            items: [
                'Team Management & Leadership',
                'Logistics & Scheduling',
                'Sales & Customer Service',
                'Safety Training (OSHA, PPE, Fall Protection)',
                'Machine Operation Proficiency',
                'Time Management',
                'Proficient with Tools',
            ],
        },

        languages: {
            heading: 'Languages',
            items: [
                'English',
                'German',
                'ASL (American Sign Language)',
            ],
        },

        projects: {
            heading: 'Notable Projects',
            items: [
                {
                    title: 'Residential Electrical Construction',
                    description: '3 years of residential electrical builds for Skogman Homes',
                },
                {
                    title: 'Industrial Electrical Work',
                    description: '2-year factory remodel project at Blue Bunny Ice Cream facility',
                },
                {
                    title: 'Commercial Electrical Systems',
                    description: 'Altorfer Caterpillar switch building accounts: Built over 10,000 switches',
                    subtext: 'Operated termination machines and hand tools for over 5,000 wire terminations',
                },
                {
                    title: 'Team Leadership & Training',
                    description: 'Improved and trained team members for efficiency and production across 50+ Jeep dealerships',
                    details: [
                        'Travel with company vehicle',
                        'Assumed responsibility for crew members',
                        'Scheduling and diplomatic tasks',
                    ],
                },
            ],
        },
    },

    // Contact section
    contact: {
        sectionLabel: 'Contact',
        heading: 'Get in Touch',
        description: 'Have a question or want to work together? Send me a message.',
        form: {
            nameLabel: 'Name',
            namePlaceholder: 'Your name',
            emailLabel: 'Email (optional)',
            emailPlaceholder: 'your@email.com',
            messageLabel: 'Message',
            messagePlaceholder: 'Your message...',
            submitButton: 'Send Message',
            submittingButton: 'Sending...',
            successMessage: 'Message sent! I\'ll get back to you soon.',
            errorMessage: 'Something went wrong. Please try again.',
        },
    },

    // Social section
    social: {
        sectionLabel: 'Social',
        heading: 'Follow Along',
        links: [
            {
                name: 'Instagram',
                url: 'https://www.instagram.com/l9negative1',
                icon: 'instagram',
            },
            {
                name: 'Art',
                url: 'https://www.instagram.com/9egative_art',
                icon: 'instagram',
            },
            {
                name: 'Facebook',
                url: 'https://www.facebook.com/l9negative1',
                icon: 'facebook',
            },
            {
                name: 'Threads',
                url: 'https://www.threads.com/@l9negative1',
                icon: 'threads',
            },
            {
                name: 'X',
                url: 'https://x.com/xTheNegative1x',
                icon: 'x',
            },
        ],
    },

    // Footer
    footer: {
        location: 'Cedar Rapids, Iowa',
        copyright: '2026 Blue Bee Island Company',
        copyrightUrl: 'https://bluebeeisland.com/',
    },

    // Navigation
    nav: {
        links: [
            { label: 'Home', href: '#hero' },
            { label: 'About', href: '#about' },
            { label: 'Contact', href: '#contact' },
            { label: 'Social', href: '#social' },
        ],
    },

    // Private links (Frank-only)
    privateLinks: {
        heading: 'Private Links',
        links: [
            {
                label: 'Fuck the Seahawks',
                url: 'https://fucktheseahawks.com/updates?device=frank', // TODO: Change to ?mode=maki per #292
            },
            {
                label: 'Letters from a Ghost',
                url: 'https://summersavefile.com/blog?device=frank',
            },
        ],
    },
};
