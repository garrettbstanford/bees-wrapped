// Build the CloudFormation template for a write-only API and private quote table.
import { writeFileSync } from 'node:fs';
const ref = name => ({ Ref: name });
const sub = value => ({ 'Fn::Sub': value });
const answers = ['teams', 'experienceCounts', 'combinedExperience', 'totalExperiences', 'distinctExperienceDesign', 'audienceRange', 'dataSources', 'numberOfDataSources', 'dataConnection', 'dataPrep', 'openingMethod', 'addOns'];
const schema = { $schema: 'http://json-schema.org/draft-04/schema#', type: 'object', additionalProperties: false,
  required: ['id', 'email', 'answers'], properties: {
    id: { type: 'string', pattern: '^[0-9a-fA-F-]{36}$' },
    email: { type: 'string', minLength: 3, maxLength: 254, pattern: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$' },
    answers: { type: 'object', required: answers, additionalProperties: false, properties: {
      teams: { type: 'array', minItems: 1, maxItems: 100, items: { type: 'string', maxLength: 150 } },
      experienceCounts: { type: 'object' }, combinedExperience: { type: 'boolean' }, totalExperiences: { type: 'integer', minimum: 1 },
      distinctExperienceDesign: { type: ['boolean', 'null'] }, audienceRange: { type: 'string', maxLength: 100 },
      dataSources: { type: 'array', minItems: 1, maxItems: 100, items: { type: 'string', maxLength: 150 } },
      numberOfDataSources: { type: 'integer', minimum: 1, maximum: 99 }, dataConnection: { type: 'string', maxLength: 150 },
      dataPrep: { type: 'string', maxLength: 150 }, openingMethod: { type: 'string', maxLength: 150 },
      addOns: { type: 'array', maxItems: 100, items: { type: 'string', maxLength: 150 } },
      // Optional: a school's note on a screen, or the description of a screen of its own.
      screenRequests: { type: 'array', maxItems: 100, items: { type: 'object', additionalProperties: false, required: ['screen', 'request', 'selected'], properties: {
        screen: { type: 'string', maxLength: 150 }, request: { type: 'string', maxLength: 1000 }, selected: { type: 'boolean' }, custom: { type: 'boolean' },
      } } },
    } },
  } };
const cors = { 'method.response.header.Access-Control-Allow-Origin': "'*'", 'method.response.header.Access-Control-Allow-Headers': "'Content-Type'", 'method.response.header.Access-Control-Allow-Methods': "'POST,OPTIONS'" };
const methodHeaders = Object.fromEntries(Object.keys(cors).map(key => [key, false]));
const requestTemplate = `#set($data = $input.path('$'))
{"TableName":"\${Quotes}","Item":{"id":{"S":"$util.escapeJavaScript($data.id)"},"email":{"S":"$util.escapeJavaScript($data.email).replaceAll("\\\\'", "'")"},"createdAt":{"N":"$context.requestTimeEpoch"},"answers":{"S":"$util.escapeJavaScript($input.json('$.answers')).replaceAll("\\\\'", "'")"}}}`;
const template = { AWSTemplateFormatVersion: '2010-09-09', Description: 'Private Season Wrapped quote requests', Resources: {
  Quotes: { Type: 'AWS::DynamoDB::Table', DeletionPolicy: 'Retain', UpdateReplacePolicy: 'Retain', Properties: { BillingMode: 'PAY_PER_REQUEST', AttributeDefinitions: [{ AttributeName: 'id', AttributeType: 'S' }], KeySchema: [{ AttributeName: 'id', KeyType: 'HASH' }], PointInTimeRecoverySpecification: { PointInTimeRecoveryEnabled: true } } },
  Role: { Type: 'AWS::IAM::Role', Properties: { AssumeRolePolicyDocument: { Version: '2012-10-17', Statement: [{ Effect: 'Allow', Principal: { Service: 'apigateway.amazonaws.com' }, Action: 'sts:AssumeRole' }] }, Policies: [{ PolicyName: 'write-quotes', PolicyDocument: { Version: '2012-10-17', Statement: [{ Effect: 'Allow', Action: 'dynamodb:PutItem', Resource: { 'Fn::GetAtt': ['Quotes', 'Arn'] } }] } }] } },
  Api: { Type: 'AWS::ApiGateway::RestApi', Properties: { Name: 'season-wrapped-quotes', EndpointConfiguration: { Types: ['REGIONAL'] } } },
  Resource: { Type: 'AWS::ApiGateway::Resource', Properties: { RestApiId: ref('Api'), ParentId: { 'Fn::GetAtt': ['Api', 'RootResourceId'] }, PathPart: 'quotes' } },
  Model: { Type: 'AWS::ApiGateway::Model', Properties: { RestApiId: ref('Api'), ContentType: 'application/json', Schema: schema } },
  Validator: { Type: 'AWS::ApiGateway::RequestValidator', Properties: { RestApiId: ref('Api'), ValidateRequestBody: true } },
  Post: { Type: 'AWS::ApiGateway::Method', Properties: { RestApiId: ref('Api'), ResourceId: ref('Resource'), HttpMethod: 'POST', AuthorizationType: 'NONE', RequestModels: { 'application/json': ref('Model') }, RequestValidatorId: ref('Validator'), MethodResponses: [{ StatusCode: '200', ResponseParameters: methodHeaders }, { StatusCode: '500', ResponseParameters: methodHeaders }], Integration: { Type: 'AWS', IntegrationHttpMethod: 'POST', Credentials: { 'Fn::GetAtt': ['Role', 'Arn'] }, Uri: sub('arn:${AWS::Partition}:apigateway:${AWS::Region}:dynamodb:action/PutItem'), PassthroughBehavior: 'NEVER', RequestTemplates: { 'application/json': sub(requestTemplate) }, IntegrationResponses: [{ StatusCode: '200', SelectionPattern: '2\\d{2}', ResponseParameters: cors, ResponseTemplates: { 'application/json': '{"ok":true}' } }, { StatusCode: '500', ResponseParameters: cors, ResponseTemplates: { 'application/json': '{"error":"Unable to save request"}' } }] } } },
  Options: { Type: 'AWS::ApiGateway::Method', Properties: { RestApiId: ref('Api'), ResourceId: ref('Resource'), HttpMethod: 'OPTIONS', AuthorizationType: 'NONE', MethodResponses: [{ StatusCode: '200', ResponseParameters: methodHeaders }], Integration: { Type: 'MOCK', RequestTemplates: { 'application/json': '{"statusCode":200}' }, IntegrationResponses: [{ StatusCode: '200', ResponseParameters: cors }] } } },
  Default4xx: { Type: 'AWS::ApiGateway::GatewayResponse', Properties: { RestApiId: ref('Api'), ResponseType: 'DEFAULT_4XX', ResponseParameters: { 'gatewayresponse.header.Access-Control-Allow-Origin': "'*'" } } },
  Default5xx: { Type: 'AWS::ApiGateway::GatewayResponse', Properties: { RestApiId: ref('Api'), ResponseType: 'DEFAULT_5XX', ResponseParameters: { 'gatewayresponse.header.Access-Control-Allow-Origin': "'*'" } } },
  Deployment: { Type: 'AWS::ApiGateway::Deployment', DependsOn: ['Post', 'Options'], Properties: { RestApiId: ref('Api') } },
  Stage: { Type: 'AWS::ApiGateway::Stage', Properties: { RestApiId: ref('Api'), DeploymentId: ref('Deployment'), StageName: 'live', MethodSettings: [{ ResourcePath: '/*', HttpMethod: '*', ThrottlingBurstLimit: 10, ThrottlingRateLimit: 2 }] } },
}, Outputs: { Endpoint: { Value: sub('https://${Api}.execute-api.${AWS::Region}.${AWS::URLSuffix}/live/quotes') }, TableName: { Value: ref('Quotes') } } };
if (!process.argv[2]) throw new Error('Provide an output path');
writeFileSync(process.argv[2], JSON.stringify(template, null, 2));
