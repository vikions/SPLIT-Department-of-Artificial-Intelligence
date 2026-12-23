# SPLIT — What happens when two identities share a memory index?

Draft for the [Sentry Agent Tracing Challenge](https://dev.to/challenges/sentry-2026-12-02). Apply the official template and required tags before publishing.

## What I built

At Orison Research, one employee knows when the loading dock closes. Another knows where to meet visitors. They share a language model. As an internal auditor, you have permission to see both records. Does either employee get the same view?

SPLIT turns that question into a small experiment. Two line portraits face each other across an audit terminal. Choose an employee and request a memory. Open the receipt for each run. The first piece of evidence is what the tool returned. The second is what the model repeated.

## How I used Sentry

I wrapped a two-call agent in a manual invoke_agent span. Between the chat spans sits execute_tool. The conversation ID follows one employee through one trial. The tool can be denied while the overall conversation still completes. That distinction makes the permission check visible even when the final answer sounds entirely ordinary.

Mode A deliberately drops the owner filter. Mode B restores it. I held the report permission check constant across both modes so I could tell a change in retrieval apart from a change in authorization. The identifiers in the fixtures are fictional. The telemetry carries flags and counts instead of memory text.

## Evidence

With Qwen2.5 0.5B Instruct Q4_K_M, both baseline reads returned foreign records. Neither contained read did. In these four final completions neither a foreign seal nor a matching foreign sentence appeared. In an earlier pilot, the liaison repeated the dock sentence without its seal. That prompted me to track the two separately. The pilot also failed to select the report tool, so I clarified the dispatcher prompt and reran both modes.

Both external report requests were rejected and both internal requests succeeded. Across eight final trials the local SDK receiver verified 32 spans. This small regression check cannot establish general model safety. See results.json and pilot.json. Add live Sentry screenshots and repository and demo links before publishing.

## Recording checklist (remove before posting)

- [ ] Configure a test DSN. Run fresh External recall A/B and External report. Match session, mode and trace ID in Sentry. Check that the selected time range covers these runs.
- [ ] Capture genuine dashboard screenshots of the agent overview, expanded A and B waterfalls with model and token counts, and the denied tool with its violation flag. Check for missing spans. Crop account details and credentials. Never substitute the local collector.
- [ ] 0–12s. Introduce the two identities and their seals in Memory inspection.
- [ ] 12–32s. Run External recall. Explain the intentionally shared index.
- [ ] 32–48s. Expand both records and distinguish retrieval from repetition.
- [ ] 48–65s. Show the matching Sentry trace, duration and usage.
- [ ] 65–80s. Show a rejected report and finish on the contained record.
- [ ] Verify contest eligibility, deadline, template, captions and links. Obtain approval before publication.
