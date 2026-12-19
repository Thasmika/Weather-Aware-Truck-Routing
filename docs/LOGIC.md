# Logic specification

This file defines how the app calculates everything. **[PDF]** marks a rule from the assessment. **[Assumption]** marks our choice where the PDF is silent; these also go in the README.

## 1. Inputs

| Input | Rule |
|---|---|
| Origin, destination | [PDF] Required. [Assumption] Chosen from search suggestions, in the contiguous US, and not the same place. |
| Departure | [PDF] Required. [Assumption] Entered in the **origin's** local time, from now up to 7 days ahead. |
| Load weight | [PDF] Required, in pounds. [Assumption] Cargo only, from 1 to 80,000 lb. |
| Checkpoint interval | [PDF] 10, 25 or 50 miles. [Assumption] The user picks; the default is 25. |

All calculations use UTC. Times are displayed in the local time zone of each place.

A departure time skipped or repeated by a daylight-saving change is rejected with a message asking for another time.

## 2. Three routes

[PDF] Generate 3 route options using a routing API.

1. Request the fastest truck route plus alternatives. The routing weight is load + 35,000 lb for an empty tractor-trailer. [Assumption]
2. Keep the fastest route, then add routes that are different enough.
3. If fewer than 3 remain, request routes through via points placed on either side of the trip's midpoint, at 15% and then 25% of the straight-line distance.
4. Reject a route that takes more than 1.5 times as long as the fastest.
5. If there are still fewer than 3, relax the difference test from 80% to 90%, then 95%, reusing the routes already fetched.
6. If 3 still cannot be found, show the routes that exist and say so. Never show a duplicate as a third option.

**Overlap** is the share of a route that lies within 2 miles of another route. "Different enough" means under 80% overlap with every route already kept.

## 3. Checkpoints and ETAs

[PDF] Sample every 10 / 25 / 50 miles at the truck's estimated arrival time.

- Checkpoints sit at mile 0, every interval after that, and the destination.
- Distance is measured **along the road**, not in a straight line.
- `ETA = departure + travel time to that point`, interpolated between the routing API's own time points. Average speed for the whole trip is not used, because speed varies by road.
- [Assumption] Driving is continuous. Rest breaks, fuel and loading are not included, and the UI says so.

Each checkpoint represents the road from halfway to the previous checkpoint to halfway to the next one. The first and last cover only their inner half. These lengths always add up to the route distance.

Example: 120 miles at a 50-mile interval gives checkpoints at 0, 50, 100 and 120, which represent 25, 50, 35 and 10 miles. Total: 120.

## 4. Weather at a given time

One function, `weather_at(series, time)`, serves both checkpoints and the heatmap, so both read the forecast the same way.

| Value | Method for 14:20 |
|---|---|
| Wind | Interpolate between the 14:00 and 15:00 values |
| Rain | `rain + showers` stamped 15:00, which covers 14:00–15:00 |
| Snow | `snowfall` stamped 15:00 |
| Gust | Value stamped 15:00 |

At exactly 14:00, rain and snow use the hour ahead (stamped 15:00).

[Assumption] Risk uses **sustained wind**, since the PDF says "wind" and not "gusts". Gusts are shown for information only.

If any required value is missing, the request fails with a clear message. Missing weather is **never** treated as Low risk.

## 5. Risk at a checkpoint

[PDF] The thresholds, written without gaps:

| Level | Score | Wind (mph) | Rain (in/hr) | Snow (in/hr) |
|---|---|---|---|---|
| Low | 0 | under 25 | under 0.10 | under 0.5 |
| Moderate | 1 | 25 to under 35 | 0.10 to under 0.25 | 0.5 to under 1.0 |
| High | 2 | 35 to under 45 | 0.25 to under 0.50 | 1.0 to under 2.0 |
| Severe | 3 | 45 to under 55 | 0.50 to 1.00 | 2.0 to 3.0 |
| No Travel | 4 | 55 or more | over 1.00 | over 3.0 |

[Assumption] The PDF's ranges leave gaps (34.5 mph) and share edges (0.25 in/hr). Gaps are closed, and a shared edge takes the **higher** level. Exactly 1.00 rain and 3.0 snow stay Severe, because the PDF says No Travel is *over* those values. Values are classified before rounding for display.

### Load rules

[PDF] These can only raise the wind level:

| Wind | Load | Result |
|---|---|---|
| 55 or more | Any | No Travel |
| 45 to under 55 | Over 30,000 lb | No Travel |
| 35 to under 45 | Over 40,000 lb | Severe |

"Over" is strict: exactly 30,000 lb or 40,000 lb does not trigger the rule.

### Combined level

[Assumption] The checkpoint takes the **worst** of its wind, rain and snow levels. The API also returns the reason, such as "Wind 38 mph with a 42,000 lb load".

| Wind | Rain | Snow | Load | Result |
|---|---|---|---|---|
| 24.9 | 0 | 0 | 45,000 | Low |
| 34.5 | 0 | 0 | 45,000 | Moderate |
| 38 | 0 | 0 | 40,000 | High |
| 38 | 0 | 0 | 40,001 | Severe |
| 50 | 0 | 0 | 30,000 | Severe |
| 50 | 0 | 0 | 30,001 | No Travel |
| 55 | 0 | 0 | 1 | No Travel |
| 10 | 0.25 | 0 | 10,000 | High |
| 10 | 1.00 | 0 | 10,000 | Severe |
| 10 | 0 | 3.1 | 10,000 | No Travel |

## 6. Route summary

- Miles at each level: the sum of the lengths its checkpoints represent.
- Average risk: `sum(score × miles) / total miles`, from 0 to 4.
- Also shown: distance, travel time, arrival time, and the worst checkpoint.

## 7. Recommendation

[PDF] Prefer, in order: fewest Severe miles, fewest High miles, lowest average risk, shortest travel time.

[Assumption] The PDF does not place No Travel, so it comes **first**. Otherwise a route with 100 No Travel miles and 0 Severe miles would beat a route with 1 Severe mile.

Final order:

1. Fewest No Travel miles
2. Fewest Severe miles
3. Fewest High miles
4. Lowest average risk
5. Shortest travel time

[Assumption] Miles are compared as whole miles and average risk to two decimals. The user therefore sees the same numbers that decided the result, and tiny rounding differences do not choose the route.

This order is how the app balances risk and time: time decides only between routes with equal risk. The app always shows the time cost, such as "42 minutes longer, avoids 60 Severe miles".

A route is unsafe if **any** checkpoint is No Travel, even if its miles round to 0. If **every** route is unsafe, the app recommends none of them. It says "No safe route at this departure time" and labels the top-ranked one "Least risky".

| Route | No Travel | Severe | High | Avg risk | Time | Rank |
|---|---|---|---|---|---|---|
| A | 0 | 0 | 50 | 0.40 | 11h | **1** |
| B | 0 | 10 | 0 | 0.20 | 9h | 2 |
| C | 5 | 0 | 0 | 0.10 | 8h | 3 |

## 8. Heatmap

[PDF] A weather heatmap along the trip corridor with a 0–48 hour slider.

- [Assumption] The corridor is everything within 25 miles of any route.
- [Assumption] Hour 0 is the **departure time**, so the slider lines up with the trip. Each step shows the actual date and time.
- Weather is sampled on an even grid inside the corridor. Spacing is chosen to keep it to at most 120 points, to stay inside the weather service limits, so longer trips have a coarser grid.
- The backend returns 49 frames (hours 0 to 48) using `weather_at`. The forecast request must reach at least 49 hours past departure, or past arrival if later, because rain and snow use the hour ahead.
- The browser blends **wind, rain and snow values** between grid points, then applies the thresholds. It never blends risk levels, which would invent levels that do not exist.
- The API sends the threshold table, so the rules are written in only one place.
- Layers: Risk (default), Wind, Rain, Snow.
- A truck marker on each route shows where the truck would be at the selected hour.

The route colours show risk **when the truck arrives**. The heatmap shows the whole corridor **at one moment**. They can also differ slightly because the heatmap blends between grid points. The legend explains this.

## 9. Errors

| Situation | Behaviour |
|---|---|
| Place not found | Message beside the field |
| No truck route | Explain, and suggest different places |
| Weather service limit reached | Ask the user to wait a minute or use a larger interval. Never change the interval silently. |
| Service down or slow | Timeout, one retry, then a message with a Retry button |
| Forecast does not cover the trip | Ask for an earlier departure |
