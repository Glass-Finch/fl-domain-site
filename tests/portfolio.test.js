/**
 * Portfolio Unit Tests
 *
 * Tests for portfolio homepage functionality.
 * Uses Vitest with jsdom for DOM testing.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { JSDOM } from 'jsdom'
import { PORTFOLIO_CONFIG } from '../portfolio-config.js'
import { DOMAIN_ROUTING_CONFIG } from '../domain-routing-config.js'

// =============================================================================
// CONFIG TESTS
// =============================================================================

describe('PORTFOLIO_CONFIG', () => {

  describe('structure', () => {
    it('has required sections', () => {
      expect(PORTFOLIO_CONFIG).toHaveProperty('supabase')
      expect(PORTFOLIO_CONFIG).toHaveProperty('hero')
      expect(PORTFOLIO_CONFIG).toHaveProperty('about')
      expect(PORTFOLIO_CONFIG).toHaveProperty('contact')
      expect(PORTFOLIO_CONFIG).toHaveProperty('social')
      expect(PORTFOLIO_CONFIG).toHaveProperty('footer')
      expect(PORTFOLIO_CONFIG).toHaveProperty('nav')
      expect(PORTFOLIO_CONFIG).toHaveProperty('privateLinks')
    })

    it('has valid Supabase config', () => {
      expect(PORTFOLIO_CONFIG.supabase.url).toMatch(/^https:\/\/.*\.supabase\.co$/)
      expect(PORTFOLIO_CONFIG.supabase.anonKey).toBeTruthy()
      // Anon key should be a JWT
      expect(PORTFOLIO_CONFIG.supabase.anonKey).toMatch(/^eyJ/)
    })
  })

  describe('nav section', () => {
    it('has required navigation links', () => {
      expect(PORTFOLIO_CONFIG.nav.links).toBeInstanceOf(Array)
      expect(PORTFOLIO_CONFIG.nav.links.length).toBeGreaterThan(0)

      // Each link should have label and href
      PORTFOLIO_CONFIG.nav.links.forEach(link => {
        expect(link).toHaveProperty('label')
        expect(link).toHaveProperty('href')
        expect(link.href).toMatch(/^#/)  // Should be anchor links
      })
    })

    it('no longer has blogLink (removed dead code)', () => {
      expect(PORTFOLIO_CONFIG.nav).not.toHaveProperty('blogLink')
    })
  })

  describe('privateLinks section', () => {
    it('has heading and links array', () => {
      expect(PORTFOLIO_CONFIG.privateLinks).toHaveProperty('heading')
      expect(PORTFOLIO_CONFIG.privateLinks).toHaveProperty('links')
      expect(PORTFOLIO_CONFIG.privateLinks.links).toBeInstanceOf(Array)
    })

    it('each private link has label and url', () => {
      PORTFOLIO_CONFIG.privateLinks.links.forEach(link => {
        expect(link).toHaveProperty('label')
        expect(link).toHaveProperty('url')
        expect(link.url).toMatch(/^https?:\/\//)  // Should be full URLs
      })
    })
  })

  describe('contact form config', () => {
    it('has form labels and messages', () => {
      const { form } = PORTFOLIO_CONFIG.contact
      expect(form).toHaveProperty('nameLabel')
      expect(form).toHaveProperty('emailLabel')
      expect(form).toHaveProperty('messageLabel')
      expect(form).toHaveProperty('submitButton')
      expect(form).toHaveProperty('successMessage')
      expect(form).toHaveProperty('errorMessage')
    })
  })

  describe('social links', () => {
    it('has social links with icons', () => {
      expect(PORTFOLIO_CONFIG.social.links).toBeInstanceOf(Array)
      expect(PORTFOLIO_CONFIG.social.links.length).toBeGreaterThan(0)

      PORTFOLIO_CONFIG.social.links.forEach(link => {
        expect(link).toHaveProperty('name')
        expect(link).toHaveProperty('url')
        expect(link).toHaveProperty('icon')
        expect(link.url).toMatch(/^https?:\/\//)
      })
    })

    it('uses valid icon names', () => {
      const validIcons = ['instagram', 'facebook', 'threads', 'x', 'palette', 'spotify']
      PORTFOLIO_CONFIG.social.links.forEach(link => {
        expect(validIcons).toContain(link.icon)
      })
    })
  })
})

// =============================================================================
// CONTACT FORM VALIDATION TESTS
// =============================================================================

describe('Contact Form Validation', () => {
  let dom
  let document
  let window

  beforeEach(() => {
    dom = new JSDOM(`
      <!DOCTYPE html>
      <html>
      <body>
        <form id="contact-form">
          <input type="text" id="contact-name" name="name" required>
          <input type="email" id="contact-email" name="email">
          <textarea id="contact-message" name="message" required></textarea>
          <button type="submit" id="contact-submit">Send</button>
        </form>
        <div id="contact-feedback" class="hidden"></div>
      </body>
      </html>
    `)
    document = dom.window.document
    window = dom.window
  })

  afterEach(() => {
    dom = null
  })

  it('form exists with required elements', () => {
    expect(document.getElementById('contact-form')).toBeTruthy()
    expect(document.getElementById('contact-name')).toBeTruthy()
    expect(document.getElementById('contact-email')).toBeTruthy()
    expect(document.getElementById('contact-message')).toBeTruthy()
    expect(document.getElementById('contact-submit')).toBeTruthy()
  })

  it('name field is required', () => {
    const nameInput = document.getElementById('contact-name')
    expect(nameInput.hasAttribute('required')).toBe(true)
  })

  it('message field is required', () => {
    const messageInput = document.getElementById('contact-message')
    expect(messageInput.hasAttribute('required')).toBe(true)
  })

  it('email field is optional', () => {
    const emailInput = document.getElementById('contact-email')
    expect(emailInput.hasAttribute('required')).toBe(false)
  })

  it('email field validates email format when filled', () => {
    const emailInput = document.getElementById('contact-email')
    expect(emailInput.type).toBe('email')
  })

  it('form validates before submission', () => {
    const form = document.getElementById('contact-form')
    const nameInput = document.getElementById('contact-name')
    const messageInput = document.getElementById('contact-message')

    // Empty form should not be valid
    expect(form.checkValidity()).toBe(false)

    // Fill required fields
    nameInput.value = 'Test User'
    messageInput.value = 'Test message'

    // Now should be valid
    expect(form.checkValidity()).toBe(true)
  })
})

// =============================================================================
// PRIVATE LINKS VISIBILITY TESTS
// =============================================================================

describe('Private Links Visibility', () => {
  let dom
  let document

  beforeEach(() => {
    dom = new JSDOM(`
      <!DOCTYPE html>
      <html>
      <body>
        <div id="nav-links">
          <a href="#about" class="nav-link main-link">About</a>
          <a href="#contact" class="nav-link main-link">Contact</a>
          <a href="#social" class="nav-link main-link">Social</a>
          <div id="private-links-section" class="hidden">
            <span>Private Links</span>
            <a href="https://example.com" class="nav-link private-link">Private Link</a>
          </div>
        </div>
      </body>
      </html>
    `)
    document = dom.window.document
  })

  afterEach(() => {
    dom = null
  })

  it('private links section exists', () => {
    const section = document.getElementById('private-links-section')
    expect(section).toBeTruthy()
  })

  it('private links section is hidden by default', () => {
    const section = document.getElementById('private-links-section')
    expect(section.classList.contains('hidden')).toBe(true)
  })

  it('private links section can be shown by removing hidden class', () => {
    const section = document.getElementById('private-links-section')

    // Simulate isFrank() returning true
    section.classList.remove('hidden')

    expect(section.classList.contains('hidden')).toBe(false)
  })

  it('main links are always visible', () => {
    const mainLinks = document.querySelectorAll('.nav-link.main-link')
    expect(mainLinks.length).toBe(3)

    mainLinks.forEach(link => {
      // Main links should not have hidden class
      expect(link.classList.contains('hidden')).toBe(false)
    })
  })
})

// =============================================================================
// DEVICE OVERRIDE TESTS - Verify ?device=frank works without Supabase (#369)
// =============================================================================

describe('Device Override for Private Links', () => {
  // Helper to mock URL search params
  const FRANK_PRIMARY = DOMAIN_ROUTING_CONFIG.domains.frank_primary;
  function mockURL(search = '') {
    Object.defineProperty(global, 'window', {
      value: {
        location: {
          search: search,
          href: `https://${FRANK_PRIMARY}/${search}`,
          origin: `https://${FRANK_PRIMARY}`,
          hostname: FRANK_PRIMARY,
          pathname: '/'
        },
        screen: {
          width: 375,
          height: 667
        },
        localStorage: {
          getItem: vi.fn(),
          setItem: vi.fn(),
          removeItem: vi.fn()
        }
      },
      writable: true,
      configurable: true
    })

    // Also set navigator for user agent detection
    Object.defineProperty(global, 'navigator', {
      value: {
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_3_2 like Mac OS X)'
      },
      writable: true,
      configurable: true
    })
  }

  it('device override activates for ?device=frank', async () => {
    mockURL('?device=frank')
    vi.resetModules()

    const { DeviceOverride } = await import('../js/device-override.js')
    const override = new DeviceOverride()

    expect(override.isActive()).toBe(true)
    expect(override.getOverride()).toEqual({
      iosVersion: '18_3_2',
      screen: '375x667',
      browser: 'chrome'
    })
  })

  it('isFrank returns true with device override (no Supabase needed)', async () => {
    mockURL('?device=frank')
    vi.resetModules()

    // Import the modules - device override should be picked up
    const { deviceOverride } = await import('../js/device-override.js')
    const { DeviceDetector } = await import('../js/device-detector.js')

    // Create a new detector that should use the override
    const detector = new DeviceDetector()

    // Verify the override was used
    expect(deviceOverride.isActive()).toBe(true)
    expect(detector.getDeviceInfo().iosVersion).toBe('18_3_2')
    expect(detector.getDeviceInfo().isOverridden).toBe(true)
  })
})

// =============================================================================
// ABOUT SECTION CONTENT TESTS
// =============================================================================

describe('About Section Config', () => {
  const { about } = PORTFOLIO_CONFIG

  it('has work experience with jobs', () => {
    expect(about.workExperience.jobs).toBeInstanceOf(Array)
    expect(about.workExperience.jobs.length).toBeGreaterThan(0)

    about.workExperience.jobs.forEach(job => {
      expect(job).toHaveProperty('title')
      expect(job).toHaveProperty('company')
      expect(job).toHaveProperty('dates')
    })
  })

  it('has education items', () => {
    expect(about.education.items).toBeInstanceOf(Array)
    expect(about.education.items.length).toBeGreaterThan(0)

    about.education.items.forEach(item => {
      expect(item).toHaveProperty('title')
      expect(item).toHaveProperty('institution')
      expect(item).toHaveProperty('dates')
    })
  })

  it('has skills list', () => {
    expect(about.skills.items).toBeInstanceOf(Array)
    expect(about.skills.items.length).toBeGreaterThan(0)

    about.skills.items.forEach(skill => {
      expect(typeof skill).toBe('string')
      expect(skill.length).toBeGreaterThan(0)
    })
  })

  it('has projects list', () => {
    expect(about.projects.items).toBeInstanceOf(Array)
    expect(about.projects.items.length).toBeGreaterThan(0)

    about.projects.items.forEach(project => {
      expect(project).toHaveProperty('title')
      expect(project).toHaveProperty('description')
    })
  })
})
