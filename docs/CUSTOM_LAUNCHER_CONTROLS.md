# Custom launcher controls

The widget can render its standard floating launcher, hide it, or use a custom
React launcher. The controlled `open` property lets the host place its trigger
anywhere without duplicating internal chat behavior.

Standalone installations receive `open()`, `close()`, and `toggle()` methods
from `window.Akilio.mount()`. Script-tag configuration supports
`data-launcher="hidden"`.

`README.md` and `CHANGELOG.md` remain at the package root because package
registries and common tooling expect them there. Generated implementation and
fix documentation is stored in this directory.
