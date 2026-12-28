# Show the last 24 hours in Activities Timeline

Keep the Timeline for the current chat, with a rolling 24-hour window ending now. Use the existing Activities brief and its timestamp coverage; no extra history reads or retention change. The window is elapsed time, so local clock labels may differ by an hour across daylight-saving transitions. Clip boundary-crossing periods, and render unavailable time separately from observed idle gaps. Keep the current inference that a reply ending in a question counts as waiting until the next turn.

Add 1h, 6h, 12h, and 24h choices, with 24h selected by default, and a details control for recent periods with local start times, end times, and durations. Rename the Activities Steps card to Tasks without changing its stored ID or tool contract. No interaction with chat content or permissions.

Verification: typecheck, six targeted tests, and a 360px browser fixture for the range selector and details. Publish and install Morphise v0.226.19. Rollback: v0.226.18.
