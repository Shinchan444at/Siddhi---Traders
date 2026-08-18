import 'dotenv/config';
export const config = Object.freeze({
  region: process.env.AWS_REGION || 'ap-south-1',
  tableName: process.env.DYNAMODB_TABLE || 'SiddhiTraders',
  bucket: process.env.S3_BUCKET || '',
  publicBaseUrl: (process.env.S3_PUBLIC_BASE_URL || '').replace(/\/$/, ''),
  port: Number(process.env.PORT || 3000),
  corsOrigin: process.env.CORS_ORIGIN || '',
  nodeEnv: process.env.NODE_ENV || 'development',
  cognitoUserPoolId: process.env.COGNITO_USER_POOL_ID || '',
  cognitoClientId: process.env.COGNITO_CLIENT_ID || '',
  cognitoIssuer: process.env.COGNITO_ISSUER || ''
});
