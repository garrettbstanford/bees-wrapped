# Repository instructions

When adding, changing, or removing a team-supplied input or season-specific requirement, update [the team intake checklist](docs/team-intake.md) in the same change. This includes copy, assets and file variants, links, branding, schedules and stats, optional chapters, approvals, and hard-coded team values. Document the team-facing prompt, condition, format, consumer, and fallback or omission. Use final supplied assets through reusable template slots.

Keep recipient records and fan activity separate from the team packet. Document new recipient fields and join keys in the checklist's separate handoff section. Keep real recipient records out of static public assets and source control.

If a live intake form exists, update its affected questions or workbook columns before the feature ships. In the change description, name the checklist section updated or confirm that team intake and recipient data requirements were reviewed and remain the same. Run `npm test` for changes to team configuration or its checklist.
