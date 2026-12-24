# Quickstart: check the chart's Hide/Show in a browser

## Run

From the worktree `C:\src\MonteCarlo-136-hide-chart`: `dotnet run --project MonteCarloSimulation.Web`, then open http://localhost:5091/index.html. (If the build fails with `MSB3021`/`MSB3027`, stop the stray `MonteCarloSimulation.Web` process first.) No access code is needed: the button is for every tier.

## Steps

1. **At a 1200px-wide window** (browser viewport 1200 x 900), with the inputs section open: the chart is beside the inputs, and **Hide chart** sits above the chart's top right. In the console, note `document.querySelector('.tabs-tile').getBoundingClientRect().width` (shown width).
2. Press **Hide chart**: the chart is gone, the inputs tile spans the section, and the button reads **Show chart** in the same spot. Note the same width (hidden width). **SC-001**: hidden width ÷ shown width is at least 2 (expect about 2.5). `document.getElementById('chart-toggle').getAttribute('aria-expanded')` is `"false"`.
3. With the chart hidden, press **Run**: the results appear below, nothing is submitted by the toggle itself (pressing Hide/Show never starts a run), and the chart stays hidden.
4. Press **Show chart**: the 40/60 layout is back, the chart shows that run's balances ("Your 20 runs ...") and fills its tile's width (no narrow 260px chart). `aria-expanded` is `"true"` and the button reads **Hide chart**.
5. Hide the chart again and switch to **Español**: the button reads **Mostrar gráfico** and the chart stays hidden. Show it: **Ocultar gráfico**, chart drawn in Spanish. Switch back to English: **Hide chart**.
6. Below 900px (viewport 800 wide): the tiles stack; the button hides and shows the chart below the inputs the same way, and a shown chart fits the width.
7. Hide the chart, resize the window, then show it: the chart fits its tile at the new width.
8. Hide the chart and reload: the chart is shown again.
9. Open http://localhost:5091/optimal.html: no Hide chart button; the recommendation tile is unchanged.
10. Keyboard: Tab to the button and press Enter and Space: each toggles, with the page's usual focus outline.
