// Shared Utility Functions
// Common utilities used across the application

/**
 * Date and Time Utilities
 */
export const DateUtils = {
    // Format date with timezone support
    formatDateWithTimezone: (date, timezone = 'auto') => {
        if (!date) return 'N/A';

        const dateObj = new Date(date);
        const options = {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        };

        if (timezone !== 'auto') {
            options.timeZone = timezone;
        }

        return dateObj.toLocaleString('en-US', options);
    },

    // Get relative time (e.g., "2 hours ago")
    formatTimeAgo: (date) => {
        const seconds = Math.floor((new Date() - new Date(date)) / 1000);

        const intervals = {
            year: 31536000,
            month: 2592000,
            week: 604800,
            day: 86400,
            hour: 3600,
            minute: 60
        };

        for (const [unit, secondsInUnit] of Object.entries(intervals)) {
            const interval = Math.floor(seconds / secondsInUnit);
            if (interval >= 1) {
                return `${interval} ${unit}${interval === 1 ? '' : 's'} ago`;
            }
        }

        return 'Just now';
    },

    // Format duration in seconds to readable string
    formatDuration: (seconds) => {
        if (!seconds || seconds < 60) return `${Math.round(seconds)}s`;
        if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
        return `${Math.round(seconds / 3600)}h ${Math.round((seconds % 3600) / 60)}m`;
    },

    // Get date range for filtering
    getDateRange: (days) => {
        const end = new Date();
        const start = new Date();
        start.setDate(start.getDate() - days);

        return {
            start: start.toISOString(),
            end: end.toISOString()
        };
    }
};

/**
 * DOM Utilities
 */
export const DOMUtils = {
    // Debounce function
    debounce: (func, wait) => {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    },

    // Escape HTML to prevent XSS
    escapeHtml: (text) => {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    },

    // Extract comment ID from URL hash (e.g., #comment-123 or #123)
    extractCommentIdFromUrl: (url) => {
        if (!url) return null;
        const match = url.match(/#comment-(\d+)|#(\d+)$/);
        if (!match) return null;
        return parseInt(match[1] || match[2]);
    }
};

/**
 * Storage Utilities
 */
export const StorageUtils = {
    // Get item from localStorage with fallback
    getItem: (key, fallback = null) => {
        try {
            const item = localStorage.getItem(key);
            return item ? JSON.parse(item) : fallback;
        } catch {
            return fallback;
        }
    },

    // Set item in localStorage
    setItem: (key, value) => {
        try {
            localStorage.setItem(key, JSON.stringify(value));
            return true;
        } catch {
            console.error('Failed to save to localStorage');
            return false;
        }
    },

    // Remove item from localStorage
    removeItem: (key) => {
        try {
            localStorage.removeItem(key);
            return true;
        } catch {
            return false;
        }
    },

    // Clear all localStorage
    clear: () => {
        try {
            localStorage.clear();
            return true;
        } catch {
            return false;
        }
    }
};

/**
 * Device and Browser Detection Utilities
 */
export const DeviceUtils = {
    /**
     * Get comprehensive device and browser info from user agent
     * @returns {Object} Device info object
     */
    getDeviceInfo() {
        const ua = navigator.userAgent;

        // Parse browser
        let browser = 'Unknown';
        if (ua.includes('Firefox/')) browser = 'Firefox ' + ua.split('Firefox/')[1].split(' ')[0];
        else if (ua.includes('Edg/')) browser = 'Edge ' + ua.split('Edg/')[1].split(' ')[0];
        else if (ua.includes('Chrome/')) browser = 'Chrome ' + ua.split('Chrome/')[1].split(' ')[0];
        else if (ua.includes('Safari/') && !ua.includes('Chrome')) browser = 'Safari ' + (ua.split('Version/')[1]?.split(' ')[0] || '');

        // Parse OS
        let os = 'Unknown';
        if (ua.includes('Windows NT 10')) os = 'Windows 10/11';
        else if (ua.includes('Windows')) os = 'Windows';
        else if (ua.includes('Mac OS X')) os = 'macOS ' + ua.split('Mac OS X ')[1]?.split(')')[0]?.replace(/_/g, '.');
        else if (ua.includes('iPhone')) os = 'iOS ' + ua.split('iPhone OS ')[1]?.split(' ')[0]?.replace(/_/g, '.');
        else if (ua.includes('iPad')) os = 'iPadOS ' + ua.split('CPU OS ')[1]?.split(' ')[0]?.replace(/_/g, '.');
        else if (ua.includes('Android')) os = 'Android ' + ua.split('Android ')[1]?.split(';')[0];
        else if (ua.includes('Linux')) os = 'Linux';

        // Device type
        let deviceType = 'desktop';
        if (/iPhone|Android.*Mobile|webOS|BlackBerry/i.test(ua)) deviceType = 'mobile';
        else if (/iPad|Android(?!.*Mobile)|Tablet/i.test(ua)) deviceType = 'tablet';

        return {
            user_agent: ua,
            browser,
            os,
            device_type: deviceType,
            screen_resolution: `${window.screen.width}x${window.screen.height}`,
            language: navigator.language || navigator.userLanguage
        };
    }
};

/**
 * Location and IP Utilities
 */
export const LocationUtils = {
    // Get IPv4 location with robust fallback
    async getIPv4Location() {
        try {
            // Try multiple IPv4-specific services
            let data = null;

            // Method 1: ipv4.ipapi.co (forces IPv4)
            try {
                const ipv4Response = await fetch('https://ipv4.ipapi.co/json/');
                data = await ipv4Response.json();

                // Verify it's actually IPv4
                if (!data.ip || !this.isIPv4(data.ip)) {
                    data = null;
                }
            } catch (ipv4Error) {
                // IPv4 endpoint failed, try alternative
            }

            // Method 2: Fallback to alternative IPv4 service
            if (!data) {
                try {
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
                    }
                } catch (altError) {
                    // Alternative service failed
                }
            }

            // Method 3: Final fallback to general endpoint
            if (!data) {
                const response = await fetch('https://ipapi.co/json/');
                data = await response.json();
            }

            return {
                ip_address: data.ip,
                country: data.country_name,
                region: data.region,
                city: data.city
            };
        } catch (error) {
            return {
                ip_address: null,
                country: null,
                region: null,
                city: null
            };
        }
    },

    // Helper function to check if IP is IPv4
    isIPv4(ip) {
        const ipv4Regex = /^(([0-9]|[1-9][0-9]|1[0-9]{2}|2[0-4][0-9]|25[0-5])\.){3}([0-9]|[1-9][0-9]|1[0-9]{2}|2[0-4][0-9]|25[0-5])$/;
        return ipv4Regex.test(ip);
    }
};

// Export all utilities as default
export default {
    DateUtils,
    DOMUtils,
    StorageUtils,
    DeviceUtils,
    LocationUtils
};