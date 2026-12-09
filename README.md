# Lucid

See any research field as a living map.

An open-source, fully static web app that turns research papers into an interactive graph. Built on [OpenAlex](https://openalex.org) open data, hosted on GitHub Pages.

## Develop

```sh
npm install
npm run dev        # local dev server
npm run lint       # oxlint
npm run typecheck  # tsc
npm test           # vitest
npm run build      # static build into dist/
```

## Prebuilt maps

Maps are listed in `maps.config.json` and built into `public/maps/` by `npm run build-maps` (optionally with one map id). The **Build maps** GitHub Action runs this every Monday and on demand, using the `OPENALEX_API_KEY` repository secret, then commits the files and redeploys the site. To add a map, add one entry to the config and run the Action.
