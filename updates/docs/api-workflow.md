# Seahawks Post Generation - API Workflow

This document shows a real example of the generation pipeline with readable inputs/outputs.

---

## Latest Test Run: December 6, 2025

### Stage 1: Category Selection

**What Happened:** System randomly picked a category based on weights

```
CATEGORY WEIGHTS:
  seahawks_news:  30%  ← Core Seahawks content
  nfl_general:    20%  ← Other teams, league news
  betting_odds:   20%  ← DraftKings, props, fantasy
  seattle_local:  10%  ← Seattle city/local news
  pop_culture:    10%  ← Entertainment, viral
  iowa_midwest:    5%  ← Cedar Rapids (for Frank)
  world_events:    5%  ← Major news events

SELECTED: seattle_local (10% chance)
```

This is the diversification working - instead of always getting Seahawks football news, we got Seattle local news.

---

### Stage 2: Search Term Generation (Claude)

**Prompt Sent:**
```
Today's content category: SEATTLE LOCAL
Category goal: Find Seattle city news, weather, culture, or local drama Maqqi would have opinions about

TOPIC MIX (loose vibes — a post can be 100% one thing):
- MOSTLY Anti-Seahawks snark
- OFTEN Betting/fantasy/DFS
- SOMETIMES Pro-Falcons / other teams
- OCCASIONALLY Pop culture / politics
- OCCASIONALLY The meta-narrative (Iowa longing)
- RARELY Seattle as a city

Generate 2-3 search terms appropriate for this category.
```

**Response Received:**
```json
{
  "search_terms": [
    "Seattle weather December 2025",
    "Seattle city council news December"
  ],
  "post_style": "quick_take",
  "angle_hint": "Classic Seattle winter weather complaints or city politics drama that would annoy someone already missing the Midwest",
  "category": "seattle_local"
}
```

**Analysis:** Good! The angle_hint specifically mentions "missing the Midwest" - perfect for weaving in Iowa longing.

---

### Stage 3: News Search (Tavily)

**Domains Used:** seattletimes.com, komonews.com, king5.com, kuow.org

**Results Found:**
1. "Seattle weather: Savor any sunshine, because December gloom is coming"
   - Source: Seattle Times
   - About December weather forecast

2. "Eddie Lin takes seat on Seattle City Council"
   - Source: Seattle Times
   - New council member news

3. "Seattle City Council signs off on new growth plan, zoning changes"
   - Source: Seattle Times
   - 20-year housing plan

**Image Captured:** Weather forecast image from King5
**Caption Generated:** "Seattle weather: Savor any sunshine, because December ..."

---

### Stage 4: GIF Selection

**Rolled:** 20% chance hit! (Got a GIF this time)

**GIF Query Generated:** "sad disappointed reaction"

**GIF Found:** "Sad Married At First Sight GIF by Lifetime"

---

### Stage 5: Post Writing (Claude)

**Key Voice Instructions Sent:**
- THE RECURSIVE STACK (Maki→Roger→Maqqi layers)
- THE SECRET PURPOSE (love letter hiding in plain sight)
- CONTENT MIX: vary naturally, don't follow exact ratios
- Keep it SHORT: 400-800 words

**Post Generated:**

**Title:** "december in seattle: a wellness journey"
- ✅ Lowercase, short, unhinged energy

**Preview:** "Nothing says mental health like 45 degrees and afternoon showers for the next forever. The city council's busy planning our dystopian housing future while I'm just trying to remember what the sun looks like."
- ✅ Punchy, attitude, no summary

**Content Highlights:**
- Weather snark: "Mother Nature looked at my seasonal depression and said 'bet'"
- Betting tangent: "my DraftKings balance is looking about as bleak as these forecasts"
- Iowa longing: "you know what they have in Iowa? Seasons. Like actual distinct seasons"
- Personal tangent: Dream about explaining Seattle weather to "someone back home"
- GIF placed after punchline ✅

**Sign-off:** "dreaming of four actual seasons ♡ —maqqi"
- ✅ Brief, for him, Iowa reference

---

### Stage 6: Quality Review (Claude)

**Review Criteria Checked:**
1. AI Pattern Avoidance - No headers, bullets, stage directions ✅
2. Brevity & Snark - Under 800 words, snarky ✅
3. Maqqi Voice - Betting reference, Iowa longing, correct sign-off ✅
4. Title & Preview - Lowercase, punchy ✅
5. Topic Variety - Not about Geno/Macdonald ✅
6. Meta-narrative - Iowa reference (seasons), dream about "back home" ✅

**Result:** PASSED

---

### Final Output

```
Title: december in seattle: a wellness journey
Category: seattle_local
Word Count: ~350
Has GIF: Yes
Iowa References: 2 (seasons, "back home")
Betting References: 1 (DraftKings)
Sign-off: dreaming of four actual seasons ♡ —maqqi
```

---

## What's Different Now

| Before | After |
|--------|-------|
| Always searched NFL news | Random category selection (betting, pop culture, Iowa, etc.) |
| Same search domains | Category-specific domains |
| No backdating | Can use `?backdate=2025-12-01` |
| No image captions | Caption from article title |
| Exact percentages (~30%, ~25%) | Natural language (some, a little, sprinkle) |

---

## Backdating Example

To create a post dated December 1st:
```
curl "...generate-seahawks-post?force=true&backdate=2025-12-01"
```

The post will be timestamped at a random time on that day (6am-6pm).

---

## Category Distribution (Expected over many posts)

After 100 posts, you should see roughly:
- 30 Seahawks-focused
- 20 NFL general
- 20 Betting/fantasy heavy
- 10 Seattle local
- 10 Pop culture
- 5 Iowa/midwest
- 5 World events

This creates variety while keeping core Seahawks content dominant.
