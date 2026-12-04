# Season Wrapped quote requests

Quote requests are stored in a private DynamoDB table in the Aether AWS account. They are not published to GitHub Pages. The endpoint only accepts writes; reading requests requires AWS credentials with CloudFormation and DynamoDB read access.

To review requests, sign in to the `aether-prod` AWS profile and run `node tools/quote-requests.mjs`. For complete structured records, run `node tools/quote-requests.mjs --json`. Treat the output as private customer information.

To provision the service, build the template with `node tools/build-quote-api.mjs /tmp/season-wrapped-quote-stack.json`, then deploy it as the `season-wrapped-quote-requests` CloudFormation stack in `us-east-2` with IAM capabilities. Set `quoteEndpoint` in `pricing.js` to the stack's `Endpoint` output before publishing the site. The table is retained if the stack is deleted. The public endpoint is rate limited, and retries with the same request ID overwrite the same record. API Gateway deployments are snapshots, so after changing API methods redeploy the API stage as well.
