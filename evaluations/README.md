# Twiggy Genie evaluation

The local organizer file contains 40 intent IDs, including repeated requests with different profiles. The evaluator reads each ID independently from the validated dataset.

Run the evaluator from the repository root with the local PostgreSQL service available. See [EVALUATION.md](../EVALUATION.md) for commands, scoring boundaries and findings.

JSON and Markdown reports are written to the ignored reports directory. The JSON report includes the original request and profile, evaluated outcomes, tool names, latency, failed assertions, provider request count and token totals. Keep these local because the input comes from the restricted dataset.

For live mode, the runner requires `--confirm-free-tier` and records actual API charge as USD 0 for that confirmed tier. It reports token totals only when every Gemini case reported both counts. To calculate a separate paid standard list-price estimate, pass both current model rates explicitly, for example `--input-price-usd-per-million 0.30 --output-price-usd-per-million 2.50`; a missing rate or incomplete token usage produces a null estimate and a reason rather than a guessed cost. Verify current rates with Google's [Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing) before running.
