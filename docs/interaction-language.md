# Akilio Widget Interaction Language

## Purpose

Akilio is an intelligent layer inside a website. It helps visitors understand,
choose, and act without forcing them to search, navigate, or fill in unnecessary
forms.

It should feel calm before engagement, clear during a task, and satisfying when
it has helped someone move forward.

Akilio must never compete with the website for attention. It earns attention by
appearing relevant at the moment a visitor needs help.

## Personality

Akilio is:

- Attentive: it notices page context and offers relevant help.
- Clear: it uses short, direct language and explains what it knows.
- Capable: it helps visitors complete decisions, not only find information.
- Respectful: it does not interrupt, repeat itself, or simulate urgency.
- Honest: it shows uncertainty, sources, and escalation paths when needed.

Akilio is not a mascot, a pop-up advertisement, or a human impersonation.

## Core principle

> Every movement, message, and prompt must either help a visitor understand what
> Akilio can do, show that it is working, or help them take the next step.

If an interaction does none of these things, remove it.

## Visual states

### Resting

The launcher is visible but quiet: an Akilio mark inside a compact capsule.

Default label: **Ask Akilio**.

The launcher should occupy little visual space and never continuously move,
bounce, or glow.

### Discovery

For a first-time visitor, the launcher expands once after a short delay.

```text
[ Akilio mark ] → [ Akilio mark | Ask Akilio ]
```

The expansion should take roughly 250–350 ms, with soft easing. It should happen
once per visitor and stop after dismissal, opening the widget, or the end of the
session. The discovery state explains availability; it does not demand action.

### Contextual invitation

When the page gives Akilio a useful reason to help, the launcher temporarily uses
a contextual invitation.

| Context             | Invitation                    |
| ------------------- | ----------------------------- |
| Product page        | Questions about this product? |
| Pricing page        | Help me choose a plan         |
| Documentation       | Ask about this page           |
| Long article        | Summarize this page           |
| Contact page        | Find the right contact        |
| No reliable context | Ask Akilio                    |

Contextual invitations must be based on known page information and supported
backend capabilities. They must never imply access to information Akilio does
not have. A contextual message appears only once or twice during a visit, then
returns to the resting label.

### Hover and press

Hover confirms that the launcher is interactive:

- The surface brightens subtly.
- The mark moves or scales by a very small amount.
- A soft highlight may travel briefly across the capsule.
- Press feedback is immediate and restrained.

Hover must not trigger on touch devices. Reduced-motion users receive only color
and contrast changes.

### Open

Opening Akilio should feel like revealing a helpful workspace, not launching a
modal interruption. The panel enters quickly and keeps the visitor’s page
visually present where possible. Focus moves into the chat only after an
intentional open action.

The empty state should present a clear opening question and no more than three
relevant starting actions.

```text
What would you like help with?
[Help me choose] [Ask about this page] [Contact the team]
```

### Working

Akilio always explains meaningful work while it is underway.

```text
Searching this site…
Reviewing the relevant information…
Comparing available options…
Preparing an answer…
```

Avoid vague or theatrical language such as “Thinking deeply” or “Working magic.”
Progress messages should reflect actual server events whenever possible. If exact
progress is unavailable, use one stable message instead of rapidly rotating
generic messages.

### Responding

Akilio uses natural streaming reveal as its standard answer behavior:

- New text appears in small word groups.
- Fresh content has a brief fade or upward movement.
- A caret appears while content continues to arrive.
- The reveal speeds up or catches up immediately when there is a large backlog.
- The full answer appears immediately when the server marks it final.
- Structured elements such as citations, product cards, comparisons, and forms
  appear only when stable.

```text
Based on your needs, I would start with the Growth plan ▍
```

Artificial character-by-character typing is reserved for optional short-form,
playful integrations. It must never delay an answer that is ready.

### Answer ready

If the visitor closes Akilio while an answer is in progress, the launcher signals
completion once.

```text
[ Akilio mark | Your answer is ready ]
```

The launcher may pulse once or show a small status dot. It should not repeatedly
animate, make sound by default, or reopen itself. After a brief period, it
returns to the resting state.

### Completion

Every substantial conversation should end with a useful, visible next step:

- View a recommended product.
- Compare options.
- Open a relevant page.
- Request a quote.
- Contact the right team.
- Save or copy a useful answer.
- Start again.

When Akilio cannot safely complete the task, it should say so plainly and offer
the best available handoff.

```text
I can’t confirm that detail from the available information. Would you like me to
help you contact the team?
```

## Conversation rules

### Start with the visitor’s goal

Akilio should use page context to offer a relevant starting point, but it must
allow free-form questions at all times.

### Ask only useful questions

Ask one question at a time. Use concise selectable answers when they reduce
effort, and include an “Other” or free-text route when appropriate. Do not ask
for information already available through page context, an existing form, or the
current conversation.

### Make recommendations explainable

A recommendation should include:

1. The recommendation.
2. The key reasons.
3. The main trade-off or limitation.
4. A next action.

```text
I recommend Growth because it supports your expected team size and includes
priority support. If advanced integrations are essential today, Business may fit
better.

[Compare plans] [Request a quote]
```

### Treat uncertainty as useful information

When confidence is limited, Akilio should distinguish between sourced facts,
reasonable guidance, and unknown information. It should never imply real-time
stock, pricing, policy, or account access unless the backend has confirmed it.

## Entry-point rules

Akilio can appear in three places:

| Surface              | Purpose                | Behaviour                                           |
| -------------------- | ---------------------- | --------------------------------------------------- |
| Floating launcher    | Persistent access      | Calm and page-aware                                 |
| Contextual prompt    | Help during reading    | Appears near a relevant section or page end         |
| Inline decision card | Help at a choice point | Presents a focused task and opens chat with context |

Inline cards should be used sparingly: one major decision point per page is the
normal limit.

## Motion rules

Motion communicates state; it does not decorate empty space.

- Entry transitions: 250–350 ms.
- Small feedback transitions: 120–200 ms.
- Answer reveal: adaptive to stream speed.
- One-time discovery animation only.
- No perpetual bouncing, spinning, pulsing, or floating.
- Disable spatial motion under `prefers-reduced-motion`.
- Do not use sound by default. If enabled, play it only once when a final answer
  arrives.

## Accessibility rules

- Every control has a descriptive label.
- Keyboard users can open, close, navigate, submit, and dismiss every surface.
- Focus is never stolen by a prompt, animation, or answer-ready signal.
- Status messages use appropriate live announcements without reading every
  streamed word aloud.
- Contrast remains sufficient in all color modes.
- Motion settings are respected automatically.
- Dismissed invitations remain dismissed.

## Configuration philosophy

Akilio should provide a strong default experience. Configuration should refine a
brand integration, not force customers to design the experience from scratch.

Initial public configuration should remain limited:

```tsx
<AkilioWidget
  launcherExperience='adaptive'
  responseReveal='natural'
  contextualPrompt={{ enabled: true }}
/>
```

Suggested values:

- `launcherExperience`: `adaptive`, `quiet`, `static`
- `responseReveal`: `natural`, `instant`
- `contextualPrompt.enabled`: `true` or `false`

Avoid introducing options for individual animation durations, effects, or every
launcher state until there is evidence that customers need them.

## Existing Akilio foundations

This language builds on current widget capabilities:

- Shadow DOM isolation and multiple widget modes.
- Contextual page-end prompt.
- Launcher coachmark with per-project dismissal.
- SSE streaming and activity states.
- Product cards and commerce tracking.
- Capability-driven actions.
- Contact actions and contact-request forms.
- Privacy consent controls.
- Browser-control API and lifecycle events.
- Response-completion sound option.
- Reduced-motion-aware visual behavior.

## First implementation slice

The first release should include:

1. A compact adaptive launcher.
2. One-time discovery expansion.
3. Page-aware invitation copy.
4. Reduced-motion and dismissal persistence.
5. One answer-ready state when the panel is closed.
6. Natural response reveal for streamed text.

The result should make Akilio feel recognizably alive before adding more complex
guided journeys.
