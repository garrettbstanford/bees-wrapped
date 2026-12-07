# Private football workspace

The workspace uses the shared college football template. It stores team drafts in `campaigns.db` and recipient grants in `recipients.db`. Media and rendered releases stay in a private data directory. The public pricing page has its own workflow.

## Run locally

Use Node 22.12 or newer. In one terminal run:

```sh
npm run workspace
```

In another terminal, create a fictional school and print its coordinator invite:

```sh
npm run --silent workspace:admin -- demo
```

Open the complete invite URL. Running the demo command again refreshes the invite for the same draft. The workspace applies the campaign’s colors and artwork, saves draft fields and media, imports schedule CSVs, and builds an interactive recap with a synthetic fan. The draft remains open until the coordinator checks the approval box and submits it.

## Operate a campaign

Run these commands on the same instance and private data volume as the workspace.

```sh
npm run --silent workspace:admin -- create example-school 2028 "Example School"
npm run --silent workspace:admin -- invite example-school-2028
npm run --silent workspace:admin -- publish example-school-2028
npm run --silent workspace:admin -- reopen example-school-2028
npm run --silent workspace:admin -- create example-school 2029 "Example School" example-school-2028
```

- For agent sourcing, use the [football campaign flow](../../docs/football-campaign-flow.md). The operator commands `export <campaign> <new-directory>` and `prepare <campaign> <packet.json>` build a private preview from the current draft or a campaign in review. The import rejects stale revisions.
- Send the invite only through the approved channel. It grants edit access to one season for 90 days. Issue a new invite to invalidate the previous invite and its sessions.
- Review the preview after submission. Publishing builds the submitted version into a release. Reopening returns the campaign to draft and clears its approval. The previous release continues serving fans until Aether publishes a newly approved version.
- The previous-season argument copies identity, brand colors, and the main approved marks and stadium images. The new season starts with an empty schedule, chapter data, and ticket destination.

## Issue private fan links

Prepare a JSON file in the separate recipient handoff. This example uses fictional values.

```json
[
  {"id":"account-1","name":"Alex Taylor","attended":["game-1","game-3"]},
  {"id":"account-2","firstName":"Jordan","lastName":"Taylor","attended":[]}
]
```

Issue the ID-to-link mapping in the same environment that serves the links. Restrict the output file to the operator and send each link through the school’s approved channel.

```sh
umask 077
npm run --silent workspace:admin -- recipients example-school-2028 /private/input/fans.json 90 > /private/output/links.json
npm run --silent workspace:admin -- revoke example-school-2028 account-1
```

The service checks each ID against completed games in the approved release. Each private link expires and can be reissued or revoked. The personalized script is served after authorization. Files in the rendered release include only fictional fan data. The full recap opens only with the invite. Downloaded share cards can be shared independently.

## Host for schools

Run the Node service on one instance behind an HTTPS reverse proxy. Set `WRAPPED_ORIGIN` to the exact public origin without a trailing slash, optionally set `WRAPPED_BIND`, and mount `WRAPPED_DATA_DIR` on persistent private storage. Run the CLI with the same settings. Keep the databases, build directory, and local media cache outside the public web root. Back up both SQLite databases and the rendered releases on the instance. Use SQLite-aware backups or stop the service before copying the data.

For S3-backed uploads, provision [the media stack](../../infra/workspace-media.json) and attach its output IAM policy to the service and operator roles. Set `WRAPPED_MEDIA_BUCKET` to the output bucket, provide AWS CLI v2 on the host, and configure its region through normal AWS configuration. The bucket blocks public access. The service retrieves approved files using its role and caches them on its private disk. Local development uses the same interface with disk storage when the bucket setting is absent.

Keep the service’s production database and media unavailable to the public static-site deployment. Follow the [team intake checklist](../../docs/team-intake.md#private-football-workspace) for approvals, school inputs, and recipient separation.
