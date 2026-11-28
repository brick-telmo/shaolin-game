# Plan: Add style attributes and stamina

Related issue: [#12 - Add power, speed, and stamina attributes for each style](https://github.com/brick-telmo/shaolin-game/issues/12)

## Problem

Fighter cards display only power. Players should also see speed and stamina. Stamina starts full, is depleted only by special moves, and recovers over time; higher-stamina styles should use specials more often. The ranking is Dragon = Crane > Snake > Tiger > Leopard, with Leopard's displayed stamina rating equal to 1.

## Investigation

- [`core.js`](../core.js) already defines per-style power and movement speed, while [`app.js`](../app.js) displays only the first value in each style's `stats` array. The engine already uses power and speed for combat and movement.
- The engine has qi for special moves but no stamina resource. `beginAttack` accepts strike, kick, and special inputs, and held attacks repeat after cooldown.
- Online matches run the shared combat simulation on the server and use [`online-state.js`](../online-state.js) for snapshots and client prediction. A gameplay change must account for both existing snapshots and clients running older code.
- The approved balance and qi interaction are recorded in the issue and the solution below.

## Proposed solution

Display all three attributes and use the existing qi resource as stamina. Start each fighter at 100 qi, spend 40 only when a special is accepted, and retain the 1.5-second special cooldown. Basic strikes and kicks do not spend qi. Prevent specials when qi is insufficient; rejected attempts do not spend it.

The approved ratings are Dragon 5, Crane 5, Snake 4, Tiger 2, and Leopard 1. During combat, recover 2.5 qi per second per rating point up to 100. Hits no longer award qi. Keep the existing minimum of 40 qi at the start of later rounds; boss recovery follows its active style.

To address the qi changes' effect on combat balance, set Snake's power multiplier to 1.00 and special damage to 24. Set Leopard's power multiplier to 0.98 and special damage to 12 per hit. These are gameplay damage values, not changes to the displayed stamina ratings.

## Implementation steps

1. Apply the approved stamina ratings and qi rules in [`core.js`](../core.js). Decrement only when a special is accepted; prevent underflow and cap recovery. Ensure reset, pause, countdown, CPU decisions, and boss transformations follow the approved rules.
2. Replace the power-only card display in [`app.js`](../app.js) with clearly labeled power, speed, and stamina ratings shown as five-segment bars on desktop and phones. Reflect the actual style data and retain accessible numerical values. Reuse the qi HUD, with usable indicators for both sides on small screens. Explain the mechanic in the controls and [`README.md`](../README.md).
3. Ensure qi survives pack/unpack, authoritative server updates, prediction, reconnects, and rematches in [`online-state.js`](../online-state.js). Version the online protocol; cancel older active matches without awarding a victory, and reject outdated clients. Coordinate naming changes with [#11](https://github.com/brick-telmo/shaolin-game/issues/11).
4. Add focused engine and online regression tests, then verify special-move frequency and recovery for all five styles.

## Validation

- In [`core.test.mjs`](../core.test.mjs), test full initialization, accepted versus rejected special costs, basic strikes and kicks not consuming qi, hits not awarding qi, exhaustion, capped recovery, special-move frequency, pause/round behavior, the full style ordering, and Leopard's rating of 1.
- Verify Snake and Leopard deal the approved strike, kick, and special damage.
- In [`online.test.mjs`](../online.test.mjs) and [`azure/online.test.mjs`](../azure/online.test.mjs), test snapshot round trips, server/client consistency, reconnects, and the selected mixed-version or snapshot migration behavior.
- Verify CPU, local two-player, story, boss, and online matches, including the boss showcase; check the three ratings and stamina HUD on desktop and phone.
- Run `npm test`, `npm run build`, and `node azure/build.mjs`.

## Acceptance criteria

- Every style displays power, speed, and stamina ratings consistent with its gameplay attributes.
- Qi starts full, only accepted special moves consume it, and it recovers over time at the approved style-based rate without hit bonuses. Higher-stamina styles can use specials more often.
- Dragon and Crane have equal highest stamina, followed by Snake, Tiger, and Leopard in strictly descending order. Leopard's displayed stamina rating is 1.
- Remaining stamina is visible and explained, and the mechanic works for humans and CPU in all supported modes.
- Online state remains authoritative and compatible with the approved rollout; tests and builds pass.

## Risks and non-goals

- Changing combat balance affects all modes and may require playtesting and tuning.
- Unfinished old-protocol online matches are cancelled without a victory once the new server handles them. Old clients must reload; deploy during a quiet period and drain old server traffic to avoid mixed-server behavior.
- Renaming the game is outside scope; coordinate with #11 rather than changing compatibility identifiers gratuitously.

## Estimated Copilot usage

- Rough range: **$0.64–$1.98** of AI credits (64–198 credits), assuming GPT-6.1 Terra at standard published rates and a fresh implementation session: 0.01–0.08 million uncached input, 5–14 million cached input, 0.20–0.60 million cache-write, and 0.025–0.09 million output tokens.
- Low confidence: this is a planning estimate, not a quote. Balance revisions, compatibility work, additional models or long-context pricing can increase it. Additional cash charges depend on remaining included credits and billing plan. Rates: [GitHub Copilot models and pricing](https://docs.github.com/en/copilot/reference/copilot-billing/models-and-pricing).
