---
"blueprism": minor
---

`param()` takes an optional schema, so an element picked by argument has child elements: `p.card("Mug").price`, described as `Page.card("Mug").price`. Filtered collections are described with their options (`Page.cards.filter({ hasText: "Mug" })[0]`, `has` / `hasNot` Locators by their own description). New type export `PageObjectOf<typeof Page>` names a page object type for helpers and fixtures.
