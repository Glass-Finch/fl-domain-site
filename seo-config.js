// SEO Configuration for Frank Lisk Domain Site
const SEO_CONFIG = {
    // Primary Information
    primaryName: "Frank Lisk",
    alternateName: "Franklin Lisk",
    location: {
        city: "Cedar Rapids",
        state: "Iowa",
        fullLocation: "Cedar Rapids, Iowa"
    },
    
    // Contact Information
    email: "admin@franklisk.com",
    domains: ["notfranklisk.com", "franklinlisk.com", "franklisk.com", "catmoodyisabusive.com", "forcemeetsobject.com", "summersavefile.com", "fucktheseahawks.com"],
    
    // Professions/Interests (for keyword targeting)
    professions: [
        "artist",
        "electrician", 
        "drummer",
        "viking enthusiast",
        "Yugioh player",
        "musician",
        "electrical contractor",
        "creative professional"
    ],
    
    // SEO Metadata
    seo: {
        title: "FrankLisk.com",
        description: "This website has no affliation with Frank (Franklin Gerald Lisk) or Cat (Catherine Diane Moody).",
        
        // Long-tail keyword combinations
        keywords: [
            "Frank Lisk artist Cedar Rapids Iowa",
            "Franklin Lisk electrician Cedar Rapids",
            "Frank Lisk drummer musician Iowa",
            "Franklin Lisk artist Cedar Rapids",
            "Frank Lisk electrical contractor Iowa",
            "Franklin Lisk creative professional",
            "Frank Lisk viking enthusiast Cedar Rapids",
            "Franklin Lisk Yugioh player Iowa",
            "Frank Lisk domain for sale",
            "Franklin Lisk contact information",
            "Cedar Rapids artist Frank Lisk",
            "Cedar Rapids electrician Franklin Lisk",
            "Iowa drummer Frank Lisk",
            "Iowa artist Franklin Lisk",
            "Frank Lisk Cedar Rapids Iowa",
            "Franklin Lisk Cedar Rapids Iowa"
        ],
        
        // Canonical URLs
        canonicalUrl: "https://franklisk.com",
        alternateUrls: [
            "https://franklinlisk.com",
            "https://franklisk.com",
            "https://notfranklisk.com",
            "https://catmoodyisabusive.com",
            "https://forcemeetsobject.com",
            "https://summersavefile.com",
            "https://fucktheseahawks.com"
        ],
        
        // Open Graph specific
        ogImage: null, // Add image URL when available
        ogType: "profile",
        
        // Twitter specific  
        twitterHandle: null, // Add if available
        
        // Local Business Schema (for electrician work)
        businessSchema: {
            "@context": "https://schema.org",
            "@type": "LocalBusiness",
            "name": "Frank Lisk Electrical Services",
            "alternateName": "Franklin Lisk Electrical Services",
            "description": "Professional electrical services in Cedar Rapids, Iowa",
            "address": {
                "@type": "PostalAddress",
                "addressLocality": "Cedar Rapids",
                "addressRegion": "Iowa",
                "addressCountry": "US"
            },
            "contactPoint": {
                "@type": "ContactPoint",
                "email": "admin@franklisk.com",
                "contactType": "business inquiries"
            },
            "priceRange": "$$",
            "serviceArea": {
                "@type": "City",
                "name": "Cedar Rapids, Iowa"
            }
        },
        
        // Person Schema (for artist/musician identity)
        personSchema: {
            "@context": "https://schema.org",
            "@type": "Person",
            "name": "Frank Lisk",
            "alternateName": "Franklin Lisk",
            "description": "Artist, electrician, drummer, viking enthusiast, and Yugioh player from Cedar Rapids, Iowa",
            "jobTitle": ["Artist", "Electrician", "Drummer"],
            "knowsAbout": ["Electrical Work", "Art", "Music", "Drumming", "Viking History", "Yugioh"],
            "address": {
                "@type": "PostalAddress",
                "addressLocality": "Cedar Rapids",
                "addressRegion": "Iowa",
                "addressCountry": "US"
            },
            "contactPoint": {
                "@type": "ContactPoint",
                "email": "admin@franklisk.com",
                "contactType": "personal"
            },
            "url": "https://franklisk.com",
            "sameAs": [
                "https://franklinlisk.com",
                "https://franklisk.com",
                "https://notfranklisk.com",
                "https://catmoodyisabusive.com",
                "https://forcemeetsobject.com",
                "https://summersavefile.com",
                "https://fucktheseahawks.com"
            ]
        },
        
        // FAQ Schema for better featured snippets
        faqSchema: {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [
                {
                    "@type": "Question",
                    "name": "Who is Frank Lisk?",
                    "acceptedAnswer": {
                        "@type": "Answer",
                        "text": "Frank Lisk (also known as Franklin Lisk) is an artist, electrician, drummer, viking enthusiast, and Yugioh player from Cedar Rapids, Iowa."
                    }
                },
                {
                    "@type": "Question", 
                    "name": "How can I contact Frank Lisk?",
                    "acceptedAnswer": {
                        "@type": "Answer",
                        "text": "You can contact the domain registrant at admin@franklisk.com for domain transfer inquiries."
                    }
                },
                {
                    "@type": "Question",
                    "name": "Where is Frank Lisk located?",
                    "acceptedAnswer": {
                        "@type": "Answer",
                        "text": "Frank Lisk is located in Cedar Rapids, Iowa."
                    }
                }
            ]
        }
    }
};