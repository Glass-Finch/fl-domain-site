/**
 * Portfolio JavaScript - Frank Lisk Portfolio Homepage
 *
 * Features:
 * - Dynamic content rendering from config
 * - Device detection for Frank-only blog link
 * - Hamburger menu toggle with overlay
 * - Smooth scrolling for anchor links and CTA button
 */

import { PORTFOLIO_CONFIG } from './portfolio-config.js';
import { DOMAIN_ROUTING_CONFIG } from './domain-routing-config.js';
import { isFrank, loadDeviceConfigs } from '/js/conditional-iframe.js';

// Centralized domain config for PostMessage security
const FRANK_PRIMARY = DOMAIN_ROUTING_CONFIG.domains.frank_primary;
const ADMIN_SUBDOMAIN = DOMAIN_ROUTING_CONFIG.subdomains.admin;

// SVG Icons for social links
const SOCIAL_ICONS = {
    instagram: `<path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>`,
    palette: `<path d="M12 2C6.49 2 2 6.49 2 12s4.49 10 10 10a2.5 2.5 0 0 0 2.5-2.5c0-.61-.23-1.21-.64-1.67a.528.528 0 0 1-.13-.33c0-.28.22-.5.5-.5H16c3.31 0 6-2.69 6-6 0-4.96-4.49-9-10-9zm-5.5 9c-.83 0-1.5-.67-1.5-1.5S5.67 8 6.5 8 8 8.67 8 9.5 7.33 11 6.5 11zm3-4C8.67 7 8 6.33 8 5.5S8.67 4 9.5 4s1.5.67 1.5 1.5S10.33 7 9.5 7zm5 0c-.83 0-1.5-.67-1.5-1.5S13.67 4 14.5 4s1.5.67 1.5 1.5S15.33 7 14.5 7zm3 4c-.83 0-1.5-.67-1.5-1.5S16.67 8 17.5 8s1.5.67 1.5 1.5-.67 1.5-1.5 1.5z"/>`,
    facebook: `<path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>`,
    threads: `<path d="M12.186 24h-.007c-3.581-.024-6.334-1.205-8.184-3.509C2.35 18.44 1.5 15.586 1.472 12.01v-.017c.03-3.579.879-6.43 2.525-8.482C5.845 1.205 8.6.024 12.18 0h.014c2.746.02 5.043.725 6.826 2.098 1.677 1.29 2.858 3.13 3.509 5.467l-2.04.569c-1.104-3.96-3.898-5.984-8.304-6.015-2.91.022-5.11.936-6.54 2.717C4.307 6.504 3.616 8.914 3.59 12c.025 3.086.718 5.496 2.057 7.164 1.43 1.783 3.631 2.698 6.54 2.717 2.623-.02 4.358-.631 5.8-2.045 1.647-1.613 1.618-3.593 1.09-4.798-.31-.71-.873-1.3-1.634-1.75-.192 1.352-.622 2.446-1.284 3.272-.886 1.102-2.14 1.704-3.73 1.79-1.202.065-2.361-.218-3.259-.801-1.063-.689-1.685-1.74-1.752-2.96-.065-1.17.408-2.243 1.33-3.023.88-.744 2.121-1.158 3.476-1.155l.018.006c.947.003 1.85.196 2.625.554-.025-.926-.194-1.793-.564-2.478-.53-.98-1.42-1.472-2.648-1.472h-.063c-.957.016-1.79.318-2.476.899l-1.37-1.625c1.043-.88 2.36-1.347 3.81-1.383h.09c1.935 0 3.467.672 4.436 1.943.795 1.043 1.224 2.476 1.305 4.361.646.386 1.21.845 1.678 1.37.94 1.053 1.483 2.404 1.567 3.898.094 1.68-.36 3.295-1.313 4.67-1.102 1.591-2.758 2.674-4.91 3.216-1.106.278-2.275.415-3.476.415zm-1.064-9.867c-.89.007-1.615.238-2.1.668-.463.41-.674.911-.647 1.535.029.593.282 1.09.756 1.477.503.412 1.18.614 1.965.586 1.087-.052 1.9-.456 2.487-1.236.477-.635.773-1.49.89-2.574-.622-.25-1.355-.448-2.143-.455h-.033l-.072-.001z"/>`,
    x: `<path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>`,
    spotify: `<path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/>`,
};

// Supabase client instance
let supabaseClient = null;

/**
 * Load Supabase library dynamically
 */
async function ensureSupabaseLoaded() {
    if (window.supabase) return;

    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
        script.onload = resolve;
        script.onerror = reject;
        document.head.appendChild(script);
    });
}

/**
 * Get Supabase client instance
 */
async function getSupabase() {
    if (supabaseClient) return supabaseClient;

    try {
        await ensureSupabaseLoaded();
    } catch (e) {
        console.error('Supabase load failed:', e);
        return null;
    }

    if (!window.supabase) {
        console.error('Supabase library not available');
        return null;
    }

    try {
        supabaseClient = window.supabase.createClient(
            PORTFOLIO_CONFIG.supabase.url,
            PORTFOLIO_CONFIG.supabase.anonKey
        );
        return supabaseClient;
    } catch (e) {
        console.error('Supabase client creation failed:', e);
        return null;
    }
}

/**
 * Initialize portfolio functionality
 */
async function init() {
    // Get visibility settings (default all to true)
    const visibility = PORTFOLIO_CONFIG.visibility || {};
    const showAbout = visibility.about !== false;
    const showContact = visibility.contact !== false;
    const showSocial = visibility.social !== false;

    // Render content from config (conditionally)
    renderHeroContent();
    renderNavLinks(showAbout, showContact, showSocial);

    if (showAbout) {
        renderAboutSection();
    } else {
        hideSection('about');
    }

    if (showContact) {
        renderContactSection();
    } else {
        hideSection('contact');
    }

    if (showSocial) {
        renderSocialSection();
    } else {
        hideSection('social');
    }

    renderFooter();

    // Setup interactions
    setupMenu();
    setupSmoothScroll();
    setupScrollEffects();

    // Load device configurations (non-blocking, fail-safe)
    try {
        await loadDeviceConfigs();
    } catch (e) {
        console.warn('Device config not loaded, using defaults:', e);
    }
    // ALWAYS run setupBlogLink - device detection works with hardcoded defaults
    setupBlogLink();
}

/**
 * Hide a section and remove from DOM
 */
function hideSection(sectionId) {
    const section = document.getElementById(sectionId);
    if (section) {
        section.style.display = 'none';
    }
}

/**
 * Render hero section content
 */
function renderHeroContent() {
    const { hero } = PORTFOLIO_CONFIG;

    const heroContent = document.getElementById('hero-content');
    if (!heroContent) return;

    heroContent.innerHTML = `
        <div class="max-w-4xl mx-auto text-center">
            <h1 class="hero-title font-medium leading-[1.15] tracking-tight text-white mb-0">
                <span data-preview="hero.headline">${hero.headline}</span><br>
                <span class="text-sand-light" data-preview="hero.subtitle">${hero.subtitle}</span>
            </h1>
            <p class="mt-1 sm:mt-1.5 text-base sm:text-lg md:text-xl font-light text-white" data-preview="hero.tagline">
                ${hero.tagline}
            </p>
            <button class="cta-btn mt-4 px-5 py-2
                           bg-sand hover:bg-sand-light
                           text-forest-900 text-sm sm:text-base font-medium tracking-wide
                           rounded-full
                           transition-all duration-300 hover:shadow-lg hover:shadow-black/20
                           transform hover:-translate-y-0.5"
                    data-preview="hero.ctaButton">
                ${hero.ctaButton}
            </button>
        </div>
    `;
}

/**
 * Render navigation links
 * @param {boolean} showAbout - Whether About section is visible
 * @param {boolean} showContact - Whether Contact section is visible
 * @param {boolean} showSocial - Whether Social section is visible
 */
function renderNavLinks(showAbout = true, showContact = true, showSocial = true) {
    const { nav, privateLinks } = PORTFOLIO_CONFIG;

    const navContainer = document.getElementById('nav-links');
    if (!navContainer) return;

    // Filter out nav links for hidden sections
    const visibleLinks = nav.links.filter(link => {
        if (link.href === '#about' && !showAbout) return false;
        if (link.href === '#contact' && !showContact) return false;
        if (link.href === '#social' && !showSocial) return false;
        return true;
    });

    const linksHtml = visibleLinks.map(link => `
        <a href="${link.href}" class="nav-link main-link">
            ${link.label}
        </a>
    `).join('');

    // Private links section (hidden by default, shown for Frank)
    const privateLinksHtml = `
        <div id="private-links-section" class="hidden mt-8 pt-6">
            <div class="flex items-center gap-2 mb-3">
                <svg class="w-4 h-4 text-terracotta-light" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/>
                </svg>
                <span class="text-xs font-medium tracking-wider uppercase text-white/60">${privateLinks.heading}</span>
            </div>
            ${privateLinks.links.map(link => `
                <a href="${link.url}" target="_blank" rel="noopener noreferrer"
                   class="nav-link private-link">
                    ${link.label}
                </a>
            `).join('')}
        </div>
    `;

    navContainer.innerHTML = linksHtml + privateLinksHtml;
}

/**
 * Render about/resume section
 */
function renderAboutSection() {
    const { about } = PORTFOLIO_CONFIG;

    const aboutContent = document.getElementById('about-content');
    if (!aboutContent) return;

    // Work Experience HTML
    const workHtml = about.workExperience.jobs.map(job => `
        <div>
            <h4 class="text-lg font-medium text-sand-light">${job.title}</h4>
            <p class="text-white">${job.company}</p>
            ${job.location ? `<p class="text-white/80">${job.location}</p>` : ''}
            <p class="text-sm text-white/70 italic">${job.dates}</p>
        </div>
    `).join('');

    // Education HTML
    const educationHtml = about.education.items.map(item => `
        <div>
            <h4 class="text-lg font-medium text-sand-light">${item.title}</h4>
            <p class="text-white">${item.institution}</p>
            ${item.location ? `<p class="text-white/80">${item.location}</p>` : ''}
            <p class="text-sm text-white/70 italic">${item.dates}</p>
            ${item.honors ? `<p class="text-sm text-sand/80">${item.honors}</p>` : ''}
        </div>
    `).join('');

    // Skills HTML
    const skillsHtml = about.skills.items.map(skill => `<li>${skill}</li>`).join('');

    // Languages HTML
    const languagesHtml = about.languages.items.map(lang => `<li>${lang}</li>`).join('');

    // Projects HTML
    const projectsHtml = about.projects.items.map(project => {
        let detailsHtml = '';
        if (project.details) {
            detailsHtml = `
                <ul class="styled-list subtle mt-2 text-white/80 text-sm space-y-1">
                    ${project.details.map(d => `<li>${d}</li>`).join('')}
                </ul>
            `;
        }
        return `
            <div>
                <h4 class="text-lg font-medium text-sand-light">${project.title}</h4>
                <p class="text-white">${project.description}</p>
                ${project.subtext ? `<p class="text-white/80 text-sm">${project.subtext}</p>` : ''}
                ${detailsHtml}
            </div>
        `;
    }).join('');

    aboutContent.innerHTML = `
        <div class="text-center mb-16">
            <span class="inline-block mb-4 text-xs font-medium tracking-[0.2em] uppercase text-white/70">
                ${about.sectionLabel}
            </span>
            <h2 class="text-3xl sm:text-4xl md:text-5xl font-light text-white" data-preview="about.fullName">
                ${about.fullName}
            </h2>
            <p class="mt-2 text-lg sm:text-xl text-sand-light" data-preview="about.title">
                ${about.title}
            </p>
            <p class="text-white/80" data-preview="about.location">${about.location}</p>
        </div>

        <!-- Work Experience -->
        <div class="mb-12">
            <h3 class="text-xl sm:text-2xl font-medium text-white mb-6 border-b border-white/20 pb-2" data-preview="about.workExperience.heading">
                ${about.workExperience.heading}
            </h3>
            <div class="space-y-6">
                ${workHtml}
            </div>
        </div>

        <!-- Education -->
        <div class="mb-12">
            <h3 class="text-xl sm:text-2xl font-medium text-white mb-6 border-b border-white/20 pb-2" data-preview="about.education.heading">
                ${about.education.heading}
            </h3>
            <div class="space-y-6">
                ${educationHtml}
            </div>
        </div>

        <!-- Skills & Languages -->
        <div class="grid sm:grid-cols-2 gap-8 mb-12">
            <div>
                <h3 class="text-xl sm:text-2xl font-medium text-white mb-6 border-b border-white/20 pb-2" data-preview="about.skills.heading">
                    ${about.skills.heading}
                </h3>
                <ul class="styled-list space-y-2 text-white">
                    ${skillsHtml}
                </ul>
            </div>
            <div>
                <h3 class="text-xl sm:text-2xl font-medium text-white mb-6 border-b border-white/20 pb-2" data-preview="about.languages.heading">
                    ${about.languages.heading}
                </h3>
                <ul class="styled-list space-y-2 text-white">
                    ${languagesHtml}
                </ul>
            </div>
        </div>

        <!-- Notable Projects -->
        <div>
            <h3 class="text-xl sm:text-2xl font-medium text-white mb-6 border-b border-white/20 pb-2" data-preview="about.projects.heading">
                ${about.projects.heading}
            </h3>
            <div class="space-y-6">
                ${projectsHtml}
            </div>
        </div>
    `;
}

/**
 * Render contact section with form
 */
function renderContactSection() {
    const { contact } = PORTFOLIO_CONFIG;
    const { form } = contact;

    const contactContent = document.getElementById('contact-content');
    if (!contactContent) return;

    contactContent.innerHTML = `
        <span class="inline-block mb-4 text-xs font-medium tracking-[0.2em] uppercase text-white/80" data-preview="contact.sectionLabel">
            ${contact.sectionLabel}
        </span>
        <h2 class="text-3xl sm:text-4xl md:text-5xl font-light text-white mb-4" data-preview="contact.heading">
            ${contact.heading}
        </h2>
        <p class="text-lg text-white/90 mb-8" data-preview="contact.description">
            ${contact.description}
        </p>

        <form id="contact-form" class="max-w-lg mx-auto text-left space-y-6">
            <div>
                <label for="contact-name" class="block text-sm font-medium text-white mb-2">
                    ${form.nameLabel} <span class="text-terracotta-light">*</span>
                </label>
                <input type="text" id="contact-name" name="name" required
                       placeholder="${form.namePlaceholder}"
                       class="w-full px-4 py-3 rounded-lg bg-white/10 border border-white/20
                              text-white placeholder-white/60
                              focus:outline-none focus:border-sand focus:ring-1 focus:ring-sand
                              transition-colors">
            </div>

            <div>
                <label for="contact-email" class="block text-sm font-medium text-white mb-2">
                    ${form.emailLabel}
                </label>
                <input type="email" id="contact-email" name="email"
                       placeholder="${form.emailPlaceholder}"
                       class="w-full px-4 py-3 rounded-lg bg-white/10 border border-white/20
                              text-white placeholder-white/60
                              focus:outline-none focus:border-sand focus:ring-1 focus:ring-sand
                              transition-colors">
            </div>

            <div>
                <label for="contact-message" class="block text-sm font-medium text-white mb-2">
                    ${form.messageLabel} <span class="text-terracotta-light">*</span>
                </label>
                <textarea id="contact-message" name="message" required rows="5"
                          placeholder="${form.messagePlaceholder}"
                          class="w-full px-4 py-3 rounded-lg bg-white/10 border border-white/20
                                 text-white placeholder-white/60 resize-none
                                 focus:outline-none focus:border-sand focus:ring-1 focus:ring-sand
                                 transition-colors"></textarea>
            </div>

            <div class="text-center">
                <button type="submit" id="contact-submit"
                        class="px-8 py-2.5 bg-sand hover:bg-sand-light
                               text-forest-900 text-sm sm:text-base font-medium tracking-wide
                               rounded-full
                               transition-all duration-300 hover:shadow-lg hover:shadow-black/20
                               transform hover:-translate-y-0.5
                               disabled:opacity-50 disabled:cursor-not-allowed">
                    ${form.submitButton}
                </button>
            </div>

            <div id="contact-feedback" class="hidden text-center py-3 px-4 rounded-lg"></div>
        </form>
    `;

    // Setup form submission handler
    setupContactForm();
}

/**
 * Render social section
 */
function renderSocialSection() {
    const { social } = PORTFOLIO_CONFIG;

    const socialContent = document.getElementById('social-content');
    if (!socialContent) return;

    const linksHtml = social.links.map(link => `
        <a href="${link.url}" target="_blank" rel="noopener noreferrer"
           class="group flex flex-col items-center gap-2 p-4 rounded-lg hover:bg-white/10 transition-all duration-300">
            <svg class="w-8 h-8 text-sand-light group-hover:scale-110 transition-transform social-icon" fill="currentColor" viewBox="0 0 24 24">
                ${SOCIAL_ICONS[link.icon]}
            </svg>
            <span class="text-sm text-white/90 group-hover:text-white">${link.name}</span>
        </a>
    `).join('');

    socialContent.innerHTML = `
        <span class="inline-block mb-4 text-xs font-medium tracking-[0.2em] uppercase text-white/80" data-preview="social.sectionLabel">
            ${social.sectionLabel}
        </span>
        <h2 class="text-3xl sm:text-4xl md:text-5xl font-light text-white mb-12" data-preview="social.heading">
            ${social.heading}
        </h2>
        <div class="grid grid-cols-3 md:grid-cols-6 gap-6 sm:gap-8 justify-items-center max-w-md md:max-w-none mx-auto">
            ${linksHtml}
        </div>
    `;

    // Setup social link click tracking
    setupSocialTracking(socialContent);
}

/**
 * Setup click tracking for social links
 */
function setupSocialTracking(container) {
    container.addEventListener('click', (e) => {
        const link = e.target.closest('a[href]');
        if (!link) return;

        const url = link.getAttribute('href');
        const name = link.querySelector('span')?.textContent?.trim() || 'unknown';

        window.trackCustomEvent?.('portfolio_social_click', {
            social_name: name,
            social_url: url
        });
    });
}

/**
 * Render footer
 */
function renderFooter() {
    const { footer } = PORTFOLIO_CONFIG;

    const footerContent = document.getElementById('footer-content');
    if (!footerContent) return;

    footerContent.innerHTML = `
        <p class="text-sm text-white" data-preview="footer.location">
            ${footer.location}
        </p>
        <p class="text-xs text-white/80 mt-2">
            &copy; <a href="${footer.copyrightUrl}" target="_blank" rel="noopener noreferrer" class="hover:text-white transition-colors" data-preview="footer.copyright">${footer.copyright}</a>
        </p>
    `;
}

/**
 * Setup contact form submission handler
 */
function setupContactForm() {
    const form = document.getElementById('contact-form');
    if (!form) return;

    form.addEventListener('submit', handleContactSubmit);
}

/**
 * Handle contact form submission
 */
async function handleContactSubmit(event) {
    event.preventDefault();

    const { form } = PORTFOLIO_CONFIG.contact;
    const formEl = document.getElementById('contact-form');
    const submitBtn = document.getElementById('contact-submit');
    const feedback = document.getElementById('contact-feedback');
    const nameInput = document.getElementById('contact-name');
    const emailInput = document.getElementById('contact-email');
    const messageInput = document.getElementById('contact-message');

    if (!formEl || !submitBtn || !feedback) return;

    // Disable form during submission
    submitBtn.disabled = true;
    submitBtn.textContent = form.submittingButton;
    feedback.className = 'hidden';

    try {
        const client = await getSupabase();
        if (!client) {
            throw new Error('Database unavailable');
        }

        const { error } = await client
            .from('portfolio_contacts')
            .insert({
                name: nameInput.value.trim(),
                email: emailInput.value.trim() || null,
                message: messageInput.value.trim(),
                user_agent: navigator.userAgent,
                referrer: document.referrer || null
            });

        if (error) throw error;

        // Success - show message and reset form
        feedback.textContent = form.successMessage;
        feedback.className = 'text-center py-3 px-4 rounded-lg bg-green-600/20 text-green-300';
        formEl.reset();

        // Hide success message after 5 seconds
        setTimeout(() => {
            feedback.className = 'hidden';
        }, 5000);

    } catch (error) {
        console.error('Contact form error:', error);
        feedback.textContent = form.errorMessage;
        feedback.className = 'text-center py-3 px-4 rounded-lg bg-red-600/20 text-red-300';
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = form.submitButton;
    }
}

/**
 * Show Frank-only elements when Frank's device is detected
 */
function setupBlogLink() {
    if (!isFrank()) return;

    // Show private links section
    const privateLinksSection = document.getElementById('private-links-section');
    if (privateLinksSection) {
        privateLinksSection.classList.remove('hidden');
    }
}

/**
 * Setup hamburger menu toggle and overlay
 */
function setupMenu() {
    const toggle = document.getElementById('menu-toggle');
    const drawer = document.getElementById('menu-drawer');
    const overlay = document.getElementById('menu-overlay');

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

    // Close menu when nav link is clicked (use event delegation since links are dynamic)
    drawer.addEventListener('click', (e) => {
        if (e.target.classList.contains('nav-link')) {
            closeMenu(toggle, drawer, overlay);
        }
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
    document.body.style.overflow = 'hidden';

    // Track menu open
    window.trackCustomEvent?.('portfolio_menu_open', {});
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
    document.body.style.overflow = '';

    // Track menu close
    window.trackCustomEvent?.('portfolio_menu_close', {});
}

/**
 * Setup smooth scrolling for anchor links and CTA button
 */
function setupSmoothScroll() {
    const scrollOffset = 0;

    // Use event delegation for dynamically rendered links
    document.addEventListener('click', (e) => {
        const anchor = e.target.closest('a[href^="#"]');
        if (anchor) {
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
        }
    });

    // CTA button scrolls to #about section (use event delegation)
    document.addEventListener('click', (e) => {
        if (e.target.classList.contains('cta-btn')) {
            const aboutSection = document.getElementById('about');
            if (aboutSection) {
                const targetPosition = aboutSection.getBoundingClientRect().top + window.scrollY - scrollOffset;
                window.scrollTo({
                    top: targetPosition,
                    behavior: 'smooth'
                });
            }
        }
    });
}

/**
 * Setup scroll-based effects
 */
function setupScrollEffects() {
    const scrollIndicator = document.querySelector('[class*="animate-bounce"]');

    if (scrollIndicator) {
        let hasScrolled = false;

        const handleScroll = () => {
            if (!hasScrolled && window.scrollY > 100) {
                hasScrolled = true;
                scrollIndicator.style.opacity = '0';
                scrollIndicator.style.transition = 'opacity 0.5s ease';
                window.removeEventListener('scroll', handleScroll);
            }
        };

        window.addEventListener('scroll', handleScroll, { passive: true });
    }
}

/**
 * Scroll to hash anchor on page load (after content is rendered)
 */
function scrollToHash() {
    const hash = window.location.hash;
    if (!hash) return;

    // Small delay to ensure content is rendered
    requestAnimationFrame(() => {
        const target = document.querySelector(hash);
        if (target) {
            target.scrollIntoView({ behavior: 'instant' });
        }
    });
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    init();
    // Scroll to hash after content is rendered
    scrollToHash();
});

// Live preview support (when embedded in admin iframe)
if (window.parent !== window) {
    // Allowed origins for preview PostMessage (using centralized config)
    const ALLOWED_ORIGINS = [
        window.location.origin,
        `https://${FRANK_PRIMARY}`,
        `https://${ADMIN_SUBDOMAIN}`
    ];

    window.addEventListener('message', (e) => {
        // Verify origin for security
        if (!ALLOWED_ORIGINS.includes(e.origin)) return;
        if (e.data?.type !== 'config-update') return;

        const { path, value } = e.data;
        const element = document.querySelector(`[data-preview="${path}"]`);
        if (element) {
            element.textContent = value;
        }
    });
}
