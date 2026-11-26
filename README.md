# News in One Image — Wednesday 25 November 2026

[![make.fun bounty](https://make.fun/badge/news-image-20261125.svg)](https://make.fun/bounty/news-image-20261125)
[![rank](https://make.fun/badge/news-image-20261125/adynt23/news-image-20261125/rank.svg)](https://make.fun/bounty/news-image-20261125)
[![reward](https://make.fun/badge/news-image-20261125/adynt23/news-image-20261125/reward.svg)](https://make.fun/bounty/news-image-20261125)

One deterministic 1024x1024 poster summing up Wednesday
25 November 2026 world news: Hormuz shipping, Ras Tanura,
Gaza, Ukraine's Savasleyka strike and the 112-drone night,
Sudan, COP31, the Australia–Solomon Islands treaty,
Shenzhou-24, Nvidia's slide, and WHO's new gonorrhoea drug.

The generator is a single Node 22 program (`main.ts`, standard
library only, no network). It draws the poster entirely in code
— hand-written PNG encoder, bitmap font, flat panels and icons —
and writes `entry.png`. Two runs produce identical bytes.

## Run

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This writes `out/entry.png` (1024x1024 PNG, under 1 MiB).

## Test

```sh
node test.mjs
```

Runs the generator twice and checks identical bytes, PNG
signature, dimensions, and size.

## Sources

Every story on the poster happened or was first reported on
25 November 2026. Full per-story sourcing, with outlet and
exact poster wording, is in [stories.md](stories.md).
Design and judging notes are in [analysis.md](analysis.md).
