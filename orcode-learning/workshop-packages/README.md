# Workshop package data

This directory intentionally contains no curriculum JSON. ORCODE is prepared for manually authored packages, but no Workshop content is currently published or shown to students.

Use the [authoring guide](../../docs/workshop-authoring.md) and validate package files with `npm run validate:workshops`. The versioned contract is in `schema/workshop-package.v1.schema.json`.

Files placed here are authoring inputs only. The current Academy publication pipeline consumes the older API import contract and does not yet publish this richer package format. Do not treat a valid package as student-visible until a reviewed import adapter connects it to an assigned curriculum release.
