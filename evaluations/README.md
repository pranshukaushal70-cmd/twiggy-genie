# Twiggy Genie evaluation

The local organizer file contains 40 intent IDs, including repeated requests with different profiles. The evaluator reads each ID independently from the validated dataset.

Run the evaluator from the repository root with the local PostgreSQL service available. See [EVALUATION.md](../EVALUATION.md) for commands, scoring boundaries and findings.

JSON and Markdown reports are written to the ignored reports directory. The JSON report includes the original request and profile, evaluated outcomes, tool names, latency and failed assertions. Keep these local because the input comes from the restricted dataset.
