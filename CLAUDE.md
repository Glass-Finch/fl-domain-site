# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/claude-code) when working with this repository.

## Project Overview

FuckTheSeahawks.com / FrankLisk.com - A multi-domain personal website with:
- Device-based routing (different content for different iOS devices)
- Analytics dashboard (`/stats/`)
- Blog/updates section (`/updates/`)
- Escape Fund tracker
- Supabase backend for data storage

## Common Commands

```bash
npm test                  # Run unit tests (excludes integration)
npm run test:integration  # Run integration tests only
npm run test:all          # Run all tests (unit + integration)
npm run test:watch        # Watch mode for unit tests
```

## Architecture

- `/js/` - Core frontend JavaScript modules
- `/stats/` - Analytics dashboard (separate app)
- `/updates/` - Blog/updates section
- `/shared/` - Shared utilities
- `/supabase/functions/` - Supabase Edge Functions
- `/tests/` - Unit tests
- `/tests/integration/` - Integration tests (real API calls)

## Testing Rules

### The "Broken Implementation" Test
Before writing any test, ask: **"If I completely broke this function's implementation, would this test fail?"**
- If NO → Don't write the test
- If YES → Write the test

### What to Test
- Pure functions with real inputs/outputs
- DOM manipulation with assertions on actual content
- Conditional logic branching
- Error handling that affects behavior

### What NOT to Test
- Supabase CRUD operations (use integration tests instead)
- Mock responses (you're testing the mock, not the code)
- That functions exist or have certain properties
- Visual styling details
- Config objects

### Test Structure
For each module, aim for:
- 2-3 tests for pure functions
- 1-2 tests for conditional logic
- 1-2 DOM tests if UI is involved
- **Total: ~5-10 tests per module max**

### Example: Good vs Bad Tests

**Bad Test (tests the mock):**
```javascript
it('fetches data from Supabase', async () => {
    mockSupabase.from().select.mockResolvedValue({ data: [{ id: 1 }] });
    const result = await fetchData();
    expect(result).toEqual([{ id: 1 }]); // Just verifying mock returns mock
});
```

**Good Test (tests actual logic):**
```javascript
it('formats currency with commas and dollar sign', () => {
    expect(formatCurrency(1234567)).toBe('$1,234,567');
});

it('returns fallback when both queries fail', async () => {
    // Setup mocks to fail
    const result = await getDailyQuote();
    expect(result.type).toBe('fallback'); // Tests actual fallback logic
});
```

### Integration Tests
For Supabase operations, use integration tests in `/tests/integration/` that make real API calls. These are more valuable than mocked unit tests for database operations.
