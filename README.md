# GarantipanelOrders

Mobile-first PWA starter for the Garantipanel factory orders portal.

## Current milestone
- Supabase email/password login
- Profile role validation (`manager` / `user`)
- Read-only dashboard totals
- Manager-only navigation link to the future admin portal
- Responsive styling and basic app-shell service worker

## Publish
Upload the contents of this folder to the root of the `main` branch of your GitHub repository. Enable GitHub Pages from `Settings > Pages`, using `main` and `/ (root)`.

## Supabase
The browser uses only the Supabase URL and publishable key in `js/config.js`. Never add a secret/service-role key to this repository.

The `profiles` table must contain an active row for each Auth user, with role `manager` or `user`. The manager account should be provisioned manually by the project owner. Do not enable public sign-up.

## Important
This is the first development milestone, not the completed production system. The orders browser, secure owner import endpoint, user provisioning interface, and audit triggers are still to be implemented and tested.
