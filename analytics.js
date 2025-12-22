// Supabase Analytics Tracking System
// Comprehensive visitor analytics for FrankLisk.com

import supabaseConfig from './js/supabase-config.js';
import { StorageUtils, LocationUtils } from './shared/utils.js';
import { isFrank, isCat } from './js/conditional-iframe.js';
import { deviceOverride } from './js/device-override.js';

class AnalyticsTracker {
    constructor() {
        this.supabase = null;
        this.sessionId = null;
        this.sessionStartTime = Date.now();
        this.pageStartTime = Date.now();
        this.isReturningVisitor = false;
        
        this.init();
    }

    async init() {
        // Get Supabase client
        this.supabase = await supabaseConfig.getClient();
        
        // Generate or retrieve session ID
        this.sessionId = this.generateSessionId();

        // Expose session ID globally for other modules (e.g., escape fund)
        window.analyticsSessionId = this.sessionId;

        // Check if returning visitor
        this.isReturningVisitor = this.checkReturningVisitor();
        
        // Get device and location info
        const deviceInfo = await this.getDeviceInfo();
        const locationInfo = await this.getLocationInfo();
        
        // Track initial session
        await this.trackSession(deviceInfo, locationInfo);
        
        // Track initial page view
        await this.trackPageView();

        // Track pending domain redirect (from sessionStorage)
        await this.trackPendingRedirect();

        // Set up event listeners
        this.setupEventListeners();
    }

    generateSessionId() {
        // Check if session already exists (within 30 minutes)
        const sessionData = StorageUtils.getItem('analytics_session', null);
        const sessionTimeout = 30 * 60 * 1000; // 30 minutes

        if (sessionData && Date.now() - sessionData.timestamp < sessionTimeout) {
            return sessionData.sessionId;
        }

        // Generate new session ID
        const sessionId = 'session_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        StorageUtils.setItem('analytics_session', {
            sessionId: sessionId,
            timestamp: Date.now()
        });

        return sessionId;
    }

    checkReturningVisitor() {
        const visitorHistory = StorageUtils.getItem('analytics_visitor_history', null);
        if (visitorHistory) {
            return true;
        } else {
            // Mark as visited
            StorageUtils.setItem('analytics_visitor_history', {
                firstVisit: Date.now()
            });
            return false;
        }
    }

    async getDeviceInfo() {
        const ua = navigator.userAgent;
        
        // Detect device type
        const deviceType = /Mobi|Android/i.test(ua) ? 'mobile' : 
                          /Tablet|iPad/i.test(ua) ? 'tablet' : 'desktop';
        
        // Detect browser - order matters for iOS browsers
        let browser = 'Unknown';
        if (ua.includes('CriOS')) browser = 'Chrome';        // Chrome on iOS
        else if (ua.includes('FxiOS')) browser = 'Firefox';  // Firefox on iOS
        else if (ua.includes('EdgiOS')) browser = 'Edge';    // Edge on iOS
        else if (ua.includes('Edg')) browser = 'Edge';       // Edge desktop
        else if (ua.includes('Chrome')) browser = 'Chrome';  // Chrome desktop
        else if (ua.includes('Firefox')) browser = 'Firefox';
        else if (ua.includes('Safari')) browser = 'Safari';
        
        // Detect OS (check mobile OS first before desktop OS)
        let os = 'Unknown';
        if (ua.includes('iPhone') || ua.includes('iPad') || ua.includes('iPod')) os = 'iOS';
        else if (ua.includes('Android')) os = 'Android';
        else if (ua.includes('Windows')) os = 'Windows';
        else if (ua.includes('Mac')) os = 'macOS';
        else if (ua.includes('Linux')) os = 'Linux';
        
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
        return await LocationUtils.getIPv4Location();
    }

    async trackSession(deviceInfo, locationInfo) {
        // Don't track visits to the stats dashboard
        if (window.location.pathname.includes('/stats')) {
            return;
        }

        // Determine device label (Frank/Cat) at session creation
        const deviceLabel = isFrank() ? 'Frank' : isCat() ? 'Cat' : null;

        // Mark as simulated if using URL override (#278)
        const isSimulated = deviceOverride.isActive();

        const sessionData = {
            session_id: this.sessionId,
            ...deviceInfo,
            ...locationInfo,
            referrer: document.referrer || null,
            landing_page: window.location.href,
            is_returning_visitor: this.isReturningVisitor,
            session_start: new Date().toISOString(),
            device_label: deviceLabel,
            is_simulated: isSimulated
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

    async trackPendingRedirect() {
        const redirectData = sessionStorage.getItem('domain_redirect');
        if (!redirectData) return;

        sessionStorage.removeItem('domain_redirect');

        try {
            const { from, to } = JSON.parse(redirectData);
            await this.trackCustomEvent('domain_redirect', {
                from_domain: from,
                redirect_to: to
            });
        } catch (e) {
            // Invalid JSON data, ignore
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
            })
            // timestamp removed - let database DEFAULT NOW() set correct UTC timestamp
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

        // Track iframe interactions
        const iframe = document.getElementById('embedded-content');
        if (iframe) {
            let iframeClicked = false;

            // Detect when user clicks into iframe
            window.addEventListener('blur', () => {
                if (document.activeElement === iframe && !iframeClicked) {
                    iframeClicked = true;
                    this.trackCustomEvent('iframe_interaction', {
                        iframe_src: iframe.src
                        // timestamp removed - trackCustomEvent will let DB set correct UTC timestamp
                    });
                }
            });

            // Reset flag when user leaves iframe
            iframe.addEventListener('blur', () => {
                iframeClicked = false;
            });
        }
    }

    // Public method to track custom events
    async trackCustomEvent(eventName, eventData = {}) {
        const customEventData = {
            session_id: this.sessionId,
            element_type: 'custom_event',
            element_text: eventName,
            element_url: JSON.stringify(eventData)
            // timestamp removed - let database DEFAULT NOW() set correct UTC timestamp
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