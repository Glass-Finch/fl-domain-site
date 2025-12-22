/**
 * Portfolio JavaScript - Frank Lisk Portfolio Homepage
 *
 * Features:
 * - Device detection for Frank-only blog link
 * - Hamburger menu toggle with overlay
 * - Smooth scrolling for anchor links and CTA button
 */

import { PORTFOLIO_CONFIG } from './portfolio-config.js';
import { isFrank, loadDeviceConfigs } from '/js/conditional-iframe.js';

/**
 * Initialize portfolio functionality
 */
async function init() {
    // Setup menu interactions first (don't wait for device config)
    setupMenu();

    // Setup smooth scrolling
    setupSmoothScroll();

    // Setup scroll-based effects
    setupScrollEffects();

    // Load device configurations (non-blocking)
    try {
        await loadDeviceConfigs();
        setupBlogLink();
    } catch (e) {
        console.warn('Device config not loaded:', e);
    }
}

/**
 * Show blog link in menu only when Frank's device is detected
 */
function setupBlogLink() {
    const blogLink = document.getElementById('blog-link');
    if (blogLink && isFrank()) {
        blogLink.classList.add('visible');
    }
}

/**
 * Setup hamburger menu toggle and overlay
 */
function setupMenu() {
    const toggle = document.getElementById('menu-toggle');
    const drawer = document.getElementById('menu-drawer');
    const overlay = document.getElementById('menu-overlay');
    const navLinks = document.querySelectorAll('.nav-link');

    if (!toggle || !drawer) return;

    // Toggle menu on button click
    toggle.addEventListener('click', () => {
        const isOpen = drawer.classList.contains('open');

        if (isOpen) {
            closeMenu(toggle, drawer, overlay);
        } else {
            openMenu(toggle, drawer, overlay);
        }
    });

    // Close menu on overlay click
    if (overlay) {
        overlay.addEventListener('click', () => {
            closeMenu(toggle, drawer, overlay);
        });
    }

    // Close menu when nav link is clicked
    navLinks.forEach(link => {
        link.addEventListener('click', () => {
            closeMenu(toggle, drawer, overlay);
        });
    });

    // Close menu on escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && drawer.classList.contains('open')) {
            closeMenu(toggle, drawer, overlay);
        }
    });
}

/**
 * Open the menu drawer
 */
function openMenu(toggle, drawer, overlay) {
    toggle.classList.add('active');
    drawer.classList.add('open');
    if (overlay) {
        overlay.classList.add('active');
    }
    // Prevent body scroll when menu is open
    document.body.style.overflow = 'hidden';
}

/**
 * Close the menu drawer
 */
function closeMenu(toggle, drawer, overlay) {
    toggle.classList.remove('active');
    drawer.classList.remove('open');
    if (overlay) {
        overlay.classList.remove('active');
    }
    // Restore body scroll
    document.body.style.overflow = '';
}

/**
 * Setup smooth scrolling for anchor links and CTA button
 */
function setupSmoothScroll() {
    const scrollOffset = 20; // Pixels from top

    // Handle all anchor links
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', (e) => {
            e.preventDefault();
            const targetId = anchor.getAttribute('href');
            const target = document.querySelector(targetId);

            if (target) {
                const targetPosition = target.getBoundingClientRect().top + window.scrollY - scrollOffset;
                window.scrollTo({
                    top: targetPosition,
                    behavior: 'smooth'
                });
            }
        });
    });

    // CTA button scrolls to #about section
    const ctaBtn = document.querySelector('.cta-btn');
    if (ctaBtn) {
        ctaBtn.addEventListener('click', () => {
            const aboutSection = document.getElementById('about');
            if (aboutSection) {
                const targetPosition = aboutSection.getBoundingClientRect().top + window.scrollY - scrollOffset;
                window.scrollTo({
                    top: targetPosition,
                    behavior: 'smooth'
                });
            }
        });
    }
}

/**
 * Setup scroll-based effects (e.g., hiding scroll indicator)
 */
function setupScrollEffects() {
    const scrollIndicator = document.querySelector('[class*="animate-bounce"]');

    if (scrollIndicator) {
        // Hide scroll indicator after user scrolls
        let hasScrolled = false;

        const handleScroll = () => {
            if (!hasScrolled && window.scrollY > 100) {
                hasScrolled = true;
                scrollIndicator.style.opacity = '0';
                scrollIndicator.style.transition = 'opacity 0.5s ease';

                // Remove listener after first scroll
                window.removeEventListener('scroll', handleScroll);
            }
        };

        window.addEventListener('scroll', handleScroll, { passive: true });
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', init);
