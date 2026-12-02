# Hosted Reader response times

The public test project served commit `b6b2f700a6e60838cf7ba3c9dbccc3c6f48bdacf`. The Vercel request route reported FRA1 to IAD1. One SDK client invoked format_text sequentially with ASCII prose separated into paragraphs. All 42 replies changed the Markdown and preserved the original text after removing generated emphasis. The first call at each size is reported separately. Instance cold start and reuse were not observable. No other load was generated during this run.

| Size    | First call (ms) | Remaining samples | Median (ms) | Nearest-rank p95 (ms) | Budget (ms) |
| ------- | --------------: | ----------------: | ----------: | --------------------: | ----------: |
| 10 KiB  |             456 |                20 |         346 |                   474 |        1500 |
| 100 KiB |            1659 |                20 |      1693.5 |                  1776 |        3000 |
