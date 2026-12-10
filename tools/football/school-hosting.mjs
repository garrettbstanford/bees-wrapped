import { readFileSync } from 'node:fs';
import { demoParameters } from './demo-credentials.mjs';

const credentialParameter = { Type: 'String', NoEcho: true, AllowedPattern: '[a-f0-9]{64}:[a-f0-9]{64}' };
const releaseParameter = { Type: 'String', AllowedPattern: '[a-f0-9]{24}' };

export function configureSchoolDomains(template, guard) {
  const resources = template.Resources;
  Object.assign(template.Parameters, {
    SchoolBucket: { Type: 'String' },
    ByuRelease: releaseParameter, UsuRelease: releaseParameter, SuuRelease: releaseParameter,
    ...Object.fromEntries(Object.values(demoParameters).map(name => [name, credentialParameter])),
  });
  const routes = readFileSync(new URL('../../infra/football-school-routes.js', import.meta.url), 'utf8');
  const code = "import cf from 'cloudfront';\n" + guard.replace('// SCHOOL_ROUTES', () => routes);
  // Parameter substitution happens on AWS. It never inserts demo verifiers into the local template.
  resources.AccessFunction.Properties.FunctionCode = { 'Fn::Sub': code };
  configureUnlockRateLimit(template);
}

function configureUnlockRateLimit(template) {
  const visibility = name => ({ SampledRequestsEnabled: false, CloudWatchMetricsEnabled: true, MetricName: name });
  const rule = (name, priority, type, limit) => ({
    Name: name, Priority: priority,
    Action: { Block: { CustomResponse: { ResponseCode: 429, ResponseHeaders: [{ Name: 'Cache-Control', Value: 'no-store' }] } } },
    VisibilityConfig: visibility(name),
    Statement: { RateBasedStatement: {
      Limit: limit, AggregateKeyType: type, EvaluationWindowSec: 300,
      ScopeDownStatement: { AndStatement: { Statements: [
        { ByteMatchStatement: { FieldToMatch: { UriPath: {} }, SearchString: '/_demo/unlock',
          PositionalConstraint: 'EXACTLY', TextTransformations: [{ Priority: 0, Type: 'NORMALIZE_PATH' }] } },
        { ByteMatchStatement: { FieldToMatch: { Method: {} }, SearchString: 'POST',
          PositionalConstraint: 'EXACTLY', TextTransformations: [{ Priority: 0, Type: 'NONE' }] } },
      ] } },
    } },
  });
  template.Resources.DemoRateLimit = {
    Type: 'AWS::WAFv2::WebACL',
    Properties: {
      Scope: 'CLOUDFRONT', DefaultAction: { Allow: {} },
      VisibilityConfig: visibility('WrappedDemoAttempts'),
      Rules: [rule('DemoAttemptsPerIp', 0, 'IP', 10), rule('DemoAttemptsTotal', 1, 'CONSTANT', 45)],
    },
  };
  template.Resources.Distribution.Properties.DistributionConfig.WebACLId = { 'Fn::GetAtt': ['DemoRateLimit', 'Arn'] };
}
