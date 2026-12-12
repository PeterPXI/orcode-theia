# ORCODE Local API Prototype

Laravel 13 local API prototype for ORCODE V1. It runs on the user's device and supports local Super Admin, school/curriculum setup, and Academy student codes. It is not an ORCODE cloud service. Theia is the Academy coding workspace; chat, cited research, and branching Learning Journeys belong to the wider ORCODE product.

## Current implementation

- ORCODE Super Admin creation and publication of global curriculum drafts.
- Super Admin discovery of published releases for a school.
- Assignment of one exact curriculum release and versioned local school configuration.
- Super Admin creation of school records and issue/list/revoke of Academy student codes.
- Student redemption returns the pinned learning context; progress remains in Theia's local code profile.

The first Super Admin is bootstrapped locally with a hidden password. Authentication uses Sanctum desktop tokens with a 30-day expiry and current-token revocation. There is no Academy Admin account or invitation workflow in V1. Earlier admin tables/services are retained as legacy schema/code but active routes are disabled.

## Local setup

Requirements: PHP 8.3 or newer, Composer, and SQLite PDO support.

1. Create a local environment file based on .env.example and select SQLite.
2. Install Composer dependencies.
3. Run migrations with php artisan migrate.
4. Start the local API with php artisan serve, bound only to loopback for desktop use.

Run feature tests with php artisan test --compact. The current suite uses SQLite in memory.

Create the initial Super Admin once with php artisan orcode:bootstrap-super-admin "Name" admin@example.com. The command prompts for a hidden password. Preview the bilingual curriculum import with php artisan orcode:curriculum:import ../orcode-learning/src/content/php-unit-1.json --dry-run. The importer pairs the sibling English TypeScript source automatically and creates a draft only when run with an active Super Admin actor.

Super Admin code management uses local platform routes. Students redeem through POST /api/v1/student-access-codes/redeem. Code hashes are stored; raw codes are returned only when issued. The API does not store student completion or local run progress. Theia stores progress locally per opaque code ID. The extension accepts loopback API URLs only.

A signed school-code/curriculum package is still needed to verify a code on another offline installation. This prototype is not the final packaged desktop runtime.

## API contracts and status

Routes and domain behavior are documented in ORCODE_INTEGRATION_CONTRACTS.md. The additive schema has not been verified as a packaged desktop database with backup/restore. Passing tests does not establish production security or readiness. See ORCODE_IMPLEMENTATION_STATUS.md and ORCODE_ROADMAP.md.
