// Supabase Analytics Tracking System
// Comprehensive visitor analytics for FrankLisk.com

import supabaseConfig from './js/supabase-config.js';

class AnalyticsTracker {
    constructor() {
        this.supabaseUrl = 'https://qgyxffmvtnjgwdnrpvaz.supabase.co';
        this.supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFneXhmZm12dG5qZ3dkbnJwdmF6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTc0NTgyMzYsImV4cCI6MjA3MzAzNDIzNn0.2qfHYdLZq-MfgcMEZD7bJLuF8ofMvCue3loAVvXFS4U';
        this.supabase = null;
        this.sessionId = null;
        this.sessionStartTime = Date.now();
        this.pageStartTime = Date.now();
        this.isReturningVisitor = false;
        
        this.init();
    }

    async init() {
        // Load Supabase client
        await this.loadSupabase();
        
        // Generate or retrieve session ID
        this.sessionId = this.generateSessionId();
        
        // Check if returning visitor
        this.isReturningVisitor = this.checkReturningVisitor();
        
        // Get device and location info
        const deviceInfo = await this.getDeviceInfo();
        const locationInfo = await this.getLocationInfo();
        
        // Track initial session
        await this.trackSession(deviceInfo, locationInfo);
        
        // Track initial page view
        await this.trackPageView();
        
        // Set up event listeners
        this.setupEventListeners();
        
        console.log('Analytics tracking initialized for session:', this.sessionId);
    }

    async loadSupabase() {
        // Load Supabase from CDN
        if (!window.supabase) {
            const script = document.createElement('script');
            script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
            document.head.appendChild(script);
            
            await new Promise((resolve) => {
                script.onload = resolve;
            });
        }
        
        this.supabase = window.supabase.createClient(this.supabaseUrl, this.supabaseKey);
    }

    generateSessionId() {
        // Check if session already exists (within 30 minutes)
        const existingSession = localStorage.getItem('analytics_session');
        const sessionTimeout = 30 * 60 * 1000; // 30 minutes
        
        if (existingSession) {
            const sessionData = JSON.parse(existingSession);
            if (Date.now() - sessionData.timestamp < sessionTimeout) {
                return sessionData.sessionId;
            }
        }
        
        // Generate new session ID
        const sessionId = 'session_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        localStorage.setItem('analytics_session', JSON.stringify({
            sessionId: sessionId,
            timestamp: Date.now()
        }));
        
        return sessionId;
    }

    checkReturningVisitor() {
        const visitorHistory = localStorage.getItem('analytics_visitor_history');
        if (visitorHistory) {
            return true;
        } else {
            // Mark as visited
            localStorage.setItem('analytics_visitor_history', JSON.stringify({
                firstVisit: Date.now()
            }));
            return false;
        }
    }

    async getDeviceInfo() {
        const ua = navigator.userAgent;
        
        // Detect device type
        const deviceType = /Mobi|Android/i.test(ua) ? 'mobile' : 
                          /Tablet|iPad/i.test(ua) ? 'tablet' : 'desktop';
        
        // Detect browser
        let browser = 'Unknown';
        if (ua.includes('Chrome')) browser = 'Chrome';
        else if (ua.includes('Firefox')) browser = 'Firefox';
        else if (ua.includes('Safari')) browser = 'Safari';
        else if (ua.includes('Edge')) browser = 'Edge';
        
        // Detect OS
        let os = 'Unknown';
        if (ua.includes('Windows')) os = 'Windows';
        else if (ua.includes('Mac')) os = 'macOS';
        else if (ua.includes('Linux')) os = 'Linux';
        else if (ua.includes('Android')) os = 'Android';
        else if (ua.includes('iOS')) os = 'iOS';
        
        return {
            user_agent: ua,
            device_type: deviceType,
            browser: browser,
            operating_system: os,
            screen_resolution: `${screen.width}x${screen.height}`,
            language: navigator.language,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
        };
    }

    async getLocationInfo() {
        try {
            // Try multiple IPv4-specific services
            let data = null;
            
            // Method 1: ipv4.ipapi.co (forces IPv4)
            try {
                console.log('Trying IPv4-specific endpoint...');
                const ipv4Response = await fetch('https://ipv4.ipapi.co/json/');
                data = await ipv4Response.json();
                console.log('IPv4 endpoint response:', data);
                
                // Verify it's actually IPv4
                if (data.ip && this.isIPv4(data.ip)) {
                    console.log('Successfully got IPv4 address:', data.ip);
                } else {
                    console.log('IPv4 endpoint returned non-IPv4 address:', data.ip);
                    data = null;
                }
            } catch (ipv4Error) {
                console.log('IPv4 endpoint failed:', ipv4Error);
            }
            
            // Method 2: Fallback to alternative IPv4 service
            if (!data) {
                try {
                    console.log('Trying alternative IPv4 service...');
                    const altResponse = await fetch('https://api.ipify.org?format=json');
                    const altData = await altResponse.json();
                    
                    if (altData.ip && this.isIPv4(altData.ip)) {
                        // Get location data from ipapi with the IPv4 address
                        const locationResponse = await fetch(`https://ipapi.co/${altData.ip}/json/`);
                        const locationData = await locationResponse.json();
                        
                        data = {
                            ip: altData.ip,
                            country_name: locationData.country_name,
                            region: locationData.region,
                            city: locationData.city
                        };
                        console.log('Alternative IPv4 service response:', data);
                    }
                } catch (altError) {
                    console.log('Alternative IPv4 service failed:', altError);
                }
            }
            
            // Method 3: Final fallback to general endpoint
            if (!data) {
                console.log('Using general endpoint as final fallback...');
                const response = await fetch('https://ipapi.co/json/');
                data = await response.json();
                console.log('General endpoint response:', data);
            }
            
            return {
                ip_address: data.ip,
                country: data.country_name,
                region: data.region,
                city: data.city
            };
        } catch (error) {
            console.log('Could not get location info:', error);
            return {
                ip_address: null,
                country: null,
                region: null,
                city: null
            };
        }
    }

    // Helper function to check if IP is IPv4
    isIPv4(ip) {
        const ipv4Regex = /^(([0-9]|[1-9][0-9]|1[0-9]{2}|2[0-4][0-9]|25[0-5])\.){3}([0-9]|[1-9][0-9]|1[0-9]{2}|2[0-4][0-9]|25[0-5])$/;
        return ipv4Regex.test(ip);
    }

    async trackSession(deviceInfo, locationInfo) {
        // Don't track visits to the stats dashboard
        if (window.location.pathname.includes('/stats')) {
            console.log('Skipping analytics tracking for stats page');
            return;
        }
        
        const sessionData = {
            session_id: this.sessionId,
            ...deviceInfo,
            ...locationInfo,
            referrer: document.referrer || null,
            landing_page: window.location.href,
            is_returning_visitor: this.isReturningVisitor,
            session_start: new Date().toISOString()
        };

        try {
            const { error } = await this.supabase
                .from('visitor_sessions')
                .insert([sessionData]);
            
            if (error) {
                console.error('Error tracking session:', error);
            }
        } catch (error) {
            console.error('Error tracking session:', error);
        }
    }

    async trackPageView() {
        // Don't track page views for the stats dashboard
        if (window.location.pathname.includes('/stats')) {
            return;
        }
        
        const pageData = {
            session_id: this.sessionId,
            page_url: window.location.href,
            page_title: document.title,
            timestamp: new Date().toISOString()
        };

        try {
            const { error } = await this.supabase
                .from('page_views')
                .insert([pageData]);
            
            if (error) {
                console.error('Error tracking page view:', error);
            }
        } catch (error) {
            console.error('Error tracking page view:', error);
        }
    }

    async trackClick(element, event) {
        const clickData = {
            session_id: this.sessionId,
            element_type: element.tagName.toLowerCase(),
            element_text: element.textContent?.trim()?.substring(0, 100) || null,
            element_url: element.href || null,
            click_position: JSON.stringify({
                x: event.clientX,
                y: event.clientY
            }),
            timestamp: new Date().toISOString()
        };

        try {
            const { error } = await this.supabase
                .from('click_events')
                .insert([clickData]);
            
            if (error) {
                console.error('Error tracking click:', error);
            }
        } catch (error) {
            console.error('Error tracking click:', error);
        }
    }

    async updateTimeOnPage() {
        const timeOnPage = Math.floor((Date.now() - this.pageStartTime) / 1000);
        
        try {
            // Update the most recent page view with time spent
            const { error } = await this.supabase
                .from('page_views')
                .update({ time_on_page: timeOnPage })
                .eq('session_id', this.sessionId)
                .eq('page_url', window.location.href)
                .order('timestamp', { ascending: false })
                .limit(1);
            
            if (error) {
                console.error('Error updating time on page:', error);
            }
        } catch (error) {
            console.error('Error updating time on page:', error);
        }
    }

    async updateSessionEnd() {
        const totalTime = Math.floor((Date.now() - this.sessionStartTime) / 1000);
        
        try {
            const { error } = await this.supabase
                .from('visitor_sessions')
                .update({ 
                    session_end: new Date().toISOString(),
                    total_time_seconds: totalTime 
                })
                .eq('session_id', this.sessionId);
            
            if (error) {
                console.error('Error updating session end:', error);
            }
        } catch (error) {
            console.error('Error updating session end:', error);
        }
    }

    setupEventListeners() {
        // Track clicks on all interactive elements
        document.addEventListener('click', (event) => {
            const element = event.target;
            
            // Track clicks on buttons, links, and other interactive elements
            if (element.tagName === 'A' || 
                element.tagName === 'BUTTON' || 
                element.onclick || 
                element.classList.contains('clickable')) {
                this.trackClick(element, event);
            }
        });

        // Track time on page when user leaves
        window.addEventListener('beforeunload', () => {
            this.updateTimeOnPage();
            this.updateSessionEnd();
        });

        // Track time on page periodically (every 30 seconds)
        setInterval(() => {
            this.updateTimeOnPage();
        }, 30000);

        // Track visibility changes (tab switching)
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                this.updateTimeOnPage();
            } else {
                this.pageStartTime = Date.now();
            }
        });

        // Track scroll depth
        let maxScrollDepth = 0;
        window.addEventListener('scroll', () => {
            const scrollDepth = Math.round((window.scrollY / (document.body.scrollHeight - window.innerHeight)) * 100);
            if (scrollDepth > maxScrollDepth) {
                maxScrollDepth = scrollDepth;
                // Could track this as a custom event if needed
            }
        });
    }

    // Public method to track custom events
    async trackCustomEvent(eventName, eventData = {}) {
        const customEventData = {
            session_id: this.sessionId,
            element_type: 'custom_event',
            element_text: eventName,
            element_url: JSON.stringify(eventData),
            timestamp: new Date().toISOString()
        };

        try {
            const { error } = await this.supabase
                .from('click_events')
                .insert([customEventData]);
            
            if (error) {
                console.error('Error tracking custom event:', error);
            }
        } catch (error) {
            console.error('Error tracking custom event:', error);
        }
    }
}

// Initialize analytics when DOM is loaded
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        window.analyticsTracker = new AnalyticsTracker();
    });
} else {
    window.analyticsTracker = new AnalyticsTracker();
}

// Export for use in other scripts
window.trackCustomEvent = function(eventName, eventData) {
    if (window.analyticsTracker) {
        window.analyticsTracker.trackCustomEvent(eventName, eventData);
    }
};