# Season Wrapped quote requests

Quote requests are stored in a private DynamoDB table in the Aether AWS account. They are not published to GitHub Pages. The endpoint only accepts writes; reading requests requires AWS credentials with CloudFormation and DynamoDB read access.

To review requests, sign in to the `aether-prod` AWS profile and run `node tools/quote-requests.mjs`. For complete structured records, run `node tools/quote-requests.mjs --json`. Treat the output as private customer information.

## Calculate a budget estimate

Run `node tools/quote-requests.mjs --price <request-id> [eligible-account-cap]`. Supply the confirmed number of unique eligible accounts across the campaign after deduplicating sports and sends. The public form collects a range for discovery. With no cap, the command displays priced work and asks the reviewer to confirm audience pricing. Each table row is a USD amount. The output includes a rounded budget estimate only when all selected scope has a standard rate and the audience is confirmed. Use the line items as inputs to the final statement of work.

### Base, audience, and production

- **Base.** $5,000 for one football recap using an existing template, one standard personalization path from a validated file, school branding, one standard call to action, basic sharing, one consolidated revision, school-managed delivery, and a 30-day measurement window with a final engagement report. Confirm the hosting window, maintenance and support limits in the quote. Review additional experiences and sports based on design, mapping, approval and launch work they can reuse. The sales playbook also offers Shared ($3,500), Enhanced ($8,000), and Flagship ($11,000) for separately scoped proposals.
- **Audience.** The first 2,500 accounts are included. Charge $0.40 each from 2,501 to 10,000, $0.20 each from 10,001 to 25,000, and $0.12 each from 25,001 to 50,000. Each rate applies to the accounts in its own band. At 15,000, the audience fee is 7,500 × $0.40 + 5,000 × $0.20 = $4,000. At 50,000, the fee is $9,000. Above 50,000 the calculator prices the first 50,000 and flags the remaining capacity and support for review. Public campaigns need a traffic and support plan.
- **Data.** One ready file is included. Combining files starts at $1,500, and cleaning or matching records starts at $3,000. Use the applicable prep rate once. Several categories, such as fan profiles and tickets in one export, can use the same included file. Multiple sources marked as one ready file, complex matching, and missing data require a sanitized sample before quoting. Review API, SFTP, CRM, and app requirements together. If scoped discovery is needed, the sales playbook starts it at $2,500 with implementation priced separately.
- **Placement.** A standalone recap site is included. Setup on a school-controlled domain starts at $1,000. App placement and the app integration checkbox open a single integration review. Confirm the cost of support beyond the agreed campaign window and quote a new season by its actual refresh scope.
- **Total.** Add the base, incremental audience, data prep, placement and selected add-ons. When the scope is fully priced, round up once to the next $500 increment. An exact multiple stays the same. With pending work, the command reports the unrounded priced subtotal and names the remaining items. Confirm hosting, support, rights, third-party costs and reuse before issuing a quote.

### Chapter starting prices

These prices cover adaptation and testing of an existing chapter for one football campaign, using approved materials and one consolidated review. Price original art, new film, rights acquisition, new integrations and custom chapter behavior by scope.

The quote form's screen wheel sends each selected chapter by its name below in `addOns`. It sends each standard screen the school left out as `Without <screen name>`, such as `Without Kickoff`, in the same list. The calculator lists these as $0 lines. The base price stays the same, and the estimate is still produced.

The wheel also collects a note on any screen and descriptions of the school's own screens. The form sends every screen's selection and full note in `screenRequests` as `{ screen, request, selected, custom }`. Older quotes may omit the list. Each selected custom screen is also sent in `addOns` as `Custom screen: <description>`, and the calculator asks for it to be scoped. A note on a selected standard screen adds a review item naming that screen. `node tools/quote-requests.mjs --price` prints each request in full after the review list. A failed submission leaves the selections and notes in the form for retry.

| Chapter | Starting fee | Work covered |
| --- | ---: | --- |
| Personalized jersey | $1,000 | Adapt a shared jersey or fit one supplied blank. Verify text and number placement, school colors and the saved graphic. |
| Gameday Loadout | $2,500 | Adapt approved locations, snacks and gear in the picker and shareable output. Test combinations and verify the final crop. |
| Gameday Photos | $1,500 | Configure game-time matching and test the photo chooser, manual assignment and on-device download. |
| Post of the Season | $750 | Fit one cleared post, verify the account and destination, and check the approved media, caption, and still fallback. |
| Game Day Heroes | $4,000 | Adapt the shared reveal for one season. Import supported box scores, reconcile Game IDs and player IDs, match approved media, and test representative attendance histories. Scope missing or unsupported stat sources separately. |
| Team merchandise | $750 | Verify the store destination and fit up to three approved products in the existing shop screen. Store links on this screen are covered here. |
| Donor member experience | $4,000 | Adapt one club’s thank-you, member card, and members-only space with supplied copy and media. Confirm private access, CRM eligibility and mapping before quoting production. Scope engagement reporting when requested through Donor dashboard. |

The standard campaign service rates are $750 for extra ticket buttons, $1,250 for custom social sharing, $2,500 for personalized trading cards, $2,000 for delivery support before provider charges, $1,000 for removing Aether branding, and $1,500 for integrating music before license costs. Scope custom designs by sport, custom recap paths, and the donor dashboard individually. Standard sharing on a chapter is included in its line item. Review shared work on athlete imports and images when Heroes and trading cards are both selected. When a chapter already covers a shop link, share export, or eligibility rule, only price additional work under the corresponding service.

### Worked examples and market checks

- **Small standard campaign.** One recap and 2,500 eligible accounts, one clean export, standalone placement. $5,000 + $0 + $0 + $0 = **$5,000**.
- **Template production with added chapters.** At 15,000 eligible accounts, with combined files, Gameday Loadout, Post of the Season and a school domain, the subtotal is $5,000 + $4,000 + $1,500 + $2,500 + $750 + $1,000 = **$14,750**. The rounded estimate is **$15,000**.
- **Private member campaign.** A standard 2,500-account recap plus the donor adaptation produces a **$9,000 subtotal**. Complete CRM and private access scoping to establish the project total.

Ditto lists managed personalized video campaigns at $5,000 for up to 2,500 deliveries, $12,000 for up to 10,000, and $25,000 for up to 50,000. Comparable Season Wrapped Core starting points are $5,000, $8,000, and $14,000, with school-managed distribution and a template web recap. Ditto's tiers include rendered video and static assets in multiple formats. [Ditto managed campaign pricing](https://dittoditto.io/pricing)

Yearcap publishes $49 and $149 self-service packages for up to 10,000 and 100,000 users respectively. Pirsonal reports typical annual spend of €6,000–€20,000 for its supported personalized-video platform. The figures bracket different delivery models and support commitments. [Yearcap pricing](https://yearcap.co/#pricing) · [Pirsonal pricing FAQ](https://pirsonal.com/pricing/)

Vendor pricing supports the overall campaign range. The chapter fees are planning rates based on expected adaptation labor. At the sales playbook’s assumed $75 loaded hourly cost and 60% gross-margin target, every $1,000 of fee supports $400 of direct cost, or about 5.3 hours before cash costs. A $750 chapter supports four hours. The $4,000 Heroes fee supports about 21 hours before media or other cash costs. Use actual delivery hours and costs to revise rates and apply reuse credits. Calculate the floor as direct cost divided by 0.40 for a 60% target.

The previous public estimate used an $18,000 first experience, $14,500 for each additional experience, flat audience-band fees, and $3,000–$6,000 indicative annual renewals. It also counted selected fan data categories as sources. The public quote request now collects scope, and this internal rate card uses the sales playbook’s smaller template base, marginal audience tiers, and actual source and prep workload.

## API setup

To provision the service, build the template with `node tools/build-quote-api.mjs /tmp/season-wrapped-quote-stack.json`, then deploy it as the `season-wrapped-quote-requests` CloudFormation stack in `us-east-2` with IAM capabilities. Set `quoteEndpoint` in `pricing.js` to the stack's `Endpoint` output before publishing the site. The table is retained if the stack is deleted. The public endpoint is rate limited, and retries with the same request ID overwrite the same record. API Gateway deployments are snapshots, so after changing API methods or the request model redeploy the API stage as well. CloudFormation does not create a new deployment when only the model changes. After updating the stack to accept a new answer such as `screenRequests`, run `aws apigateway create-deployment --rest-api-id <api-id> --stage-name live` with the same profile and region.
