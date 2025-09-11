// Maps Component Module
// Handles geographic map visualization with Leaflet

import { state } from '../js/utils.js';

export async function loadVisitorMap() {
    try {
        const { data } = await state.supabase
            .from('visitor_sessions')
            .select('country, ip_address, city')
            .not('country', 'is', null);

        // Count unique visitors by country
        const countryVisitors = {};
        data?.forEach(session => {
            const country = session.country;
            if (country && session.ip_address) {
                if (!countryVisitors[country]) {
                    countryVisitors[country] = new Set();
                }
                countryVisitors[country].add(session.ip_address);
            }
        });

        const mapContainer = document.getElementById('visitorMap');
        if (!mapContainer) return;

        mapContainer.innerHTML = '<div id="worldMap" style="height: 100%; width: 100%;"></div>';

        if (Object.keys(countryVisitors).length === 0) {
            mapContainer.innerHTML = `
                <div class="flex items-center justify-center h-full text-dark-muted">
                    <div class="text-center">
                        <svg class="w-16 h-16 mx-auto mb-4 text-dark-border" fill="currentColor" viewBox="0 0 20 20">
                            <path fill-rule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z"></path>
                        </svg>
                        <div>No geographic data available</div>
                    </div>
                </div>
            `;
            return;
        }

        // Initialize Leaflet map
        const map = L.map('worldMap', {
            preferCanvas: true,
            zoomControl: true,
            attributionControl: false
        }).setView([20, 0], 2);

        // Add dark tile layer
        L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
            subdomains: 'abcd',
            maxZoom: 19
        }).addTo(map);

        // Country coordinates mapping
        const countryCoords = getCountryCoordinates();

        // Add markers for each country with unique visitors
        Object.entries(countryVisitors).forEach(([country, ips]) => {
            const coords = countryCoords[country];
            if (coords) {
                const uniqueCount = ips.size;
                
                // Create custom marker based on visitor count
                const markerSize = Math.min(Math.max(uniqueCount * 3, 10), 50);
                const markerColor = uniqueCount > 5 ? '#F92672' : uniqueCount > 2 ? '#66D9EF' : '#A6E22E';
                
                const marker = L.circleMarker(coords, {
                    radius: markerSize / 2,
                    fillColor: markerColor,
                    color: '#ffffff',
                    weight: 2,
                    opacity: 0.8,
                    fillOpacity: 0.7
                });

                marker.bindPopup(`
                    <div style="color: #333; font-family: Inter, sans-serif;">
                        <strong style="color: #F92672;">${country}</strong><br>
                        <span style="color: #666;">Unique Visitors: <strong>${uniqueCount}</strong></span>
                    </div>
                `);

                marker.addTo(map);
            }
        });

        // Add legend
        addMapLegend(map);

    } catch (error) {
        console.error('Error loading visitor map:', error);
        const mapContainer = document.getElementById('visitorMap');
        if (mapContainer) {
            mapContainer.innerHTML = `
                <div class="flex items-center justify-center h-full text-error">
                    <div class="text-center">
                        <div>Error loading map visualization</div>
                        <div class="text-sm text-dark-muted mt-2">Check console for details</div>
                    </div>
                </div>
            `;
        }
    }
}

function addMapLegend(map) {
    const legend = L.control({ position: 'bottomright' });
    legend.onAdd = function(map) {
        const div = L.DomUtil.create('div', 'info legend');
        div.style.background = 'rgba(45, 45, 48, 0.9)';
        div.style.color = '#CCCCCC';
        div.style.padding = '10px';
        div.style.borderRadius = '8px';
        div.style.fontSize = '12px';
        div.innerHTML = `
            <div><strong>Unique Visitors</strong></div>
            <div><span style="color: #A6E22E;">●</span> 1-2 visitors</div>
            <div><span style="color: #66D9EF;">●</span> 3-5 visitors</div>
            <div><span style="color: #F92672;">●</span> 5+ visitors</div>
        `;
        return div;
    };
    legend.addTo(map);
}

function getCountryCoordinates() {
    return {
        'United States': [39.8283, -98.5795],
        'Canada': [56.1304, -106.3468],
        'United Kingdom': [55.3781, -3.4360],
        'Germany': [51.1657, 10.4515],
        'France': [46.6034, 1.8883],
        'Japan': [36.2048, 138.2529],
        'Australia': [-25.2744, 133.7751],
        'Brazil': [-14.2350, -51.9253],
        'India': [20.5937, 78.9629],
        'China': [35.8617, 104.1954],
        'Spain': [40.4637, -3.7492],
        'Italy': [41.8719, 12.5674],
        'Netherlands': [52.1326, 5.2913],
        'Sweden': [60.1282, 18.6435],
        'Norway': [60.4720, 8.4689],
        'Denmark': [56.2639, 9.5018],
        'Finland': [61.9241, 25.7482],
        'Mexico': [23.6345, -102.5528],
        'Argentina': [-38.4161, -63.6167],
        'South Africa': [-30.5595, 22.9375],
        'Russia': [61.5240, 105.3188],
        'South Korea': [35.9078, 127.7669],
        'Poland': [51.9194, 19.1451],
        'Belgium': [50.5039, 4.4699],
        'Portugal': [39.3999, -8.2245],
        'Switzerland': [46.8182, 8.2275],
        'Austria': [47.5162, 14.5501],
        'Ireland': [53.1424, -7.6921],
        'Czech Republic': [49.8175, 15.4730],
        'Greece': [39.0742, 21.8243],
        'Turkey': [38.9637, 35.2433],
        'Egypt': [26.0975, 30.0444],
        'Israel': [31.0461, 34.8516],
        'Saudi Arabia': [23.8859, 45.0792],
        'United Arab Emirates': [23.4241, 53.8478],
        'Singapore': [1.3521, 103.8198],
        'Malaysia': [4.2105, 101.9758],
        'Thailand': [15.8700, 100.9925],
        'Indonesia': [-0.7893, 113.9213],
        'Philippines': [12.8797, 121.7740],
        'Vietnam': [14.0583, 108.2772],
        'New Zealand': [-40.9006, 174.8860],
        'Chile': [-35.6751, -71.5430],
        'Colombia': [4.5709, -74.2973],
        'Peru': [-9.1900, -75.0152],
        'Ukraine': [48.3794, 31.1656],
        'Romania': [45.9432, 24.9668],
        'Hungary': [47.1625, 19.5033],
        'Croatia': [45.1000, 15.2000],
        'Slovenia': [46.1512, 14.9955],
        'Estonia': [58.5953, 25.0136],
        'Latvia': [56.8796, 24.6032],
        'Lithuania': [55.1694, 23.8813]
    };
}