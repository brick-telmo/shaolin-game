# Plan: Allow two retries per story chapter

Related issue: [#13 - Allow two retries per story chapter](https://github.com/brick-telmo/shaolin-game/issues/13)

## Problem

Story mode currently allows one retry per chapter. Increase this to two retries, giving players three total attempts at each chapter, including the final boss. VS CPU exhibition mode should retain its existing single retry.

## Investigation

- [`story.js`](../story.js) initializes one retry when a campaign begins and restores one on advancing to a new chapter. Retrying creates a fresh match while preserving completed chapters.
- [`app.js`](../app.js) contains story overlay and help text written specifically for one retry and two attempts. Its separate `soloRetries` counter controls VS CPU exhibition mode.
- [`story.test.mjs`](../story.test.mjs) tests the existing retry limit and final-boss reset. [`README.md`](../README.md) describes the current one-retry rules for both modes.

## Proposed solution

Set the story campaign allowance to two retries per chapter. Retain the existing fresh-match and campaign progression behavior, and make story copy reflect zero, one, or two remaining retries accurately. Leave exhibition mode's allowance and messaging unchanged.

## Implementation steps

1. Update campaign initialization and chapter advancement in [`story.js`](../story.js) to use the same two-retry allowance. Preserve the existing loss, retry, and progression guards.
2. Update the story intro and loss overlays, retry button, status text, and controls guide in [`app.js`](../app.js). Show the correct singular or plural count; describe the final attempt only when one retry remains, and show the journey-ended state after the third failed attempt.
3. Update [`README.md`](../README.md) to distinguish story mode's two retries from VS CPU's one retry. Preserve historical quotations in [`PROMPTS.md`](../PROMPTS.md).
4. Update focused story tests for both retries, exhaustion, fresh allowance at the next chapter, preserved progress, and the final boss. Verify exhibition-mode copy and behavior remain unchanged.

## Validation

- Run `node --test story.test.mjs boss-floor.test.mjs` and `npm run build`.
- Check the story UI with two, one, and zero retries remaining, including the final boss. Verify each retry starts with three fresh player lives and resets the current encounter.
- Check that VS CPU still offers only one retry and its instructions remain accurate.

## Acceptance criteria

- Each story chapter starts with two retries, for a maximum of three attempts; a new chapter restores the allowance.
- Retrying keeps previous chapter victories and resets the current encounter as before.
- A third failed attempt ends the journey; retry counts and instructions match the available options.
- VS CPU exhibition mode remains limited to one retry, and focused tests and build pass.

## Risks and non-goals

- This change does not alter combat lives, difficulty, online play, or exhibition-mode retries.

## Estimated Copilot usage

- Rough range: **$0.24–$0.76** of AI credits (24–76 credits), assuming GPT-6.1 Terra standard rates and a fresh implementation session: 0.01–0.02 million uncached input, 2–6 million cached input, 0.08–0.25 million cache-write, and 0.006–0.025 million output tokens.
- Low confidence: this is a planning estimate, not a quote. Additional debugging, models, or long-context pricing can increase it. Additional cash charges depend on remaining included credits and billing plan. Rates: [GitHub Copilot models and pricing](https://docs.github.com/en/copilot/reference/copilot-billing/models-and-pricing).
