// Unified Color Definitions
// Single source of truth for all color values used across the application

export const Colors = {
    // Brand Colors
    primary: '#FF4E8A',
    primaryDark: '#E91E63',
    secondary: '#516CF1',
    secondaryDark: '#8D4FF1',

    // Status Colors
    success: '#43e97b',
    warning: '#f5576c',
    info: '#4facfe',
    error: '#FF4444',

    // UI Colors
    dark: '#1a1a2e',
    darkSurface: '#0f0f23',
    darkElevated: '#16213e',
    darkBorder: '#2a2a4a',
    darkText: '#e0e0e0',
    darkMuted: '#858585',

    // Analytics Colors (for charts)
    analytics: {
        pink: '#FF4E8A',
        blue: '#516CF1',
        green: '#43e97b',
        orange: '#FD971F',
        purple: '#AE81FF',
        cyan: '#66D9EF',
        yellow: '#E6DB74'
    },

    // Gradient definitions
    gradients: {
        primary: 'linear-gradient(135deg, #FF4E8A, #E91E63)',
        blue: 'linear-gradient(135deg, #516CF1, #8D4FF1)',
        success: 'linear-gradient(135deg, #43e97b, #38f9d7)',
        dark: 'linear-gradient(135deg, #1a1a2e, #0f0f23)'
    }
};

// Brand color aliases for backward compatibility
export const BrandColors = {
    pink: Colors.primary,
    blue: Colors.secondary,
    green: Colors.success,
    purple: Colors.analytics.purple,
    orange: Colors.analytics.orange
};

// Chart.js color configurations
export const ChartColors = {
    datasets: [
        Colors.analytics.pink,
        Colors.analytics.blue,
        Colors.analytics.green,
        Colors.analytics.orange,
        Colors.analytics.purple,
        Colors.analytics.cyan,
        Colors.analytics.yellow
    ],

    gridColor: 'rgba(255, 255, 255, 0.1)',
    textColor: Colors.darkMuted,
    backgroundColor: 'rgba(255, 78, 138, 0.1)'
};

// Map marker colors
export const MapColors = {
    markerDefault: Colors.analytics.pink,
    markerActive: Colors.analytics.blue,
    markerCluster: Colors.analytics.purple,
    heatmapGradient: [
        'rgba(255, 78, 138, 0)',
        'rgba(255, 78, 138, 0.4)',
        'rgba(255, 78, 138, 0.7)',
        'rgba(255, 78, 138, 1)'
    ]
};

// Tailwind-compatible class strings
export const TailwindColors = {
    primary: 'text-brand-pink',
    secondary: 'text-brand-blue',
    success: 'text-brand-green',
    muted: 'text-dark-muted',
    surface: 'bg-dark-surface',
    elevated: 'bg-dark-elevated',
    border: 'border-dark-border'
};

export default Colors;