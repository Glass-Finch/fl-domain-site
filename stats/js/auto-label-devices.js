/**
 * Auto-Label Devices Module
 * Automatically applies device labels based on known device characteristics
 */

import { state } from './utils.js';
import { getDeviceFingerprint } from './device-utils.js';

// Known device configurations for auto-labeling
const KNOWN_DEVICES = {
    frank: {
        iosVersion: '18_3_2',
        screen: '375x667',
        label: 'Frank'
    },
    cat: {
        iosVersion: '18_7_1',
        screen: '414x896',
        label: 'Cat'
    }
};

/**
 * Auto-label all visitor sessions based on known device characteristics
 * @param {boolean} forceUpdate - If true, updates even already labeled sessions
 * @returns {Promise<Object>} Summary of labeling results
 */
export async function autoLabelAllSessions(forceUpdate = false) {
    console.log('🏷️ Starting auto-labeling of all visitor sessions...');

    try {
        // Fetch ALL visitor sessions (not just recent)
        const { data: allSessions, error } = await state.supabase
            .from('visitor_sessions')
            .select('*');

        if (error) {
            console.error('Error fetching sessions for auto-labeling:', error);
            return { error: error.message };
        }

        const results = {
            total: allSessions.length,
            labeled: 0,
            frank: 0,
            cat: 0,
            skipped: 0,
            updated: 0
        };

        // Group sessions by fingerprint for batch updates
        const labelUpdates = {
            frank: [],
            cat: []
        };

        allSessions.forEach(session => {
            const fingerprint = getDeviceFingerprint(session);

            // Skip if already labeled and not forcing update
            if (session.device_label && !forceUpdate) {
                results.skipped++;
                return;
            }

            // Check if matches Frank's device
            if (fingerprint.ios_version === KNOWN_DEVICES.frank.iosVersion &&
                fingerprint.screen === KNOWN_DEVICES.frank.screen) {
                labelUpdates.frank.push(session.id);
                results.frank++;
                return;
            }

            // Check if matches Cat's device
            if (fingerprint.ios_version === KNOWN_DEVICES.cat.iosVersion &&
                fingerprint.screen === KNOWN_DEVICES.cat.screen) {
                labelUpdates.cat.push(session.id);
                results.cat++;
                return;
            }
        });

        // Apply labels in batch
        if (labelUpdates.frank.length > 0) {
            const { error: frankError } = await state.supabase
                .from('visitor_sessions')
                .update({ device_label: KNOWN_DEVICES.frank.label })
                .in('id', labelUpdates.frank);

            if (frankError) {
                console.error('Error labeling Frank sessions:', frankError);
            } else {
                results.updated += labelUpdates.frank.length;
            }
        }

        if (labelUpdates.cat.length > 0) {
            const { error: catError } = await state.supabase
                .from('visitor_sessions')
                .update({ device_label: KNOWN_DEVICES.cat.label })
                .in('id', labelUpdates.cat);

            if (catError) {
                console.error('Error labeling Cat sessions:', catError);
            } else {
                results.updated += labelUpdates.cat.length;
            }
        }

        results.labeled = results.frank + results.cat;
        return results;

    } catch (error) {
        console.error('Error in auto-labeling:', error);
        return { error: error.message };
    }
}

/**
 * Auto-label only new unlabeled sessions (for periodic updates)
 * @returns {Promise<Object>} Summary of labeling results
 */
export async function autoLabelNewSessions() {

    try {
        // Fetch only unlabeled sessions
        const { data: unlabeledSessions, error } = await state.supabase
            .from('visitor_sessions')
            .select('*')
            .is('device_label', null);

        if (error) {
            console.error('Error fetching unlabeled sessions:', error);
            return { error: error.message };
        }

        if (unlabeledSessions.length === 0) {
            return { total: 0, labeled: 0, frank: 0, cat: 0 };
        }

        const results = {
            total: unlabeledSessions.length,
            labeled: 0,
            frank: 0,
            cat: 0,
            updated: 0
        };

        const labelUpdates = {
            frank: [],
            cat: []
        };

        unlabeledSessions.forEach(session => {
            const fingerprint = getDeviceFingerprint(session);

            // Check if matches Frank's device
            if (fingerprint.ios_version === KNOWN_DEVICES.frank.iosVersion &&
                fingerprint.screen === KNOWN_DEVICES.frank.screen) {
                labelUpdates.frank.push(session.id);
                results.frank++;
                return;
            }

            // Check if matches Cat's device
            if (fingerprint.ios_version === KNOWN_DEVICES.cat.iosVersion &&
                fingerprint.screen === KNOWN_DEVICES.cat.screen) {
                labelUpdates.cat.push(session.id);
                results.cat++;
                return;
            }
        });

        // Apply labels in batch
        if (labelUpdates.frank.length > 0) {
            const { error: frankError } = await state.supabase
                .from('visitor_sessions')
                .update({ device_label: KNOWN_DEVICES.frank.label })
                .in('id', labelUpdates.frank);

            if (!frankError) {
                results.updated += labelUpdates.frank.length;
            }
        }

        if (labelUpdates.cat.length > 0) {
            const { error: catError } = await state.supabase
                .from('visitor_sessions')
                .update({ device_label: KNOWN_DEVICES.cat.label })
                .in('id', labelUpdates.cat);

            if (!catError) {
                results.updated += labelUpdates.cat.length;
            }
        }

        results.labeled = results.frank + results.cat;
        return results;

    } catch (error) {
        console.error('Error in auto-labeling new sessions:', error);
        return { error: error.message };
    }
}

/**
 * Update known device characteristics
 * @param {string} device - Device name ('frank' or 'cat')
 * @param {Object} characteristics - New device characteristics
 */
export function updateKnownDevice(device, characteristics) {
    if (KNOWN_DEVICES[device]) {
        KNOWN_DEVICES[device].iosVersion = characteristics.iosVersion;
        KNOWN_DEVICES[device].screen = characteristics.screen;
    }
}

/**
 * Get current known device configurations
 */
export function getKnownDevices() {
    return { ...KNOWN_DEVICES };
}
